//! What the quality check reads in a crate's `Cargo.toml`: whether it takes
//! the workspace lints. A crate without `[lints] workspace = true` builds
//! with none of them.

/// The members' manifests: `members = ["crates/*"]` in the root `Cargo.toml`.
pub const MEMBERS: &str = "crates/*/Cargo.toml";

/// Whether `path`, from the listing of [`MEMBERS`], is a member's manifest
/// and not one nested deeper.
pub fn is_member(path: &str) -> bool {
    path.split('/').count() == 3
}

/// Whether the manifest sets `lints.workspace = true`, written as a `[lints]`
/// table, a dotted key or an inline table.
pub fn inherits_workspace_lints(manifest: &str) -> bool {
    let mut table = "";
    for line in manifest.lines() {
        let line = line.split('#').next().unwrap_or_default().trim();
        if let Some(header) = line.strip_prefix('[') {
            table = header.trim_matches(['[', ']', ' ']);
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let key = dotted(key);
        let key = if table.is_empty() {
            key
        } else {
            format!("{table}.{key}")
        };
        let value: String = value.split_whitespace().collect();
        let inherits = (key == "lints.workspace" && value == "true")
            || (key == "lints" && value == "{workspace=true}");
        if inherits {
            return true;
        }
    }
    false
}

/// A key with the spaces around its dots removed: `lints . workspace` is
/// `lints.workspace`.
fn dotted(key: &str) -> String {
    key.split('.').map(str::trim).collect::<Vec<_>>().join(".")
}

#[cfg(test)]
mod tests {
    use super::*;

    const PACKAGE: &str = "[package]\nname = \"a\"\nedition.workspace = true\n";

    #[test]
    fn a_lints_table_with_workspace_true_inherits() {
        let manifest = format!("{PACKAGE}\n[lints]\nworkspace = true # shared\n");
        assert!(inherits_workspace_lints(&manifest));
        assert!(inherits_workspace_lints("[ lints ]\nworkspace=true\n"));
    }

    #[test]
    fn dotted_and_inline_forms_inherit() {
        assert!(inherits_workspace_lints(
            "lints.workspace = true\n[package]"
        ));
        assert!(inherits_workspace_lints("lints = { workspace = true }\n"));
    }

    #[test]
    fn a_manifest_without_it_does_not_inherit() {
        let cases = [
            PACKAGE.to_owned(),
            format!("{PACKAGE}[lints]\nworkspace = false\n"),
            format!("{PACKAGE}[lints.rust]\nworkspace = true\n"),
            format!("{PACKAGE}[dependencies]\nworkspace = true\n"),
            format!("{PACKAGE}# [lints]\n# workspace = true\n"),
            format!("[lints]\n{PACKAGE}"),
        ];
        for manifest in cases {
            assert!(!inherits_workspace_lints(&manifest), "{manifest}");
        }
    }

    #[test]
    fn only_a_direct_child_of_crates_is_a_member() {
        assert!(is_member("crates/core/Cargo.toml"));
        assert!(!is_member("crates/core/fixtures/Cargo.toml"));
    }
}
