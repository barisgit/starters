//! The only writes to stdout and stderr. With `--json`, stdout carries
//! exactly one envelope `{ok, result, diagnostics}` and stderr nothing of
//! ours; without it, the result goes to stdout and diagnostics to stderr.
//! When stdout itself fails, stderr says so instead (see `finish`).

use std::fmt::Display;
use std::io::{self, Write};
use std::process::ExitCode;

use serde::Serialize;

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
            // A path that is not UTF-8, for example; this envelope encodes.
            Err(error) => {
                let message = format!("cannot encode the result as JSON: {error}");
                return self::outcome(
                    &Outcome::failed(Diagnostic::new(Code::Internal, message)),
                    true,
                );
            }
        }
    } else {
        let written = match &outcome.result {
            Ok(report) => line(&mut io::stdout(), report),
            Err(error) => {
                report(error);
                Ok(())
            }
        };
        for warning in &outcome.warnings {
            report(warning);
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

/// The exit code once stdout is written. A closed pipe means the reader
/// stopped reading (`| head`), which it chose: the code stays `exit` and
/// nothing is said. Any other failure, such as a full disk, loses or cuts
/// the output short, so the code must not say it was done: INTERNAL, with
/// the error on stderr, the only stream left.
fn finish(written: io::Result<()>, exit: u8) -> ExitCode {
    match written {
        Err(error) if error.kind() != io::ErrorKind::BrokenPipe => {
            let failed =
                Diagnostic::new(Code::Internal, format!("cannot write to stdout: {error}"));
            report(&failed);
            ExitCode::from(failed.code.exit())
        }
        _ => ExitCode::from(exit),
    }
}

/// A closed stderr has nowhere to report to; the exit code still tells.
fn report(diagnostic: &Diagnostic) {
    let _ = line(&mut io::stderr(), diagnostic);
}

fn line(stream: &mut impl Write, text: &impl Display) -> io::Result<()> {
    writeln!(stream, "{text}")?;
    stream.flush()
}
