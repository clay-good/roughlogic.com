#!/usr/bin/env node
// Static-page value gate.
//
// `render-no-nan` drives every tile in a browser and asserts the LIVE app never
// renders NaN / Infinity / undefined. Nothing made the same assertion about the
// static tile pages -- and those are what a crawler, a no-JS reader, and every
// link preview actually get. `check-shells` covers their titles, descriptions,
// JSON-LD and gzip size, but never looks at the numbers on them.
//
// That gap shipped real defects. Two were found by hand on this surface: an
// answer unit applied to a value the renderer scales first (a 70% sling bend
// efficiency printed as "0.7%"), and a boolean answer printed as a bare "0"
// ("PMI required? 0"). Both were caught by reading pages, which is not a gate.
//
// This asserts the part that is unambiguous: no rendered value may be NaN,
// Infinity, undefined, "[object Object]", or empty. Every one of those is a
// leak with no legitimate instance -- verified across all 1,804 pages, which is
// why this can be fail-on-any rather than a baseline.
//
// Deliberately NOT gated here: a JSON literal (six rows are the honest
// rendering for a data-keyed map or a nested shape) and the words true/false
// (a checkbox input's value). Those have legitimate instances, so gating them
// would need an allowlist -- and an allowlist that starts nearly empty exists
// only to absorb the first regression silently.
//
// Reads dist/, so it runs after a build. Standalone Node 20, built-ins only;
// for the long-figure rule it also asks the repo's own catalog (mcp/catalog.mjs)
// what the calculator prints.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TOOLS_DIR = resolve(ROOT, "dist", "tools");

// A rendered row is `<li><span>caption</span> <b>value</b></li>`; an uncaptioned
// one leads with <code>. Both carry the value in the same <b>.
const ROW = /<li>(?:<span>([^<]*)<\/span>|<code>([^<]*)<\/code>) <b>([^<]*)<\/b><\/li>/g;
const BAD = [
  [/\bNaN\b/, "NaN"],
  [/\bInfinity\b/, "Infinity"],
  [/\bundefined\b/, "undefined"],
  [/\[object Object\]/, "[object Object]"],
];

// An answer that IS a number of four or more whole digits prints with thousands
// separators, as the live calculator's fmt() prints it: the concrete-weight
// page showed "40500" beside the renderer's own "4,050 lb/yd³" (2026-12-15).
// Only the "You get" side -- "You enter" is what a reader types into a number
// box, which takes no comma. A year, an edition, an id, or a number written in
// another base is an identifier and keeps its digits ("2027", "11111111").
const UNGROUPED = /^[-$]?\d{4,}(?:\.\d+)?(?![\d,.-])/;
const IDENTIFIER_CAPTION = /\b(year|edition|id|base)\b/i;

// An answer the page formats itself carries four significant figures, never
// fewer than its whole-number digits (build-shells answerNumber): "65.79", not
// the "65.7895" six-figure fallback that shipped on 1,836 rows (2026-12-15). A
// longer figure is allowed only where the calculator itself prints it that way
// ("$2,022.62", "7.5000"): the gate asks the calculator, through the same
// catalog and renderer the build reads, which figures it prints for the page's
// example. Trailing zeros are the tool's stated precision, not extra figures.
const BARE = /^(-?)\$?([\d,]*)\.(\d+)$/;
function sigFigs(value) {
  const m = BARE.exec(value);
  if (!m) return null;
  const whole = m[2].replace(/,/g, "").replace(/^0+/, "");
  const sig = (whole + m[3]).replace(/^0+/, "").replace(/0+$/, "").length;
  return { sig, whole: whole.length };
}
const bareFigure = (text) => String(text).replace(/[$,]/g, "");
// A raw unit word left in a caption ("Lost mwh", "New loan usd"): key-labels.js
// spells each of these. Lower-case only, outside the closing parenthetical.
const RAW_UNIT_WORD = /\b(usd|mwh|kwh|kva|kvar|mmbtu|btuh|inwc|inwg|degf|degc|kpa|mpa)\b/;

let _calc = null;
async function calculatorFigures(id) {
  if (!_calc) {
    const bs = await import(resolve(ROOT, "scripts/build-shells.mjs"));
    const catalog = await import(resolve(ROOT, "mcp/catalog.mjs"));
    _calc = { bs, catalog, examples: await bs.loadWorkedExamples(), cache: new Map() };
  }
  const { bs, catalog, examples, cache } = _calc;
  if (cache.has(id)) return cache.get(id);
  const figures = new Set();
  const ex = examples.get(id);
  try {
    if (ex && ex.inputs) {
      const ran = await catalog.run({ id, inputs: { ...ex.inputs } });
      const tokens = (s) => { for (const t of String(s).match(/\d[\d,]*(?:\.\d+)?/g) || []) figures.add(bareFigure(t)); };
      for (const o of (ran && ran.outputs) || []) if (o && o.display) tokens(o.display);
      for (const d of Object.values(await catalog.outputDisplays(id, ex.inputs))) tokens(d);
      const pinned = {};
      for (const [k, v] of Object.entries(ex.outputs || {})) {
        const raw = (v && typeof v === "object" && !Array.isArray(v) && "value" in v) ? v.value : v;
        if (typeof raw === "number") pinned[k] = raw;
      }
      // A hand-written renderer's declared digits (catalog.outputUnits).
      const units = catalog.outputUnits(id);
      for (const [k, raw] of Object.entries(pinned)) {
        const u = units[k];
        if (u && typeof u.digits === "number") figures.add((typeof u.scale === "number" ? raw * u.scale : raw).toFixed(u.digits).replace(/^-/, ""));
      }
      const printed = await bs.printedAnswers(id, { ...((ran && ran.result) || {}), ...pinned }, Object.keys(ex.outputs || {}));
      for (const t of Object.values(printed)) figures.add(bareFigure(t).replace(/^-/, ""));
    }
  } catch { /* nothing the calculator prints can be read; every long figure fails */ }
  cache.set(id, figures);
  return figures;
}

async function main() {
  if (!existsSync(TOOLS_DIR)) {
    console.error("✗ check-shell-values: dist/tools is missing. Run `npm run build` first.");
    process.exit(1);
  }
  const failures = [];
  let pages = 0, rows = 0, longFigures = 0;
  for (const id of readdirSync(TOOLS_DIR)) {
    const file = resolve(TOOLS_DIR, id, "index.html");
    if (!existsSync(file)) continue;
    pages++;
    const html = readFileSync(file, "utf8");
    for (const block of ["You enter", "You get"]) {
      const seg = new RegExp(block + "([\\s\\S]*?)(?:<details|You get)").exec(html);
      if (!seg) continue;
      for (const m of seg[1].matchAll(ROW)) {
        const caption = (m[1] ?? m[2] ?? "").trim();
        const value = m[3].trim();
        rows++;
        if (value === "") {
          failures.push(`${id}: "${caption}" renders an EMPTY value.`);
          continue;
        }
        if (block === "You get" && UNGROUPED.test(value) && !IDENTIFIER_CAPTION.test(caption)) {
          failures.push(`${id}: "${caption}" prints "${value.slice(0, 40)}" without thousands separators.`);
        }
        const figs = block === "You get" ? sigFigs(value) : null;
        if (figs && figs.sig > Math.max(4, figs.whole)) {
          longFigures++;
          const own = await calculatorFigures(id);
          if (!own.has(bareFigure(value).replace(/^-/, ""))) {
            failures.push(`${id}: "${caption}" prints "${value}", ${figs.sig} significant figures the calculator never prints; the page rounds its own answers to 4.`);
          }
        }
        if (RAW_UNIT_WORD.test(caption.replace(/\s*\([^()]*\)$/, ""))) {
          failures.push(`${id}: caption "${caption}" spells a unit as a raw key word; add it to key-labels.js.`);
        }
        for (const [re, name] of BAD) {
          if (re.test(value)) failures.push(`${id}: "${caption}" renders ${name} -- "${value.slice(0, 60)}".`);
        }
      }
    }
  }
  if (failures.length) {
    for (const f of failures) console.error("ERROR: " + f);
    console.error(`check-shell-values FAILED: ${failures.length} bad rendered value(s).`);
    process.exit(1);
  }
  console.log(`check-shell-values OK: ${rows} rendered rows across ${pages} tile pages; no NaN, Infinity, undefined, [object Object] or empty value, every answer of 1,000 or more grouped, every answer the page rounds itself at 4 significant figures (${longFigures} longer figure(s), each one the calculator prints), and no raw unit word in a caption.`);
}

await main();
