//! [`Items`]: the collection, and the only code that changes an item. Ids
//! count up from 1 and are never reused; a stored collection is checked for
//! that when it is deserialized.

use alloc::collections::BTreeSet;
use alloc::vec::Vec;

use serde::{Deserialize, Serialize};

use super::{Item, ItemId, Status, Title};

/// Every item, in the order they were added.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "Stored")]
pub struct Items {
    next_id: ItemId,
    items: Vec<Item>,
}

/// The serialized form, checked before it becomes [`Items`].
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Stored {
    next_id: ItemId,
    items: Vec<Item>,
}

/// How many items are in each status.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct Summary {
    pub open: usize,
    pub done: usize,
}

/// What [`Items::set_status`] did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct StatusChange<'a> {
    pub item: &'a Item,
    /// False when the item already had the status.
    pub changed: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("no item with id {0}")]
pub struct ItemNotFound(pub ItemId);

/// Every id below `u64::MAX` has been issued: `u64::MAX` is never issued,
/// since the id after it would not fit.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("no item ids left")]
pub struct IdsExhausted;

/// Why a stored collection was refused.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum InvalidItems {
    #[error("item id {0} appears more than once")]
    DuplicateId(ItemId),
    #[error("item id {id} is not below next_id {next_id}")]
    IdNotIssued { id: ItemId, next_id: ItemId },
}

impl Default for Items {
    fn default() -> Self {
        Self {
            next_id: ItemId::new(1),
            items: Vec::new(),
        }
    }
}

impl Items {
    /// Adds an open item under the next id.
    ///
    /// ```
    /// use app_core::{Items, ItemId, Status, Title};
    ///
    /// let mut items = Items::default();
    /// let item = items.add(Title::parse("Tea")?)?;
    /// assert_eq!((item.id, item.status), (ItemId::new(1), Status::Open));
    /// # Ok::<(), Box<dyn core::error::Error>>(())
    /// ```
    pub fn add(&mut self, title: Title) -> Result<&Item, IdsExhausted> {
        let id = self.next_id;
        self.next_id = ItemId::new(id.get().checked_add(1).ok_or(IdsExhausted)?);
        let index = self.items.len();
        self.items.push(Item {
            id,
            title,
            status: Status::Open,
        });
        Ok(&self.items[index])
    }

    #[must_use]
    pub fn get(&self, id: ItemId) -> Option<&Item> {
        self.items.iter().find(|item| item.id == id)
    }

    /// Sets an item's status; setting the status it has changes nothing.
    ///
    /// ```
    /// use app_core::{Items, Status, Title};
    ///
    /// let mut items = Items::default();
    /// let id = items.add(Title::parse("Tea")?)?.id;
    /// assert!(items.set_status(id, Status::Done)?.changed);
    /// assert!(!items.set_status(id, Status::Done)?.changed);
    /// # Ok::<(), Box<dyn core::error::Error>>(())
    /// ```
    pub fn set_status(
        &mut self,
        id: ItemId,
        status: Status,
    ) -> Result<StatusChange<'_>, ItemNotFound> {
        let item = self
            .items
            .iter_mut()
            .find(|item| item.id == id)
            .ok_or(ItemNotFound(id))?;
        let changed = item.status != status;
        item.status = status;
        Ok(StatusChange { item, changed })
    }

    /// Removes an item and returns it. Its id is not issued again.
    pub fn remove(&mut self, id: ItemId) -> Result<Item, ItemNotFound> {
        let index = self
            .items
            .iter()
            .position(|item| item.id == id)
            .ok_or(ItemNotFound(id))?;
        Ok(self.items.remove(index))
    }

    /// The items with `status`, or all of them, in the order they were added.
    ///
    /// ```
    /// use app_core::{Items, Status, Title};
    ///
    /// let mut items = Items::default();
    /// items.add(Title::parse("Tea")?)?;
    /// assert_eq!(items.list(Some(Status::Done)).count(), 0);
    /// assert_eq!(items.list(None).count(), 1);
    /// # Ok::<(), Box<dyn core::error::Error>>(())
    /// ```
    pub fn list(&self, status: Option<Status>) -> impl Iterator<Item = &Item> {
        self.items
            .iter()
            .filter(move |item| status.is_none_or(|status| item.status == status))
    }

    #[must_use]
    pub fn summary(&self) -> Summary {
        let mut summary = Summary::default();
        for item in &self.items {
            match item.status {
                Status::Open => summary.open += 1,
                Status::Done => summary.done += 1,
            }
        }
        summary
    }
}

impl TryFrom<Stored> for Items {
    type Error = InvalidItems;

    fn try_from(stored: Stored) -> Result<Self, Self::Error> {
        let mut seen = BTreeSet::new();
        for item in &stored.items {
            if item.id >= stored.next_id {
                return Err(InvalidItems::IdNotIssued {
                    id: item.id,
                    next_id: stored.next_id,
                });
            }
            if !seen.insert(item.id) {
                return Err(InvalidItems::DuplicateId(item.id));
            }
        }
        Ok(Self {
            next_id: stored.next_id,
            items: stored.items,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn title(text: &str) -> Title {
        Title::parse(text).unwrap()
    }

    #[test]
    fn ids_are_not_reused_after_a_removal() {
        let mut items = Items::default();
        let first = items.add(title("a")).unwrap().id;
        items.remove(first).unwrap();
        let second = items.add(title("b")).unwrap().id;
        assert_ne!(first, second);
    }

    #[test]
    fn a_missing_id_is_not_found() {
        let mut items = Items::default();
        let missing = ItemId::new(9);
        assert_eq!(items.remove(missing), Err(ItemNotFound(missing)));
        assert_eq!(
            items.set_status(missing, Status::Done),
            Err(ItemNotFound(missing))
        );
    }

    #[test]
    fn u64_max_is_never_issued() {
        let mut items = Items {
            next_id: ItemId::new(u64::MAX),
            items: Vec::new(),
        };
        assert_eq!(items.add(title("a")), Err(IdsExhausted));
        assert_eq!(items.list(None).count(), 0);
    }

    #[test]
    fn loading_refuses_duplicate_and_unissued_ids() {
        let item = r#"{"id": 1, "title": "a", "status": "open"}"#;
        let duplicate = format!(r#"{{"next_id": 2, "items": [{item}, {item}]}}"#);
        let error = serde_json::from_str::<Items>(&duplicate).unwrap_err();
        assert_eq!(error.to_string(), "item id 1 appears more than once");
        let unissued = format!(r#"{{"next_id": 1, "items": [{item}]}}"#);
        let error = serde_json::from_str::<Items>(&unissued).unwrap_err();
        assert_eq!(error.to_string(), "item id 1 is not below next_id 1");
    }
}
