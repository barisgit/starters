// drizzle-kit's settings: `bun run generate` diffs src/schema.ts against the
// last snapshot in drizzle/ and writes the next migration there.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./drizzle",
});
