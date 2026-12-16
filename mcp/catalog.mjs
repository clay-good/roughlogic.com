// Catalog layer for the roughlogic MCP server.
//
// Loads the existing site data — TOOLS metadata (tools-data.js), the
// tile-id -> compute-function wiring (test/fixtures/compute-map.js), and the
// publisher-verified worked examples (test/fixtures/worked-examples.json) —
// and exposes three operations the server surfaces as MCP tools:
//   search(query, trade, limit)  -> matching tile metadata
//   describe(id)                 -> inputs, example, outputs for one tile
//   run(id, inputs)              -> calls the tile's compute function
//
// No new data is authored here: the compute functions, their input shapes,
// and the example values are read straight from the repo, so the MCP surface
// can never drift from the site. Compute modules are lazy-imported on first
// run() of a tile in that module, exactly as the worked-example runner does.

import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
// The World Magnetic Model engine and its two helpers, imported by the
// shard-backed compute below. Same functions the tile's renderer calls.
import {
  computeWMM, computeBearingConversion, decimalYearFromIso, magneticDeclinationExample,
} from "../calc-field.js";
import { normalizeQuery, rankTools, fallbackSearch } from "../search-discovery.js";
import { getLimitationCopy } from "../limitation-banner.js";
// The shared result-key humanizer: the same fallback the static pages use, so
// a tile that captions nothing still names its answers on both doors.
import { humanizeKey } from "../key-labels.js";
// spec-v1972: the website's "Show the steps" rows, built by the same pure function.
import { stepRows } from "../steps-panel.js";
import { COMMODITIES } from "../calc-historical.js";
import { parseConversion } from "./conversion-query.mjs";
import { canonicalUnit } from "../field-units.js";
// spec-v1185: the curated per-tile cross-links the browser shows as "related
// tiles". Build-time data; a missing/unreadable module degrades to no related.
let RELATED = {};
try { ({ RELATED } = await import("../scripts/related-tiles.mjs")); } catch { RELATED = {}; }
// Hand-authored captions for the worked-example rows the extractor cannot name
// (a line that shows three numbers under one caption, a compute-side key the
// renderer never prints alone). Display-only, and the FLOOR: an extracted label
// or a renderer schema overrides them. See scripts/curated-labels.mjs.
let CURATED_INPUT_LABELS = {};
let CURATED_OUTPUT_LABELS = {};
try {
  ({ CURATED_INPUT_LABELS, CURATED_OUTPUT_LABELS } = await import("../scripts/curated-labels.mjs"));
} catch { CURATED_INPUT_LABELS = {}; CURATED_OUTPUT_LABELS = {}; }
// spec-v1184 coverage growth: statically-extracted field schemas for bespoke
// (hand-written) renderers that carry no in-source render.schema. Read as a
// fallback; schemaIfConsistent still degrades any entry whose keys diverge.
let BESPOKE_SCHEMAS = {};
let BESPOKE_OUTPUT_UNITS = {};
try { ({ BESPOKE_OUTPUT_UNITS } = await import("../test/fixtures/bespoke-output-units.js")); } catch { BESPOKE_OUTPUT_UNITS = {}; }
let BESPOKE_OUTPUT_BOOLS = {};
try { ({ BESPOKE_OUTPUT_BOOLS } = await import("../test/fixtures/bespoke-output-bools.js")); } catch { BESPOKE_OUTPUT_BOOLS = {}; }
try { ({ BESPOKE_SCHEMAS } = await import("../test/fixtures/bespoke-schemas.js")); } catch { BESPOKE_SCHEMAS = {}; }
// Display-only field labels for renderers that earn no schema. Read by
// inputLabels() alone -- never by describe(), which must keep advertising only
// the input set run() can honor.
let BESPOKE_LABELS = {};
try { ({ BESPOKE_LABELS } = await import("../test/fixtures/bespoke-labels.js")); } catch { BESPOKE_LABELS = {}; }
let BESPOKE_OUTPUT_LABELS = {};
try { ({ BESPOKE_OUTPUT_LABELS } = await import("../test/fixtures/bespoke-output-labels.js")); } catch { BESPOKE_OUTPUT_LABELS = {}; }
// spec-v1185: literal citation strings extracted from bespoke renderers, so
// describe can attribute a result even when the tile carries no schema citation.
let RENDERER_CITATIONS = {};
try { ({ RENDERER_CITATIONS } = await import("../test/fixtures/renderer-citations.js")); } catch { RENDERER_CITATIONS = {}; }

const COMPUTE_MAP_URL = new URL("../test/fixtures/compute-map.js", import.meta.url);
const RENDERER_MAP_URL = new URL("../test/fixtures/renderer-map.js", import.meta.url);
const EXAMPLES_URL = new URL("../test/fixtures/worked-examples.json", import.meta.url);
const ALIASES_URL = new URL("../data/search/aliases.json", import.meta.url);

let _state = null;

async function load() {
  if (_state) return _state;
  const [{ TOOLS }, { COMPUTE_MAP }, { RENDERER_MAP }, examplesRaw, aliasesRaw] = await Promise.all([
    import(new URL("../tools-data.js", import.meta.url).href),
    import(COMPUTE_MAP_URL.href),
    // Renderer registry map (spec-v1184): the mirror of compute-map, resolving
    // a tile to the module/export whose render fn carries `render.schema`.
    // A missing map degrades every tile to compute-param introspection.
    import(RENDERER_MAP_URL.href).catch(() => ({ RENDERER_MAP: {} })),
    readFile(EXAMPLES_URL, "utf8"),
    // Alias shard for search parity with the browser combobox
    // (spec-v589); a missing or unreadable shard degrades to no aliases.
    readFile(ALIASES_URL, "utf8").catch(() => "{}"),
  ]);

  // All worked-example rows per tile id (spec-v1193). A tile can demonstrate
  // several cases — a straight pull and an angle pull, copper and aluminum —
  // and each is a publisher-verified, runnable input set. Row order is
  // preserved; rows[0] is the representative example used as the run fallback.
  const examples = new Map();
  for (const row of JSON.parse(examplesRaw).rows) {
    const rows = examples.get(row.tile_id);
    if (rows) rows.push(row);
    else examples.set(row.tile_id, [row]);
  }

  // `magnetic-declination`'s fixture row is a wiring stub (see SHARD_COMPUTES
  // below), so it names no inputs -- and an example that names no inputs marks
  // no field REQUIRED, which is how `answer_query` decides it may run on
  // whatever a question happened to mention. Asked for "declination at latitude
  // 25.76 longitude -80.19" it filled the latitude, missed the longitude, and
  // still answered OK.
  //
  // The tile's real example is published in calc-field.js as
  // `magneticDeclinationExample` -- the same object its page's "example" button
  // fills from and the same one scripts/build-shells.mjs computes the printed
  // example from, so the door and the page demonstrate one case, not two. The
  // row's provenance fields are kept; only the inputs it never carried are
  // filled in.
  const wmmRows = examples.get("magnetic-declination");
  if (wmmRows && wmmRows[0] && !Object.keys(wmmRows[0].inputs || {}).length) {
    const ex = magneticDeclinationExample.inputs;
    wmmRows[0] = {
      ...wmmRows[0],
      inputs: { lat_deg: ex.lat_deg, lon_deg: ex.lon_deg, alt_km: ex.alt_km || 0, date: ex.date_iso },
    };
  }

  const byId = new Map(TOOLS.map((t) => [t.id, t]));
  const modCache = new Map();

  let aliases = [];
  try {
    const parsed = JSON.parse(aliasesRaw);
    if (parsed && Array.isArray(parsed.aliases)) {
      aliases = parsed.aliases.filter(
        (row) =>
          row &&
          typeof row.term === "string" &&
          typeof row.target === "string" &&
          byId.has(row.target),
      );
    }
  } catch { /* degrade to no aliases */ }

  // Exact curated term -> the target(s) a human wrote it against. Built once:
  // the corpus is ~22,500 rows and `answer_query` consults it per call.
  // A term is only an ANSWER when it names exactly one tile; 48 terms are
  // genuinely shared ("weld" is both the fillet-weld size and the cost per
  // foot, "pump" is both pump sizing and the septic pump-out interval), and
  // for those the ranker is the right arbiter, not the corpus.
  const aliasExact = new Map();
  for (const row of aliases) {
    const term = row.term.toLowerCase().trim();
    if (!term) continue;
    const set = aliasExact.get(term);
    if (set) set.add(row.target);
    else aliasExact.set(term, new Set([row.target]));
  }

  // The curated phrases a reader's QUESTION can contain, longest first: the
  // ones `answerQuery` resolves from the corpus when the ranker did not surface
  // their tile. Built once with `aliasExact`, because the test is the same one
  // an exact term gets -- the term must name exactly one tile -- and scanning
  // all ~23,600 rows per call turned a 7-minute corpus sweep into 20.
  const aliasPhrases = [];
  for (const [term, set] of aliasExact) {
    if (set.size !== 1 || term.length < 8 || !term.includes(" ")) continue;
    const id = [...set][0];
    if (byId.has(id)) aliasPhrases.push({ term, target: id });
  }
  aliasPhrases.sort((a, b) => b.term.length - a.term.length || (a.term < b.term ? -1 : 1));

  _state = { TOOLS, COMPUTE_MAP, RENDERER_MAP, examples, byId, modCache, aliases, aliasExact, aliasPhrases };
  return _state;
}

// Read the retained `render.schema` (spec-v1184) for a tile, or null when the
// tile's renderer is bespoke and carries none (the schema is added by the
// declarative renderer factories; hand-written renderers do not yet have it).
// Reuses the same lazy, cached module import as compute — the renderer and the
// compute function live in the same calc-*.js file.
async function readSchema(id, rendererMap, modCache) {
  const rreg = rendererMap[id];
  if (!rreg) return null;
  const url = new URL(rreg.module, RENDERER_MAP_URL).href;
  let mod = modCache.get(url);
  if (!mod) {
    mod = await import(url);
    modCache.set(url, mod);
  }
  const registry = mod[rreg.exportName];
  const renderFn = registry && registry[id];
  const schema = (renderFn && renderFn.schema) || BESPOKE_SCHEMAS[id];
  return schema && Array.isArray(schema.inputs) ? schema : null;
}

// Expose a renderer schema only when every field key it advertises is an
// actual parameter of the tile's runnable compute function (spec-v1184). A few
// tiles wrap compute in a unit-converting closure whose field keys differ from
// the raw compute params the MCP layer calls; advertising those keys would let
// an agent build a `run` call the compute silently ignores. When the schema is
// inconsistent, the caller degrades to compute-param introspection instead, so
// `describe` never advertises an input `run` cannot honor.
function schemaIfConsistent(schema, fn) {
  if (!schema) return null;
  const params = new Set(introspectInputs(fn).map((p) => p.name));
  return schema.inputs.every((f) => params.has(f.key)) ? schema : null;
}

// Render the outputs the way the browser does (spec-v1189): each output's pure
// `format` closure turns the compute result into the exact display string a
// person sees ("24.0 in (straight pull)"), carrying the unit the raw number
// lacks. The closures are pure (no DOM); a throwing or non-string one degrades
// to display: null with the raw `result` still authoritative.
function renderOutputs(schema, result) {
  if (!schema || !Array.isArray(schema.outputs)) return undefined;
  return schema.outputs.map((o) => {
    let display = null;
    if (typeof o.format === "function") {
      try {
        const s = o.format(result);
        if (typeof s === "string" || typeof s === "number") display = String(s);
      } catch { display = null; }
    }
    return { key: o.key, label: o.label, unit: o.unit ?? null, display };
  });
}

// The output descriptors as exposed by `describe` — labels and units, without
// the (non-serializable) format closure `run` uses to build display strings.
function describeOutputs(schema) {
  if (!schema || !Array.isArray(schema.outputs)) return undefined;
  return schema.outputs.map((o) => ({ key: o.key, label: o.label, unit: o.unit ?? null }));
}

// Answer captions for a tile whose renderer earns no schema (375 of them, most
// of the hand-written renderers). The caption the calculator prints above each
// number on its own page is already extracted for the website's tile shells;
// `outputLabels` merges that with the curated floor. Without it `describe` and
// `run` returned no outputs at all for those tiles, so an agent got a result
// object of bare keys -- `needed_pct` -- while the page beside it said "Needed
// final score".
//
// Unlike the input side, reading the extracted captions here is safe: an output
// key is read, never sent, so a caption can never advertise something `run`
// cannot honor. (That is why BESPOKE_LABELS must still stay out of the input
// list -- see inputLabels.)
//
// No unit and no display string: a bespoke renderer carries no format closure,
// and the extracted affixes are display wrapping ("eta^2 = ", " $"), not units.
// Reporting one as a unit would be a guess; `outputUnits(id)` exposes them as
// what they are for a caller that wants them.
//
// `result` is the evidence that a captioned key is a number this tile really
// produces. The captions are extracted from display code, and ten of them
// across the catalog name something no result carries -- a caption read off an
// input element, or a key from a mode the extractor blended in. On a shell page
// such a caption is a harmless no-op with nothing to label; advertised here it
// would be a claim about an answer that does not exist. So a caption is
// reported only for a key the tile is observed to produce: the caller's own
// result for `run`, and the worked example's result for `describe`.
function captionedOutputs(captions, result) {
  if (!result) return undefined;
  const keys = Object.keys(captions)
    .filter((k) => Object.prototype.hasOwnProperty.call(result, k));
  if (keys.length) return keys.map((k) => ({ key: k, label: captions[k] }));

  // Nothing captioned. 36 tiles landed here and came back with an EMPTY outputs
  // list -- an agent calling describe_calculator on the EGC sizer, the UTM
  // converter or the square-footage tile was told the calculator names nothing,
  // while those tiles' own static pages had been printing "Egc AWG", "Zone",
  // "Easting" and "Area (ft²)" the whole time, from key-labels.js, which the
  // page could reach and this could not. `check-both-doors` counted the gap
  // ("1,768 name their answers") while both doors are meant to answer alike.
  //
  // ONLY when the captioned set is empty. Humanizing every uncaptioned key on
  // every tile was measured first and rejected: it would add 5,460 keys across
  // 1,562 tiles, most of them intermediates the curated layers leave out on
  // purpose (`pass_flag`, `at_step_cap`, `divided_ocpd_A`), and reorder 146
  // tiles' existing answers. A weaker label where there was none is a fix; a
  // flood of intermediates where the labels were deliberate is a regression.
  const fallback = Object.keys(result).filter((k) => k !== "note" && k !== "error");
  // humanizeKey declines a short symbol-like key on purpose -- its own comment
  // says a symbol "says more as itself" -- and it returns null there. The key
  // is then the best label available, so use it rather than advertise a null.
  return fallback.length ? fallback.map((k) => ({ key: k, label: humanizeKey(k) || k })) : undefined;
}

// The allowed values of a select field, tolerating both the {value,label}
// option shape the factories use and a bare-string option.
function selectValues(field) {
  if (!field || !Array.isArray(field.options)) return null;
  return field.options.map((o) => (o && typeof o === "object" ? o.value : o));
}

// Numeric range guardrails (spec-v1190): warn when a caller's number falls
// outside the field's min/max — the same bounds the browser enforces via
// HTML5 validity — instead of computing silently on an out-of-range value.
// Advisory, never fatal: the compute functions are total, and a deliberate
// sensitivity sweep past a nominal bound is legitimate; the warning just tells
// the agent where a person would see the field flag red.
// The renderer schema reads one branch of a mode select, so a box built inside
// another branch (square-footage's length, geometry's radius) reaches run() with
// no field to check. CONDITIONAL_ATTRS holds the bounds those boxes carry on the
// page, each measured to be refused by the compute; add them as number fields so
// the range warning reaches them too. A field the schema already has keeps its own.
function withConditionalAttrs(id, schema) {
  const extra = DOOR_ATTRS[id];
  if (!extra) return schema;
  const inputs = schema && Array.isArray(schema.inputs) ? schema.inputs : [];
  const known = new Set(inputs.map((f) => f.key));
  const add = Object.keys(extra).filter((k) => !known.has(k)).map((k) => ({ key: k, kind: "number", attrs: { ...extra[k] } }));
  return add.length ? { ...(schema || {}), inputs: [...inputs, ...add] } : schema;
}
function validateNumbers(schema, inputs) {
  const warnings = [];
  if (!schema || !inputs) return warnings;
  const byKey = new Map(schema.inputs.map((f) => [f.key, f]));
  for (const [key, raw] of Object.entries(inputs)) {
    const field = byKey.get(key);
    if (!field || field.kind === "select") continue;
    const attrs = field.attrs;
    if (!attrs) continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) continue;
    if (attrs.min != null && attrs.min !== "" && value < Number(attrs.min)) {
      warnings.push({ key, value, rule: "min", limit: Number(attrs.min), message: `${key} is below the field minimum (${attrs.min}).` });
    }
    if (attrs.max != null && attrs.max !== "" && value > Number(attrs.max)) {
      warnings.push({ key, value, rule: "max", limit: Number(attrs.max), message: `${key} is above the field maximum (${attrs.max}).` });
    }
    // The page strikes a value that misses the field's step (2.5 in a count
    // field). The door said nothing: 7.5 bolts or 3.5 conductors ran, and the
    // compute either used the fraction or rounded it without saying which way.
    const step = attrs.step != null && attrs.step !== "" && attrs.step !== "any" ? Number(attrs.step) : null;
    if (step > 0) {
      const base = attrs.min != null && attrs.min !== "" && Number.isFinite(Number(attrs.min)) ? Number(attrs.min) : 0;
      const q = (value - base) / step;
      if (Math.abs(q - Math.round(q)) > 1e-9) {
        warnings.push({ key, value, rule: "step", limit: step, message: step === 1 ? `${key} takes a whole number; ${value} is not one.` : `${key} takes multiples of ${step}; ${value} is not one.` });
      }
    }
  }
  return warnings;
}

// Validate any input whose field is a `select` against that field's options
// (spec-v1184). A bad enum throws with the allowed values named, instead of
// silently coercing to a wrong answer. Numbers and free fields are untouched.
//
// A select's options are always strings (a <select> has no other kind of
// value), but plenty of them are strings that *spell* numbers: "4" inches of
// pan depth, "95" percent confidence, "60" ksi. An agent reading a field named
// `pan_depth_in` and an allowed value of "4" naturally sends the number 4, and
// a strict `includes` rejected it -- as it rejected seven tiles' own published
// worked examples, whose fixtures record those inputs as numbers. So a value
// that matches an option in string form is accepted and normalized TO that
// option, because the compute behind a select is written against the string the
// browser's <select> hands it. Returns the inputs to use.
function validateSelects(schema, inputs) {
  if (!schema || !inputs) return inputs;
  const byKey = new Map(schema.inputs.map((f) => [f.key, f]));
  let normalized = inputs;
  for (const [key, value] of Object.entries(inputs)) {
    const field = byKey.get(key);
    if (!field || field.kind !== "select") continue;
    const allowed = selectValues(field);
    if (!allowed) continue;
    if (allowed.includes(value)) continue;
    const match = allowed.find((v) => String(v) === String(value));
    if (match === undefined) {
      throw new Error(
        `invalid value for "${key}": ${JSON.stringify(value)}. Allowed: ${allowed.map((v) => JSON.stringify(v)).join(", ")}.`,
      );
    }
    if (normalized === inputs) normalized = { ...inputs };
    normalized[key] = match;
  }
  return normalized;
}

// A caller's "12" for a numeric field becomes 12 before the compute sees it.
// The page always hands a compute numbers (its renderers read Number(input));
// JSON callers often send numbers as strings, and a compute that adds or
// compares them then concatenates ("12" + 3 = "123") or orders them as text
// ("10" < "9"). 289 tiles answered differently on stringified worked examples.
// A field is numeric when its schema says so; failing that, when its worked
// example passes a number there; failing that, when its compute parameter's own
// default is one (see paramTypes below). Selects are never touched: a select value like AWG "12" is a string
// on purpose. The same goes for a checkbox sent as "false", which is a truthy
// string: 17 tiles read it as true, and 2 that test `=== true` read "true" as
// false.
// The spellings a caller uses for a checkbox. "false" was the only one read
// until 2026-10-09: "no", "off" and "0" are just as truthy as strings, and 23
// tiles answered them as TRUE (breaker-sizing returned the 125% continuous
// ampacity for continuous: "no").
const _BOOLEAN_WORDS = new Map([["true", true], ["yes", true], ["on", true], ["y", true], ["1", true], ["false", false], ["no", false], ["off", false], ["n", false], ["0", false]]);
function booleanWord(value) {
  return _BOOLEAN_WORDS.get(String(value).trim().toLowerCase());
}
// A THIRD type witness: the compute parameter's own default.
//
// Until 2026-11-26 a field was typed by its schema kind or, failing that, by
// the value its worked example passes there. A worked example need not exercise
// every input -- an optional one is exactly what a publisher's example leaves
// out -- so 84 of the door's 296 kind-less parameters had NO witness at all and
// were handed to the compute as typed. A default types 28 of those 84, on 16
// tiles; the other 56 declare no literal default and stay honestly untyped. `motor-vd-starting` showed it: its
// example sets a nameplate locked-rotor current and omits `lrc_estimated`, so a
// caller sending the string "false" (or "no", or "off") got the truthy string,
// and the answer carried the caveat "LRC estimated as 6x FLA (no code letter
// entered - confirm against the nameplate)" against a figure they had read off
// the nameplate themselves. That is the 2026-10-09 boolean-word bug again,
// surviving in the gap its fix could not see.
//
// A destructured default IS a type declaration (`lrc_estimated = false`,
// `k_const = 12.9`), and introspectInputs already parses it as a literal, so a
// non-literal default stays undefined and types nothing. It is consulted LAST,
// so no field the schema or the example already types can move.
function paramTypes(fn) {
  const out = new Map();
  if (typeof fn !== "function") return out;
  let params;
  try { params = introspectInputs(fn); } catch { return out; }
  for (const p of params) {
    const t = typeof p.default;
    if (t === "number" || t === "boolean") out.set(p.name, t);
  }
  return out;
}
// A number as a document prints it (added 2026-12-08): comma thousands
// grouping and a leading dollar sign always, a trailing percent sign only on a
// field whose key names a percent. Anything else returns NaN, so "1,20" and
// "1200 ft" still reach the compute untouched and are refused there.
function formattedNumber(value, key) {
  let s = value.trim().replace(/^([+-]?)\$\s*/, "$1");
  if (/(?:pct|percent)/i.test(key || "")) s = s.replace(/\s*%$/, "");
  if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(s)) s = s.replace(/,/g, "");
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) ? Number(s) : NaN;
}
function coerceNumericStrings(schema, inputs, exampleRows, fn) {
  if (!inputs || typeof inputs !== "object") return inputs;
  const kinds = new Map(schema ? schema.inputs.map((f) => [f.key, f.kind]) : []);
  const example = exampleRows && exampleRows[0] ? exampleRows[0].inputs || {} : {};
  const declared = paramTypes(fn);
  let out = inputs;
  for (const [key, value] of Object.entries(inputs)) {
    if (Array.isArray(value) && Array.isArray(example[key])) {
      const shaped = coerceListLike(value, example[key]);
      if (shaped !== value) {
        if (out === inputs) out = { ...inputs };
        out[key] = shaped;
      }
      continue;
    }
    if (typeof value !== "string") continue;
    const kind = kinds.get(key);
    const witness = key in example ? typeof example[key] : declared.get(key);
    // A blank box sent as "" is absent, the catalog's null -- not the 0 that
    // arithmetic on "" gives (2026-12-12: 478 prefilled fields answered 0).
    if (value.trim() === "") {
      if (kind ? kind === "number" : witness === "number") { if (out === inputs) out = { ...inputs }; out[key] = null; }
      continue;
    }
    const flag = booleanWord(value);
    const boolean = kind ? kind === "checkbox" : witness === "boolean";
    if (boolean && flag !== undefined) {
      if (out === inputs) out = { ...inputs };
      out[key] = flag;
      continue;
    }
    const numeric = kind ? kind === "number" : witness === "number";
    if (!numeric) continue;
    let n = Number(value);
    if (!Number.isFinite(n)) n = formattedNumber(value, key);
    if (!Number.isFinite(n)) continue;
    if (out === inputs) out = { ...inputs };
    out[key] = n;
  }
  return out;
}

// A list input follows its worked example's shape: a list of numbers takes
// "3.42" as 3.42, and a list of rows converts each field the example row holds
// as a number or boolean. Without it 10 list tiles (leveling backsights, pitot
// readings, conduit-fill and panel-rebalance rows...) summed text.
function asTyped(value, like) {
  if (typeof value !== "string" || value.trim() === "") return value;
  if (typeof like === "number") { const n = Number(value); return Number.isFinite(n) ? n : value; }
  if (typeof like === "boolean" && booleanWord(value) !== undefined) return booleanWord(value);
  return value;
}
function coerceListLike(list, exampleList) {
  const like = exampleList[0];
  let out = list;
  list.forEach((item, i) => {
    let next = item;
    if (like && typeof like === "object" && item && typeof item === "object" && !Array.isArray(item)) {
      for (const [k, v] of Object.entries(item)) {
        const t = asTyped(v, like[k]);
        if (t !== v) { if (next === item) next = { ...item }; next[k] = t; }
      }
    } else {
      next = asTyped(item, like);
    }
    if (next !== item) { if (out === list) out = [...list]; out[i] = next; }
  });
  return out;
}

// ---------------------------------------------------------------------------
// Shard-backed computes: the one place a wiring stub reaches this door.
//
// `magnetic-declination` computes from the World Magnetic Model, whose
// coefficients are a data shard the browser fetches asynchronously. The
// worked-example runner is synchronous, so the tile's compute-map entry is a
// zero-argument WIRING STUB (`computeMagneticDeclination`) that returns the
// model's version stamp; numerical correctness is proven separately against
// all 100 NCEI WMM2025 test vectors. That is the right contract for the
// runner and the wrong one for this door, and the door paid for it three
// times over:
//
//   * a stub with no parameters advertises no inputs, so
//     `describe_calculator` named none of the four values the tile's own page
//     asks for and reported the tile as having nothing to fill;
//   * `answer_query` reads that empty input list to decide a tile is a
//     reference card, so "magnetic declination at latitude 25.76 longitude
//     -80.19" came back `status: OK, via: "reference"` carrying the string
//     "WMM-2025" -- a confident non-answer to a question the curated alias
//     "magnetic declination for my location" routes straight here;
//   * `run_calculator` spreads the caller's object into the compute, so a
//     latitude and a longitude handed to a function that takes nothing were
//     dropped in silence and the same stamp came back.
//
// Meanwhile the tile's own page has been printing 7.56 deg for Denver the
// whole time -- the exact drift between the two doors that this module's
// header promises cannot happen.
//
// The door runs in Node, where the shard is a file. It reads the same bundle
// the page reads and calls the same engine the page calls (`computeWMM`), so
// the two agree by construction. With no coordinates the model stamp alone is
// what comes back -- that is the tile's reference content, and it is the right
// answer to "which model is bundled?". A bare `run` does not land there: it
// falls back to the tile's worked example, which `load()` fills with the
// published example inputs above, so it demonstrates a real declination.
const WMM_SHARD_URL = new URL("../data/field/wmm/coefficients.json", import.meta.url);
let _wmmCoefficients;
function wmmCoefficients() {
  if (_wmmCoefficients === undefined) {
    try {
      _wmmCoefficients = JSON.parse(readFileSync(WMM_SHARD_URL, "utf8"));
    } catch {
      _wmmCoefficients = null;
    }
  }
  return _wmmCoefficients;
}

const _wrapped = new WeakMap();

// Keyed by compute export name, matching how compute-map wires a tile. The
// wrapper's own destructure is what `describe` introspects, so the advertised
// input names are exactly the names `run` honors -- `coefficients` is closed
// over rather than declared, because it is the door's job to supply it and not
// the caller's.
// The same argument for the two realestate lookups. `computeHudFmr` and
// `computeLoanLimits` take a `shard` -- the FMR table and the FHFA/FHA/VA
// county limits -- which the tile page fetches over HTTP and which no caller
// of this door can hand over. Until 2026-09-10 they were computes taking one
// opaque object, so `describe` advertised no inputs at all and the question
// never came up; destructuring them made the door advertise `shard` as though
// an agent could supply one, and `run` answered every request with
// "HUD FMR shard not loaded."
//
// The door runs in Node, where the shard is a file. Same fix as the WMM
// bundle: read it here and close over it, so the advertised inputs are the
// four a caller can actually spell and the door fills the fifth itself.
const SHARD_COMPUTES = {
  computeMagneticDeclination: wrapMagneticDeclination,
  computeHudFmr: wrapHudFmr,
  computeLoanLimits: wrapLoanLimits,
  computeHistorical: wrapHistorical,
};

const _realestateShards = new Map();
function realestateShard(file) {
  if (!_realestateShards.has(file)) {
    try {
      _realestateShards.set(file, JSON.parse(
        readFileSync(new URL("../data/realestate/" + file, import.meta.url), "utf8"),
      ));
    } catch {
      _realestateShards.set(file, null);
    }
  }
  return _realestateShards.get(file);
}

// The wrapper's OWN DESTRUCTURE is what `describe` introspects, so each one
// spells out its inputs rather than taking an opaque object -- a generic
// `(args = {})` wrapper would work at run time and advertise nothing, which is
// the half-fix: the door would answer correctly and still be unable to say what
// to ask it.
//
// `shard` is DECLARED and DEFAULTED, not closed over the way the WMM bundle is.
// Hiding it was tried first and broke two standing contracts worth keeping --
// that `describe` names every key the tile's own worked example sets, and that
// `run` warns on a key the compute cannot receive -- because the fixture
// carries the whole table as an input, since the worked-example runner calls
// the raw compute. Declaring it optional satisfies both: the door fills it, a
// caller may still override it, and the tile answers either way.
function wrapHudFmr(compute) {
  let fn = _wrapped.get(compute);
  if (fn) return fn;
  fn = function computeHudFmr({ shard = null, state = "", fips = "", area_name = "" } = {}) {
    const table = shard || realestateShard("hud-fmr.json");
    if (!table) return { error: "HUD FMR shard not readable on this host." };
    return compute({ shard: table, state, fips, area_name });
  };
  _wrapped.set(compute, fn);
  return fn;
}

// `historical-pricing` is the third of the same kind, and its shard is chosen by
// an input: one file per commodity under data/historical/commodities/. The
// browser fetches it, so the door answered "Shard not loaded." for every one of
// the fourteen series. `COMMODITIES` is the page's own catalog of which file
// belongs to which id, so the door resolves it the same way the page does
// rather than guessing at a filename.
const _historicalShards = new Map();
function historicalShard(file) {
  if (!_historicalShards.has(file)) {
    try {
      _historicalShards.set(file, JSON.parse(
        readFileSync(new URL("../data/historical/commodities/" + file, import.meta.url), "utf8"),
      ));
    } catch {
      _historicalShards.set(file, null);
    }
  }
  return _historicalShards.get(file);
}

function wrapHistorical(compute) {
  let fn = _wrapped.get(compute);
  if (fn) return fn;
  fn = function computeHistorical({ commodity, lookback_months = 12, shard = null } = {}) {
    let table = shard;
    if (!table) {
      const entry = COMMODITIES.find((c) => c.id === commodity);
      // An unknown commodity is the compute's error to report, not this
      // wrapper's -- it names the ones it has.
      if (entry) table = historicalShard(entry.file);
    }
    return compute({ commodity, lookback_months, shard: table });
  };
  _wrapped.set(compute, fn);
  return fn;
}

function wrapLoanLimits(compute) {
  let fn = _wrapped.get(compute);
  if (fn) return fn;
  fn = function computeLoanLimits({ shard = null, state = "", county_fips = "", county_name = "" } = {}) {
    const table = shard || realestateShard("loan-limits.json");
    if (!table) return { error: "Loan-limits shard not readable on this host." };
    return compute({ shard: table, state, county_fips, county_name });
  };
  _wrapped.set(compute, fn);
  return fn;
}

function wrapMagneticDeclination(stub) {
  let fn = _wrapped.get(stub);
  if (fn) return fn;
  // `date` rather than `date_iso`: this destructure is what `describe`
  // advertises AND what the tile page's own example row is keyed by, so the
  // two names have to be one name for a caption to reach both.
  fn = function computeMagneticDeclination({
    lat_deg, lon_deg, alt_km = 0, date, bearing_deg, direction = "magnetic_to_true",
  } = {}) {
    const stamp = stub();
    const coefficients = wmmCoefficients();
    // No location is not an error: it is the reference question ("which model
    // is bundled?"), and the stamp answers it. A location the model cannot be
    // read for is an error, named rather than papered over with the stamp.
    if (!Number.isFinite(lat_deg) || !Number.isFinite(lon_deg)) return stamp;
    if (!coefficients) return { ...stamp, error: "WMM coefficient bundle not readable." };
    const iso = date || new Date().toISOString().slice(0, 10);
    const decimal_year = decimalYearFromIso(iso);
    if (!Number.isFinite(decimal_year)) return { ...stamp, error: "Date must be YYYY-MM-DD." };
    const r = computeWMM({ lat_deg, lon_deg, alt_km: alt_km || 0, decimal_year, coefficients });
    if (!r || r.error) return { ...stamp, error: r ? r.error : "WMM evaluation failed." };
    const out = {
      ...stamp,
      declination_deg: r.D,
      inclination_deg: r.I,
      horizontal_intensity_nT: r.H,
      total_intensity_nT: r.F,
      annual_change_deg_yr: r.dD,
      // The epoch the model was evaluated at. Echoed because it is the one
      // answer the caller may not have supplied: with no date the door uses
      // today, and a WMM result means nothing without the date it is for.
      evaluated_date: iso,
      // The page prints this line as "Model status"; WMM2025 is valid
      // 2025-2030 and a date outside that window is extrapolated, not refused.
      in_validity_window: decimal_year >= 2025 && decimal_year < 2030,
    };
    // Number()-first, because this guard was STRICTER than the compute it
    // guards. `bearing_deg` is one of the inputs the worked example does not
    // set, so nothing types it and a caller's "7" reaches here as a string;
    // `Number.isFinite("7")` is false, and the conversion was dropped in
    // silence -- no error, no warning, and the rest of the answer (declination,
    // intensities, model window) came back looking complete, so an agent asking
    // to convert a magnetic bearing to true got everything except the bearing.
    // computeBearingConversion itself coerces on its next line, which is why
    // the string was never the problem. A guard must test the value the thing
    // it guards will actually use.
    const bearing = Number(bearing_deg);
    if (bearing_deg !== null && bearing_deg !== undefined && bearing_deg !== "" && Number.isFinite(bearing)) {
      const conv = computeBearingConversion({ declination_deg: r.D, bearing_deg: bearing, direction });
      // A bearing past 0-360 is refused by the conversion; name the refusal
      // beside the declination (still valid) rather than drop the bearing silently.
      if (!conv.error) out.converted_bearing_deg = conv.result_deg;
      else out.bearing_error = conv.error;
    }
    return out;
  };
  _wrapped.set(stub, fn);
  return fn;
}

// Resolve and import the calc module for a wired tile, caching by URL.
async function importCompute(reg, modCache) {
  const url = new URL(reg.module, COMPUTE_MAP_URL).href;
  let mod = modCache.get(url);
  if (!mod) {
    mod = await import(url);
    modCache.set(url, mod);
  }
  const fn = mod[reg.fn];
  if (typeof fn !== "function") {
    throw new Error(`compute export not found: ${reg.fn} in ${reg.module}`);
  }
  const wrap = SHARD_COMPUTES[reg.fn];
  return wrap ? wrap(fn) : fn;
}

// Strip `//` and `/* */` comments, leaving string literals alone. A compute's
// destructure may carry a maintainer note between two parameters, and a
// comment is not a parameter: without this, `npsh-a` advertised an input named
// "// positive if source above pump\n  friction_loss_ft", which no caller can
// spell and the compute therefore never received.
function stripComments(src) {
  let out = "";
  let quote = null;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      out += ch;
      if (ch === "\\") { out += src[++i] ?? ""; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") { quote = ch; out += ch; continue; }
    if (ch === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      out += "\n";
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i++;
      out += " ";
      continue;
    }
    out += ch;
  }
  return out;
}

const PARAM_NAME = /^[A-Za-z_$][\w$]*$/;

// Parse the leading object-destructure of a compute function to recover its
// input parameter names and defaults. Handles every signature shape in the
// codebase: `({ a, b })`, `({ a = 1, b = "x" } = {})`, nested defaults,
// interleaved comments, and the renamed form `({ protected: prot })` — where
// the key a caller must send is `protected`, not the local alias.
function introspectInputs(fn) {
  const src = stripComments(fn.toString());
  const open = src.indexOf("(");
  if (open === -1) return [];
  const brace = src.indexOf("{", open);
  if (brace === -1 || src.slice(open, brace).includes(")")) return [];
  // Brace-scan from the first `{` to its match.
  let depth = 0, end = -1;
  for (let i = brace; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end === -1) return [];
  const inner = src.slice(brace + 1, end);

  const out = [];
  // Split on top-level commas only (object/array defaults can contain commas).
  depth = 0;
  let cur = "";
  for (const ch of inner) {
    if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out
    .map((part) => {
      const eq = part.indexOf("=");
      let name = (eq === -1 ? part : part.slice(0, eq)).trim();
      if (!name || name.startsWith("...")) return null;
      // `protected: prot` renames the key on the way in; the caller still
      // sends `protected`. Slicing at the colon also yields the right key for
      // a nested pattern (`opts: { a }` -> `opts`).
      const colon = name.indexOf(":");
      if (colon !== -1) name = name.slice(0, colon).trim();
      if (!PARAM_NAME.test(name)) return null;
      let def;
      if (eq !== -1) {
        const raw = part.slice(eq + 1).trim();
        // A default that is not a literal (`NPK_DEFAULT_SOURCES.urea_n_pct`)
        // is source text, not a value; advertising it handed an agent a string
        // the compute would read as NaN, so it is left undefined.
        try { def = JSON.parse(raw.replace(/'/g, '"')); } catch { def = undefined; }
      }
      // `hasDefault` separates "no default at all" from "a default that is not a
      // literal"; both leave `default` undefined, and only the first is a
      // required input.
      return { name, default: def, hasDefault: eq !== -1 };
    })
    .filter(Boolean);
}

// Whether a compute's parameter list is CLOSED -- a plain object destructure
// with no rest element, so the keys it accepts are exactly the ones named.
//
// `computeGeometry({ shape, ...args })` is not closed: it reads a different set
// of keys per shape, and every one of them is legitimate. `computeRentVsBuy(inp)`
// takes a bare object and is not closed either. Neither can be checked against a
// key list, so neither is.
function acceptsOnlyNamedKeys(fn) {
  const src = stripComments(fn.toString());
  const open = src.indexOf("(");
  if (open === -1) return false;
  const brace = src.indexOf("{", open);
  if (brace === -1 || src.slice(open, brace).includes(")")) return false;
  let depth = 0, end = -1;
  for (let i = brace; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end === -1) return false;
  return !src.slice(brace + 1, end).includes("...");
}

// spec-v1190 companion: an input key the compute cannot receive.
//
// `run` spreads the caller's object into the compute, so a key the destructure
// does not name is dropped without a word and the tile answers from its
// defaults -- a confident number built on a value the caller believes it
// supplied. A misspelled `Rr` for `R`, or the key the tile's own PAGE shows for
// one of the four calculators whose renderer converts units at the boundary
// (`ambient_F` where the compute takes `ambient_C`), both landed that way.
//
// Advisory, like the range warnings beside it: the compute is total and still
// returns, but the caller is told which of its values never arrived.
function validateKnownKeys(fn, inputs, advertised) {
  const warnings = [];
  if (!inputs || !advertised || !advertised.size) return warnings;
  if (!acceptsOnlyNamedKeys(fn)) return warnings;
  for (const key of Object.keys(inputs)) {
    if (advertised.has(key)) continue;
    warnings.push({
      key, rule: "unknown",
      message: `"${key}" is not an input of this calculator; it was ignored and the ` +
        `default was used. Call describe_calculator for the keys it accepts.`,
    });
  }
  return warnings;
}

export async function search({ query = "", trade = "", limit = 30 } = {}) {
  const { TOOLS, aliases } = await load();
  const q = String(query).toLowerCase().trim();
  const tr = String(trade).toLowerCase().trim();

  // No filters: return a trade overview instead of dumping the whole catalog.
  if (!q && !tr) {
    const counts = new Map();
    for (const t of TOOLS) for (const x of t.trades) counts.set(x, (counts.get(x) || 0) + 1);
    return {
      total: TOOLS.length,
      hint: "Pass `query` (keyword) and/or `trade` to filter. Trades below.",
      trades: [...counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ trade: name, count })),
    };
  }

  const pool = tr
    ? TOOLS.filter((t) => t.trades.some((x) => x.toLowerCase().includes(tr)))
    : TOOLS;

  // spec-v589: the browser combobox's deterministic NL ranker, shared via
  // search-discovery.js so agent and browser recall cannot drift. If the
  // query normalizes to nothing (stopwords only) or ranks nothing, fall back
  // to the shared pass the combobox uses in the same situation.
  let matches = null;
  if (q) {
    const { tokens } = normalizeQuery(q);
    if (tokens.length) {
      const ranked = rankTools(tokens, pool, aliases, { limit: pool.length });
      if (ranked.length) matches = ranked.map((r) => r.tool);
    }
  }
  if (!matches) {
    // One shared pass, in search-discovery.js, so the two doors cannot answer
    // a digit-led query differently -- which they did, on 287 of the 500 such
    // queries the alias file implies, for as long as each door wrote its own.
    // Uncapped here so `total` still counts every match; the slice below is
    // what limits the reply, and the shared order makes that slice a prefix of
    // what the browser shows.
    // A trade filter with no query is a browse, not a search: the whole pool.
    matches = q ? fallbackSearch(q, pool, aliases, pool.length) : pool;
  }

  return {
    total: matches.length,
    returned: Math.min(matches.length, limit),
    results: matches.slice(0, limit).map((t) => ({
      id: t.id, name: t.name, group: t.group, trades: t.trades, desc: t.desc,
    })),
  };
}

// The caption the calculator prints beside a field on its own page, for an
// input the door would otherwise advertise with no human text at all.
//
// 102 inputs were in that state: `concrete.length_ft` came back as a bare key
// while the page beside it said "Length (ft)", and -- the ones that actually
// cost an agent the call -- every list-shaped input said nothing about its
// format. "Motors, one per line as FLC,branch-device (A)", "Cut list, one line
// per size as length,quantity", "Courses, one per line as azimuth_deg,distance
// (>= 2)": an agent cannot guess any of that from `motors`, and the door had it
// all along. The website's tile shells and build-field-index already read these
// captions; `describe` was the surface withholding them.
//
// WHY THIS IS SAFE HERE, where `inputLabels`' own note says the extracted
// labels must stay out of the input list: that rule guards against taking KEYS
// from the label maps, since a caption naming a field `run` cannot honor would
// advertise an input that does not exist. Nothing here takes a key from them.
// Every key is already a destructured parameter of the runnable compute, read
// off the signature, and only its label is looked up. That is the input-side
// form of the discipline `captionedOutputs` applies on the output side: caption
// only what the tile is observed to carry.
function pageCaption(id, key) {
  const l = (BESPOKE_LABELS[id] && BESPOKE_LABELS[id][key])
    || (CURATED_INPUT_LABELS[id] && CURATED_INPUT_LABELS[id][key]);
  return typeof l === "string" && l.trim() ? l.trim() : null;
}

const { CONDITIONAL_KINDS, CONDITIONAL_ATTRS = {}, CONDITIONAL_LABELS = {} } = await import(new URL("../test/fixtures/conditional-kinds.js", import.meta.url).href);
// The shard-backed tiles (SHARD_COMPUTES above) are invisible to that
// generator too: it spies the compute-map entry, and magnetic-declination's is
// a wiring stub the page never calls. Their page bounds are written here by
// hand, and test/unit/conditional-attrs.test.js replays each one past its limit
// against the real engine and expects a refusal.
export const SHARD_ATTRS = {
  "magnetic-declination": {
    lat_deg: { min: "-90", max: "90" },
    lon_deg: { min: "-180", max: "180" },
    bearing_deg: { min: "0", max: "360" },
  },
};
const DOOR_ATTRS = { ...CONDITIONAL_ATTRS, ...SHARD_ATTRS };

export async function describe({ id } = {}) {
  const { COMPUTE_MAP, RENDERER_MAP, examples, byId, modCache } = await load();
  const meta = byId.get(id);
  if (!meta) throw new Error(`unknown calculator id: ${JSON.stringify(id)}. Call search_calculators to find one.`);

  const reg = COMPUTE_MAP[id];
  const exRows = examples.get(id) || [];
  const ex = exRows[0];
  const out = {
    id, name: meta.name, group: meta.group, trades: meta.trades, desc: meta.desc,
    runnable: Boolean(reg),
  };

  if (reg) {
    const fn = await importCompute(reg, modCache);
    // Prefer the renderer's field descriptor (labels, select options, units in
    // the label, min/max in attrs); fall back to compute-param introspection
    // (names + defaults only) for tiles whose renderer is still bespoke.
    const rawSchema = await readSchema(id, RENDERER_MAP, modCache);
    const schema = schemaIfConsistent(rawSchema, fn);
    if (schema) {
      // A partially-mapped renderer schema (e.g. a select tile whose other
      // inputs the extractor could not resolve) is completed from the compute
      // function's parameters, so `describe` advertises the full input set --
      // rich descriptors where known, plain param entries for the rest -- and
      // never under-reports an input an agent must supply.
      const known = new Set(schema.inputs.map((f) => f.key));
      const extra = introspectInputs(fn)
        .filter((p) => !known.has(p.name))
        .map((p) => ({ key: p.name, label: pageCaption(id, p.name), kind: null, options: null, default: p.default ?? null, attrs: null }));
      out.inputs = extra.length ? [...schema.inputs, ...extra] : schema.inputs;
      out.outputs = describeOutputs(schema);
      out.inputs_source = "renderer";
    } else {
      out.inputs = introspectInputs(fn)
        .map((p) => { const l = pageCaption(id, p.name); return l ? { ...p, label: l } : p; });
      out.inputs_source = "compute";
    }
    if (!out.outputs) {
      // The worked example is this tile's own verified input set, so the keys
      // it produces are the keys the tile answers with.
      let exResult = null;
      if (ex && ex.inputs) { try { exResult = fn({ ...ex.inputs }); } catch { exResult = null; } }
      const captioned = captionedOutputs(await outputLabels(id), exResult);
      if (captioned) out.outputs = captioned.map((o) => ({ ...o, unit: null }));
      out.outputs_source = captioned ? "captions" : null;
    } else {
      out.outputs_source = "renderer";
    }
    // Some computes cannot be read from their signature at all: a few take a
    // bare object (`computeRentVsBuy(inp)`) and a few collect a shape-dependent
    // key set through a rest element (`{ shape, ...args }`). Introspection
    // returns nothing or almost nothing for these, and the door was advertising
    // an empty input list for tiles that need thirteen values.
    //
    // The publisher-verified worked example is a complete, valid input set for
    // exactly this tile, authored separately from the signature. Any key it
    // sets that nothing else advertises is added, so `describe` still names
    // every value a caller must supply. These carry no label or default --
    // the example itself, returned alongside, is what shows their shape.
    if (ex && ex.inputs) {
      const rich = out.inputs_source === "renderer";
      const known = new Set((out.inputs || []).map((f) => f.name ?? f.key));
      const fromExample = Object.keys(ex.inputs)
        .filter((k) => !known.has(k))
        .map((k) => (rich
          ? { key: k, label: null, kind: null, options: null, default: null, attrs: null }
          : { name: k, default: undefined }));
      if (fromExample.length) out.inputs = [...(out.inputs || []), ...fromExample];
    }
    // The kind of an input the renderer builds inside a MODE BRANCH.
    // extract-bespoke-schemas.mjs reads a render function's source and so reads
    // one branch of a mode select, which left concrete's column and footing
    // dimensions, metal-weight's per-profile dimensions and 30 params in all
    // with no kind -- and no other witness could reach them either, since the
    // worked example exercises one shape and they carry no literal default.
    // scripts/extract-conditional-kinds.mjs recovers them by DRIVING the page.
    // Merged only where there is no kind already, so nothing the schema, the
    // example or a default already types can move.
    // The generator must see this list BEFORE the merge, or it is not
    // idempotent: publishing a kind removes that param from its own target
    // list, so a second run would emit an empty fixture and --check would call
    // a freshly written file stale. scripts/extract-conditional-kinds.mjs sets
    // this for the child process that dumps the targets, and nothing else does.
    if (Array.isArray(out.inputs) && CONDITIONAL_KINDS[id] && !process.env.ROUGHLOGIC_RAW_KINDS) {
      const extra = CONDITIONAL_KINDS[id];
      out.inputs = out.inputs.map((f) => {
        const key = f && (f.key ?? f.name);
        if (!f || f.kind || !key || !(key in extra)) return f;
        return { ...f, kind: extra[key] };
      });
    }
    // The min/max of those same mode-branch controls, published by the same
    // script only where the compute was measured to refuse a value past them.
    // Merged only where describe() carries no attrs, so a declared bound never moves.
    if (Array.isArray(out.inputs) && DOOR_ATTRS[id] && !process.env.ROUGHLOGIC_RAW_KINDS) {
      const extra = DOOR_ATTRS[id];
      out.inputs = out.inputs.map((f) => {
        const key = f && (f.key ?? f.name);
        if (!f || f.attrs || !key || !(key in extra)) return f;
        return { ...f, attrs: { ...extra[key] } };
      });
    }
    // One name for the key, on every descriptor. Two shapes reach this point:
    // a renderer schema names its field `key`, and an input recovered from a
    // compute signature names it `name`. Both ARE the key a caller sends, and
    // `inputs_source` says which shape it is -- but the published outputSchema
    // tells an agent to read `key`, so on the 40 tiles that degrade to
    // signature introspection (105 inputs: pv-performance-ratio's eleven loss
    // factors, loan-limits' county, bridge-formula's axle arrays) an agent
    // following the contract read `undefined` and had nothing to send.
    //
    // Every reader INSIDE this repo already defended itself with
    // `field.key ?? field.name` -- build-field-index, check-both-doors -- which
    // is why no gate ever saw it: the door's own consumers worked around a
    // contract its outside callers could not. `key` is added here rather than
    // in introspectInputs so `name` keeps working for anything built on it.
    if (Array.isArray(out.inputs)) {
      out.inputs = out.inputs.map((f) =>
        (f && f.key === undefined && typeof f.name === "string" ? { key: f.name, ...f } : f));
    }
    // spec-v1185: the cited section + formula shown in the browser, retained on
    // the schema even for the unit-wrapper tiles whose inputs degrade.
    out._citationText = (rawSchema && rawSchema.citation) || RENDERER_CITATIONS[id] || null;
    out._scope = rawSchema && rawSchema.scope ? rawSchema.scope : null;
  }
  const exView = (row) => ({
    inputs: row.inputs,
    outputs: Object.fromEntries(Object.entries(row.outputs).map(([k, v]) => [k, v.value])),
    source: [row.source_publisher, row.source_title, row.source_section_or_page].filter((s) => s && s !== "n/a").join(" — "),
  });
  if (ex) {
    // spec-v1193: the full example gallery — every case the tile's authors
    // demonstrate — with the first row kept as `example`/`source` aliases.
    out.examples = exRows.map(exView);
    out.example = { inputs: ex.inputs, outputs: exView(ex).outputs };
    out.source = exView(ex).source;
  }
  // spec-v1185: structured attribution and navigation. The citation names the
  // source and locator the site already shows (never the copyrighted table
  // contents); related resolves the curated cross-links to names, dropping any
  // dangling id (a spec's related list can point at a never-landed tile).
  out.citation = {
    text: out._citationText || null,
    publisher: ex ? ex.source_publisher : null,
    title: ex ? ex.source_title : null,
    locator: ex ? ex.source_section_or_page : null,
  };
  out.scope_note = out._scope || null;
  out.related = (RELATED[id] || [])
    .map((rid) => (byId.get(rid) ? { id: rid, name: byId.get(rid).name } : null))
    .filter(Boolean);
  delete out._citationText;
  delete out._scope;
  // spec-v1190: the simplified-screening banner a person sees above the inputs
  // ("Not a Manual J load calculation"), when this tile has one.
  out.limitation = getLimitationCopy(id) || null;
  return out;
}

// The human field labels the browser prints above each input ("Length one-way
// (ft)"), keyed by the field name `run` takes. The static tile shells read this
// so the worked example on a page names its inputs the way the calculator does,
// instead of showing only the machine key. Tiles whose renderer carries no
// schema -- or whose schema keys diverge from the compute params, the same
// consistency rule `describe` applies -- return {} and the shell falls back to
// the key. Never throws: a shell build must not fail on an unknown id.
export async function inputLabels(id) {
  const { COMPUTE_MAP, RENDERER_MAP, modCache } = await load();
  const reg = COMPUTE_MAP[id];
  if (!reg) return {};
  // The statically-extracted labels are the floor; a consistent renderer schema
  // overrides them, since it is the renderer's own descriptor rather than a
  // parse of it.
  // The captions recovered by driving a mode-branch page are the lowest floor.
  const out = { ...(CONDITIONAL_LABELS[id] || {}), ...(CURATED_INPUT_LABELS[id] || {}), ...(BESPOKE_LABELS[id] || {}) };
  try {
    const fn = await importCompute(reg, modCache);
    const schema = schemaIfConsistent(await readSchema(id, RENDERER_MAP, modCache), fn);
    if (schema) {
      for (const f of schema.inputs) {
        if (f && f.key && typeof f.label === "string" && f.label.trim()) out[f.key] = f.label.trim();
      }
    }
  } catch { /* keep whatever the extracted labels gave us */ }
  return out;
}

// Which compute result key a schema output descriptor actually captions.
//
// A declarative renderer describes each output line by its DISPLAY id ("v",
// "cf"), not by a result key, so taking that id at face value names almost
// nothing -- and once named the wrong number. The honest source is the line's
// own formatter, `value: (r) => fmt(r.tank_volume_gal, 0) + " gal"`, which says
// which result the caption sits above.
//
// A key the formatter only TESTS -- `r.heating ? "heating: " : ""` -- picks the
// wording rather than reporting a number, so it is not one of the line's
// answers. Dropping those is what lets "Total coil load" reach `q_btuh` instead
// of stopping at the `heating` flag in front of it.
const COND_REF = /(!\s*)?\br\.([A-Za-z_$][\w$]*)\s*(\?|===|!==|==|!=|>=|<=|>|<|&&|\|\|)?/g;

// A caption that is a bare judgment ("Verdict", "Check") or a question is the
// name of a conclusion. Where the line reports one thing that IS the
// conclusion, that is exactly right -- "Verdict PASS". Where the line states
// the conclusion in words and carries a number along inside the sentence
// ("FAILS: area by 3 sq in"), the caption belongs to the sentence, and putting
// it over the 3 names something the reader cannot see.
const NOT_A_QUANTITY = new Set(["verdict", "status", "check", "result", "count", "note"]);

function schemaOutputKey(o, label) {
  if (typeof o.format !== "function") return o.key || null;
  const src = o.format.toString();
  const all = [], shown = [];
  for (const m of src.matchAll(COND_REF)) {
    const [, negated, key, operator] = m;
    // `r.error` / `r.message` is the failure branch borrowing a line whose
    // caption belongs to the value it shows when things go right.
    if (key === "error" || key === "message") continue;
    if (!all.includes(key)) all.push(key);
    if (negated || operator) continue;
    if (!shown.includes(key)) shown.push(key);
  }
  // A conclusion-caption is only trustworthy when the line has one subject.
  if (all.length > 1 && (label.endsWith("?") || NOT_A_QUANTITY.has(label.toLowerCase()))) return null;
  // One number, one caption. A line that reports a single key as words
  // (`r.pass ? "PASS" : "FAIL"`) tests it and shows nothing else, so that key
  // is still what the caption is about.
  if (shown.length === 1) return shown[0];
  if (shown.length === 0) return all.length === 1 ? all[0] : null;
  // Several answers on one line ("12 x 8 = 96 panels"): the caption belongs to
  // the whole line unless the author's own display id repeats the value it
  // leads with, which is them naming it.
  return o.key === shown[0] ? shown[0] : null;
}

// The answer-side counterpart of inputLabels: the caption the calculator prints
// above each output, keyed by the compute result key. A renderer schema's own
// output descriptors win where they name a real result key; the extracted
// captions cover the hand-written renderers, which are most of the catalog.
export async function outputLabels(id) {
  const { COMPUTE_MAP, RENDERER_MAP, modCache } = await load();
  const reg = COMPUTE_MAP[id];
  if (!reg) return {};
  const out = { ...(CURATED_OUTPUT_LABELS[id] || {}), ...(BESPOKE_OUTPUT_LABELS[id] || {}) };
  try {
    const fn = await importCompute(reg, modCache);
    const schema = schemaIfConsistent(await readSchema(id, RENDERER_MAP, modCache), fn);
    if (schema && Array.isArray(schema.outputs)) {
      const claimed = new Map();
      for (const o of schema.outputs) {
        if (!o || typeof o.label !== "string" || !o.label.trim()) continue;
        const label = o.label.trim();
        const key = schemaOutputKey(o, label);
        if (!key) continue;
        // Two lines writing the same result disagree about what it is called;
        // the bare key says less than a coin flip between them.
        if (claimed.has(key)) { if (claimed.get(key) !== label) claimed.set(key, null); continue; }
        claimed.set(key, label);
      }
      // One caption over two different numbers names neither of them.
      const uses = new Map();
      for (const label of claimed.values()) if (label) uses.set(label, (uses.get(label) || 0) + 1);
      for (const [key, label] of claimed) {
        if (label && uses.get(label) === 1) out[key] = label;
      }
    }
  } catch { /* keep whatever the extracted captions gave us */ }
  return out;
}

// The answer STRING the calculator prints for each result key -- the number
// with the unit and any wording attached to it ("24.4 A", "$1,200/yr", "PASS").
// `outputLabels` names an answer; this says what the answer reads like once the
// renderer has formatted it. Only lines the schema resolves to exactly one
// result key are reported, so a display can never be attributed to a number it
// is not about. Bespoke (hand-written) renderers have no format closure and
// return nothing here; their answers stay bare.
// The text a hand-written renderer wraps around an answer -- `{ prefix, suffix }`
// per result key, statically extracted from the renderer's own display
// expression. `outputDisplays` covers the renderers that carry a format
// closure; this covers the rest, for a caller that has the number already.
export function outputUnits(id) {
  return BESPOKE_OUTPUT_UNITS[id] || {};
}

// The two words a hand-written renderer prints for a BOOLEAN answer, keyed by
// result key: `{ t, f }`. A worked example records a boolean as 0 or 1, so the
// tile page printed `PMI required? 0` where the calculator says "No".
export function outputBooleans(id) {
  return BESPOKE_OUTPUT_BOOLS[id] || {};
}

// Assemble the answer STRING a hand-written renderer prints, from the affixes
// `outputUnits` extracted: prefix + number + suffix, at the tile's own
// precision. This is the one implementation -- `scripts/build-shells.mjs`
// prints the tile pages with it and `run` returns it -- so an agent and a
// reader cannot be shown a differently-formatted answer for the same number.
//
// `val` is the caller's default rendering of `raw`, used when the tile states
// no digit count. Returns null when there is nothing to add, so the caller can
// fall back rather than print a bare number dressed as a formatted one.
export function formatWithUnit(unit, raw, val, caption) {
  if (!unit || (!unit.prefix && !unit.suffix)) return null;
  // `scale` is the factor the renderer applies before printing -- the x100 that
  // turns a 0.6 ratio into the 60% its page shows. Applying it here is what
  // lets the unit be kept at all: without it the choice was a wrong number
  // ("0.6%") or a bare one ("0.6").
  let body;
  if (typeof raw === "number" && typeof unit.scale === "number") {
    const v = raw * unit.scale;
    body = atToolPrecision(v, String(v), unit.digits);
  } else if (typeof raw === "number") {
    body = atToolPrecision(raw, val, unit.digits);
  } else {
    body = val;
  }
  if (body === "" || body == null) return null;
  return (unit.prefix || "") + body + withoutRepeat(unit.suffix, caption);
}

// A suffix the caption already says would stutter: "Total loss db" then "3 db".
// "cal/cm²" and "cal/cm^2" are the same unit spelled two ways. Exported because
// the tile pages apply the same guard to a renderer's own formatted string.
export function withoutRepeat(suffix, label) {
  if (!suffix || !label) return suffix || "";
  const flat = (x) => String(x).replace(/\u00b2/g, "^2").replace(/\u00b3/g, "^3").toLowerCase();
  const token = flat(suffix.trim().replace(/^[^A-Za-z0-9\u00b2\u00b3]+|[^A-Za-z0-9^/%\u00b2\u00b3-]+$/g, ""));
  if (!token) return suffix;
  const hay = flat(label);
  const re = new RegExp("(^|[^a-z0-9])" + token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)");
  return re.test(hay) ? "" : suffix;
}

// A raw number carries full precision; the calculator rounds before showing it.
// "Simple payback 1.52625" where the tool says "1.5" quotes a precision the
// tool never claimed. Only ever rounds DOWN to the tool's decimals -- padding a
// clean 5 out to 5.0000 would read worse, not better.
function atToolPrecision(raw, val, digits) {
  if (typeof digits !== "number" || !Number.isFinite(raw) || Math.abs(raw) >= 1e15) return val;
  const shownDecimals = (String(raw).split(".")[1] || "").length;
  if (shownDecimals <= digits) return val;
  return raw.toFixed(digits);
}

export async function outputDisplays(id, inputs) {
  const { COMPUTE_MAP, RENDERER_MAP, modCache } = await load();
  const reg = COMPUTE_MAP[id];
  if (!reg) return {};
  const out = {};
  try {
    const fn = await importCompute(reg, modCache);
    const schema = schemaIfConsistent(await readSchema(id, RENDERER_MAP, modCache), fn);
    if (!schema || !Array.isArray(schema.outputs)) return out;
    const result = fn({ ...(inputs || {}) });
    if (!result || result.error) return out;
    for (const o of schema.outputs) {
      if (!o || typeof o.format !== "function") continue;
      const label = typeof o.label === "string" ? o.label.trim() : "";
      const key = schemaOutputKey(o, label);
      if (!key || key in out) continue;
      let display = null;
      try { const s = o.format(result); if (typeof s === "string" || typeof s === "number") display = String(s); } catch { display = null; }
      if (display) out[key] = display;
    }
  } catch { /* a tile whose renderer will not import keeps its bare answers */ }
  return out;
}

// The inputs a call left out that the compute cannot fill in: a key the tile's
// own worked example supplies, absent from the call, whose parameter declares
// no default. A parameter WITH a default is optional and is never listed.
function missingInputs(fn, args, exampleRows) {
  const example = exampleRows && exampleRows[0] ? exampleRows[0].inputs || {} : {};
  const hasDefault = new Map(introspectInputs(fn).map((p) => [p.name, p.hasDefault]));
  if (!hasDefault.size) return [];
  const given = args && typeof args === "object" ? args : {};
  return Object.keys(example).filter((k) => !(k in given) && hasDefault.get(k) === false);
}

export async function run({ id, inputs } = {}) {
  const { COMPUTE_MAP, RENDERER_MAP, examples, modCache, byId } = await load();
  if (!byId.has(id)) throw new Error(`unknown calculator id: ${JSON.stringify(id)}. Call search_calculators to find one.`);
  const reg = COMPUTE_MAP[id];
  if (!reg) throw new Error(`calculator "${id}" has no compute function wired (reference/lookup tile)`);

  const fn = await importCompute(reg, modCache);
  // If the caller passes no inputs, fall back to the worked example so a bare
  // run still demonstrates the tile.
  let usedExample = false;
  let args = inputs;
  if (args == null || (typeof args === "object" && Object.keys(args).length === 0)) {
    const rows = examples.get(id);
    if (rows && rows[0]) { args = rows[0].inputs; usedExample = true; }
  }
  // spec-v1184: reject an out-of-set select value with the allowed values
  // named, rather than coercing a bad enum into a wrong number. Only enforced
  // for caller-supplied inputs (the worked example is already valid) and only
  // where the tile's renderer exposes a schema.
  const schema = schemaIfConsistent(await readSchema(id, RENDERER_MAP, modCache), fn);
  if (!usedExample) args = validateSelects(schema, args);
  if (!usedExample) args = coerceNumericStrings(schema, args, examples.get(id), fn);
  // A null on a field whose page box is prefilled is that box left as it is,
  // the way answerQuery already sends it (omitted): the compute's default then
  // applies. A destructuring default never fires on null, so `run` answered
  // 479 such fields with a silent 0 -- compound interest on no principal
  // (2026-12-12). Fields whose default is itself null (ohms-law) keep their
  // null; inputDefaults excludes them. Named in `defaulted`.
  let nullDefaulted = [];
  if (!usedExample && args && typeof args === "object") {
    const dflt = await inputDefaults(id);
    // A blank string too, in a list or a checkbox (gas-pipe candidate sizes
    // printed "larger than undefined") -- not in a text box, where the page
    // itself sends "" and the compute's answer to it is the page's.
    const textKind = new Set((schema ? schema.inputs : []).filter((f) => f.kind === "text" || f.kind === "textarea").map((f) => f.key));
    nullDefaulted = Object.keys(args).filter((k) => (args[k] === null || (typeof args[k] === "string" && args[k].trim() === "" && !textKind.has(k))) && dflt.has(k));
    if (nullDefaulted.length) { args = { ...args }; for (const k of nullDefaulted) delete args[k]; }
  }
  // A caller can omit any input. A parameter with no default is then
  // `undefined`, and until 2026-10-09 the door passed that straight through:
  // five computes threw (voltage-drop with no material), and about 80 more
  // returned NaN, which JSON prints as null beside whatever verdict string the
  // compute still built (voltage-drop said "within advisory" for a null drop).
  // Now a throw becomes an error, a non-finite answer becomes an error, and
  // every omitted input that has no default is named in a warning.
  const missing = usedExample ? [] : missingInputs(fn, args, examples.get(id));
  const missingNote = missing.length ? " Not supplied: " + missing.join(", ") + "." : "";
  let result;
  try {
    result = fn({ ...(args || {}) });
  } catch (e) {
    result = { error: "The calculator could not run on these inputs (" + String(e && e.message ? e.message : e) + ")." + missingNote + " Call describe_calculator for the inputs it needs." };
  }
  // NaN is never an answer. An INFINITE value sometimes is one by design
  // (exterior-opening-protection returns Infinity with no_limit: true past the
  // fire separation distance where openings are unlimited), so it is kept and
  // flagged in a warning rather than refused; JSON prints it as null.
  let unbounded = [];
  if (result && typeof result === "object" && !result.error) {
    // Looked for at any depth: a list tile reports per-row figures in a nested array.
    const walk = (v, path, test, hits) => {
      if (typeof v === "number") { if (test(v)) hits.push(path); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`, test, hits));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, test, hits);
      return hits;
    };
    const nan = walk(result, "", Number.isNaN, []);
    if (nan.length) result = { error: "The calculator did not produce a finite value for " + nan.slice(0, 6).join(", ") + "." + missingNote + " Call describe_calculator for the inputs it needs." };
    else unbounded = walk(result, "", (v) => v === Infinity || v === -Infinity, []).slice(0, 12);
  }
  const out = { id, inputs: args || {}, usedExample, result, ...(nullDefaulted.length ? { defaulted: nullDefaulted } : {}) };
  // spec-v1189: alongside the raw result, the rendered outputs a person sees —
  // each with its unit and the formatted display string.
  const outputs = renderOutputs(schema, result);
  if (outputs) out.outputs = outputs;
  else {
    // A bespoke renderer has no schema and no format closure, but its printed
    // captions name the numbers. Only keys this result actually carries are
    // reported, so a caption is never attached to an absent value.
    const captioned = captionedOutputs(await outputLabels(id), result);
    // A BOOLEAN answer is the exception, and it is not a reconstruction: the
    // renderer states both words as literals (`flag ? "PASS" : "FAIL"`), so the
    // string for the state this result is in is exactly what the page prints --
    // verified against the rendered pages, 15 of 15 identical. Numbers are the
    // ones that cannot be rebuilt.
    //
    // Deliberately no `display` for anything else. Rebuilding one as prefix + raw + suffix was
    // measured against the tile pages twice. The first attempt matched 892 of
    // 980 rows, and the misses were real defects -- an affix sitting around a
    // display expression that SCALES the value first, which is now recorded and
    // fixed. Re-measured after that fix it is 1,061 of 1,151, and the remaining
    // 90 are a different, duller problem: the renderers' own `fmt` groups
    // thousands ("$81,939.67" against a rebuilt "$81939.67") and plenty of
    // lines print two numbers at once ("0.500 ft (6.00 in)"). Neither is
    // recoverable from an affix, so the door states what it knows -- the
    // caption names the number, `result` is the number -- and invents nothing
    // in between. `outputUnits(id)` exposes the affixes for a caller that wants
    // to format its own.
    if (captioned) {
      const words = outputBooleans(id);
      out.outputs = captioned.map((o) => {
        const v = result[o.key];
        const w = words[o.key];
        const display = (typeof v === "boolean" && w) ? (v ? w.t : w.f) : null;
        return { ...o, unit: null, display };
      });
    }
  }
  // spec-v1190: advisory range warnings for caller-supplied numbers, and the
  // tile's limitation banner. A verified worked example is in-range by
  // construction, so only caller inputs are checked.
  // The keys the door advertises are the keys `run` can honor: schema fields
  // where the tile has a consistent one, the compute's own parameters
  // otherwise, plus anything the worked example names for a signature that
  // cannot be read. A verified example is correct by construction, so only
  // caller-supplied inputs are checked.
  out.warnings = usedExample
    ? []
    : unbounded.map((key) => ({ key, rule: "unbounded", message: `"${key}" is infinite (unlimited, or a division by zero); JSON prints it as null. Read the result's flags and verdict text for which.` })).concat(missing.map((key) => ({ key, rule: "missing", message: `"${key}" was not supplied and has no default, so the calculator read it as blank. Call describe_calculator for the inputs it takes.` }))).concat(validateNumbers(withConditionalAttrs(id, schema), args)).concat(
      validateKnownKeys(
        fn,
        args,
        new Set((await describe({ id })).inputs?.map((f) => f.name ?? f.key) || []),
      ),
    );
  const steps = await stepsFor(id, schema, args, result, await describe({ id }));
  if (steps) out.steps = steps;
  out.limitation = getLimitationCopy(id) || null;
  return out;
}

// spec-v1972: "Show the steps" on the agent door. The rows are the website
// panel's own (steps-panel.js stepRows): the inputs as the compute received
// them, under their field labels, then every finite number the compute
// returned that humanizeKey can caption. A tile with a consistent renderer
// schema uses its field list, as the declarative panel does; any other tile
// labels the inputs it was given from the same captions describe() reports,
// which is the door's equivalent of the hand-written panel reading <label for>
// off the page. An error result has no steps, and a key with no caption is
// left out rather than guessed.
async function stepsFor(id, schema, args, result, described) {
  if (!result || typeof result !== "object" || result.error) return null;
  // The COMPLETED field list, not the raw schema.
  //
  // `describe` completes a partial renderer schema from the compute's own
  // parameters and the caption the tile prints beside each field; this used
  // `schema.inputs` alone, so every input the extractor could not map was
  // missing from the steps even though the door advertises it and knows its
  // caption. 33 rows on 27 tiles, and they were the rows that matter: the cut
  // list, the motor schedule, the traverse courses, concrete's own length,
  // width and thickness. An agent asked to defend an answer could not see the
  // values it had supplied.
  let fields = null;
  if (described && Array.isArray(described.inputs)) {
    const labelled = described.inputs.filter((f) => f && f.key && typeof f.label === "string" && f.label.trim());
    if (labelled.length) fields = labelled;
  }
  if (!fields) fields = schema ? schema.inputs : null;
  if (!fields) {
    const labels = await inputLabels(id);
    fields = Object.keys(args || {})
      .filter((k) => typeof labels[k] === "string" && labels[k].trim())
      .map((k) => ({ key: k, label: labels[k].trim() }));
  }
  return stepRows(fields, args || {}, result, humanizeKey);
}

// spec-v1344: answer a plain-language question in ONE call.
//
// An agent that already knows the values -- because the user's question
// contained them -- still needed three round trips: search to pick a tile,
// describe to learn its input keys, run to compute, re-typing values it had
// written out itself. If a large share of this site's traffic is agents, that
// is the highest-leverage thing in the whole one-box program.
//
// The field descriptors come from data/fields/<bucket>.json -- the SAME shards
// the browser reads, including the spec-v1342 `r` (required) flags. Reading
// them rather than re-projecting describe()'s output means an agent and a
// person cannot disagree about what a tile needs. A missing shard degrades to
// a projection of describe(), minus requiredness.
// A value a numeric extractor can be trusted to recover from a typed question:
// a number, or a string that is entirely one. A list, a date, a coded token or
// a paragraph is not, however numeric it looks at the front.
function isPlainNumber(v) {
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v !== "string") return false;
  const t = v.trim();
  return t !== "" && Number.isFinite(Number(t));
}

// The question OPENS with a calculator's whole published name and every word
// after it is one of that calculator's own field labels, select options or
// units (or a number or connective): "Voltage Drop Phase single, Material
// copper, AWG 10, Length one-way 150 ft, ...". Measured 2026-11-16: 318 of
// 2,243 tiles asked that way, by their own name and their own labelled
// example, were answered by a different calculator or by NO_MATCH, because
// the ranker's name-first signal requires the rest to be numbers only, and
// coverage then rewarded whichever sibling matched more of the field words.
// A leftover word that is NOT this tile's ("friction loss 200 ft of hose")
// is the reader narrowing, and the ranker decides as before. Longest name wins.
const NAME_QUESTION_WORDS = new Set(["how", "many", "much", "long", "what", "which", "when", "where", "why", "is", "can", "do", "does", "should", "a", "an", "the"]);
const NAME_FIELD_CONNECTIVES = new Set(["a", "an", "and", "at", "by", "for", "in", "is", "of", "on", "or", "per", "the", "to", "with", "x"]);
async function nameThenOwnFields(q, byId) {
  const toks = String(q).toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean);
  if (toks.length < 3) return null;
  // Whole names first, longest first; then names the question only BEGINS
  // ("Service Load ..." opens three calculators), where the remaining words
  // must fit exactly one of them.
  const whole = [], partial = [];
  for (const tool of byId.values()) {
    const nt = String(tool.name || "").toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean);
    if (nt.length < 2) continue;
    let k = 0;
    while (k < nt.length && k < toks.length - 1 && nt[k] === toks[k]) k++;
    if (k === nt.length) whole.push({ tool, len: k });
    // A partial name must share two words that are not question words: "How
    // Many People a Boat Can Carry" opens with "how many", and took "how many
    // amps is 3000 watts at 240 volts" from amps-watts-kva (2026-12-08).
    else if (nt.slice(0, k).filter((w) => !NAME_QUESTION_WORDS.has(w)).length >= 2) partial.push({ tool, len: k });
  }
  whole.sort((a, b) => b.len - a.len);
  const { canonicalUnit } = await import(new URL("../field-units.js", import.meta.url).href);
  const fits = async ({ tool, len }) => {
    const rows = await fieldRowsFor(tool.id, tool.group);
    if (!rows || !rows.length) return false;
    const own = new Set();
    // The query's words and the field's words must be normalized the SAME way,
    // and they were not. A query token keeps its dots while it is cut
    // (`[^a-z0-9.]+`) and loses them afterwards, so "(in. w.c.)" arrives as
    // `wc`; a label was cut on `[^a-z0-9]+`, which yields `w` and `c` and never
    // `wc`. One token the field could not match made `fits` false for the
    // calculator whose whole name the question opens with, and the match fell
    // through to a near neighbour: "Pitot Traverse Airflow from Point Readings
    // (Velocity-Averaged) ... Velocity pressure at each traverse point
    // (in. w.c.)" was answered by the velocity-pressure-to-CFM screen instead.
    // Both forms are added, so either normalization matches.
    const addWords = (s) => {
      for (const w of String(s).toLowerCase().split(/[^a-z0-9]+/)) if (w) own.add(w);
      for (const w of String(s).toLowerCase().split(/[^a-z0-9.]+/)) {
        const t = w.replace(/\./g, "");
        if (t) own.add(t);
      }
    };
    for (const r of rows) {
      addWords(r.l || "");
      for (const o of r.o || []) for (const w of String(o).toLowerCase().split(/[^a-z0-9.]+/)) if (w) own.add(w);
      if (r.u) addWords(r.u);
    }
    // Select options the field index does not carry come from the tile's own
    // contract, and a checkbox's value is a boolean word (2026-11-16: "From
    // atm", "Surcharge load near trench false", "pinned", "incl." kept 9
    // calculators from answering to their own name).
    try {
      const described = await describe({ id: tool.id });
      // Same both-forms rule as the labels above: an option value like
      // `round_4x1.25` cut on non-alphanumerics gives `4x1` and `25`, while the
      // question's own token is `4x1.25`. 112 option values carry a dot.
      for (const inp of described.inputs || []) for (const o of inp.options || []) {
        addWords(o && typeof o === "object" ? o.value : o);
      }
    } catch { /* the field rows alone */ }
    // A comma-separated segment that opens with a dropdown's or checkbox's
    // label carries that field's value after it, whatever its words are.
    // Cut the SAME way as the segment words below, or a label carrying a dot
    // never aligns: "Standard box (NEC Table 314.16(A))" gives `314` and `16`
    // here and `314.16` there, so the prefix match fails and the dropdown's
    // value is never admitted. 15 choice labels carry a dot.
    const segWords = (t) => String(t).toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean)
      .map((x) => (/\d/.test(x) ? x : x.replace(/\./g, "")));
    const choiceLabels = rows.filter((r) => r.k === "select" || r.k === "checkbox" || r.k === "text")
      .map((r) => segWords(r.l || "")).filter((w) => w.length);
    for (const seg of String(q).toLowerCase().split(",")) {
      const w = segWords(seg);
      for (const lab of choiceLabels) {
        // the label may follow the calculator's name in the first segment
        for (let at = 0; at + lab.length <= w.length; at++) {
          if (lab.every((x, i) => w[at + i] === x)) { for (const v of w.slice(at + lab.length)) if (!/\d/.test(v)) own.add(v); break; }
        }
      }
    }
    const rest = toks.slice(len).map((t) => (/\d/.test(t) ? t : t.replace(/\./g, ""))).filter(Boolean);
    return rest.some((t) => /\d/.test(t)) && rest.every((t) => own.has(t) || NAME_FIELD_CONNECTIVES.has(t) ||
      /^[\d.]+$/.test(t) || canonicalUnit(t) !== null || (t.endsWith("s") && own.has(t.slice(0, -1))) ||
      /^(true|false|yes|no|eg)$/.test(t));
  };
  for (const c of whole) if (await fits(c)) return { id: c.tool.id, name: c.tool.name };
  if (!partial.length || partial.length > 12) return null;
  const best = Math.max(...partial.map((c) => c.len));
  const ok = [];
  for (const c of partial.filter((c) => c.len === best)) if (await fits(c)) ok.push(c);
  return ok.length === 1 ? { id: ok[0].tool.id, name: ok[0].tool.name } : null;
}

async function fieldRowsFor(id, group) {
  const { bucketFor } = await import(new URL("../field-bucket.js", import.meta.url).href);
  try {
    const url = new URL(`../data/fields/${bucketFor(group, id)}.json`, import.meta.url);
    const shard = JSON.parse(await readFile(url, "utf8"));
    if (shard && shard.tiles && shard.tiles[id]) return shard.tiles[id];
  } catch { /* fall through to the projection below */ }
  try {
    const described = await describe({ id });
    const { unitFromLabel, labelLead } = await import(new URL("../field-units.js", import.meta.url).href);
    // 379 tiles have no shard, because only a tile with a renderer schema gets
    // one. Their inputs come back from compute introspection instead: a `name`
    // and nothing else. This projection used to require `key` AND `label`, so
    // it dropped every one of them and returned an empty row list -- and a
    // question about any of those tiles could only ever answer NO_VALUES.
    //
    // The calculator's own field captions are already recovered for exactly
    // this shape (they are what the static shells print), so they supply the
    // label the introspected input lacks. An input that stays unlabelled is
    // dropped as before: those are the list-valued inputs (`loads`,
    // `conductors_by_size`) that a typed question cannot fill anyway.
    const labels = await inputLabels(id);
    const example = (described.example && described.example.inputs) || {};
    return (described.inputs || [])
      .map((f) => {
        if (!f) return null;
        const key = f.key ?? f.name;
        if (typeof key !== "string" || !key) return null;
        const label = (typeof f.label === "string" && f.label.trim()) ? f.label : labels[key];
        if (typeof label !== "string" || !label.trim()) return null;
        const row = { d: key, l: labelLead(label) };
        if (f.kind) row.k = f.kind;
        const unit = unitFromLabel(label);
        if (unit) row.u = unit;
        if (f.kind === "select" && Array.isArray(f.options)) {
          row.o = f.options.map((o) => (o && typeof o === "object" ? o.value : o)).filter((v) => v != null).map(String);
          return row;
        }
        // An introspected input carries no kind and no options, so nothing here
        // says whether it holds a plain number or something a numeric extractor
        // must not guess at. Its worked-example value does: where the tile's own
        // verified example holds a list, a multi-line block, an ISO date, or a
        // coded token ("wingwall_30_75", "1.5_inch_solid", "4:1"), the extractor
        // scrapes the first number out of the question and fills the field with
        // it. That produced 21 confidently wrong values across these tiles --
        // and a wrong value is worse than no value, because it answers.
        //
        // Such a field is kept but marked unfillable: a `select` with no options
        // is in neither of query-fill's two buckets (numberRows excludes every
        // select; selectRows requires an options array), so nothing can fill it,
        // and it surfaces by name in MISSING_INPUTS instead.
        if (!row.k && key in example && !isPlainNumber(example[key])) row.k = "select";
        // The example is a publisher-verified statement of what the tile needs,
        // so a field it sets is required. Without this, a projected tile has no
        // required fields at all and answer_query would run on whatever the
        // question happened to mention, letting the rest fall to compute
        // defaults and returning a confident number built partly from them.
        if (key in example) row.r = true;
        return row;
      })
      .filter(Boolean);
  } catch { return []; }
}

// The connective vocabulary a trade catalog shares everywhere. A match on one
// of these is not evidence that THIS tile is the one the caller meant.
// A conductor size as written: "12 awg", "#6", "4/0", "350 kcmil".
// A "#4" only beside a conductor word: "#4 rebar" is a bar.
const WIRE_SIZE_WRITTEN = /\b[1-4]\/0\b|\b\d{1,2}\s*(?:awg|gauge|ga)\b|#\s*\d{1,2}(?:\/0)?\s+(?:thhn|thwn|xhhw|wires?|conductors?|copper|cu|al|aluminum)\b|\b\d{3,4}\s*(?:kcmil|mcm)\b/i;

const TILE_NAME_NOISE = new Set([
  "calculator", "calculators", "sizing", "size", "load", "loads", "flow",
  "drop", "rate", "factor", "index", "chart", "table", "length", "weight",
  "total", "check", "tool", "from", "with", "and", "for", "the", "per",
]);

// The ranker returns its best guess however weak, so a tile is only NAMED when
// something corroborates it: either the query yielded values for it, or the
// query contains a distinctive word from its name. Without this, "what is the
// meaning of life" comes back as a confident pointer at a calculator the
// caller never asked about.
// A curated alias IS corroboration, and a stronger one than a word match.
//
// The guard below wanted the question to name the calculator, checked against
// the tile's NAME. But the alias corpus exists precisely because people do not
// use the name: someone deliberately mapped "romex ampacity" to the tile it
// answers. Measured over a 300-term sample of that corpus, 70 questions came
// back NO_MATCH -- and in 65 of them the ranker's top hit was already the
// alias's own target. The door was telling an agent "no calculator matched"
// about a phrase the catalog itself maps to that calculator.
//
// Checked against the TOP tile only, so this widens what counts as
// corroboration without widening what gets answered: a question that reaches
// the wrong tile is still refused.
// The query IS this tile's curated term, character for character -- as opposed
// to merely containing one. See the ordering note in answerQuery.
function queryIsExactCuratedAliasFor(query, id, aliases) {
  if (!id || !Array.isArray(aliases)) return false;
  const q = String(query || "").toLowerCase().trim();
  if (!q) return false;
  return aliases.some((row) => row && row.target === id && typeof row.term === "string" && row.term.toLowerCase().trim() === q);
}

// A question with its sizes taken out, for meeting a curated phrase: "a 1500
// watt space heater" meets "space heater". A length may carry its dimension
// word too: "an 18 inch log 20 ft long weigh" meets "log weigh", "a 24 inch
// oak tree 40 feet tall weigh" meets "tree weigh" (2026-12-15).
function withoutSizes(q) {
  return q.replace(/\b\d+(?:\.\d+)?\s+(?:watts?|kilowatts?|volts?|amps?|amperes?|tons?|lbs?|pounds?|gallons?|quarts?|(?:(?:inch(?:es)?|foot|feet|ft)(?:\s+(?:tall|long|high|wide|deep|thick))?)|sq\.?\s*ft|square\s+(?:feet|foot)|btus?|degrees?|horsepower)\s+(?=[a-z])/g, "");
}

function queryIsCuratedAliasFor(query, id, aliases) {
  if (!id || !Array.isArray(aliases)) return false;
  const q = String(query || "").toLowerCase().trim();
  if (!q) return false;
  // Also read with a count of things out: "bags of concrete for 10 6x6 posts"
  // meets the phrase "bags of concrete for posts" (2026-12-08). Only a count
  // before a plural; "a 12x14 room" keeps its size.
  const bare = q.replace(/\b\d+(?:\.\d+)?(?:x\d+)?(?:\s+\d+x\d+)?\s+(?=(?:[a-z]+\s+)?[a-z]+s\b)/g, "");
  // And with a figure out before a unit ABBREVIATION, which the plural rule
  // above cannot see: "what size pipe for 10 gpm" meets the phrase "what size
  // pipe for gpm" (2026-12-08). Abbreviations only, never a word that also
  // reads as a noun, so no curated phrase loses its subject.
  const bareUnit = q.replace(/\b\d+(?:\.\d+)?\s+(?=(?:gpm|gph|gpd|cfm|cfh|fpm|psi|psig|kw|kwh|mw|mbh|btu|btuh|hp|rpm|mph|va|kva|kvar|ah|awg|seer|ppm|kv)\b)/g, "");
  // And with a figure AND the unit word out when the unit is used as an
  // adjective on a following noun: "a 1500 watt space heater" meets the phrase
  // "space heater", "a 3 ton heat pump" meets "heat pump", "a 20 lb propane
  // tank" meets "propane tank" (2026-12-08). A closed list of unit words, and
  // only when a word follows, so "how many amps is a 1500 watt" keeps its watt.
  // "ft" is the same unit word as "foot", and readers write it in front of
  // the noun just as often: "what size beam for a 12 ft span" meets "what size
  // beam for a span" (2026-12-12). So are an area and a heat rating: "how
  // many solar panels to power a 2000 sq ft house" meets "...to power a
  // house", "a 100000 btu furnace" meets "a furnace" (2026-12-12). A plan size ("a 12x14 room") is NOT
  // dropped: "how many feet of baseboard for a room" is a hydronic phrase, and
  // the 12x14 is what keeps that question on trim footage.
  const bareSized = withoutSizes(q);
  for (const row of aliases) {
    if (!row || row.target !== id || typeof row.term !== "string") continue;
    const term = row.term.toLowerCase().trim();
    // Containment only for a multi-word phrase: a single curated word is a
    // search term, not a reader's phrasing ("amps" -> breaker-sizing took "how
    // many amps is 3000 watts at 240 volts" from amps-watts-kva, 2026-12-08).
    if (term && (q === term || (/\s/.test(term) && (q.includes(term) || bare.includes(term) || bareUnit.includes(term) || bareSized.includes(term))))) return true;
  }
  return false;
}

// A tile whose name carries no word of four characters or more. Three do:
// Ohm's Law, CFM per Ton, Tip Out. The four-character floor above left them
// with an empty distinctive set, so queryNamesTile returned false for every
// question -- including the tile's own name typed exactly. `answer_query
// ("ohms law")` came back "No calculator matched." while `search_calculators`
// ranked ohms-law first for the same string.
//
// The floor exists so one incidental short word cannot corroborate a
// question. Requiring EVERY word of a short name is stricter than that, not
// looser, so the guard survives. Matched at a token boundary rather than by
// substring, because "out" is inside "output" and "about" while "tip out" is
// not; a trailing plural is allowed so "ohms" answers for "ohm".
function everyShortWordPresent(q, words) {
  const short = words.filter((w) => w.length >= 2 && !TILE_NAME_NOISE.has(w));
  if (!short.length) return false;
  const tokens = new Set(q.split(/[^a-z0-9]+/).filter(Boolean));
  return short.every((w) => tokens.has(w) || tokens.has(w + "s"));
}

// Weaker than queryNamesTile: ANY one distinctive word of the name, enough to
// tie a single filled value to the calculator it filled (see fillCorroborates
// in answerQuery). A name with no distinctive word falls back to its short
// words, all of them, exactly as queryNamesTile does.
function queryHasNameWord(query, name) {
  const q = String(query || "").toLowerCase();
  const words = String(name || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const distinctive = words.filter((w) => w.length >= 4 && !TILE_NAME_NOISE.has(w));
  if (!distinctive.length) return everyShortWordPresent(q, words);
  // Literal words only, no singular reading: this check lets ONE value through
  // on ONE word, and "Sod Takeoff (Slabs and Pallets)" met by "slab" took
  // "how much texture for a 20 by 30 slab" to sod (2026-12-12).
  return distinctive.some((w) => q.includes(w));
}

// A plural name word is met by its singular: "how far can a 2x12 span" names
// Lumber Spans, which the website ranker already put first while the door
// answered NO_MATCH (2026-12-12). Only a plain trailing "s" on a word of five
// letters or more, never "ss" ("loss", "pass"), so the singular is still a
// distinctive word of four letters or more. Never a UNIT either: "Hours of
// Service" met by "hour" took "how long is a 6 hour flight" straight back to
// hos-math -- a unit word names a quantity, not a subject.
function nameWordIn(q, w) {
  if (q.includes(w)) return true;
  if (w.length < 5 || !w.endsWith("s") || w.endsWith("ss")) return false;
  const one = w.slice(0, -1);
  return !canonicalUnit(one) && new RegExp(`\\b${one}\\b`).test(q);
}

function queryNamesTile(query, name) {
  const q = String(query || "").toLowerCase();
  const words = String(name || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const distinctive = words.filter((w) => w.length >= 4 && !TILE_NAME_NOISE.has(w));
  if (!distinctive.length) return everyShortWordPresent(q, words);
  const hit = distinctive.filter((w) => nameWordIn(q, w)).length;
  // One incidental word out of several is not a reader naming a calculator.
  // "what is the meaning of life" shares "life" with HEPA Filter Life and
  // nothing else, and that was enough to call the question corroborated and
  // hand back a confident pointer. Half the tile's distinctive words, rounded
  // up, is: Voltage Drop needs "voltage" ("drop" is noise), Concrete Volume
  // needs one of two, HEPA Filter Life needs two of three.
  return hit >= Math.ceil(distinctive.length / 2);
}

// queryFill returns strings, because it also feeds the DOM and the URL hash.
// The computes want numbers: ohms-law counts how many of V/I/R/P it was given
// and a stringified "120" failed its check, so a query that plainly supplied
// two values came back "Provide any two of V, I, R, P." The browser never
// meets this because it reads fields through Number(input.value); this is the
// same coercion, applied at the same boundary.
//
// Selects are left alone: their values ARE strings, and validateSelects
// already normalizes a number-shaped option back to the string the compute
// expects.
function coerceForCompute(filled, rows, defaults) {
  const out = {};
  for (const row of rows) {
    const has = Object.prototype.hasOwnProperty.call(filled, row.d);
    if (!has) {
      // ...unless the field declares a default of its own, which is what the
      // page's blank box gets: the browser passes `undefined` and the
      // compute's default applies. A null instead read as 0 and changed the
      // answer silently on 334 calculators (a 50 F growing-degree base became
      // 0, a 6% selling cost 0%), 2026-11-23.
      if (defaults && defaults.has(row.d)) continue;
      // An unfilled NUMERIC field is passed as an explicit null, which is how
      // this catalog spells "absent" -- ohms-law derives the values it was not
      // given by testing `out.V === null`, so an undefined key derives
      // nothing and the tile answers with only what it was handed. Every
      // worked example in the repo uses the same convention (`R: null`).
      // Selects and checkboxes are OMITTED instead, so their own defaults
      // apply and validateSelects is never handed a null to reject.
      if (row.k === "select" || row.k === "checkbox") continue;
      out[row.d] = null;
      continue;
    }
    const value = filled[row.d];
    if (row.k === "select" || row.k === "text" || row.k === "textarea") { out[row.d] = value; continue; }
    if (row.k === "checkbox") { out[row.d] = value === "1" || value === "true"; continue; }
    const n = Number(value);
    out[row.d] = Number.isFinite(n) ? n : value;
  }
  return out;
}

// The inputs whose default the page SHOWS: the field's own declared default
// (what describe() reports, and what the page prefills) where the compute also
// declares one. Omitting such a key is exactly what gives the compute that
// default. A default only the compute signature holds is a phantom -- the
// page's box is empty -- and is not taken: siding's `wall_area_sf = 2000`
// answered "mulch 300 sqft 3 in" with a 2,000 sq ft wall (2026-11-23). A
// parameter defaulting to null keeps its explicit null (ohms-law).
export async function inputDefaults(id) {
  try {
    const { COMPUTE_MAP, modCache } = await load();
    const reg = COMPUTE_MAP[id];
    if (!reg) return new Map();
    const fn = await importCompute(reg, modCache);
    const shown = new Map(((await describe({ id })).inputs || []).map((f) => [f.key || f.name, f.default]));
    return new Map(introspectInputs(fn)
      .filter((p) => p.hasDefault && p.default !== null && shown.get(p.name) != null)
      .map((p) => [p.name, true]));
  } catch { return new Map(); }
}

// Does this tile take any inputs at all? Read from the tile's own describe()
// contract, which is what an agent would be told to call, rather than from the
// field index -- see the note in answerQuery for why the two differ.
const noInputCache = new Map();
async function tileTakesNoInputs(id) {
  if (noInputCache.has(id)) return noInputCache.get(id);
  let answer = false;
  try {
    const described = await describe({ id });
    answer = !((described && described.inputs) || []).length;
  } catch {
    answer = false;
  }
  noInputCache.set(id, answer);
  return answer;
}

// Is this query the tile's own full name, token for token? Normalized through
// the same pipeline the ranker uses, so punctuation, case and stopwords cannot
// make an exact name look inexact. See its one caller in answerQuery.
function sameTokens(query, tool) {
  if (!tool || !tool.name) return false;
  const a = normalizeQuery(String(query)).tokens;
  const b = normalizeQuery(String(tool.name)).tokens;
  return a.length > 0 && a.length === b.length && a.every((t, i) => t === b[i]);
}

export async function answerQuery({ query } = {}) {
  // Numbers in words or shorthand become digits before routing, so the
  // converter and the ranker see "2500", not "2.5k" (2026-12-13).
  const { spellNumbers } = await import(new URL("../query-fill.js", import.meta.url).href);
  const q = spellNumbers(String(query || "").trim(), false);
  if (!q) return { status: "NO_MATCH", query: q, message: "Pass a plain-language question." };

  const { byId, aliases: aliasRows, aliasExact, aliasPhrases } = await load();
  // A question that is only a unit conversion goes straight to the Unit
  // Converter, whose From and To no schema can carry (see conversion-query.mjs).
  const conversion = parseConversion(q);
  if (conversion && byId.get("unit-converter")) {
    const out = await run({ id: "unit-converter", inputs: conversion });
    if (out && out.result && !out.result.error) {
      return { ...out, status: "OK", query: q, name: byId.get("unit-converter").name, via: "registry" };
    }
  }
  // "What is 15 percent of 240" / "20% of $85": the whole question is a
  // percent of a number, answered by Percent of a Number (spec-v2050).
  // A tip is the same question: "18% tip on $85", "tip on 85 dollars at 18
  // percent" (2026-12-08: it reached the server tip-out pool).
  const num = String.raw`\$?(\d[\d,]*(?:\.\d+)?)(?:\s*dollars?)?`;
  const per = String.raw`(\d+(?:\.\d+)?)\s*(?:%|percent)`;
  const lead = String.raw`^(?:what(?:'s|\s+is)\s+|how\s+much\s+is\s+(?:an?\s+)?|calculate\s+(?:an?\s+)?|find\s+(?:an?\s+)?)?`;
  const tipA = q.match(new RegExp(`${lead}(?:a\\s+)?${per}\\s+tip\\s+(?:on|for)\\s+(?:a\\s+)?${num}(?:\\s+(?:bill|check|meal|tab))?\\s*\\??$`, "i"));
  const tipB = q.match(new RegExp(`${lead}(?:the\\s+)?tip\\s+(?:on|for)\\s+(?:a\\s+)?${num}(?:\\s+(?:bill|check|meal|tab))?\\s+at\\s+${per}\\s*\\??$`, "i"));
  const tip = tipA ? [tipA[1], tipA[2]] : tipB ? [tipB[2], tipB[1]] : null;
  const pct = tip ? [null, ...tip] : q.match(/^(?:what(?:'s|\s+is)\s+|how\s+much\s+is\s+|calculate\s+|find\s+)?(?:an?\s+)?(-?\d+(?:\.\d+)?)\s*(?:%|percent|pct)\s+(?:of|off|(?:raise|increase|markup|tip|tax)\s+(?:on|of))\s+\$?(-?\d[\d,]*(?:\.\d+)?)(?:\s*(?:dollars?|bucks))?\s*\??$/i);
  if (pct && byId.get("percent-of")) {
    const out = await run({ id: "percent-of", inputs: { percent: Number(pct[1]), number: Number(pct[2].replace(/,/g, "")) } });
    if (out && out.result && !out.result.error) {
      return { ...out, status: "OK", query: q, name: byId.get("percent-of").name, via: "registry" };
    }
  }
  // "What size generator to run a 3500 watt ac": one load's running watts,
  // and its starting (surge) watts when written. A motor starts at two to
  // three times its running watts and that surge sizes the generator, so a
  // motor load without one is asked for, never guessed; a heating or lighting
  // load starts at its running watts (2026-12-08).
  // A fuel, wiring or derating question about a generator is not this one.
  // Nor is the INVERSE question. "max / biggest / largest motor a 100 kw
  // generator can start" asks for the MOTOR's size from the generator, which
  // this tile never answers -- it answers the generator from the loads. That
  // phrasing has a generator and one watt figure, so it landed here and asked
  // for starting watts, pre-empting the curated term for it: this branch runs
  // before the ranker and before the exact-alias rule, so nothing downstream
  // could rescue it (2026-12-09, the one standing miss in measure-alias-door).
  if (/\bgenerator\b/i.test(q) && !/\b(fuel|gallons?|gal|gph|hours?|runtime|run\s*time|last|tank|propane|diesel|gasoline|wire|wiring|conductor|breaker|amps?|transfer|altitude|derate|cost|max motor|maximum motor|biggest motor|largest motor)\b/i.test(q) && byId.get("generator-sizing")) {
    const W = String.raw`(\d[\d,]*(?:\.\d+)?)\s*(k)?(?:w\b|watts?\b|kw\b)`;
    const watt = (m) => Number(m[1].replace(/,/g, "")) * (m[2] || /kw\b/i.test(m[0]) ? 1000 : 1);
    // Most specific first: "starting watts of 9000" / "starting 2000 watts",
    // then "9000 starting watts", then "6 kw surge".
    const S = "(?:starting|start-up|startup|surge|peak)";
    const N = String.raw`(\d[\d,]*(?:\.\d+)?)\s*(k)?`;
    const surgeAt = [
      new RegExp(`${S}\\s+watts?\\s*(?:of|is|at|=)?\\s*${N}(?:w|watts?|kw)?\\b`, "i"),
      new RegExp(`${S}\\s*(?:of|is|at|=)?\\s*${W}`, "i"),
      new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k)?(?:w\\s+)?${S}\\s+(?:watts?|w)\\b`, "i"),
      new RegExp(`${W}\\s*(?:of\\s+)?${S}`, "i"),
    ].map((re) => q.match(re)).find(Boolean);
    const rest = surgeAt ? q.replace(surgeAt[0], " ") : q;
    // "3,500 running watts" names its own number; otherwise every number
    // with a watt unit is a running load.
    const named = rest.match(new RegExp(`${N}(?:w\\s+)?running\\s+(?:watts?|w)\\b|running\\s+watts?\\s*(?:of|is|at|=)?\\s*${N}`, "i"));
    const runs = named ? [named[1] !== undefined ? named : [named[0], named[3], named[4]]] : [...rest.matchAll(new RegExp(W, "gi"))];
    if (runs.length === 1) {
      const running = watt(runs[0]);
      const surge = surgeAt ? watt(surgeAt) : null;
      const resistive = /\b(heater|heat|lights?|lighting|toaster|kettle|oven|stove|range|dryer|iron|coffee|hair\s*dryer|electric\s+blanket|griddle|slow\s+cooker)\b/i.test(q);
      const starting = surge !== null ? surge : resistive ? running : null;
      const tool = byId.get("generator-sizing");
      if (starting === null) {
        return {
          status: "MISSING_INPUTS", query: q, id: tool.id, name: tool.name,
          inputs: { running_watts: running },
          missing: [{ key: "starting_watts", label: "Starting (surge) watts", unit: "W" }],
          message: `A motor load such as an air conditioner, pump, compressor or refrigerator starts at two to three times its ${running.toLocaleString("en-US")} running watts, and that surge sizes the generator. ` +
            "Give the starting watts from the nameplate or manual (or its locked-rotor amps x volts), e.g. \"3500 running watts and 9000 starting watts\".",
        };
      }
      const out = await run({ id: tool.id, inputs: { items: [{ name: "Load", running_watts: running, starting_watts: Math.max(starting, running) }] } });
      if (out && out.result && !out.result.error) {
        return { ...out, status: "OK", query: q, name: tool.name, via: "registry" };
      }
    }
  }
  const ranked = await search({ query: q, limit: 3 });
  const results = (ranked && ranked.results) || [];
  // Corroboration is only ever asked of ONE tile, so which one it asks about
  // decides the answer. Asking only rank 0 meant a curated phrase whose tile
  // came second returned NO_MATCH with the right calculator sitting right
  // there: "240.21" ranks transformer-conductor-protection above the
  // feeder-tap-rule a human mapped it to, and "62.2" ranks blower-door-ach50
  // above ashrae-622-ventilation, because a digit-led token is a VALUE to the
  // ranker and carries no coverage, so the tiles tie on everything else.
  //
  // Only the CURATED form gets to promote a lower rank. The naming heuristic
  // does not: it is a guess, and consulting it three times instead of once
  // would be three chances for a nonsense question to find a pointer.
  //
  // ...unless the query IS the top tile's own full name. The promotion is meant
  // to rescue a curated phrase whose tile ranks second; it was also firing when
  // the reader typed a calculator's PUBLISHED NAME and a shorter curated alias
  // happened to sit inside it. Asking for "Water Loss Class and Category"
  // returned the class-of-loss SCREEN, because "water loss class" is a curated
  // alias for that one -- and the reference tile was sitting at rank 1.
  // Measured 2026-09-02: 79 tiles answered as a DIFFERENT calculator when asked
  // for by their own exact name while ranking first for it. An agent that reads
  // the catalog and asks for a tile by the name the catalog gave it should get
  // that tile.
  //
  // Exact and whole: same normalized tokens, same order, nothing left over. A
  // partial name still defers to curation, which is the case a human curated.
  //
  // Searched across the top 3, not just rank 0. Two tiles rank SECOND for their
  // own name behind a near neighbour -- "Markup and Margin" (renamed "Selling Price from Markup or Margin" 2026-12-07) behind the
  // Markup vs. Margin Converter, "Two-Leg Bridle Leg Tension" behind the Sling
  // Angle Load Multiplier -- and being someone's exact name is a stronger
  // signal than one rank of separation. With the sweep across the top 3, all
  // 1,804 tiles answer to their own name; 81 did not before.
  // Three levels of evidence, strongest first.
  //
  // 1. The query IS a curated term, exactly. A human wrote that phrase against
  //    that tile; nothing here outranks it. Seven curated terms happen to
  //    normalize to some OTHER tile's name -- "markup vs margin" is the Markup
  //    vs. Margin Converter's phrase and also the Markup and Margin tile's name
  //    -- and the first version of this rule sent all seven to the name instead
  //    of where the human sent them. Measured, not reasoned about.
  // 2. The query is a tile's own whole name. Beats a merely CONTAINED alias:
  //    queryIsCuratedAliasFor matches on containment, which is how asking for
  //    "Water Loss Class and Category" landed on the class-of-loss screen,
  //    because "water loss class" is that tile's curated phrase.
  // 3. A contained curated alias, then rank order -- the behaviour before all
  //    of this.
  // 0. The query IS a tile's id, literally. An id is not a phrasing, it is an
  //    ADDRESS -- the one string the catalog guarantees is unique, and the one
  //    an agent holds after `search_calculators`. `describe_calculator` and
  //    `run_calculator` both honour it exactly; this door did not, and resolved
  //    it by ranking like any other prose. Measured 2026-09-09: 21 tiles named
  //    a DIFFERENT tile when handed their own id, and `backflow-sizing` --
  //    which is a sizing screen -- came back `status: OK` carrying the
  //    `backflow` REFERENCE table, because "sizing" is a noise word and what
  //    remained matched the reference tile's name exactly.
  //
  //    Literal only. `backflow sizing` with a space is a human phrasing and
  //    genuinely ambiguous, and one tile's published NAME is another tile's id:
  //    `affinity-laws` is named "Fan Affinity Laws", which is exactly
  //    `fan-affinity-laws`. Treating a spaced query as an id would decide that
  //    against the name a reader can see. A hyphenated id cannot be mistaken
  //    for anything, and no curated alias term is one (checked: zero).
  //
  //    Resolved from the catalog, not from `results` -- the whole failure is
  //    that the tile need not be in the ranked top 3 at all.
  const literalId = byId.has(q.toLowerCase()) ? { id: q.toLowerCase() } : null;
  // 1. An exact curated term, resolved from the CORPUS rather than from the
  //    ranked top 3. The rule was always "a human wrote that phrase against
  //    that tile; nothing here outranks it" -- but it was implemented as a
  //    search over `results`, so it could only rescue a target the ranker had
  //    already placed in the top 3. Sampled 867 of 22,534 curated terms on
  //    2026-09-09, two came back NO_MATCH: "shaft size for torque" ranks its
  //    target FIFTH, and "how much can i build on my lot" does not put
  //    floor-area-ratio in the top ten at all. The door was answering "no
  //    calculator matched" to phrases the catalog itself maps.
  //
  //    Only when the term names ONE tile. 48 terms are shared between two or
  //    three tiles, and there the corpus states no preference, so the ranker
  //    decides as before.
  const soleAliasTarget = (() => {
    const set = aliasExact && aliasExact.get(q.toLowerCase());
    if (!set || set.size !== 1) return null;
    const id = [...set][0];
    return byId.has(id) ? { id } : null;
  })();
  const exactAlias = results.find((r) => queryIsExactCuratedAliasFor(q, r.id, aliasRows))
    || soleAliasTarget;
  const exactName = results.find((r) => sameTokens(q, byId.get(r.id)));
  const namedWithFields = exactAlias || exactName ? null : await nameThenOwnFields(q, byId);
  // 3b. A curated phrase the question CONTAINS, resolved from the corpus
  //     rather than from the ranked top 3 -- the same correction `soleAliasTarget`
  //     made for an exact term, applied to the form a reader actually types.
  //     A question is a curated phrase plus the job's own numbers: "how many
  //     joists" is written against joist-hanger-count, and "how many joists for
  //     a 16 ft wide floor at 16 in on center" is that phrase with the floor in
  //     it. The containment branch below could only promote a target the ranker
  //     had already placed in the top 3, so both of those came back NO_MATCH
  //     with the mapped calculator sitting at rank 5 (2026-11-23: the same for
  //     "how many bricks for a 200 sq ft wall" -> masonry-count and "concrete
  //     for a 10 by 12 slab 4 in thick", which ranked a minimum-thickness
  //     check above the volume tile a human mapped "concrete needed for a 4
  //     inch thick slab" to).
  //
  //     The LONGEST contained term wins, and only when it names one tile. A
  //     short term is inside many questions -- "duct size" is in every duct
  //     question there is -- so taking the longest is taking the most specific
  //     thing a maintainer wrote, and a tie between targets states no
  //     preference, which leaves the ranker as arbiter exactly as a shared
  //     term does above. Multi-word and at a token boundary: a single curated
  //     word ("sheave", "concrete") is a search term, not a reader's phrasing
  //     of a job, and one inside a longer word is a coincidence.
  const containedAliasTarget = literalId || exactAlias || exactName || namedWithFields
    ? null
    : (() => {
      let lower = q.toLowerCase();
      const whole = ({ term }) => {
        const at = lower.indexOf(term);
        if (at < 0) return false;
        if (at > 0 && /[a-z0-9]/.test(lower[at - 1])) return false;
        const after = lower[at + term.length];
        return after === undefined || !/[a-z0-9]/.test(after);
      };
      let hit = aliasPhrases.findIndex(whole);
      // ...or with its sizes out, when nothing is contained as written: "how
      // much does an 18 inch log 20 ft long weigh" holds "log weigh" once the
      // log's measurements are set aside, and the ranker did not place the
      // log tile in its top 3 at all (2026-12-15).
      if (hit < 0) {
        lower = withoutSizes(lower);
        hit = aliasPhrases.findIndex(whole);
      }
      if (hit < 0) return null;
      const { term, target } = aliasPhrases[hit];
      // A term of the same length pointing elsewhere is the same standoff two
      // tiles sharing one term are, and the ranker arbitrates it.
      for (let i = hit + 1; i < aliasPhrases.length && aliasPhrases[i].term.length === term.length; i += 1) {
        if (aliasPhrases[i].target !== target && whole(aliasPhrases[i])) return null;
      }
      return { id: target };
    })();
  const evidenced = literalId
    || exactAlias
    || exactName
    || namedWithFields
    || results.find((r) => queryIsCuratedAliasFor(q, r.id, aliasRows))
    || containedAliasTarget;
  const chosen = evidenced || results[0];
  // Picked by rank alone, a tile that cannot take the question's numbers
  // yields to a runner-up that takes all of them and needs nothing else:
  // "triangle side a 7 side b 9 angle a 40" ranked the two-angle solver first
  // (2026-12-08). Strict: every number read, none by conversion, every
  // required box filled, and more boxes filled than the first pick.
  const top = !evidenced && chosen && results.length > 1 ? await (async () => {
    const { queryFill, activeRows } = await import(new URL("../query-fill.js", import.meta.url).href);
    const read = async (r) => {
      const t = byId.get(r.id);
      const rows = await fieldRowsFor(r.id, t ? t.group : "");
      if (!rows || !rows.length) return null;
      const f = queryFill(q, rows, { name: r.name || (t && t.name) });
          const active = activeRows(rows, f.filled);
      const missing = active.filter((x) => x.r === 1 && x.n !== 0 && !(x.d in f.filled));
      // A box the door itself will ask for (see missingRequired below).
      const asks = active.some((x) => (x.n !== undefined ? x.n === 1 : x.r) && !(x.d in f.filled));
      const n = Object.keys(f.filled).length;
      // One number fills one box: "12 awg" is not also a 12 V system.
      const numeric = Object.values(f.filled).filter((v) => /^-?\d/.test(String(v))).length;
      if (numeric > (q.match(/\d+(?:\.\d+)?/g) || []).length) return { n, numeric, unread: 0, complete: false };
      // A wire size the tile has no dropdown for is unread too: "voltage drop
      // 200 ft #4/0 copper 150 amps" answered the smallest size that passes,
      // and that size's drop, beside a 4/0 it never read (2026-12-14).
      const gaugeLost = WIRE_SIZE_WRITTEN.test(q) && !rows.some((x) => x.k === "select" && x.d in f.filled && ["12", "4/0"].some((o) => (x.o || []).includes(o)));
      return { n, numeric, asks, unread: (f.unmatched || []).length + (gaugeLost ? 1 : 0), complete: !gaugeLost && n > 0 && !missing.length && !(f.unmatched || []).length && !(f.converted || []).length };
    };
    // Only when the first pick left a number unread: "12 awg ... 100 feet 15
    // amps" is the voltage-drop tile asking for its voltage, not a 12 V system.
    // ...and not a number the first pick's own name carries ("ACI 207",
    // "NEC 220.61"): that question names the calculator.
    const nameNums = new Set(String(results[0].name || (byId.get(results[0].id) || {}).name || "").match(/\d+(?:\.\d+)?/g) || []);
    if ((q.match(/\d+(?:\.\d+)?/g) || []).some((x) => nameNums.has(x))) return chosen;
    // A question asking what something weighs is not answered by a tile with
    // no weight among its answers: "how much does a 20 foot log 18 inches
    // diameter weigh" answered board feet, and "...a 24 inch oak tree weigh"
    // a root-zone radius (2026-12-14). A ranked weight calculator whose name
    // the question shares a word with takes it instead.
    const asksWeight = /\bhow\s+heavy\b|\b(?:how\s+much|what)\s+(?:do|does|did|would|will|can)\b[^?]*\bweighs?\b|^(?:what(?:\s+is|'s)\s+the\s+)?weight\s+of\b/i.test(q);
    // A tile whose answers carry no captions, or whose name is a weight, is
    // given the benefit of the doubt. A ton is a weight only when its caption
    // does not name a force or a cooling rate: "mbs_tons" is a breaking
    // strength and "tons" on a chiller is cooling, so "what does 1/2 inch
    // wire rope weigh" answered 11.5 tons of breaking strength (2026-12-15),
    // while aggregate's "Tons" is the pile's weight.
    const weighs = async (r) => {
      if (/\bweight\b/i.test(String(r.name || (byId.get(r.id) || {}).name || ""))) return true;
      const labels = Object.entries(await outputLabels(r.id));
      return !labels.length || labels.some(([k, l]) => /(?:^|_)(?:lbs?|kg)(?:_|$)/i.test(k) || /weigh|\bpounds\b|\bmass\b/i.test(k + " " + l) ||
        (/(?:^|_)tons?(?:_|$)/i.test(k) && !/strength|load|limit|capacity|cooling|refrigerat|force|tension/i.test(l)));
    };
    if (asksWeight && !(await weighs(results[0]))) {
      const words = new Set(q.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3));
      for (const r of results.slice(1, 5)) {
        const name = String(r.name || (byId.get(r.id) || {}).name || "").toLowerCase().split(/[^a-z]+/);
        if (!name.includes("weight") || !name.some((w) => w !== "weight" && w.length >= 3 && !TILE_NAME_NOISE.has(w) && words.has(w))) continue;
        if (await weighs(r)) return r;
      }
      // ...and with no weight among the ranked answers, nothing matched, as
      // for a how-many-hours question below.
      return null;
    }
    // ...and a question asking how many hours or days is not answered by a
    // tile with no time among its answers: "how many hours to paint a 2000 sq
    // ft house" answered gallons of paint (2026-12-14). A ranked runner-up
    // that answers a time and shares a word with the question takes it;
    // with none, nothing matched. "How long" is left alone: it is as often a
    // length ("how long a ramp").
    const asksTime = /\bhow\s+many\s+(?:man[\s-]*|labor\s+|work(?:ing)?\s+|crew\s+)?(?:hours|hrs|days|weeks|minutes|mins)\b/i.test(q);
    const timed = async (r) => {
      const labels = Object.entries(await outputLabels(r.id));
      return !labels.length || labels.some(([k, l]) => /(?:^|_)(?:hours?|hrs?|h|days?|weeks?|min|minutes?|sec|s|time|duration|years?|yr|months?|mo)(?:_|$)|\b(?:hours?|days?|weeks?|minutes?|time|duration)\b/i.test(k + " " + l));
    };
    if (asksTime && !(await timed(results[0]))) {
      const words = new Set(q.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3));
      for (const r of results.slice(1, 5)) {
        const name = String(r.name || (byId.get(r.id) || {}).name || "").toLowerCase().split(/[^a-z]+/);
        if (!name.some((w) => w.length >= 3 && !TILE_NAME_NOISE.has(w) && words.has(w))) continue;
        if (await timed(r)) return r;
      }
      return null;
    }
    const first = await read(results[0]);
    // ...and the runner-up must be about what was asked: a word of its name in
    // the question ("triangle"). "Generator for a 2000 sq ft house" took Brick
    // Veneer Anchor Spacing on the area alone (2026-12-08).
    const said = new Set(q.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4).flatMap((w) => [w, w.replace(/s$/, "")]));
    const named = (r) => String(r.name || (byId.get(r.id) || {}).name || "").toLowerCase().split(/[^a-z]+/)
      .some((w) => w.length >= 4 && !["calculator", "solver", "sizing", "check", "with", "from", "and", "the"].includes(w) && (said.has(w) || said.has(w.replace(/s$/, ""))));
    // A first pick the question never names, still asking for a box, is not
    // the subject either: "how many tons is a chiller at 240 gpm 54 f
    // entering 44 f leaving" ranked the cooling tower first, which read all
    // three numbers and asked for a wet bulb, while Chiller Tonnage sat
    // second, named and able to answer (2026-12-15). Then a named runner-up
    // reading at least as many numbers, and needing nothing, takes it.
    const offSubject = Boolean(first) && (!first.complete || first.asks) && !named(results[0]);
    if (!first || (first.complete && !offSubject) || (!first.unread && !offSubject)) return chosen;
    for (const r of results.slice(1, 3)) {
      if (!named(r) || (asksWeight && !(await weighs(r)))) continue;
      const other = await read(r);
      // Numbers read, not boxes filled: a mode dropdown the question never set
      // counted as a fill, so "gallons in 100 feet of 2 inch pipe" stayed on a
      // pipe's maximum flow, its 100 ft unread, while Pipe Volume read both
      // numbers (2026-12-12).
      if (other && other.complete && (other.numeric > first.numeric || (offSubject && !other.asks && other.numeric === first.numeric && other.numeric > 0))) return r;
    }
    return chosen;
  })() : chosen;
  if (!top) return { status: "NO_MATCH", query: q, message: "No calculator matched." };

  const tool = byId.get(top.id);
  // `literalId` carries an id and nothing else; every other branch comes from a
  // ranked result that already has a name on it.
  if (tool && !top.name) top.name = tool.name;
  const allRows = await fieldRowsFor(top.id, tool ? tool.group : "");
  const { queryFill, activeRows } = await import(new URL("../query-fill.js", import.meta.url).href);
  // The tile's own name goes in so the words the agent used to NAME the
  // calculator are not mistaken for the names of its fields.
  const { filled, converted = [], unmatched = [] } = allRows.length ? queryFill(q, allRows, { name: top.name }) : { filled: {} };
  // Only the boxes the chosen mode draws can be missing: a slab has no stem.
  const rows = activeRows(allRows, filled);
  // One number for the one number box, on a calculator the question names:
  // "decimal to fraction 0.6875", "what is 0.375 as a fraction" carry a bare
  // number the inches box cannot take by unit (2026-12-08: NO_VALUES). Only
  // when the name or a curated phrase already picked the tile, so the number
  // is never what chose it.
  {
    const numberRows = rows.filter((r) => r.k === "number" || r.k === undefined);
    // "what is 3/8 as a decimal": a written fraction is one number (2026-12-08).
    let frac = null;
    const qn = q.replace(/\b(?:(\d+)[\s-]+)?(\d+)\/(\d+)\b/, (m, w, a, b) => {
      if (Number(b) === 0) return m;
      frac = m;
      return String(Number(((w ? Number(w) : 0) + Number(a) / Number(b)).toPrecision(12)));
    });
    const nums = qn.replace(/\b\d+(?:\.\d+)?\s*(?:th|st|nd|rd)\b/gi, " ").match(/-?(?:\d+\.?\d*|\.\d+)/g) || [];
    const { canonicalUnit } = await import(new URL("../field-units.js", import.meta.url).href);
    const next = nums.length === 1 ? (qn.slice(qn.indexOf(nums[0]) + nums[0].length).match(/^\s*([a-z]+)/i) || [])[1] : null;
    // ...and only a bare one: "11 hour driving limit" is a value the fill
    // already refused for the one box (an hours-of-service veto).
    // ...and not one that counts some other thing: "a 3 bathroom house" is
    // three bathrooms, not 3 fixture units (2026-12-12). A noun after it
    // counts only when the box is named for it.
    const countsOther = next && /^[a-z]{3,}$/i.test(next) && !String(numberRows[0] ? numberRows[0].l : "").toLowerCase().includes(next.toLowerCase().replace(/s$/, ""))
      && !/^(?:as|in|to|into|is|equals?|for|of|and|or|the|a|an|at|on|from|percent|decimal|fraction)$/i.test(next);
    // A two-word unit ("1000 sq ft") is a unit too: a basement's floor area
    // filled a dehumidifier's cubic feet (2026-12-13).
    const next2 = nums.length === 1 ? (qn.slice(qn.indexOf(nums[0]) + nums[0].length).match(/^\s*([a-z]+\.?\s+[a-z]+)/i) || [])[1] : null;
    const unitAfter = (next && (canonicalUnit(next) || /^(?:sq|square|cu|cubic|lin|linear|board)$/i.test(next))) || (next2 && canonicalUnit(next2));
    if (!Object.keys(filled).length && numberRows.length === 1 && nums.length === 1 && !unitAfter && !countsOther &&
        (queryNamesTile(q, top.name) || queryIsCuratedAliasFor(q, top.id, (await load()).aliases))) {
      filled[numberRows[0].d] = nums[0];
      const at = unmatched.findIndex((u) => String(u).startsWith(nums[0]) || (frac && String(u).includes(frac.split(/[\s-]+/).pop())));
      if (at >= 0) unmatched.splice(at, 1);
    }
  }
  // What an OK answer did not read from the question, said out loud: the
  // numbers it could not place, and the fields that took the page's default
  // (2026-11-23). An agent can then tell "4 air changes" was used from "the
  // default 6 was".
  const disclose = async () => {
    const dflt = await inputDefaults(top.id);
    const defaulted = rows.filter((r) => !(r.d in filled) && dflt.has(r.d)).map((r) => r.d);
    // Not a number a dropdown took: "12 gauge" filled Conductor size 12 and was
    // still reported unread (2026-12-12).
    const unread = unplaced();
    return { ...(unread.length ? { unread } : {}), ...(defaulted.length ? { defaulted } : {}) };
  };
  // A number the question carried that NOTHING read, once the ones already
  // accounted for are set aside: a digit inside the calculator's own name
  // ("NEC 250.122(F)", "4-20 mA", "Lee 1982") and the numeric value of a
  // dropdown the fill placed correctly ("Phase 3", "AWG 10") both come back
  // in `unmatched` without being values the answer ignored.
  const unplaced = () => {
    const nameNums = new Set(String(top.name || "").match(/\d+(?:\.\d+)?/g) || []);
    const placed = new Set(Object.values(filled).map(String));
    return unmatched.filter((u) => {
      const num = (String(u).match(/-?\d+(?:\.\d+)?/) || [])[0];
      return num !== undefined && !nameNums.has(num) && !placed.has(num);
    });
  };
  // ...and a box still empty for it to have belonged in. With every box filled,
  // an extra number is chatter ("voltage drop 12 awg 100 ft 20 a for the
  // garage"); with one empty, this answer was computed WITHOUT a value the
  // question gave, from a default instead. Measured 2026-11-23 by phrasing
  // every tile's worked example as a question: 106 answers left such a number
  // unread, and 36 of them returned a NUMBER THAT DISAGREED with the
  // calculator's own worked example -- "Household Clothes Dryer Demand Load,
  // number of dryers 4, each dryer nameplate 4500 w" answered 5,000 W for one
  // dryer instead of 20,000 W for four, and a compound sales tax of 6.25% and
  // 1.5% came back as no tax at all. The governing rule here is that a wrong
  // answer is worse than no answer, so the door now says what it could not
  // read rather than answering around it.
  // ...and only where an empty box could have held it. A box nothing could
  // have filled counts: a date, or a list the field index marks unfillable (a
  // `select` carrying no options). "Solar times, latitude 40 deg, longitude
  // -105 deg, date 2026-06-21" read the latitude and longitude, left the date
  // empty, and answered for TODAY -- 583 minutes of daylight instead of 901
  // (2026-11-23). A dropdown that does carry options is an ordinary ask and is
  // not evidence about a stray number.
  //
  // The UNIT decides whether an empty box could have held it, because a
  // question carries words that are not values: "for 3 people" is a household,
  // not a box, and "0.08 in per 100 ft" is a friction rate written against a
  // label that states a rate and therefore declares no unit. A number with a
  // unit no empty box declares is chatter; one with no unit at all is a value
  // whenever a unitless box is empty, which is where every count that went
  // wrong lived (4 dryers, 3 cassettes, 30 turbines, a 2026 date).
  const fu = await import(new URL("../field-units.js", import.meta.url).href);
  const emptyBoxes = () => rows.filter((r) => !(r.d in filled) &&
    (r.k === "number" || r.k === undefined || r.k === "text" || (r.k === "select" && !(r.o || []).length)));
  const ignoredValue = () => {
    const empty = emptyBoxes();
    if (!empty.length) return [];
    const units = new Set(empty.map((r) => r.u).filter(Boolean));
    return unplaced().filter((u) => {
      const tail = String(u).replace(/^-?\d+(?:\.\d+)?\s*/, "").trim();
      // A bare number with no unit on it is a value wherever a box is empty:
      // `split-phase-leg-balance` takes eight load currents and the extractor
      // read seven of them without their amps, so requiring a UNITLESS empty
      // box let the question through and the generator balanced no load at
      // all (2026-11-23). A unit no empty box declares is still chatter.
      // A unit of the same family is the box's unit too: "10 kw" beside an
      // empty Watts box answered for the 5,000 W default (2026-12-08).
      const c = tail ? fu.canonicalUnit(tail) : null;
      return tail ? units.has(tail) || (c !== null && [...units].some((x) => fu.unitsCompatible(c, fu.canonicalUnit(x) || x))) : true;
    });
  };
  const unreadRefusal = (left) => ({
    status: "MISSING_INPUTS", query: q, id: top.id, name: top.name,
    inputs: filled, unread: left,
    missing: rows.filter((r) => !(r.d in filled)).map((r) => ({ key: r.d, label: r.l, unit: r.u || null })),
    message: `"${top.name}" did not read ${left.join(", ")} from the question, and a box this answer would have left at its default is still empty. ` +
      "Send the values to run_calculator directly, or name the field each one belongs to.",
  });
  const recovered = Object.keys(filled);
  // A fill that is only a unit conversion nobody named does not corroborate
  // the route: "how many studs for a 40 ft wall..." reached siding-takeoff on
  // its 40 ft turned into a 480 in exposure, and "fence 200 ft with 2 gates"
  // reached tree-protection-zone with a 2,400 in trunk (2026-11-16).
  const corroborating = recovered.filter((k) => !converted.includes(k));
  // A fill proves a QUANTITY was asked about, never the SUBJECT. One value
  // that shares no word with the calculator's name is the commonest number a
  // question carries, and it found a tile for questions the catalog has
  // nothing to do with: "how many hot dogs for 50 people" answered OK from
  // heavy-object-floor-load, "how long is a 6 hour flight in minutes" from
  // hos-math, "how much water for 2 cups of rice" from a coffee tile, and
  // "a roof that rises 6 inches in 12" pointed at an ADA ramp (2026-12-12).
  // Two values together are a question's shape ("25000 at 7 percent for 20
  // years", "12v 10 amp") and still corroborate on their own; one value needs
  // a word of the name beside it. Measured over 593 door questions from the
  // suite and 113 off-catalog ones before landing: the single-value routes it
  // turns away were wrong tiles except for a few real phrasings, which now
  // carry curated aliases instead.
  const fillCorroborates = corroborating.length >= 2 ||
    (corroborating.length === 1 && queryHasNameWord(q, top.name));

  // Corroboration, in any of three forms: the question carried values, it names
  // the calculator, or the catalog's own alias corpus maps it to this one.
  const { aliases } = await load();
  // A literal id needs no corroborating word: addressing a tile by the unique
  // string the catalog publishes for it IS the corroboration, and it is
  // stronger than any of the three below. Without this the guard rejected the
  // very query it had just resolved -- "backflow-sizing" carries no value, does
  // not tokenise into "Backflow Assembly Sizing Screen", and is nobody's
  // curated phrase, so a correctly identified tile came back NO_MATCH.
  if (!literalId && !soleAliasTarget
      && !fillCorroborates && !queryNamesTile(q, top.name) && !queryIsCuratedAliasFor(q, top.id, aliases)) {
    return { status: "NO_MATCH", query: q, message: "No calculator matched." };
  }
  // 20 tiles have no inputs at all: OSHA Top-10, the knot and hand-signal
  // references, the GFCI/AFCI table. Their content IS the answer. Sending an
  // agent NO_VALUES with "call describe_calculator for its inputs" points it at
  // an empty list, so a question the catalog can answer completely came back as
  // a dead end. Corroboration has already been established above -- the query
  // names this tile or a curated alias maps to it -- so running it on no inputs
  // is not a guess.
  //
  // THE TEST IS THE TILE'S INPUT LIST, not its field-index rows. It used to be
  // `!rows.length`, and those are not the same set: a tile with no renderer
  // shard, or one whose inputs are list-valued, projects no rows while having
  // plenty of inputs. Measured 2026-09-02, that proxy fired for 42 tiles when
  // only 21 qualify. The 22 wrong ones got their OWN DEFAULTS run and returned
  // as `status: "OK"` -- "Rent vs Buy NPV Comparison" answered a question
  // carrying no numbers with a $400,000 purchase price, $80,000 down and 6.5%,
  // none of which the agent supplied and none of which it can tell are
  // invented. That is the exact failure this module's governing rule forbids: a
  // wrong answer is worse than no answer, and NO_VALUES is the true one. In the
  // other direction it missed `water-classes`, a genuine reference tile left
  // with the dead end this branch exists to remove.
  const hasNoInputs = await tileTakesNoInputs(top.id);
  if (!recovered.length && hasNoInputs) {
    try {
      const out = await run({ id: top.id, inputs: {} });
      return { ...out, status: "OK", query: q, name: top.name, via: "reference" };
    } catch {
      // Fall through to NO_VALUES rather than inventing an error status: a
      // reference tile that cannot run on nothing is a tile with inputs the
      // field index failed to project, which is what NO_VALUES already says.
    }
  }
  // A question that is only the calculator's name gives no values, even where
  // the name holds a number ("4-20 mA", "NEC 705.6") that fills a box; with
  // every other box at its default that read as an answer (2026-11-23).
  if (!recovered.length || (exactName && top === exactName)) {
    return {
      status: "NO_VALUES", query: q, id: top.id, name: top.name,
      message: `"${top.name}" looks like the calculator, but the question carried no values to compute with. Call describe_calculator for its inputs.`,
    };
  }

  // Name what it still needs, in one round trip instead of three.
  // `n`, where present, is whether the field is required when the door sends it
  // as null (scripts/build-field-index.mjs); `r` is the page's answer.
  const missingRequired = rows.filter((r) => (r.n !== undefined ? r.n === 1 : r.r) && !(r.d in filled)).map((r) => ({ key: r.d, label: r.l, unit: r.u || null }));
  // "Required" was measured in the tile's default mode. When the question
  // itself chose a mode or a solve-for ("pipe size for 10 gpm" -> size for a
  // flow), a field that mode does not read may be flagged anyway: the
  // diameter, in the mode that finds the diameter (2026-11-16). Try it, and
  // answer only if the calculator accepts the values without refusing.
  const choseMode = rows.some((r) => r.k === "select" && r.d in filled && /\b(mode|solve|find|shape)\b/i.test(r.l + " " + r.d))
    // An "Or ..." field is the other way in: "paint for a 12 by 14 room" fills
    // the room, and the Area it replaces was measured as required (2026-11-23).
    || rows.some((r) => /^or\b/i.test(r.l || "") && r.d in filled);
  // Any other question missing a "required" box gets the same trial, held to
  // the field index's own test of an answer: no refusal, and no output that
  // comes back zero, empty or non-finite. "Breaker size for a 5000 watt heater
  // 240 volts" has no load current, and the calculator derives it from the
  // watts and volts it was given (2026-11-23).
  // An output the tile's own worked example leaves null is optional, not a
  // failure: markup-vs-margin's total_profit is null with no unit count, and
  // "markup if i charge 150 and it costs 100" was refused for it (2026-12-12).
  // ...and so is a zero it returns: box-fill's grounding allowance is 0 with
  // no ground wires, in its own example too (2026-12-13).
  let exampleNull = new Set(), exampleZero = new Set();
  try {
    const ex = await run({ id: top.id, inputs: {} });
    if (ex && ex.usedExample && ex.result && !ex.result.error) {
      exampleNull = new Set(Object.keys(ex.result).filter((k) => ex.result[k] === null));
      exampleZero = new Set(Object.keys(ex.result).filter((k) => ex.result[k] === 0));
    }
  } catch { /* no example: every output must answer */ }
  const answers = (r) => r && !r.error && Object.entries(r).every(([k, v]) => (v === null && exampleNull.has(k)) || (v === 0 && exampleZero.has(k)) || (v !== null && v !== undefined && (typeof v !== "number" || (Number.isFinite(v) && v !== 0))));
  const numericKey = (k) => rows.some((r) => r.d === k && (r.k === "number" || r.k === undefined));
  // What the trial said when it did not answer. A calculator that refuses in
  // its own words has told the agent more than the field index can: "Enter the
  // room length, width and wall height, or the area" names the one box that is
  // actually missing, while `missingRequired` -- measured in the tile's default
  // mode -- named the Area the question deliberately replaced (2026-11-23,
  // "paint for a 12 by 14 room" came back "needs Area" with the room filled).
  let refusal = null;
  if (missingRequired.length && !choseMode) {
    try {
      const trial = await run({ id: top.id, inputs: coerceForCompute(filled, rows, await inputDefaults(top.id)) });
      if (trial && answers(trial.result) && !(trial.warnings || []).some((w) => w && (w.rule === "min" || w.rule === "max" || (w.rule === "missing" && numericKey(w.key))))) {
        const left = ignoredValue();
        return left.length ? unreadRefusal(left)
          : { ...trial, status: "OK", query: q, name: top.name, via: "registry", ...(await disclose()) };
      }
      if (trial && trial.result && trial.result.error) refusal = trial.result.error;
    } catch { /* fall through to naming what is missing */ }
  }
  // A result whose every computed number is zero is no answer either, unless
  // the worked example's are too: a mode the question picked once took
  // "0 cubic yards" for a column with no size (2026-12-13).
  const allZero = (r) => {
    const outs = Object.entries(r || {}).filter(([k, v]) => typeof v === "number" && !rows.some((x) => x.d === k));
    return outs.length > 0 && outs.every(([k, v]) => v === 0 && !exampleZero.has(k));
  };
  if (missingRequired.length && choseMode) {
    try {
      const trial = await run({ id: top.id, inputs: coerceForCompute(filled, rows, await inputDefaults(top.id)) });
      if (trial && trial.result && !trial.result.error && !allZero(trial.result) && !(trial.warnings || []).some((w) => w && (w.rule === "min" || w.rule === "max") && w.key in filled)) {
        const left = ignoredValue();
        return left.length ? unreadRefusal(left)
          : { ...trial, status: "OK", query: q, name: top.name, via: "registry", ...(await disclose()) };
      }
      if (trial && trial.result && trial.result.error) refusal = trial.result.error;
    } catch { /* fall through to naming what is missing */ }
  }
  if (missingRequired.length) {
    // Every unfilled box, once the calculator itself has refused: the field the
    // default mode called required may not be the one this question needs.
    const unfilled = refusal
      ? rows.filter((r) => !(r.d in filled)).map((r) => ({ key: r.d, label: r.l, unit: r.u || null }))
      : missingRequired;
    return {
      status: "MISSING_INPUTS", query: q, id: top.id, name: top.name,
      inputs: filled, missing: unfilled, ...(refusal ? { error: refusal } : {}),
      message: refusal
        ? `"${top.name}" did not answer from the values read from the question: ${refusal}`
        : `"${top.name}" needs ${missingRequired.map((m) => m.label).join(", ")}.`,
    };
  }

  try {
    const out = await run({ id: top.id, inputs: coerceForCompute(filled, rows, await inputDefaults(top.id)) });
    // A hard bound the tile itself declares is the extractor's own error
    // report. `run_calculator` keeps such a warning ADVISORY and still answers,
    // and that is right there: the caller chose the value deliberately. Here
    // nobody chose it -- this door pulled the number out of a sentence, and a
    // value outside the field's declared min/max is the field saying the guess
    // was wrong. Answering anyway produces a confident number nobody can tell
    // is built on it.
    //
    // The curated phrase "generator voltage dip 30 percent limit" is the case:
    // `dip_factor` runs 0 to 1, the extractor handed it the 30 out of "30
    // percent", and the tile answered OK on a 3000% dip. Swept over every
    // curated alias term carrying a digit -- 2,040 of them, 100 answered OK --
    // that was the only one, so this refuses almost nothing and never a value a
    // caller supplied.
    const rejected = (out.warnings || []).filter(
      (w) => w && (w.rule === "min" || w.rule === "max") && w.key in filled,
    );
    if (rejected.length) {
      return {
        status: "MISSING_INPUTS", query: q, id: top.id, name: top.name,
        inputs: filled,
        missing: rejected.map((w) => ({
          key: w.key,
          label: (rows.find((r) => r.d === w.key) || {}).l || w.key,
          unit: (rows.find((r) => r.d === w.key) || {}).u || null,
        })),
        message: `"${top.name}" did not accept a value read from the question: ` +
          rejected.map((w) => w.message).join(" ") +
          " Send it to run_calculator directly if that value is intended.",
      };
    }
    // The calculator ran and refused: that is not an answer. Until 2026-11-16
    // this came back `status: OK` with the refusal tucked inside `result` (10
    // of the 93 curated digit phrases that answered OK, e.g. "ansi z21 400
    // ppm" -> "Enter the flue O2 reading"), so an agent reading the status
    // took it as answered. It now says what the calculator still needs, in its
    // own words, naming every field the question did not fill.
    if (out && out.result && out.result.error) {
      return {
        status: "MISSING_INPUTS", query: q, id: top.id, name: top.name,
        inputs: filled,
        missing: rows.filter((r) => !(r.d in filled)).map((r) => ({ key: r.d, label: r.l, unit: r.u || null })),
        error: out.result.error,
        message: `"${top.name}" did not answer from the values read from the question: ${out.result.error}`,
      };
    }
    const left = ignoredValue();
    if (left.length) return unreadRefusal(left);
    // An output the question asks for by name that came back empty is not an
    // answer: "gravel tons for 10 by 20 by 4 inches" with the density left
    // blank gives the yards and no tons (2026-12-08). It asks instead.
    // Named by its caption, or by its own key when the page prints it inside
    // another line ("tons" beside the yards).
    const captions = new Map((out && Array.isArray(out.outputs) ? out.outputs : []).map((o) => [o.key, o.label]));
    // Only a word no answered output also carries: "cost" names the charge
    // cost as much as the empty cost per mile, "tons" names only the tons.
    const words = (k) => `${captions.get(k) || ""} ${k.replace(/_/g, " ")}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4).map((w) => w.replace(/s$/, ""));
    const answered = new Set(Object.entries((out && out.result) || {}).filter(([, v]) => v !== null).flatMap(([k]) => words(k)));
    const asked = Object.entries((out && out.result) || {}).filter(([, v]) => v === null)
      .map(([k]) => ({ key: k, label: captions.get(k) || k.replace(/_/g, " "), own: words(k).filter((w) => !answered.has(w)) }))
      // Every word of its own must be written: "miles" alone does not ask for
      // the IRS rate per mile.
      .filter((o) => o.own.length && o.own.every((w) => new RegExp(`\\b${w}s?\\b`, "i").test(q)));
    if (asked.length) {
      return {
        status: "MISSING_INPUTS", query: q, id: top.id, name: top.name,
        inputs: filled,
        missing: rows.filter((r) => !(r.d in filled) && r.k !== "select" && r.k !== "checkbox" && r.n !== 0).map((r) => ({ key: r.d, label: r.l, unit: r.u || null })),
        message: `"${top.name}" answered without ${asked.map((o) => o.label).join(", ")}, which the question asks for: the box it needs is still empty.`,
      };
    }
    return { ...out, status: "OK", query: q, name: top.name, via: "registry", ...(await disclose()) };
  } catch (e) {
    return {
      status: "MISSING_INPUTS", query: q, id: top.id, name: top.name, inputs: filled,
      missing: [], message: e && e.message ? e.message : "The calculator could not run on those values.",
    };
  }
}

// spec-v1187: bounded batch evaluation. The real agent tasks are plural — sweep
// a voltage drop across wire gauges, compare two layouts, re-run at three
// occupancy counts — each of which is a separate round-trip today. One call
// collapses them. Total and bounded: a bad item fails that item, not the batch,
// and the module cache is shared so a same-module sweep imports once.
const RUN_MANY_CAP = 50;
// --- MCP resources (spec-v1186) -----------------------------------------
// Views of the same catalog, addressable under a `roughlogic://` scheme, so a
// client can browse or attach content without knowing the tool names. A small,
// stable set (overview + one per trade) plus a per-tile URI template — the same
// restraint that made the tool surface meta-tools, not 1,567 tools.

function jsonResource(uri, data) {
  return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(data, null, 2) }] };
}

export async function listResources() {
  const overview = await search({});
  const resources = [
    { uri: "roughlogic://catalog", name: "roughlogic catalog overview", description: "Trade overview with calculator counts.", mimeType: "application/json" },
  ];
  for (const t of overview.trades) {
    resources.push({
      uri: `roughlogic://trade/${encodeURIComponent(t.trade)}`,
      name: `${t.trade} calculators (${t.count})`,
      description: `Every calculator in the ${t.trade} trade.`,
      mimeType: "application/json",
    });
  }
  return { resources };
}

export function listResourceTemplates() {
  return {
    resourceTemplates: [{
      uriTemplate: "roughlogic://calculator/{id}",
      name: "Calculator card",
      description: "Inputs (with options and units), outputs, worked examples, citation, and limitation for one calculator id.",
      mimeType: "application/json",
    }],
  };
}

export async function readResource(uri) {
  const u = String(uri || "");
  let m;
  if (u === "roughlogic://catalog") return jsonResource(u, await search({}));
  if ((m = u.match(/^roughlogic:\/\/trade\/(.+)$/))) return jsonResource(u, await search({ trade: decodeURIComponent(m[1]) }));
  if ((m = u.match(/^roughlogic:\/\/calculator\/(.+)$/))) return jsonResource(u, await describe({ id: decodeURIComponent(m[1]) }));
  // Report what was actually READ, not the raw argument: a caller that passed
  // an object got "unknown resource uri: [object Object]", which names
  // neither the mistake nor the fix. Name the forms that exist instead.
  throw new Error(
    `unknown resource uri: ${JSON.stringify(u)}. Valid forms are "roughlogic://catalog", ` +
    `"roughlogic://trade/<trade>", and "roughlogic://calculator/<id>". Call resources/list for the first two.`,
  );
}

export async function runMany({ calls } = {}) {
  if (!Array.isArray(calls)) throw new Error("`calls` must be an array of { id, inputs } objects.");
  if (calls.length > RUN_MANY_CAP) {
    throw new Error(`too many calls: ${calls.length} (max ${RUN_MANY_CAP} per run_calculators).`);
  }
  const results = [];
  for (const call of calls) {
    try {
      results.push(await run(call || {}));
    } catch (e) {
      results.push({ id: call && call.id, error: e && e.message ? e.message : String(e) });
    }
  }
  return { count: results.length, results };
}
