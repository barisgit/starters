//! systemd's notify protocol (`Type=notify`): READY=1 once the sockets are
//! bound, WATCHDOG=1 while the watchdog is on, STOPPING=1 at shutdown.
//! Outside systemd `NOTIFY_SOCKET` and `WATCHDOG_USEC` are unset and every
//! call here does nothing.

use sd_notify::NotifyState;

pub fn ready() {
    notify(&[NotifyState::Ready]);
}

pub fn stopping() {
    notify(&[NotifyState::Stopping]);
}

/// Pings the watchdog forever; returns at once when it is off.
pub async fn watchdog() {
    let Some(timeout) = sd_notify::watchdog_enabled() else {
        return;
    };
    // Half the timeout, as sd_watchdog_enabled(3) advises, so one late
    // ping does not get the service killed.
    let mut ticks = tokio::time::interval(timeout / 2);
    loop {
        ticks.tick().await;
        notify(&[NotifyState::Watchdog]);
    }
}

/// A failed notification is logged, not fatal: systemd acts on the missing
/// message (a start timeout, a watchdog restart) and says so in its own log.
fn notify(states: &[NotifyState<'_>]) {
    if let Err(error) = sd_notify::notify(states) {
        tracing::warn!(%error, "cannot notify systemd");
    }
}
