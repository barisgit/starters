// Renders every story of the built Storybook (dist/) in the light and dark
// colour schemes and fails on any WCAG 2.2 A or AA violation axe finds, or on
// any console error or uncaught exception while the story renders. Needs a
// Chromium from `bun run setup` (or `bunx playwright-core install chromium`);
// it reaches no network.
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "playwright-core";
import { z } from "zod";

const themes = ["light", "dark"] as const;
type Theme = (typeof themes)[number];

const storyIndex = z.object({
  entries: z.record(
    z.string(),
    z.object({ id: z.string(), type: z.enum(["story", "docs"]) }),
  ),
});
const axeResult = z.object({
  violations: z.array(
    z.object({
      id: z.string(),
      impact: z.string().nullable().optional(),
      nodes: z.array(z.object({ target: z.array(z.unknown()) })),
    }),
  ),
});

const outputDirectory = fileURLToPath(new URL("../dist/", import.meta.url));
const index = storyIndex.parse(
  await Bun.file(resolve(outputDirectory, "index.json")).json(),
);
const stories = Object.values(index.entries).filter(
  (entry) => entry.type === "story",
);
const axeSource = await Bun.file(
  fileURLToPath(import.meta.resolve("axe-core/axe.min.js")),
).text();

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch(request) {
    const pathname = decodeURIComponent(new URL(request.url).pathname);
    const file = resolve(
      outputDirectory,
      pathname === "/" ? "index.html" : `.${pathname}`,
    );
    if (!file.startsWith(outputDirectory))
      return new Response("Not found", { status: 404 });
    return new Response(Bun.file(file));
  },
});

const cases = stories.flatMap((story) =>
  themes.map((theme) => ({ story, theme })),
);
const failures: string[] = [];

/** Waits until the DOM has been quiet for 300 ms (at most 5 s). */
async function settle(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        let quiet = setTimeout(finish, 300);
        const deadline = setTimeout(finish, 5000);
        const observer = new MutationObserver(() => {
          clearTimeout(quiet);
          quiet = setTimeout(finish, 300);
        });
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
        function finish() {
          observer.disconnect();
          clearTimeout(quiet);
          clearTimeout(deadline);
          done();
        }
      }),
  );
}

/** The WCAG A and AA violations axe finds on the page, one line each. */
async function axeViolations(page: Page): Promise<string[]> {
  await page.addScriptTag({ content: axeSource });
  const result = axeResult.parse(
    await page.evaluate(
      // axe is a global the script tag above defines.
      `axe.run(document, { resultTypes: ["violations"], runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"] } })`,
    ),
  );
  return result.violations.map((violation) => {
    const targets = violation.nodes
      .flatMap((node) => node.target.map(String))
      .join(", ");
    return `${violation.id} (${violation.impact ?? "unknown"}) at ${targets}`;
  });
}

async function checkCase(page: Page, storyId: string, theme: Theme) {
  const errors: string[] = [];
  const onConsole = (message: { type: () => string; text: () => string }) => {
    if (message.type() === "error") errors.push(message.text());
  };
  const onPageError = (error: Error) => errors.push(error.message);
  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  try {
    // The tokens follow prefers-color-scheme, so the browser's scheme is the theme.
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(
      `http://127.0.0.1:${server.port}/iframe.html?id=${storyId}&viewMode=story`,
      { waitUntil: "domcontentloaded" },
    );
    await page.waitForFunction(
      () =>
        (document.querySelector("#storybook-root")?.childNodes.length ?? 0) > 0,
    );
    await settle(page);
    const dark = await page.evaluate(
      () => matchMedia("(prefers-color-scheme: dark)").matches,
    );
    if (dark !== (theme === "dark")) errors.push(`theme was not ${theme}`);
    errors.push(...(await axeViolations(page)));
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
  }
  for (const error of errors) failures.push(`${storyId} [${theme}]: ${error}`);
}

// Workers take the next case from a shared cursor; reading and advancing it
// happen in one synchronous statement, so they cannot race.
let next = 0;
async function worker(shared: Browser) {
  // Reduced motion settles transitions, so axe measures final colours.
  let page = await shared.newPage({ reducedMotion: "reduce" });
  try {
    for (let item = cases[next++]; item; item = cases[next++]) {
      try {
        await checkCase(page, item.story.id, item.theme);
      } catch (error) {
        failures.push(`${item.story.id} [${item.theme}]: ${String(error)}`);
        // A timed-out navigation can keep interrupting later ones on the
        // same page; continue on a fresh one.
        await page.close().catch(() => undefined);
        page = await shared.newPage({ reducedMotion: "reduce" });
      }
    }
  } finally {
    await page.close().catch(() => undefined);
  }
}

const workers = Math.min(
  8,
  Math.max(1, Math.floor(availableParallelism() / 2)),
);
const browser = await chromium.launch();
try {
  await Promise.all(
    Array.from({ length: Math.min(workers, cases.length) }, () =>
      worker(browser),
    ),
  );
} finally {
  await browser.close();
  await server.stop(true);
}

if (failures.length > 0) {
  console.error(`Story checks failed:\n${failures.toSorted().join("\n")}`);
  process.exit(1);
}
console.log(
  `${stories.length} stories rendered in ${themes.length} colour schemes: no accessibility violations or console errors.`,
);
