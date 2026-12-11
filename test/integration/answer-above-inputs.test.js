// README step 3: "The answer sits at the top of the page, above the inputs that
// produced it."
//
// That is the whole reading order of every calculator page, and it was decided
// deliberately -- the 2026-08-16 presentation overhaul moved the answer above
// the inputs and the proof below both. Nothing asserted it. app.js appends the
// output region and then the input region, two adjacent lines; swapping them,
// or a stylesheet growing an `order:` or `column-reverse` that flips them
// visually, would invert the page and leave every gate green. The a11y sweeps
// check that both regions exist and are labelled, not which one a reader meets
// first.
//
// So this measures POSITION, not DOM order, because position is what the README
// promises and what a reader experiences. A DOM-order assertion would pass while
// CSS displayed the opposite.
//
// The answer region is hidden until there is an answer -- an untouched
// calculator deliberately shows nothing, which is the spec-v1343 priming guard
// -- so each tile is driven through its own worked example first, and the test
// waits for the answer to appear rather than sleeping past a debounce.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = readFileSync(resolve(ROOT, "tools-data.js"), "utf8");
const IDS = [...src.matchAll(/id: "([a-z0-9-]+)"/g)].map((m) => m[1]);
// An evenly-strided sample, stated rather than implied: one template renders
// every calculator, so the variable across tiles is content, not layout.
const SAMPLE = IDS.filter((_, i) => i % 90 === 0);

// The ~20 reference cards (OSHA Top-10, the knot and hand-signal tables, the
// GFCI/AFCI table) take no inputs at all, so their `.input-region` renders as
// an empty `<section>` and stays hidden -- correctly, since there is nothing to
// show. They have no "inputs that produced it" and the ordering claim does not
// reach them.
//
// This file waited 30 s for that section to become visible and then failed, and
// because the sample is a STRIDE over the catalog, which tiles it visits moves
// every time a tile lands or is cut. On 2026-12-08 the stride landed on
// `smoke-reading`, a reference card, and turned three unrelated dependency PRs
// red for a week; landing the 2,344th calculator shifted the stride off it
// again and the red went away on its own without anything being fixed. That is
// the worst shape a gate can have: a real-looking failure that names an
// innocent tile, cured by an unrelated commit.
//
// So the skip is derived from the catalog -- the same `describe()` the door
// serves and `check-readme-counts` counts "tiles that take inputs" from -- and
// not guessed from an empty DOM node. A tile the catalog says TAKES inputs and
// renders none still fails here, which is the bug this assertion is for.
const { describe: describeTile } = await import(
  pathToFileURL(resolve(ROOT, "mcp", "catalog.mjs")).href
);
const NO_INPUTS = new Set();
for (const id of SAMPLE) {
  let d;
  try {
    d = await describeTile({ id });
  } catch {
    continue; // not describable: leave it in the sample and let the page speak
  }
  if (!(d.inputs || []).length) NO_INPUTS.add(id);
}

test("the answer renders above the inputs that produced it", async ({ page }) => {
  test.slow();
  const inverted = [];
  let measured = 0;

  for (const id of SAMPLE) {
    if (NO_INPUTS.has(id)) continue; // a reference card: no inputs to sit under
    await page.goto("/#" + id);
    const inputs = page.locator(".input-region");
    await expect(inputs.first()).toBeVisible({ timeout: 30_000 });

    const button = page.locator("#view-region button").filter({ hasText: /example/i }).first();
    if ((await button.count()) === 0) continue; // a reference tile with no example
    await button.click();

    const output = page.locator(".output-region").first();
    try {
      await expect(output).toBeVisible({ timeout: 15_000 });
    } catch {
      continue; // no answer for this tile's example; the ordering claim needs one
    }

    const out = await output.boundingBox();
    const inp = await inputs.first().boundingBox();
    if (!out || !inp) continue;
    measured++;
    if (out.y >= inp.y) {
      inverted.push(`${id}: answer at y=${Math.round(out.y)}, inputs at y=${Math.round(inp.y)}`);
    }
  }

  // A sample that silently emptied would make the assertion below meaningless,
  // which is the failure this whole file exists to prevent elsewhere.
  expect(measured, `expected to measure a real sample, measured ${measured} of ${SAMPLE.length}`).toBeGreaterThan(8);
  expect(inverted, inverted.join("\n")).toEqual([]);
});
