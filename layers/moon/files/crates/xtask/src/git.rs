//! The files git knows: tracked, staged or new, never ignored, so `target/`
//! and anything else in `.gitignore` stays out.

use std::fmt;
use std::io;
use std::path::Path;
use std::process::Command;

#[derive(Debug)]
pub enum GitError {
    Spawn(io::Error),
    Failed(String),
}

impl fmt::Display for GitError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Spawn(error) => write!(f, "could not run git: {error}"),
            Self::Failed(stderr) => write!(f, "git ls-files failed: {}", stderr.trim()),
        }
    }
}

impl std::error::Error for GitError {}

/// Paths relative to `root` matching `pattern`, sorted. A `*` in the pattern
/// also matches `/`, as in any git pathspec.
pub fn files(root: &Path, pattern: &str) -> Result<Vec<String>, GitError> {
    let output = Command::new("git")
        .args([
            "ls-files",
            "-z",
            "--cached",
            "--others",
            "--exclude-standard",
            "--",
            pattern,
        ])
        .current_dir(root)
        .output()
        .map_err(GitError::Spawn)?;
    if !output.status.success() {
        return Err(GitError::Failed(
            String::from_utf8_lossy(&output.stderr).into_owned(),
        ));
    }
    let mut paths: Vec<String> = String::from_utf8_lossy(&output.stdout)
        .split('\0')
        .filter(|path| !path.is_empty())
        .map(str::to_owned)
        .collect();
    paths.sort();
    // A file with merge conflicts is listed once per stage.
    paths.dedup();
    Ok(paths)
}
