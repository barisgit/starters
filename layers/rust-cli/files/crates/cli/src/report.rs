//! What a command produced: its result for the envelope's `result` and for
//! text, and the diagnostics beside it.

use std::fmt;

use app_core::{Item, Summary};
use serde::Serialize;

use crate::config::Config;
use crate::diagnostic::{Code, Diagnostic};

/// A command's result. In JSON each variant is the object of its fields.
#[derive(Debug, Clone, Serialize)]
#[serde(untagged)]
pub enum Report {
    Added { item: Item },
    Listed { items: Vec<Item>, summary: Summary },
    StatusSet { item: Item, changed: bool },
    Removed { item: Item },
    Config(Config),
}

#[derive(Debug)]
pub struct Outcome {
    pub result: Result<Report, Diagnostic>,
    pub warnings: Vec<Diagnostic>,
}

impl Report {
    /// What the result warns about: the command did what was asked, but
    /// perhaps not what the caller expected.
    fn warnings(&self) -> Vec<Diagnostic> {
        match self {
            Self::StatusSet {
                item,
                changed: false,
            } => vec![Diagnostic::new(
                Code::Unchanged,
                format!("item {} is already {}", item.id, item.status),
            )],
            _ => Vec::new(),
        }
    }
}

impl Outcome {
    pub fn new(result: Result<Report, Diagnostic>) -> Self {
        let warnings = result.as_ref().map(Report::warnings).unwrap_or_default();
        Self { result, warnings }
    }

    pub fn failed(error: Diagnostic) -> Self {
        Self {
            result: Err(error),
            warnings: Vec::new(),
        }
    }

    pub fn exit(&self) -> u8 {
        self.result
            .as_ref()
            .err()
            .map_or(0, |error| error.code.exit())
    }
}

impl fmt::Display for Report {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Added { item } => write!(f, "added {}: {}", item.id, item.title),
            Self::Listed { items, summary } => {
                for item in items {
                    writeln!(f, "{:>4}  {:<4}  {}", item.id, item.status, item.title)?;
                }
                write!(f, "{} open, {} done", summary.open, summary.done)
            }
            Self::StatusSet { item, .. } => {
                write!(f, "{} {}: {}", item.id, item.status, item.title)
            }
            Self::Removed { item } => write!(f, "removed {}: {}", item.id, item.title),
            Self::Config(config) => {
                let store = &config.store;
                write!(f, "store = {}  ({})", store.value.display(), store.source)
            }
        }
    }
}
