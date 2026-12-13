//! The items commands' HTTP client: one request per connection to the
//! daemon's unix socket, HTTP/1.1 with JSON bodies, answered with the
//! API's own shapes from `dto`.

use std::fmt::Display;
use std::io;
use std::path::PathBuf;
use std::time::Duration;

use app_service::dto::ApiError;
use axum::body::{Body, to_bytes};
use axum::http::{Method, Request, header};
use hyper_util::rt::TokioIo;
use serde::Serialize;
use serde::de::DeserializeOwned;
use tokio::net::UnixStream;

/// The most a response may hold; a list of many items fits easily.
const MAX_BODY: usize = 64 * 1024 * 1024;
/// How long a whole exchange may take, from connecting to the last byte.
const DEADLINE: Duration = Duration::from_secs(10);

#[derive(Debug, thiserror::Error)]
pub enum ClientError {
    #[error("no daemon at {}: {source}", socket.display())]
    Unavailable { socket: PathBuf, source: io::Error },
    #[error("the daemon at {} did not answer within {}s", socket.display(), after.as_secs_f32())]
    Unresponsive { socket: PathBuf, after: Duration },
    /// The API refused the request; its body says why.
    #[error("{}", .0.message)]
    Refused(ApiError),
    #[error("the daemon's answer is not understood: {0}")]
    Protocol(String),
}

pub struct Client {
    socket: PathBuf,
    deadline: Duration,
}

impl Client {
    pub const fn new(socket: PathBuf) -> Self {
        Self {
            socket,
            deadline: DEADLINE,
        }
    }

    pub async fn call<T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
    ) -> Result<T, ClientError> {
        self.exchange(method, path, None).await
    }

    pub async fn call_with<T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        body: &impl Serialize,
    ) -> Result<T, ClientError> {
        let body = serde_json::to_vec(body).map_err(protocol)?;
        self.exchange(method, path, Some(body)).await
    }

    async fn exchange<T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        body: Option<Vec<u8>>,
    ) -> Result<T, ClientError> {
        tokio::time::timeout(self.deadline, self.exchange_once(method, path, body))
            .await
            .map_err(|_| ClientError::Unresponsive {
                socket: self.socket.clone(),
                after: self.deadline,
            })?
    }

    async fn exchange_once<T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        body: Option<Vec<u8>>,
    ) -> Result<T, ClientError> {
        let stream =
            UnixStream::connect(&self.socket)
                .await
                .map_err(|source| ClientError::Unavailable {
                    socket: self.socket.clone(),
                    source,
                })?;
        let (mut sender, connection) = hyper::client::conn::http1::handshake(TokioIo::new(stream))
            .await
            .map_err(protocol)?;
        // The connection does the IO while `sender` waits; it ends when the
        // response is read and the sender dropped.
        tokio::spawn(connection);
        let request = Request::builder()
            .method(method)
            .uri(path)
            .header(header::HOST, "localhost");
        let request = match body {
            Some(body) => request
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(body)),
            None => request.body(Body::empty()),
        }
        .map_err(protocol)?;
        let response = sender.send_request(request).await.map_err(protocol)?;
        let status = response.status();
        let bytes = to_bytes(Body::new(response.into_body()), MAX_BODY)
            .await
            .map_err(protocol)?;
        if status.is_success() {
            return serde_json::from_slice(&bytes).map_err(protocol);
        }
        let refusal = serde_json::from_slice(&bytes)
            .map_err(|_| ClientError::Protocol(format!("HTTP {status} without an error body")))?;
        Err(ClientError::Refused(refusal))
    }
}

fn protocol(error: impl Display) -> ClientError {
    ClientError::Protocol(error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn a_daemon_that_never_answers_runs_into_the_deadline() {
        let dir = tempfile::tempdir().unwrap();
        let socket = dir.path().join("silent.sock");
        let listener = tokio::net::UnixListener::bind(&socket).unwrap();
        // Accepts and holds the connection, but never answers.
        let silent = tokio::spawn(async move { listener.accept().await });
        let client = Client {
            socket: socket.clone(),
            deadline: Duration::from_millis(100),
        };
        let error = client
            .call::<serde_json::Value>(Method::GET, "/api/items")
            .await
            .unwrap_err();
        assert!(
            matches!(&error, ClientError::Unresponsive { socket: at, .. } if *at == socket),
            "{error}"
        );
        assert!(
            error.to_string().ends_with("did not answer within 0.1s"),
            "{error}"
        );
        silent.abort();
    }
}
