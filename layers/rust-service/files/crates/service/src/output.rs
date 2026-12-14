//! The only writes to stdout and stderr. For items with `--json`, stdout
//! carries exactly one envelope `{ok, result, diagnostics}`; without it the
//! result goes to stdout and diagnostics to stderr. `openapi` writes the
//! document to stdout; `run` logs to stderr through the subscriber set here.
//! When stdout itself fails, stderr says so instead (see `finish`).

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
    finish(written, outcome.exit())
}

/// Help and version print as clap renders them and exit 0. A real parse
/// error is USAGE: an envelope when `--json` was given, else clap's text.
pub fn parse_error(error: &clap::Error, json: bool) -> ExitCode {
    if json && error.use_stderr() {
        return outcome(&Outcome::failed(args::usage_error(error)), true);
    }
    let printed = error.print();
    if error.use_stderr() {
        // A closed stderr has nowhere to report to; the exit code still tells.
        ExitCode::from(Code::Usage.exit())
    } else {
        finish(printed, 0)
    }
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
    let written = stdout
        .write_all(text.as_bytes())
        .and_then(|()| stdout.flush());
    finish(written, 0)
}

/// The exit code once stdout is written. A closed pipe means the reader
/// stopped reading (`| head`), which it chose: the code stays `exit` and
/// nothing is said. Any other failure, such as a full disk, loses or cuts
/// the output short, so the code must not say it was done: INTERNAL, with
/// the error on stderr, the only stream left.
fn finish(written: io::Result<()>, exit: u8) -> ExitCode {
    match written {
        Err(error) if error.kind() != io::ErrorKind::BrokenPipe => failure(&Diagnostic::new(
            Code::Internal,
            format!("cannot write to stdout: {error}"),
        )),
        _ => ExitCode::from(exit),
    }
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
