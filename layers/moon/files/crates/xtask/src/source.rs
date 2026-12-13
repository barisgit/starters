//! What the quality check measures in one Rust file: its length against its
//! limit, and where an `#[expect]` silences one of clippy's limit lints.

use std::path::Path;

/// Lines a file may have, the same as the TypeScript layers' file limit.
pub const SOURCE_LIMIT: usize = 600;
/// Lines a test file may have: tables of cases read top to bottom.
pub const TEST_LIMIT: usize = 1000;
/// The clippy lints whose thresholds `clippy.toml` sets.
pub const LIMIT_LINTS: [&str; 4] = [
    "too_many_lines",
    "cognitive_complexity",
    "too_many_arguments",
    "excessive_nesting",
];

/// The line limit for `path`: a file under a `tests` directory or named
/// `tests.rs` is a test file.
pub fn line_limit(path: &str) -> usize {
    let path = Path::new(path);
    let named_tests = path.file_name().is_some_and(|name| name == "tests.rs");
    let under_tests = path
        .parent()
        .is_some_and(|dir| dir.components().any(|part| part.as_os_str() == "tests"));
    if named_tests || under_tests {
        TEST_LIMIT
    } else {
        SOURCE_LIMIT
    }
}

/// Lines as an editor numbers them: a final newline does not start another.
pub fn line_count(text: &str) -> usize {
    text.lines().count()
}

/// The line of each limit lint an `#[expect(...)]` or `#![expect(...)]`
/// names, once per lint: an attribute naming two counts twice. Only an
/// attribute that starts its line counts, as rustfmt writes them, so text in
/// comments and string literals does not.
pub fn limit_expects(text: &str) -> Vec<usize> {
    let mut found = Vec::new();
    let mut offset = 0;
    for (index, line) in text.split_inclusive('\n').enumerate() {
        let trimmed = line.trim_start();
        let rest = trimmed
            .strip_prefix("#[expect(")
            .or_else(|| trimmed.strip_prefix("#![expect("));
        if let Some(rest) = rest {
            let start = offset + line.len() - rest.len();
            let lints = arguments(&text[start..])
                .into_iter()
                .filter(|argument| is_limit_lint(argument))
                .count();
            found.extend(std::iter::repeat_n(index + 1, lints));
        }
        offset += line.len();
    }
    found
}

fn is_limit_lint(argument: &str) -> bool {
    argument
        .strip_prefix("clippy::")
        .is_some_and(|name| LIMIT_LINTS.contains(&name))
}

/// The comma-separated arguments of an attribute, given the text after its
/// opening parenthesis; commas and parentheses inside strings are skipped.
fn arguments(text: &str) -> Vec<&str> {
    let mut arguments = Vec::new();
    let mut depth = 1;
    let mut start = 0;
    let mut in_string = false;
    let mut escaped = false;
    for (index, character) in text.char_indices() {
        if in_string {
            in_string = escaped || character != '"';
            escaped = !escaped && character == '\\';
            continue;
        }
        match character {
            '"' => in_string = true,
            '(' => depth += 1,
            ')' if depth == 1 => {
                arguments.push(text[start..index].trim());
                return arguments;
            }
            ')' => depth -= 1,
            ',' if depth == 1 => {
                arguments.push(text[start..index].trim());
                start = index + 1;
            }
            _ => {}
        }
    }
    arguments.push(text[start..].trim());
    arguments
}

#[cfg(test)]
mod tests {
    use super::*;

    fn expect(arguments: &str) -> String {
        format!("#[expect({arguments})]")
    }

    #[test]
    fn test_files_get_the_test_limit() {
        assert_eq!(line_limit("crates/cli/tests/cli/main.rs"), TEST_LIMIT);
        assert_eq!(line_limit("crates/core/src/items/tests.rs"), TEST_LIMIT);
        assert_eq!(line_limit("crates/core/src/tests_util.rs"), SOURCE_LIMIT);
        assert_eq!(line_limit("crates/core/src/lib.rs"), SOURCE_LIMIT);
    }

    #[test]
    fn counts_lines_like_an_editor() {
        assert_eq!(line_count(""), 0);
        assert_eq!(line_count("a"), 1);
        assert_eq!(line_count("a\n"), 1);
        assert_eq!(line_count("a\n\nb"), 3);
    }

    #[test]
    fn finds_each_limit_lint_with_its_line() {
        let lines = [
            "fn a() {}".to_owned(),
            expect("clippy::too_many_lines, reason = \"a table\""),
            format!("    #!{}", &expect("clippy::cognitive_complexity")[1..]),
            expect("clippy::too_many_arguments, clippy::excessive_nesting"),
        ];
        assert_eq!(limit_expects(&lines.join("\n")), [2, 3, 4, 4]);
    }

    #[test]
    fn ignores_other_lints_and_attributes() {
        let lines = [
            expect("clippy::needless_pass_by_value, reason = \"too_many_lines\""),
            format!("#[allow{}", &expect("clippy::too_many_lines")[8..]),
            format!("// {}", expect("clippy::too_many_lines")),
            format!("let text = \"{}\";", expect("clippy::too_many_lines")),
        ];
        assert_eq!(limit_expects(&lines.join("\n")), Vec::<usize>::new());
    }

    #[test]
    fn reads_an_attribute_rustfmt_split_over_lines() {
        let text = format!(
            "{}\n    clippy::too_many_lines,\n    reason = \"a (long), table\"\n)]\nfn f() {{}}",
            &expect("")[..9]
        );
        assert_eq!(limit_expects(&text), [1]);
    }

    #[test]
    fn splits_arguments_outside_strings_and_parentheses() {
        assert_eq!(
            arguments("a, reason = \"x, (y\\\")\", f(b, c)) trailing"),
            ["a", "reason = \"x, (y\\\")\"", "f(b, c)"]
        );
        assert_eq!(arguments("a, b"), ["a", "b"]);
    }
}
