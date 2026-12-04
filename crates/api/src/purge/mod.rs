//! Scheduled purge of all user data after the event (B6b).

use crate::AppState;

#[derive(Debug, thiserror::Error)]
pub enum PurgeError {
    #[error("database error: {0}")]
    Database(#[from] sqlx::Error),
}

/// Runs one purge pass. Stub: does nothing yet.
pub async fn run(_state: &AppState) -> Result<(), PurgeError> {
    Ok(())
}
