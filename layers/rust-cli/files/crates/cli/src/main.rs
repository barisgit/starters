//! The `__PROJECT__` command line: the composition root. It parses the
//! arguments, runs one command and hands the outcome to `output`, which
//! prints it and picks the exit code. Each concern has one module:
//!
//! - `args`: the command tree and its help (clap).
//! - `config`: the environment and settings, the only reads of either.
//! - `commands`: what each command does, through `app-core` and `store`.
//! - `store`: the items file (load, atomic save).
//! - `report`: each command's result, as JSON and as text.
//! - `diagnostic`: codes, their exit codes, diagnostics.
//! - `output`: the only writes to stdout and stderr.

mod args;
mod commands;
mod config;
mod diagnostic;
mod output;
mod report;
mod store;

use std::panic::{self, AssertUnwindSafe};
use std::process::ExitCode;

use diagnostic::{Code, Diagnostic};
use report::Outcome;

fn main() -> ExitCode {
    let argv: Vec<_> = std::env::args_os().collect();
    let cli = match args::parse(&argv) {
        Ok(cli) => cli,
        Err(error) => return output::parse_error(&error, args::wants_json(&argv)),
    };
    let json = cli.json;
    // A panic is a bug: still one envelope and exit 1, after the panic
    // message on stderr.
    let outcome = panic::catch_unwind(AssertUnwindSafe(|| commands::run(cli.command, cli.store)))
        .unwrap_or_else(|_| {
            Outcome::failed(
                Diagnostic::new(Code::Internal, "the command panicked")
                    .with_hint("this is a bug; the panic message is on stderr"),
            )
        });
    output::outcome(&outcome, json)
}
