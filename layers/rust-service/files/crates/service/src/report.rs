//! What an items command produced: its result for the envelope and for
//! text, and the warnings beside it.

use std::fmt;

use app_service::dto::{Item, ItemList, StatusChanged};
use serde::Serialize;

use crate::diagnostic::{Code, Diagnostic};

/// A command's result. In JSON each variant is the object of its fields.
#[derive(Debug, Clone, Serialize)]
#[serde(untagged)]
pub enum Report {
    Added { item: Item },
    Listed(ItemList),
    StatusSet(StatusChanged),
    Removed { item: Item },
}

#[derive(Debug)]
pub struct Outcome {
    pub result: Result<Report, Diagnostic>,
    pub warnings: Vec<Diagnostic>,
}

impl Report {
    /// Done as asked, but perhaps not what the caller expected.
    fn warnings(&self) -> Vec<Diagnostic> {
        match self {
            Self::StatusSet(StatusChanged {
                item,
                changed: false,
            }) => vec![Diagnostic::new(
                Code::Unchanged,
                format!("item {} is already {}", item.id, status(item)),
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

/// The status's name, from core's registry.
fn status(item: &Item) -> app_core::Status {
    item.status.into()
}

impl fmt::Display for Report {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Added { item } => write!(f, "added {}: {}", item.id, item.title),
            Self::Listed(ItemList { items, summary }) => {
                for item in items {
                    writeln!(f, "{:>4}  {:<4}  {}", item.id, status(item), item.title)?;
                }
                write!(f, "{} open, {} done", summary.open, summary.done)
            }
            Self::StatusSet(StatusChanged { item, .. }) => {
                write!(f, "{} {}: {}", item.id, status(item), item.title)
            }
            Self::Removed { item } => write!(f, "removed {}: {}", item.id, item.title),
        }
    }
}
