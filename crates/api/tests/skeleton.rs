use axum::body::Body;
use axum::http::{Request, StatusCode};
use sqlx::postgres::PgPoolOptions;
use tower::ServiceExt;
use unwrapped_api::config::Config;
use unwrapped_api::{AppState, app, purge};

fn state() -> AppState {
    // Lazy pool: never connects unless a handler touches the database.
    let db = PgPoolOptions::new()
        .connect_lazy("postgres://unused:unused@localhost:1/unused")
        .expect("valid url");
    AppState::new(Config::for_tests(), db)
}

#[tokio::test]
async fn health_reports_unreachable_database() {
    // The lazy pool points at a closed port, so health must report 503, not 200.
    let (router, _) = app(state());
    let res = router
        .oneshot(Request::get("/v1/health").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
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
