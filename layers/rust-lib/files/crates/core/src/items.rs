//! Items: the example feature. A [`Title`] is parsed once at the edge, so an
//! [`Item`] always holds a valid one; [`Status`] is the closed set of states;
//! [`Items`] is the collection and the only place items change, keeping ids
//! unique and never reused.

mod collection;
mod item;
mod status;
mod title;

pub use collection::{IdsExhausted, InvalidItems, ItemNotFound, Items, StatusChange, Summary};
pub use item::{Item, ItemId, ParseItemIdError};
pub use status::{Status, UnknownStatus};
pub use title::{Title, TitleError};
