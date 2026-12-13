//! The project's domain: rules and data, no IO. Binaries load and save,
//! read the environment and print; this crate decides what is valid and
//! what changes. It builds without `std` outside its own tests, so the
//! compiler refuses a file, socket, clock or environment read here.
//!
//! The example feature is [`items`]: a list of titled items, each open or
//! done.
//!
//! ```
//! use app_core::{Items, Status, Title};
//!
//! let mut items = Items::default();
//! let id = items.add(Title::parse("Write the guide")?)?.id;
//! assert!(items.set_status(id, Status::Done)?.changed);
//! assert_eq!(items.summary().done, 1);
//! # Ok::<(), Box<dyn core::error::Error>>(())
//! ```

#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod items;

pub use items::{
    IdsExhausted, InvalidItems, Item, ItemId, ItemNotFound, Items, ParseItemIdError, Status,
    StatusChange, Summary, Title, TitleError, UnknownStatus,
};
