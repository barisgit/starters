- **Server**: the one process that owns the devices; serves the page and
  `/rpc`. Found through its server file (`<cache>/server.json`).
- **Device**: something the server can reach, by id (`dev-1`). Listed with
  its current run and last result.
- **Action**: work on one device, with phases, progress and a result; `probe`
  is the example. One action per device at a time.
- **Run**: one action running on one device for a holder; its events stream
  to the client that started it and to followers.
- **Holder**: who started a run: `page`, or the CLI's `--as` name
  (`cli:<user>` by default).
- **Run log**: `<cache>/runs.jsonl`, one line per finished run, append only.
- **Server log**: `<cache>/server.log`, what the server did; `cli logs`.
- **Fake**: `--fake`, simulated devices behind the same native seam.
