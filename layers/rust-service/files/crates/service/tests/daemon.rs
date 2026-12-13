//! The built binary end to end: `run` as a real daemon in a temp directory,
//! and the items commands talking to it over its unix socket, as an agent
//! or a person would. Each process gets an empty environment but `HOME` and
//! the variables a test sets.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::thread::{self, JoinHandle};

use serde_json::{Value, json};
use tempfile::TempDir;

const BIN: &str = env!("CARGO_BIN_EXE___PROJECT__");
const DB_VAR: &str = "__PROJECT_ENV___DB";
const ALLOWED_HOSTS_VAR: &str = "__PROJECT_ENV___ALLOWED_HOSTS";

/// A temp directory whose database the daemon and the clients share
/// through `__PROJECT_ENV___DB`, so both derive the socket beside it.
struct Sandbox {
    root: TempDir,
}

/// A running `run`; dropping it kills the process, so a failed test leaves
/// none behind.
struct Daemon {
    child: Child,
    tcp: String,
    logs: Option<JoinHandle<String>>,
}

struct Run {
    code: i32,
    stdout: String,
    stderr: String,
}

impl Sandbox {
    fn new() -> Self {
        Self {
            root: tempfile::tempdir().expect("a temporary directory"),
        }
    }

    fn db(&self) -> PathBuf {
        self.root.path().join("data/items.db")
    }

    fn socket(&self) -> PathBuf {
        self.root.path().join("data/__PROJECT__.sock")
    }

    fn command(&self, args: &[&str]) -> Command {
        let mut command = Command::new(BIN);
        command
            .args(args)
            .env_clear()
            .env("HOME", self.root.path().join("home"))
            .env(DB_VAR, self.db());
        command
    }

    /// Starts `run` on a free TCP port and returns once it logged `ready`.
    fn start(&self) -> Daemon {
        self.start_with(&[])
    }

    /// `start` with these variables set too.
    fn start_with(&self, vars: &[(&str, &str)]) -> Daemon {
        let mut child = self
            .command(&["run", "--listen", "127.0.0.1:0"])
            .envs(vars.iter().copied())
            .stderr(Stdio::piped())
            .spawn()
            .expect("the daemon starts");
        let mut lines = BufReader::new(child.stderr.take().expect("a piped stderr")).lines();
        let mut seen = String::new();
        let tcp = loop {
            let Some(line) = lines.next() else {
                panic!("the daemon exited before it was ready:\n{seen}");
            };
            let line = line.expect("a log line");
            seen.push_str(&line);
            seen.push('\n');
            if line.contains(" ready ") {
                break field(&line, "tcp=");
            }
        };
        // Keep reading, so a full pipe never blocks the daemon.
        let logs = thread::spawn(move || {
            lines
                .map_while(Result::ok)
                .fold(seen, |logs, line| logs + &line + "\n")
        });
        Daemon {
            child,
            tcp,
            logs: Some(logs),
        }
    }

    fn run(&self, args: &[&str]) -> Run {
        let output = self.command(args).output().expect("the binary runs");
        Run {
            code: output.status.code().expect("an exit code"),
            stdout: String::from_utf8(output.stdout).expect("UTF-8 stdout"),
            stderr: String::from_utf8(output.stderr).expect("UTF-8 stderr"),
        }
    }

    /// Runs `items <args> --json` and checks the contract: one envelope on
    /// stdout, nothing on stderr, `ok` exactly when no error.
    fn items(&self, args: &[&str]) -> (i32, Value) {
        let run = self.run(&[&["items"], args, &["--json"]].concat());
        assert_eq!(run.stderr, "", "--json writes nothing to stderr");
        assert_eq!(run.stdout.lines().count(), 1, "one line: {}", run.stdout);
        let envelope: Value = serde_json::from_str(&run.stdout).expect("stdout is JSON");
        let failed = envelope["diagnostics"]
            .as_array()
            .expect("diagnostics is a list")
            .iter()
            .any(|diagnostic| diagnostic["severity"] == "error");
        assert_eq!(envelope["ok"], !failed, "{envelope}");
        assert_eq!(envelope["result"].is_null(), failed, "{envelope}");
        (run.code, envelope)
    }
}

impl Daemon {
    /// Stops it the way systemd does, with SIGTERM.
    fn stop(mut self) -> (ExitStatus, String) {
        let pid = self.child.id().to_string();
        let killed = Command::new("kill")
            .args(["-TERM", &pid])
            .status()
            .expect("kill runs");
        assert!(killed.success());
        let status = self.child.wait().expect("the daemon exits");
        let logs = self.logs.take().expect("logs are read once");
        (status, logs.join().expect("the log reader ends"))
    }

    /// Kills it with no chance to clean up, leaving its socket behind.
    fn crash(self) {
        drop(self);
    }
}

impl Drop for Daemon {
    fn drop(&mut self) {
        // Already reaped after `stop`, which makes both a no-op.
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// The value after `name` in a log line, up to the next space.
fn field(line: &str, name: &str) -> String {
    let start = line.find(name).expect("the field") + name.len();
    line[start..]
        .split(' ')
        .next()
        .unwrap_or_default()
        .to_owned()
}

fn codes(envelope: &Value) -> Vec<&str> {
    let diagnostics = envelope["diagnostics"]
        .as_array()
        .expect("diagnostics is a list");
    diagnostics
        .iter()
        .map(|diagnostic| diagnostic["code"].as_str().expect("a code"))
        .collect()
}

fn http_get(address: &str, host: &str, path: &str) -> String {
    let mut stream = TcpStream::connect(address).expect("the TCP listener");
    write!(
        stream,
        "GET {path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n\r\n"
    )
    .expect("a request");
    let mut response = String::new();
    stream.read_to_string(&mut response).expect("a response");
    response
}

#[test]
fn items_go_through_the_daemon_on_its_socket() {
    let sandbox = Sandbox::new();
    let _daemon = sandbox.start();
    let open = json!({"id": 1, "title": "Buy milk", "status": "open"});
    let (code, added) = sandbox.items(&["add", " Buy milk "]);
    assert_eq!((code, &added["result"]), (0, &json!({"item": open})));
    sandbox.items(&["add", "Write the guide"]);

    let (code, done) = sandbox.items(&["done", "1"]);
    assert_eq!((code, &done["result"]["changed"]), (0, &json!(true)));
    let (code, again) = sandbox.items(&["done", "1"]);
    assert_eq!(code, 0);
    insta::assert_json_snapshot!(again);

    let (_, listed) = sandbox.items(&["list", "--status", "open"]);
    assert_eq!(listed["result"]["items"][0]["id"], 2);
    assert_eq!(listed["result"]["summary"], json!({"open": 1, "done": 1}));
    let (code, _) = sandbox.items(&["reopen", "1"]);
    assert_eq!(code, 0);

    let (code, removed) = sandbox.items(&["remove", "1"]);
    assert_eq!((code, &removed["result"]), (0, &json!({"item": open})));
    let (code, missing) = sandbox.items(&["remove", "1"]);
    assert_eq!((code, codes(&missing)), (4, vec!["NOT_FOUND"]));
    let (code, refused) = sandbox.items(&["add", "  "]);
    assert_eq!((code, codes(&refused)), (2, vec!["USAGE"]));

    let text = sandbox.run(&["items", "add", "Tea"]);
    assert_eq!((text.code, text.stdout.as_str()), (0, "added 3: Tea\n"));
}

#[test]
fn the_daemon_also_serves_local_and_allowed_hosts_on_tcp_and_stops_cleanly_on_sigterm() {
    let sandbox = Sandbox::new();
    let daemon = sandbox.start_with(&[(ALLOWED_HOSTS_VAR, "nas.local")]);
    sandbox.items(&["add", "Tea"]);
    let response = http_get(&daemon.tcp, &daemon.tcp, "/api/items");
    assert!(response.starts_with("HTTP/1.1 200 OK"), "{response}");
    assert!(response.contains(r#""title":"Tea""#), "{response}");
    let port = daemon.tcp.rsplit(':').next().expect("a port");
    let allowed = http_get(&daemon.tcp, &format!("nas.local:{port}"), "/api/items");
    assert!(allowed.starts_with("HTTP/1.1 200 OK"), "{allowed}");
    let rebound = http_get(&daemon.tcp, "attacker.example", "/api/items");
    assert!(rebound.starts_with("HTTP/1.1 403 Forbidden"), "{rebound}");

    let (status, logs) = daemon.stop();
    assert!(status.success(), "{status}\n{logs}");
    assert!(logs.contains("signal=\"SIGTERM\""), "{logs}");
    assert!(
        !sandbox.socket().exists(),
        "the socket is removed on shutdown"
    );
}

#[test]
fn a_second_daemon_leaves_a_live_socket_alone() {
    let sandbox = Sandbox::new();
    let _first = sandbox.start();
    let second = sandbox.run(&["run", "--listen", "127.0.0.1:0"]);
    assert_eq!(second.code, 1);
    assert!(
        second.stderr.contains("a daemon already answers at"),
        "{}",
        second.stderr
    );
}

#[test]
fn a_crashed_daemon_s_socket_is_replaced_and_ids_survive() {
    let sandbox = Sandbox::new();
    let daemon = sandbox.start();
    sandbox.items(&["add", "Tea"]);
    sandbox.items(&["remove", "1"]);
    daemon.crash();
    assert!(sandbox.socket().exists(), "a crash leaves the socket");

    let daemon = sandbox.start();
    let (_, added) = sandbox.items(&["add", "Coffee"]);
    assert_eq!(added["result"]["item"]["id"], 2, "ids are never reused");
    let (status, logs) = daemon.stop();
    assert!(status.success());
    assert!(logs.contains("removed a stale socket"), "{logs}");
}

#[test]
fn without_a_daemon_the_items_commands_are_unavailable() {
    let sandbox = Sandbox::new();
    let (code, envelope) = sandbox.items(&["list"]);
    assert_eq!((code, codes(&envelope)), (3, vec!["UNAVAILABLE"]));
    let hint = envelope["diagnostics"][0]["hint"].as_str().unwrap();
    assert!(hint.contains("__PROJECT__ run"), "{hint}");

    let elsewhere = sandbox.root.path().join("none.sock");
    let text = sandbox.run(&["items", "list", "--socket", path(&elsewhere)]);
    assert_eq!((text.code, text.stdout.as_str()), (3, ""));
    let expected = format!("error: no daemon at {}", elsewhere.display());
    assert!(text.stderr.starts_with(&expected), "{}", text.stderr);
}

#[test]
fn parse_errors_are_usage_and_help_lists_the_exit_codes() {
    let sandbox = Sandbox::new();
    let (code, envelope) = sandbox.items(&["lst"]);
    assert_eq!((code, codes(&envelope)), (2, vec!["USAGE"]));
    let help = sandbox.run(&["--help"]);
    assert_eq!(help.code, 0);
    for code in ["UNCHANGED", "INTERNAL", "USAGE", "UNAVAILABLE", "NOT_FOUND"] {
        assert!(help.stdout.contains(code), "--help lists {code}");
    }
}

#[test]
fn openapi_prints_the_committed_document() {
    let run = Sandbox::new().run(&["openapi"]);
    let committed = Path::new(env!("CARGO_MANIFEST_DIR")).join("openapi.json");
    assert_eq!(run.code, 0);
    assert_eq!(
        run.stdout,
        std::fs::read_to_string(committed).unwrap_or_default()
    );
}

#[test]
fn a_closed_pipe_keeps_the_exit_code_and_says_nothing() {
    let sandbox = Sandbox::new();
    let _daemon = sandbox.start();
    sandbox.items(&["add", "Tea"]);
    let cases: [(&[&str], i32); 5] = [
        (&["items", "list"], 0),
        (&["items", "list", "--json"], 0),
        (&["items", "remove", "9", "--json"], 4),
        (&["openapi"], 0),
        (&["--help"], 0),
    ];
    for (args, code) in cases {
        let (reader, writer) = std::io::pipe().expect("a pipe");
        // As `| head -0` does: the reader is gone before anything is written.
        drop(reader);
        let output = sandbox
            .command(args)
            .stdout(writer)
            .output()
            .expect("the binary runs");
        let stderr = String::from_utf8_lossy(&output.stderr);
        assert_eq!(output.status.code(), Some(code), "{args:?}: {stderr}");
        assert_eq!(stderr, "", "{args:?}");
    }
}

#[cfg(target_os = "linux")]
#[test]
fn a_failed_write_to_stdout_fails_the_command() {
    let sandbox = Sandbox::new();
    for args in [&["openapi"][..], &["items", "list", "--json"], &["--help"]] {
        let full = std::fs::File::create("/dev/full").expect("/dev/full");
        let output = sandbox
            .command(args)
            .stdout(full)
            .output()
            .expect("the binary runs");
        let stderr = String::from_utf8_lossy(&output.stderr);
        assert_eq!(output.status.code(), Some(1), "{args:?}: {stderr}");
        assert!(
            stderr.starts_with("error: cannot write to stdout"),
            "{args:?}: {stderr}"
        );
    }
}

fn path(path: &Path) -> &str {
    path.to_str().expect("a UTF-8 path")
}
