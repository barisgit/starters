//! The device core, free of Node-API: the CRC-32 a probe verifies each payload
//! with, and the driver seam. No driver ships yet, so `list` finds no devices
//! and reads fail with `Error::NoDriver`. A project adds its transport here
//! (USB, serial, network) and keeps `packages/native` to type conversion.

#![deny(missing_docs)]

use std::fmt;

/// A device the driver found.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeviceInfo {
    /// Stable while the device stays attached, e.g. `dev-1`.
    pub id: String,
    /// What a person calls it.
    pub label: String,
}

/// What a device reports about its payload before it is read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PayloadInfo {
    /// Length in bytes.
    pub size: u32,
    /// The CRC-32 the device claims its payload has.
    pub checksum: u32,
}

/// Why a device call failed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Error {
    /// No driver is built in, so no device can be reached.
    NoDriver {
        /// The device the call named.
        id: String,
    },
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoDriver { id } => {
                write!(
                    f,
                    "no driver can reach device {id}: add one in crates/devices"
                )
            }
        }
    }
}

impl std::error::Error for Error {}

/// A device call's result.
pub type Result<T> = std::result::Result<T, Error>;

/// The devices attached now; empty until a driver exists.
#[must_use]
pub fn list() -> Vec<DeviceInfo> {
    Vec::new()
}

/// The payload size and checksum device `id` reports.
pub fn read_info(id: &str) -> Result<PayloadInfo> {
    Err(Error::NoDriver { id: id.to_owned() })
}

/// `length` bytes of device `id`'s payload from `offset`.
pub fn read_block(id: &str, offset: u32, length: u32) -> Result<Vec<u8>> {
    let _ = (offset, length);
    Err(Error::NoDriver { id: id.to_owned() })
}

/// CRC-32 (IEEE 802.3, as zlib computes it) of `data`, continuing from `seed`:
/// 0 starts a checksum, and the result of one block seeds the next.
#[must_use]
pub fn crc32(seed: u32, data: &[u8]) -> u32 {
    let mut crc = !seed;
    for &byte in data {
        crc ^= u32::from(byte);
        for _ in 0..8 {
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (0xEDB8_8320 & mask);
        }
    }
    !crc
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crc32_matches_the_standard_check_value() {
        assert_eq!(crc32(0, b"123456789"), 0xCBF4_3926);
        assert_eq!(crc32(0, b""), 0);
    }

    #[test]
    fn crc32_continues_across_blocks() {
        let whole = crc32(0, b"hello, device");
        let first = crc32(0, b"hello, ");
        assert_eq!(crc32(first, b"device"), whole);
    }

    #[test]
    fn without_a_driver_nothing_is_listed_and_reads_fail() {
        assert_eq!(list(), Vec::new());
        let missing = Error::NoDriver { id: "dev-1".into() };
        assert_eq!(read_info("dev-1"), Err(missing.clone()));
        assert_eq!(read_block("dev-1", 0, 16), Err(missing));
    }
}
