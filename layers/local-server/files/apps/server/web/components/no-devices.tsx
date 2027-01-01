// What the page shows when the server lists no devices.
export function NoDevices() {
  return (
    <article className="panel px-6 py-5 text-ink-2">
      No devices attached. Start the server with{" "}
      <code className="mono">--fake</code> for simulated ones, or add a driver
      in <code className="mono">crates/devices</code>.
    </article>
  );
}
