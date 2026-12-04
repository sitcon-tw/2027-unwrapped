use axum::body::Body;
use axum::http::{Request, StatusCode};
use sqlx::postgres::PgPoolOptions;
use tower::ServiceExt;
use unwrapped_api::{AppState, app, purge};

fn state() -> AppState {
    // Lazy pool: never connects unless a handler touches the database.
    let db = PgPoolOptions::new()
        .connect_lazy("postgres://unused:unused@localhost:1/unused")
        .expect("valid url");
    AppState {
        db,
        http: reqwest::Client::new(),
    }
}

#[tokio::test]
async fn health_responds_ok() {
    let (router, _) = app(state());
    let res = router
        .oneshot(Request::get("/v1/health").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
}

#[tokio::test]
async fn openapi_lists_composed_routes() {
    let (_, api) = app(state());
    assert!(api.paths.paths.contains_key("/v1/health"));
}

#[tokio::test]
async fn purge_stub_runs() {
    purge::run(&state()).await.unwrap();
}
