//! The SQLite database: opening and migrating it, and each change the API
//! makes. One connection behind a mutex serves every request, which keeps a
//! read and the write that depends on it together; the API calls these
//! blocking methods from `spawn_blocking`.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use app_core::{Item, ItemId, ItemNotFound, Status, Summary, Title};
use rusqlite::{Connection, OptionalExtension, Row};
use rusqlite_migration::{M, Migrations};

/// The schema, one SQL file per step. A released step never changes; a new
/// one goes at the end.
const STEPS: &[M<'static>] = &[M::up(include_str!("../migrations/0001_items.sql"))];

pub const MIGRATIONS: Migrations<'static> = Migrations::from_slice(STEPS);

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error(transparent)]
    NotFound(#[from] ItemNotFound),
    #[error("cannot open the database {}: {source}", path.display())]
    Open {
        path: PathBuf,
        source: rusqlite::Error,
    },
    #[error("cannot migrate the database: {0}")]
    Migrate(#[from] rusqlite_migration::Error),
    #[error("database error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("the database holds {0}")]
    Corrupt(String),
}

/// What [`Store::set_status`] did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StatusSet {
    pub item: Item,
    /// False when the item already had the status; nothing was written.
    pub changed: bool,
}

pub struct Store {
    connection: Mutex<Connection>,
}

impl Store {
    /// Opens or creates the database file in WAL mode, so a reader such as
    /// the `sqlite3` shell never blocks the daemon's writes.
    pub fn open(path: &Path) -> Result<Self, StoreError> {
        let open_error = |source| StoreError::Open {
            path: path.to_owned(),
            source,
        };
        let connection = Connection::open(path).map_err(open_error)?;
        connection
            .pragma_update_and_check(None, "journal_mode", "WAL", |_| Ok(()))
            .map_err(open_error)?;
        Self::migrated(connection)
    }

    /// A database that lives as long as the store: for tests.
    pub fn in_memory() -> Result<Self, StoreError> {
        Self::migrated(Connection::open_in_memory()?)
    }

    fn migrated(mut connection: Connection) -> Result<Self, StoreError> {
        MIGRATIONS.to_latest(&mut connection)?;
        Ok(Self {
            connection: Mutex::new(connection),
        })
    }

    /// Each method leaves the database consistent at every statement, so a
    /// panic in another request leaves nothing to repair behind the lock.
    fn lock(&self) -> MutexGuard<'_, Connection> {
        self.connection
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }

    /// The items with `status`, or all, in the order they were added, and
    /// the counts over all items.
    pub fn list(&self, status: Option<Status>) -> Result<(Vec<Item>, Summary), StoreError> {
        let connection = self.lock();
        let mut select = connection.prepare(
            "SELECT id, title, status FROM items WHERE ?1 IS NULL OR status = ?1 ORDER BY id",
        )?;
        let items = select
            .query_map([status.map(Status::as_str)], read_row)?
            .map(|row| to_item(row?))
            .collect::<Result<Vec<_>, _>>()?;
        let mut count = connection.prepare("SELECT status, COUNT(*) FROM items GROUP BY status")?;
        let mut summary = Summary::default();
        for row in count.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get(1)?)))? {
            let (name, count): (String, i64) = row?;
            let count = usize::try_from(count).map_err(|error| corrupt("a count", &error))?;
            match parse_status(&name)? {
                Status::Open => summary.open = count,
                Status::Done => summary.done = count,
            }
        }
        Ok((items, summary))
    }

    /// Adds an open item under a new id.
    pub fn add(&self, title: Title) -> Result<Item, StoreError> {
        let connection = self.lock();
        let status = Status::Open;
        connection.execute(
            "INSERT INTO items (title, status) VALUES (?1, ?2)",
            (title.as_str(), status.as_str()),
        )?;
        Ok(Item {
            id: parse_id(connection.last_insert_rowid())?,
            title,
            status,
        })
    }

    /// Sets an item's status; setting the status it has writes nothing.
    pub fn set_status(&self, id: ItemId, status: Status) -> Result<StatusSet, StoreError> {
        let connection = self.lock();
        let mut item = get(&connection, id)?;
        let changed = item.status != status;
        if changed {
            connection.execute(
                "UPDATE items SET status = ?2 WHERE id = ?1",
                (key(id)?, status.as_str()),
            )?;
            item.status = status;
        }
        Ok(StatusSet { item, changed })
    }

    /// Removes an item and returns it. Its id is not issued again.
    pub fn remove(&self, id: ItemId) -> Result<Item, StoreError> {
        let connection = self.lock();
        let item = get(&connection, id)?;
        connection.execute("DELETE FROM items WHERE id = ?1", [key(id)?])?;
        Ok(item)
    }
}

fn get(connection: &Connection, id: ItemId) -> Result<Item, StoreError> {
    let row = connection
        .query_row(
            "SELECT id, title, status FROM items WHERE id = ?1",
            [key(id)?],
            read_row,
        )
        .optional()?;
    to_item(row.ok_or(ItemNotFound(id))?)
}

/// The row's key; an id SQLite cannot hold names no item.
fn key(id: ItemId) -> Result<i64, ItemNotFound> {
    i64::try_from(id.get()).map_err(|_| ItemNotFound(id))
}

/// A row's columns, before they are checked.
type Columns = (i64, String, String);

fn read_row(row: &Row<'_>) -> rusqlite::Result<Columns> {
    Ok((row.get(0)?, row.get(1)?, row.get(2)?))
}

/// A row as an item, checked by core's parsers like any other input.
fn to_item((id, title, status): Columns) -> Result<Item, StoreError> {
    Ok(Item {
        id: parse_id(id)?,
        title: Title::parse(&title).map_err(|error| corrupt("a title", &error))?,
        status: parse_status(&status)?,
    })
}

fn parse_id(id: i64) -> Result<ItemId, StoreError> {
    u64::try_from(id)
        .map(ItemId::new)
        .map_err(|error| corrupt("an id", &error))
}

fn parse_status(name: &str) -> Result<Status, StoreError> {
    name.parse().map_err(|error| corrupt("a status", &error))
}

fn corrupt(what: &str, error: &dyn std::error::Error) -> StoreError {
    StoreError::Corrupt(format!("an invalid {what}: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn title(text: &str) -> Title {
        Title::parse(text).unwrap()
    }

    #[test]
    fn the_migrations_are_valid() {
        MIGRATIONS.validate().unwrap();
    }

    #[test]
    fn ids_are_not_reused_after_removing_the_newest_item() {
        let store = Store::in_memory().unwrap();
        let first = store.add(title("a")).unwrap().id;
        store.remove(first).unwrap();
        assert_ne!(store.add(title("b")).unwrap().id, first);
    }

    #[test]
    fn a_file_database_keeps_its_items_and_uses_wal() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("items.db");
        let added = Store::open(&path).unwrap().add(title("Tea")).unwrap();
        let store = Store::open(&path).unwrap();
        assert_eq!(store.list(None).unwrap().0, [added]);
        let mode: String = store
            .lock()
            .query_row("PRAGMA journal_mode", [], |row| row.get(0))
            .unwrap();
        assert_eq!(mode, "wal");
    }

    #[test]
    fn a_row_core_would_refuse_is_corrupt_not_an_item() {
        let store = Store::in_memory().unwrap();
        store
            .lock()
            .execute(
                "INSERT INTO items (title, status) VALUES ('a', 'later')",
                [],
            )
            .unwrap();
        let error = store.list(None).unwrap_err();
        assert!(matches!(error, StoreError::Corrupt(_)), "{error}");
    }
}
