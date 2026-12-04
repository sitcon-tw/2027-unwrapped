use std::net::SocketAddr;
use std::process::ExitCode;
use std::time::Duration;

use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::EnvFilter;
use unwrapped_api::config::Config;
use unwrapped_api::{AppState, MIGRATOR, app};

fn port() -> u16 {
    std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8080)
}

fn main() -> ExitCode {
    let runtime = tokio::runtime::Runtime::new().expect("tokio runtime");
    // `unwrapped-api healthcheck`: the image's HEALTHCHECK (distroless has no curl).
    if std::env::args().nth(1).as_deref() == Some("healthcheck") {
        return runtime.block_on(healthcheck());
    }
    runtime.block_on(serve())
}

async fn healthcheck() -> ExitCode {
    let url = format!("http://127.0.0.1:{}/v1/health", port());
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(3))
        .build()
        .expect("client");
    match client.get(url).send().await {
        Ok(res) if res.status().is_success() => ExitCode::SUCCESS,
        _ => ExitCode::FAILURE,
    }
}

async fn serve() -> ExitCode {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let config = match Config::from_env() {
        Ok(config) => config,
        Err(error) => {
            // Messages name variables, never their values.
            tracing::error!("{error}");
            return ExitCode::FAILURE;
        }
    };
    tracing::info!(
        env = ?config.app_env,
        features = ?config.features,
        origins = ?config.cors.origins,
        patterns = config.cors.patterns.len(),
        trusted_proxies = config.trusted_proxies.len(),
        "configuration loaded"
    );

    let db = match PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(5))
        .connect(config.database_url.expose())
        .await
    {
        Ok(db) => db,
        Err(error) => {
            tracing::error!(%error, "cannot connect to the database");
            return ExitCode::FAILURE;
        }
    };
    if let Err(error) = MIGRATOR.run(&db).await {
        tracing::error!(%error, "migrations failed");
        return ExitCode::FAILURE;
    }

    let state = AppState::new(config, db);
    unwrapped_api::purge::spawn(state.clone());
    let (router, _api) = app(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port()));
    let listener = match tokio::net::TcpListener::bind(addr).await {
        Ok(l) => l,
        Err(error) => {
            tracing::error!(%error, %addr, "cannot bind");
            return ExitCode::FAILURE;
        }
    };
    tracing::info!(%addr, "listening");
    let served = axum::serve(
        listener,
        router.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await;
    match served {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            tracing::error!(%error, "server error");
            ExitCode::FAILURE
        }
    }
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let term = async {
        if let Ok(mut s) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            s.recv().await;
        }
    };
    #[cfg(not(unix))]
    let term = std::future::pending::<()>();
    tokio::select! {
        () = ctrl_c => {},
        () = term => {},
    }
    tracing::info!("shutting down");
}
