use serde_json::{Value, json};
use sqlx::PgPool;

use super::test_support::{bearer, call, config, router};
use super::*;
use crate::config::Features;

fn unit(axis: usize, scale: i16) -> Vec<i16> {
    let mut v = vec![0i16; VECTOR_LEN];
    v[axis] = scale;
    v
}

fn body(vector: &[i16], city: &str, gift: u16) -> Value {
    json!({ "vector": vector, "age_confirmed": true, "city": city, "gift_command": gift })
}

/// Inserts `n` participants directly; participant `i` points along axis `i % 32`.
async fn seed(pool: &PgPool, n: usize) {
    for i in 0..n {
        let token = DeleteToken::generate();
        sqlx::query(
            "insert into twins (id, vector, city, gift_command, delete_token_hash)
             values ($1, $2, $3, $4, $5)",
        )
        .bind(new_upload_id())
        .bind(unit(i % VECTOR_LEN, 1000))
        .bind(if i % 2 == 0 { "TPE" } else { "KHH" })
        .bind(i32::try_from(100 + i).unwrap())
        .bind(token.hash().as_slice())
        .execute(pool)
        .await
        .unwrap();
    }
}

#[test]
fn city_list_is_the_shared_file() {
    assert_eq!(CITY_CODES.len(), 23);
    for code in ["TPE", "NWT", "KHH", "LIE", "OVS"] {
        assert!(is_known_city(code), "{code}");
    }
    assert!(!is_known_city("XXX"));
    assert!(!is_known_city("tpe"));
    assert!(
        CITY_CODES
            .iter()
            .all(|c| c.len() == 3 && c.bytes().all(|b| b.is_ascii_uppercase()))
    );
}

#[test]
fn cosine_permille() {
    assert_eq!(similarity_permille(&unit(0, 5), &unit(0, 900)), 1000);
    assert_eq!(similarity_permille(&unit(0, 5), &unit(1, 5)), 0);
    assert_eq!(
        similarity_permille(&unit(0, 5), &unit(0, -5)),
        0,
        "negative clamps to 0"
    );
    assert_eq!(similarity_permille(&[0; 32], &unit(0, 5)), 0, "zero vector");
    let mut half = unit(0, 100);
    half[1] = 100;
    assert_eq!(similarity_permille(&half, &unit(0, 1)), 707);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn age_gate_and_validation(pool: PgPool) {
    let app = router(&pool, config(None));
    let mut b = body(&unit(0, 1), "TPE", 1);

    b["age_confirmed"] = json!(false);
    let r = call(&app, "POST", "/v1/twins", None, Some(&b)).await;
    assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(r.slug(), "validation");
    assert_eq!(r.json["errors"][0]["pointer"], "/age_confirmed");

    b.as_object_mut().unwrap().remove("age_confirmed");
    let r = call(&app, "POST", "/v1/twins", None, Some(&b)).await;
    assert_eq!(r.status, StatusCode::BAD_REQUEST, "missing age_confirmed");

    let mut b = body(&unit(0, 1), "XXX", 1);
    let r = call(&app, "POST", "/v1/twins", None, Some(&b)).await;
    assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(r.json["errors"][0]["pointer"], "/city");

    b["city"] = json!("TPE");
    b["vector"] = json!(vec![1; 31]);
    let r = call(&app, "POST", "/v1/twins", None, Some(&b)).await;
    assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(r.json["errors"][0]["pointer"], "/vector");

    b["vector"] = json!(vec![40000; 32]);
    let r = call(&app, "POST", "/v1/twins", None, Some(&b)).await;
    assert_eq!(r.status, StatusCode::BAD_REQUEST, "i16 overflow");

    b["vector"] = json!(vec![1; 32]);
    b["extra"] = json!("x");
    let r = call(&app, "POST", "/v1/twins", None, Some(&b)).await;
    assert_eq!(r.status, StatusCode::BAD_REQUEST, "unknown field");

    let count: i64 = sqlx::query_scalar("select count(*) from twins")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(count, 0, "nothing stored for refused requests");
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn waits_until_twenty_then_matches_nearest(pool: PgPool) {
    let app = router(&pool, config(None));
    seed(&pool, 18).await;

    // 19th participant: still waiting.
    let r = call(
        &app,
        "POST",
        "/v1/twins",
        None,
        Some(&body(&unit(3, 7), "HSZ", 9)),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED);
    assert_eq!(r.json["status"], "waiting");
    assert_eq!(r.json["match"], Value::Null);
    assert_eq!(r.json["delete_token"].as_str().unwrap().len(), 43);
    let waiting_id = r.json["id"].as_str().unwrap().to_owned();
    let waiting_token = r.json["delete_token"].as_str().unwrap().to_owned();

    // 20th: points mostly along axis 5 (seeded participant 5: KHH, gift 105).
    let mut v = unit(5, 900);
    v[6] = 100;
    let r = call(&app, "POST", "/v1/twins", None, Some(&body(&v, "OVS", 42))).await;
    assert_eq!(r.status, StatusCode::CREATED);
    assert_eq!(r.json["status"], "matched");
    let m = &r.json["match"];
    assert_eq!(m["city"], "KHH");
    assert_eq!(m["gift_command"], 105);
    assert_eq!(m["similarity"], 994);
    // Nothing that identifies or reaches the other person.
    let keys: Vec<&String> = m.as_object().unwrap().keys().collect();
    assert_eq!(keys, ["city", "gift_command", "similarity"]);

    // The earlier participant re-checks and is now matched with the axis-3 seed (KHH, 103),
    // a perfect match, not with the newcomer.
    let r = call(
        &app,
        "GET",
        &format!("/v1/twins/{waiting_id}"),
        Some(&bearer(&waiting_token)),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::OK);
    assert_eq!(r.json["status"], "matched");
    assert_eq!(r.json["match"]["gift_command"], 103);
    assert_eq!(r.json["match"]["similarity"], 1000);
    assert!(r.json.get("id").is_none());
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn delete_with_bearer(pool: PgPool) {
    let app = router(&pool, config(None));
    let r = call(
        &app,
        "POST",
        "/v1/twins",
        None,
        Some(&body(&unit(0, 1), "TPE", 1)),
    )
    .await;
    let id = r.json["id"].as_str().unwrap().to_owned();
    let token = r.json["delete_token"].as_str().unwrap().to_owned();
    let uri = format!("/v1/twins/{id}");

    let r = call(&app, "DELETE", &uri, None, None).await;
    assert_eq!(r.status, StatusCode::UNAUTHORIZED);
    let other = DeleteToken::generate();
    let r = call(&app, "DELETE", &uri, Some(&bearer(other.as_str())), None).await;
    assert_eq!(r.status, StatusCode::UNAUTHORIZED);
    let r = call(
        &app,
        "DELETE",
        "/v1/twins/AAAAAAAAAAAAAAAAAAAAAA",
        Some(&bearer(&token)),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);

    let r = call(&app, "DELETE", &uri, Some(&bearer(&token)), None).await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let left: i64 = sqlx::query_scalar("select count(*) from twins")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(left, 0);
    let r = call(&app, "GET", &uri, Some(&bearer(&token)), None).await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn feature_off_is_404(pool: PgPool) {
    let mut c = config(None);
    c.features = Features {
        twins: false,
        ..Features::ALL
    };
    let app = router(&pool, c);
    let r = call(
        &app,
        "POST",
        "/v1/twins",
        None,
        Some(&body(&unit(0, 1), "TPE", 1)),
    )
    .await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);
    assert_eq!(r.slug(), "feature-off");
}
