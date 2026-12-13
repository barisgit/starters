// Anchors: comment lines such as `// starters:imports` that mark where a
// layer inserts text into another layer's file. Inserted text goes directly
// above the anchor with the anchor's indentation, so the anchor stays last
// and later inserts follow earlier ones. Nothing else in the file changes:
// no blank line is added or removed.

/** An anchor line; group 2 is its name. JSON files have none. */
export const anchorPattern = /^\s*(\/\/|#|<!--)\s*starters:([a-z-]+)\s*(-->)?$/;

/** The names of the anchors in `text`, in order. */
export function anchorsIn(text: string): string[] {
  return text.split("\n").flatMap((line) => {
    const name = anchorPattern.exec(line)?.[2];
    return name === undefined ? [] : [name];
  });
}

export type InsertOutcome = "inserted" | "present" | "no-anchor";

function indexOfBlock(lines: readonly string[], block: readonly string[]) {
  for (let start = 0; start + block.length <= lines.length; start++)
    if (block.every((line, offset) => lines[start + offset] === line))
      return start;
  return -1;
}

/**
 * Puts the lines of `insert` (each ending in a newline; the last may omit
 * it) above the first `anchor` line of `text`, each non-empty line prefixed
 * with the anchor's indentation. Text already in the file as those exact
 * lines is left alone.
 */
export function insertAbove(
  text: string,
  anchor: string,
  insert: string,
): { text: string; outcome: InsertOutcome } {
  const lines = text.split("\n");
  const index = lines.findIndex(
    (line) => anchorPattern.exec(line)?.[2] === anchor,
  );
  if (index === -1) return { text, outcome: "no-anchor" };
  const indent = /^\s*/.exec(lines[index] ?? "")?.[0] ?? "";
  const block = insert
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => (line === "" ? "" : `${indent}${line}`));
  if (indexOfBlock(lines, block) !== -1) return { text, outcome: "present" };
  lines.splice(index, 0, ...block);
  return { text: lines.join("\n"), outcome: "inserted" };
}
