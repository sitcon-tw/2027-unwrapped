//! Fan-out of question-wall changes across API instances.
//!
//! Moderation never pushes to subscribers directly. Approve, reject and delete send a
//! `NOTIFY` on [`CHANNEL`] inside their transaction, so the message leaves only if the change
//! commits. Every instance runs one listener on a dedicated connection that `LISTEN`s on the
//! channel and fans each message out to its local SSE subscribers through a broadcast channel.
//! The instance that made the change hears its own `NOTIFY` the same way, so there is one
//! delivery path.
//!
//! When the listener connection drops it reconnects with backoff. Notifications sent while it
//! was down are lost, so after a reconnect every local stream gets [`WallEvent::Resync`] and
//! ends. `EventSource` then reconnects with `Last-Event-ID` and the backlog fills the gap.

use std::sync::{Arc, Weak};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use sqlx::postgres::PgListener;
use sqlx::{PgExecutor, PgPool};
use tokio::sync::{broadcast, watch};
use tokio::task::AbortHandle;

use super::ApprovedQuestion;

/// The Postgres channel all instances share.
pub const CHANNEL: &str = "unwrapped_question_wall";

/// Reconnect delays: start small, double up to the cap.
const BACKOFF_START: Duration = Duration::from_millis(200);
const BACKOFF_MAX: Duration = Duration::from_secs(30);

/// One change on the wall, as sent through `NOTIFY` (JSON, tagged by `type`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum WallMessage {
    /// A question was approved.
    Question(ApprovedQuestion),
    /// An approved question was rejected or deleted.
    Retract { id: String },
}

/// What local subscribers receive.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WallEvent {
    Message(WallMessage),
    /// The listener reconnected and may have missed messages: end the stream.
    Resync,
}

/// Sends `message` to every instance. Delivered when the surrounding transaction commits.
pub async fn notify(db: impl PgExecutor<'_>, message: &WallMessage) -> Result<(), sqlx::Error> {
    let payload = serde_json::to_string(message).map_err(|e| sqlx::Error::Encode(Box::new(e)))?;
    sqlx::query("select pg_notify($1, $2)")
        .bind(CHANNEL)
        .bind(payload)
        .execute(db)
        .await?;
    Ok(())
}

/// This instance's hub: the local broadcast plus the listener feeding it.
pub struct Wall {
    tx: broadcast::Sender<WallEvent>,
    pub(super) heartbeat: Duration,
    /// Counts successful `LISTEN`s; above 1 means the listener has reconnected.
    connections: watch::Sender<u64>,
    listener: Option<AbortHandle>,
}

impl Wall {
    /// A hub without a listener: it only fans out what is passed to [`Wall::dispatch`].
    pub fn local(heartbeat: Duration) -> Arc<Self> {
        Arc::new(Self::bare(heartbeat))
    }

    fn bare(heartbeat: Duration) -> Self {
        let (tx, _) = broadcast::channel(256);
        let (connections, _) = watch::channel(0);
        Self {
            tx,
            heartbeat,
            connections,
            listener: None,
        }
    }

    /// A hub fed by a `LISTEN` on `db`. Without a tokio runtime (never the case in the server)
    /// it falls back to [`Wall::local`].
    pub fn start(db: PgPool, heartbeat: Duration) -> Arc<Self> {
        let Ok(handle) = tokio::runtime::Handle::try_current() else {
            return Self::local(heartbeat);
        };
        Arc::new_cyclic(|weak: &Weak<Self>| {
            let mut wall = Self::bare(heartbeat);
            let task = handle.spawn(listen_loop(db, weak.clone()));
            wall.listener = Some(task.abort_handle());
            wall
        })
    }

    pub fn subscribe(&self) -> broadcast::Receiver<WallEvent> {
        self.tx.subscribe()
    }

    /// Successful `LISTEN`s so far; tests wait on it to know the listener is up again.
    pub fn connections(&self) -> watch::Receiver<u64> {
        self.connections.subscribe()
    }

    /// Fans a raw `NOTIFY` payload out to local subscribers. Malformed payloads are dropped.
    pub fn dispatch(&self, payload: &str) {
        match serde_json::from_str::<WallMessage>(payload) {
            // No subscribers is fine.
            Ok(message) => {
                let _ = self.tx.send(WallEvent::Message(message));
            }
            Err(error) => tracing::warn!(%error, "question wall: ignoring malformed notification"),
        }
    }

    fn connected(&self) {
        let mut reconnected = false;
        self.connections.send_modify(|n| {
            *n += 1;
            reconnected = *n > 1;
        });
        if reconnected {
            let _ = self.tx.send(WallEvent::Resync);
        }
    }
}

impl Drop for Wall {
    fn drop(&mut self) {
        if let Some(task) = &self.listener {
            task.abort();
        }
    }
}

/// Keeps one `LISTEN` connection alive for as long as the wall exists.
async fn listen_loop(db: PgPool, wall: Weak<Wall>) {
    let mut backoff = BACKOFF_START;
    loop {
        match listen_once(&db, &wall, &mut backoff).await {
            Ok(()) => return, // the wall is gone
            Err(Some(error)) => {
                tracing::warn!(%error, retry_in = ?backoff, "question wall: listener lost");
            }
            Err(None) => {
                tracing::warn!(retry_in = ?backoff, "question wall: listener connection closed");
            }
        }
        tokio::time::sleep(backoff).await;
        backoff = (backoff * 2).min(BACKOFF_MAX);
        if wall.strong_count() == 0 {
            return;
        }
    }
}

/// One listener session. `Ok` when the wall was dropped; `Err` when the connection ended.
async fn listen_once(
    db: &PgPool,
    wall: &Weak<Wall>,
    backoff: &mut Duration,
) -> Result<(), Option<sqlx::Error>> {
    let mut listener = PgListener::connect_with(db).await.map_err(Some)?;
    // Reconnection is ours (fresh listener + resync), not sqlx's silent one.
    listener.eager_reconnect(false);
    listener.listen(CHANNEL).await.map_err(Some)?;
    *backoff = BACKOFF_START;
    match wall.upgrade() {
        Some(w) => w.connected(),
        None => return Ok(()),
    }
    loop {
        let notification = listener.try_recv().await.map_err(Some)?.ok_or(None)?;
        match wall.upgrade() {
            Some(w) => w.dispatch(notification.payload()),
            None => return Ok(()),
        }
    }
}
