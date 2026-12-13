//! The only writes to stdout and stderr. With `--json`, stdout carries
//! exactly one envelope `{ok, result, diagnostics}` and stderr nothing of
//! ours; without it, the result goes to stdout and diagnostics to stderr.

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
    if json {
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
        match &outcome.result {
            Ok(report) => line(&mut io::stdout(), report),
            Err(error) => line(&mut io::stderr(), error),
        }
        for warning in &outcome.warnings {
            line(&mut io::stderr(), warning);
        }
    }
    ExitCode::from(outcome.exit())
}

/// Help and version print as clap renders them and exit 0. A real parse
/// error is USAGE: an envelope when `--json` was given, else clap's text.
pub fn parse_error(error: &clap::Error, json: bool) -> ExitCode {
    if !error.use_stderr() || !json {
        // clap picks the stream; a closed one has nowhere to report to.
        let _ = error.print();
        return ExitCode::from(if error.use_stderr() {
            Code::Usage.exit()
        } else {
            0
        });
    }
    outcome(&Outcome::failed(args::usage_error(error)), true)
}

/// A closed stream has nowhere to report to; the exit code still tells.
fn line(stream: &mut impl Write, text: &impl std::fmt::Display) {
    let _ = writeln!(stream, "{text}");
}
