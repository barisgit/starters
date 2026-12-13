//! The HTTP app: the API routes and their `OpenAPI` document, which aide
//! builds from the same handler types so neither can drift from the other,
//! and the static UI beside them.

mod items;
mod responses;

use std::path::Path;
use std::sync::Arc;

use aide::axum::ApiRouter;
use aide::openapi::OpenApi;
use axum::Router;
use axum::http::header;
use axum::routing::{any, get};
use tower_http::services::{ServeDir, ServeFile};

use crate::store::{Store, StoreError};

/// What every handler shares.
#[derive(Clone)]
struct AppState {
    store: Arc<Store>,
}

impl AppState {
    /// Runs a store call on the blocking pool, so a slow disk does not
    /// stall the async workers.
    async fn blocking<T, F>(&self, job: F) -> Result<T, crate::dto::ApiError>
    where
        F: FnOnce(&Store) -> Result<T, StoreError> + Send + 'static,
        T: Send + 'static,
    {
        let store = Arc::clone(&self.store);
        Ok(tokio::task::spawn_blocking(move || job(&store)).await??)
    }
}

fn routes() -> (Router<AppState>, OpenApi) {
    let mut document = OpenApi::default();
    let router = ApiRouter::new()
        .merge(items::routes())
        .finish_api_with(&mut document, |api| {
            api.title(crate::NAME).version(env!("CARGO_PKG_VERSION"))
        });
    (router, document)
}

/// The `OpenAPI` document as `GET /api/openapi.json` serves it and
/// `openapi.json` commits it: pretty JSON and a trailing newline.
pub fn document() -> Result<String, serde_json::Error> {
    document_text(&routes().1)
}

fn document_text(document: &OpenApi) -> Result<String, serde_json::Error> {
    Ok(serde_json::to_string_pretty(document)? + "\n")
}

/// The API under `/api`, and with `web` the files of that directory at `/`:
/// a path that is no file gets `index.html`, so the UI's own routes load.
pub fn app(store: Arc<Store>, web: Option<&Path>) -> Result<Router, serde_json::Error> {
    let (api, document) = routes();
    let document = document_text(&document)?;
    let app = api
        .route(
            "/api/openapi.json",
            get(|| async { ([(header::CONTENT_TYPE, "application/json")], document) }),
        )
        // An unknown API path is a JSON 404, not the UI's index.html.
        .route("/api/{*path}", any(responses::no_route))
        .with_state(AppState { store });
    Ok(match web {
        Some(dir) => {
            let index = ServeFile::new(dir.join("index.html"));
            app.fallback_service(ServeDir::new(dir).fallback(index))
        }
        None => app,
    })
}
