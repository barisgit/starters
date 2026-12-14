//! A stdout that cannot take the output: a reader that stopped reading is
//! no failure, a full disk is.

use std::fs::File;
use std::io;
use std::process::Stdio;

use crate::support::Sandbox;

/// Runs with stdout on `stdout`; returns the exit code and stderr.
fn run_into(sandbox: &Sandbox, args: &[&str], stdout: impl Into<Stdio>) -> (i32, String) {
    let output = sandbox
        .command(args)
        .stdout(stdout)
        .output()
        .expect("the binary runs");
    let stderr = String::from_utf8(output.stderr).expect("UTF-8 stderr");
    (output.status.code().expect("an exit code"), stderr)
}

#[test]
fn a_closed_pipe_keeps_the_exit_code_and_says_nothing() {
    let sandbox = Sandbox::new();
    sandbox.json(&["items", "add", "Tea"]);
    let cases: [(&[&str], i32); 4] = [
        (&["items", "list"], 0),
        (&["items", "list", "--json"], 0),
        (&["items", "remove", "9", "--json"], 5),
        (&["--help"], 0),
    ];
    for (args, code) in cases {
        let (reader, writer) = io::pipe().expect("a pipe");
        // As `| head -0` does: the reader is gone before anything is written.
        drop(reader);
        assert_eq!(
            run_into(&sandbox, args, writer),
            (code, String::new()),
            "{args:?}"
        );
    }
}

#[cfg(target_os = "linux")]
#[test]
fn a_full_disk_fails_the_command() {
    let sandbox = Sandbox::new();
    for args in [
        &["items", "list"][..],
        &["items", "list", "--json"],
        &["--help"],
    ] {
        let full = File::create("/dev/full").expect("/dev/full");
        let (code, stderr) = run_into(&sandbox, args, full);
        assert_eq!(code, 1, "{args:?}: {stderr}");
        assert!(
            stderr.starts_with("error: cannot write to stdout"),
            "{args:?}: {stderr}"
        );
    }
}
