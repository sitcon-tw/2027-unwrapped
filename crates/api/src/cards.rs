//! Share cards: create, delete, readme.svg, og.png, /s/:id (B6a).

use utoipa_axum::router::OpenApiRouter;

use crate::AppState;

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
}
