//! One item and its id.

use core::fmt;
use core::num::ParseIntError;
use core::str::FromStr;

use serde::{Deserialize, Serialize};

use super::{Status, Title};

/// An item's id: unique in its [`Items`](super::Items) and never reused
/// after a removal, so an id an agent remembers names one item or none.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct ItemId(u64);

impl ItemId {
    #[must_use]
    pub const fn new(value: u64) -> Self {
        Self(value)
    }

    #[must_use]
    pub const fn get(self) -> u64 {
        self.0
    }
}

impl fmt::Display for ItemId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

/// Text that is not an id: ids are whole numbers.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("an item id is a whole number: {0}")]
pub struct ParseItemIdError(ParseIntError);

impl FromStr for ItemId {
    type Err = ParseItemIdError;

    /// ```
    /// use app_core::ItemId;
    ///
    /// assert_eq!("7".parse(), Ok(ItemId::new(7)));
    /// assert!("seven".parse::<ItemId>().is_err());
    /// ```
    fn from_str(text: &str) -> Result<Self, Self::Err> {
        text.parse().map(Self).map_err(ParseItemIdError)
    }
}

/// A titled thing to do. Change one through [`Items`](super::Items).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Item {
    pub id: ItemId,
    pub title: Title,
    pub status: Status,
}
