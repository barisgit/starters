//! Config precedence, as `config --json` reports it, and config errors.

use serde_json::{Value, json};

use crate::support::{DEFAULT_STORE, NAME, PROJECT_FILE, STORE_VAR, Sandbox, USER_FILE, codes};

fn store(sandbox: &Sandbox, args: &[&str]) -> Value {
    let (code, envelope) = sandbox.json(&[&["config"], args].concat());
    assert_eq!(code, 0, "{envelope}");
    envelope["result"]["store"].clone()
}

fn path(sandbox: &Sandbox, relative: &str) -> String {
    sandbox.path(relative).display().to_string()
}

#[test]
fn each_source_overrides_the_ones_below_it() {
    let mut sandbox = Sandbox::new();
    sandbox.cd("work/sub");
    assert_eq!(
        store(&sandbox, &[]),
        json!({"value": path(&sandbox, DEFAULT_STORE), "source": {"kind": "default"}})
    );

    sandbox.write(USER_FILE, "store = \"user.json\"\n");
    assert_eq!(
        store(&sandbox, &[]),
        json!({
            "value": path(&sandbox, &format!("config/{NAME}/user.json")),
            "source": {"kind": "user-file", "path": path(&sandbox, USER_FILE)},
        })
    );

    let project_file = format!("work/{PROJECT_FILE}");
    sandbox.write(&project_file, "store = \"lists/items.json\"\n");
    assert_eq!(
        store(&sandbox, &[]),
        json!({
            "value": path(&sandbox, "work/lists/items.json"),
            "source": {"kind": "project-file", "path": path(&sandbox, &project_file)},
        })
    );

    sandbox.set(STORE_VAR, "env.json");
    assert_eq!(
        store(&sandbox, &[]),
        json!({"value": path(&sandbox, "work/sub/env.json"), "source": {"kind": "env", "name": STORE_VAR}})
    );

    assert_eq!(
        store(&sandbox, &["--store", "/elsewhere/flag.json"]),
        json!({"value": "/elsewhere/flag.json", "source": {"kind": "flag"}})
    );
}

#[test]
fn the_configured_store_is_the_one_used() {
    let mut sandbox = Sandbox::new();
    sandbox.set(STORE_VAR, "mine.json");
    sandbox.json(&["items", "add", "Tea"]);
    assert!(sandbox.path("work/mine.json").is_file());
}

#[test]
fn without_xdg_variables_the_home_directories_are_used() {
    let mut sandbox = Sandbox::new();
    sandbox.unset("XDG_CONFIG_HOME");
    sandbox.unset("XDG_DATA_HOME");
    assert_eq!(
        store(&sandbox, &[])["value"],
        path(&sandbox, &format!("home/.local/share/{NAME}/items.json"))
    );
    sandbox.write(
        &format!("home/.config/{NAME}/config.toml"),
        "store = \"/abs/items.json\"",
    );
    assert_eq!(store(&sandbox, &[])["value"], "/abs/items.json");
}

#[test]
fn an_unknown_key_is_a_config_error_even_under_a_flag() {
    let sandbox = Sandbox::new();
    sandbox.write(USER_FILE, "# mine\nstor = \"x.json\"\n");
    let (code, envelope) = sandbox.json(&["config", "--store", "flag.json"]);
    assert_eq!((code, codes(&envelope)), (3, vec!["CONFIG"]));
    assert_eq!(
        envelope["diagnostics"][0]["message"],
        format!(
            "{}:2: unknown field `stor`, expected `store`",
            path(&sandbox, USER_FILE)
        )
    );
}
