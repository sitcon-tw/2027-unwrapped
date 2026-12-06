use serde_json::{Value, json};
use sqlx::PgPool;

use super::*;
use crate::twins::test_support::{
    bearer, call, config, github, github_users, router, ticket, ticket_at,
};

fn member(persona: &str, commits: u32, question: Option<u16>) -> Value {
    json!({ "persona": persona, "commits": commits, "top_question_type": question })
}

async fn create_group(app: &axum::Router, who: u64, name: &str) -> String {
    let r = call(
        app,
        "POST",
        "/v1/groups",
        Some(&github(who)),
        Some(&json!({ "name": name })),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED, "{:?}", r.json);
    r.json["code"].as_str().unwrap().to_owned()
}

#[test]
fn codes_are_pronounceable_and_valid() {
    for _ in 0..200 {
        let code = random_code();
        assert!(is_group_code(&code), "{code}");
    }
    assert!(is_group_code("orbit-lavender-42"));
    for bad in [
        "orbit-lavender-4",
        "Orbit-lavender-42",
        "orbit-42",
        "a-b-c-12",
        "orbit-lavender-42x",
    ] {
        assert!(!is_group_code(bad), "{bad}");
    }
    assert!(is_persona("HDMI") && is_persona("LAFJ"));
    assert!(!is_persona("XDMI") && !is_persona("HDM") && !is_persona("hdmi"));
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn create_needs_github_and_is_limited_to_three_a_day(pool: PgPool) {
    let gh = github_users([1, 2]).await;
    let app = router(&pool, config(Some(&gh)));

    let r = call(
        &app,
        "POST",
        "/v1/groups",
        None,
        Some(&json!({ "name": "SITCON" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::UNAUTHORIZED);
    let r = call(
        &app,
        "POST",
        "/v1/groups",
        Some("GitHub nope"),
        Some(&json!({ "name": "SITCON" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::UNAUTHORIZED);
    let r = call(
        &app,
        "POST",
        "/v1/groups",
        Some(&github(1)),
        Some(&json!({ "name": "  " })),
    )
    .await;
    assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY);
    let r = call(
        &app,
        "POST",
        "/v1/groups",
        Some(&github(1)),
        Some(&json!({ "name": "x".repeat(41) })),
    )
    .await;
    assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY);

    let r = call(
        &app,
        "POST",
        "/v1/groups",
        Some(&github(1)),
        Some(&json!({ "name": " 中原資工 " })),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED);
    assert_eq!(r.json["name"], "中原資工");
    assert!(is_group_code(r.json["code"].as_str().unwrap()));
    create_group(&app, 1, "B").await;
    create_group(&app, 1, "C").await;

    let r = call(
        &app,
        "POST",
        "/v1/groups",
        Some(&github(1)),
        Some(&json!({ "name": "D" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(r.slug(), "rate-limited");
    let retry: u64 = r.headers["retry-after"].to_str().unwrap().parse().unwrap();
    assert!((86_000..=86_400).contains(&retry), "{retry}");

    // Another identity has its own quota; an old group no longer counts.
    create_group(&app, 2, "E").await;
    sqlx::query("update groups set created_at = now() - interval '25 hours' where name = 'B'")
        .execute(&pool)
        .await
        .unwrap();
    create_group(&app, 1, "F").await;

    // Only HMAC(github id) is stored.
    let creators: Vec<Vec<u8>> = sqlx::query_scalar("select distinct creator_hmac from groups")
        .fetch_all(&pool)
        .await
        .unwrap();
    assert_eq!(creators.len(), 2);
    assert!(creators.iter().all(|c| c.len() == 32));
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn join_dedupes_by_identity_and_updates(pool: PgPool) {
    let gh = github_users([1, 2]).await;
    let app = router(&pool, config(Some(&gh)));
    let code = create_group(&app, 1, "SITCON").await;
    let uri = format!("/v1/groups/{code}/members");

    let r = call(
        &app,
        "POST",
        "/v1/groups/nope-nope-00/members",
        Some(&github(1)),
        Some(&member("HDMI", 1, None)),
    )
    .await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);
    let r = call(&app, "POST", &uri, None, Some(&member("HDMI", 1, None))).await;
    assert_eq!(r.status, StatusCode::UNAUTHORIZED);
    let r = call(
        &app,
        "POST",
        &uri,
        Some(&github(1)),
        Some(&member("XXXX", 1, None)),
    )
    .await;
    assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY);
    let r = call(
        &app,
        "POST",
        &uri,
        Some(&github(1)),
        Some(&member("HDMI", 1_000_001, None)),
    )
    .await;
    assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY);

    let r = call(
        &app,
        "POST",
        &uri,
        Some(&github(1)),
        Some(&member("HDMI", 10, Some(1))),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED);
    assert_eq!(r.json["members"], 1);
    assert_eq!(r.json["delete_token"].as_str().unwrap().len(), 43);

    let r = call(
        &app,
        "POST",
        &uri,
        Some(&github(1)),
        Some(&member("LAFJ", 99, None)),
    )
    .await;
    assert_eq!(r.status, StatusCode::OK, "same identity again");
    assert_eq!(r.json["members"], 1);
    assert!(r.json.get("delete_token").is_none());

    let r = call(
        &app,
        "POST",
        &uri,
        Some(&github(2)),
        Some(&member("HDMI", 5, Some(2))),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED);
    assert_eq!(r.json["members"], 2);

    let row: (String, i32, Option<i32>) = sqlx::query_as(
        "select persona, commits, top_question_type from group_members order by commits desc limit 1",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(
        row,
        ("LAFJ".to_owned(), 99, None),
        "rejoin replaced the values"
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn aggregate_hidden_until_ten_members(pool: PgPool) {
    let gh = github_users(1..=11).await;
    let app = router(&pool, config(Some(&gh)));
    let code = create_group(&app, 1, "SITCON").await;
    let uri = format!("/v1/groups/{code}");

    let unknown = call(&app, "GET", "/v1/groups/nope-nope-00", None, None).await;
    assert_eq!(unknown.status, StatusCode::NOT_FOUND);
    let empty = call(&app, "GET", &uri, None, None).await;
    assert_eq!(empty.status, StatusCode::NOT_FOUND);
    assert_eq!(
        empty.json["title"], unknown.json["title"],
        "indistinguishable from unknown"
    );
    assert_eq!(empty.json["detail"], unknown.json["detail"]);

    for who in 1..=9u64 {
        let persona = if who <= 6 { "HDMI" } else { "LAFJ" };
        let question = match who {
            1..=4 => Some(1),
            5..=7 => Some(3),
            _ => None,
        };
        let r = call(
            &app,
            "POST",
            &format!("{uri}/members"),
            Some(&github(who)),
            Some(&member(persona, u32::try_from(who * 10).unwrap(), question)),
        )
        .await;
        assert_eq!(r.status, StatusCode::CREATED);
    }
    // A repeated join does not count twice.
    let r = call(
        &app,
        "POST",
        &format!("{uri}/members"),
        Some(&github(9)),
        Some(&member("LAFJ", 90, None)),
    )
    .await;
    assert_eq!(r.status, StatusCode::OK);
    assert_eq!(r.json["members"], 9);
    assert_eq!(
        call(&app, "GET", &uri, None, None).await.status,
        StatusCode::NOT_FOUND,
        "9 members"
    );

    let r = call(
        &app,
        "POST",
        &format!("{uri}/members"),
        Some(&github(10)),
        Some(&member("HAMJ", 100, Some(3))),
    )
    .await;
    assert_eq!(r.json["members"], 10);

    let r = call(&app, "GET", &uri, None, None).await;
    assert_eq!(r.status, StatusCode::OK);
    assert_eq!(
        r.json,
        json!({
            "code": code,
            "name": "SITCON",
            "members": 10,
            "personas": [
                { "persona": "HDMI", "count": 6 },
                { "persona": "LAFJ", "count": 3 },
                // A single HAMJ member is merged into `other` (D3-10).
                { "persona": "other", "count": 1 },
            ],
            "commits": 550,
            "question_types": [
                { "code": 1, "count": 4 },
                { "code": 3, "count": 4 },
            ],
        })
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn leave_with_github_or_token(pool: PgPool) {
    let gh = github_users([1, 2, 3]).await;
    let app = router(&pool, config(Some(&gh)));
    let code = create_group(&app, 1, "SITCON").await;
    let members = format!("/v1/groups/{code}/members");
    let me = format!("{members}/me");

    call(
        &app,
        "POST",
        &members,
        Some(&github(1)),
        Some(&member("HDMI", 1, None)),
    )
    .await;
    let r = call(
        &app,
        "POST",
        &members,
        Some(&github(2)),
        Some(&member("HDMI", 1, None)),
    )
    .await;
    let token = r.json["delete_token"].as_str().unwrap().to_owned();

    assert_eq!(
        call(&app, "DELETE", &me, None, None).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        call(&app, "DELETE", &me, Some("Bearer short"), None)
            .await
            .status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        call(&app, "DELETE", &me, Some("GitHub bad"), None)
            .await
            .status,
        StatusCode::UNAUTHORIZED
    );
    let other = DeleteToken::generate();
    assert_eq!(
        call(&app, "DELETE", &me, Some(&bearer(other.as_str())), None)
            .await
            .status,
        StatusCode::NOT_FOUND
    );
    assert_eq!(
        call(&app, "DELETE", &me, Some(&github(3)), None)
            .await
            .status,
        StatusCode::NOT_FOUND,
        "not a member"
    );
    // The token only works for its own group.
    let code2 = create_group(&app, 1, "Other").await;
    let r = call(
        &app,
        "DELETE",
        &format!("/v1/groups/{code2}/members/me"),
        Some(&bearer(&token)),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);

    assert_eq!(
        call(&app, "DELETE", &me, Some(&github(1)), None)
            .await
            .status,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        call(&app, "DELETE", &me, Some(&bearer(&token)), None)
            .await
            .status,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        call(&app, "DELETE", &me, Some(&bearer(&token)), None)
            .await
            .status,
        StatusCode::NOT_FOUND
    );

    let left: i64 = sqlx::query_scalar("select count(*) from group_members")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(left, 0);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn identity_tickets_work_like_the_github_token(pool: PgPool) {
    // GitHub knows nobody: every request below must be served from the ticket alone.
    let gh = github_users([]).await;
    let app = router(&pool, config(Some(&gh)));

    // Create and join with a ticket.
    let r = call(
        &app,
        "POST",
        "/v1/groups",
        Some(&ticket(7)),
        Some(&json!({ "name": "SITCON" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED, "{:?}", r.json);
    let code = r.json["code"].as_str().unwrap().to_owned();
    let members = format!("/v1/groups/{code}/members");
    let r = call(
        &app,
        "POST",
        &members,
        Some(&ticket(7)),
        Some(&member("HDMI", 3, None)),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED, "{:?}", r.json);
    // A ticket minted later for the same user is the same identity: an update, not a new member.
    let r = call(
        &app,
        "POST",
        &members,
        Some(&ticket(7)),
        Some(&member("LAFJ", 4, None)),
    )
    .await;
    assert_eq!(r.status, StatusCode::OK);
    assert_eq!(r.json["members"], 1);

    // Stored under the same HMAC a GitHub token for that user would give.
    let who =
        crate::github::identity_hmac(crate::config::Config::for_tests().hmac_secret.expose(), 7);
    let stored: Vec<u8> = sqlx::query_scalar("select member_hmac from group_members")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stored, who.as_bytes());
    let creator: Vec<u8> = sqlx::query_scalar("select creator_hmac from groups")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(creator, who.as_bytes());

    // Expired, forged and malformed tickets are 401, like a bad GitHub token.
    let expired = ticket_at(
        7,
        std::time::SystemTime::now() - crate::github::ticket::TICKET_TTL,
    );
    let valid = ticket(7);
    let mut forged = valid.clone().into_bytes();
    let i = "Ticket ".len() + 10;
    forged[i] = if forged[i] == b'A' { b'B' } else { b'A' };
    let forged = String::from_utf8(forged).unwrap();
    for bad in [expired.as_str(), forged.as_str(), "Ticket nope", "Ticket "] {
        let r = call(
            &app,
            "POST",
            &members,
            Some(bad),
            Some(&member("HDMI", 1, None)),
        )
        .await;
        assert_eq!(r.status, StatusCode::UNAUTHORIZED, "{bad}");
        assert_eq!(
            call(&app, "DELETE", &format!("{members}/me"), Some(bad), None)
                .await
                .status,
            StatusCode::UNAUTHORIZED,
            "{bad}"
        );
    }

    // Leave with a ticket.
    assert_eq!(
        call(
            &app,
            "DELETE",
            &format!("{members}/me"),
            Some(&ticket(7)),
            None
        )
        .await
        .status,
        StatusCode::NO_CONTENT
    );
    let left: i64 = sqlx::query_scalar("select count(*) from group_members")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(left, 0);
}

#[test]
fn d3_5_group_names_are_validated_and_screened() {
    for ok in [
        "中原資工",
        "SITCON 2027",
        "台大 CSIE 系學會",
        "R&D Club",
        "高中生程式社（北區）",
        "C++ 讀書會",
    ] {
        assert_eq!(clean_name(ok).unwrap(), ok);
    }
    assert_eq!(clean_name("  SITCON  ").unwrap(), "SITCON");
    for bad in [
        "ｅｖｉｌ．ｃｏｍ 社",
        "evil。com",
        "join me@evil.com",
        "靠北社",
        "fu\u{2060}ck club",
        "a\u{200B}b",
        "rtl \u{202E}club",
        "🚀 club",
        "x  y",
        "<script>",
        "",
    ] {
        let err = clean_name(bad).unwrap_err();
        assert_eq!(
            err.problem.errors.as_ref().unwrap()[0].pointer,
            "/name",
            "{bad:?}"
        );
    }
    assert!(clean_name(&"字".repeat(40)).is_ok());
    assert!(clean_name(&"字".repeat(41)).is_err());
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_5_bad_group_names_are_422_through_the_api(pool: PgPool) {
    let gh = github_users([1]).await;
    let app = router(&pool, config(Some(&gh)));
    for name in ["快來 ｅｖｉｌ．ｃｏｍ", "what the fuck"] {
        let r = call(
            &app,
            "POST",
            "/v1/groups",
            Some(&github(1)),
            Some(&json!({ "name": name })),
        )
        .await;
        assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY, "{name}");
    }
    let stored: i64 = sqlx::query_scalar("select count(*) from groups")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stored, 0);
}

#[test]
fn d3_10_rounding_and_suppression() {
    for (n, r) in [
        (0, 0),
        (5, 5),
        (99, 99),
        (100, 100),
        (550, 550),
        (937, 940),
        (1234, 1200),
        (995, 1000),
        (1_000_000, 1_000_000),
    ] {
        assert_eq!(round_2_sig(n), r, "{n}");
    }
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_10_nine_sybils_cannot_single_out_the_tenth_member(pool: PgPool) {
    // The report's attack: 9 accounts the attacker controls join with known values, then one
    // target joins; the aggregate minus the 9 known rows would be the target's row.
    let gh = github_users(1..=10).await;
    let app = router(&pool, config(Some(&gh)));
    let code = create_group(&app, 1, "Sybil").await;
    for who in 1..=9u64 {
        let r = call(
            &app,
            "POST",
            &format!("/v1/groups/{code}/members"),
            Some(&github(who)),
            Some(&member("HDMI", 100, Some(1))),
        )
        .await;
        assert_eq!(r.status, StatusCode::CREATED);
    }
    call(
        &app,
        "POST",
        &format!("/v1/groups/{code}/members"),
        Some(&github(10)),
        Some(&member("LAFJ", 37, Some(5))),
    )
    .await;

    let r = call(&app, "GET", &format!("/v1/groups/{code}"), None, None).await;
    assert_eq!(
        r.status,
        StatusCode::OK,
        "the 10-member threshold is unchanged"
    );
    assert_eq!(r.json["members"], 10);
    // The target's persona and question type are hidden in `other` / code 0.
    assert_eq!(
        r.json["personas"],
        json!([{ "persona": "HDMI", "count": 9 }, { "persona": "other", "count": 1 }])
    );
    assert_eq!(
        r.json["question_types"],
        json!([{ "code": 1, "count": 9 }, { "code": 0, "count": 1 }])
    );
    // 937 rounds to 940: subtracting the known 900 no longer gives the target's 37 commits.
    assert_eq!(r.json["commits"], 940);
    assert!(!r.json.to_string().contains("LAFJ"));
}
