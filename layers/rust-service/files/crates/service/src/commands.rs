//! What each items command asks the daemon, and what the answer means: the
//! API's error codes and a missing daemon become diagnostics with exit codes.

use std::path::PathBuf;

use app_core::{ItemId, Status};
use app_service::dto::{self, ErrorCode, NewItem, StatusUpdate};
use axum::http::Method;

use crate::args::ItemsCommand;
use crate::client::{Client, ClientError};
use crate::diagnostic::{Code, Diagnostic};
use crate::report::{Outcome, Report};

pub fn run(command: ItemsCommand, socket: PathBuf) -> Outcome {
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build();
    match runtime {
        Ok(runtime) => Outcome::new(runtime.block_on(execute(command, &Client::new(socket)))),
        Err(error) => Outcome::failed(Diagnostic::new(
            Code::Internal,
            format!("cannot start the async runtime: {error}"),
        )),
    }
}

async fn execute(command: ItemsCommand, client: &Client) -> Result<Report, Diagnostic> {
    Ok(match command {
        ItemsCommand::Add { title } => {
            let body = NewItem {
                title: title.into(),
            };
            let item = client.call_with(Method::POST, "/api/items", &body).await?;
            Report::Added { item }
        }
        ItemsCommand::List { status } => {
            let path = match status {
                Some(status) => format!("/api/items?status={status}"),
                None => "/api/items".to_owned(),
            };
            Report::Listed(client.call(Method::GET, &path).await?)
        }
        ItemsCommand::Done { id } => set_status(client, id, Status::Done).await?,
        ItemsCommand::Reopen { id } => set_status(client, id, Status::Open).await?,
        ItemsCommand::Remove { id } => {
            let item = client
                .call(Method::DELETE, &format!("/api/items/{id}"))
                .await?;
            Report::Removed { item }
        }
    })
}

async fn set_status(client: &Client, id: ItemId, status: Status) -> Result<Report, ClientError> {
    let body = StatusUpdate {
        status: status.into(),
    };
    let path = format!("/api/items/{id}/status");
    Ok(Report::StatusSet(
        client.call_with(Method::PUT, &path, &body).await?,
    ))
}

impl From<ClientError> for Diagnostic {
    fn from(error: ClientError) -> Self {
        let message = error.to_string();
        match error {
            ClientError::Unavailable { .. } => {
                Self::new(Code::Unavailable, message).with_hint(concat!(
                    "start it with `",
                    env!("CARGO_BIN_NAME"),
                    " run`, or pass --socket where one listens"
                ))
            }
            ClientError::Unresponsive { .. } => Self::new(Code::Unavailable, message)
                .with_hint("the daemon's log may say why it is stuck"),
            ClientError::Refused(dto::ApiError { code, .. }) => refused(code, message),
            ClientError::Protocol(_) => Self::new(Code::Internal, message)
                .with_hint("is a daemon of this version listening at the socket?"),
        }
    }
}

fn refused(code: ErrorCode, message: String) -> Diagnostic {
    match code {
        ErrorCode::Invalid => Diagnostic::new(Code::Usage, message),
        ErrorCode::NotFound => Diagnostic::new(Code::NotFound, message).with_hint(concat!(
            "`",
            env!("CARGO_BIN_NAME"),
            " items list` shows the ids"
        )),
        ErrorCode::Internal => {
            Diagnostic::new(Code::Internal, message).with_hint("the daemon's log has the cause")
        }
        // The client sends only routes the API has, and the socket skips
        // the Host check, so these mean a daemon of another version.
        ErrorCode::MethodNotAllowed | ErrorCode::ForbiddenHost => {
            Diagnostic::new(Code::Internal, message)
                .with_hint("is a daemon of this version listening at the socket?")
        }
    }
}
