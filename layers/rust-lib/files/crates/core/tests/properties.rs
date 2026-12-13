//! Properties that hold for any input: the title rules, and the collection's
//! invariants under any sequence of operations.

use app_core::{ItemId, Items, Status, Title};
use proptest::prelude::*;

/// Text with padding, control characters and lengths around the limit.
fn text() -> impl Strategy<Value = String> {
    let chars = prop::collection::vec(any::<char>(), 0..Title::MAX_CHARS + 10);
    (" {0,2}", chars, "[ \t]{0,2}").prop_map(|(before, chars, after)| {
        format!("{before}{}{after}", chars.into_iter().collect::<String>())
    })
}

fn status() -> impl Strategy<Value = Status> {
    prop::sample::select(Status::ALL.to_vec())
}

#[derive(Debug, Clone)]
enum Op {
    Add(String),
    SetStatus(usize, Status),
    Remove(usize),
}

fn op() -> impl Strategy<Value = Op> {
    prop_oneof![
        "[a-z ]{0,8}".prop_map(Op::Add),
        (any::<usize>(), status()).prop_map(|(pick, status)| Op::SetStatus(pick, status)),
        any::<usize>().prop_map(Op::Remove),
    ]
}

/// An id present in `items`, or one past them that is not.
fn pick(items: &Items, pick: usize) -> ItemId {
    let ids: Vec<ItemId> = items.list(None).map(|item| item.id).collect();
    ids.get(pick % (ids.len() + 1))
        .copied()
        .unwrap_or(ItemId::new(u64::MAX))
}

fn apply(items: &mut Items, op: Op, issued: &mut Vec<ItemId>) {
    match op {
        Op::Add(text) => {
            if let Ok(title) = Title::parse(&text) {
                issued.push(items.add(title).expect("few ids are issued").id);
            }
        }
        Op::SetStatus(choice, status) => {
            let id = pick(items, choice);
            let before = items.get(id).map(|item| item.status);
            let change = items.set_status(id, status);
            assert_eq!(
                change.map(|change| change.changed).ok(),
                before.map(|old| old != status)
            );
        }
        Op::Remove(choice) => {
            let id = pick(items, choice);
            let existed = items.get(id).is_some();
            assert_eq!(items.remove(id).is_ok(), existed);
            assert!(items.get(id).is_none());
        }
    }
}

proptest! {
    #[test]
    fn a_title_is_its_trimmed_text_when_the_rules_hold(text in text()) {
        let trimmed = text.trim();
        let valid = !trimmed.is_empty()
            && trimmed.chars().count() <= Title::MAX_CHARS
            && !trimmed.chars().any(char::is_control);
        match Title::parse(&text) {
            Ok(title) => {
                prop_assert!(valid);
                prop_assert_eq!(title.as_str(), trimmed);
                prop_assert_eq!(Title::parse(title.as_str()), Ok(title.clone()));
            }
            Err(_) => prop_assert!(!valid),
        }
    }

    #[test]
    fn any_operations_keep_ids_unique_and_the_summary_true(
        ops in prop::collection::vec(op(), 0..40),
    ) {
        let mut items = Items::default();
        let mut issued = Vec::new();
        for op in ops {
            apply(&mut items, op, &mut issued);
            let summary = items.summary();
            prop_assert_eq!(summary.open, items.list(Some(Status::Open)).count());
            prop_assert_eq!(summary.done, items.list(Some(Status::Done)).count());
            prop_assert_eq!(summary.open + summary.done, items.list(None).count());
        }
        prop_assert!(issued.windows(2).all(|pair| pair[0] < pair[1]), "ids are issued in increasing order, so never twice");
        let json = serde_json::to_string(&items).unwrap();
        prop_assert_eq!(serde_json::from_str::<Items>(&json).unwrap(), items);
    }
}
