- **User**: a person with a Better Auth account; functions know them by the
  token's subject (`userId`).
- **Item**: the sample record of the canonical path: a title and a status,
  owned by one User. Replace it with the product's first real record.
- **Item status**: `open` or `done`, from the registry in
  `packages/domain/src/items.ts`.
