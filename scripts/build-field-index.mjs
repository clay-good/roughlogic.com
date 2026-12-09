#!/usr/bin/env node
// spec-v1339: build the browser-readable field index.
//
// 1,425 of the catalog's 1,804 tiles carry a machine-readable descriptor for
// every input they render -- `render.schema.inputs` on the declarative
// renderers, and the statically-extracted BESPOKE_SCHEMAS for the
// hand-written ones: the key, the human label, the kind, and the select
// options. The other 379 are indexed too, from the captions the calculator
// itself prints (see the note on unlabelled fields below).
//
// The extractor in query-fill.js needs exactly that data to turn a typed
// question into filled inputs for the whole catalog instead of the 49 tiles
// data/search/slots.json covers by hand. It cannot import mcp/catalog.mjs --
// that is a node-only module that lazy-imports every calc-*.js in the repo --
// so this step projects the same descriptors into static JSON.
//
// SHARDED BY GROUP LETTER, reusing the convention data/search/aliases-<g>.json
// already established (spec-v590): the browser knows a tile's group from
// TOOLS before it wants that tile's fields, so it computes the shard name with
// no manifest fetch, and the shards it needs are the ones the service worker
// already pre-caches by the same pattern.
//
// Row shape is short-keyed because it is downloaded, not read:
//   d  the field key -- which in this catalog is ALSO the DOM id, so a filled
//      field and a hash-state param are the same string
//   l  the label lead: the human text with its trailing unit stripped
//   k  the kind: number | select | checkbox | text
//   u  the canonical unit the label declares, omitted when it declares none
//   o  the allowed values, select fields only
//   r  1 when the tile cannot answer without this field (spec-v1342), derived
//      by blanking it and re-running the tile's own worked example
//
// A field with no label is omitted entirely -- matching on a machine key would
// be guessing, and this program refuses rather than guesses.
//
// That once excluded every tile whose inputs come from compute-parameter
// introspection, on the grounds that they carry no human text: the extractor
// would see `area_ft2` and nothing else. They do carry human text. It is the
// caption the calculator prints beside the field on its own page, which the
// static shells already render and `inputLabels` already recovers -- the
// calculator's own words, not a guess at a key.
//
// That population was 379 when this was written and is **79** as of
// 2026-09-02, because renderer-schema coverage grew underneath it (1,725 of
// 1,804 tiles now expose a schema). Of the 79, **38 are indexed** from their
// printed captions and **41 are skipped** -- the input-free reference tiles,
// the list-valued inputs a typed question cannot fill, and the handful whose
// captions `inputLabels` cannot recover at all.
//
// Those last are deliberately left out. `humanizeKey` in key-labels.js would
// happily turn `bend1_deg` into "Bend1 (deg)", and that is good enough to
// PRINT beside an answer -- it is not good enough to MATCH a reader's words
// against, which is the rule three lines up: matching on a machine key is
// guessing, and a wrong prefill is worse than none.
//
// Measured with scripts/measure-query-fill.mjs, re-phrasing every tile's own
// verified example as a question: field recovery 3,301/5,616 -> 4,073/7,101,
// with WRONG values still 0 under the phrasing the site teaches. Under the
// harsher --terse phrasing (values only, no field names) recovery rises
// 1,585 -> 1,894 and wrong values rise 2 -> 8: six same-unit or unitless
// misassignments on newly indexed fields, which a nameless query cannot
// disambiguate (horizontal-curve's radius and PI station are both in ft).
// Accepted deliberately, and the number to watch if this projection changes.
//
// Derived, never authoritative: the renderers remain the single source of
// truth and this file can be regenerated from them at any time.

import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { stampIntegrityAnchor } from "./stamp-integrity-anchor.mjs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = resolve(ROOT, "data", "fields");
const CHECK = process.argv.includes("--check");
const VERBOSE = process.argv.includes("--verbose");

// Per-shard gzip ceiling. A build failure, not a warning: the shards are
// fetched on a phone on a job site. If a group outgrows this, split that
// group's shard rather than raising the number.
const SHARD_GZIP_CAP = 24 * 1024;

// The manifest's edition/asOf stamp. A literal, not `new Date()`: a generated
// file whose contents change with the clock fails its own --check gate the
// next day. Bump it deliberately when the descriptor shape changes.
const EDITION_DATE = "2026-08-20";

const { describe, run, inputLabels, inputDefaults } = await import(resolve(ROOT, "mcp", "catalog.mjs"));
const { TOOLS } = await import(resolve(ROOT, "tools-data.js"));
const { unitFromLabel, labelLead } = await import(resolve(ROOT, "field-units.js"));
const { bucketFor } = await import(resolve(ROOT, "field-bucket.js"));
const { CONDITIONAL_WHEN = {} } = await import(resolve(ROOT, "test/fixtures/conditional-kinds.js"));

const KINDS = new Set(["number", "select", "checkbox", "text", "textarea"]);

// spec-v1342: which fields the tile CANNOT answer without.
//
// The renderers carry no `required` flag, and the obvious proxy -- a field
// with no `default` -- is a guess dressed as data: plenty of fields default to
// 0 precisely because 0 means absent ("Height above insulation (in; 0 = no
// insulation below)"). So it is derived by experiment instead. Every tile has
// a publisher-verified worked example -- check-both-doors.mjs asserts it -- so:
// run the tile on its own example, then blank one field at a time and run it
// again. (This said "the 1,709 tiles" until 2026-11-26, against a live 2,288.)
//
// The test is "can it still ANSWER", not "did the answer change". On ohms-law
// every input changes the answer, because the tile solves for whichever one
// you leave out -- and an ask card that demands the resistance when the reader
// came for the resistance is worse than no card at all.
function cannotAnswer(base, trimmed) {
  if (!trimmed || typeof trimmed !== "object") return true;
  if (trimmed.error) return true;
  if (!base || typeof base !== "object") return false;
  for (const [k, v] of Object.entries(base)) {
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    const t = trimmed[k];
    // The tile stopped producing this number at all.
    if (t === undefined || t === null) return true;
    if (typeof t === "number" && !Number.isFinite(t)) return true;
    // A number the tile HAD, collapsed to zero. Finite, and worthless:
    // voltage-drop with no length answers a confident "0 V drop, 0%", which
    // looks exactly like an answer. That is precisely what the ask card is
    // for, so it counts as not being able to answer. Checked per-output
    // rather than across all of them, because a tile that echoes an input
    // back ("voltage at load") keeps one number non-zero no matter what.
    if (v !== 0 && typeof t === "number" && t === 0) return true;
  }
  return false;
}

async function requiredKeys(id, rows, blank = 0, labels = {}) {
  const out = new Set();
  let example = null;
  try {
    const described = await describe({ id });
    example = described.example && described.example.inputs;
  } catch { return out; }
  if (!example || typeof example !== "object") return out;
  let base;
  try { base = await run({ id, inputs: { ...example } }); } catch { return out; }
  const defaults = blank === null ? await inputDefaults(id) : new Map();
  for (const row of rows) {
    if (!(row.d in example)) continue;
    // An example that passes `R: null` is DECLARING the field absent -- that is
    // how ohms-law says "solve for R". Blanking what was never supplied
    // measures nothing.
    const given = example[row.d];
    if (given === null || given === undefined || given === "") continue;
    // Simulate what the BROWSER sends for an empty box, not what `run()` does
    // for an omitted key. The declarative renderer passes
    // `Number(input.value) || 0`, so an empty numeric field arrives as 0 --
    // it never reaches the compute's own default parameter. Deleting the key
    // instead let asphalt-tonnage fall back to its 145 pcf default and look
    // optional, while the real page showed "Density must be positive."
    const trimmed = { ...example };
    // The door omits an unfilled field whose compute declares a non-null
    // default (mcp/catalog.mjs coerceForCompute), so the null simulation does too.
    if (blank === null && (row.k === "number" || row.k === undefined) && defaults.has(row.d)) delete trimmed[row.d];
    else if (row.k === "number" || row.k === undefined) trimmed[row.d] = blank;
    else if (row.k === "text" || row.k === "textarea") trimmed[row.d] = "";
    else delete trimmed[row.d];
    try {
      const result = await run({ id, inputs: trimmed });
      // A CHECKBOX is exempt from the collapsed-to-zero half of the test. That
      // rule exists because a blank length answering "0 V drop" looks like an
      // answer and is not one -- but switching a boolean off is MEANT to take
      // its quantity to zero, and that zero is the answer. Unticking "primer
      // needed" gives 0 gallons of primer, which is correct and complete;
      // reading it as a failure to answer made the field required, and the
      // agent door then refused "paint for 1200 sq ft of wall with 2 coats"
      // with MISSING_INPUTS asking whether primer was needed. Surfaced the
      // moment checkboxes gained schemas: before that they were unindexed and
      // this never arose.
      // A field whose own label says zero means none ("Monthly addition ($, 0
      // for none)") is answered by zero: the output it feeds going to zero is
      // the answer, as with a checkbox. Compound interest asked "$5,000 at 5%
      // for 10 years" for a monthly addition (2026-12-08).
      // A field labelled "optional", left unfilled at the agent door (the null
      // pass), is answered by any result that is not an error: drainage-invert
      // asked "40 ft of drain at 1/4 in per ft" for a downstream surface
      // elevation (2026-12-08). The browser-zero pass keeps the strict test.
      const label = String(labels[row.d] || "");
      const zeroIsNone = /\b0\s*(?:(?:for|=|if|means)\s*(?:none|no\b|skip\b)|to skip\b)/i.test(label) || (blank === null && /\boptional\b/i.test(label));
      const bad = row.k === "checkbox" || zeroIsNone
        ? (!result.result || typeof result.result !== "object" || Boolean(result.result.error))
        : cannotAnswer(base.result, result.result);
      if (bad) out.add(row.d);
    } catch {
      out.add(row.d);
    }
  }
  return out;
}

// A value a numeric extractor can be trusted to recover from a typed question:
// a number, or a string that is entirely one. A list, a date, a coded token or
// a paragraph is not, however numeric it looks at the front.
function isPlainNumber(v) {
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v !== "string") return false;
  const t = v.trim();
  return t !== "" && Number.isFinite(Number(t));
}

function rowFor(field, labels, example) {
  if (!field) return null;
  // A renderer schema names its fields `key`; an input recovered from a compute
  // signature names it `name`. Both are the key a caller sends and the DOM id
  // the browser fills, so both are indexable.
  const fieldKey = field.key ?? field.name;
  if (typeof fieldKey !== "string" || !fieldKey) return null;
  const schemaLabel = typeof field.label === "string" ? field.label.trim() : "";
  // The 379 tiles that degrade to compute-parameter introspection were skipped
  // here on the grounds that they carry no human text -- `area_ft2` and nothing
  // else -- and matching on a machine key would be guessing. They do carry
  // human text: the caption the calculator prints beside the field on its own
  // page, which is what the static shells render and what `inputLabels`
  // recovers. That is the calculator's own words, not a guess at a key.
  const label = schemaLabel || String((labels && labels[fieldKey]) || "").trim();
  if (!label) return null;                       // no human text -> not indexed
  const lead = labelLead(label);
  if (!lead) return null;
  const row = { d: fieldKey, l: lead };
  const kind = KINDS.has(field.kind) ? field.kind : null;
  if (kind) row.k = kind;
  const unit = unitFromLabel(label);
  if (unit) row.u = unit;
  if (kind === "select" && Array.isArray(field.options)) {
    const values = field.options
      .map((o) => (o && typeof o === "object" ? o.value : o))
      .filter((v) => v !== undefined && v !== null)
      .map(String);
    if (values.length) row.o = values;
  }
  // An introspected input carries no kind and no options, so nothing here says
  // whether it holds a plain number or something a numeric extractor must not
  // guess at. Its worked-example value does: where the example holds a list, a
  // multi-line block, an ISO date, or a coded token ("wingwall_30_75",
  // "1.5_inch_solid", "4:1"), the extractor scrapes the first number out of the
  // question and fills the field with it -- 21 confidently wrong values across
  // these tiles, and a wrong value is worse than no value because it answers.
  //
  // Such a field is indexed but marked unfillable: a `select` with no options
  // is in neither of query-fill's buckets (numberRows excludes every select;
  // selectRows requires an options array), so nothing can fill it, while it
  // still carries its label for the ask card that names what is missing.
  if (!row.k && example && (fieldKey in example) && !isPlainNumber(example[fieldKey])) row.k = "select";
  return row;
}

const shards = new Map();   // group letter -> { tileId: [rows] }
let tilesCompleted = 0;
let fieldsCompleted = 0;
let tilesIndexed = 0, fieldsIndexed = 0, fieldsSkipped = 0, tilesEmpty = 0;

// Requiredness above is measured ONE FIELD AT A TIME, so it answers "can the
// tile manage without this?" and never "can it manage without ALL of these?".
// A tile can survive every single blank and still fail when the whole optional
// set is absent at once, which is exactly what an agent sends when it reads the
// schema, fills every required box and calls the tool: 52 tiles answered their
// own declared contract with an error (2026-12-09). unit-converter asked for a
// category, a value and a unit to convert TO, but not the one to convert FROM;
// quadratic-formula wanted a and b but not c; piti wanted no interest rate.
// So verify the set the DOOR will act on, and where it cannot answer, add the
// fewest example fields back until it can.
async function honestRequired(id, rows, example) {
  if (!example || typeof example !== "object") return 0;
  const doorKeys = () => rows.filter((r) => (r.n !== undefined ? r.n === 1 : r.r)).map((r) => r.d);
  const given = Object.keys(example).filter((k) => example[k] !== null && example[k] !== undefined && example[k] !== "");
  let keep = doorKeys();
  // No required field at all means the tile answers from its defaults, which is
  // its own design; and a required field the example never sets cannot be
  // tested from the example.
  if (!keep.length || !keep.every((k) => given.includes(k))) return 0;
  const optional = given.filter((k) => !keep.includes(k));
  if (!optional.length) return 0;
  const pick = (ks) => { const o = {}; for (const k of ks) o[k] = example[k]; return o; };
  const answers = async (ks) => {
    try {
      const r = await run({ id, inputs: pick(ks) });
      return Boolean(r) && !(r.result && r.result.error) && !r.usedExample;
    } catch { return false; }
  };
  if (await answers(keep)) return 0;
  const added = [];
  for (const k of optional) {
    added.push(k);
    if (await answers([...keep, ...added])) break;
  }
  // Only a set that now ANSWERS may be written; otherwise the tile's trouble is
  // something other than a missing input and guessing would make the card worse.
  if (!(await answers([...keep, ...added]))) return 0;
  for (const r of rows) {
    if (!added.includes(r.d)) continue;
    if (r.r === 1) delete r.n;          // `n` is stored only where it differs from `r`
    else r.n = 1;
  }
  return added.length;
}

for (const tool of TOOLS) {
  let described;
  try { described = await describe({ id: tool.id }); } catch { continue; }
  if (!Array.isArray(described.inputs)) continue;
  const labels = await inputLabels(tool.id);
  const example = (described.example && described.example.inputs) || null;
  const rows = [];
  for (const field of described.inputs) {
    const row = rowFor(field, labels, example);
    if (row) rows.push(row);
    else fieldsSkipped++;
  }
  if (!rows.length) { tilesEmpty++; continue; }
  // Two fields sharing a key would make a fill ambiguous at the DOM level.
  // The renderer contract forbids it; assert rather than assume.
  const keys = new Set();
  for (const r of rows) {
    if (keys.has(r.d)) {
      console.error(`build-field-index FAIL: ${tool.id} declares "${r.d}" twice.`);
      process.exit(1);
    }
    keys.add(r.d);
  }
  // `w`: the mode-select option(s) under which the page draws this box.
  for (const r of rows) if (CONDITIONAL_WHEN[tool.id] && CONDITIONAL_WHEN[tool.id][r.d]) r.w = CONDITIONAL_WHEN[tool.id][r.d];
  // spec-v1342: mark the fields the tile cannot answer without.
  const required = await requiredKeys(tool.id, rows, 0, labels);
  for (const r of rows) if (required.has(r.d)) r.r = 1;
  // The agent door sends an unfilled number as null, not 0 (mcp/catalog.mjs,
  // coerceForCompute), and many computes treat the two differently: a declared
  // default applies to null in some and 0 is refused in others. `n` records the
  // door's own answer where it differs from `r` (2026-11-16): 1 = the door must
  // ask for it, 0 = the door may leave it to the default.
  const requiredNull = await requiredKeys(tool.id, rows, null, labels);
  for (const r of rows) {
    const rn = requiredNull.has(r.d);
    if (rn !== required.has(r.d)) r.n = rn ? 1 : 0;
  }
  const addedBack = await honestRequired(tool.id, rows, example);
  if (addedBack) { tilesCompleted++; fieldsCompleted += addedBack; }

  const g = bucketFor(tool.group, tool.id);
  if (!shards.has(g)) shards.set(g, {});
  shards.get(g)[tool.id] = rows;
  tilesIndexed++;
  fieldsIndexed += rows.length;
}

const written = [];
let drift = 0;
for (const [g, tiles] of [...shards].sort()) {
  const path = resolve(OUT_DIR, `${g}.json`);
  const text = JSON.stringify({ version: 1, bucket: g, tiles }) + "\n";
  const gz = gzipSync(Buffer.from(text)).length;
  if (gz > SHARD_GZIP_CAP) {
    console.error(
      `build-field-index FAIL: shard ${g}.json is ${(gz / 1024).toFixed(1)} KB gzip, ` +
      `over the ${SHARD_GZIP_CAP / 1024} KB cap. Raise this group's entry in SPLIT_GROUPS ` +
      `(field-bucket.js); do not raise the cap.`,
    );
    process.exit(1);
  }
  written.push({ g, tiles: Object.keys(tiles).length, gz, text });
  if (CHECK) {
    let existing = null;
    try { existing = await readFile(path, "utf8"); } catch { existing = null; }
    if (existing !== text) {
      console.error(`build-field-index FAIL: data/fields/${g}.json is stale. Run: node scripts/build-field-index.mjs`);
      drift++;
    }
  } else {
    await mkdir(OUT_DIR, { recursive: true });
    await writeFile(path, text, "utf8");
  }
}

// A shard for a group that no longer exists would be served forever.
if (!CHECK) {
  let present = [];
  try { present = await readdir(OUT_DIR); } catch { present = []; }
  const expected = new Set(written.map((w) => `${w.g}.json`));
  for (const name of present) {
    if (name === "manifest.json") continue;
    if (name.endsWith(".json") && !expected.has(name)) {
      console.error(`build-field-index FAIL: data/fields/${name} has no matching bucket. Delete it.`);
      process.exit(1);
    }
  }
}

// data/<folder>/manifest.json is required of every data folder by
// check-manifests (edition + asOf + a recorded hash per shard) and by
// check-sw-precache (the manifest must be named in sw.js DATA_MANIFESTS).
// Hashes are the real SHA-256 of each shard. They used to be "pending" -- the
// same convention the alias shards used -- on the argument that a pinned hash
// on a derived file churns whenever its source does. That is true and small
// (the shards are committed, so they churn anyway), and the placeholder cost
// two real things: check-manifests' "every listed shard has a recorded hash"
// passed on a word, and integrity.js had nothing to verify a fetched shard
// against. --check still gates the shard CONTENT; the hash gates the runtime.
function sha256Hex(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

const manifestPath = resolve(OUT_DIR, "manifest.json");
const manifestText = JSON.stringify({
  name: "fields",
  version: EDITION_DATE,
  fetched: EDITION_DATE,
  edition:
    "Original project-authored field descriptors, projected from the renderers' own " +
    "render.schema / BESPOKE_SCHEMAS declarations (spec-v1339). Derived data: the renderers " +
    "are authoritative and these shards regenerate from them. Not from any external standard.",
  asOf: EDITION_DATE,
  // "annual" is the cadence tier scripts/refresh-cadence.json records for this
  // folder and the freshness lint requires the two stamps to match verbatim. The
  // real cadence is every catalog change: --check regenerates these shards and
  // fails on any drift, which is a stricter gate than a date could be.
  refresh_cadence: "annual",
  shards: written.map((w) => ({
    file: `${w.g}.json`,
    name: `Field descriptors, ${w.g} runtime shard (generated)`,
    gzip_size_bytes: w.gz,
  })),
  hashes: Object.fromEntries(written.map((w) => [`${w.g}.json`, sha256Hex(w.text)])),
}, null, 2) + "\n";

// Deterministic view of the manifest for the --check comparison: every field
// except the per-shard gzip_size_bytes, which varies a few bytes across zlib
// builds (macOS vs CI Linux) and is informational only. The shard list, names,
// order, and hash keys ARE deterministic. Same treatment as the alias shards.
function manifestShape(m) {
  return JSON.stringify({
    ...m,
    shards: (m.shards || []).map((s) => ({ file: s.file, name: s.name })),
  });
}

if (CHECK) {
  let existing = null;
  try { existing = JSON.parse(await readFile(manifestPath, "utf8")); } catch { existing = null; }
  if (!existing || manifestShape(existing) !== manifestShape(JSON.parse(manifestText))) {
    console.error("build-field-index FAIL: data/fields/manifest.json is stale. Run: node scripts/build-field-index.mjs");
    drift++;
  }
} else {
  await writeFile(manifestPath, manifestText, "utf8");
// data/fields/manifest.json is stamped in BOTH hash registries -- the runtime
// data/integrity.json and the build's scripts/expected-hashes.json, which
// `npm run data:verify` checks in CI. Re-stamp both.
await stampIntegrityAnchor("fields");
}

if (drift) process.exit(1);

const totalGz = written.reduce((n, w) => n + w.gz, 0);
if (VERBOSE) {
  for (const w of written) {
    console.log(`  ${w.g}.json  ${String(w.tiles).padStart(4)} tiles  ${(w.gz / 1024).toFixed(1)} KB gzip`);
  }
}
console.log(
  `build-field-index: ${CHECK ? "clean" : "wrote"} ${written.length} shards, ` +
  `${tilesIndexed} tiles, ${fieldsIndexed} fields ` +
  `(${fieldsSkipped} unlabelled fields and ${tilesEmpty} tiles skipped), ` +
  `${fieldsCompleted} field(s) added back on ${tilesCompleted} tile(s) whose required set could not answer, ` +
  `${(totalGz / 1024).toFixed(1)} KB gzip total, largest ${(Math.max(...written.map((w) => w.gz)) / 1024).toFixed(1)} KB.`,
);
