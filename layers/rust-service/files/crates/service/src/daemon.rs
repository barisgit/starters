//! The daemon: open the database, bind TCP and the unix socket, serve the
//! app on both until SIGTERM or SIGINT, then let in-flight requests finish
//! and remove the socket.

use std::fs;
use std::io;
use std::net::SocketAddr;
use std::os::unix::fs::FileTypeExt;
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use axum::Router;
use tokio::net::{TcpListener, UnixListener};
use tokio::signal::unix::{SignalKind, signal};
use tokio::sync::watch;
use tracing::info;

use crate::store::{Store, StoreError};
use crate::{api, systemd};

/// Where the daemon serves and keeps its state, resolved by the caller.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Settings {
    pub listen: SocketAddr,
    pub socket: PathBuf,
    pub db: PathBuf,
    /// The UI's built files; `None` serves the API alone.
    pub web: Option<PathBuf>,
}

#[derive(Debug, thiserror::Error)]
pub enum DaemonError {
    #[error("cannot create {}: {source}", path.display())]
    CreateDir { path: PathBuf, source: io::Error },
    #[error("the web directory {} is not a directory", .0.display())]
    NoWebDir(PathBuf),
    #[error(transparent)]
    Store(#[from] StoreError),
    #[error("cannot build the OpenAPI document: {0}")]
    Document(#[from] serde_json::Error),
    #[error("a daemon already answers at {}", .0.display())]
    SocketInUse(PathBuf),
    #[error("cannot listen on {address}: {source}")]
    Bind { address: String, source: io::Error },
    #[error(transparent)]
    Io(#[from] io::Error),
}

/// Serves until a signal stops it; returns once shut down.
pub fn run(settings: &Settings) -> Result<(), DaemonError> {
    let app = prepare(settings)?;
    tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()?
        .block_on(serve(app, settings))
}

fn prepare(settings: &Settings) -> Result<Router, DaemonError> {
    for dir in [settings.db.parent(), settings.socket.parent()]
        .into_iter()
        .flatten()
    {
        fs::create_dir_all(dir).map_err(|source| DaemonError::CreateDir {
            path: dir.to_owned(),
            source,
        })?;
    }
    if let Some(web) = &settings.web
        && !web.is_dir()
    {
        return Err(DaemonError::NoWebDir(web.clone()));
    }
    let store = Store::open(&settings.db)?;
    Ok(api::app(Arc::new(store), settings.web.as_deref())?)
}

async fn serve(app: Router, settings: &Settings) -> Result<(), DaemonError> {
    let tcp = TcpListener::bind(settings.listen)
        .await
        .map_err(|source| DaemonError::Bind {
            address: settings.listen.to_string(),
            source,
        })?;
    let unix = bind_socket(&settings.socket)?;
    // Registered before READY=1, so a stop from then on is never missed.
    let mut terminate = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    info!(tcp = %tcp.local_addr()?, socket = %settings.socket.display(), "ready");
    systemd::ready();
    tokio::spawn(systemd::watchdog());

    let (stop, stopped) = watch::channel(false);
    let signals = async {
        let name = tokio::select! {
            _ = terminate.recv() => "SIGTERM",
            _ = interrupt.recv() => "SIGINT",
        };
        info!(signal = name, "stopping");
        systemd::stopping();
        stop.send_replace(true);
        Ok(())
    };
    tokio::try_join!(
        axum::serve(tcp, app.clone()).with_graceful_shutdown(until_stopped(stopped.clone())),
        axum::serve(unix, app).with_graceful_shutdown(until_stopped(stopped)),
        signals,
    )?;
    remove_socket(&settings.socket);
    info!("stopped");
    Ok(())
}

async fn until_stopped(mut stopped: watch::Receiver<bool>) {
    // An error means the sender is gone, which also means stop.
    let _ = stopped.wait_for(|stop| *stop).await;
}

/// Binds the socket, first removing one a daemon left behind when it did
/// not shut down cleanly. A socket that still answers belongs to a running
/// daemon and stays.
fn bind_socket(path: &Path) -> Result<UnixListener, DaemonError> {
    let is_socket = fs::symlink_metadata(path).is_ok_and(|meta| meta.file_type().is_socket());
    if is_socket {
        if UnixStream::connect(path).is_ok() {
            return Err(DaemonError::SocketInUse(path.to_owned()));
        }
        fs::remove_file(path)?;
        info!(socket = %path.display(), "removed a stale socket");
    }
    UnixListener::bind(path).map_err(|source| DaemonError::Bind {
        address: path.display().to_string(),
        source,
    })
}

fn remove_socket(path: &Path) {
    if let Err(error) = fs::remove_file(path) {
        tracing::warn!(%error, socket = %path.display(), "cannot remove the socket");
    }
}
