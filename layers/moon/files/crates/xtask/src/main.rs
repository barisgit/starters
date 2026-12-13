//! `cargo xtask <task>`: the project checks rustc and clippy lack.
//!
//! `quality` holds every Rust file git knows (tracked or new, not ignored) to
//! its line limit and caps the `#[expect]` attributes that silence clippy's
//! limit lints, against the debt recorded in `quality-baseline.tsv`. It also
//! fails a crate whose `Cargo.toml` lacks `[lints] workspace = true`.

mod baseline;
mod git;
mod manifest;
mod quality;
mod source;

use std::io::{self, Write};
use std::path::Path;
use std::process::ExitCode;

const USAGE: &str = "usage: cargo xtask quality\n\n\
quality  .rs files within 600 lines (1000 for tests), limit-lint expects within quality-baseline.tsv,\n\
\x20        every crates/*/Cargo.toml with [lints] workspace = true\n\n\
exit codes: 0 passed, 1 a check failed, 2 usage, 3 could not run (git, a file, the baseline)";

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.as_slice() {
        [task] if task == "quality" => run_quality(workspace_root()),
        _ => {
            report(&mut io::stderr(), USAGE);
            ExitCode::from(2)
        }
    }
}

/// The workspace root: this crate lives at `crates/xtask`.
fn workspace_root() -> &'static Path {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(2)
        .unwrap_or_else(|| Path::new("."))
}

fn run_quality(root: &Path) -> ExitCode {
    match quality::check(root) {
        Ok(outcome) if outcome.findings.is_empty() => {
            let line = format!("quality: passed ({} files)", outcome.files);
            report(&mut io::stdout(), &line);
            ExitCode::SUCCESS
        }
        Ok(outcome) => {
            let mut stderr = io::stderr();
            for finding in &outcome.findings {
                report(&mut stderr, &format!("quality: {finding}"));
            }
            let count = outcome.findings.len();
            let noun = if count == 1 { "problem" } else { "problems" };
            report(&mut stderr, &format!("quality: failed ({count} {noun})"));
            ExitCode::FAILURE
        }
        Err(error) => {
            report(&mut io::stderr(), &format!("quality: {error}"));
            ExitCode::from(3)
        }
    }
}

/// The one place this binary writes text. A closed pipe loses the line; the
/// exit code still carries the result.
fn report(stream: &mut impl Write, line: &str) {
    let _ = writeln!(stream, "{line}");
}
