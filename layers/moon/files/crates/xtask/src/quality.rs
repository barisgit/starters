//! The quality check: measure every Rust file, compare with the limits and
//! the baseline, and report each excess and each stale cap. The baseline only
//! shrinks: a cap above what a file needs fails until it is lowered, so paid
//! debt cannot come back. Every crate must also take the workspace lints.

use std::cmp::Ordering;
use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use crate::baseline::{self, Baseline, BaselineError};
use crate::git::{self, GitError};
use crate::manifest;
use crate::source::{self, LIMIT_LINTS};

const BASELINE_FILE: &str = "quality-baseline.tsv";

/// One measured file.
#[derive(Debug)]
pub struct Measured {
    pub path: String,
    pub lines: usize,
    /// The line of each limit lint an `#[expect]` names.
    pub expects: Vec<usize>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Finding {
    OverLimit {
        path: String,
        lines: usize,
        limit: usize,
    },
    OverCap {
        path: String,
        lines: usize,
        cap: usize,
    },
    StaleCap {
        path: String,
        lines: usize,
        cap: usize,
    },
    CapNotNeeded {
        path: String,
        limit: usize,
    },
    CapForMissingFile {
        path: String,
    },
    ExpectsOverCap {
        sites: Vec<String>,
        cap: usize,
    },
    StaleExpectsCap {
        count: usize,
        cap: usize,
    },
    LintsNotInherited {
        path: String,
    },
}

impl fmt::Display for Finding {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::OverLimit { path, lines, limit } => write!(
                f,
                "{path}: {lines} lines, over the {limit}-line limit; split it by responsibility"
            ),
            Self::OverCap { path, lines, cap } => write!(
                f,
                "{path}: {lines} lines, over its {cap}-line cap in {BASELINE_FILE}; split it, do not raise the cap"
            ),
            Self::StaleCap { path, lines, cap } => write!(
                f,
                "{BASELINE_FILE}: {path} is capped at {cap} lines but has {lines}; lower the cap to {lines}"
            ),
            Self::CapNotNeeded { path, limit } => write!(
                f,
                "{BASELINE_FILE}: {path} is within its {limit}-line limit now; delete its row"
            ),
            Self::CapForMissingFile { path } => {
                write!(
                    f,
                    "{BASELINE_FILE}: {path} no longer exists; delete its row"
                )
            }
            Self::ExpectsOverCap { sites, cap } => write!(
                f,
                "{} limit-lint expects ({}), over the cap of {cap} in {BASELINE_FILE}; fix the code instead: {}",
                sites.len(),
                LIMIT_LINTS.join(", "),
                sites.join(", ")
            ),
            Self::StaleExpectsCap { count, cap } => write!(
                f,
                "{BASELINE_FILE}: limit-lint expects capped at {cap} but {count} remain; lower the cap to {count}"
            ),
            Self::LintsNotInherited { path } => write!(
                f,
                "{path}: no `[lints] workspace = true`, so the workspace lints skip this crate; add it"
            ),
        }
    }
}

#[derive(Debug)]
pub enum CheckError {
    Git(GitError),
    Read { path: PathBuf, error: io::Error },
    Baseline(BaselineError),
}

impl fmt::Display for CheckError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Git(error) => error.fmt(f),
            Self::Read { path, error } => write!(f, "could not read {}: {error}", path.display()),
            Self::Baseline(error) => error.fmt(f),
        }
    }
}

impl std::error::Error for CheckError {}

#[derive(Debug)]
pub struct Outcome {
    pub files: usize,
    pub findings: Vec<Finding>,
}

pub fn check(root: &Path) -> Result<Outcome, CheckError> {
    let baseline = match read(&root.join(BASELINE_FILE))? {
        Some(text) => baseline::parse(&text).map_err(CheckError::Baseline)?,
        None => Baseline::default(),
    };
    let mut measured = Vec::new();
    for path in git::files(root, "*.rs").map_err(CheckError::Git)? {
        // Deleted from the working tree but not yet from the index.
        if let Some(text) = read(&root.join(&path))? {
            measured.push(Measured {
                lines: source::line_count(&text),
                expects: source::limit_expects(&text),
                path,
            });
        }
    }
    let mut findings = assess(&measured, &baseline);
    for path in git::files(root, manifest::MEMBERS).map_err(CheckError::Git)? {
        if !manifest::is_member(&path) {
            continue;
        }
        let inherits =
            read(&root.join(&path))?.is_none_or(|text| manifest::inherits_workspace_lints(&text));
        if !inherits {
            findings.push(Finding::LintsNotInherited { path });
        }
    }
    Ok(Outcome {
        files: measured.len(),
        findings,
    })
}

fn read(path: &Path) -> Result<Option<String>, CheckError> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(Some(text)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(CheckError::Read {
            path: path.to_owned(),
            error,
        }),
    }
}

/// Every excess and stale cap, files first, in path order.
pub fn assess(measured: &[Measured], baseline: &Baseline) -> Vec<Finding> {
    let mut findings: Vec<Finding> = measured
        .iter()
        .filter_map(|file| assess_lines(file, baseline.lines.get(&file.path).copied()))
        .collect();
    findings.extend(
        baseline
            .lines
            .keys()
            .filter(|path| !measured.iter().any(|file| &file.path == *path))
            .map(|path| Finding::CapForMissingFile { path: path.clone() }),
    );
    let sites: Vec<String> = measured
        .iter()
        .flat_map(|file| {
            file.expects
                .iter()
                .map(move |line| format!("{}:{line}", file.path))
        })
        .collect();
    let cap = baseline.expects;
    if sites.len() > cap {
        findings.push(Finding::ExpectsOverCap { sites, cap });
    } else if sites.len() < cap {
        findings.push(Finding::StaleExpectsCap {
            count: sites.len(),
            cap,
        });
    }
    findings
}

fn assess_lines(file: &Measured, cap: Option<usize>) -> Option<Finding> {
    let limit = source::line_limit(&file.path);
    let (path, lines) = (file.path.clone(), file.lines);
    let Some(cap) = cap else {
        return (lines > limit).then_some(Finding::OverLimit { path, lines, limit });
    };
    if lines <= limit {
        return Some(Finding::CapNotNeeded { path, limit });
    }
    match lines.cmp(&cap) {
        Ordering::Greater => Some(Finding::OverCap { path, lines, cap }),
        Ordering::Less => Some(Finding::StaleCap { path, lines, cap }),
        Ordering::Equal => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(path: &str, lines: usize, expects: &[usize]) -> Measured {
        Measured {
            path: path.to_owned(),
            lines,
            expects: expects.to_vec(),
        }
    }

    fn baseline(lines: &[(&str, usize)], expects: usize) -> Baseline {
        Baseline {
            lines: lines
                .iter()
                .map(|(path, cap)| ((*path).to_owned(), *cap))
                .collect(),
            expects,
        }
    }

    #[test]
    fn a_project_within_limits_passes() {
        let files = [file("src/a.rs", 600, &[]), file("tests/a.rs", 1000, &[])];
        assert_eq!(assess(&files, &Baseline::default()), []);
    }

    #[test]
    fn a_long_file_fails_with_its_limit() {
        let files = [file("src/a.rs", 601, &[]), file("tests/a.rs", 1001, &[])];
        assert_eq!(
            assess(&files, &Baseline::default()),
            [
                Finding::OverLimit {
                    path: "src/a.rs".to_owned(),
                    lines: 601,
                    limit: 600
                },
                Finding::OverLimit {
                    path: "tests/a.rs".to_owned(),
                    lines: 1001,
                    limit: 1000
                },
            ]
        );
    }

    #[test]
    fn a_capped_file_may_not_grow_and_its_cap_only_shrinks() {
        let caps = baseline(
            &[
                ("a.rs", 700),
                ("b.rs", 700),
                ("c.rs", 700),
                ("d.rs", 700),
                ("e.rs", 700),
            ],
            0,
        );
        let files = [
            file("a.rs", 700, &[]),
            file("b.rs", 701, &[]),
            file("c.rs", 650, &[]),
            file("d.rs", 600, &[]),
        ];
        assert_eq!(
            assess(&files, &caps),
            [
                Finding::OverCap {
                    path: "b.rs".to_owned(),
                    lines: 701,
                    cap: 700
                },
                Finding::StaleCap {
                    path: "c.rs".to_owned(),
                    lines: 650,
                    cap: 700
                },
                Finding::CapNotNeeded {
                    path: "d.rs".to_owned(),
                    limit: 600
                },
                Finding::CapForMissingFile {
                    path: "e.rs".to_owned()
                },
            ]
        );
    }

    #[test]
    fn expects_are_capped_in_total_and_name_their_sites() {
        let files = [file("a.rs", 10, &[3]), file("b.rs", 10, &[4, 9])];
        assert_eq!(
            assess(&files, &baseline(&[], 2)),
            [Finding::ExpectsOverCap {
                sites: vec![
                    "a.rs:3".to_owned(),
                    "b.rs:4".to_owned(),
                    "b.rs:9".to_owned()
                ],
                cap: 2
            }]
        );
        assert_eq!(assess(&files, &baseline(&[], 3)), []);
        assert_eq!(
            assess(&files, &baseline(&[], 5)),
            [Finding::StaleExpectsCap { count: 3, cap: 5 }]
        );
    }

    #[test]
    fn messages_name_the_file_and_the_limit() {
        let finding = Finding::OverLimit {
            path: "src/a.rs".to_owned(),
            lines: 601,
            limit: 600,
        };
        assert_eq!(
            finding.to_string(),
            "src/a.rs: 601 lines, over the 600-line limit; split it by responsibility"
        );
        let lints = Finding::LintsNotInherited {
            path: "crates/new/Cargo.toml".to_owned(),
        };
        assert_eq!(
            lints.to_string(),
            "crates/new/Cargo.toml: no `[lints] workspace = true`, so the workspace lints skip this crate; add it"
        );
        let stale = Finding::StaleExpectsCap { count: 1, cap: 2 };
        assert_eq!(
            stale.to_string(),
            "quality-baseline.tsv: limit-lint expects capped at 2 but 1 remain; lower the cap to 1"
        );
    }
}
