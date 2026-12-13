//! The command tree. Values are parsed by `app-core`'s own types here, so a
//! bad title, id or status is a usage error before anything runs.

use std::ffi::OsString;
use std::path::PathBuf;

use app_core::{ItemId, Status, Title};
use clap::builder::{PossibleValuesParser, TypedValueParser};
use clap::{Parser, Subcommand};

use crate::config::{PROJECT_FILE, STORE_VAR};
use crate::diagnostic::{self, Code, Diagnostic};

#[derive(Debug, Parser)]
#[command(name = env!("CARGO_BIN_NAME"), version, about = "Keep a list of items, each open or done.")]
#[command(after_help = diagnostic::exit_code_help())]
pub struct Cli {
    /// Print exactly one JSON object {ok, result, diagnostics} on stdout.
    #[arg(long, global = true)]
    pub json: bool,

    /// The items file. Overrides the environment and config files.
    #[arg(long, global = true, value_name = "PATH")]
    pub store: Option<PathBuf>,

    #[command(subcommand)]
    pub command: Command,
}

#[derive(Debug, Subcommand)]
pub enum Command {
    /// Add, list, change and remove items.
    #[command(subcommand)]
    Items(ItemsCommand),
    /// Show each setting, its value and where it came from.
    #[command(long_about = config_help())]
    Config,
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
    /// Mark an item done; one already done stays so, with an UNCHANGED warning.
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

fn config_help() -> String {
    format!(
        "Show each setting, its value and where it came from.\n\n\
         The first of these that sets a value wins:\n  \
         1. the flag (--store)\n  \
         2. the environment ({STORE_VAR})\n  \
         3. {PROJECT_FILE}, the nearest found walking up from the working directory\n  \
         4. $XDG_CONFIG_HOME/__PROJECT__/config.toml, else ~/.config/__PROJECT__/config.toml\n  \
         5. the default, $XDG_DATA_HOME/__PROJECT__/items.json, else ~/.local/share/__PROJECT__/items.json\n\n\
         A relative path in a file resolves against that file's directory, otherwise against the working directory. \
         A file may only hold `store = \"<path>\"`; another key is a CONFIG error."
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
    let message = first.strip_prefix("error: ").unwrap_or(&first);
    let mut hint: Vec<String> = paragraphs.collect();
    hint.push(
        concat!(
            "`",
            env!("CARGO_BIN_NAME"),
            " --help` lists commands and flags"
        )
        .to_owned(),
    );
    Diagnostic::new(Code::Usage, message).with_hint(hint.join("; "))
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
    fn a_parse_error_keeps_clap_s_hints() {
        let error = parse(&argv(&["bin", "items", "list", "--status", "later"])).unwrap_err();
        let diagnostic = usage_error(&error);
        assert_eq!(
            diagnostic.message,
            "invalid value 'later' for '--status <STATUS>' [possible values: open, done]"
        );
        assert_eq!(diagnostic.code, Code::Usage);
    }

    #[test]
    fn json_counts_only_before_the_separator() {
        assert!(wants_json(&argv(&["bin", "items", "--json", "list"])));
        assert!(!wants_json(&argv(&["bin", "items", "add", "--", "--json"])));
    }
}
