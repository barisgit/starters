//! Diagnostics and their codes. `Code::exit` is the exit-code table: one
//! exhaustive match, so a new code does not compile until it has a number,
//! and `--help` prints the table from it. Keep the numbers; agents branch on
//! them.

use std::fmt;

use serde::{Serialize, Serializer};

/// What happened, for a program to branch on; the message is for people.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Code {
    /// The command asked for what already was, so nothing changed.
    Unchanged,
    Internal,
    Usage,
    Config,
    Store,
    NotFound,
}

impl Code {
    /// Every code, in the order `--help` lists them. A new code does not
    /// compile until the tests' chain names it, which then fails until it is
    /// here too.
    pub const ALL: [Self; 6] = [
        Self::Unchanged,
        Self::Internal,
        Self::Usage,
        Self::Config,
        Self::Store,
        Self::NotFound,
    ];

    /// The process exit code. 0 means the command did what was asked; its
    /// codes are warnings.
    pub const fn exit(self) -> u8 {
        match self {
            Self::Unchanged => 0,
            Self::Internal => 1,
            Self::Usage => 2,
            Self::Config => 3,
            Self::Store => 4,
            Self::NotFound => 5,
        }
    }

    const fn means(self) -> &'static str {
        match self {
            Self::Unchanged => "warning: already so, nothing changed",
            Self::Internal => "a bug in __PROJECT__",
            Self::Usage => "bad command, flag or value (a title, id or status); nothing ran",
            Self::Config => "a config file or setting is invalid, or no store path can be found",
            Self::Store => "the items file cannot be read, parsed or written",
            Self::NotFound => "no item has that id",
        }
    }

    pub const fn severity(self) -> Severity {
        if self.exit() == 0 {
            Severity::Warning
        } else {
            Severity::Error
        }
    }

    /// The name in JSON and in the help.
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Unchanged => "UNCHANGED",
            Self::Internal => "INTERNAL",
            Self::Usage => "USAGE",
            Self::Config => "CONFIG",
            Self::Store => "STORE",
            Self::NotFound => "NOT_FOUND",
        }
    }
}

impl Serialize for Code {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(self.as_str())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warning,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Diagnostic {
    pub code: Code,
    pub severity: Severity,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
}

impl Diagnostic {
    pub fn new(code: Code, message: impl Into<String>) -> Self {
        Self {
            code,
            severity: code.severity(),
            message: message.into(),
            hint: None,
        }
    }

    #[must_use]
    pub fn with_hint(mut self, hint: impl Into<String>) -> Self {
        self.hint = Some(hint.into());
        self
    }
}

impl fmt::Display for Diagnostic {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let label = match self.severity {
            Severity::Error => "error",
            Severity::Warning => "warning",
        };
        write!(f, "{label}: {}", self.message)?;
        if let Some(hint) = &self.hint {
            write!(f, "\n  hint: {hint}")?;
        }
        Ok(())
    }
}

/// The exit-code table for `--help`.
pub fn exit_code_help() -> String {
    let rows: Vec<String> = Code::ALL
        .into_iter()
        .map(|code| format!("  {}  {:<10} {}", code.exit(), code.as_str(), code.means()))
        .collect();
    format!(
        "Exit codes (with --json, each diagnostic's code):\n{}",
        rows.join("\n")
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The code after `code` in [`Code::ALL`]. No `_ =>`: a new code does not
    /// compile until it has an arm; link it into the chain (not `=> None`
    /// alone) so the test below fails until ALL lists it.
    fn after(code: Code) -> Option<Code> {
        match code {
            Code::Unchanged => Some(Code::Internal),
            Code::Internal => Some(Code::Usage),
            Code::Usage => Some(Code::Config),
            Code::Config => Some(Code::Store),
            Code::Store => Some(Code::NotFound),
            Code::NotFound => None,
        }
    }

    #[test]
    fn all_lists_every_code() {
        let chain: Vec<Code> =
            std::iter::successors(Some(Code::ALL[0]), |&code| after(code)).collect();
        assert_eq!(chain, Code::ALL);
    }

    #[test]
    fn the_exit_codes_are_fixed() {
        let table: Vec<(&str, u8)> = Code::ALL
            .into_iter()
            .map(|code| (code.as_str(), code.exit()))
            .collect();
        let expected = [
            ("UNCHANGED", 0),
            ("INTERNAL", 1),
            ("USAGE", 2),
            ("CONFIG", 3),
            ("STORE", 4),
            ("NOT_FOUND", 5),
        ];
        assert_eq!(table, expected);
    }

    #[test]
    fn only_exit_zero_codes_are_warnings() {
        for code in Code::ALL {
            assert_eq!(
                code.severity() == Severity::Warning,
                code.exit() == 0,
                "{code:?}"
            );
        }
    }
}
