# Rust library: a pure no_std core, typed errors, property and snapshot tests

`crates/core` (package `app-core`) holds the project's domain: the rules and
data, no IO. Binaries do the loading, saving, environment and printing and
call into it. The example feature is `items`: titled items, each open or
done.

## Layout

```text
crates/core/src/lib.rs                 crate doc, `no_std` outside tests, re-exports
crates/core/src/items.rs               the feature's module: what each part is for
crates/core/src/items/status.rs        Status: the closed set, defined once (ALL, as_str, FromStr, serde)
crates/core/src/items/title.rs         Title::parse and TitleError: the only way to get a Title
crates/core/src/items/item.rs          ItemId, Item
crates/core/src/items/collection.rs    Items: add, set_status, remove, list, summary; load-time checks
crates/core/tests/properties.rs        proptest: title rules, invariants under random operations
crates/core/tests/json.rs              insta snapshot of the stored JSON shape
crates/core/tests/snapshots/           committed snapshots
```

## Commands

| Command | What it does |
|---|---|
| `moon run :check` | The gate: fmt, clippy, all tests (unit, integration, doc), quality. |
| `cargo test -p app-core` | This crate's unit, property, snapshot and doc tests. |
| `cargo test -p app-core --test properties` | The property tests alone. |
| `INSTA_UPDATE=always cargo test -p app-core` | Rewrite snapshots after a deliberate change; review the diff. |

## Rules

- No IO in core. `#![cfg_attr(not(test), no_std)]` with `alloc` makes the
  compiler refuse `std::fs`, `std::env`, sockets and clocks here; tests get
  `std` back. Reason: the domain stays testable without a disk, and every
  binary (CLI, server, addon) shares one set of rules.
- Dependencies stay `no_std`: `serde` with `alloc`, `thiserror` without
  default features. A crate needing `std` goes in a binary, not here.
- Parse, don't validate: a type with rules (`Title`) has a private field and
  one constructor that checks them, also on deserialization
  (`#[serde(try_from = "String")]`). Code holding a `Title` never rechecks.
- A closed set is an enum with `ALL` and `as_str`; parsing, help text and
  error messages come from those, never from another list. Match it
  exhaustively (see `Items::summary`): a new variant then fails to compile
  wherever it matters, including the `after` chain in the test beside
  `ALL`. Link the new variant into that chain (not `=> None` on its own);
  the test then fails until `ALL` lists it. Rust cannot list an enum's
  variants, so that link is the one step the compiler does not check.
- `Items` is the only code that changes items; its fields are private, so
  its invariants (ids unique, issued in order, never reused) hold for every
  caller. Stored data is checked when loaded (`InvalidItems`).
- Errors are small typed values per operation (`ItemNotFound`,
  `IdsExhausted`, `TitleError`), not one crate-wide enum: the signature says
  what can fail, and a caller matches only that. No `unwrap`, no panics on
  input.
- Workspace rules apply: silence a lint only with `#[expect(clippy::<lint>,
  reason = "...")]`, never `#[allow]`; `unsafe` only under
  `#[expect(unsafe_code, reason = "...")]`.
- Public types and operations carry doc comments, the main ones a doctest
  showing the call; doctests run in `moon run :check`.

## The example: items

1. `Title::parse` trims and checks 1 to 120 characters (not bytes) and no
   control characters, returning `TitleError`.
2. `Items::add` takes a `Title`, issues the next id and stores the item
   open. Ids start at 1 and only grow, so a removed id names nothing rather
   than another item.
3. `Items::set_status` returns `StatusChange { item, changed }`: setting the
   status an item already has is no error, and the caller decides what to
   say about it.
4. `Items::list(Some(status))` filters in insertion order; `summary` counts
   each status.
5. Serde: `Items` is `{ "next_id": n, "items": [...] }`; loading refuses
   unknown fields, duplicate ids and ids not below `next_id`.
6. Tests: unit tests beside the code for edge cases; `properties.rs` checks
   the title rules for any text and the invariants after any sequence of
   adds, status changes and removals (including missing ids);
   `json.rs` pins the stored shape with an insta snapshot.

Add a feature: a module beside `items` with the same split (value types that
parse, one collection that changes them, typed errors), re-exported from
`lib.rs`; property tests for its invariants.

## Mistakes to avoid

- Reading a file, the environment or the clock in core: pass the data or the
  time in.
- A `pub` field on a type with invariants, or a second constructor that
  skips the checks (including a derived `Deserialize` without `try_from`).
- Matching a closed set with `_ =>`: the next variant then compiles
  silently.
- Accepting a changed snapshot without reading it: the JSON snapshot is the
  file format users have on disk. A shape change needs a way to load the
  old one.
- A catch-all `utils` module or one `Error` enum for the whole crate.
- A property test that recomputes the implementation; state what must hold
  (counts match, ids never repeat) instead.

## Remove

Delete `crates/core` and its `[workspace.dependencies]` lines (`serde`,
`thiserror`, `serde_json`, `proptest`, `insta`) if nothing else uses them,
then `cargo check` to refresh `Cargo.lock`. Remove the rust-cli layer first:
it depends on core.
