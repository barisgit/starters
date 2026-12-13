//! A sandbox per test: its own HOME, XDG directories and working directory,
//! and the binary run there with no other environment.

use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::Value;
use tempfile::TempDir;

const BIN: &str = env!("CARGO_BIN_EXE___PROJECT__");
/// The binary's name, as it appears in paths.
pub const NAME: &str = "__PROJECT__";
pub const STORE_VAR: &str = "__PROJECT_ENV___STORE";
pub const PROJECT_FILE: &str = ".__PROJECT__.toml";
/// The store when nothing is configured, under the sandbox's `XDG_DATA_HOME`.
pub const DEFAULT_STORE: &str = "data/__PROJECT__/items.json";
/// The user config file, under the sandbox's `XDG_CONFIG_HOME`.
pub const USER_FILE: &str = "config/__PROJECT__/config.toml";

pub struct Sandbox {
    root: TempDir,
    cwd: PathBuf,
    vars: Vec<(&'static str, OsString)>,
}

pub struct Run {
    pub code: i32,
    pub stdout: String,
    pub stderr: String,
}

impl Sandbox {
    /// `HOME`, `XDG_CONFIG_HOME` and `XDG_DATA_HOME` inside the sandbox; the
    /// working directory is `work/`.
    pub fn new() -> Self {
        let root = tempfile::tempdir().expect("a temporary directory");
        let cwd = root.path().join("work");
        fs::create_dir(&cwd).expect("the working directory");
        let vars = [
            ("HOME", "home"),
            ("XDG_CONFIG_HOME", "config"),
            ("XDG_DATA_HOME", "data"),
        ]
        .map(|(name, dir)| (name, root.path().join(dir).into_os_string()))
        .to_vec();
        Self { root, cwd, vars }
    }

    /// A path inside the sandbox.
    pub fn path(&self, relative: &str) -> PathBuf {
        self.root.path().join(relative)
    }

    pub fn write(&self, relative: &str, text: &str) {
        let path = self.path(relative);
        fs::create_dir_all(path.parent().expect("a parent")).expect("the parent directory");
        fs::write(path, text).expect("the file");
    }

    pub fn set(&mut self, name: &'static str, value: impl Into<OsString>) {
        self.vars.retain(|(set, _)| *set != name);
        self.vars.push((name, value.into()));
    }

    pub fn unset(&mut self, name: &str) {
        self.vars.retain(|(set, _)| *set != name);
    }

    /// Runs in a directory below the sandbox's root, created if needed.
    pub fn cd(&mut self, relative: &str) {
        self.cwd = self.path(relative);
        fs::create_dir_all(&self.cwd).expect("the working directory");
    }

    /// The binary with these arguments, in the sandbox, not yet run.
    pub fn command(&self, args: &[&str]) -> Command {
        let mut command = Command::new(BIN);
        command
            .args(args)
            .current_dir(&self.cwd)
            .env_clear()
            .envs(self.vars.iter().map(|(name, value)| (name, value)));
        command
    }

    pub fn run(&self, args: &[&str]) -> Run {
        let output = self.command(args).output().expect("the binary runs");
        Run {
            code: output.status.code().expect("an exit code"),
            stdout: String::from_utf8(output.stdout).expect("UTF-8 stdout"),
            stderr: String::from_utf8(output.stderr).expect("UTF-8 stderr"),
        }
    }

    /// Runs with `--json` and checks the contract: one envelope on stdout,
    /// nothing on stderr. Returns the exit code and the envelope.
    pub fn json(&self, args: &[&str]) -> (i32, Value) {
        let run = self.run(&[args, &["--json"]].concat());
        assert_eq!(run.stderr, "", "--json writes nothing to stderr");
        assert_eq!(run.stdout.lines().count(), 1, "one line: {}", run.stdout);
        let envelope: Value = serde_json::from_str(&run.stdout).expect("stdout is JSON");
        let keys: Vec<&str> = envelope
            .as_object()
            .expect("an object")
            .keys()
            .map(String::as_str)
            .collect();
        assert_eq!(keys, ["diagnostics", "ok", "result"]);
        let failed = envelope["diagnostics"]
            .as_array()
            .expect("diagnostics is a list")
            .iter()
            .any(|diagnostic| diagnostic["severity"] == "error");
        assert_eq!(envelope["ok"], !failed, "ok exactly when no error");
        assert_eq!(
            envelope["result"].is_null(),
            failed,
            "a result exactly when ok"
        );
        (run.code, envelope)
    }
}

/// The diagnostic codes of an envelope, in order.
pub fn codes(envelope: &Value) -> Vec<&str> {
    envelope["diagnostics"]
        .as_array()
        .expect("diagnostics is a list")
        .iter()
        .map(|diagnostic| diagnostic["code"].as_str().expect("a code"))
        .collect()
}

pub fn exists(path: &Path) -> bool {
    path.try_exists().expect("a readable path")
}
