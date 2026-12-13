//! The API's JSON shapes, shared by the server and the client commands. They
//! derive `JsonSchema`, which `app-core` does not, so the document describes
//! exactly what goes over the wire; each converts from its core type.

use app_core::ItemId;
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

/// A titled thing to do.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Item {
    /// Unique, and never reused after a removal.
    pub id: u64,
    pub title: String,
    pub status: Status,
}

/// Whether an item still needs doing. Mirrors `app_core::Status`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Open,
    Done,
}

/// How many items are in each status.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct Summary {
    pub open: usize,
    pub done: usize,
}

/// The items asked for, and counts over all items.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ItemList {
    pub items: Vec<Item>,
    pub summary: Summary,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
pub struct ListQuery {
    /// Only items with this status.
    pub status: Option<Status>,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
pub struct ItemPath {
    pub id: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
pub struct NewItem {
    /// Trimmed, then 1 to 120 characters with no control characters.
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
pub struct StatusUpdate {
    pub status: Status,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct StatusChanged {
    pub item: Item,
    /// False when the item already had the status.
    pub changed: bool,
}

/// Every error response.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ApiError {
    pub code: ErrorCode,
    /// For people; branch on `code`.
    pub message: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ErrorCode {
    /// A value the API refuses: a title, status, id or body (422).
    Invalid,
    /// No item has the id (404).
    NotFound,
    /// The path has a route, but not for this method; the `Allow` header
    /// lists the methods it has (405).
    MethodNotAllowed,
    /// The `Host` header names no address this server answers on, as in a
    /// DNS rebinding attack (403).
    ForbiddenHost,
    /// The server failed; its log has the cause (500).
    Internal,
}

impl From<app_core::Status> for Status {
    fn from(status: app_core::Status) -> Self {
        match status {
            app_core::Status::Open => Self::Open,
            app_core::Status::Done => Self::Done,
        }
    }
}

impl From<Status> for app_core::Status {
    fn from(status: Status) -> Self {
        match status {
            Status::Open => Self::Open,
            Status::Done => Self::Done,
        }
    }
}

impl From<app_core::Item> for Item {
    fn from(item: app_core::Item) -> Self {
        Self {
            id: item.id.get(),
            title: item.title.into(),
            status: item.status.into(),
        }
    }
}

impl From<app_core::Summary> for Summary {
    fn from(summary: app_core::Summary) -> Self {
        Self {
            open: summary.open,
            done: summary.done,
        }
    }
}

impl ItemPath {
    #[must_use]
    pub const fn id(&self) -> ItemId {
        ItemId::new(self.id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_names_match_core() {
        for status in app_core::Status::ALL {
            let mirrored = Status::from(status);
            assert_eq!(app_core::Status::from(mirrored), status);
            let json = serde_json::to_value(mirrored).unwrap();
            assert_eq!(json, status.as_str());
        }
    }
}
