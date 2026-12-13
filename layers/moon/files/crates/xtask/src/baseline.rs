//! `quality-baseline.tsv`: the debt the quality check tolerates. Rows are
//! `lines<TAB><path><TAB><cap>` for a file allowed past its line limit and
//! `expects<TAB>*<TAB><cap>` for the limit-lint expects allowed in total.
//! Blank lines and `#` comments are skipped; a missing row means no debt.

use std::collections::BTreeMap;
use std::fmt;

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Baseline {
    /// Line caps by path, relative to the workspace root.
    pub lines: BTreeMap<String, usize>,
    /// The total limit-lint expects allowed.
    pub expects: usize,
}

#[derive(Debug, PartialEq, Eq)]
pub struct BaselineError {
    /// 1-based line in the baseline file.
    pub line: usize,
    pub problem: Problem,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Problem {
    Columns(usize),
    Rule(String),
    Cap(String),
    ExpectsPath(String),
    Repeated,
}

impl fmt::Display for BaselineError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "quality-baseline.tsv line {}: ", self.line)?;
        match &self.problem {
            Problem::Columns(count) => write!(f, "{count} columns, expected rule, path, cap"),
            Problem::Rule(rule) => write!(f, "unknown rule `{rule}`, expected lines or expects"),
            Problem::Cap(cap) => write!(f, "cap `{cap}` is not a whole number"),
            Problem::ExpectsPath(path) => write!(f, "expects takes path `*`, not `{path}`"),
            Problem::Repeated => write!(f, "repeats an earlier row"),
        }
    }
}

impl std::error::Error for BaselineError {}

pub fn parse(text: &str) -> Result<Baseline, BaselineError> {
    let mut baseline = Baseline::default();
    let mut seen_expects = false;
    for (index, row) in text.lines().enumerate() {
        let fail = |problem| BaselineError {
            line: index + 1,
            problem,
        };
        if row.trim().is_empty() || row.starts_with('#') {
            continue;
        }
        let columns: Vec<&str> = row.split('\t').collect();
        let [rule, path, cap] = columns[..] else {
            return Err(fail(Problem::Columns(columns.len())));
        };
        let cap: usize = cap
            .parse()
            .map_err(|_| fail(Problem::Cap(cap.to_owned())))?;
        match rule {
            "lines" => {
                if baseline.lines.insert(path.to_owned(), cap).is_some() {
                    return Err(fail(Problem::Repeated));
                }
            }
            "expects" if path != "*" => return Err(fail(Problem::ExpectsPath(path.to_owned()))),
            "expects" if seen_expects => return Err(fail(Problem::Repeated)),
            "expects" => {
                seen_expects = true;
                baseline.expects = cap;
            }
            _ => return Err(fail(Problem::Rule(rule.to_owned()))),
        }
    }
    Ok(baseline)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_rows_and_skips_comments() {
        let text = "# rule\tpath\tcap\n\nlines\tcrates/a/src/big.rs\t742\nexpects\t*\t3\n";
        let baseline = parse(text).unwrap();
        assert_eq!(baseline.lines.get("crates/a/src/big.rs"), Some(&742));
        assert_eq!(baseline.expects, 3);
    }

    #[test]
    fn a_fresh_baseline_has_no_debt() {
        assert_eq!(parse("# only comments\n").unwrap(), Baseline::default());
    }

    #[test]
    fn names_the_line_and_problem() {
        let cases = [
            ("lines\tx.rs", Problem::Columns(2)),
            ("limit\tx.rs\t1", Problem::Rule("limit".to_owned())),
            ("lines\tx.rs\tmany", Problem::Cap("many".to_owned())),
            ("expects\tx.rs\t1", Problem::ExpectsPath("x.rs".to_owned())),
            ("expects\t*\t1\nexpects\t*\t2", Problem::Repeated),
        ];
        for (text, problem) in cases {
            let line = text.lines().count();
            assert_eq!(parse(text), Err(BaselineError { line, problem }), "{text}");
        }
    }
}
