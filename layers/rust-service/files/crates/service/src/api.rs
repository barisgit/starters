//! The HTTP app: the API routes and their `OpenAPI` document, which aide
//! builds from the same handler types so neither can drift from the other,
//! and the static UI beside them; and the `Host` check in front for TCP.

mod items;
mod responses;

use std::net::{IpAddr, SocketAddr};
use std::path::Path;
use std::sync::Arc;

use aide::axum::ApiRouter;
use aide::openapi::OpenApi;
use axum::Router;
use axum::extract::{Request, State};
use axum::http::header;
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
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
        // An unknown API path is a JSON 404, not the UI's index.html; the
        // wildcard does not match an empty rest, so `/api` and `/api/` too.
        .route("/api", any(responses::no_route))
        .route("/api/", any(responses::no_route))
        .route("/api/{*path}", any(responses::no_route))
        .method_not_allowed_fallback(responses::wrong_method)
        .with_state(AppState { store });
    Ok(match web {
        Some(dir) => {
            let index = ServeFile::new(dir.join("index.html"));
            app.fallback_service(ServeDir::new(dir).fallback(index))
        }
        None => app,
    })
}

/// `app` answering only requests whose `Host` is `listen` itself, or
/// `localhost`, `127.0.0.1`, `[::1]` or one of `allowed` (names configured
/// for the LAN) with its port, or without one on port 80, where browsers
/// send none; any other, or none, gets `FORBIDDEN_HOST`. A page whose domain an attacker rebinds to this address still sends
/// that domain as its `Host`, so it cannot read the API or the UI. The unix
/// socket goes without: no browser reaches it.
pub fn checking_host(app: Router, listen: SocketAddr, allowed: &[String]) -> Router {
    let names: Vec<String> = ["localhost", "127.0.0.1", "[::1]"]
        .iter()
        .copied()
        .chain(allowed.iter().map(String::as_str))
        .map(str::to_owned)
        .chain([match listen.ip() {
            IpAddr::V4(ip) => ip.to_string(),
            IpAddr::V6(ip) => format!("[{ip}]"),
        }])
        .collect();
    let port = listen.port();
    let hosts: Arc<[String]> = names
        .iter()
        .map(|name| format!("{name}:{port}"))
        .chain(names.iter().filter(|_| port == 80).cloned())
        .collect();
    app.layer(middleware::from_fn_with_state(hosts, check_host))
}

async fn check_host(State(hosts): State<Arc<[String]>>, request: Request, next: Next) -> Response {
    let host = request
        .headers()
        .get(header::HOST)
        .and_then(|host| host.to_str().ok());
    if host.is_some_and(|host| hosts.iter().any(|known| known.eq_ignore_ascii_case(host))) {
        return next.run(request).await;
    }
    responses::forbidden_host(host).into_response()
}
