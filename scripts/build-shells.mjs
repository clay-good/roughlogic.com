#!/usr/bin/env node
// spec-v13 Phase A + D + F: per-tile and per-group prerendered HTML shells
// + sitemap expansion.
//
// Reads TOOLS and GROUP_NAMES from app.js (the same authoritative source the
// SPA uses), emits one HTML shell per tile under `dist/tools/<id>/index.html`
// and one per group under `dist/groups/<slug>/index.html`, and regenerates
// `dist/sitemap.xml` to enumerate every shell URL. Phases B (authoring),
// C (JSON-LD), E (related-tiles graph from tile-meta), G (authoring lint),
// and H (shell-size budget lint) follow in subsequent commits.
//
// Pure: no network, no async beyond file I/O, deterministic for a given
// TOOLS + GROUP_NAMES input. The SPA at the home URL is unchanged; shells
// are static reference pages that link back to the SPA via the existing
// hash route (e.g., /#wire-ampacity).
//
// Hard limits preserved per spec-v13 §1: no new third-party dependency,
// CSP `default-src 'self'` inherited via the same `<meta http-equiv>` tag
// the home document carries, no JavaScript loaded by the shell (zero TBT),
// no telemetry, no third-party fetch.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadLedger } from "./build-page-lastmod.mjs";
import { CITATIONS } from "../citations.js";
import { leadSentence, restOfDescription } from "../text-lead.js";
import { normalizeQuery, rankTools } from "../search-discovery.js";
import { humanizeKey } from "../key-labels.js";
import { COLLECTIONS } from "../collections.js";
import { citationSegments } from "../citation-block.js";
// The tile <title> and <meta name="description"> rules moved to the repo root
// so app.js can import the SAME code on a tile route. See shell-meta.js: the
// SPA claimed since spec-v13 §5.5 to match this shell's head and diverged on
// 1,396 of 1,804 titles and 1,685 of 1,804 descriptions. Re-exported below for
// the unit tests that already import them from here.
import {
  PROFESSION_NOUN,
  escapeHtml,
  DESCRIPTION_CAP,
  capDescription,
  truncateName,
  buildTitle,
  metaDescription,
} from "../shell-meta.js";
export { escapeHtml, DESCRIPTION_CAP, capDescription, truncateName };

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = resolve(ROOT, "dist");
const SITE_URL = "https://roughlogic.com";

// Group slug used in `/groups/<slug>/index.html`. Spec-v13 §8.1.
export const GROUP_SLUG = {
  A: "electrical",
  B: "plumbing",
  C: "hvac",
  D: "restoration",
  E: "construction",
  F: "fire-ground",
  G: "cross-trade",
  H: "references",
  J: "trucking",
  K: "mechanic",
  L: "agriculture",
  M: "water",
  N: "stage",
  O: "kitchen",
  P: "field",
  Q: "historical",
  R: "accounting",
  S: "legal",
  T: "lab",
  U: "veterinary",
  V: "ems",
  W: "aviation",
  X: "real-estate",
  Y: "educators",
  Z: "rigging-and-heavy-lift",
};

// A group hub lists every tile in the group, so each row has to stay one
// scannable line even when the tile's opening sentence runs long (these pack
// clauses behind colons and semicolons and reach 370 characters). Trim to a
// word boundary; the full description is on the tile page the row links to.
const GROUP_ROW_CAP = 150;
function rowSummary(desc) {
  const s = leadSentence(desc);
  if (s.length <= GROUP_ROW_CAP) return s;
  const cut = s.slice(0, GROUP_ROW_CAP);
  const sp = cut.lastIndexOf(" ");
  return (sp > 60 ? cut.slice(0, sp) : cut).replace(/[.,;:\s-]+$/, "") + "...";
}

// Load the worked-example registry (test/fixtures/worked-examples.json) and
// index it by tile id. Every tile carries at least one verified row -- the
// check-worked-examples lint is fail-on-missing -- so the shell can print the
// exact inputs a reader types and the exact outputs they get back, instead of
// describing the calculation in the abstract. Keyed to the first row per tile.
export async function loadWorkedExamples() {
  const raw = JSON.parse(await readFile(resolve(ROOT, "test/fixtures/worked-examples.json"), "utf8"));
  const rows = Array.isArray(raw) ? raw : (raw.examples || raw.rows || []);
  const byTile = new Map();
  for (const row of rows) {
    if (row && row.tile_id && !byTile.has(row.tile_id)) byTile.set(row.tile_id, row);
  }
  await addComputedExamples(byTile);
  return byTile;
}

// spec-v1965 (spec-v106 pillar 4): where each worked example comes from. The
// shell's example never said, though the registry records a publisher for every
// row and the runner asserts each one on every test run. These predicates are
// check-worked-examples.mjs's own: a self-sourced or recomputed row is the
// project's derivation, never an outside source. A publisher must also START
// like a name (capital, digit or parenthesis); the 50 rows that begin in
// lowercase name a method ("one-way ANOVA (hand-computed, ...)"), and listing a
// method as a publisher would overstate the evidence.
const _SELF_SOURCED = /^Project\b|first-principles/i;
const _RECOMPUTED = /machine-verified|recomputed|\bspec-v\d+\b/i;
export function namedPublishers(rows) {
  const out = [];
  for (const r of rows || []) {
    // "; " separates publishers in the line, so one inside a publisher (71 of
    // them, often two sources in one entry) reads as a comma instead.
    const pub = String(r.source_publisher || "").trim().replace(/\s*;\s*/g, ", ");
    if (!pub || _SELF_SOURCED.test(pub)) continue;
    if (_RECOMPUTED.test([r.source_edition_or_year, r.source_section_or_page, r.source_title].join(" "))) continue;
    if (!/^[A-Z0-9(]/.test(pub)) continue;
    if (!out.includes(pub)) out.push(pub);
  }
  return out;
}

// One plain-text line for the Example section. `derivedOnly` marks the tiles
// spec-only-reference.test.js holds to an independent reference suite, the only
// ones allowed to claim one.
export function checkedAgainstLine(rows, derivedOnly) {
  const pubs = namedPublishers(rows);
  if (pubs.length) {
    // A long publisher is cut at a word, before any parenthesis it would leave
    // open, and marked with an ellipsis; the sentence then takes no extra stop.
    const clip = (p) => {
      if (p.length <= 90) return p;
      let t = p.slice(0, 87).replace(/\s+\S*$/, "");
      const open = t.lastIndexOf("(");
      if (open > 0 && t.indexOf(")", open) < 0) t = t.slice(0, open);
      return t.replace(/[\s,;:.(-]+$/, "") + "...";
    };
    const shown = pubs.slice(0, 3).map(clip);
    const more = pubs.length - shown.length;
    const body = shown.join("; ") + (more > 0 ? "; and " + more + " more" : "");
    // "Inc." or a clipped "..." already ends the sentence; no second stop.
    return "Checked against published worked examples from: " + body + (body.endsWith(".") ? "" : ".");
  }
  // Plain and short: the old two-sentence version ("...a hand-worked
  // derivation of its method...") read as a disclaimer, not as the check it is.
  return (derivedOnly ? "Checked by hand and by an independent reference test." : "Checked by hand.")
    + " No published example covers this one yet.";
}

// Every registry row per tile (loadWorkedExamples keeps only the first), plus the
// derived-only set: every row self-sourced or recomputed, as check-worked-examples
// defines it.
export async function loadCheckedAgainst() {
  const raw = JSON.parse(await readFile(resolve(ROOT, "test/fixtures/worked-examples.json"), "utf8"));
  const rows = Array.isArray(raw) ? raw : (raw.examples || raw.rows || []);
  const byTile = new Map();
  for (const r of rows) if (r && r.tile_id) (byTile.get(r.tile_id) || byTile.set(r.tile_id, []).get(r.tile_id)).push(r);
  const lines = new Map();
  for (const [id, rs] of byTile) {
    const derivedOnly = rs.every((r) => _SELF_SOURCED.test(r.source_publisher || "") || _RECOMPUTED.test([r.source_edition_or_year, r.source_section_or_page, r.source_title].join(" ")));
    lines.set(id, checkedAgainstLine(rs, derivedOnly));
  }
  return lines;
}

// spec-v1966 (spec-v106 pillar 2): the shell's citation lines link the official
// free sources they name, exactly as the live reference block does -- the same
// citationSegments matcher, so the two surfaces cannot disagree about what is a
// link. Text stays escaped; the link text is the citation's own words.
export function linkedCitationHtml(value) {
  return citationSegments(value).map((x) => x.href
    ? `<a class="citation-link" href="${escapeHtml(x.href)}" rel="noopener noreferrer">${escapeHtml(x.text)}</a>`
    : escapeHtml(x.text)).join("");
}

// One tile's registry row is a WIRING STUB by design, and the page paid for it.
//
// `magnetic-declination` computes from the World Magnetic Model, which means
// reading a 12-degree coefficient table -- asynchronous, and the worked-example
// runner is synchronous, so its fixture declares the model id rather than a
// declination. That is the right call for the runner (numerical correctness is
// proven separately against all 100 NCEI WMM2025 test vectors). It is the wrong
// outcome for the page: with no inputs in the fixture, the one calculator whose
// answer a reader most needs to see demonstrated printed no example at all, and
// its call-to-action read "Open the reference" as though it had nothing to
// compute.
//
// So the page's example is computed HERE, at build time, from the same bundled
// coefficients the browser reads, using the tile's own published example
// inputs. Nothing is hard-coded: when the model is refreshed, this example
// refreshes with it. If anything fails, the page falls back to what it does
// today rather than printing a number nobody checked.
async function addComputedExamples(byTile) {
  try {
    const { computeWMM, magneticDeclinationExample } = await import(new URL("../calc-field.js", import.meta.url).href);
    const coefficients = JSON.parse(await readFile(resolve(ROOT, "data/field/wmm/coefficients.json"), "utf8"));
    const inputs = magneticDeclinationExample.inputs;
    const year = Number(String(inputs.date_iso).slice(0, 4));
    const r = computeWMM({
      lat_deg: inputs.lat_deg, lon_deg: inputs.lon_deg, alt_km: inputs.alt_km || 0,
      decimal_year: year, coefficients,
    });
    if (!r || r.error || !Number.isFinite(r.D)) return;
    const round = (n, d) => Number(n.toFixed(d));
    byTile.set("magnetic-declination", {
      tile_id: "magnetic-declination",
      inputs: {
        lat_deg: inputs.lat_deg, lon_deg: inputs.lon_deg,
        alt_km: inputs.alt_km || 0, date: inputs.date_iso,
      },
      outputs: {
        declination_deg: { value: round(r.D, 2) },
        inclination_deg: { value: round(r.I, 2) },
        total_intensity_nT: { value: Math.round(r.F) },
        annual_change_deg_yr: { value: round(r.dD, 3) },
      },
    });
  } catch { /* the page keeps the behaviour it has today */ }

  // The general case of the same problem: a fixture that names inputs but
  // records no outputs, because the answer is a TABLE and the registry's
  // schema holds only numbers and strings. `lexile-band` told a reader to
  // enter grade 5 and then stopped, when the compute had the answer in hand
  // -- the band for the grade they entered. Where the compute returns a
  // flat, printable value beside the table, the page prints it.
  // Which result keys are BOOLEAN, asked of the compute rather than inferred
  // from the value on the page. A fixture records a boolean as 0 or 1, so by the
  // time a row is rendered the type is gone -- and `0` could equally be a count
  // or a factor, which is why this cannot be guessed from the digit. The
  // renderers state the words for most booleans (bespoke-output-bools.js); this
  // covers the rest, where a tile publishes a flag its renderer folds into a
  // combined verdict line and never prints on its own. `gcwr-check` answered
  // "Within both limits" with **1**.
  for (const [id, row] of byTile) {
    if (!row.inputs || !Object.keys(row.inputs).length) continue;
    try {
      const { run } = await import(new URL("../mcp/catalog.mjs", import.meta.url).href);
      const out = await run({ id, inputs: { ...row.inputs } });
      const result = out && out.result;
      if (!result || typeof result !== "object") continue;
      exampleResults.set(id, result);
      const flags = Object.keys(result).filter((k) => typeof result[k] === "boolean");
      if (flags.length) booleanKeys.set(id, new Set(flags));
    } catch { /* a tile that cannot run keeps its raw values */ }
  }

  for (const [id, row] of byTile) {
    if (!row.inputs || !Object.keys(row.inputs).length) continue;
    if (row.outputs && Object.keys(row.outputs).length) continue;
    try {
      const { run } = await import(new URL("../mcp/catalog.mjs", import.meta.url).href);
      const out = await run({ id, inputs: { ...row.inputs } });
      const result = out && out.result;
      if (!result || typeof result !== "object") continue;
      const printable = {};
      for (const [k, v] of Object.entries(result)) {
        if (typeof v === "number" ? Number.isFinite(v) : typeof v === "string") printable[k] = { value: v };
        else if (v && typeof v === "object" && !Array.isArray(v)) {
          // One level in: `selected: { grade, typical, stretch }` is the row
          // the reader asked for, and it is the answer.
          for (const [k2, v2] of Object.entries(v)) {
            if (typeof v2 !== "string" && !(typeof v2 === "number" && Number.isFinite(v2))) continue;
            // Echoing an input back is not an answer: the grade the reader
            // just entered does not need a row of its own under "You get".
            if (Object.values(row.inputs).some((iv) => String(iv) === String(v2))) continue;
            printable[`${k}_${k2}`] = { value: v2 };
          }
        }
        if (Object.keys(printable).length >= 6) break;
      }
      if (Object.keys(printable).length) byTile.set(id, { ...row, outputs: printable });
    } catch { /* leave the page as it is */ }
  }
}

// Render a fixture value as the literal a reader would type. Outputs are
// `{ value, tolerance }` wrappers; inputs are bare primitives. Anything
// structured (an array of course loads, a nested object) is emitted as
// compact JSON, which is exactly what the MCP callers pass -- unless that
// JSON is too long to read, in which case it degrades to its shape.
export function exampleValue(v) {
  const raw = (v && typeof v === "object" && !Array.isArray(v) && "value" in v) ? v.value : v;
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "object") return structuredValue(raw);
  if (typeof raw === "number") return String(readableNumber(raw));
  return String(raw);
}

// The longest structured literal in the registry runs 2,630 characters: the
// `historical-pricing` page told a reader to enter a whole BLS price shard,
// values and all. Past this width the row stops being an example and becomes
// a wall, so it degrades to the shape -- how many rows, and which fields --
// which is what a reader needs from it anyway.
const STRUCTURED_CAP = 120;
function structuredValue(raw) {
  // A list of rows is a TABLE the reader fills in through labelled fields --
  // air-receiver asks for "Tool 1 CFM" and "Tool 1 duty cycle (0 to 1)", not
  // for JSON. Printing the literal `[{"cfm":4,"duty_cycle":0.5},...]` on the
  // page gave them something they cannot read and would never paste, on 38
  // rows across 45 pages. Read it back as prose in the same words the fields
  // use, and it says the same thing in less room.
  // An array of bare values is a comma-separated LIST, and the field says so:
  // `search-probability` ships its own box pre-filled with the string
  // "30, 40, 50", while the page printed `[30,40,50]` -- a form that field
  // would not take as typed. Three more captions say "comma-separated" or
  // "comma or space separated" outright. So render the separator the reader
  // uses, not the JSON the value happens to be stored as.
  const list = bareListAsProse(raw);
  if (list && list.length <= STRUCTURED_CAP) return list;
  const prose = rowsAsProse(raw);
  if (prose && prose.length <= STRUCTURED_CAP) return prose;
  // A bare object of scalars is one row of labelled fields, so it reads the
  // same way: `sanitary-dfu` says "water closet private 1, lavatory 2" rather
  // than a quoted map. Only when every key is an IDENTIFIER, though --
  // `box-fill` is keyed by wire size (`{"12": 6}`), where the key is data and
  // "12 6" would read as nonsense.
  if (raw && typeof raw === "object" && !Array.isArray(raw)
      && Object.keys(raw).length > 0
      && Object.keys(raw).every((k) => /^[A-Za-z_][\w]*$/.test(k))) {
    const one = rowsAsProse([raw]);
    if (one && one.length <= STRUCTURED_CAP) return one;
  }
  const json = JSON.stringify(raw, (k, x) => (typeof x === "number" ? readableNumber(x) : x));
  if (json.length <= STRUCTURED_CAP) return json;
  if (Array.isArray(raw)) {
    // Too long either way: keep the first row, in prose when it reads, and
    // say how many more there are.
    const firstProse = rowsAsProse([raw[0]]);
    const first = firstProse && firstProse.length <= STRUCTURED_CAP
      ? firstProse
      : JSON.stringify(raw[0], (k, x) => (typeof x === "number" ? readableNumber(x) : x));
    const rest = raw.length - 1;
    const head = first && first.length <= STRUCTURED_CAP ? first : shapeOf(raw[0]);
    return rest > 0 ? `${head}, and ${rest} more` : `${head}`;
  }
  return shapeOf(raw);
}

// "12000, 17000, 17000" for an array of plain numbers or strings -- the form
// the field itself is filled with. Returns null for anything else (a row of
// labelled fields, a nested shape) so the readers below still get their turn.
function bareListAsProse(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out = [];
  for (const v of raw) {
    if (v === null || typeof v === "object") return null;
    if (typeof v === "number") { if (!Number.isFinite(v)) return null; out.push(String(readableNumber(v))); }
    else if (typeof v === "string") { if (v.includes(",")) return null; out.push(v); }
    else return null;
  }
  return out.join(", ");
}

// "cfm 4, duty cycle 0.5; cfm 3, duty cycle 0.4" for an array of flat rows,
// or null when the value is not that shape (a nested row, an array of bare
// values, an object) and JSON still says it best. Field names go through
// humanizeKey, the same reader the uncaptioned example rows use, so a key it
// cannot improve on stays the key rather than becoming a worse guess.
function rowsAsProse(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out = [];
  for (const row of raw) {
    if (!row || typeof row !== "object" || Array.isArray(row)) return null;
    const entries = Object.entries(row);
    if (entries.length === 0) return null;
    const parts = [];
    for (const [k, v] of entries) {
      if (v !== null && typeof v === "object") return null;
      const label = humanizeKey(k);
      // humanizeKey capitalises for use as a caption; mid-sentence it is
      // lower-case, except where the word is an acronym it deliberately cased.
      const name = label ? (/^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label) : k;
      parts.push(`${name} ${exampleValue(v)}`.trim());
    }
    out.push(parts.join(", "));
  }
  return out.join("; ");
}

// A value-free rendering of an object: the field names, no quotes, so it
// cannot be mistaken for something to paste.
function shapeOf(x) {
  if (x === null || typeof x !== "object") return String(x);
  if (Array.isArray(x)) return `[${x.length} items]`;
  return `{${Object.keys(x).join(", ")}}`;
}

// An inverse tile's fixture holds the full-precision output of its forward
// counterpart, so the raw literal reads "target_rpm 6385.22978372389" -- a
// number nobody types. Six significant digits is past every tolerance in the
// registry (5e-6 relative) and reads as a number.
function readableNumber(n) {
  if (!Number.isFinite(n) || Number.isInteger(n)) return n;
  return Number(n.toPrecision(6));
}

// An ANSWER the page formats itself, where the calculator's own formatter says
// nothing about it. Six significant figures is right for a number a reader
// TYPES (the inputs above, an inverse tile's target), but on the "You get" side
// it quoted a precision no calculator here prints: "Dcie (%) 65.7895", "Bags
// before waste 10.6667", where the live tool rounds through fmt(). Four
// significant figures, never rounding the whole-number part away ("23,290", not
// "23,290.4" or "23,300"), and trailing zeros dropped. A value the renderer
// does print keeps the renderer's own digits -- see rendererNumbers below.
export const ANSWER_SIG_FIGS = 4;
export function answerNumber(n) {
  if (!Number.isFinite(n) || Number.isInteger(n) || Math.abs(n) >= 1e15) return n;
  const whole = Math.abs(n) >= 1 ? Math.floor(Math.log10(Math.abs(n))) + 1 : 0;
  const r = whole >= ANSWER_SIG_FIGS ? Math.round(n) : Number(n.toPrecision(ANSWER_SIG_FIGS));
  return Object.is(r, -0) ? 0 : r;
}

// The digits (and the "$") the calculator ITSELF prints for one result key, read
// off the renderer's own output closures. `outputDisplays` already supplies the
// whole display string for a line that shows exactly one key; this covers the
// lines that show several ("$100,000 at 25%", "0.25 cy -- 0.10 cy short"), where
// the page used to fall back to six raw significant figures and no "$" even
// though the tool prints "$100,000". The number is found by moving the key and
// seeing which figure on the line moves with it -- so a figure is attributed to
// a key only when exactly one does, and only when it still reads as that key's
// value at the precision printed. Returns `{ key: text }`.
const NUMBER_TOKEN = /\d[\d,]*(?:\.\d+)?|\.\d+/g;
// The same rule atToolPrecision keeps for an extracted unit: the tool's digits
// round an answer DOWN, never pad it. "18" stays 18, not "18.00"; a 2.9999
// printed "3.00" keeps its zeros, because there they are the rounding.
function unpadded(text, raw) {
  const m = /^(-?\$?[\d,]*)\.(\d*?)0+$/.exec(text);
  if (!m || Number(text.replace(/[$,]/g, "")) !== raw) return text;
  return m[2] ? m[1] + "." + m[2] : m[1];
}
export function rendererNumbers(schema, result, keys) {
  const out = {};
  if (!schema || !Array.isArray(schema.outputs) || !result || typeof result !== "object") return out;
  const tokens = (s) => [...String(s).matchAll(NUMBER_TOKEN)].map((m) => ({ text: m[0], index: m.index }));
  for (const k of keys) {
    const raw = result[k];
    if (typeof raw !== "number" || !Number.isFinite(raw)) continue;
    const ref = new RegExp("\\br\\." + k + "\\b");
    for (const o of schema.outputs) {
      if (!o || typeof o.format !== "function" || !ref.test(o.format.toString())) continue;
      let s0, s1;
      try {
        s0 = o.format(result);
        s1 = o.format({ ...result, [k]: raw === 0 ? 1.37 : raw * 1.37 });
      } catch { continue; }
      if (typeof s0 !== "string" || typeof s1 !== "string") continue;
      const t0 = tokens(s0), t1 = tokens(s1);
      if (t0.length !== t1.length) continue;
      const moved = t0.map((t, i) => (t.text !== t1[i].text ? i : -1)).filter((i) => i >= 0);
      if (moved.length !== 1) continue;
      const tok = t0[moved[0]];
      const before = s0.slice(0, tok.index);
      const sign = /-\$?$/.test(before) ? -1 : 1;
      const n = sign * Number(tok.text.replace(/,/g, ""));
      const decimals = (tok.text.split(".")[1] || "").length;
      if (!Number.isFinite(n)) continue;
      if (Math.abs(n - raw) > 0.5 * 10 ** -decimals + 1e-9 * Math.abs(raw)) continue;
      // A figure rounded to nothing ("0" for 0.29) says less than the number.
      if (n === 0 && raw !== 0) continue;
      const dollar = /\$$/.test(before) ? "$" : "";
      out[k] = unpadded((sign < 0 ? "-" : "") + dollar + tok.text, raw);
      break;
    }
  }
  return out;
}

// A hand-written renderer has no output closures to run, but its source says
// the same thing in so many words: `"$" + fmt(r.cost, 2)` is a dollar figure to
// the cent. Read every `fmt(r.<key>, <digits>)` call (or `res.`, the other name
// the renderers give the compute's result) (fmt is ui-fields.js's, and
// the modules' `_fmtC` / `_fmtG` are imports of it under another name), with
// the "$" when the string just before it ends in one. A key the source formats
// two different ways is left alone rather than guessed at.
const FMT_CALL = /(\$["'`]\s*\+\s*)?\b(?:fmt|_fmt[A-Z]\w*)\(\s*(?:r|res)\.(\w+)\s*,\s*(\d+)\s*\)/g;
export function sourceFormats(src) {
  const seen = new Map();
  for (const [, dollar, key, digits] of String(src).matchAll(FMT_CALL)) {
    const f = `${dollar ? "$" : ""}|${digits}`;
    seen.set(key, seen.has(key) && seen.get(key) !== f ? null : f);
  }
  const out = {};
  for (const [key, f] of seen) {
    if (!f) continue;
    const [dollar, digits] = f.split("|");
    out[key] = { dollar, digits: Number(digits) };
  }
  return out;
}
export function sourceNumbers(formats, result, keys) {
  const out = {};
  for (const k of keys) {
    const f = formats[k];
    const raw = result && result[k];
    if (!f || typeof raw !== "number" || !Number.isFinite(raw) || Math.abs(raw) >= 1e15) continue;
    let t = raw.toFixed(f.digits);
    if (/^-0(?:\.0+)?$/.test(t)) t = t.slice(1);
    if (Number(t) === 0 && raw !== 0) continue;
    out[k] = unpadded(t.startsWith("-") ? "-" + f.dollar + t.slice(1) : f.dollar + t, raw);
  }
  return out;
}

// The renderer for a tile, read the way the MCP catalog reads it: through the
// generated renderer map. `schema` carries the output closures where the tile
// has them; `source` is the render function's own text.
let _rendererMap = null;
const _rendererMods = new Map();
async function rendererFor(id) {
  try {
    if (!_rendererMap) ({ RENDERER_MAP: _rendererMap } = await import(new URL("../test/fixtures/renderer-map.js", import.meta.url).href));
    const reg = _rendererMap && _rendererMap[id];
    if (!reg) return null;
    const url = new URL(reg.module, new URL("../test/fixtures/renderer-map.js", import.meta.url)).href;
    if (!_rendererMods.has(url)) _rendererMods.set(url, await import(url));
    const fn = _rendererMods.get(url)[reg.exportName]?.[id];
    if (typeof fn !== "function") return null;
    return { schema: fn.schema || null, source: fn.toString() };
  } catch {
    return null;
  }
}

// The figure the calculator prints for each answer key, by whichever route
// reaches it: the closures where they exist, else the render function's source.
export async function printedAnswers(id, result, keys) {
  const r = await rendererFor(id);
  if (!r || !result) return {};
  const fromClosures = rendererNumbers(r.schema, result, keys);
  const sources = r.schema && Array.isArray(r.schema.outputs)
    ? r.schema.outputs.map((o) => (typeof o.format === "function" ? o.format.toString() : "")).join("\n")
    : r.source;
  return { ...sourceNumbers(sourceFormats(sources), result, keys), ...fromClosures };
}

// The result-key humanizer moved to the repo root as key-labels.js so the
// agent door can use the same fallback this page does -- see that file.
// Imported (not just re-exported) because this module calls it, and re-exported
// for the unit tests that import it from here.
export { humanizeKey };

// A worked-example row list. A reader who has never seen the calculator has to
// know what a number *is* before the example teaches them anything, so each row
// leads with the field label the live calculator prints above that input
// ("Length one-way (ft)"). The machine key stays on the row, small and dimmed,
// because it is the field-name contract the MCP `run_calculator` tool takes and
// the two surfaces must stay visibly identical. `labels` is empty for a tile
// whose renderer carries no schema; those rows fall back to the key alone.
// The answer a reader sees in the calculator, when the renderer's own
// formatter agrees with the number this page is pinned to. `1200` on its own
// does not say watts; `1200.00 W` does, and it is the exact string the tool
// prints. Guarded three ways: the display must carry the pinned number (the
// worked-example gate already proves the compute matches it), must be short
// enough to stay one row on a phone, and must not be the renderer's own
// "nothing to show" placeholder.
const NO_ANSWER = new Set(["-", "--", "\u2014", "n/a", "na", "none", ""]);
function displayFor(display, val, raw, label) {
  if (typeof display !== "string") return null;
  const d = display.trim();
  if (d.length === 0 || d.length > 44) return null;
  if (NO_ANSWER.has(d.toLowerCase())) return null;
  if (typeof raw === "number") {
    const m = d.match(/-?[\d,]*\.?\d+/);
    if (!m) {
      // A pass/fail line reports its number as a word. "PASS" beats "1"; any
      // other wordless display is not this answer.
      return (raw === 0 || raw === 1) && /^[A-Za-z][A-Za-z ]{0,14}$/.test(d) ? d : null;
    }
    const n = Number(m[0].replace(/,/g, ""));
    if (!Number.isFinite(n)) return null;
    const ok = raw === 0 ? Math.abs(n) < 1e-9 : Math.abs(n - raw) <= Math.abs(raw) * 0.01;
    if (!ok) return null;
    // Same stutter guard as the extracted units: "Incident energy (cal/cm^2)"
    // has said the unit once already.
    if (m.index === 0) {
      const tail = d.slice(m[0].length);
      if (tail && !withoutRepeat(tail, label)) return m[0];
    }
    return d;
  }
  if (typeof raw === "string" && raw.trim() !== "") {
    return d.toLowerCase().includes(raw.trim().toLowerCase()) ? d : null;
  }
  return null;
}

// "Arc-flash boundary (in)" has already said inches; repeating it after the
// number reads like a stutter. Drop a suffix the caption already carries.
// The answer-string formatter lives in mcp/catalog.mjs so the tile pages and
// the MCP door cannot format the same number two different ways. Bound from the
// dynamic import below rather than imported statically, to keep this script's
// existing lazy-load of the catalog.
// tile id -> Set of result keys the compute returns as booleans.
const booleanKeys = new Map();
// tile id -> the compute's whole result for the page's example inputs, which
// rendererNumbers hands to the renderer's own output closures.
const exampleResults = new Map();
let formatWithUnit = () => null;
let withoutRepeat = (suffix) => suffix || "";
let outputBooleans = () => ({});
// spec-v1926: tile id -> the collections that list it, filled in main() from
// the landed subset. Read by tileShell for its "Also in" line.
let collectionsByTile = new Map();

// The answer rows group thousands the way the live calculator does: fmt() in
// ui-fields.js prints "40,500 lb", and the page printed the same weight as
// "40500" beside the renderer's own "4,050 lb/yd³". Only the number this page
// formats itself is touched -- a renderer's display string is already the
// calculator's words -- and only on the "You get" side: "You enter" is what a
// reader types into a number box, which takes no comma. A key that names a
// calendar year or edition ("2027", not "2,027"), or a ZIP, code or id, is an
// identifier, not a quantity, and a value already in exponent form is left
// alone. A year key holding a non-year ("cover soil per year" 86,666.7, the
// "safe harbor prior year" $18,000) is a quantity and is grouped.
const IDENTIFIER_KEY = /(^|_)(zip|code|id)$/i;
const YEAR_KEY = /(^|_)(year|yr|edition)$/i;
function isIdentifier(k, raw) {
  return IDENTIFIER_KEY.test(k) || (YEAR_KEY.test(k) && Number.isInteger(raw) && raw >= 1800 && raw <= 2200);
}
export function groupThousands(text) {
  return String(text).replace(/(^|[^\w.,])(-?)(\d{4,})(\.\d+)?(?![\w.,-])/, (all, lead, sign, whole, frac) =>
    lead + sign + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (frac || ""));
}

export function exampleRows(obj, labels, displays, units, bools, flags, group = false, printed = null) {
  return Object.entries(obj || {})
    .map(([k, v]) => {
      const raw = (v && typeof v === "object" && !Array.isArray(v) && "value" in v) ? v.value : v;
      // `group` marks the "You get" side: an answer, rounded the way an answer
      // is read (answerNumber). "You enter" keeps every digit a reader types.
      const val = group && typeof raw === "number" ? String(answerNumber(raw)) : exampleValue(v);
      if (val === "") return "";
      const label = labels && labels[k];
      // An uncaptioned row still prints a caption -- the key read back as
      // English -- so the stutter guard has to see the same words the reader
      // will ("Total loss db" already says decibels).
      const caption = label || humanizeKey(k) || "";
      // The formatter's own string first (it is exactly what the calculator
      // prints); a hand-written renderer's extracted unit second.
      const unit = units && units[k];
      // A boolean answer: the fixture records it as 0/1 and printing that
      // literally asked "PMI required?" and answered "0". The renderer states
      // both words itself, so the page says what the calculator says.
      const bool = bools && bools[k];
      const isFlag = raw === true || raw === false || raw === 0 || raw === 1;
      // The renderer's own words first; a plain Yes / No only where the compute
      // says the key is a boolean and the renderer never gave it words of its
      // own. Never inferred from the digit: `0` is a count on plenty of rows.
      const asBool = !isFlag ? null
        : bool ? (raw === true || raw === 1 ? bool.t : bool.f)
        : (flags && flags.has(k)) ? (raw === true || raw === 1 ? "Yes" : "No")
        : null;
      const grouped = (x) => (group && typeof raw === "number" && !isIdentifier(k, raw) ? groupThousands(x) : x);
      // The figure the renderer prints for this key (rendererNumbers), where
      // known. An extracted unit still wraps it -- the source scan reads the
      // digits, the unit extraction reads the words around them -- so the
      // figure stands alone only where there is no unit to add.
      const printedText = printed && printed[k];
      const withUnit = typeof raw === "number"
        ? formatWithUnit(unit, raw, printedText ? printedText.replace("$", "") : val, caption)
        : null;
      const shown = (displays && displayFor(displays[k], val, raw, caption))
        || asBool
        || grouped(withUnit || printedText || val);
      // "New loan ($)" over "$150,000" says the dollar twice.
      const said = (text) => (/^-?\$/.test(shown) ? text.replace(/ \(\$\)$/, "") : text);
      // A named row prints the name and the number, nothing else. The raw field
      // name is the API's, not the reader's: it used to trail 5,396 of the
      // 6,791 example rows in the catalog, wrapping a two-token row onto three
      // lines on a phone ("Height above the branch or fixture drain (in)" / "4
      // height_above_drain_in"). It moves to one quiet line inside the
      // collapsed proof block, where an agent or a crawler still finds it.
      if (!label) {
        // No caption: read the key itself back as English rather than making
        // the reader parse snake_case. The key is still published verbatim on
        // the "Field names used by the API" line inside the collapsed proof.
        const readable = humanizeKey(k);
        if (readable) return `      <li><span>${escapeHtml(said(readable))}</span> <b>${escapeHtml(shown)}</b></li>`;
        return `      <li><code>${escapeHtml(k)}</code> <b>${escapeHtml(shown)}</b></li>`;
      }
      return `      <li><span>${escapeHtml(said(label))}</span> <b>${escapeHtml(shown)}</b></li>`;
    })
    .filter(Boolean)
    .join("\n");
}

// Parse the TOOLS array out of tools-data.js by regex (spec-v17 §H.2
// extracted the catalog registry out of app.js into a lazy-loaded
// tools-data.js). Matches the same shape scripts/check-tile-meta.mjs
// already parses, extended with the `trades` array and the `desc`
// string. Returns an array of { id, name, group, trades, desc }.
async function loadTools() {
  // Read the registry as a module rather than scraping it with a regex. The
  // scraper decoded \" and \\ and nothing else, so a name or desc written with
  // a JavaScript unicode escape came through raw: six tiles printed
  // `R315.3\u0027s`, `DRYER MAKER\u0027S` and `\u002220 feet\u0022` as visible
  // text on the page, in the meta description, in og:description, in
  // twitter:description and in the JSON-LD. The browser never showed it,
  // because the browser parses the file as JavaScript -- which is exactly what
  // this now does. tools-data.js is pure data with no side effects.
  const mod = await import(pathToFileURL(resolve(ROOT, "tools-data.js")).href);
  return (mod.TOOLS || []).map((t) => ({
    id: t.id,
    name: t.name,
    group: t.group,
    trades: Array.isArray(t.trades) ? t.trades : [],
    desc: t.desc,
  }));
}

// Parse the GROUP_NAMES object out of app.js. Matches the const declaration
// and extracts the letter -> display name pairs.
async function loadGroupNames() {
  const text = await readFile(resolve(ROOT, "app.js"), "utf8");
  const m = text.match(/const\s+GROUP_NAMES\s*=\s*\{([\s\S]*?)\n\};/);
  if (!m) throw new Error("build-shells: could not parse GROUP_NAMES from app.js");
  const out = {};
  for (const row of m[1].matchAll(/\b([A-Z]):\s*"((?:[^"\\]|\\.)+)"/g)) {
    out[row[1]] = row[2].replace(/\\"/g, '"');
  }
  return out;
}

// 20 tile pages carry no worked example because their tiles take no inputs:
// OSHA Top-10, the knot and hand-signal references, Lockout/Tagout Steps, the
// GFCI/AFCI table. Their whole value is the table itself -- and the shell
// printed the tile name, one lead sentence, and nothing else. The prerender
// exists so "the cited reference content would otherwise be invisible to
// general web search" (README); on exactly the pages that are nothing BUT
// reference content, none of it was on the page. A crawler and a no-JS reader
// got a stub.
//
// The content comes from running the tile on no inputs, the same call
// `run_calculator` makes, so the page and the agent door cannot disagree about
// what the reference says. Three shapes cover all 20 results: a string, a list
// of flat rows, and a list of rows that each carry a nested list. Anything else
// is skipped rather than guessed at -- and `check-shells` fails a reference
// page that renders nothing, so a new shape has to be handled, not dropped.
function referenceScalar(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") return Number.isFinite(v) ? String(readableNumber(v)) : "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v.join("; ");
  return "";
}

// One row of a reference table, in the same three-slot shape the worked-example
// rows use, so the 320px audit and the readable-type floor already cover it:
// the first field leads, the second is the answer, the rest trail as
// "Label: value".
function referenceRow(item) {
  const cells = Object.entries(item)
    .map(([k, v]) => [k, referenceScalar(v)])
    .filter(([, v]) => v !== "");
  if (!cells.length) return "";
  // The S500 class table numbers each row and then names it "Class 1", which
  // renders as "1 | Class 1". Drop a leading cell the next one already states
  // as a whole word -- token equality, not substring, or the OSHA rank "1"
  // would vanish into "29 CFR 1926.501".
  if (cells.length > 1 && cells[1][1].split(/\s+/).includes(cells[0][1])) cells.shift();
  const lead = cells[0][1];
  const rest = cells.slice(1);
  const answer = rest.length ? rest[0][1] : "";
  const tail = rest.slice(1).map(([k, v]) => `${humanizeKey(k) || k}: ${v}`).join("; ");
  return [
    `      <li><span>${escapeHtml(lead)}</span>`,
    answer ? ` <b>${escapeHtml(answer)}</b>` : "",
    tail ? `<small>${escapeHtml(tail)}</small>` : "",
    "</li>",
  ].join("");
}

function referenceList(rows) {
  const items = rows.map(referenceRow).filter(Boolean);
  if (!items.length) return "";
  return ['    <ul class="shell-io">', ...items, "    </ul>"].join("\n");
}

export function referenceBlock(result) {
  const out = [];
  for (const [key, value] of Object.entries(result || {})) {
    const scalar = referenceScalar(value);
    if (scalar) { out.push(`    <p class="shell-source">${escapeHtml(scalar)}</p>`); continue; }
    if (Array.isArray(value) && value.length && value.every((v) => v && typeof v === "object" && !Array.isArray(v))) {
      // A row carrying its own nested list (Wire / Pipe / Gas Color Codes: one
      // list per wiring system) becomes a labelled sub-list, not a flattened
      // row that reads as one long sentence.
      const nested = value.every((v) => Object.values(v).some((x) => Array.isArray(x) && x.length && typeof x[0] === "object"));
      if (nested) {
        for (const row of value) {
          const label = Object.values(row).find((x) => typeof x === "string");
          const sub = Object.values(row).find((x) => Array.isArray(x) && x.length && typeof x[0] === "object");
          const list = referenceList(sub);
          if (!list) continue;
          if (label) out.push(`    <p class="shell-io-label">${escapeHtml(label)}</p>`);
          out.push(list);
        }
        continue;
      }
      const list = referenceList(value);
      if (!list) continue;
      const label = humanizeKey(key);
      if (label) out.push(`    <p class="shell-io-label">${escapeHtml(label)}</p>`);
      out.push(list);
      continue;
    }
    // An object of named lists (the inspection checklist, one list per trade).
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [name, entries] of Object.entries(value)) {
        if (!Array.isArray(entries) || !entries.length) continue;
        const rows = entries
          .map((e) => (typeof e === "string" ? `      <li><span>${escapeHtml(e)}</span></li>` : referenceRow(e)))
          .filter(Boolean);
        if (!rows.length) continue;
        out.push(`    <p class="shell-io-label">${escapeHtml(humanizeKey(name) || name)}</p>`);
        out.push(['    <ul class="shell-io">', ...rows, "    </ul>"].join("\n"));
      }
    }
  }
  return out.join("\n");
}

// spec-v13 §9.1 caps a related-tiles block at six entries.
const RELATED_CAP = 6;

// Pick 3-6 related tiles per spec-v13 §5.2 + §9.1. When the per-tile
// related-tiles registry in scripts/related-tiles.mjs has entries for the tile,
// those entries win, in the order the registry records them (the editorial
// cross-references the citation graph and worked-example narratives imply).
//
// 167 tiles have no entry, and the fallback for them used to be "the first 5
// other tiles in the same group, by TOOLS order" -- which is the SAME five for
// every uncurated tile in that group. Sheet-Metal Gauge pointed a reader at
// stair stringers and roof pitch; every uncurated construction tile pointed at
// those same five. It also concentrated the internal link graph: 482 of the
// 1,804 tiles received no related link from any tile page, while
// `square-footage` received 50.
//
// The fallback now ranks the tile's own name against its group siblings
// through the same `rankTools` the search box uses, and pads from group order
// when a short name ranks fewer than five. Deterministic (the ranker settles
// ties alphabetically), build-time only, and no new dependency. Sheet-Metal
// Gauge now points at bend springback, duct metal weight and press-brake
// thickness. Tiles receiving at least one related link: 1,322 -> 1,498; the
// heaviest receiver drops from 50 links to 30.
export function relatedTiles(tool, tools, related) {
  const byId = new Map(tools.map((t) => [t.id, t]));
  const curated = related && Array.isArray(related[tool.id]) ? related[tool.id] : [];
  const out = [];
  const seen = new Set([tool.id]);
  for (const id of curated) {
    const t = byId.get(id);
    if (t && !seen.has(t.id)) { out.push(t); seen.add(t.id); }
  }
  // §5.2 asks for 3-6, and 185 curated entries carry one or two. Those are not
  // wrong, just short: the editorial picks stay first and in order, and the
  // ranker fills to three. An uncurated tile starts from nothing and fills to
  // five.
  const want = out.length > 0 ? 3 : 5;
  if (out.length >= want) return out;
  const pool = tools.filter((t) => t.group === tool.group && !seen.has(t.id));
  const { tokens } = normalizeQuery(tool.name);
  for (const r of tokens.length ? rankTools(tokens, pool, [], { limit: want }) : []) {
    if (out.length >= want) break;
    if (!seen.has(r.tool.id)) { out.push(r.tool); seen.add(r.tool.id); }
  }
  for (const t of pool) {
    if (out.length >= want) break;
    if (!seen.has(t.id)) { out.push(t); seen.add(t.id); }
  }
  return out;
}

// Per-tile lists answer "what else should this reader see"; they say nothing
// about "who sends a reader HERE". Ranking every tile against its siblings left
// 269 of the 1,804 tiles receiving no related link from any tile page, while
// `square-footage` received 30 -- a tile nobody links to is reachable only from
// its group hub and the search box.
//
// This pass runs once over the whole catalog: it builds every tile's list, then
// for each tile that received nothing, appends it to the list of the one group
// sibling that ranks it highest and still has room under spec-v13 §9.1's cap of
// six. That is the same ranker the fallback uses, read in the other direction,
// so the host page gains a link a reader of that page would plausibly want:
// "Combustion Air" picks up "Max Appliance Input from Room Volume".
//
// Curated entries are never displaced -- the adopted tile is appended after
// everything already in the list. Orphans are processed in TOOLS order and the
// ranker settles ties alphabetically, so the graph is deterministic.
//
// 293 of the 294 find a host. `historical-pricing` cannot: it is the only tile
// in group Q, and a related link crossing groups would point a reader out of
// the trade they are working in.
export function relatedGraph(tools, related) {
  const lists = new Map(tools.map((t) => [t.id, relatedTiles(t, tools, related)]));
  const inbound = new Map(tools.map((t) => [t.id, 0]));
  for (const list of lists.values()) {
    for (const r of list) inbound.set(r.id, (inbound.get(r.id) || 0) + 1);
  }
  for (const tool of tools) {
    if (inbound.get(tool.id) > 0) continue;
    const pool = tools.filter((t) => (
      t.group === tool.group &&
      t.id !== tool.id &&
      lists.get(t.id).length < RELATED_CAP &&
      !lists.get(t.id).some((x) => x.id === tool.id)
    ));
    if (!pool.length) continue;
    const { tokens } = normalizeQuery(tool.name);
    const ranked = tokens.length ? rankTools(tokens, pool, [], { limit: 1 }) : [];
    const host = ranked.length ? ranked[0].tool : pool[0];
    lists.get(host.id).push(tool);
    inbound.set(tool.id, 1);
  }
  return lists;
}

// spec-v13 Phase C: JSON-LD structured data block. Returns the
// <script type="application/ld+json"> ... </script> string for a
// tile shell or a group shell. Closed allowlist of schema.org types:
// WebApplication (or WebPage), BreadcrumbList, CollectionPage,
// ItemList. No HowTo in Phase C (HowTo requires per-tile input
// schemas the registry does not yet carry); deferred to a follow-up
// once tile-meta.js carries the per-tile input list. No Review,
// AggregateRating, FAQPage, JobPosting, Recipe, or Course types.
function jsonLdBlock(items) {
  const safe = JSON.stringify(items)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
  return '<script type="application/ld+json">' + safe + '</script>';
}

function tileJsonLd(tool, groupLabel, groupSlug, title, description, canonical) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: tool.name,
      description,
      url: canonical,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any (browser)",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      author: {
        "@type": "Person",
        name: "Clay Good",
        url: "https://claygood.com",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
        { "@type": "ListItem", position: 2, name: groupLabel, item: SITE_URL + "/groups/" + groupSlug + "/" },
        { "@type": "ListItem", position: 3, name: tool.name, item: canonical },
      ],
    },
  ];
}

function groupJsonLd(groupLabel, groupSlug, tilesInGroup, title, description, canonical) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      description,
      url: canonical,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
        { "@type": "ListItem", position: 2, name: groupLabel, item: canonical },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      numberOfItems: tilesInGroup.length,
      itemListElement: tilesInGroup.map((t, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: t.name,
        url: SITE_URL + "/tools/" + t.id + "/",
      })),
    },
  ];
}

function shellHead({ title, description, canonical, ogType, ogImage, robots }) {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; connect-src \'self\'; form-action \'self\'; base-uri \'self\'; object-src \'none\'; worker-src \'self\'">',
    '<meta name="referrer" content="no-referrer">',
    `<meta name="robots" content="${escapeHtml(robots || "index,follow")}">`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<title>${escapeHtml(title)}</title>`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<meta property="og:type" content="${escapeHtml(ogType)}">`,
    `<meta property="og:site_name" content="Rough Logic">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}">` : null,
    `<meta name="twitter:card" content="summary">`,
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    '<meta name="color-scheme" content="dark light">',
    // Two theme-colors, each behind the scheme it belongs to. A shell loads no
    // script, so theme.js never runs here and never rewrites this tag the way
    // it does on the SPA; a single dark value painted the browser chrome black
    // above a page that, since the prefers-color-scheme block landed, renders
    // white for a reader whose system asks for light.
    '<meta name="theme-color" content="#0a0a0a" media="(prefers-color-scheme: dark)">',
    '<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">',
  ].filter(Boolean).join("\n");
}

function shellStylesAndIcons(depth) {
  // depth = number of "../" segments to walk up to dist root.
  // A number is a depth below dist root; a string is used verbatim, which is
  // how 404.html gets ROOT-ABSOLUTE paths -- Cloudflare Pages serves that one
  // document at whatever URL was missed, so a relative "styles.css" would
  // resolve under the bad path and 404 alongside it.
  const prefix = typeof depth === "string" ? depth : "../".repeat(depth);
  return [
    `<link rel="stylesheet" href="${prefix}styles.css">`,
    `<link rel="icon" type="image/svg+xml" href="${prefix}favicon.svg">`,
  ].join("\n");
}

function shellHeader(depth) {
  // A number is a depth below dist root; a string is used verbatim, which is
  // how 404.html gets ROOT-ABSOLUTE paths -- Cloudflare Pages serves that one
  // document at whatever URL was missed, so a relative "styles.css" would
  // resolve under the bad path and 404 alongside it.
  const prefix = typeof depth === "string" ? depth : "../".repeat(depth);
  return [
    '<header class="site-header" role="banner">',
    '  <div class="header-inner">',
    `    <a class="brand" href="${prefix}" aria-label="Rough Logic home">`,
    '      <span class="wordmark">roughlogic</span>',
    '      <span class="tagline">tools for the trades</span>',
    '    </a>',
    '  </div>',
    '</header>',
  ].join("\n");
}

function shellFooter(depth = 2) {
  // A number is a depth below dist root; a string is used verbatim, which is
  // how 404.html gets ROOT-ABSOLUTE paths -- Cloudflare Pages serves that one
  // document at whatever URL was missed, so a relative "styles.css" would
  // resolve under the bad path and 404 alongside it.
  const prefix = typeof depth === "string" ? depth : "../".repeat(depth);
  return [
    '<footer class="site-footer" role="contentinfo">',
    '  <div class="footer-badges">',
    // spec-v1345: the escape hatch for the reader who cannot name what they
    // need. One click away on every page, never on the path of the reader who
    // types. It is also the internal-linking hub these 1,709 pre-rendered
    // pages never had -- /tools/ was a 404 until this spec.
    `    <a class="footer-badge" href="${prefix}tools/" aria-label="Browse all calculators">`,
    '      <span>All calculators</span>',
    '    </a>',
    // spec-v1967: the corrections log, one click from every page.
    `    <a class="footer-badge" href="${prefix}errata/">`,
    '      <span>Corrections log</span>',
    '    </a>',
    '    <a class="footer-badge" href="https://claygood.com" rel="noopener">',
    '      <span>Made with </span>',
    '      <span class="footer-badge-heart" aria-hidden="true">&#9829;</span>',
    '      <span> by Clay Good</span>',
    '    </a>',
    '    <a class="footer-badge" href="https://github.com/clay-good/roughlogic.com" rel="noopener">',
    '      <span>GitHub</span>',
    '    </a>',
    '  </div>',
    '  <p class="shell-disclaimer">This site is a math aid, not a code authority. The Authority Having Jurisdiction governs all installations and inspections. Where a tile concerns a regulated profession, the licensed professional governs the decision.</p>',
    '</footer>',
  ].join("\n");
}

function tileShell(tool, tools, groupNames, relatedByTile, examples, labels, outLabels, outDisplays, outUnits, outBools, refContent, checked, outPrinted = null) {
  const professionNoun = PROFESSION_NOUN[tool.trades[0]] || "Trades";
  const groupLabel = groupNames[tool.group] || tool.group;
  const groupSlug = GROUP_SLUG[tool.group] || tool.group.toLowerCase();
  const title = buildTitle(tool, professionNoun, 70);
  const description = metaDescription(tool, professionNoun);
  const canonical = `${SITE_URL}/tools/${tool.id}/`;
  const related = relatedByTile.get(tool.id) || [];
  // spec-v45: the cited formula + source-stamp, prerendered into the static
  // shell so the reference content crawlers index is the actual math, not just
  // the tile name. Every tile has a CITATIONS entry (the v19/v22 coverage gate).
  const citation = CITATIONS[tool.id] || null;
  const head = shellHead({
    title,
    description,
    canonical,
    ogType: "website",
  });
  const styles = shellStylesAndIcons(2);
  const jsonld = jsonLdBlock(tileJsonLd(tool, groupLabel, groupSlug, title, description, canonical));
  const header = shellHeader(2);
  const footer = shellFooter();
  const relatedItems = related.map((r) => (
    `      <li><a href="../${escapeHtml(r.id)}/">${escapeHtml(r.name)}</a></li>`
  )).join("\n");
  // The verified worked example: the exact inputs a reader types and the
  // exact answer they get back. Same numbers the "Test with example" button
  // loads in the live calculator, so the static page and the tool agree.
  // Everything after the opening sentence. Kept on the page (it is real
  // reference content, and crawlers should still see it) but moved below the
  // worked example, so the reader gets the point and the Run button first.
  const detail = restOfDescription(tool.desc);
  const example = (examples && examples.get(tool.id)) || null;
  const inputRows = example ? exampleRows(example.inputs, labels) : "";
  // The field names `run_calculator` accepts and the result keys it returns,
  // for the rows that now print a plain-language name instead. One line, inside
  // the collapsed proof.
  // Every field name the example exercises, on one quiet line inside the
  // collapsed proof. This used to list only the CAPTIONED keys, on the theory
  // that an uncaptioned row already printed its own key. It no longer does --
  // an uncaptioned row prints the key read back as English -- so listing only
  // the captioned ones would drop `tank_volume_gal` off the page entirely and
  // leave an agent nothing to call the tile with.
  const namedKeys = example
    ? [...Object.keys(example.inputs || {}), ...Object.keys(example.outputs || {})]
        .filter((k, i, all) => all.indexOf(k) === i)
        .filter((k) => exampleValue((example.inputs || {})[k] ?? (example.outputs || {})[k]) !== "")
    : [];
  const outputRows = example ? exampleRows(example.outputs, outLabels, outDisplays, outUnits, outBools, booleanKeys.get(tool.id), true, outPrinted) : "";
  const assumptionRows = (citation && Array.isArray(citation.assumptions) ? citation.assumptions : [])
    .map((a) => `      <li><span>${escapeHtml(a.name)}</span> <b>${escapeHtml(a.value)}</b><small>${escapeHtml(a.source)}</small></li>`)
    .join("\n");
  const body = [
    '<body class="shell-page">',
    header,
    '<main id="main" class="shell-main">',
    '  <nav class="shell-breadcrumb" aria-label="Breadcrumb">',
    '    <ol>',
    '      <li><a href="../../">Home</a></li>',
    `      <li><a href="../../groups/${escapeHtml(groupSlug)}/">${escapeHtml(groupLabel)}</a></li>`,
    `      <li aria-current="page">${escapeHtml(tool.name)}</li>`,
    '    </ol>',
    '  </nav>',
    ...(alsoInLine(tool.id) ? [alsoInLine(tool.id)] : []),
    `  <h1 class="shell-h1">${escapeHtml(tool.name)}</h1>`,
    `  <p class="shell-lead">${escapeHtml(leadSentence(tool.desc))}</p>`,
    '  <p class="shell-run">',
    // `?example=1` makes renderToolView load the same worked example this page
    // prints, so a reader who just read "awg 12 -> 24.4 A" lands on a
    // calculator already showing it, ready to be edited. Tiles with no example
    // button ignore the param.
    // 17 tiles are reference pages with nothing to enter (LOTO steps, water-loss
    // classes). "Run the calculator" promises them a calculator; say what they
    // actually get.
    `    <a class="shell-run-link" href="../../#${escapeHtml(tool.id)}${example ? "?example=1" : ""}">${inputRows ? "Run the calculator" : "Open the reference"}</a>`,
    '  </p>',
    inputRows ? [
      '  <section class="shell-section" aria-label="Example">',
      '    <h2>Example</h2>',
      '    <p class="shell-io-label">You enter</p>',
      '    <ul class="shell-io">',
      inputRows,
      '    </ul>',
      outputRows ? '    <p class="shell-io-label">You get</p>' : '',
      outputRows ? '    <ul class="shell-io">' : '',
      outputRows,
      outputRows ? '    </ul>' : '',
      (checked && checked.get(tool.id)) ? `    <p class="shell-checked">${escapeHtml(checked.get(tool.id))}</p>` : '',
      '  </section>',
    ].filter(Boolean).join("\n") : '',
    (!inputRows && refContent) ? [
      '  <section class="shell-section" aria-label="Reference">',
      '    <h2>Reference</h2>',
      refContent,
      (checked && checked.get(tool.id)) ? `    <p class="shell-checked">${escapeHtml(checked.get(tool.id))}</p>` : '',
      '  </section>',
    ].filter(Boolean).join("\n") : '',
    // ONE disclosure holds everything the reader may want after the answer:
    // the scope prose, the formula, the source lines, the API field names, and
    // the assumptions. It used to be two adjacent <details> -- "More about
    // this calculator" and the proof -- which put the same reference material
    // behind two clicks in two places on 1,430 of 1,709 pages, and made the
    // reader guess which one held the sentence they wanted. One block, one
    // click, one place. The visible page stays title, one line, Run, example.
    (detail || citation) ? [
      '  <details class="shell-proof" aria-label="Details, formula, and sources">',
      '    <summary>Details, formula, and sources</summary>',
      detail ? `    <p class="shell-detail"><span class="shell-proof-label">Scope</span>${escapeHtml(detail)}</p>` : '',
      citation ? `    <p class="shell-formula"><span class="shell-proof-label">Formula or table</span>${linkedCitationHtml(citation.formula)}</p>` : '',
      citation ? `    <p class="shell-source"><span class="shell-proof-label">Source and edition</span>${linkedCitationHtml(citation.edition)}</p>` : '',
      citation && citation.freeAccess ? `    <p class="shell-source"><span class="shell-proof-label">Free access</span>${linkedCitationHtml(citation.freeAccess)}</p>` : '',
      citation && citation.governance ? `    <p class="shell-source"><span class="shell-proof-label">What governs</span>${linkedCitationHtml(citation.governance)}</p>` : '',
      namedKeys.length ? `    <p class="shell-source"><span class="shell-proof-label">API field names</span>${namedKeys.map((k) => `<code>${escapeHtml(k)}</code>`).join(", ")}</p>` : '',
      assumptionRows ? '    <ul class="shell-io shell-assume">' : '',
      assumptionRows,
      assumptionRows ? '    </ul>' : '',
      '  </details>',
    ].filter(Boolean).join("\n") : '',
    // The proof has to print in full: a sheet of paper has no disclosure to
    // click, and the formula and its authority are the reference content the
    // page exists to carry. styles.css tried to do that by making the closed
    // <details> render in print media -- which works in Chromium and in NO
    // other engine. Measured 2026-08-31: printing a tile shell in WebKit drops
    // the formula and every source line. The SPA papers over this by setting
    // `open` on beforeprint; a shell runs zero JavaScript and cannot.
    //
    // So print from a copy instead. The <details> is hidden in print media and
    // this block takes its place, on every engine and with no script. It is
    // display:none on screen and aria-hidden, so a screen reader is not read
    // the same paragraphs twice, and the <details> count the one-disclosure
    // gate pins is unchanged -- this is a <div>.
    (detail || citation) ? [
      '  <div class="shell-print-proof" aria-hidden="true">',
      '    <p class="shell-print-proof-title">Details, formula, and sources</p>',
      detail ? `    <p class="shell-detail"><span class="shell-proof-label">Scope</span>${escapeHtml(detail)}</p>` : '',
      citation ? `    <p class="shell-formula"><span class="shell-proof-label">Formula or table</span>${escapeHtml(citation.formula)}</p>` : '',
      citation ? `    <p class="shell-source"><span class="shell-proof-label">Source and edition</span>${escapeHtml(citation.edition)}</p>` : '',
      citation && citation.freeAccess ? `    <p class="shell-source"><span class="shell-proof-label">Free access</span>${escapeHtml(citation.freeAccess)}</p>` : '',
      citation && citation.governance ? `    <p class="shell-source"><span class="shell-proof-label">What governs</span>${escapeHtml(citation.governance)}</p>` : '',
      assumptionRows ? '    <ul class="shell-io shell-assume">' : '',
      assumptionRows,
      assumptionRows ? '    </ul>' : '',
      '  </div>',
    ].filter(Boolean).join("\n") : '',
    relatedItems ? [
      '  <section class="shell-section" aria-label="Related tools">',
      '    <h2>Related tools</h2>',
      '    <ul class="shell-related">',
      relatedItems,
      '    </ul>',
      '  </section>',
    ].join("\n") : '',
    '</main>',
    footer,
    '</body>',
    '</html>',
    '',
  ].filter(Boolean).join("\n");
  return [head, styles, jsonld, '</head>', body].join("\n");
}

// The one line under a group hub's <h1>.
//
// It used to name the group again -- "Electrical" as the heading, then "206
// calculators for electrical" directly beneath it -- which said the same word
// twice and read badly for every label that is not an adjective ("135
// calculators for mechanic - auto, marine, aviation"). The heading, the title,
// the breadcrumb and the meta description all still carry the name, so the
// lead just counts what is on the page.
//
// Both clauses have to agree with the count: the one-tile group read "1
// calculator ... Every one runs in your browser."
export function groupLead(count) {
  const what = count === 1 ? "calculator. It runs" : "calculators. Every one runs";
  return `${count} ${what} in your browser. Free, no account.`;
}

// A catalog count runs to four digits, and the site writes those with a
// thousands separator everywhere a person reads one -- the home page's own
// description says "1,804 free calculators". The generated pages did not: the
// catalog hub's <title>, h1, description, og/twitter and JSON-LD all said
// "1804", as did the 404 page. Same number, two spellings, on the two pages a
// reader is most likely to land on cold.
function commaNumber(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function groupShell(group, tools, groupNames) {
  const groupLabel = groupNames[group] || group;
  const groupSlug = GROUP_SLUG[group] || group.toLowerCase();
  const tilesInGroup = tools.filter((t) => t.group === group);
  if (tilesInGroup.length === 0) return null;
  const title = `${groupLabel} Calculators - Rough Logic`;
  const sample = tilesInGroup.slice(0, 3).map((t) => t.name).join(", ");
  const groupHead = `Calculators and reference tools for ${groupLabel.toLowerCase()}: ${sample}, and more.`;
  const groupTail = "Free, client-side, ad-free, account-free reference for the trades and adjacent professions.";
  // Cap against the escaped length (check-shells reads the escaped <meta
  // content>), mirroring metaDescription and buildTitle: a sample tile name
  // with an apostrophe or ampersand escapes to more bytes than its raw form,
  // so a raw-length cap can let the rendered description slip past 220. As on
  // a tile page, the tail is dropped whole rather than clipped, so the hub
  // never advertises itself with half a sentence.
  let description = groupHead + " " + groupTail;
  if (escapeHtml(description).length > DESCRIPTION_CAP) {
    description = escapeHtml(groupHead).length <= DESCRIPTION_CAP ? groupHead : capDescription(groupHead);
  }
  const canonical = `${SITE_URL}/groups/${groupSlug}/`;
  const head = shellHead({
    title,
    description,
    canonical,
    ogType: "website",
  });
  const styles = shellStylesAndIcons(2);
  const jsonld = jsonLdBlock(groupJsonLd(groupLabel, groupSlug, tilesInGroup, title, description, canonical));
  const header = shellHeader(2);
  const footer = shellFooter();
  const items = tilesInGroup.map((t) => (
    `      <li><a href="../../tools/${escapeHtml(t.id)}/">${escapeHtml(t.name)}</a><span class="shell-related-desc"> - ${escapeHtml(rowSummary(t.desc))}</span></li>`
  )).join("\n");
  const siblingHubs = [...new Set(tools.map((t) => t.group))]
    .filter((g) => g !== group)
    .sort()
    .map((g) => {
      const slug = GROUP_SLUG[g] || g.toLowerCase();
      const label = groupNames[g] || ("Group " + g);
      const n = tools.filter((t) => t.group === g).length;
      return `      <li><a href="../${escapeHtml(slug)}/">${escapeHtml(label)}</a><span class="shell-related-desc"> - ${n} calculators</span></li>`;
    })
    .join("\n");
  const body = [
    '<body class="shell-page">',
    header,
    '<main id="main" class="shell-main">',
    '  <nav class="shell-breadcrumb" aria-label="Breadcrumb">',
    '    <ol>',
    '      <li><a href="../../">Home</a></li>',
    `      <li aria-current="page">${escapeHtml(groupLabel)}</li>`,
    '    </ol>',
    '  </nav>',
    `  <h1 class="shell-h1">${escapeHtml(groupLabel)}</h1>`,
    `  <p class="shell-lead">${escapeHtml(groupLead(tilesInGroup.length))}</p>`,
    // This link read "Open the live group view" and pointed at
    // `../../#group=<letter>` until 2026-09-02. The SPA has no group route --
    // parseHashRoute knows `#`, `#home` and `#<tile-id>`, and everything else
    // falls through to the home view -- so the primary call to action on all
    // 21 hubs, which are the site's top organic landing pages, dropped the
    // reader on the generic home page with an inert hash in the URL bar. The
    // group view it named was retired with the home tile grid in the
    // search-first refactor; the link outlived it.
    //
    // Not rebuilt: a filtered list inside the SPA is what THIS page already
    // is, statically and crawlably. So the link says what the app actually
    // does with a catalog this size, and goes where that happens.
    `  <p class="shell-run"><a class="shell-run-link" href="../../">Search all ${commaNumber(tools.length)} calculators</a></p>`,
    '  <section class="shell-section" aria-label="Tools in this group">',
    '    <h2>Tools in this group</h2>',
    '    <ul class="shell-related shell-tile-list">',
    items,
    '    </ul>',
    '  </section>',
    // The hubs used to cross-link only by SPA hash -- `../../#group=E`, which
    // is a fragment, not a crawlable URL. scope-one-box.md records the
    // consequence as a measured fact: hub-to-hub link equity does not flow, and
    // each hub is reachable only from its own tiles, the home nav and the
    // sitemap. /groups/construction/ is the site's top organic landing page, so
    // the fix is the charter's safe half -- addition. Every hub now links every
    // other hub as a real URL, with its live count.
    '  <section class="shell-section" aria-label="Other trades">',
    '    <h2>Other trades</h2>',
    '    <ul class="shell-related shell-tile-list">',
    siblingHubs,
    '    </ul>',
    '  </section>',
    '</main>',
    footer,
    '</body>',
    '</html>',
    '',
  ].join("\n");
  return [head, styles, jsonld, '</head>', body].join("\n");
}

// spec-v1345: the catalog page at /tools/.
//
// The home page takes a question and does not offer a menu, which is right for
// the reader who knows what they need. It is not right for the one who does
// not: search only works if you can name the thing. And a catalog of 1,709
// with no way to see the catalog reads as a site hiding its inventory.
//
// It is also the internal-linking hub this site never had. /tools/<id>/ has
// existed only in the sitemap and in whatever "Related tools" picked, and
// /tools/ itself was a 404 sitting directly above 1,709 pre-rendered pages.
//
// Grouped by the catalog's own 21 trade groups rather than A-Z, because a flat
// list of 1,709 names is not browsable -- the groups let a reader find the
// neighbourhood before the name. It also mirrors what already ranks:
// /groups/construction/ is the top organic landing page, so category-first is
// the shape this audience already uses.
//
// EACH GROUP HEADING LINKS ITS HUB as a real crawlable URL. The hubs
// cross-link each other only by SPA hash (`../../#group=E`), which is a
// fragment and not a URL, so this page is the first thing on the site to pass
// real link equity between them.
//
// Every count is computed from the live TOOLS array, so nothing here can drift
// the way a hand-typed count does and no check-readme-counts surface is needed.
// dist/404.html. Cloudflare Pages serves this document, with a 404 status, for
// any path that matches no file -- a retired tile id, a mistyped URL, a stale
// external link into a catalog that has renumbered twice. Until 2026-08-31 the
// site shipped none, so those readers got the platform's default: no wordmark,
// no search, no way back into 1,804 calculators.
//
// Every path on this page is ROOT-ABSOLUTE. The document is served AT THE
// MISSED URL, so a relative "styles.css" would resolve to
// /tools/typo/styles.css and 404 alongside it -- the same trap that made the
// offline navigation fallback render unstyled.
//
// noindex: a 404 that invites indexing is a 404 in the index.
function notFoundShell(tools, groupNames) {
  const order = [...new Set(tools.map((t) => t.group))].sort();
  const labelFor = (g) => groupNames[g] || ("Group " + g);
  const title = "Page not found - Rough Logic";
  const description =
    "That page is not here. Every one of the " + commaNumber(tools.length) +
    " free trade calculators on Rough Logic is one link away.";
  const head = shellHead({
    title,
    description,
    canonical: SITE_URL + "/",
    ogType: "website",
    robots: "noindex,follow",
  });
  // A WebPage item, because every shell carries structured data and the gate
  // that checks it is shared. Nothing here invites indexing: the robots meta
  // above says noindex, and the canonical points at the home page.
  const jsonld = jsonLdBlock([
    { "@context": "https://schema.org", "@type": "WebPage", name: title, description, url: SITE_URL + "/" },
  ]);
  const body = [
    '<body class="shell-page">',
    shellHeader("/"),
    '<main id="main" class="shell-main">',
    '  <h1 class="shell-h1">Page not found</h1>',
    `  <p class="shell-lead">That page is not here. Every one of the ${commaNumber(tools.length)} calculators is one link away.</p>`,
    '  <p class="shell-run">',
    '    <a class="shell-run-link" href="/tools/">Browse all calculators</a>',
    '  </p>',
    // A reader who knows what they want should not have to scan 2,000 names.
    // The home page reads no query parameter that could pre-fill its search
    // (routing.js reads only the hash, and a hash it cannot route is an inert
    // one check-shells refuses), so this is a plain link to the page whose
    // first control IS the search box. A link, not a form: a shell runs no
    // script, and a GET form would carry a parameter nothing reads.
    '  <p class="shell-run">',
    '    <a class="shell-run-link" href="/">Search the calculators</a>',
    '  </p>',
    '  <section class="shell-section" aria-label="Trades">',
    '    <h2>Or start with a trade</h2>',
    '    <ul class="shell-related shell-tile-list">',
    order.map((g) => {
      const slug = GROUP_SLUG[g] || g.toLowerCase();
      const n = tools.filter((t) => t.group === g).length;
      return `      <li><a href="/groups/${escapeHtml(slug)}/">${escapeHtml(labelFor(g))}</a><span class="shell-related-desc"> - ${n} calculators</span></li>`;
    }).join("\n"),
    '    </ul>',
    '  </section>',
    '</main>',
    shellFooter("/"),
    '</body>',
    '</html>',
    '',
  ].join("\n");
  return [head, shellStylesAndIcons("/"), jsonld, '</head>', body].join("\n");
}

function toolsIndexShell(tools, groupNames) {
  const canonical = SITE_URL + "/tools/";
  const byGroup = new Map();
  for (const t of tools) {
    if (!byGroup.has(t.group)) byGroup.set(t.group, []);
    byGroup.get(t.group).push(t);
  }
  // Sorted by group letter, which is the order the site already presents its
  // trades in. A group present in TOOLS but missing from GROUP_NAMES still
  // renders, under "Group <letter>", so a new trade appears on this page
  // rather than vanishing from it.
  const order = [...byGroup.keys()].sort();

  const labelFor = (g) => groupNames[g] || ("Group " + g);

  const jump = order.map((g) => {
    const slug = GROUP_SLUG[g] || g.toLowerCase();
    return `      <li><a href="#g-${escapeHtml(slug)}">${escapeHtml(labelFor(g))}</a></li>`;
  }).join("\n");

  const sections = order.map((g) => {
    const slug = GROUP_SLUG[g] || g.toLowerCase();
    const rows = byGroup.get(g).slice().sort((a, b) => a.name.localeCompare(b.name));
    return [
      `  <section class="ti-group" aria-labelledby="g-${escapeHtml(slug)}">`,
      `    <h2 id="g-${escapeHtml(slug)}">`,
      `      <a class="ti-hub" href="../groups/${escapeHtml(slug)}/">${escapeHtml(labelFor(g))}</a>`,
      `      <span class="ti-count">${rows.length}</span>`,
      '    </h2>',
      '    <ul class="ti-list">',
      rows.map((t) => `      <li><a href="${escapeHtml(t.id)}/">${escapeHtml(t.name)}</a></li>`).join("\n"),
      '    </ul>',
      '  </section>',
    ].join("\n");
  }).join("\n");

  const title = "All " + commaNumber(tools.length) + " Calculators - Rough Logic";
  const description =
    "Every one of the " + commaNumber(tools.length) + " free trade calculators on Rough Logic, grouped by trade. " +
    "Runs in your browser. No signup, no ads, no tracking, no AI.";

  const jsonld = jsonLdBlock([
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      description,
      url: canonical,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
        { "@type": "ListItem", position: 2, name: "All calculators", item: canonical },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      numberOfItems: order.length,
      itemListElement: order.map((g, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: labelFor(g),
        url: SITE_URL + "/groups/" + (GROUP_SLUG[g] || g.toLowerCase()) + "/",
      })),
    },
  ]);

  const head = shellHead({ title, description, canonical, ogType: "website" });
  const styles = shellStylesAndIcons(1);
  const body = [
    // `shell-page` is load-bearing: 40 rules in styles.css are scoped to it,
    // including the container width and the CTA treatment. Without it this
    // page renders as unstyled prose that merely looks close.
    '<body class="shell-page">',
    shellHeader(1),
    '<main class="shell-main tools-index">',
    `  <h1 class="shell-h1">All ${commaNumber(tools.length)} calculators</h1>`,
    '  <p class="shell-lede">Every calculator on Rough Logic, grouped by trade. If you already know what you need, asking is faster.</p>',
    '  <p class="ti-cta"><a class="shell-run-link" href="../">Ask for it instead</a></p>',
    // spec-v1926: curated cross-group collections, above the trade list.
    ...(COLLECTIONS.length ? ['  <p class="ti-collections">Collections: ' + COLLECTIONS.map((c) =>
      `<a href="../collections/${escapeHtml(c.slug)}/">${escapeHtml(c.title)}</a>`).join(", ") + '</p>'] : []),
    '  <nav class="ti-jump" aria-label="Jump to a trade">',
    '    <ul>',
    jump,
    '    </ul>',
    '  </nav>',
    sections,
    '</main>',
    shellFooter(1),
    '</body>',
    '</html>',
    '',
  ].join("\n");
  return [head, styles, jsonld, '</head>', body].join("\n");
}

// spec-v1926: the one-line "Also in" link on a tile shell that a collection
// lists. Empty (and so filtered out of the page) for every other tile, which
// keeps non-member shells byte-identical.
function alsoInLine(id) {
  const cs = collectionsByTile.get(id);
  if (!cs || !cs.length) return "";
  return '  <p class="shell-also-in">Also in: ' + cs.map((c) =>
    `<a href="../../collections/${escapeHtml(c.slug)}/">${escapeHtml(c.title)}</a>`).join(", ") + '</p>';
}

// spec-v1926: a curated collection at /collections/<slug>/ -- tiles from many
// trade groups, hand-ordered in sections by the order the work happens. Each
// row carries its group as a label, so a reader sees that the shoring tile is a
// construction tile. An id that has not landed is OMITTED (and logged by the
// caller), never linked to a 404.
export function collectionShell(collection, tools, groupNames) {
  const byId = new Map(tools.map((t) => [t.id, t]));
  const canonical = `${SITE_URL}/collections/${collection.slug}/`;
  const sections = collection.sections
    .map((s) => ({ heading: s.heading, tiles: s.ids.map((id) => byId.get(id)).filter(Boolean) }))
    .filter((s) => s.tiles.length > 0);
  const count = sections.reduce((n, s) => n + s.tiles.length, 0);
  const title = `${collection.title}: ${count} Calculators - Rough Logic`;
  let description = `${collection.title}: ${count} free calculators from every trade, in the order the work happens -- ` +
    sections.map((s) => s.heading.toLowerCase()).slice(0, 3).join(", ") + ", and more.";
  if (escapeHtml(description).length > DESCRIPTION_CAP) description = capDescription(description);
  const labelFor = (g) => groupNames[g] || ("Group " + g);
  const sectionId = (i) => "c-" + (i + 1);
  const jsonld = jsonLdBlock([
    { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url: canonical },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
        { "@type": "ListItem", position: 2, name: "All calculators", item: SITE_URL + "/tools/" },
        { "@type": "ListItem", position: 3, name: collection.title, item: canonical },
      ],
    },
    ...sections.map((s) => ({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: s.heading,
      numberOfItems: s.tiles.length,
      itemListElement: s.tiles.map((t, i) => ({
        "@type": "ListItem", position: i + 1, name: t.name, url: `${SITE_URL}/tools/${t.id}/`,
      })),
    })),
  ]);
  const head = shellHead({ title, description, canonical, ogType: "website" });
  const styles = shellStylesAndIcons(2);
  const jump = sections.map((s, i) =>
    `      <li><a href="#${sectionId(i)}">${escapeHtml(s.heading)}</a></li>`).join("\n");
  const blocks = sections.map((s, i) => [
    `  <section class="shell-section" aria-labelledby="${sectionId(i)}">`,
    `    <h2 id="${sectionId(i)}">${escapeHtml(s.heading)}</h2>`,
    '    <ul class="shell-related shell-tile-list">',
    s.tiles.map((t) => (
      `      <li><a href="../../tools/${escapeHtml(t.id)}/">${escapeHtml(t.name)}</a>` +
      ` <span class="shell-group-tag">${escapeHtml(labelFor(t.group))}</span>` +
      `<span class="shell-related-desc"> - ${escapeHtml(rowSummary(t.desc))}</span></li>`
    )).join("\n"),
    '    </ul>',
    '  </section>',
  ].join("\n")).join("\n");
  const body = [
    '<body class="shell-page">',
    shellHeader(2),
    '<main id="main" class="shell-main">',
    '  <nav class="shell-breadcrumb" aria-label="Breadcrumb">',
    '    <ol>',
    '      <li><a href="../../">Home</a></li>',
    '      <li><a href="../../tools/">All calculators</a></li>',
    `      <li aria-current="page">${escapeHtml(collection.title)}</li>`,
    '    </ol>',
    '  </nav>',
    `  <h1 class="shell-h1">${escapeHtml(collection.title)}</h1>`,
    `  <p class="shell-lead">${escapeHtml(collection.lead)}</p>`,
    `  <p class="shell-run"><a class="shell-run-link" href="../../">Search all ${commaNumber(tools.length)} calculators</a></p>`,
    '  <nav class="ti-jump" aria-label="Jump to a section">',
    '    <ul>',
    jump,
    '    </ul>',
    '  </nav>',
    blocks,
    '</main>',
    shellFooter(),
    '</body>',
    '</html>',
    '',
  ].join("\n");
  return [head, styles, jsonld, '</head>', body].join("\n");
}

// spec-v1967 (spec-v106 pillar 6): the corrections log. An entry is a bullet
// under a `### Fixed` heading in CHANGELOG.md that names at least one live
// calculator id in backticks -- a mechanical rule, so the log never judges which
// fixes matter. It is deliberately described as "fixes that name a calculator",
// not "corrections to that calculator": a bullet can name a tile it checked and
// found right, or fix a search or page behaviour around it, and the CHANGELOG
// does not record which tiles a fix changed. So no per-tile "corrected N times"
// claim is made anywhere; the log says what each entry NAMES.
// Entries are numbered from the OLDEST, so a new correction takes the next
// number and every existing #fix-N anchor stays put; they are listed newest
// first, the CHANGELOG's own order. A heading's date, where it has one, is the
// entry's date; "Unreleased" entries carry none, and none is invented.
export function parseCorrections(changelog, liveIds) {
  const live = liveIds instanceof Set ? liveIds : new Set(liveIds);
  const found = [];
  let ver = null, date = null, inFixed = false, cur = null;
  const flush = () => { if (cur) { found.push(cur); cur = null; } };
  for (const line of String(changelog).split("\n")) {
    let m;
    if ((m = line.match(/^## (Unreleased|v[\d.]+)(?: - (\d{4}-\d{2}-\d{2}))?/))) { flush(); ver = m[1]; date = m[2] || null; inFixed = false; continue; }
    if ((m = line.match(/^### (\w+)/))) { flush(); inFixed = m[1] === "Fixed"; continue; }
    if (inFixed && line.startsWith("- ")) { flush(); cur = { version: ver, date, text: line.slice(2) }; continue; }
    if (cur && line.startsWith("  ")) { cur.text += " " + line.trim(); continue; }
    if (cur && line.trim() !== "") flush();
  }
  flush();
  const entries = [];
  for (const e of found) {
    const tiles = [...new Set([...e.text.matchAll(/`([a-z0-9-]+)`/g)].map((x) => x[1]).filter((t) => live.has(t)))];
    if (!tiles.length) continue;
    const t = e.text.match(/^\*\*(.+?)\*\*/);
    entries.push({ title: (t ? t[1] : e.text.slice(0, 160)).trim(), tiles, version: e.version, date: e.date });
  }
  // found is newest-first; number from the oldest.
  entries.forEach((e, i) => { e.n = entries.length - i; });
  return entries;
}

// A title keeps its inline `code`; everything is escaped.
function inlineCode(text) {
  return String(text).split(/(`[^`]+`)/).map((part) => /^`[^`]+`$/.test(part)
    ? `<code>${escapeHtml(part.slice(1, -1))}</code>`
    : escapeHtml(part.replace(/\*\*/g, ""))).join("");
}

export function errataShell(entries, tools) {
  const byId = new Map(tools.map((t) => [t.id, t]));
  const canonical = `${SITE_URL}/errata/`;
  const tileCount = new Set(entries.flatMap((e) => e.tiles)).size;
  const title = "Corrections Log - Rough Logic";
  let description = `Every fix in the Rough Logic changelog that names a calculator, newest first: ${commaNumber(entries.length)} entries naming ${commaNumber(tileCount)} calculators, with links to the full write-ups.`;
  if (escapeHtml(description).length > DESCRIPTION_CAP) description = capDescription(description);
  const jsonld = jsonLdBlock([
    { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url: canonical },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
        { "@type": "ListItem", position: 2, name: "Corrections log", item: canonical },
      ],
    },
  ]);
  const head = shellHead({ title, description, canonical, ogType: "website" });
  const styles = shellStylesAndIcons(1);
  const items = entries.map((e) => [
    `      <li id="fix-${e.n}" class="errata-entry">`,
    `        <p class="errata-title"><strong>${inlineCode(e.title)}</strong>${e.date ? ` <span class="errata-date">${escapeHtml(e.date)}</span>` : ""}</p>`,
    `        <p class="errata-tiles">Calculators named: ${e.tiles.map((id) => `<a href="../tools/${escapeHtml(id)}/">${escapeHtml((byId.get(id) || { name: id }).name)}</a>`).join(", ")}</p>`,
    "      </li>",
  ].join("\n")).join("\n");
  const body = [
    '<body class="shell-page">',
    shellHeader(1),
    '<main id="main" class="shell-main">',
    '  <nav class="shell-breadcrumb" aria-label="Breadcrumb">',
    "    <ol>",
    '      <li><a href="../">Home</a></li>',
    '      <li aria-current="page">Corrections log</li>',
    "    </ol>",
    "  </nav>",
    '  <h1 class="shell-h1">Corrections log</h1>',
    `  <p class="shell-lead">Every fix in the changelog that names a calculator, newest first: ${commaNumber(entries.length)} entries naming ${commaNumber(tileCount)} calculators. A wrong number is worth admitting and fixing in the open.</p>`,
    '  <p class="shell-detail">This is the whole record, not a selection. It includes mistakes in a formula, a citation, a label, or in how a page or search behaved. An entry can also name a calculator it checked and found right, so a calculator appearing here is not by itself a sign its answer was wrong. The full write-up of each entry -- what was wrong, how it was fixed, and how the fix was proved -- is in the project\'s <a href="https://github.com/clay-good/roughlogic.com/blob/main/CHANGELOG.md" rel="noopener noreferrer">CHANGELOG</a>, whose history also has the exact date of every change.</p>',
    '  <section class="shell-section" aria-label="Corrections">',
    '    <ol class="errata-list" reversed>',
    items,
    "    </ol>",
    "  </section>",
    "</main>",
    shellFooter(1),
    "</body>",
    "</html>",
    "",
  ].join("\n");
  return [head, styles, jsonld, "</head>", body].join("\n");
}

// The landed subset of each collection, and the ids it had to leave out.
export function landedCollections(collections, tools) {
  const live = new Set(tools.map((t) => t.id));
  return collections.map((c) => ({
    collection: c,
    landed: c.sections.flatMap((s) => s.ids).filter((id) => live.has(id)),
    omitted: c.sections.flatMap((s) => s.ids).filter((id) => !live.has(id)),
  }));
}

// Per-URL <lastmod>. Every URL used to carry the build timestamp, so a crawler
// saw all 1,827 pages claiming to have changed today on every push, next to a
// <changefreq> of `monthly` on the same URL -- a signal a search engine drops
// wholesale once it can see it does not track content. `lastmodFor` reads the
// committed scripts/page-lastmod.json ledger, which records the hash of the bytes
// each URL serves and the date that hash was last stamped, and falls back to
// the build date for a page the ledger has not caught up with yet.
function buildSitemap(tools, groups, builtIso, lastmodByPath) {
  const built = builtIso.slice(0, 10);
  const lastmodFor = (path) => {
    const row = lastmodByPath && lastmodByPath[path];
    return row && row.date ? row.date : built;
  };
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>'];
  lines.push('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  // Home.
  lines.push('  <url>');
  lines.push(`    <loc>${SITE_URL}/</loc>`);
  lines.push(`    <lastmod>${lastmodFor("/")}</lastmod>`);
  lines.push('    <changefreq>weekly</changefreq>');
  lines.push('    <priority>1.0</priority>');
  lines.push('  </url>');
  // Groups.
  for (const g of groups) {
    const slug = GROUP_SLUG[g] || g.toLowerCase();
    lines.push('  <url>');
    lines.push(`    <loc>${SITE_URL}/groups/${slug}/</loc>`);
    lines.push(`    <lastmod>${lastmodFor(`/groups/${slug}/`)}</lastmod>`);
    lines.push('    <changefreq>monthly</changefreq>');
    lines.push('    <priority>0.8</priority>');
    lines.push('  </url>');
  }
  // spec-v1345: the catalog hub.
  lines.push('  <url>');
  lines.push(`    <loc>${SITE_URL}/tools/</loc>`);
  lines.push(`    <lastmod>${lastmodFor("/tools/")}</lastmod>`);
  lines.push('    <changefreq>weekly</changefreq>');
  lines.push('    <priority>0.9</priority>');
  lines.push('  </url>');
  // spec-v1967: the corrections log.
  lines.push('  <url>');
  lines.push(`    <loc>${SITE_URL}/errata/</loc>`);
  lines.push(`    <lastmod>${lastmodFor("/errata/")}</lastmod>`);
  lines.push('    <changefreq>weekly</changefreq>');
  lines.push('    <priority>0.5</priority>');
  lines.push('  </url>');
  // spec-v1926: curated collections.
  for (const c of COLLECTIONS) {
    lines.push('  <url>');
    lines.push(`    <loc>${SITE_URL}/collections/${c.slug}/</loc>`);
    lines.push(`    <lastmod>${lastmodFor(`/collections/${c.slug}/`)}</lastmod>`);
    lines.push('    <changefreq>monthly</changefreq>');
    lines.push('    <priority>0.8</priority>');
    lines.push('  </url>');
  }
  // Tiles.
  for (const t of tools) {
    lines.push('  <url>');
    lines.push(`    <loc>${SITE_URL}/tools/${t.id}/</loc>`);
    lines.push(`    <lastmod>${lastmodFor(`/tools/${t.id}/`)}</lastmod>`);
    lines.push('    <changefreq>monthly</changefreq>');
    lines.push('    <priority>0.7</priority>');
    lines.push('  </url>');
  }
  lines.push('</urlset>');
  lines.push('');
  return lines.join("\n");
}

async function main() {
  if (!existsSync(DIST)) {
    console.error("build-shells: dist/ does not exist. Run `npm run build` first.");
    process.exit(1);
  }
  const tools = await loadTools();
  if (tools.length === 0) {
    console.error("build-shells: could not parse TOOLS from app.js.");
    process.exit(1);
  }
  const groupNames = await loadGroupNames();
  const groups = [...new Set(tools.map((t) => t.group))];

  // spec-v13 Phase E: import the per-tile related-tiles registry from
  // scripts/related-tiles.mjs (the build-time-only home for this map,
  // moved out of tile-meta.js on 2026-05-18 so the runtime tile-meta.js
  // stops growing with the editorial map). When the registry has
  // entries for a tile they win; otherwise build-shells.mjs falls back
  // to "first 5 in same group".
  const relatedMod = await import(resolve(ROOT, "scripts/related-tiles.mjs"));
  const relatedMap = relatedMod.RELATED || {};
  // One pass over the catalog so no tile page ends up with zero inbound links.
  const relatedByTile = relatedGraph(tools, relatedMap);
  const examples = await loadWorkedExamples();
  const checked = await loadCheckedAgainst();
  const errata = parseCorrections(await readFile(resolve(ROOT, "CHANGELOG.md"), "utf8"), new Set(tools.map((t) => t.id)));
  // The field labels the browser prints above each input, resolved through the
  // same MCP catalog layer the agent surface reads, so the label on a shell and
  // the label in the calculator can never drift. ~140 ms for the whole catalog.
  const catalog = await import(resolve(ROOT, "mcp/catalog.mjs"));
  const { inputLabels, outputLabels, outputDisplays, outputUnits } = catalog;
  formatWithUnit = catalog.formatWithUnit;
  withoutRepeat = catalog.withoutRepeat;
  outputBooleans = catalog.outputBooleans;

  // spec-v1926: which landed tiles each collection lists; an unlanded id is
  // omitted from the page and logged, so a partly landed collection reads as
  // partly landed rather than linking a 404.
  const collections = landedCollections(COLLECTIONS, tools);
  collectionsByTile = new Map();
  for (const { collection, landed, omitted } of collections) {
    for (const id of landed) {
      if (!collectionsByTile.has(id)) collectionsByTile.set(id, []);
      collectionsByTile.get(id).push(collection);
    }
    if (omitted.length) console.log(`build-shells: collection ${collection.slug} omits ${omitted.length} unlanded tile(s): ${omitted.join(", ")}`);
  }

  let shellCount = 0;
  // Per-tile shells.
  for (const tool of tools) {
    const labels = await inputLabels(tool.id);
    const outLabels = await outputLabels(tool.id);
    // The exact answer strings the calculator prints for this page's example,
    // so "You get" carries the unit instead of a bare number.
    const ex = examples.get(tool.id);
    const outDisplays = ex ? await outputDisplays(tool.id, ex.inputs) : {};
    const outUnits = outputUnits(tool.id);
    const outBools = outputBooleans(tool.id);
    // A tile with no worked-example inputs is a reference page; its content is
    // whatever it computes on nothing, which is what the agent door returns too.
    let refContent = "";
    if (!examples.get(tool.id) || !Object.keys(examples.get(tool.id).inputs || {}).length) {
      try {
        const ran = await catalog.run({ id: tool.id, inputs: {} });
        refContent = referenceBlock(ran && ran.result);
      } catch {
        refContent = "";
      }
    }
    // The figures the renderer prints for answers on lines that show several.
    // The page's own pinned numbers stand in for the compute's where both
    // exist, so the figure printed is the figure the page has always pinned.
    let outPrinted = null;
    if (ex && ex.outputs && exampleResults.has(tool.id)) {
      const pinned = {};
      for (const [k, v] of Object.entries(ex.outputs)) {
        const raw = (v && typeof v === "object" && !Array.isArray(v) && "value" in v) ? v.value : v;
        if (typeof raw === "number") pinned[k] = raw;
      }
      outPrinted = await printedAnswers(tool.id, { ...exampleResults.get(tool.id), ...pinned }, Object.keys(ex.outputs));
    }
    const html = tileShell(tool, tools, groupNames, relatedByTile, examples, labels, outLabels, outDisplays, outUnits, outBools, refContent, checked, outPrinted);
    const out = resolve(DIST, "tools", tool.id, "index.html");
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, html, "utf8");
    shellCount += 1;
  }
  // Per-group shells.
  let groupCount = 0;
  for (const g of groups) {
    const html = groupShell(g, tools, groupNames);
    if (!html) continue;
    const slug = GROUP_SLUG[g] || g.toLowerCase();
    const out = resolve(DIST, "groups", slug, "index.html");
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, html, "utf8");
    groupCount += 1;
  }

  await writeFile(resolve(DIST, "404.html"), notFoundShell(tools, groupNames), "utf8");

  // spec-v1345: the catalog hub at /tools/index.html.
  const toolsIndexOut = resolve(DIST, "tools", "index.html");
  await mkdir(dirname(toolsIndexOut), { recursive: true });
  await writeFile(toolsIndexOut, toolsIndexShell(tools, groupNames), "utf8");

  // spec-v1926: one page per curated collection.
  for (const { collection } of collections) {
    const out = resolve(DIST, "collections", collection.slug, "index.html");
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, collectionShell(collection, tools, groupNames), "utf8");
  }

  // spec-v1967: the corrections log.
  const errataOut = resolve(DIST, "errata", "index.html");
  await mkdir(dirname(errataOut), { recursive: true });
  await writeFile(errataOut, errataShell(errata, tools), "utf8");

  // Regenerate sitemap.xml at dist/ root from the live TOOLS + groups.
  const stampPath = resolve(DIST, "build-info.json");
  let builtIso = new Date().toISOString();
  if (existsSync(stampPath)) {
    const text = await readFile(stampPath, "utf8");
    try {
      const j = JSON.parse(text);
      if (j && j.built) builtIso = j.built;
    } catch {
      // Fallthrough to now().
    }
  }
  const { pages: lastmodByPath } = await loadLedger();
  const sitemap = buildSitemap(tools, groups, builtIso, lastmodByPath);
  await writeFile(resolve(DIST, "sitemap.xml"), sitemap, "utf8");

  console.log(
    "build-shells: " + shellCount + " tile shells, " +
    groupCount + " group shells, 1 catalog hub, " + COLLECTIONS.length + " collection(s), 1 corrections log, sitemap with " +
    (3 + COLLECTIONS.length + groups.length + tools.length) + " URLs."
  );
}

// Run only when invoked as a script, so a unit test can import humanizeKey
// without kicking off a full shell build.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
