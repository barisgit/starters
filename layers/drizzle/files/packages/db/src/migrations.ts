// Where the committed migrations live, for every migrator.
import { fileURLToPath } from "node:url";

export const migrationsFolder = fileURLToPath(
  new URL("../drizzle", import.meta.url),
);
