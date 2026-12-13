//! The `__PROJECT__` service: an HTTP JSON API over `app-core`'s items,
//! kept in SQLite and served on TCP and a unix socket. The binary
//! (`main.rs`) adds the command line, the configuration and the client
//! commands; this library is what it runs and what the tests drive.
//!
//! - `api`: the routes and their `OpenAPI` document, built together by aide.
//! - `dto`: the JSON shapes on the wire.
//! - `store`: the SQLite database.
//! - `daemon`: binding, serving and shutting down.
//! - `systemd`: readiness, watchdog and stopping notifications.

pub mod api;
pub mod daemon;
pub mod dto;
pub mod store;
mod systemd;

/// The binary's name: the document's title, the default file names.
pub const NAME: &str = "__PROJECT__";
