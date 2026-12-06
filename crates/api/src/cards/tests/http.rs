//! HTTP flows against a throwaway database (`sqlx::test`).

use axum::body::{Body, to_bytes};
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

use crate::config::{Config, Features};
use crate::twins::test_support::{
    Reply, bearer, call, config, github, github_users, router, ticket, ticket_at,
};

fn body() -> Value {
    json!({
        "card_kind": "readme",
        "persona": "HDMI",
        "celebrity_id": "ada-lovelace",
        "verdict": "你總是在凌晨三點把需求講得很清楚",
        "verdict_agent": 1,
        "utm_content": "card-c"
    })
}

/// A raw GET returning status, headers and bytes (images and HTML are not JSON).
async fn get(app: &axum::Router, uri: &str) -> (StatusCode, axum::http::HeaderMap, Vec<u8>) {
    let mut req = Request::builder().uri(uri).body(Body::empty()).unwrap();
    req.extensions_mut()
        .insert(ConnectInfo(std::net::SocketAddr::from(([10, 9, 9, 9], 1))));
    let res = app.clone().oneshot(req).await.unwrap();
    let status = res.status();
    let headers = res.headers().clone();
    let bytes = to_bytes(res.into_body(), 1 << 24).await.unwrap().to_vec();
    (status, headers, bytes)
}

fn header<'a>(h: &'a axum::http::HeaderMap, name: &str) -> &'a str {
    h.get(name).and_then(|v| v.to_str().ok()).unwrap_or("")
}

async fn create(app: &axum::Router, auth: Option<&str>, b: &Value) -> Reply {
    call(app, "POST", "/v1/cards", auth, Some(b)).await
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn create_returns_urls_and_stores_only_card_fields(pool: PgPool) {
    let app = router(&pool, config(None));
    let r = create(&app, None, &body()).await;
    assert_eq!(r.status, StatusCode::CREATED, "{}", r.json);
    let id = r.json["id"].as_str().unwrap();
    assert!(crate::twins::is_upload_id(id));
    assert_eq!(r.json["delete_token"].as_str().unwrap().len(), 43);
    let base = Config::for_tests()
        .public_base_url
        .as_str()
        .trim_end_matches('/')
        .to_owned();
    assert_eq!(
        r.json["readme_url"],
        format!("{base}/v1/cards/{id}/readme.svg")
    );
    assert_eq!(r.json["og_url"], format!("{base}/v1/cards/{id}/og.png"));
    assert_eq!(r.json["share_url"], format!("{base}/s/{id}"));

    let (hash, owner): (Vec<u8>, Option<Vec<u8>>) =
        sqlx::query_as("select delete_token_hash, owner_hmac from cards where id = $1")
            .bind(id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_ne!(hash, r.json["delete_token"].as_str().unwrap().as_bytes());
    assert!(owner.is_none(), "no GitHub header, no binding");
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn input_validation(pool: PgPool) {
    let app = router(&pool, config(None));
    let cases: Vec<(&str, Value, &str)> = vec![
        ("overlong verdict", json!("字".repeat(41)), "/verdict"),
        ("overlong code points", json!("a".repeat(201)), "/verdict"),
        ("newline", json!("第一行\n第二行"), "/verdict"),
        ("control char", json!("bell\u{7}"), "/verdict"),
        ("bidi override", json!("abc\u{202E}def"), "/verdict"),
        (
            "github token",
            json!("我的 ghp_A1b2C3d4E5f6G7h8I9j0K1"),
            "/verdict",
        ),
        ("aws key", json!("AKIAIOSFODNN7EXAMPLE"), "/verdict"),
        (
            "private key",
            json!("-----BEGIN RSA PRIVATE KEY"),
            "/verdict",
        ),
        ("url", json!("看 https://evil.example"), "/verdict"),
        ("email", json!("寫信 me@example.com"), "/verdict"),
    ];
    for (what, verdict, pointer) in cases {
        let mut b = body();
        b["verdict"] = verdict;
        let r = create(&app, None, &b).await;
        assert!(
            r.status == StatusCode::UNPROCESSABLE_ENTITY || r.status == StatusCode::BAD_REQUEST,
            "{what}: {}",
            r.status
        );
        if r.status == StatusCode::UNPROCESSABLE_ENTITY {
            assert_eq!(r.json["errors"][0]["pointer"], pointer, "{what}");
            // The rejection never echoes the text.
            assert!(!r.json.to_string().contains("EXAMPLE"), "{what}");
        }
    }

    let field_cases: Vec<(&str, &str, Value)> = vec![
        ("bad persona", "persona", json!("XXXX")),
        ("unknown celebrity", "celebrity_id", json!("nobody-at-all")),
        ("unknown agent", "verdict_agent", json!(9999)),
        ("negative agent", "verdict_agent", json!(-1)),
        ("display name charset", "display_name", json!("名字")),
        ("display name length", "display_name", json!("a".repeat(40))),
        (
            "display name control",
            "display_name",
            json!("octo\u{0}cat"),
        ),
    ];
    for (what, key, value) in field_cases {
        let mut b = body();
        b[key] = value;
        let r = create(&app, None, &b).await;
        assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY, "{what}");
        assert_eq!(r.json["errors"][0]["pointer"], format!("/{key}"), "{what}");
    }

    let mut b = body();
    b["display_name_html"] = json!("<b>");
    assert_eq!(
        create(&app, None, &b).await.status,
        StatusCode::BAD_REQUEST,
        "unknown field"
    );
    let mut b = body();
    b["card_kind"] = json!("poster");
    assert_eq!(
        create(&app, None, &b).await.status,
        StatusCode::BAD_REQUEST,
        "bad kind"
    );
    let mut b = body();
    b.as_object_mut().unwrap().remove("persona");
    assert_eq!(
        create(&app, None, &b).await.status,
        StatusCode::BAD_REQUEST,
        "missing persona"
    );

    let count: i64 = sqlx::query_scalar("select count(*) from cards")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(count, 0, "nothing rejected was stored");
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn minimal_card_without_optional_fields(pool: PgPool) {
    let app = router(&pool, config(None));
    let r = create(
        &app,
        None,
        &json!({"card_kind": "og", "persona": "LAFJ", "persona_basis": "quiz"}),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED, "{}", r.json);
    let id = r.json["id"].as_str().unwrap();
    let (s, _, _) = get(&app, &format!("/v1/cards/{id}/og.png")).await;
    assert_eq!(s, StatusCode::OK);
    let (s, _, html) = get(&app, &format!("/s/{id}")).await;
    assert_eq!(s, StatusCode::OK);
    assert!(
        String::from_utf8(html)
            .unwrap()
            .contains("utm_content=card-og")
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn images_and_landing(pool: PgPool) {
    let app = router(&pool, config(None));
    let r = create(&app, None, &body()).await;
    let id = r.json["id"].as_str().unwrap().to_owned();

    let (s, h, svg) = get(&app, &format!("/v1/cards/{id}/readme.svg")).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(header(&h, "content-type"), "image/svg+xml");
    assert_eq!(header(&h, "cache-control"), "public, max-age=300");
    assert_eq!(
        header(&h, "content-security-policy"),
        "default-src 'none'; style-src 'unsafe-inline'"
    );
    assert_eq!(header(&h, "cross-origin-resource-policy"), "cross-origin");
    let svg = String::from_utf8(svg).unwrap();
    assert!(svg.starts_with("<svg") && svg.contains("width=\"495\" height=\"195\""));
    assert!(!svg.contains("<text") && !svg.contains("<script"));

    let (s, h, png) = get(&app, &format!("/v1/cards/{id}/og.png")).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(header(&h, "content-type"), "image/png");
    assert_eq!(header(&h, "cache-control"), "public, max-age=86400");
    assert_eq!(header(&h, "cross-origin-resource-policy"), "cross-origin");
    let pixmap = resvg::tiny_skia::Pixmap::decode_png(&png).unwrap();
    assert_eq!((pixmap.width(), pixmap.height()), (1200, 630));
    // Served again from the cache, byte for byte.
    let (_, _, again) = get(&app, &format!("/v1/cards/{id}/og.png")).await;
    assert_eq!(png, again);

    let (s, h, html) = get(&app, &format!("/s/{id}")).await;
    assert_eq!(s, StatusCode::OK);
    assert!(header(&h, "content-type").starts_with("text/html"));
    assert_eq!(header(&h, "cross-origin-resource-policy"), "cross-origin");
    let csp = header(&h, "content-security-policy");
    assert!(
        csp.starts_with("default-src 'none'; script-src 'sha256-"),
        "{csp}"
    );
    let html = String::from_utf8(html).unwrap();
    let base = Config::for_tests()
        .public_base_url
        .as_str()
        .trim_end_matches('/')
        .to_owned();
    for needle in [
        "<meta property=\"og:title\" content=\"HDMI ",
        "<meta property=\"og:description\" content=\"",
        &format!("<meta property=\"og:image\" content=\"{base}/v1/cards/{id}/og.png\">"),
        "<meta name=\"twitter:card\" content=\"summary_large_image\">",
        "<meta http-equiv=\"refresh\" content=\"0;url=",
        "location.replace(",
    ] {
        assert!(html.contains(needle), "missing {needle}");
    }
    let frontend = Config::for_tests().frontend_url;
    let mut target = frontend.clone();
    target
        .query_pairs_mut()
        .append_pair("utm_source", "unwrapped")
        .append_pair("utm_medium", "link")
        .append_pair("utm_content", "card-c");
    let target_json = serde_json::to_string(target.as_str()).unwrap();
    assert!(
        html.contains(&format!(
            "location.replace({})",
            target_json.replace('&', "\\u0026")
        )),
        "JS redirect to {target}"
    );
    assert!(html.contains("utm_source=unwrapped&#38;utm_medium=link&#38;utm_content=card-c"));
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn unknown_and_malformed_ids_are_404(pool: PgPool) {
    let app = router(&pool, config(None));
    for uri in [
        "/v1/cards/AAAAAAAAAAAAAAAAAAAAAA/readme.svg",
        "/v1/cards/AAAAAAAAAAAAAAAAAAAAAA/og.png",
        "/s/AAAAAAAAAAAAAAAAAAAAAA",
        "/s/short",
        "/v1/cards/..%2F..%2Fetc/og.png",
    ] {
        let (s, _, _) = get(&app, uri).await;
        assert_eq!(s, StatusCode::NOT_FOUND, "{uri}");
    }
    let r = call(
        &app,
        "DELETE",
        "/v1/cards/AAAAAAAAAAAAAAAAAAAAAA",
        Some(&bearer(&"A".repeat(43))),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn delete_with_token_then_410_and_cache_invalidated(pool: PgPool) {
    let app = router(&pool, config(None));
    let r = create(&app, None, &body()).await;
    let id = r.json["id"].as_str().unwrap().to_owned();
    let token = r.json["delete_token"].as_str().unwrap().to_owned();

    // Warm the cache.
    for path in ["readme.svg", "og.png"] {
        let (s, _, _) = get(&app, &format!("/v1/cards/{id}/{path}")).await;
        assert_eq!(s, StatusCode::OK);
    }

    let uri = format!("/v1/cards/{id}");
    assert_eq!(
        call(&app, "DELETE", &uri, None, None).await.status,
        StatusCode::UNAUTHORIZED
    );
    let other = crate::core::delete_token::DeleteToken::generate();
    assert_eq!(
        call(&app, "DELETE", &uri, Some(&bearer(other.as_str())), None)
            .await
            .status,
        StatusCode::UNAUTHORIZED,
        "wrong token"
    );
    assert_eq!(
        call(&app, "DELETE", &uri, Some("Bearer short"), None)
            .await
            .status,
        StatusCode::UNAUTHORIZED,
        "malformed token"
    );
    let (s, _, _) = get(&app, &format!("/v1/cards/{id}/og.png")).await;
    assert_eq!(s, StatusCode::OK, "still there after failed deletes");

    let r = call(&app, "DELETE", &uri, Some(&bearer(&token)), None).await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);

    for path in ["readme.svg", "og.png"] {
        let (s, h, b) = get(&app, &format!("/v1/cards/{id}/{path}")).await;
        assert_eq!(s, StatusCode::GONE, "{path} after delete");
        assert_eq!(header(&h, "content-type"), "application/problem+json");
        let problem: Value = serde_json::from_slice(&b).unwrap();
        assert!(problem["type"].as_str().unwrap().ends_with("/gone"));
    }
    let (s, h, html) = get(&app, &format!("/s/{id}")).await;
    assert_eq!(s, StatusCode::GONE);
    assert!(header(&h, "content-type").starts_with("text/html"));
    let html = String::from_utf8(html).unwrap();
    let home = Config::for_tests().frontend_url;
    assert!(
        html.contains(&format!("content=\"0;url={home}\"")),
        "redirects home"
    );
    assert!(!html.contains("og:image"), "no preview for a deleted card");
    assert!(!html.contains("utm_"), "plain home");

    // Content wiped, tombstone kept.
    let (persona, verdict, celebrity, deleted): (
        Option<String>,
        Option<String>,
        Option<String>,
        bool,
    ) = sqlx::query_as(
        "select persona, verdict, celebrity_id, deleted_at is not null from cards where id = $1",
    )
    .bind(&id)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(
        (persona, verdict, celebrity, deleted),
        (None, None, None, true)
    );

    // Idempotent with the right token.
    let r = call(&app, "DELETE", &uri, Some(&bearer(&token)), None).await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
}

/// The cache is per instance; a second instance that cached the image before the delete must
/// still answer 410, because every request reads the row first.
#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn other_instance_cache_does_not_outlive_delete(pool: PgPool) {
    let a = router(&pool, config(None));
    let b = router(&pool, config(None));
    let r = create(&a, None, &body()).await;
    let id = r.json["id"].as_str().unwrap().to_owned();
    let token = r.json["delete_token"].as_str().unwrap().to_owned();
    let (s, _, _) = get(&b, &format!("/v1/cards/{id}/og.png")).await;
    assert_eq!(s, StatusCode::OK, "instance b caches the image");
    let r = call(
        &a,
        "DELETE",
        &format!("/v1/cards/{id}"),
        Some(&bearer(&token)),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let (s, _, _) = get(&b, &format!("/v1/cards/{id}/og.png")).await;
    assert_eq!(s, StatusCode::GONE);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn delete_with_github_identity(pool: PgPool) {
    let gh = github_users([7, 8]).await;
    let app = router(&pool, config(Some(&gh)));

    // Bound card: created with GitHub user 7.
    let r = create(&app, Some(&github(7)), &body()).await;
    assert_eq!(r.status, StatusCode::CREATED, "{}", r.json);
    let bound = r.json["id"].as_str().unwrap().to_owned();
    let owner: Option<Vec<u8>> = sqlx::query_scalar("select owner_hmac from cards where id = $1")
        .bind(&bound)
        .fetch_one(&pool)
        .await
        .unwrap();
    let expected = crate::github::identity_hmac(config(None).hmac_secret.expose(), 7);
    assert_eq!(
        owner.as_deref(),
        Some(expected.as_bytes().as_slice()),
        "HMAC, not the id"
    );

    // Unbound card.
    let r = create(&app, None, &body()).await;
    let unbound = r.json["id"].as_str().unwrap().to_owned();

    // A bad GitHub token on create is 401 and stores nothing.
    let r = create(&app, Some("GitHub gh-404"), &body()).await;
    assert_eq!(r.status, StatusCode::UNAUTHORIZED);
    let r = create(&app, Some("Basic abc"), &body()).await;
    assert_eq!(
        r.status,
        StatusCode::UNAUTHORIZED,
        "other schemes are refused"
    );

    let (s, _, _) = get(&app, &format!("/v1/cards/{bound}/readme.svg")).await;
    assert_eq!(s, StatusCode::OK);

    let uri = format!("/v1/cards/{bound}");
    assert_eq!(
        call(&app, "DELETE", &uri, Some(&github(8)), None)
            .await
            .status,
        StatusCode::FORBIDDEN,
        "another account"
    );
    assert_eq!(
        call(&app, "DELETE", &uri, Some("GitHub gh-404"), None)
            .await
            .status,
        StatusCode::UNAUTHORIZED,
        "GitHub refuses the token"
    );
    assert_eq!(
        call(
            &app,
            "DELETE",
            &format!("/v1/cards/{unbound}"),
            Some(&github(7)),
            None
        )
        .await
        .status,
        StatusCode::FORBIDDEN,
        "unbound card"
    );
    assert_eq!(
        call(&app, "DELETE", &uri, Some(&github(7)), None)
            .await
            .status,
        StatusCode::NO_CONTENT,
        "owner"
    );
    let (s, _, _) = get(&app, &format!("/v1/cards/{bound}/readme.svg")).await;
    assert_eq!(s, StatusCode::GONE);
    let (s, _, _) = get(&app, &format!("/s/{bound}")).await;
    assert_eq!(s, StatusCode::GONE);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn bind_and_delete_with_an_identity_ticket(pool: PgPool) {
    // GitHub knows nobody: tickets are checked without it.
    let gh = github_users([]).await;
    let app = router(&pool, config(Some(&gh)));

    let r = create(&app, Some(&ticket(7)), &body()).await;
    assert_eq!(r.status, StatusCode::CREATED, "{}", r.json);
    let bound = r.json["id"].as_str().unwrap().to_owned();
    let owner: Option<Vec<u8>> = sqlx::query_scalar("select owner_hmac from cards where id = $1")
        .bind(&bound)
        .fetch_one(&pool)
        .await
        .unwrap();
    let expected = crate::github::identity_hmac(config(None).hmac_secret.expose(), 7);
    assert_eq!(owner.as_deref(), Some(expected.as_bytes().as_slice()));

    let expired = ticket_at(
        7,
        std::time::SystemTime::now() - crate::github::ticket::TICKET_TTL,
    );
    let r = create(&app, Some(&expired), &body()).await;
    assert_eq!(
        r.status,
        StatusCode::UNAUTHORIZED,
        "expired ticket on create"
    );

    let uri = format!("/v1/cards/{bound}");
    for (auth, status) in [
        (ticket(8), StatusCode::FORBIDDEN),
        (expired, StatusCode::UNAUTHORIZED),
        ("Ticket forged".to_owned(), StatusCode::UNAUTHORIZED),
        (ticket(7), StatusCode::NO_CONTENT),
    ] {
        assert_eq!(
            call(&app, "DELETE", &uri, Some(&auth), None).await.status,
            status,
            "{auth}"
        );
    }
    let (s, _, _) = get(&app, &format!("/v1/cards/{bound}/readme.svg")).await;
    assert_eq!(s, StatusCode::GONE);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn feature_off_answers_404(pool: PgPool) {
    let mut c = config(None);
    c.features = Features {
        cards: false,
        ..Features::ALL
    };
    let app = router(&pool, c);
    let r = create(&app, None, &body()).await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);
    assert_eq!(r.slug(), "feature-off");
    for uri in [
        "/v1/cards/AAAAAAAAAAAAAAAAAAAAAA/og.png",
        "/s/AAAAAAAAAAAAAAAAAAAAAA",
    ] {
        let (s, _, b) = get(&app, uri).await;
        assert_eq!(s, StatusCode::NOT_FOUND);
        assert!(
            String::from_utf8(b).unwrap().contains("feature-off"),
            "{uri}"
        );
    }
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn create_rate_limit_fits_the_venue_nat(pool: PgPool) {
    let app = router(&pool, config(None));
    let send = || {
        let mut req = crate::twins::test_support::request("POST", "/v1/cards", None, Some(&body()));
        req.extensions_mut()
            .insert(ConnectInfo(std::net::SocketAddr::from(([10, 77, 0, 1], 1))));
        req
    };
    for i in 0..super::super::CREATE_BURST {
        let r = crate::twins::test_support::send(&app, send()).await;
        assert_eq!(
            r.status,
            StatusCode::CREATED,
            "request {i} within the burst"
        );
    }
    let r = crate::twins::test_support::send(&app, send()).await;
    assert_eq!(r.status, StatusCode::TOO_MANY_REQUESTS);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_5_verdict_bypasses_are_refused(pool: PgPool) {
    // evidence/D3/cards.txt C1: both were 201 and drawn on public images.
    let app = router(&pool, config(None));
    for (verdict, detail) in [
        ("快來 ｅｖｉｌ．ｃｏｍ 領獎", "must not contain links"),
        (
            "what the fuck 這 agent",
            "contains a word that is not allowed",
        ),
        ("寫信 me＠evil．com", "must not contain email addresses"),
    ] {
        let mut b = body();
        b["verdict"] = json!(verdict);
        let r = create(&app, None, &b).await;
        assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY, "{verdict}");
        assert_eq!(r.json["errors"][0]["pointer"], "/verdict");
        assert_eq!(r.json["errors"][0]["detail"], detail);
    }
    let stored: i64 = sqlx::query_scalar("select count(*) from cards")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stored, 0);
}
