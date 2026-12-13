//! Parse errors, help and version.

use crate::support::{NAME, Sandbox, codes};

#[test]
fn a_parse_error_with_json_is_one_usage_envelope() {
    let sandbox = Sandbox::new();
    let (code, envelope) = sandbox.json(&["items", "lst"]);
    assert_eq!((code, codes(&envelope)), (2, vec!["USAGE"]));
    assert_eq!(
        envelope["diagnostics"][0]["message"],
        "unrecognized subcommand 'lst'"
    );
    let hint = envelope["diagnostics"][0]["hint"].as_str().expect("a hint");
    assert!(
        hint.contains("a similar subcommand exists: 'list'"),
        "{hint}"
    );

    for args in [
        &["items", "done"][..],
        &["items", "done", "one"],
        &["items", "list", "--status", "later"],
        &[],
    ] {
        let (code, envelope) = sandbox.json(args);
        assert_eq!((code, codes(&envelope)), (2, vec!["USAGE"]), "{args:?}");
    }
}

#[test]
fn a_parse_error_without_json_is_text_on_stderr() {
    let run = Sandbox::new().run(&["items", "lst"]);
    assert_eq!((run.code, run.stdout.as_str()), (2, ""));
    assert!(
        run.stderr
            .starts_with("error: unrecognized subcommand 'lst'"),
        "{}",
        run.stderr
    );
}

#[test]
fn help_and_version_print_normally_and_exit_zero() {
    let sandbox = Sandbox::new();
    let help = sandbox.run(&["--help", "--json"]);
    assert_eq!(help.code, 0);
    for code in [
        "UNCHANGED",
        "INTERNAL",
        "USAGE",
        "CONFIG",
        "STORE",
        "NOT_FOUND",
    ] {
        assert!(help.stdout.contains(code), "--help lists {code}");
    }
    let version = sandbox.run(&["--version"]);
    assert_eq!(version.code, 0);
    assert_eq!(
        version.stdout,
        format!("{NAME} {}\n", env!("CARGO_PKG_VERSION"))
    );
}
