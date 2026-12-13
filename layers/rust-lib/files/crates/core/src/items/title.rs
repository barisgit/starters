//! A title that has passed its rules: trimmed, 1 to [`Title::MAX_CHARS`]
//! characters, no control characters. The only way to get one is
//! [`Title::parse`], also on deserialization, so a stored file with a bad
//! title fails to load instead of carrying it.

use alloc::string::String;
use core::fmt;

use serde::{Deserialize, Serialize};

/// An item's title.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct Title(String);

/// Why text is not a title.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum TitleError {
    #[error("title is empty")]
    Empty,
    #[error("title has {chars} characters, more than {max}", max = Title::MAX_CHARS)]
    TooLong { chars: usize },
    #[error("title contains a control character (a newline or tab, for example)")]
    ControlCharacter,
}

impl Title {
    /// The most characters (not bytes) a title may have.
    pub const MAX_CHARS: usize = 120;

    /// Trims `text` and checks it.
    ///
    /// ```
    /// use app_core::{Title, TitleError};
    ///
    /// assert_eq!(Title::parse("  Buy milk ")?.as_str(), "Buy milk");
    /// assert_eq!(Title::parse(" \t"), Err(TitleError::Empty));
    /// assert_eq!(Title::parse("a\nb"), Err(TitleError::ControlCharacter));
    /// # Ok::<(), TitleError>(())
    /// ```
    pub fn parse(text: &str) -> Result<Self, TitleError> {
        let text = text.trim();
        let chars = text.chars().count();
        if chars == 0 {
            Err(TitleError::Empty)
        } else if chars > Self::MAX_CHARS {
            Err(TitleError::TooLong { chars })
        } else if text.chars().any(char::is_control) {
            Err(TitleError::ControlCharacter)
        } else {
            Ok(Self(text.into()))
        }
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for Title {
    type Error = TitleError;

    fn try_from(text: String) -> Result<Self, Self::Error> {
        Self::parse(&text)
    }
}

impl From<Title> for String {
    fn from(title: Title) -> Self {
        title.0
    }
}

impl fmt::Display for Title {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.pad(&self.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_characters_not_bytes() {
        let at_limit = "é".repeat(Title::MAX_CHARS);
        assert_eq!(Title::parse(&at_limit).map(|title| title.0), Ok(at_limit));
        let over = "é".repeat(Title::MAX_CHARS + 1);
        assert_eq!(
            Title::parse(&over),
            Err(TitleError::TooLong {
                chars: Title::MAX_CHARS + 1
            })
        );
    }

    #[test]
    fn deserializing_checks_the_rules() {
        let error = serde_json::from_str::<Title>("\"\"").unwrap_err();
        assert_eq!(error.to_string(), "title is empty");
        let title: Title = serde_json::from_str("\" Tea \"").unwrap();
        assert_eq!(title.as_str(), "Tea");
    }
}
