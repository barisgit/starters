//! The closed set of states an item can be in, defined once: [`Status::ALL`]
//! lists them, [`Status::as_str`] names them, and parsing and serde use those
//! names.

use core::fmt;
use core::str::FromStr;

use serde::{Deserialize, Serialize};

/// Whether an item still needs doing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Open,
    Done,
}

impl Status {
    /// Every status, in display order. A new variant does not compile until
    /// [`Status::as_str`] and the tests' chain name it; the chain then fails
    /// until it is here too, and the tests check the names against serde.
    pub const ALL: [Self; 2] = [Self::Open, Self::Done];

    /// The status's name in text, JSON and on the command line.
    ///
    /// ```
    /// assert_eq!(app_core::Status::Done.as_str(), "done");
    /// ```
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Open => "open",
            Self::Done => "done",
        }
    }
}

impl fmt::Display for Status {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.pad(self.as_str())
    }
}

/// A name that is not one of [`Status::ALL`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnknownStatus;

impl fmt::Display for UnknownStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("unknown status, expected one of: ")?;
        for (index, status) in Status::ALL.into_iter().enumerate() {
            if index > 0 {
                f.write_str(", ")?;
            }
            f.write_str(status.as_str())?;
        }
        Ok(())
    }
}

impl core::error::Error for UnknownStatus {}

impl FromStr for Status {
    type Err = UnknownStatus;

    /// ```
    /// use app_core::Status;
    ///
    /// assert_eq!("open".parse(), Ok(Status::Open));
    /// assert!("Open".parse::<Status>().is_err());
    /// ```
    fn from_str(name: &str) -> Result<Self, Self::Err> {
        Self::ALL
            .into_iter()
            .find(|status| status.as_str() == name)
            .ok_or(UnknownStatus)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The status after `status` in [`Status::ALL`]. No `_ =>`: a new variant
    /// does not compile until it has an arm; link it into the chain (not
    /// `=> None` alone) so the test below fails until ALL lists it.
    fn after(status: Status) -> Option<Status> {
        match status {
            Status::Open => Some(Status::Done),
            Status::Done => None,
        }
    }

    #[test]
    fn all_lists_every_status() {
        let chain: Vec<Status> =
            core::iter::successors(Some(Status::ALL[0]), |&status| after(status)).collect();
        assert_eq!(chain, Status::ALL);
    }

    #[test]
    fn names_parse_back_and_match_serde() {
        for status in Status::ALL {
            assert_eq!(status.as_str().parse(), Ok(status));
            let json = serde_json::to_string(&status).unwrap();
            assert_eq!(json, format!("\"{}\"", status.as_str()));
        }
    }

    #[test]
    fn the_error_lists_every_name() {
        assert_eq!(
            UnknownStatus.to_string(),
            "unknown status, expected one of: open, done"
        );
    }
}
