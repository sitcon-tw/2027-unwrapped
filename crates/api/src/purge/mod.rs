//! Scheduled purge of event data (B6b).
//!
//! Every hour, once `PURGE_AFTER` (default 2027-03-13T23:59:59+08:00) has passed, twins, groups,
//! group members and questions are deleted. Cards are kept until their owner deletes them.
//! Each pass that runs after the deadline is recorded in `purge_runs`; `/v1/meta` reports the
//! latest finished one as `purge_last_run`.

#[cfg(test)]
mod tests;

use std::time::Duration;

use sqlx::PgPool;
use time::OffsetDateTime;

use crate::AppState;

/// How often the scheduler checks.
pub const INTERVAL: Duration = Duration::from_secs(60 * 60);

#[derive(Debug, thiserror::Error)]
pub enum PurgeError {
    #[error("database error: {0}")]
    Database(#[from] sqlx::Error),
}

/// Rows deleted by one pass.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct PurgeCounts {
    pub twins: u64,
    pub groups: u64,
    pub group_members: u64,
    pub questions: u64,
}

/// What a pass did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PurgeOutcome {
    /// `now` is before the deadline: nothing deleted, nothing recorded.
    NotYet,
    Purged(PurgeCounts),
}

/// Runs one pass as of `now` (injected so tests can move time).
pub async fn run_at(
    db: &PgPool,
    purge_after: OffsetDateTime,
    now: OffsetDateTime,
) -> Result<PurgeOutcome, PurgeError> {
    if now <= purge_after {
        return Ok(PurgeOutcome::NotYet);
    }
    let mut tx = db.begin().await?;
    let run_id: i64 = sqlx::query_scalar("insert into purge_runs default values returning id")
        .fetch_one(&mut *tx)
        .await?;
    let twins = sqlx::query("delete from twins")
        .execute(&mut *tx)
        .await?
        .rows_affected();
    // Members first so their count is reported (the foreign key would cascade anyway).
    let group_members = sqlx::query("delete from group_members")
        .execute(&mut *tx)
        .await?
        .rows_affected();
    let groups = sqlx::query("delete from groups")
        .execute(&mut *tx)
        .await?
        .rows_affected();
    let questions = sqlx::query("delete from questions")
        .execute(&mut *tx)
        .await?
        .rows_affected();
    sqlx::query("update purge_runs set finished_at = now() where id = $1")
        .bind(run_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    let counts = PurgeCounts {
        twins,
        groups,
        group_members,
        questions,
    };
    tracing::info!(
        twins,
        groups,
        group_members,
        questions,
        "purge: deleted event data"
    );
    Ok(PurgeOutcome::Purged(counts))
}

/// 410 Gone once `purge_after` has passed: twins, groups and questions stop storing new data,
/// so nothing arrives between the deadline and the next hourly purge (D3-11).
pub fn ensure_before_purge(
    config: &crate::config::Config,
    what: &str,
) -> Result<(), crate::error::ApiError> {
    if OffsetDateTime::now_utc() > config.purge_after {
        Err(
            crate::error::ApiError::new(crate::error::ProblemKind::Gone).with_detail(format!(
                "The event is over: {what} no longer accepts new data."
            )),
        )
    } else {
        Ok(())
    }
}

/// Runs one pass now.
pub async fn run(state: &AppState) -> Result<PurgeOutcome, PurgeError> {
    run_at(
        &state.db,
        state.config.purge_after,
        OffsetDateTime::now_utc(),
    )
    .await
}

/// When the latest pass finished, if any.
pub async fn last_run(db: &PgPool) -> Result<Option<OffsetDateTime>, sqlx::Error> {
    sqlx::query_scalar("select max(finished_at) from purge_runs")
        .fetch_one(db)
        .await
}

/// Starts the hourly purge on the current tokio runtime. The first pass runs immediately.
pub fn spawn(state: AppState) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(INTERVAL);
        tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            tick.tick().await;
            if let Err(error) = run(&state).await {
                tracing::error!(%error, "purge failed; retrying next hour");
            }
        }
    })
}
