//! The items file: JSON, loaded whole and saved whole. A save writes a
//! temporary file beside the store and renames it over the old one, so a
//! crash leaves the old or the new file, never half of one.
//!
//! There is no lock: one writer at a time. Two commands that change the same
//! file at once each load, change and save their own copy, so the last save
//! wins and both `items add` can issue the same id.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use app_core::Items;
use tempfile::NamedTempFile;

use crate::diagnostic::{Code, Diagnostic};

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error("cannot read {}: {source}", path.display())]
    Read { path: PathBuf, source: io::Error },
    #[error("{} is not a valid items file: {source}", path.display())]
    Corrupt {
        path: PathBuf,
        source: serde_json::Error,
    },
    #[error("cannot write {}: {source}", path.display())]
    Write { path: PathBuf, source: io::Error },
}

impl From<StoreError> for Diagnostic {
    fn from(error: StoreError) -> Self {
        let hint = match &error {
            StoreError::Corrupt { .. } => {
                "fix or move the file; a missing file starts an empty list"
            }
            StoreError::Read { .. } | StoreError::Write { .. } => {
                "check the path and its permissions, or choose another with --store"
            }
        };
        Self::new(Code::Store, error.to_string()).with_hint(hint)
    }
}

/// The items at `path`; no file yet is an empty list.
pub fn load(path: &Path) -> Result<Items, StoreError> {
    let text = match fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Items::default()),
        Err(source) => {
            return Err(StoreError::Read {
                path: path.to_owned(),
                source,
            });
        }
    };
    serde_json::from_str(&text).map_err(|source| StoreError::Corrupt {
        path: path.to_owned(),
        source,
    })
}

/// Replaces the file at `path` atomically, creating its directory.
pub fn save(path: &Path, items: &Items) -> Result<(), StoreError> {
    write_atomically(path, items).map_err(|source| StoreError::Write {
        path: path.to_owned(),
        source,
    })
}

fn write_atomically(path: &Path, items: &Items) -> io::Result<()> {
    let dir = path.parent().unwrap_or(Path::new("."));
    fs::create_dir_all(dir)?;
    let mut file = NamedTempFile::new_in(dir)?;
    serde_json::to_writer_pretty(&mut file, items)?;
    file.write_all(b"\n")?;
    file.as_file().sync_all()?;
    file.persist(path).map_err(|error| error.error)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use app_core::Title;

    #[test]
    fn saves_and_loads_through_a_new_directory() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nested/items.json");
        let mut items = Items::default();
        items.add(Title::parse("Tea").unwrap()).unwrap();
        save(&path, &items).unwrap();
        assert_eq!(load(&path).unwrap(), items);
        let entries = fs::read_dir(path.parent().unwrap()).unwrap().count();
        assert_eq!(entries, 1, "no temporary file is left behind");
    }

    #[test]
    fn a_missing_file_is_an_empty_list() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(
            load(&dir.path().join("none.json")).unwrap(),
            Items::default()
        );
    }
}
