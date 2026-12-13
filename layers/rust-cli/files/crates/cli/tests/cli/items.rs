//! The items commands: results, warnings, exit codes and the store file.

use std::fs;

use serde_json::json;

use crate::support::{DEFAULT_STORE, Sandbox, codes, exists};

#[test]
fn an_item_goes_through_every_command() {
    let sandbox = Sandbox::new();
    let (code, added) = sandbox.json(&["items", "add", "  Buy milk "]);
    assert_eq!(code, 0);
    let open = json!({"id": 1, "title": "Buy milk", "status": "open"});
    assert_eq!(added["result"], json!({"item": open}));

    let (code, done) = sandbox.json(&["items", "done", "1"]);
    assert_eq!(code, 0);
    let finished = json!({"id": 1, "title": "Buy milk", "status": "done"});
    assert_eq!(done["result"], json!({"item": finished, "changed": true}));

    let (_, reopened) = sandbox.json(&["items", "reopen", "1"]);
    assert_eq!(reopened["result"], json!({"item": open, "changed": true}));

    let (_, listed) = sandbox.json(&["items", "list"]);
    let summary = json!({"open": 1, "done": 0});
    assert_eq!(
        listed["result"],
        json!({"items": [open], "summary": summary})
    );

    let (code, removed) = sandbox.json(&["items", "remove", "1"]);
    assert_eq!((code, &removed["result"]), (0, &json!({"item": open})));
    let (_, listed) = sandbox.json(&["items", "list"]);
    assert_eq!(listed["result"]["items"], json!([]));
}

#[test]
fn the_list_envelope() {
    let sandbox = Sandbox::new();
    for title in ["Buy milk", "Write the guide", "Call the plumber"] {
        sandbox.json(&["items", "add", title]);
    }
    sandbox.json(&["items", "done", "2"]);
    let (_, all) = sandbox.json(&["items", "list"]);
    insta::assert_json_snapshot!(all);
    let (_, open) = sandbox.json(&["items", "list", "--status", "open"]);
    let ids: Vec<&serde_json::Value> = open["result"]["items"]
        .as_array()
        .expect("a list")
        .iter()
        .map(|item| &item["id"])
        .collect();
    assert_eq!(ids, [1, 3]);
    assert_eq!(open["result"]["summary"], all["result"]["summary"]);
}

#[test]
fn setting_the_status_an_item_has_warns_and_writes_nothing() {
    let sandbox = Sandbox::new();
    sandbox.json(&["items", "add", "Tea"]);
    sandbox.json(&["items", "done", "1"]);
    let store = sandbox.path(DEFAULT_STORE);
    fs::write(
        &store,
        fs::read_to_string(&store)
            .expect("the store")
            .replace("  ", "\t"),
    )
    .expect("a rewritten store");
    let before = fs::read(&store).expect("the store");

    let (code, envelope) = sandbox.json(&["items", "done", "1"]);
    assert_eq!((code, &envelope["ok"]), (0, &json!(true)));
    assert_eq!(envelope["result"]["changed"], false);
    assert_eq!(
        envelope["diagnostics"],
        json!([{"code": "UNCHANGED", "severity": "warning", "message": "item 1 is already done"}])
    );
    assert_eq!(fs::read(&store).expect("the store"), before);
}

#[test]
fn a_missing_id_is_not_found() {
    let sandbox = Sandbox::new();
    for command in ["done", "reopen", "remove"] {
        let (code, envelope) = sandbox.json(&["items", command, "7"]);
        assert_eq!(code, 5, "{command}");
        assert_eq!(codes(&envelope), ["NOT_FOUND"]);
        assert_eq!(envelope["diagnostics"][0]["message"], "no item with id 7");
    }
}

#[test]
fn a_bad_title_is_a_usage_error_and_writes_nothing() {
    let sandbox = Sandbox::new();
    let long = "x".repeat(121);
    for title in ["   ", "two\nlines", long.as_str()] {
        let (code, envelope) = sandbox.json(&["items", "add", title]);
        assert_eq!((code, codes(&envelope)), (2, vec!["USAGE"]), "{title:?}");
    }
    assert!(!exists(&sandbox.path(DEFAULT_STORE)));
}

#[test]
fn a_corrupt_store_is_a_store_error() {
    let sandbox = Sandbox::new();
    sandbox.write(DEFAULT_STORE, "{\"next_id\": 1, \"items\": [{\"id\": 1}]}");
    let (code, envelope) = sandbox.json(&["items", "list"]);
    assert_eq!((code, codes(&envelope)), (4, vec!["STORE"]));
    let message = envelope["diagnostics"][0]["message"]
        .as_str()
        .expect("a message");
    assert!(message.contains("is not a valid items file"), "{message}");
}

#[test]
fn text_is_short_and_errors_go_to_stderr() {
    let sandbox = Sandbox::new();
    let added = sandbox.run(&["items", "add", "Tea"]);
    assert_eq!((added.code, added.stdout.as_str()), (0, "added 1: Tea\n"));
    sandbox.run(&["items", "done", "1"]);
    let again = sandbox.run(&["items", "done", "1"]);
    assert_eq!(again.stdout, "1 done: Tea\n");
    assert_eq!(again.stderr, "warning: item 1 is already done\n");
    let listed = sandbox.run(&["items", "list"]);
    assert_eq!(listed.stdout, "   1  done  Tea\n0 open, 1 done\n");
    let missing = sandbox.run(&["items", "remove", "9"]);
    assert_eq!((missing.code, missing.stdout.as_str()), (5, ""));
    assert!(
        missing.stderr.starts_with("error: no item with id 9\n"),
        "{}",
        missing.stderr
    );
}
