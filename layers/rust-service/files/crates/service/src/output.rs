//! The only writes to stdout and stderr. For items with `--json`, stdout
//! carries exactly one envelope `{ok, result, diagnostics}`; without it the
//! result goes to stdout and diagnostics to stderr. `openapi` writes the
//! document to stdout; `run` logs to stderr through the subscriber set here.

use std::fmt::Display;
use std::io::{self, Write};
use std::process::ExitCode;

use serde::Serialize;
use tracing_subscriber::filter::{LevelFilter, Targets};
use tracing_subscriber::layer::SubscriberExt;
use tracing_subscriber::util::SubscriberInitExt;

use crate::args;
use crate::diagnostic::{Code, Diagnostic};
use crate::report::{Outcome, Report};

#[derive(Serialize)]
struct Envelope<'a> {
    ok: bool,
    result: Option<&'a Report>,
    diagnostics: Vec<&'a Diagnostic>,
}

pub fn outcome(outcome: &Outcome, json: bool) -> ExitCode {
    let written = if json {
        let envelope = Envelope {
            ok: outcome.result.is_ok(),
            result: outcome.result.as_ref().ok(),
            diagnostics: outcome
                .warnings
                .iter()
                .chain(outcome.result.as_ref().err())
                .collect(),
        };
        match serde_json::to_string(&envelope) {
            Ok(text) => line(&mut io::stdout(), &text),
            Err(error) => {
                let message = format!("cannot encode the result as JSON: {error}");
                let failed = Outcome::failed(Diagnostic::new(Code::Internal, message));
                return self::outcome(&failed, true);
            }
        }
    } else {
        let written = match &outcome.result {
            Ok(report) => line(&mut io::stdout(), report),
            Err(error) => {
                let _ = line(&mut io::stderr(), error);
                Ok(())
            }
        };
        for warning in &outcome.warnings {
            let _ = line(&mut io::stderr(), warning);
        }
        written
    };
    match written {
        Ok(()) => ExitCode::from(outcome.exit()),
        Err(error) => unwritten(&error),
    }
}

/// Help and version print as clap renders them and exit 0. A real parse
/// error is USAGE: an envelope when `--json` was given, else clap's text.
pub fn parse_error(error: &clap::Error, json: bool) -> ExitCode {
    if json && error.use_stderr() {
        return outcome(&Outcome::failed(args::usage_error(error)), true);
    }
    // clap picks the stream; a closed one has nowhere to report to.
    let _ = error.print();
    ExitCode::from(if error.use_stderr() {
        Code::Usage.exit()
    } else {
        0
    })
}

/// A failure of `run` or `openapi`, which have no envelope.
pub fn failure(error: &Diagnostic) -> ExitCode {
    // A closed stderr has nowhere to report to; the exit code still tells.
    let _ = line(&mut io::stderr(), error);
    ExitCode::from(error.code.exit())
}

/// The `OpenAPI` document, already ending in a newline.
pub fn document(text: &str) -> ExitCode {
    let mut stdout = io::stdout();
    match stdout
        .write_all(text.as_bytes())
        .and_then(|()| stdout.flush())
    {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => unwritten(&error),
    }
}

/// Stdout failed, as on a full disk or a closed pipe: the output is lost or
/// cut short, so the exit code must not say it was done.
fn unwritten(error: &io::Error) -> ExitCode {
    failure(&Diagnostic::new(
        Code::Internal,
        format!("cannot write to stdout: {error}"),
    ))
}

/// `run`'s logs: plain lines on stderr, which systemd's journal keeps.
/// `filter` is `RUST_LOG` (`info`, `app_service=debug,info`); one that does
/// not parse falls back to `info`, with a warning.
pub fn init_logs(filter: Option<&str>) {
    let (targets, error) = match filter.unwrap_or("info").parse::<Targets>() {
        Ok(targets) => (targets, None),
        Err(error) => (Targets::new().with_default(LevelFilter::INFO), Some(error)),
    };
    tracing_subscriber::registry()
        .with(tracing_subscriber::fmt::layer().with_writer(io::stderr))
        .with(targets)
        .init();
    if let Some(error) = error {
        tracing::warn!(%error, "RUST_LOG is not a filter; logging at info");
    }
}

fn line(stream: &mut impl Write, text: &impl Display) -> io::Result<()> {
    writeln!(stream, "{text}")?;
    stream.flush()
}
