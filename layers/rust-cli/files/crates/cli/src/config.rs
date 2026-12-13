//! Settings and where they come from. This module is the only reader of the
//! process environment: `Environment::read` takes what resolution needs, and
//! `resolve` applies the precedence flag > environment > project file > user
//! file > default to each setting, recording the source.

use std::env;
use std::ffi::OsString;
use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::diagnostic::{Code, Diagnostic};

pub const STORE_VAR: &str = "__PROJECT_ENV___STORE";
pub const PROJECT_FILE: &str = ".__PROJECT__.toml";
const APP_DIR: &str = "__PROJECT__";

/// The process environment resolution reads.
#[derive(Debug, Clone, Default)]
pub struct Environment {
    cwd: PathBuf,
    store: Option<OsString>,
    xdg_config_home: Option<PathBuf>,
    xdg_data_home: Option<PathBuf>,
    home: Option<PathBuf>,
}

impl Environment {
    /// Empty variables count as unset, and relative XDG directories are
    /// ignored, as the XDG base directory spec says.
    pub fn read() -> Result<Self, ConfigError> {
        let set = |name| env::var_os(name).filter(|value| !value.is_empty());
        let absolute = |name| {
            set(name)
                .map(PathBuf::from)
                .filter(|path| path.is_absolute())
        };
        Ok(Self {
            cwd: env::current_dir().map_err(ConfigError::Cwd)?,
            store: set(STORE_VAR),
            xdg_config_home: absolute("XDG_CONFIG_HOME"),
            xdg_data_home: absolute("XDG_DATA_HOME"),
            home: env::home_dir(),
        })
    }

    fn user_file(&self) -> Option<PathBuf> {
        let base = self
            .xdg_config_home
            .clone()
            .or_else(|| Some(self.home.as_ref()?.join(".config")))?;
        Some(base.join(APP_DIR).join("config.toml"))
    }

    fn default_store(&self) -> Option<PathBuf> {
        let base = self
            .xdg_data_home
            .clone()
            .or_else(|| Some(self.home.as_ref()?.join(".local/share")))?;
        Some(base.join(APP_DIR).join("items.json"))
    }
}

/// Every setting with its value and source.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Config {
    pub store: Setting<PathBuf>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Setting<T> {
    pub value: T,
    pub source: Source,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum Source {
    Flag,
    Env { name: &'static str },
    ProjectFile { path: PathBuf },
    UserFile { path: PathBuf },
    Default,
}

impl fmt::Display for Source {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Flag => f.write_str("flag --store"),
            Self::Env { name } => write!(f, "environment {name}"),
            Self::ProjectFile { path } => write!(f, "project file {}", path.display()),
            Self::UserFile { path } => write!(f, "user file {}", path.display()),
            Self::Default => f.write_str("default"),
        }
    }
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("cannot read the working directory: {0}")]
    Cwd(#[source] io::Error),
    #[error("cannot read {}: {source}", path.display())]
    Read { path: PathBuf, source: io::Error },
    #[error("{}:{line}: {message}", path.display())]
    Invalid {
        path: PathBuf,
        line: usize,
        message: String,
    },
    #[error("no default items file: neither XDG_DATA_HOME nor HOME is set")]
    NoDataDir,
}

impl From<ConfigError> for Diagnostic {
    fn from(error: ConfigError) -> Self {
        let hint = match &error {
            ConfigError::Invalid { .. } => {
                "the one setting is `store = \"<path to items.json>\"`".to_owned()
            }
            ConfigError::NoDataDir => format!("pass --store or set {STORE_VAR}"),
            ConfigError::Cwd(_) | ConfigError::Read { .. } => {
                "check the path's permissions".to_owned()
            }
        };
        Self::new(Code::Config, error.to_string()).with_hint(hint)
    }
}

/// What a config file may hold; any other key is an error.
#[derive(Debug, Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct FileSettings {
    store: Option<PathBuf>,
}

/// A config file that exists, with the source its settings report.
struct ConfigFile {
    source: Source,
    dir: PathBuf,
    settings: FileSettings,
}

impl ConfigFile {
    /// The file at `path`, or `None` when there is none.
    fn load(path: PathBuf, source: fn(PathBuf) -> Source) -> Result<Option<Self>, ConfigError> {
        let text = match fs::read_to_string(&path) {
            Ok(text) => text,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
            Err(source) => return Err(ConfigError::Read { path, source }),
        };
        let settings = toml::from_str(&text).map_err(|error| {
            let start = error.span().map_or(0, |span| span.start);
            ConfigError::Invalid {
                line: text[..start].matches('\n').count() + 1,
                message: error.message().to_owned(),
                path: path.clone(),
            }
        })?;
        Ok(Some(Self {
            dir: path.parent().map(Path::to_owned).unwrap_or_default(),
            source: source(path),
            settings,
        }))
    }

    /// The store path, resolved against the file's directory.
    fn store(&self) -> Option<Setting<PathBuf>> {
        Some(Setting {
            value: self.dir.join(self.settings.store.as_ref()?),
            source: self.source.clone(),
        })
    }
}

/// The nearest project file, from `cwd` up to the root.
fn find_project_file(cwd: &Path) -> Option<PathBuf> {
    cwd.ancestors()
        .map(|dir| dir.join(PROJECT_FILE))
        .find(|path| path.is_file())
}

/// Every config file is read and checked even when a flag or variable wins,
/// so a broken file fails now rather than when the override goes away.
pub fn resolve(store_flag: Option<PathBuf>, env: &Environment) -> Result<Config, ConfigError> {
    let project = match find_project_file(&env.cwd) {
        Some(path) => ConfigFile::load(path, |path| Source::ProjectFile { path })?,
        None => None,
    };
    let user = match env.user_file() {
        Some(path) => ConfigFile::load(path, |path| Source::UserFile { path })?,
        None => None,
    };
    let flag = store_flag.map(|path| Setting {
        value: env.cwd.join(path),
        source: Source::Flag,
    });
    let variable = env.store.as_ref().map(|path| Setting {
        value: env.cwd.join(path),
        source: Source::Env { name: STORE_VAR },
    });
    let default = || {
        Some(Setting {
            value: env.default_store()?,
            source: Source::Default,
        })
    };
    let store = flag
        .or(variable)
        .or_else(|| project.as_ref()?.store())
        .or_else(|| user.as_ref()?.store())
        .or_else(default)
        .ok_or(ConfigError::NoDataDir)?;
    Ok(Config { store })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_nearest_project_file_wins_and_paths_resolve_against_it() {
        let root = tempfile::tempdir().unwrap();
        let nested = root.path().join("a/b");
        fs::create_dir_all(&nested).unwrap();
        fs::write(root.path().join(PROJECT_FILE), "store = \"outer.json\"").unwrap();
        fs::write(
            root.path().join("a").join(PROJECT_FILE),
            "store = \"data/items.json\"",
        )
        .unwrap();
        let env = Environment {
            cwd: nested,
            ..Environment::default()
        };
        let store = resolve(None, &env).unwrap().store;
        assert_eq!(store.value, root.path().join("a/data/items.json"));
        assert_eq!(
            store.source,
            Source::ProjectFile {
                path: root.path().join("a").join(PROJECT_FILE)
            }
        );
    }

    #[test]
    fn an_unknown_key_names_the_file_line_and_key() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join(PROJECT_FILE);
        fs::write(&file, "# settings\nstor = \"x.json\"\n").unwrap();
        let env = Environment {
            cwd: root.path().to_owned(),
            ..Environment::default()
        };
        let error = resolve(None, &env).unwrap_err();
        assert_eq!(
            error.to_string(),
            format!(
                "{}:2: unknown field `stor`, expected `store`",
                file.display()
            )
        );
    }

    #[test]
    fn without_a_data_directory_there_is_no_default() {
        let env = Environment {
            cwd: PathBuf::from("/"),
            ..Environment::default()
        };
        assert!(matches!(resolve(None, &env), Err(ConfigError::NoDataDir)));
    }
}
