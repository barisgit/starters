//! The `__PROJECT__` binary: the composition root. It parses the
//! arguments, then runs the daemon, an items command against it, or prints
//! the `OpenAPI` document. Its modules, beside the library's:
//!
//! - `args`: the command tree and its help (clap).
//! - `config`: the environment and settings, the only reads of either.
//! - `commands`: what each items command asks the daemon.
//! - `client`: HTTP over the daemon's unix socket.
//! - `report`: each command's result, as JSON and as text.
//! - `diagnostic`: codes, their exit codes, diagnostics.
//! - `output`: the only writes to stdout and stderr.

mod args;
mod client;
mod commands;
mod config;
mod diagnostic;
mod output;
mod report;

use std::panic::{self, AssertUnwindSafe};
use std::path::PathBuf;
use std::process::ExitCode;

use app_service::api;
use app_service::daemon::{self, DaemonError};
use args::{Command, Items, Run};
use config::{Environment, Flags};
use diagnostic::{Code, Diagnostic};
use report::Outcome;

fn main() -> ExitCode {
    let argv: Vec<_> = std::env::args_os().collect();
    let cli = match args::parse(&argv) {
        Ok(cli) => cli,
        Err(error) => return output::parse_error(&error, args::wants_json(&argv)),
    };
    match cli.command {
        Command::Run(run) => serve(run, cli.socket),
        Command::Items(items) => {
            let json = items.json;
            output::outcome(&items_outcome(items, cli.socket), json)
        }
        Command::Openapi => match api::document() {
            Ok(text) => output::document(&text),
            Err(error) => output::failure(&Diagnostic::new(Code::Internal, error.to_string())),
        },
    }
}

fn serve(run: Run, socket: Option<PathBuf>) -> ExitCode {
    let flags = Flags {
        listen: run.listen,
        socket,
        db: run.db,
        web: run.web,
        allowed_hosts: run.allowed_host,
    };
    let env = match Environment::read() {
        Ok(env) => env,
        Err(error) => return output::failure(&error.into()),
    };
    let settings = match config::daemon(flags, &env) {
        Ok(settings) => settings,
        Err(error) => return output::failure(&error.into()),
    };
    output::init_logs(env.log_filter.as_deref());
    match daemon::run(&settings) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            let code = match error {
                DaemonError::NoWebDir(_) => Code::Usage,
                _ => Code::Internal,
            };
            output::failure(&Diagnostic::new(code, error.to_string()))
        }
    }
}

fn items_outcome(items: Items, socket: Option<PathBuf>) -> Outcome {
    let socket = match Environment::read().and_then(|env| config::socket(socket, &env)) {
        Ok(socket) => socket,
        Err(error) => return Outcome::failed(error.into()),
    };
    // A panic is a bug: still one envelope and exit 1, after the panic
    // message on stderr.
    panic::catch_unwind(AssertUnwindSafe(|| commands::run(items.command, socket))).unwrap_or_else(
        |_| {
            Outcome::failed(
                Diagnostic::new(Code::Internal, "the command panicked")
                    .with_hint("this is a bug; the panic message is on stderr"),
            )
        },
    )
}
