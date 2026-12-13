//! The napi binding of `crates/devices`: type conversion and `AsyncTask` only;
//! logic belongs in the crate. Device reads run on the Node-API worker pool, so
//! the server's event loop never waits on a device. `index.js` and `index.d.ts`
//! are generated from this file by `bun run native`; never edit them by hand.

#![expect(
    clippy::must_use_candidate,
    reason = "the exports are called from JavaScript, where `#[must_use]` has no effect"
)]
#![expect(
    clippy::needless_pass_by_value,
    reason = "napi-rs hands exported functions owned arguments"
)]

use napi::{
    Env, Error, Result, Status, Task,
    bindgen_prelude::{AsyncTask, Buffer},
};
use napi_derive::napi;

fn to_js(error: devices::Error) -> Error {
    Error::new(Status::GenericFailure, error.to_string())
}

/// A device the driver found.
#[napi(object)]
pub struct DeviceInfo {
    pub id: String,
    pub label: String,
}

impl From<devices::DeviceInfo> for DeviceInfo {
    fn from(device: devices::DeviceInfo) -> Self {
        Self {
            id: device.id,
            label: device.label,
        }
    }
}

/// What a device reports about its payload before it is read.
#[napi(object)]
pub struct PayloadInfo {
    pub size: u32,
    pub checksum: u32,
}

impl From<devices::PayloadInfo> for PayloadInfo {
    fn from(info: devices::PayloadInfo) -> Self {
        Self {
            size: info.size,
            checksum: info.checksum,
        }
    }
}

/// The devices attached now; empty until the project adds a driver.
#[napi]
pub fn list_devices() -> Vec<DeviceInfo> {
    devices::list().into_iter().map(Into::into).collect()
}

/// CRC-32 of `data`, continuing from `seed` (0, the default, starts one).
#[napi]
pub fn crc32(data: Buffer, seed: Option<u32>) -> u32 {
    devices::crc32(seed.unwrap_or(0), &data)
}

pub struct ReadInfo {
    id: String,
}

impl Task for ReadInfo {
    type Output = devices::PayloadInfo;
    type JsValue = PayloadInfo;

    fn compute(&mut self) -> Result<Self::Output> {
        devices::read_info(&self.id).map_err(to_js)
    }

    fn resolve(&mut self, _: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.into())
    }
}

/// The payload size and checksum device `id` reports.
#[napi(ts_return_type = "Promise<PayloadInfo>")]
pub fn read_info(id: String) -> AsyncTask<ReadInfo> {
    AsyncTask::new(ReadInfo { id })
}

pub struct ReadBlock {
    id: String,
    offset: u32,
    length: u32,
}

impl Task for ReadBlock {
    type Output = Vec<u8>;
    type JsValue = Buffer;

    fn compute(&mut self) -> Result<Self::Output> {
        devices::read_block(&self.id, self.offset, self.length).map_err(to_js)
    }

    fn resolve(&mut self, _: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.into())
    }
}

/// `length` bytes of device `id`'s payload from `offset`.
#[napi(ts_return_type = "Promise<Buffer>")]
pub fn read_block(id: String, offset: u32, length: u32) -> AsyncTask<ReadBlock> {
    AsyncTask::new(ReadBlock { id, offset, length })
}
