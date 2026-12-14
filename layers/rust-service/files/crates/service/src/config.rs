//! Settings and where they come from. This is the only reader of the
//! process environment: `Environment::read` takes what resolution needs, and
//! resolution applies flag > environment > default to each setting, so it is
//! testable without touching the process.

use std::env;
use std::ffi::OsString;
use std::io;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::PathBuf;

use axum::http::uri::Authority;

use app_service::NAME;
use app_service::daemon::Settings;

use crate::diagnostic::{Code, Diagnostic};

pub const LISTEN_VAR: &str = "__PROJECT_ENV___LISTEN";
pub const SOCKET_VAR: &str = "__PROJECT_ENV___SOCKET";
pub const DB_VAR: &str = "__PROJECT_ENV___DB";
pub const WEB_VAR: &str = "__PROJECT_ENV___WEB";
pub const ALLOWED_HOSTS_VAR: &str = "__PROJECT_ENV___ALLOWED_HOSTS";
pub const DEFAULT_LISTEN: SocketAddr = SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 8090);

/// The process environment resolution reads. Empty variables count as
/// unset, and relative XDG directories are ignored, as the XDG base
/// directory spec says.
#[derive(Debug, Clone, Default)]
pub struct Environment {
    cwd: PathBuf,
    listen: Option<OsString>,
    socket: Option<PathBuf>,
    db: Option<PathBuf>,
    web: Option<PathBuf>,
    allowed_hosts: Option<OsString>,
    xdg_data_home: Option<PathBuf>,
    xdg_runtime_dir: Option<PathBuf>,
    home: Option<PathBuf>,
    /// `RUST_LOG`: which logs `run` writes.
    pub log_filter: Option<String>,
}

impl Environment {
    pub fn read() -> Result<Self, ConfigError> {
        let set = |name| env::var_os(name).filter(|value| !value.is_empty());
        let absolute = |name| {
            set(name)
                .map(PathBuf::from)
                .filter(|path| path.is_absolute())
        };
        Ok(Self {
            cwd: env::current_dir().map_err(ConfigError::Cwd)?,
            listen: set(LISTEN_VAR),
            socket: set(SOCKET_VAR).map(PathBuf::from),
            db: set(DB_VAR).map(PathBuf::from),
            web: set(WEB_VAR).map(PathBuf::from),
            allowed_hosts: set(ALLOWED_HOSTS_VAR),
            xdg_data_home: absolute("XDG_DATA_HOME"),
            xdg_runtime_dir: absolute("XDG_RUNTIME_DIR"),
            home: env::home_dir(),
            log_filter: set("RUST_LOG").and_then(|filter| filter.into_string().ok()),
        })
    }
}

/// The settings given as flags; `None` defers to the environment.
#[derive(Debug, Clone, Default)]
pub struct Flags {
    pub listen: Option<SocketAddr>,
    pub socket: Option<PathBuf>,
    pub db: Option<PathBuf>,
    pub web: Option<PathBuf>,
    /// Empty defers to the environment.
    pub allowed_hosts: Vec<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("cannot read the working directory: {0}")]
    Cwd(#[source] io::Error),
    #[error("{LISTEN_VAR}={value:?} is not an address like 127.0.0.1:8090")]
    Listen { value: OsString },
    #[error("{ALLOWED_HOSTS_VAR}: {0}")]
    AllowedHost(String),
    #[error("no default database: neither XDG_DATA_HOME nor HOME is set")]
    NoDataDir,
}

impl From<ConfigError> for Diagnostic {
    fn from(error: ConfigError) -> Self {
        let message = error.to_string();
        match error {
            ConfigError::Cwd(_) => Self::new(Code::Internal, message),
            ConfigError::Listen { .. } => Self::new(Code::Usage, message)
                .with_hint(format!("fix {LISTEN_VAR} or pass --listen")),
            ConfigError::AllowedHost(_) => Self::new(Code::Usage, message).with_hint(format!(
                "fix {ALLOWED_HOSTS_VAR} (names separated by commas) or pass --allowed-host"
            )),
            ConfigError::NoDataDir => Self::new(Code::Usage, message).with_hint(format!(
                "set {SOCKET_VAR} or pass --socket (and --db for run)"
            )),
        }
    }
}

/// Everything `run` needs.
pub fn daemon(flags: Flags, env: &Environment) -> Result<Settings, ConfigError> {
    Ok(Settings {
        listen: listen(flags.listen, env)?,
        socket: socket(flags.socket, env)?,
        db: db(flags.db, env)?,
        web: flags
            .web
            .or_else(|| env.web.clone())
            .map(|dir| env.cwd.join(dir)),
        allowed_hosts: allowed_hosts(flags.allowed_hosts, env)?,
    })
}

/// A name the `Host` check accepts besides the local ones, as a browser
/// sends it but without the port, which is the listen port: `nas.local`,
/// `192.168.1.5`, `[fe80::1]`.
pub fn allowed_host(text: &str) -> Result<String, String> {
    match text.parse::<Authority>() {
        Ok(authority) if authority.host() == text => Ok(text.to_owned()),
        _ => Err(format!(
            "{text:?} is not a host name without a port, like nas.local"
        )),
    }
}

fn allowed_hosts(flag: Vec<String>, env: &Environment) -> Result<Vec<String>, ConfigError> {
    if !flag.is_empty() {
        return Ok(flag);
    }
    let Some(value) = &env.allowed_hosts else {
        return Ok(Vec::new());
    };
    let text = value
        .to_str()
        .ok_or_else(|| ConfigError::AllowedHost(format!("{} is not UTF-8", value.display())))?;
    text.split(',')
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .map(|name| allowed_host(name).map_err(ConfigError::AllowedHost))
        .collect()
}

/// The socket `run` listens on and the client commands connect to:
/// `$XDG_RUNTIME_DIR/<name>.sock`, else beside the database `DB_VAR` or the
/// default names. A system service has no runtime directory unless its unit
/// sets the socket. `run --db` does not move it: the clients cannot see it.
pub fn socket(flag: Option<PathBuf>, env: &Environment) -> Result<PathBuf, ConfigError> {
    let file = format!("{NAME}.sock");
    let chosen = flag
        .or_else(|| env.socket.clone())
        .or_else(|| Some(env.xdg_runtime_dir.as_ref()?.join(&file)));
    let path = match chosen {
        Some(path) => path,
        None => db(None, env)?.with_file_name(file),
    };
    Ok(env.cwd.join(path))
}

fn listen(flag: Option<SocketAddr>, env: &Environment) -> Result<SocketAddr, ConfigError> {
    if let Some(address) = flag {
        return Ok(address);
    }
    let Some(value) = &env.listen else {
        return Ok(DEFAULT_LISTEN);
    };
    value
        .to_str()
        .and_then(|text| text.parse().ok())
        .ok_or_else(|| ConfigError::Listen {
            value: value.clone(),
        })
}

/// `$XDG_DATA_HOME/<name>/items.db`, else `~/.local/share/<name>/items.db`.
fn db(flag: Option<PathBuf>, env: &Environment) -> Result<PathBuf, ConfigError> {
    let path = flag.or_else(|| env.db.clone()).or_else(|| {
        let data = env
            .xdg_data_home
            .clone()
            .or_else(|| Some(env.home.as_ref()?.join(".local/share")))?;
        Some(data.join(NAME).join("items.db"))
    });
    Ok(env.cwd.join(path.ok_or(ConfigError::NoDataDir)?))
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;

    fn env() -> Environment {
        Environment {
            cwd: PathBuf::from("/work"),
            home: Some(PathBuf::from("/home/me")),
            ..Environment::default()
        }
    }

    #[test]
    fn without_settings_everything_derives_from_home() {
        let settings = daemon(Flags::default(), &env()).unwrap();
        let data = Path::new("/home/me/.local/share").join(NAME);
        assert_eq!(settings.listen, DEFAULT_LISTEN);
        assert_eq!(settings.db, data.join("items.db"));
        assert_eq!(settings.socket, data.join(format!("{NAME}.sock")));
        assert_eq!(settings.web, None);
    }

    #[test]
    fn xdg_directories_beat_home() {
        let env = Environment {
            xdg_data_home: Some(PathBuf::from("/data")),
            xdg_runtime_dir: Some(PathBuf::from("/run/user/1")),
            ..env()
        };
        let settings = daemon(Flags::default(), &env).unwrap();
        assert_eq!(settings.db, Path::new("/data").join(NAME).join("items.db"));
        let runtime_socket = Path::new("/run/user/1").join(format!("{NAME}.sock"));
        assert_eq!(settings.socket, runtime_socket);
        assert_eq!(socket(None, &env).unwrap(), runtime_socket);
    }

    #[test]
    fn variables_beat_defaults_and_flags_beat_variables() {
        let env = Environment {
            listen: Some("0.0.0.0:9000".into()),
            socket: Some(PathBuf::from("env.sock")),
            db: Some(PathBuf::from("env/items.db")),
            web: Some(PathBuf::from("/srv/web")),
            allowed_hosts: Some(" nas.local, 192.168.1.5,".into()),
            xdg_runtime_dir: Some(PathBuf::from("/run/user/1")),
            ..env()
        };
        let from_env = daemon(Flags::default(), &env).unwrap();
        let expected = Settings {
            listen: "0.0.0.0:9000".parse().unwrap(),
            socket: PathBuf::from("/work/env.sock"),
            db: PathBuf::from("/work/env/items.db"),
            web: Some(PathBuf::from("/srv/web")),
            allowed_hosts: vec!["nas.local".to_owned(), "192.168.1.5".to_owned()],
        };
        assert_eq!(from_env, expected);

        let flags = Flags {
            listen: Some("127.0.0.1:1".parse().unwrap()),
            socket: Some(PathBuf::from("/flag.sock")),
            db: Some(PathBuf::from("flag.db")),
            web: Some(PathBuf::from("dist")),
            allowed_hosts: vec!["[fe80::1]".to_owned()],
        };
        let from_flags = daemon(flags, &env).unwrap();
        let expected = Settings {
            listen: "127.0.0.1:1".parse().unwrap(),
            socket: PathBuf::from("/flag.sock"),
            db: PathBuf::from("/work/flag.db"),
            web: Some(PathBuf::from("/work/dist")),
            allowed_hosts: vec!["[fe80::1]".to_owned()],
        };
        assert_eq!(from_flags, expected);
        assert_eq!(socket(None, &env).unwrap(), PathBuf::from("/work/env.sock"));
    }

    #[test]
    fn the_socket_follows_the_database_variable() {
        let env = Environment {
            db: Some(PathBuf::from("/var/lib/app/items.db")),
            ..env()
        };
        let expected = Path::new("/var/lib/app").join(format!("{NAME}.sock"));
        assert_eq!(socket(None, &env).unwrap(), expected);
        assert_eq!(daemon(Flags::default(), &env).unwrap().socket, expected);
    }

    #[test]
    fn run_s_database_flag_leaves_the_socket_where_clients_look() {
        let flags = Flags {
            db: Some(PathBuf::from("/elsewhere/items.db")),
            ..Flags::default()
        };
        let settings = daemon(flags, &env()).unwrap();
        assert_eq!(settings.db, PathBuf::from("/elsewhere/items.db"));
        assert_eq!(settings.socket, socket(None, &env()).unwrap());
    }

    #[test]
    fn a_bad_address_names_the_variable() {
        let env = Environment {
            listen: Some("localhost".into()),
            ..env()
        };
        let error = daemon(Flags::default(), &env).unwrap_err();
        assert_eq!(
            error.to_string(),
            format!("{LISTEN_VAR}=\"localhost\" is not an address like 127.0.0.1:8090")
        );
    }

    #[test]
    fn an_allowed_host_has_no_port() {
        assert_eq!(allowed_host("nas.local"), Ok("nas.local".to_owned()));
        for bad in ["nas.local:8090", "user@nas.local", "nas local", "a/b", ""] {
            assert!(allowed_host(bad).is_err(), "{bad:?}");
        }
        let env = Environment {
            allowed_hosts: Some("nas.local,nas.local:8090".into()),
            ..env()
        };
        let error = daemon(Flags::default(), &env).unwrap_err();
        assert_eq!(
            error.to_string(),
            format!(
                "{ALLOWED_HOSTS_VAR}: \"nas.local:8090\" is not a host name without a port, like nas.local"
            )
        );
    }

    #[test]
    fn without_a_data_directory_there_is_no_default() {
        let env = Environment {
            home: None,
            ..env()
        };
        assert!(matches!(socket(None, &env), Err(ConfigError::NoDataDir)));
        assert!(matches!(
            daemon(Flags::default(), &env),
            Err(ConfigError::NoDataDir)
        ));
    }
}
