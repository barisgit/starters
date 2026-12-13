import { describe, expect, test } from "bun:test";
import { anchorPattern, anchorsIn, insertAbove } from "../src/anchors";

// Byte-exact: an insert lands directly above its anchor with the anchor's
// indentation, and no blank line is added or removed anywhere.
describe("insertAbove", () => {
  test("keeps the blank line between the imports anchor and the code", () => {
    const before = [
      'import { items } from "./items";',
      "// starters:imports",
      "",
      "export const router = {",
      "  items,",
      "  // starters:routes",
      "};",
      "",
    ].join("\n");
    const withImport = insertAbove(
      before,
      "imports",
      'import { users } from "./users";',
    );
    const withRoute = insertAbove(withImport.text, "routes", "users,");
    expect(withImport.outcome).toBe("inserted");
    expect(withRoute.text).toBe(
      [
        'import { items } from "./items";',
        'import { users } from "./users";',
        "// starters:imports",
        "",
        "export const router = {",
        "  items,",
        "  users,",
        "  // starters:routes",
        "};",
        "",
      ].join("\n"),
    );
  });

  test("indents every non-empty line of a block and keeps its own blank lines", () => {
    const before = "jobs:\n  check: {}\n\n  # starters:ci-jobs\n";
    const { text } = insertAbove(
      before,
      "ci-jobs",
      "e2e:\n  runs-on: ubuntu-24.04\n",
    );
    expect(text).toBe(
      "jobs:\n  check: {}\n\n  e2e:\n    runs-on: ubuntu-24.04\n  # starters:ci-jobs\n",
    );
    const separated = insertAbove(before, "ci-jobs", "a: 1\n\nb: 2\n");
    expect(separated.text).toBe(
      "jobs:\n  check: {}\n\n  a: 1\n\n  b: 2\n  # starters:ci-jobs\n",
    );
  });

  test("a later insert follows an earlier one", () => {
    const first = insertAbove(
      "# T\n\n<!-- starters:readme -->\n",
      "readme",
      "## A\n",
    );
    const second = insertAbove(first.text, "readme", "## B\n");
    expect(second.text).toBe("# T\n\n## A\n## B\n<!-- starters:readme -->\n");
  });

  test("text already there as those exact lines is skipped", () => {
    const once = insertAbove(
      "x\n# starters:gitignore\n",
      "gitignore",
      ".turbo/",
    );
    const twice = insertAbove(once.text, "gitignore", ".turbo/");
    expect(twice).toEqual({
      text: "x\n.turbo/\n# starters:gitignore\n",
      outcome: "present",
    });
    const block = insertAbove("a\nb\n# starters:x\n", "x", "a\nb");
    expect(block.outcome).toBe("present");
  });

  test("a missing anchor changes nothing", () => {
    expect(insertAbove("a\n// starters:other\n", "imports", "b")).toEqual({
      text: "a\n// starters:other\n",
      outcome: "no-anchor",
    });
  });

  test("a file without a final newline keeps it that way", () => {
    expect(insertAbove("// starters:end", "end", "x").text).toBe(
      "x\n// starters:end",
    );
  });
});

describe("anchor grammar", () => {
  test.each([
    "// starters:imports",
    "    // starters:routes",
    "# starters:ci-jobs",
    "<!-- starters:readme -->",
    "<!--starters:readme-->",
    "\t#starters:a-b  ",
  ])("accepts %p", (line) => {
    expect(anchorPattern.test(line)).toBe(true);
  });

  test.each([
    "const x = 1; // starters:imports",
    "// starters:Imports",
    "// starters:imports and more",
    "/* starters:imports */",
    "// starters:",
    "<!-- starters:readme --> x",
  ])("rejects %p", (line) => {
    expect(anchorPattern.test(line)).toBe(false);
  });

  test("anchorsIn lists the names in order", () => {
    expect(anchorsIn("// starters:a\nx\n  # starters:b-c\n")).toEqual([
      "a",
      "b-c",
    ]);
  });
});
