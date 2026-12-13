//! The command tree. Item values are parsed by `app-core`'s own types here,
//! so a bad title, id or status is a usage error before the daemon is asked.

use std::ffi::OsString;
use std::net::SocketAddr;
use std::path::PathBuf;

use app_core::{ItemId, Status, Title};
use app_service::NAME;
use clap::builder::{PossibleValuesParser, TypedValueParser};
use clap::{Args, Parser, Subcommand};

use crate::config::{self, ALLOWED_HOSTS_VAR, DB_VAR, LISTEN_VAR, SOCKET_VAR, WEB_VAR};
use crate::diagnostic::{self, Code, Diagnostic};

#[derive(Debug, Parser)]
#[command(name = env!("CARGO_BIN_NAME"), version)]
#[command(about = "Keep a list of items, each open or done, in a daemon with an HTTP API.")]
#[command(after_help = diagnostic::exit_code_help())]
pub struct Cli {
    /// The daemon's unix socket. See `run --help` for the default.
    #[arg(long, global = true, value_name = "PATH")]
    pub socket: Option<PathBuf>,

    #[command(subcommand)]
    pub command: Command,
}

#[derive(Debug, Subcommand)]
pub enum Command {
    /// Run the daemon: the API on TCP and the unix socket, and the UI.
    #[command(long_about = run_help())]
    Run(Run),
    /// Add, list, change and remove items through the running daemon.
    Items(Items),
    /// Print the document that describes the API (openapi.json).
    Openapi,
}

#[derive(Debug, Args)]
pub struct Run {
    /// The TCP address for the API and the UI.
    #[arg(long, value_name = "ADDRESS")]
    pub listen: Option<SocketAddr>,
    /// The SQLite database file.
    #[arg(long, value_name = "PATH")]
    pub db: Option<PathBuf>,
    /// Serve this directory at /, with index.html for paths that are no file.
    #[arg(long, value_name = "DIR")]
    pub web: Option<PathBuf>,
    /// Answer on TCP to this host name too, as a LAN name under
    /// `--listen 0.0.0.0:8090`; repeat for more.
    #[arg(long, value_name = "NAME", value_parser = config::allowed_host)]
    pub allowed_host: Vec<String>,
}

#[derive(Debug, Args)]
pub struct Items {
    /// Print exactly one JSON object {ok, result, diagnostics} on stdout.
    #[arg(long, global = true)]
    pub json: bool,

    #[command(subcommand)]
    pub command: ItemsCommand,
}

#[derive(Debug, Subcommand)]
pub enum ItemsCommand {
    /// Add an open item.
    Add {
        /// 1 to 120 characters, trimmed, no control characters.
        #[arg(value_parser = Title::parse)]
        title: Title,
    },
    /// List items in the order they were added, with counts by status.
    List {
        /// Only items with this status.
        #[arg(long, value_parser = status_parser())]
        status: Option<Status>,
    },
    /// Mark an item done; one already done gives an UNCHANGED warning.
    Done { id: ItemId },
    /// Mark an item open again; one already open gives an UNCHANGED warning.
    Reopen { id: ItemId },
    /// Remove an item. Its id is not used again.
    Remove { id: ItemId },
}

fn status_parser() -> impl TypedValueParser<Value = Status> {
    PossibleValuesParser::new(Status::ALL.map(Status::as_str))
        .try_map(|name| name.parse::<Status>())
}

fn run_help() -> String {
    format!(
        "Run the daemon: the API on TCP and the unix socket, and the UI.\n\n\
         Each setting is its flag, else its variable, else the default:\n  \
         --listen  {LISTEN_VAR}  127.0.0.1:8090\n  \
         --db      {DB_VAR}      $XDG_DATA_HOME/{NAME}/items.db, else ~/.local/share/{NAME}/items.db\n  \
         --socket  {SOCKET_VAR}  $XDG_RUNTIME_DIR/{NAME}.sock, else beside {DB_VAR}'s or the default database (not --db's)\n  \
         --web     {WEB_VAR}     none: the API alone\n  \
         --allowed-host  {ALLOWED_HOSTS_VAR}  none (comma-separated): TCP answers only localhost, \
         127.0.0.1, [::1] and the listen address\n\n\
         The items commands find the socket the same way. Logs go to stderr, filtered by RUST_LOG \
         (default info). SIGTERM or SIGINT stops it after in-flight requests. Under systemd \
         (Type=notify) it reports readiness and stopping and pings the watchdog."
    )
}

pub fn parse(argv: &[OsString]) -> Result<Cli, clap::Error> {
    Cli::try_parse_from(argv)
}

/// A parse error as USAGE: clap's first paragraph is the message, the
/// others (possible values, a similar command, the usage line) the hint.
pub fn usage_error(error: &clap::Error) -> Diagnostic {
    let rendered = error.render().to_string();
    let mut paragraphs = rendered
        .split("\n\n")
        .map(|paragraph| paragraph.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|paragraph| {
            !paragraph.is_empty() && !paragraph.starts_with("For more information")
        });
    let first = paragraphs.next().unwrap_or_default();
    let message = first.strip_prefix("error: ").unwrap_or(&first).to_owned();
    let hint = paragraphs
        .chain([format!(
            "`{} --help` lists commands and flags",
            env!("CARGO_BIN_NAME")
        )])
        .collect::<Vec<_>>()
        .join("; ");
    Diagnostic::new(Code::Usage, message).with_hint(hint)
}

/// Whether `--json` is among the arguments, so a parse error can still answer
/// in JSON. A `--json` after `--` is a value, not the flag.
pub fn wants_json(argv: &[OsString]) -> bool {
    argv.iter()
        .skip(1)
        .take_while(|arg| *arg != "--")
        .any(|arg| arg == "--json")
}

#[cfg(test)]
mod tests {
    use super::*;
    use clap::CommandFactory;

    fn argv(args: &[&str]) -> Vec<OsString> {
        args.iter().map(OsString::from).collect()
    }

    #[test]
    fn the_command_tree_is_consistent() {
        Cli::command().debug_assert();
    }

    #[test]
    fn a_bad_status_is_usage_with_the_possible_values() {
        let error = parse(&argv(&["bin", "items", "list", "--status", "later"])).unwrap_err();
        let diagnostic = usage_error(&error);
        assert_eq!(diagnostic.code, Code::Usage);
        assert_eq!(
            diagnostic.message,
            "invalid value 'later' for '--status <STATUS>' [possible values: open, done]"
        );
    }

    #[test]
    fn json_counts_only_before_the_separator() {
        assert!(wants_json(&argv(&["bin", "items", "--json", "list"])));
        assert!(!wants_json(&argv(&["bin", "items", "add", "--", "--json"])));
    }
}
