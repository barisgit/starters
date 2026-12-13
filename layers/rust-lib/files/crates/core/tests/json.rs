//! The stored JSON shape. A change to this snapshot changes every user's
//! store file: make it loadable from the old shape, or say so in the release.

use app_core::{Items, Status, Title};

#[test]
fn the_stored_shape() {
    let mut items = Items::default();
    for text in ["Buy milk", "Write the guide", "Call the plumber"] {
        items.add(Title::parse(text).unwrap()).unwrap();
    }
    let first = items.list(None).next().unwrap().id;
    items.remove(first).unwrap();
    let second = items.list(None).next().unwrap().id;
    items.set_status(second, Status::Done).unwrap();

    insta::assert_json_snapshot!(items);
    let json = serde_json::to_string(&items).unwrap();
    assert_eq!(serde_json::from_str::<Items>(&json).unwrap(), items);
}
