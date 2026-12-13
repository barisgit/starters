//! What each command does: resolve the config, load the store, apply the
//! change through `app-core`, save when something changed.

use std::path::{Path, PathBuf};

use app_core::{IdsExhausted, ItemId, ItemNotFound, Items, Status};

use crate::args::{Command, ItemsCommand};
use crate::config::{self, Environment};
use crate::diagnostic::{Code, Diagnostic};
use crate::report::{Outcome, Report};
use crate::store;

pub fn run(command: Command, store_flag: Option<PathBuf>) -> Outcome {
    Outcome::new(execute(command, store_flag))
}

fn execute(command: Command, store_flag: Option<PathBuf>) -> Result<Report, Diagnostic> {
    let config = config::resolve(store_flag, &Environment::read()?)?;
    match command {
        Command::Config => Ok(Report::Config(config)),
        Command::Items(command) => items(command, &config.store.value),
    }
}

fn items(command: ItemsCommand, path: &Path) -> Result<Report, Diagnostic> {
    let mut items = store::load(path)?;
    match command {
        ItemsCommand::Add { title } => {
            let item = items.add(title)?.clone();
            store::save(path, &items)?;
            Ok(Report::Added { item })
        }
        ItemsCommand::List { status } => Ok(Report::Listed {
            items: items.list(status).cloned().collect(),
            summary: items.summary(),
        }),
        ItemsCommand::Done { id } => set_status(&mut items, path, id, Status::Done),
        ItemsCommand::Reopen { id } => set_status(&mut items, path, id, Status::Open),
        ItemsCommand::Remove { id } => {
            let item = items.remove(id)?;
            store::save(path, &items)?;
            Ok(Report::Removed { item })
        }
    }
}

/// Setting the status an item has is not an error and writes nothing; the
/// report carries `changed: false`, which `Report::warnings` turns into
/// UNCHANGED.
fn set_status(
    items: &mut Items,
    path: &Path,
    id: ItemId,
    status: Status,
) -> Result<Report, Diagnostic> {
    let change = items.set_status(id, status)?;
    let report = Report::StatusSet {
        item: change.item.clone(),
        changed: change.changed,
    };
    if change.changed {
        store::save(path, items)?;
    }
    Ok(report)
}

impl From<ItemNotFound> for Diagnostic {
    fn from(error: ItemNotFound) -> Self {
        Self::new(Code::NotFound, error.to_string()).with_hint(concat!(
            "`",
            env!("CARGO_BIN_NAME"),
            " items list` shows the ids"
        ))
    }
}

impl From<IdsExhausted> for Diagnostic {
    fn from(error: IdsExhausted) -> Self {
        Self::new(Code::Store, error.to_string()).with_hint("start a new items file with --store")
    }
}
