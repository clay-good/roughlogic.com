// spec-v1340: turn a typed question into filled calculator inputs.
//
//   queryFill(query, rows) -> { filled, missing, unmatched }
//
// `rows` is one tile's entry from the spec-v1339 field index. `filled` is
// keyed by field key -- which in this catalog is ALSO the DOM input id and the
// hash-state param, so one object serves the form, the URL, and the MCP call.
//
// This module never routes and never computes. spec-v1341 and spec-v1342 own
// those. It is pure string work over a table: no model, no network beyond
// fetching the shard, no storage, and nothing about a query is recorded.
//
// THE GOVERNING RULE IS THAT A WRONG PREFILL IS WORSE THAN NO PREFILL.
// A tradesperson who sees an empty field fills it in. One who sees a plausible
// wrong number in the right-looking field may not. So every ambiguity here
// resolves to silence:
//
//   - one fragment that two fields could claim fills neither
//   - one field that two fragments could fill takes neither
//   - a number whose unit disagrees with the field's is refused, not converted
//   - a negated phrase never asserts the positive
//
// spec-v591's data/search/slots.json keeps its 49 hand-verified tiles and
// still wins where it fires. This is the fallback for the other 1,282 the
// field index describes.

import { extractQuantities } from "./search-discovery.js";
import { canonicalUnit, unitsCompatible, convertUnit, unitFamily } from "./field-units.js";
import { bucketFor } from "./field-bucket.js";
import { verifyShard } from "./integrity.js";

// ---------------------------------------------------------------------------
// Query rewrites.
//
// The compound forms a tradesperson writes as one token, expanded into the
// long form the matcher reads. These run BEFORE extractQuantities, as a query
// rewrite, rather than by reaching into the shared number parser -- the parser
// is used by the browser dropdown and the MCP server and must keep behaving
// exactly as it does.
//
// Each entry is a real spelling people type. Order matters: the more specific
// patterns run first so `8'6"` is not first mangled by the `3/4"` rule.
const REWRITES = [
  // "a 3-ton heat pump", "a 12-foot ladder": a hyphen joins the number to its
  // unit, and the unit was lost, so the 3 filled a cfm box (2026-12-08).
  [/\b(\d+(?:\.\d+)?)-([a-z]+)\b/gi, (m, n, u) => (canonicalUnit(u) ? `${n} ${u}` : m)],
  // "the 11 hour rule", "my 70 hour clock" name a regulation, not hours: the 70
  // filled the hours already used and the clock read as spent (2026-12-14).
  [/\b\d+(?:\s+|-)?(?:hours?|hrs?)\s+(rule|clock|restart)\b/gi, (m, w) => `hour ${w}`],
  // "100 linear feet" is 100 ft (2026-12-08: board feet left the length empty).
  [/\b(\d+(?:\.\d+)?)\s*(?:linear|lineal|running)\s+(?:feet|foot|ft)\b/gi, (m, n) => `${n} ft long`],
  // A post's nominal size is not a measure: "10 6x6 posts" are 10 posts ("a
  // 4x4 post" stays lumber). Its
  // 6 filled a picket width and a hole depth (2026-12-08).
  [/\b([4-8])\s*x\s*\1\s+((?:(?:fence|deck|mailbox|gate|corner|line|end|pergola)\s+)?posts)\b/gi, (m, a, p) => p],
  // "10 fence posts" are 10 posts: the kind of post is not their count's
  // noun (2026-12-08: post-hole-concrete read "fence" as the unit).
  [/\b(\d+)\s+(?:fence|deck|mailbox|gate|corner|line|end|pergola)\s+(posts?)\b/gi, (m, n, p) => `${n} ${p}`],
  // "a 6 foot door opening" is its span (2026-12-12: header-sizing read nothing).
  [/\b(\d+(?:\.\d+)?)\s*(?:foot|feet|ft|')\s+(?:(?:(?:garage|patio|sliding)\s+)?(?:door|window)\s+)?opening\b/gi, (m, n) => `opening span ${n} ft`],
  // "a cubic foot of water" is one (2026-12-08).
  [/\b(?:a|one)\s+(cubic|square)\s+(foot|feet|yard|inch|meter)\b/gi, (m, k, u) => `1 ${k} ${u}`],
  [/\b(?:an|one)\s+(acre)\b/gi, (m, u) => `1 ${u}`],
  // "a 10x10x4 inch slab" is 10 by 10 feet, 4 inches thick (2026-12-08).
  [/\b(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(?:inch|in|")\s+(slab|pad|patio|footing)\b/gi,
    (m, a, b, t, w) => `${a}x${b} ${w} ${t} inches thick`],
  // "a yard of concrete" is one cubic yard: bulk material is sold by the
  // cubic yard and called a yard (2026-12-08: concrete-weight read nothing).
  // ...with or without a kind in front: "crushed stone", "pea gravel", "road
  // base" (2026-12-12: "3 yards of crushed stone" read as a 108 in depth).
  [/\b(?:a|one)\s+(?:cubic\s+)?yard\s+of\s+(?=(?:(?:crushed|pea|river|road|washed|clean|bank|fill|lava|decomposed)\s+)?(?:concrete|gravel|dirt|topsoil|soil|mulch|sand|stone|rock|fill|compost|base)\b)/gi, () => "1 cubic yard of "],
  // "0.75 gallons an hour", "gal/hr" is a gph rate (2026-12-08: generator
  // fuel runtime filled the tank capacity with it).
  [/\b(\d+(?:\.\d+)?)\s*(?:gallons?|gals?)\s*(?:per|an|a|each|every|\/)\s*(?:hour|hr|h)\b/gi, (m, n) => `${n} gph`],
  // Scientific notation, written out. `extractQuantities` stops the number at
  // the "e" and reads the exponent as a unit, so a Steinhart-Hart coefficient
  // of 8.5663516e-8 filled as 8.5663516 -- a value eight orders of magnitude
  // wrong, and the only wrong value in the named lens once the whole-label
  // rule made that field reachable at all (2026-11-23). Expanded here, before
  // the scanner, rather than by widening the catalog's one number pattern:
  // that pattern also feeds search, where a trailing "e" is a word.
  //
  // Bounded to exponents the expansion can write exactly. Past that the
  // number is left as it was and goes unread, which the door now reports.
  [/\b(\d+(?:\.\d+)?)e([+-]?\d{1,2})\b/g, (m, n, e) => {
    const exp = Number(e);
    if (!Number.isFinite(exp) || exp > 15 || exp < -15) return m;
    const v = Number(n) * Math.pow(10, exp);
    if (!Number.isFinite(v) || v === 0) return m;
    const out = Math.abs(exp) > 6 ? v.toFixed(20).replace(/0+$/, "") : String(v);
    return /e/i.test(out) ? m : out;
  }],
  // A rainfall or infiltration rate: "3 in per hour" is 3 in/hr (2026-11-23).
  [/\b(\d+(?:\.\d+)?)\s*(?:in|inch|inches)\s*(?:per|an|a|\/)\s*(?:hour|hr|h)\b/g, (m, n) => `${n} in/hr`],
  // An electricity price is quoted in cents: "$0.15 per kwh" is 15 cents
  // per kWh (2026-11-23). Only a per-kWh price; other per-unit prices stay out.
  [/\$\s*(\d*\.?\d+)\s*(?:\/|per\s+)\s*kwh\b/g, (m, n) => `${Number((Number(n) * 100).toPrecision(12))} cents per kwh`],
  // "a sandbox 6x6 by 1 foot" is a 6x6 sandbox 1 foot deep (2026-12-08).
  [/\b(sandbox|bed|pond|pit|hole|trench|patio|slab|pad)\s+(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s+(?:by|x)\s+(\d+(?:\.\d+)?)\s*(foot|feet|ft|inch(?:es)?|in)\b/gi,
    (m, w, a, b, d, u) => `${a}x${b} ${w} ${d} ${u} deep`],
  // "$3.50 a gallon" is a price per gallon (2026-12-08: mileage-cost left it).
  [/\$\s*(\d+(?:\.\d+)?)\s+(?:a|an|each)\s+(gallon|gal)\b/gi, (m, n, u) => `$${n} per ${u}`],
  // "$250,000" is 250000 dollars. A leading $ hid the number's unit, so a money
  // field (usd) could not take it by unit (2026-11-15). Only a bare amount: "$3.50
  // per gallon" and "$/ft" stay as written, since a rate is not a sum of money.
  [/\$\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![\d.,]|\s*(?:\/|per\b|a\b|an\b|each\b|usd\b|dollars?\b))/g, (m, n) => `${n.replace(/,/g, "")} usd`],
  // Feet-and-inches, in both the tick and the spelled form. Collapsed to a
  // single decimal feet value rather than two quantities, because two
  // quantities would look like two separate answers to two separate fields.
  // The inches part may be whole (6), fractional (1/2), or mixed (6 1/2) --
  // all three are how a carpenter writes it on a stud.
  [/(\d+)\s*'\s*(\d+[\s-]+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+)\s*"?/g,
    (m, ft, inch) => `${Number(ft) + frac(inch) / 12} ft`],
  // ...but ONLY when the inches part could really be one: the inches in a
  // feet-and-inches measurement are always under 12. Spelled out, this pattern
  // also matches a question naming two DIFFERENT fields -- "joist hanger 16 ft
  // 16 in oc" is a 16 ft run at 16 in on-centre, and merging it produced a
  // 17.33 ft run and threw the spacing away. Sixteen inches is not the inches
  // part of anything. The tick form (8'6") is left alone: a tick pair is one
  // measurement by construction, however it is written.
  [/(\d+)\s*(?:ft|foot|feet)\s+(\d+[\s-]+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+)\s*(?:in|inch|inches)\b/g,
    (m, ft, inch) => (frac(inch) < 12 ? `${Number(ft) + frac(inch) / 12} ft` : m), "spelled-feet-inches"],
  // Mixed number with a fraction: 3-1/2" or 3 1/2 in.
  [/(\d+)[\s-](\d+)\s*\/\s*(\d+)\s*("|in\b|inch(?:es)?\b)/g,
    (m, whole, n, d) => `${Number(whole) + Number(n) / Number(d)} in`],
  // A bare tick pair is inches: 3/4" and 12".
  [/(\d+)\s*\/\s*(\d+)\s*"/g, (m, n, d) => `${Number(n) / Number(d)} in`],
  [/(\d+(?:\.\d+)?)\s*"/g, (m, n) => `${n} in`],
  [/(\d+(?:\.\d+)?)\s*'/g, (m, n) => `${n} ft long`],
  // "sq ft" / "cubic yards" and friends. extractQuantities reads the next word
  // as the unit, so "2400 sq ft" hands back a unit of `sq`, which is not a
  // unit at all -- and an unreadable unit now correctly REFUSES to fill an
  // area field. Fold the two words into the one canonical token first.
  [/\b(\d+(?:\.\d+)?)\s*(?:sq|square)\s*(ft|foot|feet|in|inch(?:es)?|yd|yards?|m|meters?)\b/g,
    (m, n, u) => `${n} sq ${u.replace(/^(foot|feet)$/, "ft").replace(/^inch(es)?$/, "in").replace(/^yards?$/, "yd").replace(/^meters?$/, "m")}`],
  [/\b(\d+(?:\.\d+)?)\s*(?:cu|cubic)\s*(ft|foot|feet|in|inch(?:es)?|yd|yards?)\b/g,
    (m, n, u) => `${n} cu ${u.replace(/^(foot|feet)$/, "ft").replace(/^inch(es)?$/, "in").replace(/^yards?$/, "yd")}`],
  // A yard of concrete, gravel or mulch is a cubic yard: the trades drop the
  // "cubic" (2026-12-08: "3 yards of concrete" was read as a length).
  [/\b(\d+(?:\.\d+)?)\s*(?:yards?|yds?)\s+(?=(?:of\s+)?(?:(?:crushed|pea|river|road|washed|clean|bank|fill|lava|decomposed)\s+)?(?:concrete|gravel|mulch|topsoil|soil|dirt|fill|sand|stone|rock|compost|asphalt|base)\b)/g,
    (m, n) => `${n} cu yd `],
  // Wire gauge, in all three spellings people use. The `#12` rule deliberately
  // emits only `12 awg` and lets the rule below add the name, so a query
  // containing `#12` does not come out as `wire size wire size 12 awg`.
  // An aught size keeps its "/0": "4/0 awg" came out "4/wire size 0 awg", the
  // gauge read as 4 and a voltage drop answered for #4 wire (2026-12-14).
  [/#\s*(\d+(?:\/0)?)\b/g, (m, n) => `${n} awg`],
  // spec-v1976: Spanish names the gauge first ("calibre 12").
  [/\bcalibre\s*(\d+(?:\/0)?)\b/g, (m, n) => `${n} awg`],
  [/\b(\d+(?:\/0)?)\s*(?:awg|ga|gauge)\b/g, (m, n) => `wire size ${n} awg`],
  // ...and above 4/0 in kcmil, or the older MCM: "300 ft of 350 mcm aluminum"
  // left the size on its 10 AWG default (2026-12-14).
  [/\b(\d{3,4})\s*(?:kcmil|mcm)\b/g, (m, n) => `wire size ${n} kcmil`],
  // A dual voltage names the higher leg, which is the one a calculation wants.
  [/\b(\d+)\s*\/\s*(\d+)\s*v(?:ac|olts?)?\b/g,
    (m, a, b) => `voltage ${Math.max(Number(a), Number(b))} v`],
  // Temperature. The degree-marked and spelled forms are unambiguous and are
  // always rewritten. A BARE trailing `c` or `f` is only rewritten when the
  // query is talking about temperature, because `c` is also Hazen-Williams C
  // and Manning's C -- the same reason field-units.js refuses a bare `(C)` in
  // a label. Without this, `ambient 100 c` silently dropped the `c` and put
  // 100 into a field measured in degrees F.
  [/(-?\d+(?:\.\d+)?)\s*(?:°|deg(?:rees)?)\s*c\b/g, (m, n) => `${n} degc`],
  [/(-?\d+(?:\.\d+)?)\s*(?:°|deg(?:rees)?)\s*f\b/g, (m, n) => `${n} degf`],
  // "a 10x10 paver patio": the material word sits between the plan and its
  // surface; moved after it, the plan reads as feet (2026-12-08: the 10s
  // filled the paver's own size in inches).
  [/\b(?<!\d\s*(?:x|by)\s*)(\d+(?:\.\d+)?\s*(?:x|by)\s*\d+(?:\.\d+)?)\s+(paver|brick|stone|flagstone|concrete|gravel|tile|wood|composite)\s+(patio|walkway|path|driveway|deck|slab|floor)\b/gi,
    (m, plan, mat, surf) => `${plan} ${surf} of ${mat}`],
  // A stick with its length, "2x4x8" or "2x6x16": thickness, width, then
  // feet. Read as the size and a length so the size rule below still sees
  // "2x4" (2026-12-08). Only lumber shapes (thickness to 6 in, length 4 to
  // 24 ft), so a "12x14x8" room keeps its dimensions.
  [/\b([1-6])\s*x\s*(\d{1,2})\s*x\s*(\d{1,2})\b/g, (m, t, w, l) =>
    (Number(w) <= NOMINAL_LUMBER_MAX_IN && Number(l) >= 4 && Number(l) <= 24 ? `${t}x${w} ${l} ft long` : m)],
  // Nominal lumber. Not converted to actual dimensions -- the tiles that care
  // about the difference ask for the nominal size and do that themselves.
  //
  // Bounded to 12, because nominal lumber is not sold larger and the pattern
  // was reading every AxB in the language as a stick of wood. `20x30 slab 4
  // inches thick` became "nominal width 20 in nominal depth 30 in slab 4
  // inches thick", which handed the 20 a unit of inches the reader never
  // wrote -- and an invented inch then beats a real one, so the 20 took the
  // Slab thickness field and the reader's four inches went unused. A slab, a
  // room and a floor are written in feet; only the lumber is in inches.
  // ...and not when a surface follows: "a 4x4 slab" is four feet by four.
  // ...and one word may stand between: "a 4x8 raised bed" is a bed, not a
  // stick of wood (2026-12-08). Exactly one, so "a 2x6 for a garden bed" and
  // "a 2x6 pressure treated deck" are still lumber.
  [/\b(\d+)\s*x\s*(\d+)(?:s\b|\b)(?!\s+(?:[a-z]+\s+)?(?:slab|patio|pad|deck|floor|room|area|shed|porch|landing|paver|tile|brick|bathroom|kitchen|bedroom|garage|basement|yard|lawn|garden|driveway|hole|pit|sandbox|trench|bed|pond|pool|excavation|footing|attic)s?\b)/g, (m, w, d, at, str) =>
    // A wall too thick for a stick is a wall's sides: "a 10x8 wall", not a
    // "2x6 wall" (2026-12-08).
    (/^\s+walls?\b/.test(str.slice(at + m.length)) && Math.min(w, d) >= 5 ? m :
    // ...nor after a surface: "a sandbox 6x6 by 1 foot" is in feet (2026-12-08).
    /\b(?:slab|patio|pad|deck|floor|room|shed|yard|lawn|garden|sandbox|bed|pond|pool|garage|driveway)s?\s+(?:is\s+|of\s+)?$/i.test(str.slice(0, at)) ? m :
    Number(w) <= NOMINAL_LUMBER_MAX_IN && Number(d) <= NOMINAL_LUMBER_MAX_IN
      ? `nominal width ${w} in nominal depth ${d} in`
      : m)],
];

// "6", "1/2", and "6 1/2" all have to come back as a number.
function frac(s) {
  const t = String(s).trim();
  const mixed = t.match(/^(\d+)[\s-]+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) return Number(mixed[3]) === 0 ? Number(mixed[1]) : Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const m = t.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (m) return Number(m[2]) === 0 ? 0 : Number(m[1]) / Number(m[2]);
  return Number(t) || 0;
}

// `12/2` is a roof pitch, a plain fraction, and a cable spec (12/2 NM-B),
// and nothing in the string says which. It is left ALONE by the rewrites and
// vetoed at fill time unless the tile's own fields disambiguate it, because a
// misread pitch is a wrong rafter length.
// The largest nominal dimension US lumber is sold in. A 2x12 is a joist; a
// 20x30 is a slab, and reading it as a stick of wood invents an inch.
const NOMINAL_LUMBER_MAX_IN = 12;

// No word boundary after the second number: "265/70r17" (a tire size) is a
// pair too, and was read as 3.79 (2026-11-23).
const AMBIGUOUS_PAIR = /\b\d+\s*\/\s*\d+(?![\d.])/;

// Words that put a query in a temperature context, licensing the bare-letter
// rewrite below.
// Refrigeration service words joined these 2026-11-16: "subcooling 300 psig liquid
// 95 f" read the 95 as a vertical lift in feet.
const TEMP_CONTEXT = /\b(temp|temperature|ambient|outdoor|indoor|db|wb|dry\s*bulb|wet\s*bulb|setpoint|supply\s*air|return\s*air|degrees?|superheat|subcool(?:ing)?|suction|liquid\s*line|condensing|evaporator|saturation|heat\s*index|wind\s*chill|dew\s*point|humidity|rh|entering|leaving|ewt|lwt|operating|installed)\b/;

// `protect` is a set of literal strings a rewrite must not touch -- in
// practice, the option values of the tile's own selects. `lumber-spans` has a
// nominal_size select whose options are literally "2x4", "2x6", "2x10", and
// the nominal-lumber rewrite was shredding "2x10" into
// "nominal width 2 in nominal depth 10 in". The injected 2 then filled the
// tile's tributary-width field, which is a wrong number reaching a real form.
// A tile that names a value verbatim always outranks a rewrite of it.
export function rewriteQuery(query, protect, skip) {
  let q = String(query || "").toLowerCase();
  const guard = protect instanceof Set ? protect : null;
  const skipped = skip instanceof Set ? skip : null;
  for (const [re, fn, name] of REWRITES) {
    if (name && skipped && skipped.has(name)) continue;
    q = q.replace(re, (...args) => {
      const whole = String(args[0]).toLowerCase().replace(/\s+/g, "");
      if (guard && guard.has(whole)) return args[0];
      return fn(...args);
    });
  }
  if (TEMP_CONTEXT.test(q)) {
    q = q.replace(/(-?\d+(?:\.\d+)?)\s+c\b/g, (m, n) => `${n} degc`)
         .replace(/(-?\d+(?:\.\d+)?)\s+f\b/g, (m, n) => `${n} degf`);
  }
  return q.replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// Terms.

// Words that carry no field identity. Matching on them would let one fragment
// claim half the tile.
const ASKING = new Set(["how", "much", "many", "does", "did", "are", "was", "will", "would", "can", "could", "should", "about", "roughly", "around", "approximately", "need", "weigh", "weighs", "hold", "holds"]);
const TERM_STOPWORDS = new Set([
  "the", "and", "for", "from", "with", "into", "over", "per", "each", "your",
  "this", "that", "when", "what", "which", "only", "also", "any", "all",
  "value", "values", "total", "input", "enter", "using", "used", "use",
  "optional", "leave", "skip", "none", "default", "above", "below", "between",
  "size", "type", "kind", "mode", "option", "select", "choose", "number",
]);

// Query shorthand -> the word a label is likely to use. Kept small and
// trade-specific on purpose; a large synonym table is how a matcher starts
// guessing.
// The label words that name what a unit measures, for a dropdown that lists
// values with no unit of its own ("Horsepower": 0.5, 1, 2, 5 ...).
const UNIT_QUANTITY_WORDS = {
  hp: ["horsepower", "hp"], v: ["voltage", "volts", "volt"], a: ["current", "amps", "amperage", "ampacity"],
  kw: ["kilowatts", "kw"], kva: ["kva"], w: ["watts", "wattage"], awg: ["awg", "gauge"],
};

// A dimension word written after a length, and the label word it means.
// "4 inches deep" on a slab is its thickness, so deep and thick name both.
const POST_WORDS = new Map([["tall", ["height"]], ["high", ["height"]], ["deep", ["depth", "thickness"]], ["wide", ["width"]], ["long", ["length"]], ["thick", ["thickness", "depth"]], ["apart", ["spacing"]],
  // "2 ft rise over 50 ft" (2026-11-16): the rise is not the run.
  ["rise", ["rise", "height"]], ["drop", ["drop", "fall"]], ["fall", ["fall", "drop"]], ["run", ["run"]],
  // "4 ft shallow 8 ft deep", "an 18 ft round pool" (2026-11-23).
  ["shallow", ["shallow"]], ["round", ["diameter"]],
  // "a 12 ft span" (2026-12-08: header-sizing left it unread).
  ["span", ["span"]],
  // "200 feet at 8 foot spacing" (2026-12-12: the fence's 200 ft took the post
  // spacing by "posts for", and the 8 went unread).
  ["spacing", ["spacing"]]]);
const DIMENSION_WORDS = new Set(["height", "depth", "thickness", "width", "length", "spacing", "rise", "run", "fall", "drop"]);

const SHORTHAND = new Map([
  ["amps", "current"], ["amperage", "current"], ["amp", "current"],
  ["volts", "voltage"], ["volt", "voltage"],
  ["watts", "power"], ["watt", "power"], ["kw", "power"],
  ["awg", "wire"], ["gauge", "wire"],
  ["temp", "temperature"],
  ["dia", "diameter"], ["od", "diameter"], ["id", "diameter"],
  ["len", "length"], ["ht", "height"], ["wt", "weight"],
  ["psi", "pressure"], ["gpm", "flow"], ["cfm", "airflow"],
  ["rise", "rise"], ["run", "run"],
  // "installed at 50 f" is the Install temperature (2026-12-15: unread on
  // pipe-cold-spring; "install" is in one other label, "Install pattern").
  ["installed", "install"],
  // Entering and leaving water temperatures by their trade initials.
  ["ewt", "entering"], ["lwt", "leaving"],
]);

// The matchable terms of a field label.
//
// Digits are stripped first. Labels double as guidance and the guidance is
// full of the SOURCE's numbers -- "Bolt strength (psi, A307 = 36000)" would
// otherwise contribute `36000` as a search term and match any query mentioning
// it. A 4-character floor then drops the connective words, with the shorthand
// table above restoring the short trade words that actually identify a field.
export function labelTerms(labelLead) {
  const out = new Set();
  const cleaned = String(labelLead || "").toLowerCase().replace(/[0-9]+/g, " ");
  // A label that IS a short word or acronym -- "AWG", "GPM", "Run", "Rise" --
  // would be erased entirely by the 4-character floor below, leaving the field
  // with no terms and therefore unfillable by name. Keep it whole.
  const whole = cleaned.trim();
  // A label that IS one character -- "a", "b", "c" on the quadratic, "K", "E",
  // "I", "G" on the span and wind screens -- was erased too, leaving 17 fields
  // on 6 tiles with no terms at all and nothing able to name them
  // (2026-11-24). Admitting the term is safe on its own: the MATCHING side
  // still only lets a single letter through where the reader wrote it as a
  // name, standing alone immediately before its own number, and the bare
  // article "a" needs a second such letter beside it.
  if (whole && whole.length >= 1 && whole.length <= 5 && !/\s/.test(whole)) out.add(whole);
  // A single-word label that IS a stopword -- "Number" on the scientific-
  // notation screen -- was dropped by the floor below and left the row with no
  // terms at all, so nothing could ever name it (2026-11-24). The word is
  // admitted only as a last resort, and only for a one-word label: the
  // matching side still has to see it written in the window.
  if (/^[a-z]+$/.test(whole) && TERM_STOPWORDS.has(whole)) out.add(whole);
  // A label that BEGINS with "of" is named by that word: "Of this number" on
  // the percent screen is the box "1 percent OF 250000" is talking about, and
  // the four-character floor below dropped the only word that says so -- the
  // plainest phrasing of one of the simplest calculators filled nothing but the
  // percent and then asked for the number the reader had just typed
  // (2026-12-08). Four labels in the catalogue begin with it.
  if (/^of\b/i.test(String(labelLead || "").trim())) out.add("of");
  for (const raw of cleaned.split(/[^a-z]+/)) {
    // "Horizontal run" lost its "run" to the floor, so "14 ft run" had no
    // field to name (2026-11-23). The one three-letter dimension word stays.
    // So do a nameplate's currents: "20 amp rla" put the compressor's 20 in
    // the condenser-fan box, named by "condenser" (2026-12-12).
    if (raw === "run" || raw === "rla" || raw === "fla" || raw === "lra") { out.add(raw); continue; }
    if (!raw || raw.length < 4) continue;
    if (TERM_STOPWORDS.has(raw)) continue;
    out.add(raw);
    // Fold a trailing plural so "studs" in a query reaches "stud" in a label.
    if (raw.endsWith("s") && raw.length > 4) out.add(raw.slice(0, -1));
  }
  // A label the rules above erase entirely can never be filled by name. 21 were:
  // "Bar size" is three letters plus a stopword, and a parenthetical unit hides
  // "APR (%)" from the whole-label escape hatch, which needs a single token.
  // Fall back to the lead word at a 3-character floor, stopwords still applied.
  // Runs only for a label that had no terms at all.
  if (out.size === 0) {
    const lead = cleaned.replace(/\([^)]*\)/g, " ");
    for (const raw of lead.split(/[^a-z]+/)) {
      if (raw.length < 3 || TERM_STOPWORDS.has(raw)) continue;
      out.add(raw);
      break;
    }
  }
  return out;
}

// Expand a window of query text into the terms it could be naming.
function windowTerms(text) {
  const out = new Set();
  for (const raw of String(text || "").toLowerCase().split(/[^a-z]+/)) {
    if (!raw) continue;
    const mapped = SHORTHAND.get(raw);
    if (mapped) out.add(mapped);
    if (raw.length < 4) continue;
    out.add(raw);
    if (raw.endsWith("s") && raw.length > 4) out.add(raw.slice(0, -1));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Negation.
//
// "no insulation", "without a vent", "not heated". A negated phrase must never
// assert the positive. The window is deliberately short: a long one starts
// suppressing legitimate fills several words later.
const NEGATORS = new Set(["no", "not", "without", "none", "never", "neither", "nor", "un"]);
const NEGATION_WINDOW = 3;

function isNegated(text, termIndex) {
  const before = String(text).slice(0, termIndex).split(/[^a-z]+/i).filter(Boolean);
  const tail = before.slice(-NEGATION_WINDOW);
  return tail.some((w) => NEGATORS.has(w.toLowerCase()));
}

// ---------------------------------------------------------------------------
// The fill.

function rowUnit(row) {
  return row && typeof row.u === "string" ? row.u : null;
}

// Two spellings of one unit: "cu yd" reads as yd3 and a label's "cubic yards"
// as cy, at the same factor. Not a conversion, so none of the vetoes a
// conversion earns apply (2026-12-08: "1 cubic yard of concrete" filled nothing).
function sameUnit(a, b) {
  return a === b || (!!a && !!b && unitsCompatible(a, b) && convertUnit(1, a, b) === 1);
}

// Does this quantity's unit permit it to fill this field? Returns the value to
// write, or null when it may not.
// Words extractQuantities may pick up as a "unit" that are really prose.
// Treated as no unit at all, rather than as an unreadable one.
const NON_UNIT_WORDS = new Set([
  "of", "at", "on", "to", "by", "and", "or", "the", "a", "is", "was", "with",
  "from", "for", "long", "wide", "tall", "deep", "high", "thick", "each",
  "total", "about", "over", "under", "per",
]);

// extractQuantities stops the unit at the first word, so the rewritten
// "2400 sq ft" hands back `sq`. Re-read the text just past the number to
// recover the two-word unit before deciding anything.
function rawUnitOf(qty, text) {
  const raw = qty.unit ? String(qty.unit).toLowerCase() : null;
  if (!raw) return raw;
  // The scanner hands back ONE word. Several units are written as more than
  // that, and the table has always declared them -- it just had no reader, so
  // each one came back as its first word and filled whatever box that unit
  // fits. "0.25 in w.c." is a static pressure and landed in a DEPTH box as
  // 0.25 inches; "500 ft^2" is an area and landed in a LENGTH box as 500 feet;
  // "0.5 ft^3/lb" is a specific volume and landed in a VOLUME box. Those are
  // wrong numbers, not blanks. 35 of the table's 296 spellings were unreadable
  // (2026-12-08), "feet per second" among them since the day fps was added.
  //
  // Three shapes, longest declared match first:
  //   glued exponent   "ft^2", "ft\u00b2"        (the charset stops before it)
  //   a divided unit   "ft^3/lb", "cu ft/lb"
  //   spoken words     "in w.c.", "feet per minute", "us gal", "tons ref"
  // Only a spelling the table itself declares can win, so "12 in diameter",
  // "8 ft long" and "8 hours per day" are all untouched.
  const rest = text.slice(qty.end);
  const bases = [];
  if (raw === "sq" || raw === "cu") {
    const two = text.slice(qty.index).match(/^[\d.,/]+\s*(sq|cu)\s+([a-z]+)/);
    if (two) bases.push({ unit: `${two[1]} ${two[2]}`, rest: text.slice(text.indexOf(two[0], qty.index) + two[0].length) });
  }
  const exp = rest.match(/^(?:\^\s*([0-9])|([\u00b2\u00b3\u2074]))/);
  if (exp) {
    const n = exp[1] || { "\u00b2": "2", "\u00b3": "3", "\u2074": "4" }[exp[2]];
    const tail = rest.slice(exp[0].length);
    bases.push({ unit: `${raw}^${n}`, rest: tail });
    if (exp[2]) bases.push({ unit: `${raw}${exp[2]}`, rest: tail });
  }
  // An exponent CHANGES the dimension, so the bare unit is never the answer
  // once one is written: "500 in^4" is a moment of inertia and fell back to
  // 500 INCHES, "20 in^3" to 20 inches (2026-12-08). An exponent this table
  // does not declare now reads as no unit at all, which never wins on its own
  // -- a blank box instead of a confident wrong number.
  if (!exp) bases.push({ unit: raw, rest });
  // A unit divided by another: "/lb" on the end of a volume makes it specific.
  const candidates = [];
  for (const b of bases) {
    const over = b.rest.match(/^\s*\/\s*([a-z][a-z.^0-9]*)/i);
    if (over) candidates.push(`${b.unit}/${over[1]}`.toLowerCase());
    candidates.push(b.unit.toLowerCase());
  }
  // ...and the spoken forms, where the table may spell the abbreviation with
  // its own period ("in. w.c.") that the scanner's token drops.
  const spoken = exp ? null : rest.match(/^(\.?)\s*([a-z][a-z.\/^0-9]*)(?:\s+([a-z][a-z.\/^0-9]*))?/i);
  if (spoken) {
    for (const tail of (spoken[3] ? [`${spoken[2]} ${spoken[3]}`, spoken[2]] : [spoken[2]])) {
      for (const head of [raw + spoken[1], raw]) candidates.push(`${head} ${tail}`.toLowerCase());
    }
  }
  // "A per B" is the table's "A/B" (2026-12-13): "100000 btu per hour", "200 ft
  // per min", "50 lb per hr" and "0.3 mg per l" were read as their first word
  // and refused by every btuh / fpm / lb/hr / mg/l box -- 44, 40, 16 and 14.
  if (spoken && /^per$/i.test(spoken[2]) && spoken[3]) candidates.push(`${raw}/${spoken[3]}`.toLowerCase());
  // ...and each side spelled out: "gallons per minute" is gal/min = gpm,
  // "pounds per square inch" lb/in2 = psi, "cubic feet per minute" ft3/min =
  // cfm, "miles per hour" mi/hr = mph. Each side is read on its own and the
  // pair must be a spelling the table declares (2026-12-13: 72 gpm, 110 psi,
  // 57 cfm and 50 mph boxes refused the long form).
  {
    const MOD = "(?:square|sq\\.?|cubic|cu\\.?|linear|lin\\.?)\\s+";
    const lf = String(text).slice(qty.index).match(new RegExp(`^[\\d.,/]+\\s*(${MOD})?([a-z]+)\\s+per\\s+(${MOD})?([a-z]+(?:\\s+hours?)?)\\b`, "i"));
    if (lf) {
      const side = (mod, w) => {
        const word = String(w).toLowerCase(), m = String(mod || "").trim().toLowerCase().replace(/\.$/, "");
        const base = canonicalUnit(word) || canonicalUnit(word.replace(/s$/, "")) || { milligrams: "mg", milligram: "mg" }[word] || null;
        if (!base) return null;
        if (/^(?:linear|lin)$/.test(m)) return base;
        if (/^(?:square|sq)$/.test(m)) return canonicalUnit(`sq ${word}`) || canonicalUnit(`square ${word}`);
        if (/^(?:cubic|cu)$/.test(m)) return canonicalUnit(`cu ${word}`) || canonicalUnit(`cubic ${word}`);
        return base;
      };
      const a = side(lf[1], lf[2]), b = side(lf[3], lf[4]);
      // Returned outright: "gallons" (7 letters) tied "gal/min" on length.
      if (a && b && canonicalUnit(`${a}/${b}`)) return `${a}/${b}`;
    }
  }
  candidates.sort((a, b) => b.length - a.length);
  for (const c of candidates) if (canonicalUnit(c)) return c;
  return exp ? null : raw;
}

// A number written bare takes the NEXT WORD OF THE SENTENCE as its unit: "asset
// cost 2000000 business use 100" hands back 2000000 with the "unit" `business`.
// That reaches the refusal below looking exactly like a unit we cannot read, so
// the value is thrown away -- section-179 recovered nothing from a query naming
// every one of its fields. NON_UNIT_WORDS catches the commonest, but it is a
// 25-word hand-list and English is not.
//
// The tile settles it: a word that is a term of one of this tile's OWN labels is
// a field name, not a unit ("business" from "Business-use percent"). Checked
// only AFTER canonicalUnit fails, so a readable unit stays a unit; the result is
// merely "no unit", which by the rule below never wins on its own.
function isLabelWord(raw, labelWords) {
  return Boolean(raw) && labelWords instanceof Set && labelWords.has(raw);
}

const FRACTION_BOX = /\b(efficiency|eff|eta|power factor|pf\d?|fraction|share|utilization|load factor|demand factor|diversity|derate|light-loss factor|llf|bifaciality|fill factor|coverage fraction|capacity factor|duty cycle|availability|occupancy rate|vent fraction|drift fraction)\b|\bas a (?:fraction|decimal)\b/i;
const TEMP_DIFFERENCE = /\b(rise|difference|delta|differential|increase|drop|change|split|range|approach|superheat|subcool(?:ing)?|offset|dt|delta t)\b|\u0394t/i;
// "a 0.5 ft diameter force main", "diameter of 2 ft": the reader said the
// feet ARE the diameter (2026-12-13).
function diameterSaid(qty, text) {
  const t = String(text || "");
  if (typeof qty.index !== "number") return false;
  return /^\s*(?:inside\s+|outside\s+)?(?:diameter|dia\b|across|round|bore|i\.?d\.?\b)/i.test(t.slice(qty.end).replace(/^\s*(?:ft|feet|foot|yd|yards?|mi|miles?)\.?/i, "")) ||
    /\b(?:diameter|dia|bore|across)\s*(?:of|is|=)?\s*$/i.test(t.slice(0, qty.index));
}
function valueFor(qty, row, text, labelWords) {
  const fieldUnit = rowUnit(row);
  // Square feet into a square-inch cross-section needs that said: "grout for
  // block cores per 100 sq ft" filled a 14,400 in^2 core (2026-12-13).
  if (fieldUnit === "in2" && /^(?:ft2|yd2|m2|acre)$/.test(canonicalUnit(rawUnitOf(qty, text)) || "") &&
      /\b(?:cross|section|core|bond)\b/i.test(row.l || "") && !/\bcross[\s-]*section/i.test(text)) return null;
  // ...unless the field is itself that rate: "8 hours a day" is "Hours used
  // per day" (2026-11-23).
  if (qty.offset && !/\b(from|distance|offset|away|setback|base|clearance|spacing)\b/i.test(String(row.l || "") + " " + row.d.replace(/_/g, " "))) return null;
  if (qty.delta && !/\b(rise|difference|delta|split|increase|differential|dt|drop|change)\b/i.test(String(row.l || "") + " " + row.d.replace(/_/g, " "))) return null;
  // ...a label may say it as "a day", "each day" or "daily" ("Hours the
  // compressor runs a day" refused "8 hours a day", 2026-12-13).
  if (qty.rate && fieldUnit && !new RegExp("\\b(?:per|a|an|each|every) " + qty.rate + "\\b|\\b" + ({ day: "daily", week: "weekly", month: "monthly", year: "annual|annually|yearly" }[qty.rate] || "per " + qty.rate) + "\\b").test(String(row.l || "").toLowerCase())) return null;
  if (qty.perQty && !/\bper\b|\/|\brate\b|\bcoverage\b|\beach\b|\bunit (?:cost|price|weight)\b/i.test(String(row.l || "")) && !/_per_|^per_|_p(?:sf|lf|cy|gal)$|rate|coverage|unit_/i.test(row.d)) return null;
  // The word RIGHT AFTER a figure names the box it belongs in, and it outranks
  // a label term anywhere else in the sentence. "What is the daily rate for a
  // 95000 salary" put 95000 in HOURLY RATE, because "rate" names that box and
  // the adjacent "salary" was never consulted: the answer came back as
  // $197,600,000 a year (2026-12-08). A reader naming what they want computed
  // is not labelling the figure they have.
  if (qty.namedRow && qty.namedRow !== row.d) return null;
  const raw = rawUnitOf(qty, String(text || ""));
  const prose =
    raw !== null &&
    (NON_UNIT_WORDS.has(raw) || (canonicalUnit(raw) === null && isLabelWord(raw, labelWords)));
  const qtyUnit = raw && !prose ? canonicalUnit(raw) : null;
  // The reader attached a unit we cannot read, to a field that declares one.
  // Refuse: we do not know whether it agrees, and guessing here is exactly
  // how a temperature ends up in a pressure field.
  if (fieldUnit && raw && !prose && !qtyUnit) return null;
  // A PITOT reading is the velocity pressure of a flowing stream, not the
  // static pressure in a line: "flow rate of a 3/4 inch pipe at 60 psi"
  // answered 117 gpm from the hydrant formula (2026-12-13). Only where the
  // reader names the pitot, the hydrant, a nozzle or a flowing outlet.
  if (/\bpitot\b/i.test(row.l || "") && !/\b(?:pitot|hydrant|nozzle|butt|flowing|flow test|velocity pressure|playpipe)\b/i.test(String(text || ""))) return null;
  // ...and a household's monthly kWh is not a BATTERY: "my monthly electric
  // cost using 900 kwh at 14 cents" answered $114.55 from the EV charging
  // tile's default 10-90% charge and losses, not 900 x $0.14 = $126
  // (2026-12-13). A battery box takes energy only where a battery is said.
  if (/\bbattery\b/i.test(row.l || "") && /^(?:kwh|wh)$/.test(rowUnit(row) || "") &&
      !/\b(?:batter(?:y|ies)|pack|ev|evs|cars?|vehicles?|truck|tesla|charg\w*|cells?|bank|powerwall|ups|storage|range)\b/i.test(String(text || ""))) return null;
  // A pipe or bore DIAMETER is never typed in feet or yards: "what pipe size
  // for 20 gpm over 100 feet" put the run into Inside diameter as 1,200 in
  // (2026-12-13). Feet are the run; the box stays empty.
  if ((fieldUnit === "in" || fieldUnit === "mm") && /^(?:ft|yd|mi)$/.test(qtyUnit || "") &&
      /\b(?:diameter|bore|dia|o\.?d\.?|i\.?d\.?|pipe size|nominal size)\b/i.test(String(row.l || "") + " " + row.d.replace(/_/g, " ")) && !diameterSaid(qty, text)) return null;
  // A percent into a box that holds the same quantity as a FRACTION: "80%
  // efficient" is 0.8 in "Efficiency as a fraction", not 80 (2026-12-13: 134
  // fraction boxes answered from 80 without a word, 337 more refused).
  if (!fieldUnit && qtyUnit === "pct" && FRACTION_BOX.test(String(row.l || "")) && !/%|percent|\bpct\b|denominator|\/\s*kwh|\bmi\b/i.test(String(row.l || "")) && !/_per_|denominator|kwh/i.test(row.d))
    return String(Number((qty.value / 100).toPrecision(12)));
  // ...and the reverse: a bare 0.9 into an efficiency PERCENT is 90%, not
  // 0.9% (2026-12-13: 12 such boxes answered from 0.9%, 42 refused).
  if (fieldUnit === "pct" && !raw && qty.value > 0 && qty.value <= 1 &&
      /\b(efficiency|eff|power factor|utilization|load factor|demand factor|derate|light-loss|duty cycle|capacity factor)\b/i.test(String(row.l || "") + " " + row.d.replace(/_/g, " ")))
    return String(Number((qty.value * 100).toPrecision(12)));
  // A one-letter unit typed with a space ("500 g", "10 l", "90 s", "5 h",
  // "500 w") is not taken by the scanner, so the number arrived bare and
  // filled the box in the BOX's unit: 500 lb, 10 gal, 90 hours in ~500
  // boxes (2026-12-13). Where the letter is a unit the box converts from,
  // convert. A spaced "a" is amps only at the end of a phrase ("3 times a
  // day" is an article).
  if (fieldUnit && !raw && typeof qty.index === "number") {
    const sp = String(text || "").slice(qty.index).match(/^[\d.,/]+ ([glhswva])(?![a-z0-9])(\s+[a-z])?/i);
    const u = sp && !(sp[1].toLowerCase() === "a" && sp[2]) ? canonicalUnit(sp[1].toLowerCase()) : null;
    if (u && u !== fieldUnit && unitsCompatible(u, fieldUnit)) {
      const c = convertUnit(qty.value, u, fieldUnit);
      if (c !== null) return String(Number(c.toPrecision(12)));
    }
    // ...and one of ANOTHER family is not this box's number at all: "5 h"
    // filled 5 ft in 305 length boxes, "120 v" 120 A in 56 amp boxes.
    if (u && !unitsCompatible(u, fieldUnit)) return null;
  }
  // A figure the reader measured is not a box's that measures nothing, unless
  // its label says the unit: "2000 cubic foot walk in cooler" filled
  // Nameplate tons, "15 amp" a light-loss factor, "1500 square feet" a fuel's
  // heat content (2026-12-14). "20 tons" still fills "Nameplate tons". Not a
  // length (a triangle's "Side a" is any unit) nor a box whose label takes the
  // reader's own unit ("Production per worker-hour (same units)", keyed
  // units_per_worker_hour: the index drops the parenthetical).
  if (!fieldUnit && qtyUnit && !["ratio", "money", "length"].includes(unitFamily(qtyUnit) || "ratio") &&
      !/\b(?:same|any|your)\s+units?\b|\bunits?\s+as\b/i.test(String(row.l || "")) && !/^units_/.test(row.d)) {
    const said = (String(row.l || "") + " " + row.d.replace(/_/g, " ")).toLowerCase();
    const words = said.split(/[^a-z0-9]+/).filter(Boolean);
    if (!words.some((w) => canonicalUnit(w) && unitFamily(canonicalUnit(w)) === unitFamily(qtyUnit)) && !said.includes(String(raw).toLowerCase())) return null;
  }
  // Neither side declares a unit, or only one does: a plain number. Allowed,
  // but it never wins on its own -- see the phases below.
  if (!fieldUnit || !qtyUnit) return String(qty.value);
  if (!unitsCompatible(qtyUnit, fieldUnit)) return null;
  // Same unit: hand back the reader's own string. Round-tripping it through a
  // float would silently truncate precision they deliberately typed --
  // 0.015452412 came back as 0.015452 before this early return existed.
  if (qtyUnit === fieldUnit) return String(qty.value);
  // A temperature DIFFERENCE converts by the scale alone: a 20 C rise is a
  // 36 F rise, not the 68 F a 20 C reading is. All 54 rise/delta/approach
  // boxes took 68 (2026-12-13).
  if (/^deg[fc]$/.test(qtyUnit) && /^deg[fc]$/.test(fieldUnit) && TEMP_DIFFERENCE.test(String(row.l || "") + " " + row.d.replace(/_/g, " ")) &&
      // ...but "Embrittlement range low" is a temperature, the end of a range.
      !/\brange\s+(?:low|high)\b/i.test(String(row.l || "")))
    return String(Number((qty.value * (fieldUnit === "degf" ? 9 / 5 : 5 / 9)).toPrecision(12)));
  const converted = convertUnit(qty.value, qtyUnit, fieldUnit);
  if (converted === null) return null;
  // Trim the float noise a conversion introduces (144.00000009216 for 1 psi in
  // psf) without discarding real precision: 12 significant digits is well
  // inside a double and far past any field's meaningful resolution.
  return String(Number(converted.toPrecision(12)));
}

// Rows the form draws under the chosen (else default) mode; `w` = [select,
// [options], default] from scripts/extract-conditional-kinds.mjs.
export function activeRows(rows, filled) {
  return rows.filter((r) => !Array.isArray(r.w) || r.w[1].includes(String((filled && filled[r.w[0]]) ?? r.w[2])));
}

const CHECKBOX_WORDS = {
  primer_needed: /\b(?:primer|priming|prime\s+(?:it|coat|the))\b/i,
  // A storage water heater (NEC 422.13) and an EV charger (NEC 625.41) are
  // continuous by code: "a 4500 watt water heater" sized a 20 A breaker where
  // 125% calls for 25 A (2026-12-14). Not a tankless one anywhere in the
  // question (422.13 is storage), and only when it asks for a breaker or wire:
  // "how many amps does it draw" keeps the plain load as the answer.
  continuous: /\bcontinuous(?:\s+(?:load|duty))?\b|(?<!\b(?:tankless|on[\s-]demand|instant(?:aneous)?)\b[\s\S]*)(?![\s\S]*\b(?:tankless|on[\s-]demand|instant(?:aneous)?)\b)(?:(?<=\b(?:breakers?|ocpd|overcurrent|fuses?|wires?|wiring|conductors?|circuit)\b[\s\S]*)|(?=[\s\S]*\b(?:breakers?|ocpd|overcurrent|fuses?|wires?|wiring|conductors?|circuit)\b))\bwater\s+heater\b|\b(?:ev|electric\s+vehicle|car)\s+charg(?:er|ing)\b|\bevse\b/i,
  surcharge: /\b(?:surcharge|spoil\s+pile|equipment\s+(?:near|beside|next\s+to)|traffic\s+(?:near|beside))\b/i,
  has_insulation: /\b(?:insulation|insulated|batts?)\b/i,
  insulated: /\b(?:insulation|insulated|batts?)\b/i,
  has_baseboard: /\bbaseboards?\b/i,
  two_sided: /\bboth\s+(?:sides|faces)\b/i,
  closed_system: /\b(?:closed\s+system|check\s+valve|prv|pressure[\s-]+reducing\s+valve|backflow\s+preventer)\b/i,
  internal_clamps: /\b(?:internal\s+)?(?:cable\s+)?clamps?\b/i,
};

// A dropdown option by the everyday words for it, where the option's own
// value is a code no one writes (2026-12-13). [field key, option, phrase]:
// applied only where that field offers that option, and before the passes
// that match option values as words -- "how far on a 20 gallon tank" chose
// fuel-range's solve-for `tank` (the size a tank must be for a range), so
// the reader got the other question answered. "Not/no/without" just before
// the phrase leaves the field to the other passes.
const OPTION_PHRASES = [
  ["solve_for", "range", /\bhow\s+(?:far|many\s+miles)\b|\b(?:driving\s+)?range\s+(?:on|of|with)\b/i],
  ["fuel", "LPG", /\b(?:lpg|propane|autogas)\b/i],
  ["fuel", "CNG", /\b(?:cng|compressed\s+natural\s+gas)\b/i],
  ["fuel", "diesel_2", /\bdiesel\b/i],
  // Fuel Burn Rate (spec-v2070): No. 2 heating oil is diesel's grade.
  ["fuel", "heating_oil", /\b(?:oil|diesel)\b/i],
  ["fuel", "kerosene", /\bkerosene\b/i],
  // Metal Weight: a scheduled pipe is a round tube (2026-12-13).
  ["shape", "round-tube", /\bsch(?:edule)?\.?\s*(?:40|80)\b|\b(?:std|xs|extra[\s-]strong)\s+(?:steel\s+)?pipe\b/i],
  ["fuel", "natural_gas", /\bnatural\s+gas\b/i],
  ["occupancy_class", "classroom", /\b(?:schools?|university|universities|college|classrooms?)\b/i],
  ["occupancy_class", "industrial", /\b(?:manufacturing|factory|factories|industrial|plant)\b/i],
  ["occupancy_class", "parking_garage", /\bparking\s+(?:garage|deck|structure)s?\b/i],
  ["application", "floor", /\bsub-?floor(?:ing|s)?\b/i],
  ["room_ceiling", "exclude", /\bwalls?\s+only\b|\b(?:no|without\s+(?:the|a)?)\s*ceilings?\b/i],
  // Hours of Service: "my 60 hour clock" is the 60-hour/7-day carrier
  // (2026-12-14: it counted down a 70-hour week).
  ["profile", "property_60_7", /\b60[\s-]*(?:hours?|hrs?)\s+(?:clock|rule|limit)\b|\b60\s*\/\s*7\b/i],
];

// Numbers written in words or shorthand, as digits (2026-12-13): "15 percent
// of 2.5k" took 2.5, "a 350k loan" and "a ten by ten slab" read nothing, and
// "1 1/4 x 6 x 8" filled a 4 in board. "one" alone is left (it is as often a
// pronoun, and "one 20 amp circuit" would gain a stray 1), and a mixed number
// before "inch" is left too: trade sizes ("1-1/4 inch emt") match as written.
const NUM_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const NW = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million";
// `keep`: false skips the words (the door's routing pass), or a Set of a
// tile's own label words, which stay words: "confinement on three sides" is a
// label, not a 3 (2026-12-13).
export function spellNumbers(text, keep) {
  // "parts per million" is a unit, not the number 1,000,000 (2026-12-13).
  let t = String(text).replace(/\bparts?\s+per\s+million\b/gi, "ppm").replace(/\bparts?\s+per\s+billion\b/gi, "ppb");
  if (keep !== false) // ...but "three phase", "two pole", "three way" name a kind, not a count.
  t = t.replace(new RegExp(`\\b(?:${NW})(?:[\\s-]+(?:and\\s+)?(?:${NW}))*\\b(?![\\s-]+(?:phase|ph|pole|way|wire|gang|prong|stage|speed|ply|piece)s?\\b)`, "gi"), (m) => {
    const ws = m.toLowerCase().split(/[\s-]+/).filter((w) => w !== "and");
    if ((ws.length === 1 && ws[0] === "one") || (keep && ws.every((w) => keep.has(w)))) return m;
    let total = 0, cur = 0;
    for (const w of ws) {
      if (w === "hundred") cur = (cur || 1) * 100;
      else if (w === "thousand" || w === "million") { total += (cur || 1) * (w === "thousand" ? 1e3 : 1e6); cur = 0; }
      else cur += w === "one" ? 1 : NUM_WORDS[w];
    }
    return String(total + cur);
  });
  // A compound duration is one number (2026-12-13: "1 hr 30 min" and "1:30
  // hours" filled 1 hour -- or 3,600 s -- in 135 time boxes).
  // No comma between the parts, and the smaller part under 60: "24 hr, 120
  // min" is two values.
  const HR = "(?:hours?|hrs?|h)", MIN = "(?:minutes?|mins?|m)", SEC = "(?:seconds?|secs?|s)";
  t = t.replace(/\ban\s+hour\s+and\s+a\s+half\b/gi, "1.5 hours")
    .replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*${HR}\\b\\s*(?:and\\s+)?(\\d+(?:\\.\\d+)?)\\s*${MIN}\\b`, "gi"), (m, h, mi) => (+mi < 60 ? `${+(+h + mi / 60).toFixed(6)} hours` : m))
    .replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*(?:minutes?|mins?)\\b\\s*(?:and\\s+)?(\\d+(?:\\.\\d+)?)\\s*${SEC}\\b`, "gi"), (m, mi, se) => (+se < 60 ? `${+(+mi + se / 60).toFixed(6)} minutes` : m))
    // ...and a volume in gallons and quarts ("2 gal 2 qt" filled 2 gal).
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:gal(?:lons?)?)\s*(?:and\s+)?([0-3](?:\.\d+)?)\s*(?:qts?|quarts?)\b/gi, (m, g, q) => `${+(+g + q / 4).toFixed(6)} gallons`)
    // ...and so is a weight in pounds and ounces: "5 lb 8 oz" filled 5 lb in
    // 174 weight boxes (2026-12-13).
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?|#)\s*(?:and\s+)?(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b(?!\s*(?:per|\/|a\s))/gi, (m, l, oz) => (+oz < 16 ? `${+(+l + oz / 16).toFixed(6)} lb` : m))
    .replace(new RegExp(`\\b(\\d+):([0-5]\\d)\\s*(${HR}|${MIN})\\b`, "gi"), (m, a, b, u) => `${+(+a + b / 60).toFixed(6)} ${/^h/i.test(u) ? "hours" : "minutes"}`);
  return t
    .replace(/\bhalf\s+a\s+dozen\b/gi, "6").replace(/\b(?:a\s+)?dozen\b/gi, "12")
    .replace(/\b(\d+)\s+and\s+(?:a\s+)?half\b/gi, (m, n) => String(+n + 0.5))
    .replace(/\b(?:a|one)\s+half\s+(?=(?:an?\s+)?(?:inch|foot|ft|mile|gallon|yard|pound|hour|cup|ton|acre)s?\b)/gi, "0.5 ").replace(/\bhalf\s+an?\s+(?=(?:inch|foot|mile|gallon|yard|pound|hour|cup|ton|acre)\b)/gi, "0.5 ")
    .replace(/\b(?:a|one)\s+quarter\s+(?=(?:inch|mile|pound|hour|ton|cup|gallon|acre)s?\b)/gi, "0.25 ")
    // ...attached ("350k"; "layer 1 k" is a conductivity), and not "2K paint"
    // (two-component) or "4k tv".
    .replace(/(\d+(?:\.\d+)?)k\b(?![\w.])(?!\s*(?:paint|clear|coat|primer|epoxy|urethane|resin|tv|monitor|video|display|resolution)\b)/gi, (m, n) => String(+(n * 1000).toFixed(6)))
    .replace(/\$\s*(\d+(?:\.\d+)?)\s*(?:m|mm|million)\b/gi, (m, n) => "$" + +(n * 1e6).toFixed(6))
    .replace(/(\d+(?:\.\d+)?)\s+million\b/gi, (m, n) => String(+(n * 1e6).toFixed(6)))
    .replace(/\b(\d+)[\s-]+(\d+)\/(\d+)(?=\s*(?:x|by|hp|horsepower|ft|feet|foot|lbs?|pounds?|gallons?|yards?|miles?|hours?|hrs?|tons?|cups?)\b)/gi,
      (m, a, b, c) => (+c ? String(+(+a + b / c).toFixed(6)) : m));
}

export function queryFill(query, rows, opts) {
  const empty = { filled: {}, missing: [], unmatched: [] };
  if (!Array.isArray(rows) || !rows.length) return empty;
  query = spellNumbers(query, new Set(rows.flatMap((r) => [String(r.l || ""), ...(Array.isArray(r.o) ? r.o.map(String) : [])]).join(" ").toLowerCase().split(/[^a-z]+/)));
  // A sign in words is a sign: "minus 10 degrees", "negative 10", the
  // typographic minus "\u221210" and "10 below zero" all filled +10, a 20-degree
  // error in a heating or freeze answer (2026-12-13). "100 minus 20" (a
  // figure before it) is arithmetic and is left alone.
  query = String(query).replace(/\u2212(?=\s?\d)/g, "-")
    .replace(/(^|[^\d\s]\s*|^\s*)\b(?:minus|negative)\s+(\d)/gi, "$1-$2")
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:°\s*)?(?:degrees?\s*)?(?:f\b|fahrenheit\s*)?\s*below\s+(?:zero|0)\b/gi, "-$1 degrees");
  // Scales in words: "72 degrees fahrenheit", "22 celsius", "22 centigrade",
  // "72 deg" were unread in every temperature box, and "22 centigrade"
  // filled 22 as F (2026-12-13).
  query = query.replace(/\b(-?\d+(?:\.\d+)?)\s*(?:°\s*|deg(?:rees?|s)?\.?\s*)?fahrenheit\b/gi, "$1°F")
    .replace(/\b(-?\d+(?:\.\d+)?)\s*(?:°\s*|deg(?:rees?|s)?\.?\s*)?(?:celsius|centigrade)\b/gi, "$1°C")
    .replace(/\b(-?\d+(?:\.\d+)?)\s*degs?\.?(?=\s|$|[,;?!])(?!\s*[fc]\b)/gi, "$1 degrees");
  // A plan with foot marks: "20'x20'", "20 ft. x 20 ft." read nothing
  // (2026-12-13).
  // Only the mark and "ft." forms: "4 ft by 4 ft by 4 inch" already reads.
  query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:'|ft\.)\s*(?:x|by|\u00d7)\s*(\d+(?:\.\d+)?)\s*(?:'|ft\.)?(?=[\s,;?!]|$)(?!\s*(?:x|by)\s*\d)/gi, "$1 x $2 ft")
    // "between 1800 and 2000 sq ft" is a range, not two values: it filled
    // 1800 as the roof and 2000 as the footprint. Ask instead.
    .replace(/\bbetween\s+\$?\d[\d,]*(?:\.\d+)?\s+and\s+\$?\d[\d,]*(?:\.\d+)?/gi, "of some");
  // An above-ground pool is named diameter by wall height: "a 24'x4' round
  // pool" is 24 across and 4 deep, not 24 by 4 (2026-12-13).
  if (rows.some((r) => r.d === "diameter_ft") && rows.some((r) => r.d === "shallow_ft") && rows.some((r) => r.d === "deep_ft"))
    query = query.replace(/\b(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(?:ft\s+)?(?:(?:above[\s-]ground|swimming)\s+)?round\s+(?:above[\s-]ground\s+)?pool\b|\bround\s+pool\s+(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s*ft)?\b/i,
      // ...and a wall over 12 is inches: an "18 x 52" pool has a 52 in wall.
      (m, a, b, c, d) => { const h = +(b || d) > 12 ? +((b || d) / 12).toFixed(6) : (b || d); return `round pool, Diameter ${a || c} ft, Shallow-end depth ${h} ft, Deep-end depth ${h} ft,`; });
  // "8' studs for a 24' wall": a stud's length is the piece, not the wall
  // (2026-12-13: it filled an 8 ft wall).
  if (!rows.some((r) => /\bstud\s+length\b|\blength\s+of\s+(?:the\s+)?studs?\b|\bstud\s+height\b/i.test(r.l || "")))
    query = query.replace(/\b\d+(?:\.\d+)?\s*(?:'|-?\s*(?:ft|foot|feet)\b)\s*(?:long\s+)?(?=studs?\b)/gi, "");
  // A plan in metres is the same plan in feet: "a 4m x 5m room" read only the
  // 4 (as a length), and "a 6m x 4m slab" nothing (2026-12-13).
  query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)?\s*(?:x|by|\u00d7)\s*(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)\b(?!\s*(?:[23\u00b2\u00b3^]|squared|cubed))/gi,
    (m, a, b) => `${+(a * 3.280839895).toFixed(6)} by ${+(b * 3.280839895).toFixed(6)} ft`);
  const valueNamed = new Set(); // solve-for option words that name a written number
  const presetSelect = {}; // a select a rewrite settled outright (key -> option)
  for (const [key, opt, re] of OPTION_PHRASES) {
    if (key in presetSelect) continue;
    const row = rows.find((r) => r.d === key && r.k === "select" && Array.isArray(r.o) && r.o.includes(opt));
    const m = row && re.exec(String(query));
    if (m && !/\b(?:not|no|without)\s+(?:\w+\s+)?$/i.test(String(query).slice(0, m.index))) presetSelect[key] = opt;
  }
  // 120 V is single phase (2026-12-13: "a 1 hp motor at 120 volts" asked).
  if (!("phase" in presetSelect) && /\b1[12][05]\s*(?:v|volts?|vac)\b/i.test(String(query)) && !/\b(?:3|three)[\s-]*(?:phase|ph)\b/i.test(String(query))) {
    const ph = rows.find((r) => r.d === "phase" && r.k === "select" && Array.isArray(r.o) && r.o.includes("single"));
    if (ph) presetSelect.phase = "single";
  }
  // Settle the mode first: a slab has no stem thickness for "4 in thick".
  if (rows.some((r) => Array.isArray(r.w))) {
    const mode = queryFill(query, rows.filter((r) => !Array.isArray(r.w)), opts);
    rows = activeRows(rows, mode.filled);
    if (!rows.length) return mode;
  }

  // A `text` field is not a numeric field. `tire-gearing` wants a tire size
  // written `P265/70R17` and `tphc-window` wants a clock time `10:30`; both were
  // in this list, so the extractor handed them the first bare number it found
  // and wrote "33" and "10" into them. Neither is a quantity, and no conversion
  // makes it one -- the governing rule at the top of this file says a wrong
  // prefill is worse than no prefill. They are still named in the ask card.
  const numberRows = rows.filter(
    (r) => r.k !== "select" && r.k !== "checkbox" && r.k !== "text" && r.k !== "textarea",
  );
  const selectRows = rows.filter((r) => r.k === "select" && Array.isArray(r.o));

  // Literal option values are protected from the rewrites. See rewriteQuery.
  const protect = new Set();
  for (const r of selectRows) for (const o of r.o) protect.add(String(o).toLowerCase().replace(/\s+/g, ""));

  // "20 ft 18 in" is never one measurement, and the rule above already refuses
  // it. "40 ft 6 in" genuinely might be -- 40'6" is how a carpenter writes it.
  // What settles it is the TILE: when it measures one field in feet and
  // another in inches, a question carrying both is far more likely answering
  // both than writing one of them the long way, and merging destroys a value
  // outright rather than merely mis-homing it. The unambiguous tick form
  // (40'6") is untouched and still means one measurement.
  const skip = new Set();
  if (numberRows.some((r) => rowUnit(r) === "ft") && numberRows.some((r) => rowUnit(r) === "in")) {
    skip.add("spelled-feet-inches");
  }
  // Sheet goods are sized in feet: on a tile that asks for a sheet's width and
  // length in feet, "a 4 by 8 sheet" / "4x8 sheet" is that size, not 8 sheets
  // or a 4 x 8 in stick of lumber (2026-12-08: wood-panel-weight answered 8
  // sheets, 552 lb, for one).
  const sheetSide = (w) => numberRows.some((r) => rowUnit(r) === "ft" && /\b(sheet|panel)\b/i.test(r.l || "") && new RegExp("\\b" + w + "\\b", "i").test(r.l || ""));
  if (sheetSide("width") && sheetSide("length")) {
    // ...and so is one written before the board itself: "4x12 drywall",
    // "10 sheets of 4x12 drywall" (2026-12-15: the 4x12 went unread).
    query = String(query).replace(/\b(?<!\d\s*(?:x|by)\s*)(\d+(?:\.\d+)?)\s*(?:x|by)\s*(\d+(?:\.\d+)?)(?:\s*(?:ft|feet|foot|'))?(?=\s+(?:\d+(?:\.\d+)?(?:\/\d+)?\s*(?:in(?:ch(?:es)?)?\b|")?\s*)?(?:sheets?|panels?|drywall|sheetrock|gypsum|wallboard|plywood|osb|mdf)\b)/gi,
      (m, a, b) => `${a} ft wide, ${b} ft long`);
  }
  // "loan payment 25000 at 7%", "mortgage payment on 300000": on a tile with
  // one loan/principal dollar box, a bare sum of 1,000 or more followed by
  // "at", "for", "mortgage", "loan", a kind of loan ("car loan") or a money verb ("grow", "invested") is that sum (2026-12-08).
  const loanRows = numberRows.filter((r) => rowUnit(r) === "usd" && (/\b(loan|principal)\b/i.test(r.l || "") || r.d === "principal"));
  if (loanRows.length === 1) {
    // Named by the box's own caption when other dollar boxes sit beside it:
    // PITI's tax, insurance and HOA boxes left a bare "$300000" unplaced
    // (2026-12-08).
    const others = numberRows.some((r) => rowUnit(r) === "usd" && r !== loanRows[0]);
    const tag = others ? String(loanRows[0].l || "").split(",")[0].trim().toLowerCase() + " " : "";
    query = String(query).replace(/(^|[^$\d.,])(\d{1,3}(?:,\d{3})+|\d{4,})(?=\s+(?:at|for|mortgage|loan|grow|grows|invested|saved|deposited|deposit|investment|(?:car|auto|truck|student|personal|home|house|boat)\s+loan)\b)/gi, (m, pre, n) => pre + tag + "$" + n);
    // "my monthly mortgage payment" asks for the answer; its "monthly" is not
    // the Monthly HOA or Monthly PMI box, and it pulled the sum away from the
    // loan box (2026-12-08).
    if (others) query = query.replace(/\bmonthly\s+((?:mortgage\s+|loan\s+|car\s+)?payments?)\b/gi, "$1");
  }
  // "pay off 5000 credit card at 20 percent paying 200 a month": on a tile
  // with one dollar Balance box and one dollar payment box, the sum before
  // card/balance/debt is the balance and the sum paid a month is the payment
  // (2026-12-08: debt-payoff-time read neither, and "paying" pulled the 20%).
  const usdRow = (re) => numberRows.filter((r) => rowUnit(r) === "usd" && re.test(r.l || "")).length === 1;
  if (usdRow(/\bbalance\b/i) && usdRow(/\bpayment\b/i)) {
    const month = /\s*(?:(?:a|per|each|every)\s*month|monthly|\/\s*mo(?:nth)?)\b/.source;
    query = String(query)
      .replace(new RegExp(`\\bpay(?:ing)?\\s+\\$?(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)(?:${month})?`, "i"), (m, n) => "monthly payment $" + n)
      .replace(new RegExp(`(?<![\\w$.,])(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)${month}`, "i"), (m, n) => "monthly payment $" + n)
      .replace(/(?<![\w$.,])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s+(?=(?:credit\s+card|card|balance|debt)\b)/i, (m, n) => "balance $" + n + " ")
      .replace(/\b(?:balance|debt)\s+of\s+\$?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)/i, (m, n) => "balance $" + n);
  }
  // A bare "16 on center" is inches of spacing on a tile with an inch Spacing
  // box (2026-12-08: joist-count put the 16 into Extra joists).
  if (numberRows.some((r) => rowUnit(r) === "in" && /\bspacing\b/i.test(r.l || ""))) {
    query = String(query).replace(/(?<![\d./])(\d+(?:\.\d+)?)\s+(?=(?:on\s+cent(?:er|re)|o\.?c\.?)(?![a-z]))/gi, "$1 in ");
  }
  // "a 12 by 20 deck" on a tile with a Run and a Span box: joists span the
  // short side (spans are limited) and are spaced along the long one
  // (2026-12-08: joist-count answered the 16 ft default run instead).
  const ftRow = (re) => numberRows.some((r) => rowUnit(r) === "ft" && re.test(r.l || ""));
  if (ftRow(/^run\b/i) && ftRow(/\bspan\b/i)) {
    query = String(query).replace(/\b(?<!\d\s*(?:x|by)\s*)(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')?(?=\s+(?:deck|floor|room|porch|addition|garage|shed|barn|house|building|roof)\b)/i,
      (m, a, b) => `run ${Math.max(a, b)} ft, span ${Math.min(a, b)} ft`)
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet|')\s+wide(?=\s+(?:deck|floor|room|porch|addition)\b)/i, (m, n) => `run ${n} ft`);
  }
  // "a 12x16 deck" on a tile asking the width across the boards and the
  // board run: the boards run the long way, as the joists span the short one
  // in the rule above (2026-12-08: deck-board-takeoff read neither). Written
  // without "deck" or "board": the tile's name words are not field names.
  if (ftRow(/\bacross the boards\b/i) && ftRow(/\bboard run\b/i)) {
    query = String(query).replace(/\b(?<!\d\s*(?:x|by)\s*)(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')?(?=\s+(?:deck|porch|floor|dock)\b)/i,
      (m, a, b) => `${Math.max(a, b)} ft long and ${Math.min(a, b)} ft wide`);
  }
  // "from 20 to 80 percent" on a tile with a Start and a Target percent box
  // is that pair; left alone the 20 took the battery size beside it
  // (2026-12-08, ev-charge-time).
  const pctRow = (re) => numberRows.filter((r) => rowUnit(r) === "pct" && re.test(r.l || "")).length === 1;
  if (pctRow(/^start\b/i) && pctRow(/^target\b/i)) {
    query = String(query).replace(/\bfrom\s+(\d+(?:\.\d+)?)\s*(?:%|percent)?\s+to\s+(\d+(?:\.\d+)?)\s*(?:%|percent)/i,
      (m, a, b) => `start ${a} percent, target ${b} percent`);
  }
  // "blocks" for a wall are the standard 8x8x16 CMU when the dropdown offers
  // it and no other block size is written (2026-12-08: masonry-count left the
  // unit unset and the door fell through to the stacking-height tile).
  if (selectRows.some((r) => r.o.includes("cmu_8x8x16")) && !/\b8\s*x\s*16\s*x\s*16\b/i.test(query)) {
    query = String(query).replace(/\b(?:(?:cinder|concrete|cmu)\s+)?blocks?\b/i, "cmu_8x8x16");
  }
  // "the hypotenuse of a 3 4 triangle" on a find-diagonal tile is its two
  // sides (2026-12-08: layout-squaring read neither).
  if (selectRows.some((r) => r.o.includes("find-diagonal")) && numberRows.some((r) => r.d === "side_a") && numberRows.some((r) => r.d === "side_b")) {
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:,|and|by|x)?\s*(\d+(?:\.\d+)?)\s+(?:right\s+)?triangle\b/i,
      (m, a, b) => `find-diagonal side a ${a}, side b ${b}`);
  }
  // "to R38" / "R-38" is the R-value where exactly one box asks for one
  // (2026-12-12: blown insulation left "R38" unread and asked for it).
  const rValueRows = numberRows.filter((r) => /\bR-value\b/i.test(r.l || ""));
  // ...typed lower case too: "at r38" (2026-12-13).
  if (rValueRows.length === 1) query = String(query).replace(/\b[Rr]-?\s?(\d{1,3}(?:\.\d+)?)\b/g, (m, n) => `${rValueRows[0].l} ${n}`);
  // A conduit's trade size names the conduit, it is not a length: "1/2 inch
  // emt" filled a 0.5 in stub height and offset (2026-12-12). Where a bender
  // take-up dropdown is keyed by size it picks that; where no box asks for a
  // trade size the number is dropped.
  if (!rows.some((r) => /trade|conduit_size|raceway_size/.test(r.d) || (r.o || []).includes("3/4"))) {
    const takeup = selectRows.find((r) => r.d === "deduct_in");
    const TAKEUP = { "1/2": "5", "3/4": "6", "1": "8", "1-1/4": "11" };
    query = String(query).replace(/(?<![\d/.-])(1-1\/4|1\/2|3\/4|1)\s*(?:inch|in\b|")?\s*(?=(?:emt|imc|rmc|rigid|conduit)\b)/gi,
      (m, size) => (takeup && takeup.o.includes(TAKEUP[size]) ? `${takeup.l} ${TAKEUP[size]} ` : ""));
  }
  // A "4x8 sheet" is feet, and "1/4 plate" is its thickness: both had been
  // read as inches into thickness/width/length (2026-12-12).
  const plateBox = (k) => numberRows.find((r) => r.d === k && r.u === "in");
  if (plateBox("thickness_in") && plateBox("width_in") && plateBox("length_in") && selectRows.some((r) => r.o.includes("plate"))) {
    query = String(query)
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s+(?=sheets?\b)/gi,
        (m, a, b) => (Number(a) <= 20 && Number(b) <= 20 ? `Width ${Number(a) * 12} in, Length ${Number(b) * 12} in, ` : m))
      .replace(/\b(\d+\/\d+|\d*\.\d+|\d+)\s*(?:inch|in\b|")?\s*(?:thick\s+)?(?=(?:(?:steel|aluminum|aluminium|stainless|brass|copper|mild)\s+)?plate\b)/gi,
        (m, t) => `Thickness ${t} in `);
  }
  // Money words (2026-12-12): "30 an hour" is the one wage/rate box, "i
  // charge 150" the selling price, a "10000 job" its price; "sod pallets for
  // 2000 sq ft" is the lawn, not the pallet size.
  const one = (re) => { const m = numberRows.filter((r) => re.test(r.l || "")); return m.length === 1 ? m[0] : null; };
  const wage = one(/\b(?:wage|regular rate|hourly rate|labor rate|billing rate)\b/i);
  if (wage) query = String(query).replace(/\$?(\d+(?:\.\d+)?)\s*(?:(?:an|a|per)\s+hour|\/\s*(?:hr|hour)|hourly)\b/gi, (m, n) => `${wage.l} ${n}`);
  const price = numberRows.find((r) => r.d === "price");
  if (price) {
    query = String(query).replace(/\b(?:charge|charging|sell(?:ing)?(?:\s+(?:it|them))?\s+for|bill(?:ing)?)\s+\$?(\d[\d,]*(?:\.\d+)?)/gi, (m, n) => `${price.l} ${n}`)
      // A following noun claims its number ("10000 job" read as ten thousand
      // jobs), so the box's name goes first and the noun goes.
      .replace(/\$?(\d[\d,]*(?:\.\d+)?)\s+job\b/gi, (m, n) => `${price.l} ${n}`);
    const cost = numberRows.find((r) => r.d === "cost");
    // ...but not a number a price word already names: "price 5000 cost 3800"
    // filled the cost with 5000 (2026-12-13).
    if (cost) query = query.replace(/(?<!\b(?:price|selling|sell(?:s|ing)?\s+(?:it\s+)?for|charge|charging)\s+\$?)(?<![\d.,])\$?(\d[\d,]*(?:\.\d+)?)\s+(?:in\s+)?costs?\b/gi, (m, n) => `${cost.l} ${n}`);
  }
  // The markup tile has a Cost and one bare Value whose meaning the mode sets:
  // "a 5000 dollar job" is the cost, "20 percent margin" the value.
  const mval = numberRows.find((r) => r.d === "value" && r.l === "Value");
  const mcost = numberRows.find((r) => r.d === "cost");
  if (mval && mcost && selectRows.some((r) => r.o.includes("margin_percent") && r.o.includes("markup_percent"))) {
    query = String(query)
      .replace(/\$?(\d[\d,]*(?:\.\d+)?)\s*(?:dollars?|usd)?\s+(?:job|cost)\b|\bcosts?\s+(?:of\s+)?\$?(\d[\d,]*(?:\.\d+)?)/gi, (m, a, b) => `, ${mcost.l} ${a || b},`)
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:%|percent)\s+(margin|markup)\b|\b(margin|markup)\s+(?:of\s+)?(\d+(?:\.\d+)?)\s*(?:%|percent)/gi,
        (m, a, w1, w2, b) => `, ${w1 || w2}, ${mval.l} ${a || b},`);
  }
  // ...and where markup and margin are boxes of their own ("Markup %",
  // "Gross margin %": a percent sign is no unit the reader knows), each by its
  // word (2026-12-13: "what markup for a 30 percent margin" read nothing).
  const mkRow = numberRows.find((r) => r.d === "markup_pct"), mgRow = numberRows.find((r) => r.d === "margin_pct");
  if (mkRow && mgRow) {
    const box = (w) => (/^margin$/i.test(w) ? mgRow : mkRow).l;
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:%|percent)\s+(?:gross\s+)?(margin|markup)\b|\b(margin|markup)\s+(?:of\s+|is\s+)?(\d+(?:\.\d+)?)\s*(?:%|percent)/gi,
      (m, a, w1, w2, b) => `, ${box(w1 || w2)} ${a || b},`);
  }
  // A thread written as its size and pitch, "1/2-13", "3/8-16", "#10-24":
  // the diameter and the threads per inch (2026-12-13). Only a pair in the
  // ASME B1.1 UNC/UNF series, so "10-20" (a range) is never a thread.
  const thDia = numberRows.find((r) => ["diameter_in", "major_dia_in"].includes(r.d));
  if (thDia) {
    const UN = { "1/4": [20, 28], "5/16": [18, 24], "3/8": [16, 24], "7/16": [14, 20], "1/2": [13, 20], "9/16": [12, 18], "5/8": [11, 18], "3/4": [10, 16], "7/8": [9, 14], "1": [8, 12, 14],
      "#4": [40, 48], "#5": [40, 44], "#6": [32, 40], "#8": [32, 36], "#10": [24, 32], "#12": [24, 28] };
    const tpiRow = numberRows.find((r) => r.d === "tpi");
    query = String(query).replace(/(?<![\d/.#])(#\d{1,2}|\d\/\d{1,2}|1)\s*-\s*(\d{1,2})(?![\d/.])/g, (m, size, tpi) => {
      if (!(UN[size] || []).includes(Number(tpi))) return m;
      const dia = size.startsWith("#") ? 0.06 + 0.013 * Number(size.slice(1)) : size.includes("/") ? Number(size.split("/")[0]) / Number(size.split("/")[1]) : 1;
      return `, ${thDia.l} ${+dia.toFixed(4)}${rowUnit(thDia) ? " in" : ""}${tpiRow ? `, ${tpiRow.l} ${tpi} tpi` : ""},`;
    });
  }
  // "an 80 cubic foot argon tank": a gas cylinder by its size, where the
  // following word would otherwise claim the number (2026-12-13). One
  // cylinder box only (a cutting rig has an oxygen and a fuel cylinder).
  const cylBoxes = numberRows.filter((r) => rowUnit(r) === "ft3" && /\b(?:cylinder|bottle|tank)\b/i.test(r.l || ""));
  if (cylBoxes.length === 1) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:cu\.?\s*ft|cubic\s+f(?:oo|ee)t|ft3|cf)\s+(?:[a-z]+\s+)?(?:tank|cylinder|bottle)s?\b/gi, (m, n) => `, ${cylBoxes[0].l} ${n} ft3,`);
  // "1 lb of nitrogen per 1000 sq ft" is the nitrogen rate, not a 1000%
  // nitrogen fertilizer (2026-12-13).
  const nRate = numberRows.find((r) => r.d === "n_lb_per_1000");
  if (nRate) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)\s+(?:of\s+)?(?:actual\s+)?(?:nitrogen|n)\s+(?:per|\/|a|every)\s*1,?000(?:\s*(?:sq\.?\s*ft|square\s+feet|sf|ft2))?/gi, (m, n) => `, ${nRate.l} ${n},`);
  // "a sheet of 1/2 inch drywall": the board by its thickness is its surface
  // weight, the nominals the box's own label prints. The thickness had no box,
  // so the sheet weighed as 5/8 Type X (2026-12-14).
  const gypRow = numberRows.find((r) => r.d === "surface_weight_psf");
  if (gypRow) {
    const PSF = { "1/4": 1.2, "3/8": 1.4, "1/2": 1.6, "5/8": 2.2 };
    query = String(query).replace(/(?<![\d/.])(1\/4|3\/8|1\/2|5\/8)\s*(?:"|in\.?|inch(?:es)?)?(?:\s+|-)(?:(?:type\s*x|regular|standard|fire[\s-]*rated|moisture[\s-]*resistant)\s+)?(?:sheets?\s+of\s+)?(?=(?:drywall|gypsum|sheetrock|wall\s*board|gyp\s*board|board)\b)/gi, (m, t) => `, ${gypRow.l} ${PSF[t]}, `);
  }
  // "a sheet of osb" is the panel's density, the nominal its box's own label
  // prints: OSB and MDF weighed as plywood at 36 lb/ft3 (2026-12-15: a 4x8
  // of OSB answered 69 lb, not 80).
  const panelRow = numberRows.find((r) => r.d === "density_pcf" && /^panel density$/i.test(r.l || ""));
  if (panelRow && !/\d\s*(?:pcf|lb\/ft|lbs?\s+per\s+(?:cu|cubic))/i.test(String(query))) {
    const PCF = { osb: 42, mdf: 48 };
    const said = [...new Set((String(query).match(/\b(osb|mdf)\b/gi) || []).map((w) => w.toLowerCase()))];
    if (said.length === 1) query = String(query) + `, ${panelRow.l} ${PCF[said[0]]},`;
  }
  // "double time after 60 hours" is the threshold, never the hours worked
  // (2026-12-13: it swapped with "50 hours").
  const dtRow = numberRows.find((r) => r.d === "double_time_threshold_hr");
  if (dtRow) query = String(query).replace(/\bdouble[\s-]*time\s+(?:after|over|past|beyond|starts?\s+at|at)\s+(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)?/gi, (m, n) => `, ${dtRow.l} ${n} hr,`);
  // "for 30 years per month": the per month is what is asked (the payment),
  // not the term's unit (2026-12-13).
  if (numberRows.some((r) => ["mo", "yr"].includes(rowUnit(r)))) query = String(query).replace(/\b(\d+(?:\.\d+)?\s*(?:years?|yrs?))\s+(?:per|a|each)\s+month\b/gi, "$1,");
  // "3 #6 THHN", "4 number 10 wires", "4 4/0": a count of conductors of one
  // size (spec-v2066). The count goes to the conductor count, the size to AWG.
  const awgSel = selectRows.find((r) => (r.d === "awg" || r.d === "largest_awg_for_clamp_and_device") && r.o.includes("12"));
  const condCount = numberRows.find((r) => r.d === "count" && /conductor/i.test(r.l || ""));
  if (awgSel && condCount) {
    // The raceway by its trade name (PVC is the Schedule 40 column).
    const cSel = selectRows.find((r) => r.d === "conduit" && r.o.includes("PVC_40"));
    if (cSel && !/\bsch(?:edule)?\.?\s*80\b/i.test(String(query))) {
      if (/\bpvc\b/i.test(String(query))) presetSelect[cSel.d] = "PVC_40";
      else if (/\b(?:rigid|rmc|grc)\b/i.test(String(query)) && cSel.o.includes("RMC")) presetSelect[cSel.d] = "RMC";
    }
    // The size is set directly and its number taken out of the text: "8"
    // beside "3/4 emt", or "4/0" read as a fraction, never reached the select.
    const take = (m, n, a) => { if (!awgSel.o.includes(a) || presetSelect[awgSel.d]) return m; presetSelect[awgSel.d] = a; return `, ${condCount.l} ${n}, `; };
    query = String(query).replace(/\b(\d{1,3})\s+(?:#\s*|no\.?\s*|number\s+)?(\d{1,2}(?:\/0)?)(?:\s*(?:awg|gauge|ga))?\s+(?=(?:thhn|thwn(?:-2)?|xhhw(?:-2)?|wires?|conductors?|cu|copper|al)\b)/i, take)
      .replace(/\b(\d{1,3})\s+(?:#\s*|no\.?\s*|number\s+)(\d{1,2}(?:\/0)?)\b/i, take);
    // A size with no count, "how many 12 gauge wires" (2026-12-13).
    // ...or "#14 wires".
    if (!presetSelect[awgSel.d]) query = query.replace(/(?:#\s*|\bno\.?\s*|\bnumber\s+|\b)(\d{1,2}(?:\/0)?)\s*(?:awg|gauge|ga)\b|#\s*(\d{1,2}(?:\/0)?)(?=\s+(?:thhn|thwn(?:-2)?|xhhw(?:-2)?|wires?|conductors?|cu|copper|al)\b)/i, (m, a, b) => { const v = a || b; if (!awgSel.o.includes(v)) return m; presetSelect[awgSel.d] = v; return " "; });
  }
  // "with 6 #12 and a device": one device yoke (2026-12-13: the fill was
  // checked with none).
  const devRow = numberRows.find((r) => r.d === "devices" && /device/i.test(r.l || ""));
  // "what size box for ...": no box yet, so the fill sizes one (a 0 volume;
  // 2026-12-13). A box the question names ("a 4x4 box") is still asked for.
  const boxVolRow = numberRows.find((r) => r.d === "box_volume_in3");
  if (boxVolRow && /\b(?:what\s+size|how\s+big|how\s+large|minimum|smallest|which)\s+(?:(?:electrical|junction|device|outlet|switch)\s+)?box\b/i.test(String(query)))
    query = String(query) + `, ${boxVolRow.l} 0,`;
  if (devRow) query = String(query).replace(/\b(?:a|an|one|single)\s+(?:device|receptacle|switch|outlet|gfci|duplex)\b/gi, `, ${devRow.l} 1,`)
    // "and 1 switch", "2 receptacles": each device yoke (2026-12-13).
    .replace(/\b(\d{1,2})\s+(?:devices?|receptacles?|switch(?:es)?|outlets?|gfcis?|duplex(?:es)?|dimmers?)\b/gi, (m, n) => `, ${devRow.l} ${n},`);
  // A standard box by its size, "4 x 1-1/2 square box" (NEC Table 314.16(A)).
  const boxSel = selectRows.find((r) => r.d === "standard_box" && r.o.includes("square_4x1.5"));
  if (boxSel) {
    const DEPTH = { "1-1/4": "1.25", "1.25": "1.25", "1 1/4": "1.25", "1-1/2": "1.5", "1.5": "1.5", "1 1/2": "1.5", "2-1/8": "2.125", "2.125": "2.125", "2 1/8": "2.125" };
    query = String(query).replace(/\b(4(?:-11\/16)?)\s*(?:in(?:ch)?|")?\s*(?:x|by)\s*(1[- ]1\/4|1\.25|1[- ]1\/2|1\.5|2[- ]1\/8|2\.125)\s*(?:in(?:ch)?|")?(?:\s+deep)?\s+(square|round|octagon)\b/i, (m, w, d, kind) => {
      const opt = `${/^oct/i.test(kind) ? "round" : kind.toLowerCase()}_${w === "4" ? "4" : "4.6875"}x${DEPTH[d.replace(/\s+/, " ")] || DEPTH[d]}`;
      if (!boxSel.o.includes(opt)) return m;
      presetSelect[boxSel.d] = opt;
      return " box ";
    });
  }
  // A plain SEER where the box asks for SEER2 is that rating times 0.95 (the
  // DOE Appendix M1 external-static delta seer-eer applies), 2026-12-13.
  const seer2Row = numberRows.find((r) => r.d === "seer2");
  if (seer2Row && !numberRows.some((r) => r.d === "seer")) {
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*seer\b(?!\s*2)|\bseer\s+(?:of\s+)?(\d+(?:\.\d+)?)\b(?!\s*seer2)/gi,
      (m, a, b) => `, ${seer2Row.l} ${+(Number(a || b) * 0.95).toFixed(2)},`)
      .replace(/\b(\d+(?:\.\d+)?)\s*seer2\b|\bseer2\s+(?:of\s+)?(\d+(?:\.\d+)?)\b/gi, (m, a, b) => `, ${seer2Row.l} ${a || b},`);
  }
  // Concrete by its everyday words (2026-12-12): a sonotube, pier or post
  // hole is a column ("8 inch tubes 4 ft deep" read 48 in of slab), and
  // "4 ft by 4 ft by 4 inch pad" is a slab's length, width and thickness.
  const shapeRow = selectRows.find((r) => r.d === "shape" && r.o.includes("column") && r.o.includes("slab"));
  if (shapeRow) {
    query = String(query);
    if (/\b(?:sono[\s-]?tubes?|piers?|post\s+holes?|(?:form\s+)?tubes?|caissons?)\b/i.test(query)) {
      // "10 sonotubes 12 inch": ten of them (spec-v2071).
      const countRow = numberRows.find((r) => r.d === "count");
      if (countRow) query = query.replace(/\b(\d{1,4})\s+(?=(?:sono[\s-]?tubes?|piers?|post\s+holes?|(?:form\s+)?tubes?|holes?|caissons?)\b)/i, (m, n) => `, ${countRow.l} ${n}, `);
      query = query
        .replace(/\b(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?\.?)\s*(?:diameter\s+|round\s+|wide\s+)?(?:sono[\s-]?tubes?|piers?|post\s+holes?|(?:form\s+)?tubes?|holes?|caissons?)\b/gi, (m, d) => `, column, diameter ${d} in,`)
        .replace(/\b(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?\.?)\s*(?:wide|across|in\s+diameter|diameter)\b/gi, (m, d) => `, diameter ${d} in,`)
        .replace(/\b(\d+(?:\.\d+)?)\s*(ft|feet|foot|')\s*(?:deep|tall|high|long)\b/gi, (m, h) => `, height ${h} ft,`)
        .replace(/\b(?:sono[\s-]?tubes?|piers?|post\s+holes?|caissons?)\b/gi, "column");
    }
    query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?\.?)(?:\s+(?:thick|deep))?(?=\s+(?:pad|slab|patio|floor|walk|sidewalk|driveway)\b)/gi,
      (m, l, w, t) => `, slab, length ${l} ft, width ${w} ft, thickness ${t} in,`);
  }
  // A production-rate tile's unitless "Quantity of work" is the job's size in
  // whatever unit it is written ("frame a 2000 sq ft house", 2026-12-12).
  const qWork = numberRows.find((r) => r.d === "quantity" && /quantity of work/i.test(r.l || ""));
  if (qWork && numberRows.some((r) => r.d === "units_per_worker_hour")) {
    const crewRow = numberRows.find((r) => r.d === "crew_size");
    if (crewRow) query = String(query).replace(/\b(\d+)[\s-]*(?:man|person|worker|guy)\s+crew\b|\bcrew\s+of\s+(\d+)\b/gi, (m, a, b) => `, ${crewRow.l} ${a || b},`);
    query = String(query).replace(/\b(\d[\d,]*(?:\.\d+)?)\s*(sq(?:uare)?\.?\s*(?:ft|feet|foot)|sf|lf|linear\s+(?:ft|feet)|cy|cubic\s+yards?|squares|sheets|units)\b(?!\s*(?:per|an?|\/)\s)/i, (m, n) => `, ${qWork.l} ${n},`);
  }
  // Break-even by margin (spec-v2065): "50000 overhead" / "fixed costs of
  // 50000" is the fixed costs, "30 percent (gross) margin" the margin.
  const beFixed = numberRows.find((r) => r.d === "fixed_costs");
  const beMargin = numberRows.find((r) => r.d === "margin_pct");
  if (beFixed && beMargin) {
    query = String(query)
      .replace(/\$?(\d[\d,]*(?:\.\d+)?)\s*(?:dollars?|usd)?\s*(?:(?:in|of)\s+)?(?:a\s+(?:year|month)\s+(?:in\s+)?)?(?:overhead|fixed\s+costs?)\b|\b(?:overhead|fixed\s+costs?)\s+(?:of\s+|is\s+|are\s+)?\$?(\d[\d,]*(?:\.\d+)?)/gi, (m, a, b) => `, ${beFixed.l} ${a || b},`)
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:%|percent)\s+(?:gross\s+|contribution\s+)?margin\b|\b(?:gross\s+|contribution\s+)?margin\s+(?:of\s+|is\s+)?(\d+(?:\.\d+)?)\s*(?:%|percent)/gi, (m, a, b) => `, ${beMargin.l} ${a || b},`);
  }
  const lawn = numberRows.find((r) => r.d === "lawn_ft2");
  if (lawn && numberRows.some((r) => r.d === "pallet_ft2")) {
    query = String(query).replace(/\bpallets?\s+(?:of\s+sod\s+)?(?:for|to\s+cover)\s+(\d[\d,]*(?:\.\d+)?)/gi, (m, n) => `pallets for ${lawn.l} ${n}`);
  }
  // Refrigerant gauges (2026-12-12): the pressure boxes carry no unit, so
  // "120 psi suction pressure" filled nothing, and "r410a" missed R_410A. A
  // suction / low-side reading is the suction box, a head / high-side / liquid
  // reading the liquid box, each with its gauge unit.
  // "subcooling" is the subcool mode: left unread, the mode stayed on
  // superheat and answered a subcooling question with a negative superheat.
  if (selectRows.some((r) => r.o.includes("subcool") && r.o.includes("superheat"))) {
    query = String(query).replace(/\bsub-?cool(?:ing|ed)?\b/gi, "subcool");
  }
  // Ducts "(entirely) in conditioned space" are the `-inside` configurations.
  if (selectRows.some((r) => r.o.includes("installed-inside"))) {
    query = String(query).replace(/\b(?:entirely\s+)?in(?:side)?\s+(?:the\s+)?conditioned\s+space\b/gi, "inside conditioned space");
  }
  // A valve question names what it solves for: "what is the pressure drop
  // across a valve with cv 20" put the Cv in the pressure-drop box and chose
  // "solve for Cv" (2026-12-12).
  if (numberRows.some((r) => r.d === "cv") && selectRows.some((r) => r.o.includes("cv") && r.o.includes("dp"))) {
    query = String(query)
      .replace(/\b(?:what\s+is\s+the\s+|find\s+the\s+)?pressure\s+(?:drop|loss)\s+(?:across|through|of|for)\b/gi, "solve for dp, across")
      .replace(/\bwhat\s+(?:is\s+the\s+)?flow\s+(?:through|across|of|for)\b/gi, "solve for flow, through")
      .replace(/\bwhat\s+(?:size\s+)?cv\b(?!\s*\d)/gi, "solve for cv");
  }
  // "maximum loan" / "minimum radius" name the solve-for options maxloan / rmin.
  if (selectRows.some((r) => r.o.includes("maxloan"))) {
    // "a 10 percent debt yield" is the target, not the "yield" mode; "noi" is the income.
    query = String(query).replace(/\b(?:max(?:imum)?)\s+loan\b/gi, "maxloan")
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:%|percent)\s+debt\s+yield\b/gi, "target debt yield $1 percent")
      .replace(/\bnoi\b/gi, "net operating income");
  }
  // "what temperature rise can a tankless give" solves for the rise (dt).
  if (selectRows.some((r) => r.o.includes("dt") && r.o.includes("kbtu"))) {
    query = String(query).replace(/\bwhat\s+(?:temperature|temp)\s+rise\b|\b(?:temperature|temp)\s+rise\s+(?=can\b)/gi, "solve for dt, ");
  }
  // "what size hole can a punch make" solves for the diameter; "1/4 inch plate" is the thickness.
  if (selectRows.some((r) => r.o.includes("diameter") && r.o.includes("thickness")) && numberRows.some((r) => r.d === "thickness_in")) {
    query = String(query).replace(/\b(?:what\s+size|largest|biggest|max(?:imum)?)\s+hole\b/gi, "diameter hole")
      .replace(/\b(\d+\/\d+|\d*\.\d+|\d+)\s*(?:inch|in\b|")?\s*(?:thick\s+)?(?=(?:steel\s+|mild\s+)?(?:plate|sheet|material)\b)/gi, "Material thickness $1 in ");
  }
  if (selectRows.some((r) => r.o.includes("rmin"))) query = String(query).replace(/\b(?:min(?:imum)?)\s+(?:curve\s+)?radius\b/gi, "rmin");
  // A solve-for option written beside a number names that number, not the
  // unknown: "a 199 kbtu tankless" chose "solve for kBTU" and left the burner
  // box empty; "cv 20" chose "solve for Cv" (2026-12-12). The number goes to
  // the box the option stands for, by that box's own label.
  for (const r of selectRows) {
    if (!/\b(solve|find|unknown|calculate)\b/i.test(r.l)) continue;
    for (const o of r.o) {
      const t = String(o).toLowerCase();
      const box = /^[a-z]{2,}$/.test(t) && numberRows.find((n) => n.d === t || n.d.startsWith(t + "_"));
      if (!box) continue;
      // "18 mpg" already fills an MPG box by its unit; only a box the word
      // cannot reach by unit ("Burner input", "Cv") needs the move.
      const asUnit = canonicalUnit(t);
      if (asUnit && rowUnit(box) && unitsCompatible(asUnit, rowUnit(box))) {
        // Still the value's name, not the unknown: "MPG 25" (2026-12-13).
        if (new RegExp(`\\b${t}\\s+(?:of\\s+|=\\s*|is\\s+)?\\d|\\d\\s*${t}\\b`, "i").test(query)) valueNamed.add(t);
        continue;
      }
      // Moved to the end: a first number's window is every word before it, so
      // "flow through a valve with cv 20" read the 20 as the flow.
      const N = "(?<![\\d./,])(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)(?![\\d./]|,\\d)";
      const moved = [];
      const take = (_m, v) => { moved.push(`${box.l} ${v}`); return " "; };
      query = String(query)
        // "18 mpg" beside a box labelled MPG already reads in place.
        .replace(new RegExp(`\\b${N}\\s*${t}\\b`, "gi"), (m, v) => (box.l.toLowerCase() === t ? m : take(m, v)))
        // ...unless the number names its own unit, one the box cannot hold:
        // "30 gallon tank 15 mpg" put 15 in the tank (2026-12-13).
        .replace(new RegExp(`\\b${t}\\s+(?:of\\s+|=\\s*|is\\s+)?${N}(?![\\d.])`, "gi"), (m, v, off, all) => {
          const next = (String(all).slice(off + m.length).match(/^\s*([a-z][a-z/]*)/i) || [])[1];
          const u = next && canonicalUnit(next);
          if (u && !(rowUnit(box) && unitsCompatible(u, rowUnit(box)))) return m;
          // ...and a unit the box CAN hold moves with the number: "tank 10
          // liters" filled a 10 gal tank (2026-12-13).
          return take(m, u ? `${v} ${next}` : v);
        });
      if (moved.length) query = `${query.trim()}, ${moved.join(", ")}`;
      if (box.l.toLowerCase() === t && new RegExp(`\\b${t}\\s+(?:of\\s+|=\\s*|is\\s+)?\\d|\\d\\s*${t}\\b`, "i").test(query)) valueNamed.add(t);
    }
  }
  // A quadrant bearing is written "N 45 E": the quadrant is the two letters,
  // the angle the number between, and the reader is converting it (2026-12-12).
  const quadRow = selectRows.find((r) => r.o.includes("NE") && r.o.includes("SW"));
  const qAngle = numberRows.find((r) => r.d === "quadrant_angle_deg");
  if (quadRow && qAngle && selectRows.some((r) => r.o.includes("bearing_to_azimuth"))) {
    query = String(query).replace(/\b([ns])\s*(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)?\s*([ew])\b/gi,
      (_m, a, v, b) => `bearing_to_azimuth, ${quadRow.l} ${(a + b).toUpperCase()}, ${qAngle.l} ${v}`);
    // "azimuth 225" -- the tile's own name word is kept out of the naming
    // contest, so a bare azimuth needs its degrees said.
    query = query.replace(/\bazimuth\s+(?:of\s+|=\s*|is\s+)?(\d+(?:\.\d+)?)(?!\s*(?:°|deg|[\d.]))/gi, "azimuth $1 deg");
  }
  // A city that names a climate-zone option ("in chicago" -> 5A_Chicago_IL).
  for (const r of selectRows) {
    const cities = r.o.map((o) => [o, /^\d[A-C]?_([A-Za-z]+)_[A-Z]{2}$/.exec(String(o))]).filter(([, m]) => m);
    if (cities.length < 3) continue;
    for (const [o, m] of cities) query = String(query).replace(new RegExp(`\\b${m[1]}\\b`, "i"), o);
  }
  // A phase dropdown offering 1 and 3 is set by "single phase" / "3-phase":
  // the words matched no option, and the answer ran on the default phase.
  const phaseRow = selectRows.find((r) => /phase/i.test(r.l) && r.o.length === 2 && r.o.includes("1") && r.o.includes("3"));
  if (phaseRow) {
    query = String(query)
      .replace(/\b(?:single|one|1)[\s-]*ph(?:ase)?\b/gi, `${phaseRow.l} 1`)
      .replace(/\b(?:three|3)[\s-]*ph(?:ase)?\b/gi, `${phaseRow.l} 3`);
  }
  // Backflow assemblies by name; duct board is the fiberboard duct.
  if (selectRows.some((r) => r.o.includes("RP") && r.o.includes("DC"))) {
    query = String(query).replace(/\bdouble[\s-]*check(?:\s+valve)?\b/gi, "DC")
      .replace(/\b(?:reduced[\s-]*pressure(?:\s+(?:zone|principle))?|rpz|rpba)\b/gi, "assembly RP")
      .replace(/\bpressure\s+vacuum\s+breaker\b/gi, "PVB").replace(/\batmospheric\s+vacuum\s+breaker\b/gi, "AVB");
  }
  if (selectRows.some((r) => r.o.includes("fiberboard"))) query = String(query).replace(/\b(?:duct[\s-]*board|fiberglass\s+duct(?:\s+board)?)\b/gi, "fiberboard");
  // "a 50 ft run" of pipe is its length, where one Pipe length box is the
  // only length and no label says "run" (2026-12-12: gas line left unread).
  const pipeLen = numberRows.filter((r) => /\bpipe length\b/i.test(r.l));
  if (pipeLen.length === 1 && !numberRows.some((r) => /\brun\b/i.test(r.l))) {
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s+run\b/gi, `${pipeLen[0].l} $1 ft`);
  }
  // Rafters or joists across a "30 ft long" roof or floor are spaced along
  // that length -- the run box -- unless the joists themselves are long.
  const spacedAlong = numberRows.find((r) => /spaced along/i.test(r.l));
  if (spacedAlong) {
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s+long\b(?!\s+(?:joists?|rafters?|boards?))(?:\s+(?:deck|roof|floor|garage|porch|shed|building|house))?/gi, ", run $1 ft,");
    const span = numberRows.find((r) => /\bspan\b/i.test(r.l) && r !== spacedAlong);
    if (span) query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s+(?:long\s+)?(?:joists?|rafters?)\b/gi, ", span $1 ft,");
  }
  // Drainage slope (spec-v2060): "1/8 inch per foot" is the slope in the
  // Rise box (in/ft is the default units), "a 2 inch drain" the pipe size.
  const drainSize = selectRows.find((r) => r.d === "pipe_size_in" && r.o.includes("2.5"));
  if (drainSize && numberRows.some((r) => r.d === "rise")) {
    query = String(query)
      .replace(/\b(\d+\/\d+|\d*\.\d+|\d+)\s*(?:inch(?:es)?|in\.?|")?\s*(?:per|\/|a)\s*(?:foot|ft)\b/gi, ", rise $1,")
      .replace(/\b(\d+(?:\.\d+)?|\d+-\d\/\d)\s*(?:inch|in\.?|")?\s+(?=(?:sewer|drain|waste|sanitary|building|pvc|abs|cast iron)?\s*(?:pipe|drain|line|sewer)\b)/gi, ", Drain pipe size $1, ");
  }
  // A fractional horsepower is a motor rating: "a 1/2 hp motor" (2026-12-12:
  // the bare fraction was held back as an ambiguous pair and the hp unread).
  query = String(query).replace(/(^|[^\d\/.-])(\d)\/(\d{1,2})\s*(hp|horse\s*power)\b/gi,
    (_m, lead, a, b, u) => `${lead}${+(Number(a) / Number(b)).toFixed(4)} ${u}`);
  // Rebar by its diameter: "1/2 inch rebar" is bar #4 (sizes are eighths).
  const barRow = selectRows.find((r) => r.d === "bar_size" && r.o.includes("4") && r.o.includes("5"));
  if (barRow) {
    query = String(query).replace(/\b(\d)\/(\d)\s*(?:inch|in\.?|")?\s*(?=(?:rebar|bars?|reinforcing)\b)/gi, (m, a, b) => {
      const n = (Number(a) / Number(b)) * 8;
      return Number.isInteger(n) && barRow.o.includes(String(n)) ? `, ${barRow.l} ${n}, ` : m;
    });
    const lenRow = numberRows.find((r) => /linear feet/i.test(r.l));
    if (lenRow) query = query.replace(/\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:ft|feet|foot|lf|linear\s+feet)\s+of\b/gi, `, ${lenRow.l} $1, of`);
  }
  // NEC 430.248/430.250 columns are MOTOR voltages; a 120/240/480 V system
  // reads the 115/230/460 column (the tables' own notes), where only those
  // are offered (2026-12-12: "480 volts" matched nothing).
  const motorV = selectRows.find((r) => r.o.includes("460") && r.o.includes("230") && !r.o.includes("480") && !r.o.includes("240"));
  if (motorV) query = String(query).replace(/\b(120|240|480)(\s*(?:v|volts?|vac)\b)/gi, (_m, v, u) => ({ 120: "115", 240: "230", 480: "460" })[v] + u);
  // "20 fixture units 100 ft": the label read forward claimed the 100 ft and
  // dropped both (2026-12-12). The count goes with the words before them.
  const wsfuRow = numberRows.find((r) => r.d === "wsfu");
  const dfuRow = numberRows.find((r) => r.d === "dfu_total");
  if (dfuRow) {
    // A sewer or house drain is the building-drain column; a written slope
    // is the slope option ("1/8 inch per foot" -> 0.125).
    const cfg = selectRows.find((r) => r.o.includes("building_drain"));
    const sl = selectRows.find((r) => r.d === "slope_in_per_ft");
    if (cfg) query = String(query).replace(/\b(?:building\s+)?sewer\b|\b(?:house|building)\s+drain\b/gi, "building_drain");
    if (sl) query = String(query).replace(/\b(1\/16|1\/8|1\/4|1\/2)\s*(?:"|in(?:ch(?:es)?)?\.?)?\s*(?:per|\/|a)\s*(?:ft|foot)\b/gi,
      (m, f) => { const v = { "1/16": "0.0625", "1/8": "0.125", "1/4": "0.25", "1/2": "0.5" }[f]; return sl.o.includes(v) ? `, ${sl.l} ${v},` : m; });
  }
  if (dfuRow) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s+(?:(?:drainage|drain|sanitary)\s+)?(?:fixture\s+units?|dfus?)\b/gi, (m, n) => `, ${dfuRow.l} ${n},`);
  // "how many fixture units for a 3 bathroom house" ASKS for the total: no
  // number in it is one (2026-12-12: the 3 bathrooms read as 3 WSFU).
  if ((wsfuRow || dfuRow) && /\bhow\s+many\s+(?:\w+\s+){0,2}(?:fixture\s+units?|wsfu|dfus?)\b/i.test(String(query))) {
    return { filled: {}, converted: [], missing: rows.map((r) => r.d), unmatched: [] };
  }
  if (wsfuRow) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s+(?:(?:water[\s-]+)?supply\s+)?(?:fixture\s+units?|wsfu)\b/gi, (m, n) => `, ${wsfuRow.l} ${n},`);
  // A species by its trade name selects its grade option ("douglas fir" ->
  // DF-L_No2; No. 1 only when written).
  const spRow = selectRows.find((r) => r.o.includes("DF-L_No2") && r.o.includes("SPF_No2"));
  if (spRow) {
    const one = /(?:#|\bno\.?\s*|\bnumber\s+)1\b/i.test(String(query)) && spRow.o.includes("DF-L_No1");
    query = String(query)
      // Never inside an option already written ("DF-L_No2").
      .replace(/\b(?:douglas[\s-]+fir(?:[\s-]+larch)?|doug[\s-]+fir|df(?:-l)?)(?![\w-])/gi, one ? "DF-L_No1" : "DF-L_No2")
      .replace(/\b(?:spruce[\s-]+pine[\s-]+fir|spf)(?![\w-])/gi, "SPF_No2")
      .replace(/\b(?:southern\s+(?:yellow\s+)?pine|syp)(?![\w-])/gi, "SYP_No2")
      .replace(/(?<![\w-])hem[\s-]*fir(?![\w-])/gi, "Hem-Fir_No2");
  }
  // A refrigerant is spelled as its dropdown spells it (R_410A, R-410A).
  const refrig = selectRows.find((r) => r.o.some((v) => /^r[-_]?410a$/i.test(v)));
  if (refrig) {
    query = String(query).replace(/\br[-_\s]?(410a|32|454b|22|134a|407c|404a)\b/gi, (m, n) => {
      const opt = refrig.o.find((v) => v.replace(/[-_]/g, "").toLowerCase() === "r" + n.toLowerCase());
      return opt || m;
    });
  }
  for (const [box, unitBox, side] of [["suction_pressure", "suction_unit", "suction|low[\\s-]*side"], ["liquid_pressure", "liquid_unit", "head|high[\\s-]*side|liquid|discharge"]]) {
    const row = numberRows.find((r) => r.d === box);
    const unit = selectRows.find((r) => r.d === unitBox);
    if (!row || !unit) continue;
    const say = (n, u) => `${row.l} ${n}${u && unit.o.includes(u.toLowerCase()) ? `, ${unit.l} ${u.toLowerCase()}` : ""}`;
    query = String(query)
      .replace(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(psig|psia|psi)?\\s+(?:of\\s+)?(?:${side})\\s+pressure\\b`, "gi"), (m, n, u) => say(n, u === "psi" ? "psig" : u))
      .replace(new RegExp(`\\b(?:${side})\\s+pressure\\s+(?:is\\s+|of\\s+|at\\s+)?(\\d+(?:\\.\\d+)?)\\s*(psig|psia|psi)?\\b`, "gi"), (m, n, u) => say(n, u === "psi" ? "psig" : u));
  }
  // An AISC shape names its weight: "W8x18" is 18 lb/ft (spec-v2059). Read
  // only on a tile that asks for that weight, so the depth is never a number.
  if (numberRows.some((r) => r.d === "nominal_lb_per_ft")) {
    // "3 w10x33 beams" is three pieces.
    query = String(query).replace(/\b(\d+)\s+(?=(?:w|s|m|hp|mc|c|wt)\s?\d{1,2}(?:\.\d+)?\s*x\s*\d)/gi, (m, k) => `${k} pieces `)
      .replace(/\b(?:w|s|m|hp|mc|c|wt)\s?\d{1,2}(?:\.\d+)?\s*x\s*(\d{1,3}(?:\.\d+)?)\b/gi, (m, wt) => `${wt} plf`);
  }
  // "a grade 8 bolt" is SAE Grade 8 where the dropdown offers SAE_8 and no
  // other standard is named (2026-12-12: bolt-torque left the grade unread).
  if (selectRows.some((r) => r.o.includes("SAE_8")) && !/\b(?:astm|a307|a325|a490|metric|class)\b/i.test(query)) {
    query = String(query).replace(/\b(?:sae\s+)?grade\s+([258])\b/gi, (m, g) => `SAE_${g}`);
  }
  // "3-phase" on a tile whose phase dropdown says "three" or "three_phase"
  // (2026-12-08: amps-watts-kva left the phase unread).
  for (const r of selectRows.filter((x) => /phase/i.test(x.d))) {
    for (const [digit, word] of [["3", "three"], ["1", "single"]]) {
      const opt = r.o.find((o) => o === word || o === `${word}_phase`);
      if (opt && !r.o.includes(digit)) query = String(query).replace(new RegExp(`\\b${digit}[\\s-]*(?:phase|ph)\\b`, "gi"), opt === word ? `${word} phase` : opt);
    }
  }
  // "a 5 minute shower" fills the one unitless box whose label opens with that
  // word and names the thing after it ("Minutes per shower", 2026-12-08).
  for (const w of ["minute", "hour", "day", "week", "year"]) {
    const box = numberRows.filter((r) => !rowUnit(r) && new RegExp(`^${w}s?\\b`, "i").test(r.l || ""));
    if (box.length !== 1) continue;
    const label = String(box[0].l).toLowerCase();
    query = String(query).replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*${w}s?\\s+([a-z]{4,})\\b`, "i"),
      (m, n, noun) => (label.includes(noun.toLowerCase().replace(/s$/, "")) ? `${box[0].l} ${n}, ${noun}` : m));
  }
  // "from 2500 to 3200 ppm" beside a Current and a Target box in that unit is
  // those two: "pool from 2500" had filled the pool volume (2026-12-08).
  String(query).replace(/\bfrom\s+(\d+(?:\.\d+)?)\s*(?:[a-z%]+\s+)?to\s+(\d+(?:\.\d+)?)\s*([a-z%]+)/gi, (m, a, b, u) => {
    const cu = canonicalUnit(u);
    const pick = (re) => (cu ? numberRows.filter((r) => re.test(r.l || "") && rowUnit(r) && unitsCompatible(cu, rowUnit(r))) : []);
    const cur = pick(/^(current|existing|starting|start|initial)\b/i), tgt = pick(/^(target|desired|goal)\b/i);
    if (cur.length === 1 && tgt.length === 1) query = String(query).replace(m, `${cur[0].l} ${a} ${u}, ${tgt[0].l} ${b} ${u}`);
    return m;
  });
  // "to 3200 ppm" on a tile with one Target box in that unit and a Current
  // one beside it (2026-12-08: pool-salt-dose left the target unread).
  if (!/\bfrom\b/i.test(String(query))) {
    String(query).replace(/\bto\s+(\d+(?:\.\d+)?)\s*([a-z%]+)/gi, (m, n, u) => {
      const cu = canonicalUnit(u);
      const tgt = cu && numberRows.filter((r) => /^target\b/i.test(r.l || "") && rowUnit(r) && unitsCompatible(cu, rowUnit(r)));
      if (tgt && tgt.length === 1) query = String(query).replace(m, `${tgt[0].l} ${n} ${u}`);
      return m;
    });
  }
  // "a 2 ton system" on a tile whose one Tons box carries no unit: a cooling
  // ton, written before its name (2026-12-08: cfm-per-ton read nothing).
  const tonRows = numberRows.filter((r) => !rowUnit(r) && /\btons?\b/i.test(r.l || ""));
  if (tonRows.length === 1) {
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*-?\s*tons?\b/i, (m, n) => `${tonRows[0].l} ${n}`);
  }
  // "500 bricks" on a unit-count tile is the count and the brick kind
  // (2026-12-08: mortar-mix read nothing).
  const kind = selectRows.find((r) => r.o.includes("brick"));
  const unitCount = numberRows.filter((r) => /^unit count\b/i.test(r.l || ""));
  if (kind && unitCount.length === 1) {
    query = String(query).replace(/\b(\d+)\s+(?:(?:cinder|concrete|cmu)\s+)?(bricks?|blocks?)\b/i, (m, n, w) => {
      const o = /^brick/i.test(w) ? "brick" : kind.o.find((x) => /^cmu/.test(x));
      return o ? `unit count ${n} ${o}` : m;
    });
  }
  // "a 10x8 wall" on a tile with one wall-area box is that area; a stick
  // ("2x6 wall") is thinner than 5 (2026-12-08: masonry-count read nothing).
  const wallArea = numberRows.filter((r) => rowUnit(r) === "ft2" && /\bwall\b/i.test(r.l || ""));
  if (wallArea.length === 1 && !numberRows.some((r) => rowUnit(r) === "ft" && /\b(length|width)\b/i.test(r.l || ""))) {
    query = String(query).replace(/\b(?<!\d\s*(?:x|by)\s*)(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')?(?=\s+walls?\b)/i,
      (m, a, b) => (Math.min(a, b) >= 5 ? `${Math.round(a * b * 1e6) / 1e6} sq ft` : m));
    // ...and "40 ft long, 4 ft high" (2026-12-12: the 40 ft became a 480 in mortar joint).
    query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s*(?:long|wide)\b,?\s*(?:and|by|x)?\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s*(?:high|tall)\b/gi,
      (m, a, b) => `${Math.round(a * b * 1e6) / 1e6} sq ft`);
  }
  // "30 squares" of roofing is 3,000 sq ft on a tile with one roof-area box
  // (2026-12-08: roofing-squares read nothing).
  if (numberRows.filter((r) => rowUnit(r) === "ft2" && /\broof\b/i.test(r.l || "")).length === 1) {
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s+(?:roofing\s+)?squares\b(?!\s+(?:feet|foot|ft|yards?|meters?))/i, (m, n) => `roof area ${Number(n) * 100} sq ft`);
  }
  // "a 100ah battery" is the amp-hour capacity box (2026-12-08).
  const ahRow = numberRows.filter((r) => /(^|_)(amp_hours?|ah)(_|$)/.test(r.d));
  if (ahRow.length === 1) {
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:ah|amp[\s-]*hours?)\b/i, (m, n) => `${String(ahRow[0].l || "").toLowerCase()} ${n},`);
  }
  // "stain for a 12x16 deck": on a tile with one Area box beside room
  // length and width boxes, a deck, floor or fence surface is the area; the
  // room boxes are for walls (2026-12-08: paint-coverage read a room).
  if (numberRows.filter((r) => rowUnit(r) === "ft2" && /^area\b/i.test(r.l || "")).length === 1 && numberRows.some((r) => /\broom length\b/i.test(r.l || ""))) {
    query = String(query).replace(/\b(?<!\d\s*(?:x|by)\s*)(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')?(?=\s+(?:deck|floor|patio|porch|fence|driveway|slab)s?\b)/i,
      (m, a, b) => `area ${Math.round(a * b * 1e6) / 1e6} sq ft,`);
  }
  // "a 5x8 shower wall", "a 10 ft by 8 ft wall": on a tile with one plain
  // Area box and no wall-area box, the wall's two sides are that area
  // (2026-12-08: tile-count read 5 in as a tile width, paint-coverage took
  // only the 8 ft height).
  if (!wallArea.length && numberRows.filter((r) => rowUnit(r) === "ft2" && /^area\b/i.test(r.l || "")).length === 1) {
    query = String(query).replace(/\b(?<!\d\s*(?:x|by)\s*)(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')?(?=\s+(?:(?:shower|tub|bathroom|kitchen|accent|feature|backsplash)\s+)?walls?\b)/i,
      (m, a, b) => (Math.min(a, b) >= 3 ? `area ${Math.round(a * b * 1e6) / 1e6} sq ft,` : m));
  }
  // "water in a 4 inch pipe per foot": one foot of a tile's one Length box.
  if (numberRows.filter((r) => rowUnit(r) === "ft").length === 1 && numberRows.some((r) => rowUnit(r) === "ft" && /^length\b/i.test(r.l || ""))) {
    query = String(query).replace(/\b(?:per|a|each)\s+(?:foot|ft)\b(?![\s-]+(?:of|per)\b)/i, "length 1 ft");
  }
  // "a gallon of water" is one (2026-12-08). Water only: other liquids take
  // their own specific gravity, which the reader must give.
  query = String(query).replace(/\b(?:a|one)\s+gallon\s+of\s+water\b/gi, "1 gallon of water");
  // "a 4 person family" is the People box's count (2026-12-08:
  // household-water-use read nothing from it).
  if (numberRows.filter((r) => /\bpeople\b/i.test(r.l || "")).length === 1) {
    query = String(query).replace(/\b(\d+)[\s-]+(?:person|people|member)s?\b(?:\s+(?:family|household|home|house))?/gi, (m, n) => `${n} people`);
  }
  // "a 7 kw charger" is the wall unit (the EVSE) unless the question says
  // onboard; the onboard box only caps it (2026-12-08: ev-charge-time put the
  // 7 kW into the onboard charger and then asked for the EVSE).
  if (numberRows.some((r) => /\bevse\b/i.test(r.l || "")) && !/\bon-?board\b/i.test(query)) {
    // One bare kW figure only (the name's "charge" words are gone by now, so
    // "charger" cannot be required beside it).
    // The "charger" after it goes too: it is the onboard box's caption word.
    const kw = /\b(\d+(?:\.\d+)?)\s*(?:kw|kilowatts?)\b(?:\s+(?:level\s*2\s+)?(?:home\s+|wall\s+)?charg(?:er|ing\s+station)\b)?/gi;
    if ((String(query).match(kw) || []).length === 1) query = String(query).replace(kw, (m, n) => `evse output power ${n} kw`);
  }
  // "a 500 gallon tank", "a 5 gallon bucket": on a tile with two gallon boxes,
  // the container a number describes names its box -- the Volume one for a
  // pool or tank, the Bucket one for a bucket (2026-12-08: hose-fill-time).
  const galRows = numberRows.filter((r) => rowUnit(r) === "gal");
  if (galRows.length > 1) {
    const vol = galRows.filter((r) => /^volume\b/i.test(r.l || ""));
    const bucket = galRows.filter((r) => /\bbucket\b/i.test(r.l || ""));
    if (vol.length === 1) query = String(query).replace(/\b(\d[\d,]*(?:\.\d+)?)\s*(?:-\s*)?(?:gal|gals|gallons?)\s+(?=(?:above[-\s]ground\s+|in[-\s]ground\s+|swimming\s+|hot\s+)?(?:pool|tank|tub|spa|pond|cistern|aquarium)\b)/i, (m, n) => `${vol[0].l} ${n} gal `);
    if (bucket.length === 1) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:-\s*)?(?:gal|gals|gallons?)\s+(?=bucket\b)/i, (m, n) => `${bucket[0].l} ${n} gal `);
  }
  // Trusses are laid out at 24 in on center unless a spacing is written
  // (2026-12-13: "trusses for a 30 ft garage" counted them at the joists' 16).
  const ocRow = numberRows.find((r) => r.d === "spacing_in");
  if (ocRow && numberRows.some((r) => r.d === "run_ft") && /\btruss(?:es)?\b/i.test(String(query))
    && !/\b\d+(?:\.\d+)?\s*(?:"|in(?:ch(?:es)?)?\.?)\s*(?:spacing|apart|on\s+cent(?:er|re)|o\.?c\.?)|\bspac(?:ing|ed)\b|\bo\.?c\b/i.test(String(query))) {
    query = String(query) + `, ${ocRow.l} 24 in`;
  }
  // A joist's on-center spacing is its tributary width (Lumber Spans).
  const tribRow = numberRows.find((r) => r.d === "tributary_width_in");
  if (tribRow) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?\.?)?\s*(?:on\s+cent(?:er|re)|o\.?c\.?)(?![a-z])/gi, (m, n) => `, ${tribRow.l} ${n} in,`);
  // "2 inch schedule 40 pipe" is a round tube of that pipe's outside diameter
  // and wall (ASME B36.10M; 2026-12-13: a pipe's weight reached a chlorine
  // calculator). [OD, Sch 40 wall, Sch 80 wall], in.
  const tubeShape = selectRows.find((r) => r.d === "shape" && r.o.includes("round-tube"));
  const odRow = numberRows.find((r) => r.d === "dia_in"), idRow = numberRows.find((r) => r.d === "id_in");
  if (tubeShape && odRow && idRow) {
    const NPS = { "1/2": [0.840, 0.109, 0.147], "3/4": [1.050, 0.113, 0.154], "1": [1.315, 0.133, 0.179], "1-1/4": [1.660, 0.140, 0.191],
      "1-1/2": [1.900, 0.145, 0.200], "2": [2.375, 0.154, 0.218], "2-1/2": [2.875, 0.203, 0.276], "3": [3.500, 0.216, 0.300],
      "4": [4.500, 0.237, 0.337], "6": [6.625, 0.280, 0.432], "8": [8.625, 0.322, 0.500], "10": [10.750, 0.365, 0.594], "12": [12.750, 0.406, 0.688] };
    const norm = (s) => s.replace(/\s+/, "-").replace(/^1\.25$/, "1-1/4").replace(/^1\.5$/, "1-1/2").replace(/^2\.5$/, "2-1/2");
    query = String(query).replace(/\b(\d+(?:[\s-]\d\/\d)?|\d\/\d|\d+\.\d+)\s*(?:"|in(?:ch(?:es)?)?\.?)?\s*(?:sch(?:edule)?\.?\s*(40|80)|(std|standard|xs|extra[\s-]strong))\s+(?:(?:black\s+|steel\s+|galvanized\s+)*)pipe\b/gi, (m, size, sch, std) => {
      const row = NPS[norm(size)];
      if (!row) return m;
      const wall = sch === "80" || /^(?:xs|extra)/i.test(std || "") ? row[2] : row[1];
      presetSelect[tubeShape.d] = "round-tube";
      return `, ${odRow.l} ${row[0]} in, ${idRow.l} ${+(row[0] - 2 * wall).toFixed(3)} in, pipe`;
    });
  }
  // "a 21 ft stick of pipe" is 21 ft of it.
  if (tubeShape) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(ft|feet|foot|')\s+(?:sticks?|pieces?|lengths?|joints?|random\s+lengths?)\s+of\b/gi, "$1 $2 long of");
  // The metal by name, at the page's Alloy densities (lb/in^3).
  const densRow = numberRows.find((r) => r.d === "density_lb_in3");
  if (densRow) {
    const ALLOY = [[/\bstainless\b/i, 0.289], [/\balumin(?:um|ium)\b/i, 0.098], [/\bbrass\b/i, 0.307], [/\bcopper\b/i, 0.323], [/\b(?:carbon\s+|mild\s+)?steel\b/i, 0.2836]];
    const hit = ALLOY.find(([re]) => re.test(String(query)));
    if (hit) query = String(query) + `, ${densRow.l} ${hit[1]},`;
  }
  // An engine by its bore, stroke and cylinders, in either order: "4 inch
  // bore 3.5 stroke 8 cylinders", "bore of 4 and stroke 3.5", "a v8"
  // (2026-12-13: the 8 cylinders filled the stroke).
  const boreRow = numberRows.find((r) => r.d === "bore_in"), strokeRow = numberRows.find((r) => r.d === "stroke_in");
  const cylRow = numberRows.find((r) => r.d === "cylinders");
  if (boreRow && strokeRow) {
    const N = "(\\d+(?:\\.\\d+)?)\\s*(?:\"|in(?:ch(?:es)?)?\\.?)?";
    for (const [row, word] of [[boreRow, "bore"], [strokeRow, "stroke"]]) {
      query = String(query)
        .replace(new RegExp(`\\b${N}\\s+${word}\\b`, "i"), (m, n) => `, ${row.l} ${n} in,`)
        .replace(new RegExp(`\\b${word}\\s+(?:of\\s+|is\\s+|=\\s*)?${N}(?![\\d.])(?!\\s*(?:ft|feet|foot|'|mm|cm|m)\\b)`, "i"), (m, n) => `, ${row.l} ${n} in,`);
    }
    if (cylRow) query = String(query)
      .replace(/\b(\d{1,2})[\s-]*(?:cylinders?|cyl)\b/i, (m, n) => `, ${cylRow.l} ${n},`)
      .replace(/\b(?:v|i|inline[\s-]?|straight[\s-]?|flat[\s-]?)(4|6|8|10|12)\b/i, (m, n) => `, ${cylRow.l} ${n},`);
  }
  // Two pulleys and their spacing: "6 inch and 3 inch pulleys 20 inches
  // apart" (2026-12-13). The first named is the drive.
  const driveRow = numberRows.find((r) => r.d === "drive_dia_in"), drivenRow = numberRows.find((r) => r.d === "driven_dia_in");
  const centerRow = numberRows.find((r) => r.d === "center_distance_in");
  if (driveRow && drivenRow) {
    const IN = "(?:\\s*(?:\"|in(?:ch(?:es)?)?\\.?))?";
    query = String(query)
      .replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?)${IN}\\s+(?:and|&|to)\\s+(?:an?\\s+)?(\\d+(?:\\.\\d+)?)${IN}\\s+(?:pulleys?|sheaves?)\\b`, "i"),
        (m, a, b) => `, ${driveRow.l} ${a} in, ${drivenRow.l} ${b} in,`);
    if (centerRow) query = String(query).replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?)${IN}\\s+(?:apart|on\\s+center|center\\s+to\\s+center|centers?|center\\s+distance)\\b`, "i"), (m, n) => `, ${centerRow.l} ${n} in,`);
  }
  // "a 30 square roof" is 3,000 sq ft of roof (a roofing square is 100 sq ft).
  const roofAreaRow = numberRows.find((r) => r.d === "roof_area_ft2");
  if (roofAreaRow) query = String(query).replace(/\b(\d+(?:\.\d+)?)[\s-]*squares?\s+(?:of\s+)?(?:roof|roofing|shingles?)\b/i, (m, n) => `, ${roofAreaRow.l} ${+(n * 100).toFixed(2)} sq ft,`);
  // "How many square feet of ..." asks for an area; "square" names no box
  // ("Fasteners per square" took the 30 of a 30x40 building, 2026-12-13).
  query = String(query).replace(/\bhow\s+many\s+(?:square|sq\.?)\s+(?:feet|foot|ft|yards?|yds?)\s+(?:of\s+)?/i, "how much ");
  // "8 inch block cores" is the block, not the grouted-core spacing
  // (2026-12-13).
  if (numberRows.some((r) => r.d === "core_spacing_in")) query = String(query).replace(/\b\d+\s*(?:"|-?\s*in(?:ch)?\.?)?\s+(?=(?:cmu|concrete\s+)?blocks?\b)/gi, "");
  // "4 rotors at 3 gpm" is a 12 gpm zone (2026-12-13: read as 3).
  const zoneRow = numberRows.find((r) => r.d === "zone_gpm");
  if (zoneRow) query = String(query).replace(/\b(\d+)\s+(?:rotors?|heads?|sprinklers?|sprays?|nozzles?|emitters?)\s+(?:at|@|of|each\s+at|flowing)\s+(\d+(?:\.\d+)?)\s*gpm(?:\s+each)?\b/i,
    (m, n, g) => `, ${zoneRow.l} ${+(n * g).toFixed(4)} gpm,`);
  // "from 50 to 120 degrees" into a tile whose ONE temperature box is a rise
  // or difference is the 70-degree difference, not the 120 (2026-12-13: a
  // pool heat-up read a 120 F rise).
  {
    const tempRows = numberRows.filter((r) => /^deg[fc]$/.test(rowUnit(r) || ""));
    const rise = tempRows.filter((r) => /\b(rise|difference|delta|differential|increase|drop|change|split|range)\b|\u0394t|\bdt\b/i.test(r.l || ""));
    // ...also beside other boxes, unless two of them are the span's own ends
    // ("Entering" and "Leaving"), which the from-to reading fills instead.
    // The difference is written in the box's own unit: a 70 F rise is a
    // 38.9 C rise, not the 21.1 C an absolute temperature converts to.
    const others = tempRows.filter((r) => !rise.includes(r));
    const ends = others.some((r) => /\b(start|initial|entering|inlet|supply|incoming|cold|from|low)\b/i.test(r.l || "")) &&
      others.some((r) => /\b(end|final|leaving|outlet|return|target|set[\s-]?point|hot|high)\b/i.test(r.l || ""));
    if (rise.length === 1 && !ends) {
      query = String(query).replace(/\bfrom\s+(-?\d+(?:\.\d+)?)\s*(?:°\s*)?(?:degrees?\s*)?(?:f|c|fahrenheit|celsius)?\s+(?:to|up\s+to|down\s+to)\s+(-?\d+(?:\.\d+)?)\s*(°\s*[fc]?|degrees?(?:\s+[fc]\b|\s+fahrenheit|\s+celsius)?|[fc]\b|fahrenheit|celsius)?/i,
        (m, a, b, u) => {
          const boxC = rowUnit(rise[0]) === "degc";
          const saidC = /\bc\b|celsius|°\s*c/i.test(u || "") || /^\s*-?\d+(?:\.\d+)?\s*(?:°\s*)?(?:degrees?\s*)?(?:c|celsius)\b/i.test(m.replace(/^from/i, ""));
          const saidF = /\bf\b|fahrenheit|°\s*f/i.test(u || "") || /^\s*-?\d+(?:\.\d+)?\s*(?:°\s*)?(?:degrees?\s*)?(?:f|fahrenheit)\b/i.test(m.replace(/^from/i, ""));
          let d = Math.abs(b - a);
          if (boxC && saidF) d = d * 5 / 9; else if (!boxC && saidC) d = d * 9 / 5;
          return `, ${rise[0].l} ${+d.toFixed(6)} ${boxC ? "degc" : "degf"},`;
        });
    }
  }
  // A daily energy box in Wh: "10 kwh a day" is 10,000 Wh, and a battery
  // bank's "48 v" picks its voltage (2026-12-13: 10 Wh, and 48 became the
  // round-trip efficiency).
  const whDay = numberRows.find((r) => r.d === "daily_load_wh");
  if (whDay) query = String(query).replace(/\b(\d[\d,]*(?:\.\d+)?)\s*(k?)wh\s*(?:(?:a|per|each|every)\s+day|\/\s*day|daily)\b/i,
    (m, n, k) => `, ${whDay.l} ${+(Number(n.replace(/,/g, "")) * (k ? 1000 : 1)).toFixed(6)},`);
  // "90% round trip efficiency", "80% depth of discharge", "2 days autonomy":
  // the figure before its name.
  for (const [d, re] of [["round_trip_efficiency", "round[\\s-]*trip(?:\\s+efficiency)?|rte"], ["dod_limit", "depth[\\s-]+of[\\s-]+discharge|dod"], ["days_autonomy", "days?\\s+(?:of\\s+)?autonomy"]]) {
    const r = numberRows.find((x) => x.d === d);
    if (r && whDay) query = String(query).replace(new RegExp("\\b(\\d+(?:\\.\\d+)?)\\s*(%|percent)?\\s*(?:" + re + ")\\b", "i"),
      (m, n, pc) => `, ${r.l} ${pc ? +(n / 100).toFixed(6) : n},`);
  }
  const sysV = selectRows.find((r) => r.d === "system_voltage_v");
  if (sysV && !("system_voltage_v" in presetSelect)) {
    const vm = String(query).match(/\b(\d+)\s*(?:v|volts?|vdc)\b/i);
    if (vm && sysV.o.includes(vm[1])) { presetSelect.system_voltage_v = vm[1]; query = String(query).replace(vm[0], " "); }
  }
  // A trowel by its notch: "1/2 inch trowel" is the half-inch notch, not a
  // number for any box (2026-12-13: it went unread and the answer used the
  // 1/4 x 3/8 default).
  if (selectRows.some((r) => r.d === "trowel" && (r.o || []).includes("half"))) {
    query = String(query).replace(/\b(?:1\/4\s*(?:"|-?\s*in(?:ch)?)?\s*(?:x|by)\s*3\/8|3\/8)\s*(?:"|-?\s*in(?:ch)?)?\s*(?:square[\s-]*)?(?:notch(?:ed)?\s*)?trowel\b/i, " trowel quarter_three_eighths ")
      .replace(/\b1\/2\s*(?:"|-?\s*in(?:ch)?)?\s*(?:square[\s-]*)?(?:notch(?:ed)?\s*)?trowel\b/i, " trowel half ")
      .replace(/\b1\/4\s*(?:"|-?\s*in(?:ch)?)?\s*(?:square[\s-]*)?(?:notch(?:ed)?\s*)?trowel\b/i, " trowel quarter ");
  }
  // A fertilizer grade "24-0-6" is its N, P and K percent, and "1 lb (of)
  // nitrogen" is the rate (2026-12-13: only the 24 was read).
  const nRow = numberRows.find((r) => r.d === "n_pct"), pRow = numberRows.find((r) => r.d === "p_pct"), kRow = numberRows.find((r) => r.d === "k_pct");
  if (nRow && pRow && kRow) query = String(query).replace(/\b(\d{1,2})-(\d{1,2})-(\d{1,2})\b/, (m, n, p, k) => `, ${nRow.l} ${n}, ${pRow.l} ${p}, ${kRow.l} ${k},`);
  const nLbRow = numberRows.find((r) => r.d === "n_lb_per_1000");
  if (nLbRow) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)\s+(?:of\s+)?(?:actual\s+)?(?:n|nitrogen)\b(?:\s+per\s+(?:1,?000|thousand)(?:\s+(?:sq(?:uare)?\.?\s*(?:ft|feet)))?)?/i, (m, n) => `, ${nRate.l} ${n},`);
  // "100 ft of 3 rail fence" is the run; the rail count rides inside it
  // (2026-12-13: the run went unread).
  const runRow = numberRows.find((r) => r.d === "length_ft" && /fence/i.test(r.l || ""));
  if (runRow) query = String(query).replace(/\b(\d[\d,]*(?:\.\d+)?)\s*(?:ft|feet|foot|lf|linear\s+(?:ft|feet))\s+of\s+(?=\d+[\s-]*rail\b)/i, (m, n) => `${runRow.l} ${n} ft, `);
  // Gas by the gallon: "3.50 gas", "$3.50 gas", "gas at 3.50" (2026-12-13:
  // the price went unread and the trip cost came back empty).
  const gasRow = numberRows.find((r) => /^fuel_price/.test(r.d));
  if (gasRow) query = String(query).replace(/\$?\s*(\d+(?:\.\d+)?)\s+(?:a\s+gallon\s+)?(?:gas|fuel|diesel|gasoline)\b|\b(?:gas|fuel|diesel|gasoline)\s+(?:at|is|costs?)\s+\$?\s*(\d+(?:\.\d+)?)/i,
    (m, a, b) => `, ${gasRow.l} $${a || b},`);
  // "sales tax on 1500" is the amount taxed (2026-12-13: read nothing).
  const subRow = numberRows.find((r) => r.d === "subtotal");
  if (subRow) query = String(query).replace(/\btax\s+(?:on|for)\s+(?:a\s+)?\$?\s*(\d[\d,]*(?:\.\d+)?)\b/i, (m, n) => `tax, ${subRow.l} $${n},`);
  // MIG wire by its size: "0.035 mig", ".030 flux core", "035 wire"; and "on
  // 1/4 inch steel" is the plate, not the wire (2026-12-13: read as wire
  // feed speed 0.035 and wire diameter 0.25).
  const wireRow = numberRows.find((r) => r.d === "wire_dia_in");
  if (wireRow) {
    query = String(query).replace(/(?:\bon|\bfor)?\s*\d+(?:\/\d+|\.\d+)?\s*(?:"|-?\s*in(?:ch)?\.?)?\s+(?:thick\s+)?(?:steel|plate|aluminum|stainless|metal|sheet)\b/gi, " ");
    query = query.replace(/(?:^|\s)(0?\.0\d{2}|0\d{2})\s*(?:"|-?\s*in(?:ch)?\.?)?\s*(?:mig|wire|flux[\s-]?core|er70s-?6?|solid)\b/i, (m, n) => ` ${wireRow.l} ${n.startsWith(".") || n.startsWith("0.") ? n : "0." + n.slice(1)} in,`);
  }
  // Money in words (2026-12-13): "2000 in materials" was read as 2,000
  // inches; "5000 a month overhead" left an Annual overhead box empty; "a
  // 40000 truck" left the asset cost empty.
  query = String(query).replace(/\$?\b(\d[\d,]*(?:\.\d+)?)\s+in\s+(?=(?:materials?|parts|supplies|equipment|fees|costs?|labor|overhead|rent|sales|revenue|expenses)\b)/gi, (m, n) => `$${n} of `);
  for (const r of numberRows) {
    const w = /^Annual ([a-z]+)$/i.exec(r.l || "");
    if (!w || rowUnit(r) !== "usd") continue;
    query = query.replace(new RegExp("\\$?\\b(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:a|per|/)\\s*(?:month|mo)\\b\\s*(?:(?:in|of)\\s+)?(?=" + w[1] + "\\b)", "i"),
      (m, n) => `, ${r.l} $${+(12 * Number(n.replace(/,/g, ""))).toFixed(2)}, `);
  }
  const assetRow = numberRows.find((r) => /^Asset cost$/i.test(r.l || ""));
  if (assetRow) query = query.replace(/\$?\b(\d[\d,]*(?:\.\d+)?)\s*(?:dollars?\s+)?(?=(?:truck|van|car|vehicle|trailer|machine|tractor|excavator|skid\s+steer|loader|forklift|equipment|tool|computer|asset|building)s?\b)/i, (m, n) => `, ${assetRow.l} $${n}, `);
  // "a 100 ft footing 2 ft wide" names the footing's length first: the 100
  // went unread (2026-12-13). Only where the element's own words follow.
  if (numberRows.some((r) => r.d === "length_ft"))
    query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|foot|feet|')\s+(?:long\s+)?(?:(?:continuous|strip|wall|grade)\s+)?(footing|trench|curb|grade\s+beam)s?\b(?!\s+\d+(?:\.\d+)?\s*(?:ft|foot|feet|')?\s+long\b)/i, (m, n, el) => `${el} ${n} ft long`);
  // A gable rafter runs half the building: "a 24 ft wide house" or "a 24 ft
  // span" is a 12 ft run (2026-12-13: the 24 went unread). Only where the
  // box is the rafter's horizontal run.
  const runRow2 = numberRows.find((r) => r.d === "horizontal_span_ft" && /^Horizontal run$/i.test(r.l || ""));
  if (runRow2) query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|foot|feet|')\s*(?:wide\s+(?:house|home|building|garage|shed|barn|roof|structure)|(?:building\s+)?span|(?:building|house)\s+width)\b/i,
    (m, n) => `, ${runRow2.l} ${+(n / 2).toFixed(4)} ft,`);
  // Shop stock (2026-12-13): "a 20 ft 4 inch schedule 40 pipe" left the 20 ft
  // unread among the inch boxes; "0.125 aluminum ... a 0.25 radius" left the
  // sheet thickness and bend radius unread.
  const stockLen = numberRows.find((r) => r.d === "length_in" && /^Length$/i.test(r.l || ""));
  if (stockLen) query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|foot|feet|')\s+(?=(?:(?:long|piece|stick|length)\s+(?:of\s+)?)?[^?]{0,80}?\b(?:pipe|tube|tubing|bar|rod|angle|channel|beam|flat\s?bar|i-beam)s?\b)/i, (m, n) => `, ${stockLen.l} ${n} ft, `);
  const sheetThk = numberRows.find((r) => r.d === "thickness_in" && /^Thickness$/i.test(r.l || ""));
  const radiusRow = numberRows.find((r) => r.d === "inside_radius_in");
  if (sheetThk && radiusRow) {
    query = query.replace(/(?<![\d.\/])(0?\.\d+|\d+\/\d+)\s*(?:"|in(?:ch)?\.?)?\s+(?:thick\s+)?(?=(?:aluminum|aluminium|steel|stainless|copper|brass|sheet|plate|mild\s+steel|cold\s+rolled)\b)/i, (m, n) => `, ${sheetThk.l} ${n} in, `)
      .replace(/(?<![\d.\/])(0?\.\d+|\d+\/\d+)\s*(?:"|in(?:ch)?\.?)?\s+(?:inside\s+)?(?:bend\s+)?radius\b/i, (m, n) => `, ${radiusRow.l} ${n} in, `);
  }
  // "at 20 gallons per acre" / "20 gpa" is the spray volume, not a tank:
  // the box has no unit, so the gallons took the tank box and the 300 gallon
  // tank went unread (2026-12-13, a wrong value).
  const gpaRow = numberRows.find((r) => /_gpa$/.test(r.d));
  if (gpaRow) query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:gal(?:lons?)?\s*(?:per|an?|\/)\s*ac(?:re)?s?\b|gpa\b)/i, (m, n) => `, ${gpaRow.l} ${n}, `);
  // A mix ratio written "50:1" or "50 to 1" is 50 (2026-12-13: it filled a
  // ratio of 1). Only into a box keyed ratio/target_ratio.
  const ratioRow = numberRows.find((r) => /^(?:target_)?ratio$/.test(r.d));
  if (ratioRow) query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?::|to)\s*1\b(?![.\d])/i, (m, n) => `, ${ratioRow.l} ${n}, `);
  // ...and "2.5 gallons" is the fuel amount in the fuel-unit dropdown's
  // gallon.
  const fuelUnit = selectRows.find((r) => r.d === "fuel_unit");
  const fuelAmt = numberRows.find((r) => r.d === "fuel_amount");
  if (fuelUnit && fuelAmt && !/\bfuel[_\s]unit\b/i.test(query))
    query = query.replace(/\b(\d+(?:\.\d+)?)\s*(gal(?:lons?)?|l(?:iters?|itres?)?)\b(?!\s*(?:a|per|\/)\s*ac)/i,
      (m, n, u) => `, ${fuelAmt.l} ${n}, ${fuelUnit.l} ${/^g/i.test(u) ? "gallon" : "liter"},`);
  // A metric unit typed with a space: the scanner takes a one-letter unit only
  // glued ("3m"), so "3 m" filled 3 FEET in 305 length boxes, and "20 m2" /
  // "2 m3" filled square and cubic feet (2026-12-13). m2/m3 always mean area
  // and volume; a bare "m" is metres only where a length box exists and no
  // minutes box does ("5 m" may be minutes).
  query = query.replace(/\b(\d+(?:\.\d+)?)\s+m(?:2|²)(?![a-z0-9])/gi, "$1 square meters")
    .replace(/\b(\d+(?:\.\d+)?)\s+m(?:3|³)(?![a-z0-9])/gi, "$1 cubic meters");
  // Where a minutes box exists too the "m" is ambiguous, and an unreadable
  // unit leaves the number unread rather than filling it in the box's unit.
  if (numberRows.some((r) => ["ft", "in", "yd", "mi"].includes(rowUnit(r))))
    query = query.replace(/\b(\d+(?:\.\d+)?)\s+m(?![a-z0-9/²³^])/gi,
      numberRows.some((r) => rowUnit(r) === "min") ? "$1 munclear" : "$1 meters");
  // Electrical sizes named by what they rate (2026-12-13): "400 watt panels"
  // is the module rating, "60 watt bulbs" the watts per light, "480 to 208"
  // a transformer's primary and secondary. Each box is unitless, so the watts or volts went unread.
  const modW = numberRows.find((r) => r.d === "module_w");
  if (modW) query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:w|watts?)\s+(?=(?:solar\s+)?(?:panels?|modules?)\b)/i, (m, n) => `, ${modW.l} ${n}, `);
  const devW = numberRows.find((r) => r.d === "device_w");
  if (devW) query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:w|watts?)\s+(?=(?:led\s+)?(?:bulbs?|lights?|lamps?|fixtures?|devices?)\b)/i, (m, n) => `, ${devW.l} ${n}, `);
  const priV = numberRows.find((r) => r.d === "primary_V"), secV = numberRows.find((r) => r.d === "secondary_V");
  if (priV && secV) query = query.replace(/\b(\d{3,5})\s*(?:v|volts?)?\s*(?:to|-|\/)\s*(\d{3,5})\s*(?:v|volts?)?\b/i, (m, a, b) => `, ${priV.l} ${a}, ${secV.l} ${b}, `);
  // A column's or post's height is its unbraced length: "a 4x4 post 8 feet
  // tall" (2026-12-13: the 8 went unread). Not on a beam's tile, where the
  // unbraced length is between lateral braces.
  const lenRow = numberRows.find((r) => /^unbraced length\b(?!\s+lb\b)/i.test(r.l || ""));
  if (lenRow && !rows.some((r) => /\b(?:moment|bending|mmax|fb)\b/i.test(String(r.l || ""))))
    query = query.replace(/\b(\d+(?:\.\d+)?)\s*(ft|feet|foot|'|in|inch(?:es)?|")\s+(?:tall|high)\b/i, (m, n, u) => `, ${lenRow.l} ${n} ${/^(?:in|inch|inches|")$/i.test(u) ? "in" : "ft"}, `);
  // "a quarter tank" of a 20 gallon tank is 5 gallons (2026-12-13: the
  // whole tank's range was the answer). Only with the tank's size stated.
  const tankRow = numberRows.find((r) => r.d === "tank_gal");
  const part = tankRow && String(query).match(/\b(?:a\s+)?(quarter|half|third|three[\s-]quarters?|three[\s-]fourths?)\s+(?:of\s+a\s+)?tank\b/i);
  if (part) {
    const f = /^quarter/i.test(part[1]) ? 0.25 : /^half/i.test(part[1]) ? 0.5 : /^third/i.test(part[1]) ? 1 / 3 : 0.75;
    query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:gal(?:lons?)?|gallon)\s+tank\b/i, (m, n) => `${tankRow.l} ${Number((Number(n) * f).toPrecision(12))} gal`);
  }
  // "a 1725 rpm motor" is the motor's speed; "to 600 rpm" after it is the
  // target, which filled Motor RPM instead (2026-12-13).
  const motorRpm = numberRows.find((r) => r.d === "motor_rpm" && !rowUnit(r));
  if (motorRpm) query = query.replace(/\b(\d+(?:\.\d+)?)\s*rpm\s+(?:electric\s+)?motor\b/i, (m, n) => `${motorRpm.l} ${n}, motor`);
  // Torque written with a space: "300 lb ft", "250 ft lbs", "40 foot pounds"
  // (2026-12-13: read as 300 lb and left unread). Only where a box takes torque.
  if (numberRows.some((r) => rowUnit(r) === "lb-ft"))
    query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:(?:lbs?|pounds?)[\s.-]*(?:ft|feet|foot)|(?:ft|foot|feet)[\s.-]*(?:lbs?|pounds?))\.?(?!\s*(?:per|\/))\b/gi, "$1 lb-ft");
  // "8 hrs/day", "8 hr/day", "8 hours daily", "8 hours each day" are "8 hours
  // per day" (2026-12-13: unread in every hours-per-day box).
  query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\s*(?:\/\s*(?:day|d)\b|\s+(?:daily|each\s+day|every\s+day)\b)/gi, "$1 hours per day")
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\s*\/\s*(?:week|wk)\b/gi, "$1 hours per week")
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\s*\/\s*(?:year|yr)\b/gi, "$1 hours per year");
  // A bare C after a number on a tile with a temperature box is Celsius:
  // "22 C" filled 22 as F into 18 boxes (glycol protection, supply
  // dry-bulb, delta-T), 2026-12-13.
  if (rows.some((r) => /^deg[fc]$/.test(String(r.u || ""))) && !rows.some((r) => /^(?:c|cup|cups|coulomb)$/i.test(String(r.u || ""))))
    query = query.replace(/\b(-?\d+(?:\.\d+)?)\s+C\b(?![\w'-])/g, "$1°C");
  // A house's plan and wall height are its gross wall area: "a 30x40 house
  // with 10 ft walls" is 2 x (30 + 40) x 10 = 1,400 sq ft (2026-12-13: read
  // nothing on siding).
  const grossWall = numberRows.find((r) => /^gross wall area$/i.test(r.l || "") && rowUnit(r) === "ft2");
  if (grossWall) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft\s+|foot\s+)?(?:house|home|building|garage|shed|barn|shop)\s+(?:with\s+)?(\d+(?:\.\d+)?)\s*(?:ft|foot|feet|')\s*(?:high\s+|tall\s+)?walls?\b|\b(\d+(?:\.\d+)?)\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft\s+|foot\s+)?(?:house|home|building|garage|shed|barn|shop)\s+(?:with\s+)?walls?\s+(\d+(?:\.\d+)?)\s*(?:ft|foot|feet|')\s*(?:high|tall)?/i,
    (m, a, b, h, a2, b2, h2) => `, ${grossWall.l} ${+(2 * (+(a || a2) + +(b || b2)) * +(h || h2)).toFixed(4)} sq ft,`);
  // "at 30 footcandles" is the target illuminance (2026-12-13).
  const fcRow = numberRows.find((r) => r.d === "target_fc");
  if (fcRow) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:foot[\s-]?candles?|fc)\b/i, (m, n) => `, ${fcRow.l} ${n},`);
  // ...and "cu 0.8" / "llf 0.8" are the lumen method's own abbreviations.
  for (const [d, ab] of [["cu", "cu|c\\.u\\."], ["llf", "llf|l\\.l\\.f\\."]]) {
    const r = numberRows.find((x) => x.d === d);
    if (r && fcRow) query = String(query).replace(new RegExp("\\b(?:" + ab + ")\\s*(?:of|=|:)?\\s*(0?\\.\\d+|1(?:\\.0+)?)\\b", "i"), (m, n) => `, ${r.l} ${n},`);
  }
  // Livestock by the head: "10 cows", "40 head of cattle", "for 150 days"
  // (2026-12-13: hay-needed read neither).
  const headRow = numberRows.find((r) => r.d === "head" && /\banimals?\b/i.test(r.l || ""));
  if (headRow) {
    query = String(query).replace(/\b(\d+)\s+(?:head(?:\s+of\s+(?:cattle|cows|horses|sheep|goats))?|cows?|cattle|steers?|heifers?|calves|bulls?|horses?|goats?|sheep|ewes?|animals?|pairs?|cow[\s-]calf\s+pairs?)\b/i, (m, n) => `, ${headRow.l} ${n},`);
    const daysRow = numberRows.find((r) => r.d === "days");
    if (daysRow) query = String(query).replace(/\b(\d+)\s+days?\b/i, (m, n) => `, ${daysRow.l} ${n},`);
  }
  // "with 1/8 joints", "3/16 inch grout lines", "3/8 mortar joint": the one
  // joint box, in inches (2026-12-13: tile-count answered 1/8 and 3/16 alike
  // at its default joint).
  const jointRows = numberRows.filter((r) => rowUnit(r) === "in" && /\bjoint\b/i.test(r.d.replace(/_/g, " ")) && !/per\s+joint/i.test(r.l || ""));
  if (jointRows.length === 1) {
    const F = "(\\d+\\/\\d+|\\d*\\.\\d+|\\d+)";
    const fr = (t) => /\//.test(t) ? +(t.split("/")[0] / t.split("/")[1]).toFixed(5) : Number(t);
    query = String(query)
      .replace(new RegExp(`\\b${F}\\s*(?:"|in(?:ch(?:es)?)?\\.?)?\\s+(?:(?:grout|mortar|bed|head)\\s+)?(?:joints?|grout\\s+lines?|lines?\\s+of\\s+grout)\\b`, "i"), (m, n) => `, ${jointRows[0].l} ${fr(n)} in,`)
      .replace(new RegExp(`\\b(?:(?:grout|mortar)\\s+)?joints?\\s+(?:of|at|width|width\\s+of|is)\\s+${F}\\s*(?:"|in(?:ch(?:es)?)?\\.?)?(?![\\d/])`, "i"), (m, n) => `, ${jointRows[0].l} ${fr(n)} in,`);
  }
  // "at 208 single phase": a standard service voltage written before the
  // phase is that voltage (2026-12-13: amps-watts-kva left it unread and
  // answered at its 240 V default).
  if (numberRows.some((r) => rowUnit(r) === "v")) query = String(query).replace(
    /\b(110|115|120|125|200|208|220|230|240|277|347|380|400|415|440|460|480|575|600)\s+(?=(?:single|three|one|1|3)[\s-]*(?:phase|ph)\b)/gi, "$1 volts ");
  // "with 4 people" is the household's occupants (2026-12-13: septic asked).
  const occRow = numberRows.find((r) => !rowUnit(r) && /\b(?:occupants|residents|persons)\b/i.test(r.l || ""));
  if (occRow) query = String(query).replace(/\b(\d{1,3})\s+(?:people|persons?|occupants|residents|household\s+members)\b/gi, (m, n) => `, ${occRow.l} ${n},`);
  // "50 feet long and 12 feet wide" is an area where the only box is one
  // (2026-12-13: a driveway's gravel asked for its area).
  const areaOnly = numberRows.filter((r) => rowUnit(r) === "ft2" && /\barea\b/i.test(r.l || ""));
  if (areaOnly.length === 1 && !numberRows.some((r) => rowUnit(r) === "ft" && /\b(?:length|width|long|wide)\b/i.test(r.l || ""))) {
    const U = "(?:ft|feet|foot|')";
    query = String(query)
      .replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*${U}\\s+long\\s*(?:,|and|by|x)?\\s*(\\d+(?:\\.\\d+)?)\\s*${U}\\s+wide\\b`, "gi"), (m, a, b) => `, ${areaOnly[0].l} ${+(a * b).toFixed(4)} sq ft,`)
      .replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*${U}\\s+wide\\s*(?:,|and|by|x)?\\s*(\\d+(?:\\.\\d+)?)\\s*${U}\\s+long\\b`, "gi"), (m, a, b) => `, ${areaOnly[0].l} ${+(a * b).toFixed(4)} sq ft,`);
  }
  // "3 beds that are 10x4 each" is their total area (2026-12-13).
  const areaRow = numberRows.find((r) => r.d === "area_ft2" && rowUnit(r) === "ft2");
  if (areaRow) query = String(query).replace(/\b(\d{1,3})\s+(?:beds?|areas?|planters?|gardens?|sections?|islands?|rings?|spots?)\s+(?:that\s+are\s+|of\s+|measuring\s+|at\s+)?(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s+each\b/gi,
    (m, n, a, b) => `, ${areaRow.l} ${+(n * a * b).toFixed(4)} sq ft,`);
  // "80000 a year", "$80k a year", "80000 salary" is the annual salary
  // (2026-12-13: hourly-to-salary read none of them).
  const salaryRow = numberRows.find((r) => r.d === "annual_salary");
  if (salaryRow) {
    // "18 an hour" is the hourly rate; "my hourly rate" asked about is the
    // answer, not a box to fill (2026-12-13: both cancelled the salary read).
    const hourlyRow = numberRows.find((r) => r.d === "hourly_rate");
    if (hourlyRow) query = String(query)
      .replace(/\b(?:what(?:'s|\s+is|s)?\s+)?(?:my|the|an?)?\s*hourly\s+(?:rate|wage|pay)\b(?!\s*,?\s*\$?\d)(?=[^\d]*\$?\d[\d,.]*\s*k?\s*(?:dollars?|usd)?\s*(?:(?:a|per|\/)\s*(?:year|yr)|annually|salary|yearly)\b)/i, " ")
      .replace(/\$?\s*(\d+(?:\.\d+)?)\s*(?:dollars?|bucks|usd)?\s*(?:an|per|\/|a)\s*(?:hour|hr)\b/gi, (m, n) => `, ${hourlyRow.l} ${n},`);
    // With the rate read and no salary given, "how much a year" is the question.
    if (hourlyRow && query.includes(`${hourlyRow.l} `) && !/\d\s*k?\s*(?:dollars?|usd)?\s*(?:(?:a|per|\/)\s*(?:year|yr)|annually|salary|yearly)\b/i.test(query))
      query = query.replace(/\b(?:is\s+)?(?:how\s+much\s+)?(?:(?:a|per)\s+(?:year|yr)|annually|yearly|annual(?:\s+salary)?)\b/gi, " ");
    query = String(query).replace(/\$?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k)?\s*(?:dollars?|usd)?\s*(?:(?:a|per|\/)\s*(?:year|yr)|annually|salary|yearly)\b/gi,
      // A number the hourly rate already holds is not a salary: "18 an hour
      // annually" is $18/hr, never an $18 salary.
      (m, n, k, off, all) => hourlyRow && new RegExp(`${hourlyRow.l}\\s*,?\\s*$`, "i").test(all.slice(0, off + m.indexOf(n)))
        ? m.replace(/(?:(?:a|per|\/)\s*(?:year|yr)|annually|salary|yearly)\s*$/i, " ")
        : `, ${salaryRow.l} ${+(Number(n.replace(/,/g, "")) * (k ? 1000 : 1)).toFixed(2)},`);
  }
  // A floor-to-floor height is a stair's total rise (2026-12-13). A ceiling
  // height is not: the floor framing above it adds to the rise.
  const riseRow = numberRows.find((r) => r.d === "total_rise_in");
  if (riseRow) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:-\s*)?(ft|feet|foot|'|in|inch(?:es)?|")\s+(?:floor[\s-]+to[\s-]+floor|finished\s+floor\s+to\s+finished\s+floor)(?:\s+(?:height|rise))?\b|\bfloor[\s-]+to[\s-]+floor(?:\s+(?:height|rise))?\s+(?:of\s+)?(\d+(?:\.\d+)?)\s*(ft|feet|foot|'|in|inch(?:es)?|")/gi,
    (m, a, ua, b, ub) => `, ${riseRow.l} ${a || b} ${/^(?:ft|feet|foot|')$/i.test(ua || ub) ? "ft" : "in"},`);
  // "a deck 30 inches high": the height of what the stair climbs to.
  if (riseRow) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:-\s*)?(ft|feet|foot|'|in|inch(?:es)?|")\s+(?:high|tall|off\s+the\s+ground|above\s+(?:grade|the\s+ground))\b/gi,
    (m, a, u) => `, ${riseRow.l} ${a} ${/^(?:ft|feet|foot|')$/i.test(u) ? "ft" : "in"},`);
  // A house's floor area is not its wall area: "siding for a 1500 sq ft
  // house" leaves Gross wall area to be asked (2026-12-13).
  if (numberRows.some((r) => r.d === "wall_area_sf")) {
    query = String(query).replace(/\b\d[\d,]*(?:\.\d+)?\s*(?:sq\.?\s*ft|square\s+f(?:ee|oo)t|sf|ft2)\.?\s+(?=(?:house|home|ranch|colonial|building)\b)/gi, "");
  }
  // "200 sq ft of windows" is the openings to deduct (2026-12-13).
  const openRow = numberRows.find((r) => r.d === "opening_area_sf");
  if (openRow) {
    query = String(query).replace(/\b(\d[\d,]*(?:\.\d+)?)\s*(?:sq\.?\s*ft|square\s+f(?:ee|oo)t|sf|ft2)\.?\s+(?:of\s+)?(?:windows?|doors?|openings?)(?:\s+and\s+doors?)?\b/gi, (m, n) => `, ${openRow.l} ${n.replace(/,/g, "")} sq ft,`);
  }
  // "a 30x40 roof", "a 2400 sq ft house" on a tile with a sloped Roof area box
  // and a plan footprint box: sides, and the area of a house, are the plan
  // footprint; an area written as the roof's is the sloped one (2026-12-08).
  const roofSloped = numberRows.find((r) => rowUnit(r) === "ft2" && /^roof area\b/i.test(r.l || ""));
  const roofPlan = numberRows.find((r) => rowUnit(r) === "ft2" && /\bfootprint\b/i.test(r.l || ""));
  if (roofSloped && roofPlan) {
    query = String(query)
      .replace(/\b(?<!\d\s*(?:x|by)\s*)(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')?(?=\s+(?:house|home|building|garage|shed|roof)\b)/i, (m, a, b) => `${roofPlan.l} ${a * b} sq ft,`)
      .replace(/\b(\d[\d,]*(?:\.\d+)?)\s*(?:sq\.?\s*ft|square\s+feet|square\s+foot|sf|ft2)\s+(?=(?:house|home|building|garage|shed|footprint)\b)/i, (m, n) => `${roofPlan.l} ${n} sq ft, `)
      .replace(/\b(\d[\d,]*(?:\.\d+)?)\s*(?:sq\.?\s*ft|square\s+feet|square\s+foot|sf|ft2)\s+(?:of\s+)?(?=roof\b)/i, (m, n) => `${roofSloped.l} ${n} sq ft `);
  }
  // "900 kwh a month" on a tile whose one energy box is annual is 10,800 a
  // year (2026-12-08: pv-array-sizing left the monthly use unread). Written
  // as "N annual kwh", since the box's label words can be the tile's name.
  const annualKwh = numberRows.filter((r) => /annual_kwh$/.test(r.d) || (/\bannual\b/i.test(r.l || "") && /kwh/i.test(r.d)));
  // "at 4.5 sun hours" is the peak-sun-hours box (2026-12-13).
  const pshRow = numberRows.find((r) => r.d === "psh");
  if (pshRow) query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:peak[\s-]+)?sun[\s-]+hours?\b|\b(?:peak[\s-]+)?sun[\s-]+hours?\s+(?:of\s+)?(\d+(?:\.\d+)?)\b/gi, (m, a, b) => `, ${pshRow.l} ${a || b},`);
  if (annualKwh.length === 1) {
    query = String(query).replace(/\b(\d[\d,]*(?:\.\d+)?)\s*kwh\s*(?:(?:a|per|each|every)\s*month|monthly|\/\s*mo(?:nth)?)\b/i, (m, n) => `${Number(n.replace(/,/g, "")) * 12} annual kwh`)
      .replace(/\b(\d[\d,]*(?:\.\d+)?)\s*kwh\s*(?:(?:a|per|each|every)\s*year|annually|yearly|\/\s*yr)\b/i, (m, n) => `${n.replace(/,/g, "")} annual kwh`)
      // ...and "30 kwh a day" is 10,950 a year (2026-12-13).
      .replace(/\b(\d[\d,]*(?:\.\d+)?)\s*kwh\s*(?:(?:a|per|each|every)\s*day|daily|\/\s*day)\b/i, (m, n) => `${+(Number(n.replace(/,/g, "")) * 365).toFixed(6)} annual kwh`);
  }
  // "a 100 ft fence" on a tile with one foot box named for the fence ("Fence
  // run"): the word after the length is that box's first word. A lone number
  // never reaches the value-then-name reading, which needs two (2026-12-08).
  for (const r of numberRows) {
    const lead = String(r.l || "").toLowerCase().match(/^([a-z]{4,})\b/);
    // An extent's box only: "Gutter hanger spacing" took "80 feet of gutter".
    if (rowUnit(r) !== "ft" || !lead || /\b(spacing|apart|interval|height|drop|depth)\b/i.test(r.l || "")) continue;
    if (numberRows.filter((o) => rowUnit(o) === "ft" && String(o.l || "").toLowerCase().startsWith(lead[1] + " ")).length !== 1) continue;
    query = String(query).replace(new RegExp(`\\b(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:ft|feet|foot|')\\s+(?:of\\s+)?${lead[1]}\\b(?!\\s+(?:post|posts|picket|pickets|rail|rails|panel|panels|height|high|tall)\\b)`, "i"),
      // ...unless the phrase is inside a box's own label ("on a 62 ft chord"),
      // or the length is a plan's second side: "a 13 by 16 ft room" is the
      // whole room, not a 16 ft width (2026-12-13).
      (m, n, off, str) => (numberRows.some((o) => String(o.l || "").toLowerCase().includes(m.toLowerCase())) ||
        /\d\s*(?:by|x|\u00d7)\s*$/i.test(str.slice(0, off)) ? m : `${r.l} ${n} ft`));
    // "fence pickets for 50 feet": the fence named earlier, its one length
    // last (2026-12-08).
    const ftNums = String(query).match(/\b\d[\d,]*(?:\.\d+)?\s*(?:ft|feet|foot|')(?![a-z])/gi) || [];
    if (ftNums.length === 1 && new RegExp(`\\b${lead[1]}\\b`, "i").test(query) && !String(query).includes(r.l)) {
      query = String(query).replace(/\bfor\s+(\d[\d,]*(?:\.\d+)?)\s*(?:ft|feet|foot|')\s*\??\s*$/i, (m, n) => `for ${r.l} ${n} ft`);
    }
  }
  // "a 12x14 room with 8 ft ceilings": a room's ceiling height is its wall
  // height on a tile with a Wall height box and no ceiling-height box (2026-12-08:
  // paint-coverage left the 8 ft unread).
  // A ceiling AREA box does not block it; a ceiling HEIGHT box would.
  if (ftRow(/^wall height\b/i) && !numberRows.some((r) => /\bceiling\b/i.test(r.l || "") && rowUnit(r) === "ft")) {
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s+(?:high\s+)?ceilings?\b|\bceilings?\s+(?:height\s+)?(?:of\s+|is\s+|are\s+)?(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')/i, (m, a, b) => `wall height ${a || b} ft`);
    // ...and in metres: "2.5m ceilings" (2026-12-13).
    query = query.replace(/\b(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)\s+(?:high\s+)?ceilings?\b|\bceilings?\s+(?:height\s+)?(?:of\s+|is\s+|are\s+)?(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)\b/i, (m, a, b) => `wall height ${+((a || b) * 3.280839895).toFixed(6)} ft`);
  }
  // "a pool 5 ft deep" names no shallow end: both ends are that depth
  // (2026-12-08: pool-volume asked for the shallow end).
  if (numberRows.some((r) => /^shallow/i.test(r.l || "")) && numberRows.some((r) => /^deep/i.test(r.l || ""))) {
    // "3 to 8 ft deep" is the two ends.
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s+deep\b/i, (m, a, b) => `shallow-end depth ${a} ft, deep-end depth ${b} ft`);
  }
  if (numberRows.some((r) => /^shallow/i.test(r.l || "")) && numberRows.some((r) => /^deep/i.test(r.l || "")) && !/\bshallow\b/i.test(query)) {
    query = String(query).replace(/\b(\d+(?:\.\d+)?)\s*(ft|feet|foot|')\s+deep\b/i, (m, n) => `shallow-end depth ${n} ft, deep-end depth ${n} ft`);
  }
  // "sides 3, 4 and 5" on Side a / Side b / Side c: a list in label order
  // (2026-12-08: triangle-sss went NO_VALUES).
  const series = new Map();
  for (const r of numberRows) {
    const m = /^([a-z]+) ([a-z])$/i.exec(r.l || "");
    if (m) series.set(m[1].toLowerCase(), [...(series.get(m[1].toLowerCase()) || []), r.l]);
  }
  for (const [lead, labels] of series) {
    if (labels.length < 2) continue;
    const n = "(\\d+(?:\\.\\d+)?(?:\\s*(?:ft|feet|in|inches|m|cm|mm)\\b)?)";
    const re = new RegExp("\\b" + lead + "s?\\b(?:\\s+(?:of|are|is))?[\\s:=]+" + n + Array(labels.length - 1).fill("(?:\\s*,\\s*|\\s+)(?:and\\s+)?" + n).join("") + "(?![\\d.])", "i");
    query = String(query).replace(re, (m, ...g) => labels.map((l, i) => l + " " + g[i]).join(", "));
  }
  // "$100 a month" is a rate to the $ rule, which leaves it unread; on a tile
  // with a monthly dollar field it is that field's amount (2026-12-08).
  if (numberRows.some((r) => rowUnit(r) === "usd" && /\b(monthly|per\s+month)\b/i.test(r.l || ""))) {
    query = String(query).replace(/\$\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:a|per|each|every|\/)\s*(?:month|mo)\b/gi,
      (m, n) => `${n.replace(/,/g, "")} usd each month`);
  }
  // Fencing "a 100 by 50 yard" runs around it: 2 x (100 + 50) = 300 ft, on a
  // tile with one fence-run length in feet (2026-12-08: no field took it).
  const fenceRun = numberRows.filter((r) => rowUnit(r) === "ft" && /\bfence\b/i.test(r.l || ""));
  if (fenceRun.length === 1) {
    query = String(query).replace(/\b(?<!\d\s*(?:x|by)\s*)(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')?\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')?\s+(?=(?:back\s*|front\s*|side\s*)?(?:yard|lot|property|field|pasture|garden|enclosure|pen|paddock|dog\s+run)\b)/gi,
      (m, a, b) => `${fenceRun[0].l.toLowerCase()} ${2 * (Number(a) + Number(b))} ft, the `);
  }
  // The two-side rules above never start inside a longer size: "drywall for a
  // 12x14x8 room" read "14x8 room" as the room and dropped the 12; and the
  // comma below keeps "8 ft room" from reading the 8 as a room box's (2026-12-12).
  // "10x10x8", "3 ft by 2 ft by 2 ft": three sides on a tile that asks for a
  // length, width and height (or depth) are those three, in that order
  // (2026-12-08: room volume filled two of them or none).
  {
    const side = (w) => numberRows.filter((r) => ["ft", "in"].includes(rowUnit(r)) && new RegExp("\\b" + w + "\\b", "i").test(r.l || ""));
    const [ls, ws] = [side("length"), side("width")];
    const hs = side("height").length ? side("height") : side("depth");
    // A pool's one depth is both ends, as "a pool 5 ft deep" already reads
    // (2026-12-12: "a 10x20x5 pool" lost its 5).
    const ends = hs.length === 2 && hs.some((r) => /^shallow/i.test(r.l || "")) && hs.some((r) => /^deep/i.test(r.l || "")) && !/\bshallow\b/i.test(query);
    if (ls.length === 1 && ws.length === 1 && (hs.length === 1 || ends)) {
      const N = "(\\d+(?:\\.\\d+)?)\\s*(ft|feet|foot|in|inch|inches|'|\")?";
      const re = new RegExp(`\\b${N}\\s*(?:x|by)\\s*${N}\\s*(?:x|by)\\s*${N}`, "gi");
      query = String(query).replace(re, (m, a, ua, b, ub, c, uc) => {
        const u = (x) => (x ? (/^(in|inch|inches|")$/i.test(x) ? "in" : "ft") : null);
        const unit = u(uc) || u(ub) || u(ua) || rowUnit(ls[0]);
        const third = ends ? `shallow-end depth ${c} ${u(uc) || unit}, deep-end depth ${c} ${u(uc) || unit}`
          : `${/height/i.test(hs[0].l) ? "height" : "depth"} ${c} ${u(uc) || unit}`;
        return `length ${a} ${u(ua) || unit}, width ${b} ${u(ub) || unit}, ${third}, `;
      });
    }
  }
  // A diameter on a tile that asks for a radius is half of it: "a 10 foot
  // diameter circle" is a 5 ft radius (2026-12-08: the circle area went unread).
  {
    // A unitless radius box counts too: the Geometry Pack measures its radius
    // in whatever unit the reader is using, so "a 20 foot diameter circle" is
    // a radius of 10 there as much as on a tile that names the feet (2026-12-08).
    const rad = numberRows.filter((r) => ["ft", "in", "m", ""].includes(rowUnit(r) || "") && /\bradius\b/i.test(r.l || ""));
    if (rad.length === 1 && !numberRows.some((r) => /\bdiameter\b/i.test(r.l || ""))) {
      const U = "(ft|feet|foot|in|inch|inches|m|meters?|'|\")";
      const half = (n, u) => `radius ${Number(n) / 2} ${/^(in|inch|inches|")$/i.test(u) ? "in" : /^m/i.test(u) ? "m" : "ft"}`;
      query = String(query)
        .replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*-?\\s*${U}\\s*-?\\s*(?:wide\\s+)?diameter\\b`, "gi"), (m, n, u) => half(n, u))
        .replace(new RegExp(`\\bdiameter\\s+(?:of\\s+|is\\s+)?(\\d+(?:\\.\\d+)?)\\s*${U}`, "gi"), (m, n, u) => half(n, u));
    }
    // ...and a radius on a tile that asks for a diameter is twice it.
    const dia = numberRows.filter((r) => ["ft", "in", "m"].includes(rowUnit(r)) && /\bdiameter\b/i.test(r.l || ""));
    if (dia.length === 1 && !rad.length) {
      const U = "(ft|feet|foot|in|inch|inches|m|meters?|'|\")";
      const twice = (n, u) => `diameter ${Number(n) * 2} ${/^(in|inch|inches|")$/i.test(u) ? "in" : /^m/i.test(u) ? "m" : "ft"}`;
      query = String(query)
        .replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*-?\\s*${U}\\s*-?\\s*radius\\b`, "gi"), (m, n, u) => twice(n, u))
        .replace(new RegExp(`\\bradius\\s+(?:of\\s+|is\\s+)?(\\d+(?:\\.\\d+)?)\\s*${U}`, "gi"), (m, n, u) => twice(n, u));
    }
  }
  // "compounded annually" names the option "annual" (2026-12-08: it was left
  // at the monthly default). Only where a select offers that option.
  const offers = (v) => rows.some((r) => r.k === "select" && Array.isArray(r.o) && r.o.includes(v));
  // "1/4 inch per foot" on a tile with a unitless Slope and a units dropdown
  // offering in_per_ft is that slope (2026-12-08: it filled the Pipe OD).
  if (offers("in_per_ft") && numberRows.filter((r) => !rowUnit(r) && /^slope$/i.test(r.l || "")).length === 1) {
    query = String(query)
      .replace(/(?<![\d/.])(\d+(?:\.\d+)?)(?:\/(\d+))?\s*(?:inch|inches|in|")\s*(?:per|\/|a)\s*(?:foot|ft)\b/i, (m, n, d) => `slope ${d ? Number(n) / Number(d) : n}, in_per_ft`)
      // ...and "40 ft of drain" is the run (the Pipe OD is never a length).
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet|foot)\s+(?:of\s+)?(?:drain|pipe|sewer|line)\b|\b(?:drain|pipe|sewer|line)\s+(?:fall\s+|run\s+)?(?:for\s+|over\s+)?(\d+(?:\.\d+)?)\s*(?:ft|feet|foot)\b/i, (m, a, b) => (numberRows.some((r) => rowUnit(r) === "ft" && /\brun\b/i.test(r.l || "")) ? `run length ${a || b} ft` : m))
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:%|percent)\s*(?:slope|grade|fall)\b/i, (m, n) => (offers("percent") ? `slope ${n}, percent` : m));
  }
  // "a round patio 16 ft diameter" is the circle a shape dropdown offers
  // (2026-12-08), unless another of its shapes is named.
  if (offers("circle") && /\b(round|circular|diameter|radius)\b/i.test(query) &&
      !/\b(rectangle|rectangular|square|triangle|triangular|trapezoid|oval|ellipse|sphere|spherical|hemisphere|hexagon|hexagonal|cylinder|cylindrical)\b/i.test(query) && !/\bcircle\b/i.test(query)) {
    query = String(query) + " circle";
  }
  if (offers("annual")) query = String(query).replace(/\b(semi-?)?(?:annually|yearly)\b/gi, (m, semi) => (semi && offers("semiannual") ? "semiannual" : "annual"));
  let text = rewriteQuery(query, protect, skip);
  // "3/4 plywood": a thickness written before the panel material, in inches,
  // on a tile with a panel thickness in inches (2026-12-08).
  if (text && numberRows.some((r) => rowUnit(r) === "in" && /\bthickness\b/i.test(r.l || ""))) {
    text = text.replace(/(^|[^\d./])(\d+\/\d+|\d*\.\d+|[0-2])\s*(?:in(?:ch(?:es)?)?\s+)?(?=(?:plywood|osb|mdf|particleboard|sheathing)\b)/g,
      (m, pre, n) => {
        const [a, b] = n.split("/").map(Number);
        const v = b ? a / b : Number(n);
        return v > 0 && v < 3 ? `${pre}${Math.round(v * 10000) / 10000} in thick ` : m;
      });
  }
  // "heat index 95 degrees 50 percent": on a tile with a temperature field
  // and no angle field, bare "degrees" are degrees F (2026-11-16: read as an
  // angle and refused).
  if (text && !numberRows.some((r) => rowUnit(r) === "deg") && numberRows.some((r) => rowUnit(r) === "degf")) {
    text = text.replace(/(-?\d+(?:\.\d+)?)\s*degrees?\b(?!\s*(?:f|c|fahrenheit|celsius)\b)/g, "$1 degf");
  }
  // A P-metric tire size, "265/70r17", is a diameter: 2 x 265 mm x 70% /
  // 25.4 + 17 = 31.6 in. On a tile that asks for a tire diameter in inches it
  // fills that (2026-11-23); anywhere else the fraction veto drops it.
  const tireRow = numberRows.find((r) => rowUnit(r) === "in" && /\btire\b/i.test(r.l) && /\bdiameter\b/i.test(r.l));
  if (text && tireRow) {
    text = text.replace(/\b(\d{3})\s*\/\s*(\d{2,3})\s*-?\s*z?r\s*(\d{2})\b/g, (m, w, a, rim) =>
      `${Math.round((2 * Number(w) * Number(a) / 100 / 25.4 + Number(rim)) * 100) / 100} in tire diameter`);
  }
  // "a 150000 btu furnace" is an input RATE: appliance ratings are written in
  // Btu and mean Btu/h. On a tile with a Btu/h field and no Btu field, read
  // them so (2026-11-23: gas pipe sizing dropped the load).
  if (text && numberRows.some((r) => rowUnit(r) === "btuh") && !numberRows.some((r) => rowUnit(r) === "btu")) {
    text = text.replace(/(\d)\s*btus?\b(?!\s*(?:\/|per\b))/g, "$1 btuh");
  }
  if (!text) return { filled: {}, missing: rows.map((r) => r.d), unmatched: [] };
  const termsByRow = new Map(rows.map((r) => [r.d, labelTerms(r.l)]));
  // Every word that names a field on THIS tile. valueFor uses it to tell a
  // field name the reader typed from a unit it cannot read.
  const labelWords = new Set();
  for (const terms of termsByRow.values()) for (const w of terms) labelWords.add(w);

  // ONE-CHARACTER labels: "a", "b", "c" on the quadratic, "K", "E", "I", "G"
  // on the span and wind screens. Every term floor drops a single character,
  // so those tiles recovered nothing at all (2026-11-24). A single letter is
  // admitted only where the reader clearly wrote it as a name -- the letter
  // stands alone immediately before its own number -- and the bare article
  // "a" needs a second such letter to prove the question is in that shape at
  // all, since "a 40 ft wall" is English, not a coefficient.
  const soloLetters = new Set();
  {
    const named = new Set();
    for (const r of numberRows) {
      const l = String(r.l || "").toLowerCase();
      if (/^[a-z]$/.test(l)) named.add(l);
    }
    for (const l of named) {
      if (new RegExp("(?:^|[\\s,;(])" + l + "\\s*[-=:]?\\s*-?\\d").test(text)) soloLetters.add(l);
    }
    if (soloLetters.size < 2) soloLetters.delete("a");
  }

  // Words from the tile's OWN NAME are not field names, and reading them as
  // field names loses the reader's first value: "joist hanger 20 ft 16 in"
  // filled only the spacing, while the bare "20 ft 16 in" filled both. Phase A
  // burns a quantity whose preceding window names two fields, and "joist" is a
  // term of both "Joist-run width" and "Ends per joist" -- so the tool name the
  // reader typed to FIND the calculator vetoed the number they typed to use it.
  // That is the phrasing this site teaches, so the name is dropped from the
  // window before it can name anything.
  const nameWords = new Set(
    opts && typeof opts.name === "string" ? labelTerms(opts.name) : [],
  );

  // A select's own option value can carry a number inside a larger token --
  // `16in_box`, `20p5in_ladder`. The token is protected from the rewrites and
  // fills its select correctly, but the quantity scanner still reads `16 in`
  // out of the middle of it and lets that compete for a NUMBER field. On
  // `truss-capacity` the option outbid the reader: `16in_box 40 ft` put 1.33 ft
  // -- 16 inches converted -- into the span and left the real `40 ft`
  // unmatched. Reversing the word order gave the right answer, which is the
  // signature of a value winning on position rather than on meaning.
  //
  // Only options that are more than a bare number are masked. An all-numeric
  // option ("80", "95") is a VALUE the reader may well be typing, and Phase B0
  // exists precisely to let a quantity fill that kind of select.
  const optionSpans = [];
  const hay = text.toLowerCase();
  for (const r of selectRows) {
    for (const o of r.o) {
      const needle = String(o).toLowerCase();
      if (!/\d/.test(needle) || /^\d+(\.\d+)?$/.test(needle)) continue;
      for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, at + needle.length)) {
        optionSpans.push([at, at + needle.length]);
      }
    }
  }
  // Vetoed, NOT removed. Phase A reads the words BETWEEN consecutive numbers to
  // find a field name, so dropping one from the list widens the next window and
  // re-homes values that had nothing to do with the option: deleting the `410`
  // inside `R_410A` cost `head-pressure-control` its evaporator pressure. The
  // quantity stays where it is and is simply spent before any phase can use it.
  const quantities = extractQuantities(text, { withIndex: true });
  // "900 kwh per month" is a rate, not 900 kwh: it never fills a field
  // measured in the bare unit (a battery's nameplate kWh, 2026-11-16).
  // The inches the nominal-lumber rewrite writes ("2x4" -> "nominal width 2 in
  // nominal depth 4 in") are its own, not the reader's: they may fill a field
  // that the word "nominal"/"width"/"depth" names, never one their unit alone
  // fits. "2x4 studs 16 on center" put 2 in into the stud spacing (2026-11-16).
  // "1200 sq ft" comes back with unit `sq` and a span that stops before "ft",
  // so every rule reading the words AFTER the number saw "ft" and not "walls"
  // or "of walls" (2026-11-23). The span takes the unit's second word.
  for (const q of quantities) {
    const u = q.unit ? String(q.unit).toLowerCase() : "";
    const w = (u === "sq" || u === "cu") && text.slice(q.end).match(/^\s+[a-z]+\b/);
    if (w) q.end += w[0].length;
    // "base 10 height 6": the bare 10 took "height" as its unit and its span,
    // leaving the 6 nameless (2026-12-08). A measured field's name is not a
    // unit, so the span stops at the number.
    // ...and "side a 7 side b 9": the 7 took "side", and the next label began
    // with it, so the 9 was left with "b" (2026-12-08).
    const nx = u && !canonicalUnit(u) && text.slice(q.end).match(/^\s+([a-z]+)\s+\d/i);
    const nextLabel = nx && numberRows.some((r) => String(r.l || "").toLowerCase() === `${u} ${nx[1].toLowerCase()}`);
    if (u && !canonicalUnit(u) && (/^\s*\d/.test(text.slice(q.end)) && numberRows.some((r) => rowUnit(r) && String(r.l || "").toLowerCase() === u) || nextLabel)) {
      q.end = q.index + text.slice(q.index).match(/^[\d.,]+/)[0].length;
      if (nextLabel) q.unit = null;
    }
  }
  // A box's name written BEFORE its figure, the next box's name written
  // before the next: "ewt 54 lwt 44 gpm 240". The scanner gave 54 the unit
  // "lwt" and 44 the unit "gpm", so the flow box took the leaving 44 and the
  // 240 went unread (2026-12-15). Where the word just before a figure names a
  // box and the word after it is followed by another figure, the word after
  // labels that next figure. A real unit hands over only when the box named
  // before the figure cannot take it (a temperature is never gpm) and the
  // next figure carries no unit of its own, so "flow 10 gpm 50 ft" and
  // "length 100 ft 20" keep theirs.
  {
    const named = (w) => {
      const word = String(w || "").toLowerCase();
      const alt = SHORTHAND.get(word);
      return numberRows.filter((r) => { const t = termsByRow.get(r.d); return t && (t.has(word) || t.has(word.replace(/s$/, "")) || (alt && t.has(alt))); });
    };
    let last = null;
    for (const q of quantities) {
      const held = last;
      last = q;
      const u = q.unit ? String(q.unit).toLowerCase() : "";
      if (!u) continue;
      const next = text.slice(q.end).match(/^\s+\d[\d,]*(?:\.\d+)?(?:\s*([a-z%°][a-z%\/]*))?/i);
      if (!next) continue;
      // ...and a name, not the last figure's unit: in "240 gpm 54 entering 44
      // leaving" the "gpm" is the 240's, and the 54 is named after it.
      const before = text.slice(0, q.index).match(/([a-z]+)\s*[:=]?\s*$/i);
      const prev = before && !(held && held.unit && held.end > before.index) ? named(before[1]) : [];
      if (!prev.length) continue;
      // Not a digit of a label itself: "Source 1 flow 500" names Source 1 flow.
      const said = `${before[1]} ${String(text.slice(q.index).match(/^[\d.,]+/)[0])}`.toLowerCase();
      if (rows.some((r) => ` ${String(r.l || "").toLowerCase().replace(/[^a-z0-9.]+/g, " ")} `.includes(` ${said} `))) continue;
      const cu = canonicalUnit(u);
      if (cu) {
        if (next[1] && canonicalUnit(next[1].toLowerCase())) continue;
        if (!prev.every((r) => rowUnit(r) && !unitsCompatible(cu, rowUnit(r)))) continue;
        if (!named(u).length) continue;
      } else if (!named(u).length) continue;
      q.end = q.index + text.slice(q.index).match(/^[\d.,]+/)[0].length;
      q.unit = null;
    }
  }
  for (const q of quantities) {
    if (/nominal (?:width|depth)\s*$/.test(text.slice(0, q.index))) q.lumber = true;
  }
  // "5 ft from the wall" is an offset: it fills only a field about a distance,
  // offset or setback, never a ladder's length (2026-11-23).
  for (const q of quantities) {
    // "from" and "off" name the thing measured from, and so does "away from".
    // A bare "away" names nothing: "a sub panel 100 feet away" is how long the
    // run is, and that word alone used to drop the 100 (2026-12-08).
    if (unitFamily(canonicalUnit(rawUnitOf(q, text)) || "") === "length" && /^\s+(?:from|off|away\s+from)\b/.test(text.slice(q.end))) q.offset = true;
  }
  // "70 degree rise" is a temperature DIFFERENCE: it fills only a field that
  // is one, never a setpoint or outlet temperature (2026-11-23).
  // ...and so is "heat it BY 20 degrees", where the word that says so comes
  // BEFORE the number instead of after it. That question put its 20 into an
  // outdoor design temperature until 2026-12-08.
  for (const q of quantities) {
    if (unitFamily(canonicalUnit(rawUnitOf(q, text)) || "") === "temperature" &&
        (/^\s+(?:rise|difference|delta|split|increase|differential|dt)\b/.test(text.slice(q.end)) ||
         /\bby\s*$/.test(text.slice(0, q.index)))) q.delta = true;
  }
  // The box named by the word immediately after a figure (see valueFor). Only
  // when that word names exactly ONE row and is not itself a unit, so "500 sq
  // ft" and "900 feet per minute" are untouched.
  function names(w) {
    const word = String(w || "").toLowerCase();
    return numberRows.filter((r) => {
      const t = termsByRow.get(r.d);
      return t && (t.has(word) || t.has(word.replace(/s$/, "")));
    });
  }
  for (const q of quantities) {
    // The scanner already took the following word as the figure's "unit", so
    // that word IS q.unit -- there is nothing left after q.end to read.
    const word = String(q.unit || "").toLowerCase();
    if (!word || canonicalUnit(word)) continue;
    // ...but only when nothing IMMEDIATELY BEFORE the figure has already named
    // its box. "asset cost 2000000 business use 100" and "base 10 height 6"
    // label each figure in front of it, so the word that follows belongs to the
    // NEXT field and must not be read as this one's. Strict adjacency is what
    // separates the two readings: "a 95000 salary" has only the article in
    // front, while a distant "rate" is the reader naming what they want.
    const ahead = text.slice(0, q.index).match(/([a-z]+)\W*$/i);
    if (ahead && names(ahead[1]).length) continue;
    const named = names(word);
    if (named.length === 1) q.namedRow = named[0].d;
  }
  for (const q of quantities) {
    const per = text.slice(q.end).match(/^\s*(?:per|\/|a)\s*(month|mo|year|yr|day|week|wk|hour|hr|h|minute|min|second|sec)\b/);
    // "900 feet per minute" is a velocity, not a per-minute rate of a length:
    // when the two words are themselves a unit, the unit wins (2026-12-08).
    if (per && canonicalUnit(rawUnitOf(q, text)) && /\sper\s|\//.test(String(rawUnitOf(q, text)))) continue;
    if (per) q.rate = { mo: "month", yr: "year", wk: "week", hr: "hour", h: "hour", min: "minute", sec: "second" }[per[1]] || per[1];
    // A rate over a QUANTITY, not a time: "20 lb per ft", "4 lb per 1000 sq
    // ft", "5 psi per 100 ft", "$3 per sq ft", "400 sq ft per gallon" filled
    // the plain lb / psi / usd / ft2 box in 110-170 tiles each (2026-12-13).
    // Only a box that is itself a "per" figure may take one (see valueFor).
    else if (!/\//.test(String(rawUnitOf(q, text) || ""))) {
      const over = text.slice(q.end).match(/^\s*(?:(?:ft|feet|foot|yd|yards?|in|inch(?:es)?|gal(?:lons?)?|lbs?|pounds?|psi|dollars?)\.?\s+)?(?:per|\/)\s*(?:\d[\d,]*\s*)?(?:sq(?:uare)?\.?\s*(?:ft|feet|foot|yd|yards?|in|inch(?:es)?)|cu(?:bic)?\.?\s*(?:ft|feet|foot|yd|yards?)|linear\s+(?:ft|feet|foot)|ft|feet|foot|yd|yards?|in|inch|gal(?:lons?)?|lb|lbs|pounds?|tons?|bags?|sheets?|units?|pieces?|each|lf|sf|acres?|squares?|person|people|heads?|bushels?)\b/i);
      if (over) q.perQty = true;
    }
  }
  const suppressed = new Set();
  const labelAdjacent = [];   // [row key, quantity index] -- see the label-span pass below
  quantities.forEach((qty, qi) => {
    // A number that STARTS inside an option is the option's: "SAE_8 bolt" read
    // as 8 bolts ran past the span and stayed unread (2026-12-12).
    if (optionSpans.some(([s, e]) => qty.index >= s && qty.index < e)) suppressed.add(qi);
  });
  // A NUMBER INSIDE A FIELD'S OWN LABEL is the label's, not the reader's.
  //
  // A reader who writes a label the way the page prints it includes its
  // numbers. "Flow at 4 mA 0, Flow at 20 mA 500" filled flow_low = 4 and
  // flow_high = 20 -- the milliamp numbers NAMING the two taps -- and dropped
  // the reader's own 0 and 500. 75 wrong values across 236 digit-labelled
  // tiles, now 0.
  //
  // Suppressed, not removed, beside the option spans above and for the reason
  // recorded there: Phase A reads the words BETWEEN consecutive numbers, so
  // deleting one widens the next window. It makes such a field MISSING rather
  // than right, which is the trade this module's governing rule asks for.
  // Measured in query-fill-label-digits.test.js, the only thing watching it.
  {
    let norm = "";
    const at = [];                    // norm index -> index in `text`
    let space = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (/[a-z0-9]/i.test(c)) { norm += c.toLowerCase(); at.push(i); space = false; continue; }
      if (!space && norm) { norm += " "; at.push(i); space = true; }
    }
    for (const row of rows) {
      const label = String(row.l || "").trim();
      if (!/\d/.test(label)) continue;
      // Through the SAME rewrite the question took, or the sides are not
      // comparable: "$100k" becomes "100 usdk", so a needle built from the raw
      // label was never found.
      const words = rewriteQuery(label, protect, skip).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      // Two words at least, and one of them has to be the number: a one-word
      // label cannot spend a digit, and a label with no digit has none to spend.
      if (words.length < 2 || !words.some((w) => /\d/.test(w))) continue;
      const needle = words.join(" ");
      if (process.env.QF_DEBUG2) console.error("NEEDLE", JSON.stringify(needle), "IN", JSON.stringify(norm.slice(0,120)), norm.includes(needle));
      for (let from = norm.indexOf(needle); from !== -1; from = norm.indexOf(needle, from + 1)) {
        // Whole words only: "at 4 ma" must not match inside "at 44 man".
        const before = from === 0 ? " " : norm[from - 1];
        const afterIdx = from + needle.length;
        const after = afterIdx >= norm.length ? " " : norm[afterIdx];
        if (before !== " " || after !== " ") continue;
        const lo = at[from], hi = at[afterIdx - 1];
        quantities.forEach((qty, qi) => { if (qty.index >= lo && qty.end <= hi + 1) suppressed.add(qi); });
        // The reader wrote this field's WHOLE LABEL and then a number. That is
        // the strongest evidence there is -- the select path says so in as many
        // words -- and Phase A cannot use it here, because two labels differing
        // only by a digit ("Flow at 4 mA", "Flow at 20 mA") have the same TERMS
        // once digits are stripped, so the window reads as ambiguous and
        // neither field binds. Noted now, applied after the phases, so it can
        // only fill a field they left empty.
        const next = quantities.findIndex((qty) => qty.index >= hi + 1);
        if (next !== -1 && quantities[next].index - (hi + 1) <= 3) labelAdjacent.push([row.d, next]);
      }
    }
  }
  const filled = { ...presetSelect };
  const claimed = new Set();       // quantity indexes already spent
  const unmatched = [];
  // Fields filled ONLY by unit agreement after a conversion ("40 ft" into an
  // inch field nobody named). Real fills, but too weak to say on their own
  // that this is the calculator being asked about; the door reads them so.
  const converted = new Set();
  // Sizes read from "3/4 pex": a fraction before a material word is a pipe
  // size, so the ambiguous-pair veto below leaves them alone.
  const optionSized = new Set();

  // --- Roof pitch: "6/12 pitch", "4 in 12" ----------------------------------
  // Rise per 12 of run, in the two ways roofers write it. It fills a unitless
  // Pitch field with the rise, or a Rise and a Run measured in inches with
  // the rise and 12, and nothing else: read as a fraction it is 0.5, and read
  // as "4 in" it is a length (2026-11-16: neither rafter nor roof-pitch filled).
  if (/\b(pitch|roof|rafter|slope)\b/.test(text)) {
    // "rises 6 inches in 12" and "5 inches per foot" too (2026-12-08: the run was left empty).
    const pm = text.match(/(^|[^\d.])(\d+(?:\.\d+)?)\s*(?:(?:in|inch|inches)\s+(?:(?:in|per|for\s+every)\s*12(?:\s*(?:in|inch|inches))?|per\s+(?:foot|ft)\b)|(?:\/|in|:|-in-)\s*12)(?![\d.])/);
    if (pm) {
      const rise = Number(pm[2]);
      const start = pm.index + pm[1].length, end = pm.index + pm[0].length;
      const inSpan = quantities.map((q, i) => (q.index >= start && q.index < end ? i : -1)).filter((i) => i >= 0);
      const pitchRow = numberRows.filter((r) => !rowUnit(r) && termsByRow.get(r.d).has("pitch"));
      const riseRow = numberRows.filter((r) => rowUnit(r) === "in" && termsByRow.get(r.d).has("rise"));
      const runRow = numberRows.filter((r) => rowUnit(r) === "in" && termsByRow.get(r.d).has("run"));
      let done = false;
      if (rise > 0 && rise <= 24 && pitchRow.length === 1) { filled[pitchRow[0].d] = String(rise); done = true; }
      else if (rise > 0 && rise <= 24 && riseRow.length === 1 && runRow.length === 1) { filled[riseRow[0].d] = String(rise); filled[runRow[0].d] = "12"; done = true; }
      if (done) for (const i of inSpan) { suppressed.add(i); claimed.add(i); }
    }
  }

  // --- Plan dimensions: "a 10 by 12 floor", "20x30 slab" --------------------
  // Two bare numbers joined by "by" or "x" are a plan, written in feet, when a
  // surface word follows or a side is too big for lumber ("2 by 4 studs" is a
  // stud). They fill the tile's one length and one width in feet, or, failing
  // that pair, its one plan-area field with the product. An area labelled as
  // a sloped surface, a wall or a ceiling is not a plan area and is left alone
  // (2026-11-16: these questions filled nothing, or filled the wrong field).
  // An area that is one PIECE's, not the surface's: "Panel area (ft2, 32 for a
  // 4x8)" is the sheet a plan is divided into, and it sat beside "Area to
  // sheathe" so neither could be the plan's one area field (2026-11-23,
  // "how many sheets of plywood for a 24 by 40 floor" filled nothing).
  const ITEM_AREA = /\b(panel|sheet|board|tile|block|brick|paver|piece|unit|bag|roll|module|plank|course|mat|batt)s?\b/i;
  {
    const PLAN = /(^|[^\d.])(\d+(?:\.\d+)?)\s*(?:by|x)\s*(\d+(?:\.\d+)?)(?![\d.]|\s*(?:in\b|inch|"|'|cm\b|mm\b|m\b))(?:\s*(?:ft|feet|foot)\b)?(\s+[a-z]+)?/;
    const SURFACES = /^\s+(floor|room|slab|patio|deck|yard|driveway|kitchen|bathroom|bedroom|garage|basement|lawn|garden|bed|pad|area|space|lot|walkway|sidewalk|shed|porch|hole|pit|sandbox|trench|pond|excavation|attic|rectangle|warehouse|building|shop|office|store|gym|barn|hall|classroom)s?$/;
    const m = text.match(PLAN);
    if (m) {
      const a = Number(m[2]), b = Number(m[3]);
      // One word may stand between the figures and the surface they measure:
      // "a 4x8 raised bed" is still a bed. The noun is what the tests below
      // ask about, so the adjective is stepped over once, here (2026-12-08).
      let m4 = m[4];
      if (!(m4 && SURFACES.test(m4))) {
        const adj = text.slice(m.index + m[0].length - (m[4] || "").length).match(/^\s+[a-z]+(\s+[a-z]+)\b/);
        if (adj && SURFACES.test(adj[1])) m4 = adj[1];
      }
      // ...or one just before it: "room 12 by 12" (2026-11-23).
      const surface = Boolean(m4 && SURFACES.test(m4)) ||
        // A planting bed is a surface too: "a raised bed 4 by 8 by 12 in" is
      // 32 ft2 of garden a yard of topsoil has to fill (2026-11-23). Matched
      // at a word boundary, so "bedroom" still reads as the room it is.
      /\b(?:floor|room|slab|patio|deck|kitchen|bathroom|bedroom|garage|basement|space|bed)s?\s*$/.test(text.slice(0, m.index + m[1].length));
      const start = m.index + m[1].length, end = start + m[0].length - m[1].length - (m[4] || "").length;
      // Never two sides of three where no box takes the third: "a 48x13x21
      // aquarium" read 48 by 13 FEET as a floor-load footprint, dropped the 21
      // and answered "within 40 psf" (2026-12-12). A third side is a plan's
      // depth only on a tile that asks for a depth, thickness or height.
      const strandedThird = /^\s*(?:by|x)\s*\d/.test(text.slice(end)) &&
        !numberRows.some((r) => rowUnit(r) && unitFamily(rowUnit(r)) === "length" && ["depth", "thickness", "height"].some((w) => termsByRow.get(r.d).has(w)));
      if (a > 0 && b > 0 && !strandedThird && (surface || Math.max(a, b) > NOMINAL_LUMBER_MAX_IN)) {
        const inPair = quantities.map((q, i) => (q.index >= start && q.index < end ? i : -1)).filter((i) => i >= 0);
        // A plan's length or width is the surface's own: "Length", "Room
        // length", "Slab width". Not an item's ("Trim stock length", "Total
        // door-opening width"), which took a room's 12 by 14 (2026-11-23).
        const PLAN_NOUNS = new Set(["length", "width", "room", "slab", "floor", "patio", "deck", "area", "pad", "overall", "plan", "building", "lot", "yard", "pool", "roof", "house", "garage", "footprint", "driveway", "lawn", "garden", "space", "bed", "shed", "porch", "kitchen", "bathroom", "bedroom", "basement", "walkway", "sidewalk", "surface"]);
        const ft = (word) => numberRows.filter((r) => rowUnit(r) === "ft" && termsByRow.get(r.d).has(word) &&
          String(r.l || "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !TERM_STOPWORDS.has(w)).every((w) => PLAN_NOUNS.has(w) || PLAN_NOUNS.has(w.replace(/s$/, ""))));
        const len = ft("length"), wid = ft("width");
        // A field labelled as a COVERAGE is what one mat, roll, box, batt, bag,
        // slab or pallet covers, never the surface being covered. All 13 such
        // fields in the catalogue are per-item; ITEM_AREA catches most by their
        // noun, but "Slab coverage" and "Pallet coverage" sat beside the lawn
        // area on sod-takeoff, so a 30x40 back yard filled nothing (2026-12-08).
        // ...and an area measured PER something holds a share, not a whole, nor
        // does a deduction: "Max area per downspout", "Area cap per extinguisher",
        // "Openings to deduct". All 20 such fields in the catalogue are per-item
        // amounts or deductions. Each sat beside the one real plan area, so five
        // tiles could fill none of it (2026-12-08). The same reading the
        // same-unit pass already applies, brought forward to the plan product.
        const areas = numberRows.filter((r) => rowUnit(r) === "ft2" && !/slop|surface|wall|ceiling|coverage/i.test(r.l) && !/\bper\b|deduct/i.test(r.l) && !ITEM_AREA.test(r.l));
        let done = false;
        // Two boxes called "Side a" and "Side b" are the same pair under
        // another name, and a geometry tile has no length and width at all:
        // "the diagonal of a 3 by 4 rectangle" filled neither (2026-12-08).
        const sides = numberRows.filter((r) => /^side\s+[ab]\b/i.test(String(r.l || "")));
        if (len.length === 1 && wid.length === 1 && len[0].d !== wid[0].d) {
          filled[len[0].d] = String(a); filled[wid[0].d] = String(b); done = true;
        } else if (!len.length && sides.length === 2) {
          const [sa, sb] = sides;
          filled[sa.d] = String(a); filled[sb.d] = String(b); done = true;
        // A width with no length beside it ("Carpet roll width") is not a
        // plan side and does not stop the area filling (2026-11-23).
        } else if (!len.length && areas.length === 1 && m4 &&
                   // A hole, pit or sandbox to fill is its plan area too (2026-12-08).
                   (/^\s+(floor|slab|patio|deck|yard|driveway|lawn|garden|bed|pad|area|lot|walkway|sidewalk|hole|pit|sandbox|trench|pond|excavation|attic|shed)s?$/.test(m4) ||
                    termsByRow.get(areas[0].d).has(m4.trim().replace(/s$/, "")) ||
                    // ...and so is a room's, when the question is about what
                    // covers its floor ("carpet for a 12 by 15 room", 2026-11-23).
                    // A bathroom or kitchen floor is the same (2026-12-08: "tiles for a
                    // 10x12 bathroom floor" left the area empty).
                    (/^\s+(?:room|kitchen|bathroom|bedroom|basement|garage|laundry|hallway)s?$/.test(m4) && /\b(carpet|flooring|floor|laminate|vinyl|hardwood|underlayment|tiles?|tiling)\b/.test(text)) ||
                    // ...and a building's, for the lights over its floor
                    // ("lights for a 50x100 warehouse", 2026-12-13).
                    (/^\s+(?:room|kitchen|garage|warehouse|building|shop|office|store|gym|barn|hall|classroom)s?$/.test(m4) && /\b(lights?|lumens?|fixtures?|luminaires?|foot[\s-]?candles?|lighting|troffers?|high[\s-]?bays?)\b/.test(text))) &&
                   // A flat ceiling's tiles cover the room's plan too (2026-12-08).
                   !/\b(walls?|paint|primer)\b/.test(text) && (!/\bceilings?\b/.test(text) || /\bceiling\s+(?:tiles?|panels?|grid)\b/.test(text))) {
          // A room's plan is its floor, but a question about a room may be about
          // its walls ("paint for a 12 by 12 room"): only a work surface fills
          // a single area field.
          filled[areas[0].d] = String(Math.round(a * b * 1e6) / 1e6); done = true;
        // A room, garage or house beside several area boxes is the one named
        // floor ("btu to heat a 20x20 garage", Manual J, 2026-12-08).
        } else if (!len.length && m4 && /^\s+(?:room|kitchen|bathroom|bedroom|basement|garage|house|home|shop|addition|office)s?$/.test(m4) &&
                   !/\b(walls?|ceilings?|paint|primer)\b/.test(text)) {
          const floor = areas.filter((r) => termsByRow.get(r.d).has("floor"));
          if (floor.length === 1) { filled[floor[0].d] = String(Math.round(a * b * 1e6) / 1e6); done = true; }
        }
        // "30 by 40 by 2 ft": the third side is the depth. A tile that takes
        // the plan as an area and asks for one depth or thickness gets both
        // (2026-11-23; the area was left empty and only the 2 ft filled).
        const third = text.slice(end).match(/^\s*(?:by|x)\s*(\d+(?:\.\d+)?)\s*(ft|feet|foot|in\b|inch|inches)/);
        if (third) {
          const thirdQi = quantities.findIndex((q) => q.index >= end && q.index < end + third[0].length);
          const deep = numberRows.filter((r) => rowUnit(r) && unitFamily(rowUnit(r)) === "length" &&
            ["depth", "thickness"].some((w) => termsByRow.get(r.d).has(w)));
          // Glued, "10x20x3 inch" gives the scanner no 3 at all (a digit after
          // a letter is an identifier's), so the depth is read from the match
          // itself (2026-12-12: mulch for a 10x20x3 inch bed filled nothing).
          const at = end + third[0].indexOf(third[1]);
          const thirdQty = thirdQi >= 0 ? quantities[thirdQi] : { value: third[1], unit: third[2], index: at, end: at + third[0].length - third[0].indexOf(third[1]) };
          const value = deep.length === 1 ? valueFor(thirdQty, deep[0], text, labelWords) : null;
          if (value !== null && !done && !len.length && !wid.length && areas.length === 1) {
            filled[areas[0].d] = String(Math.round(a * b * 1e6) / 1e6); done = true;
          }
          if (value !== null && done) {
            filled[deep[0].d] = value;
            for (const i of [...inPair, thirdQi]) if (i >= 0) { suppressed.add(i); claimed.add(i); }
          }
        }
        // A room's perimeter, on a tile that takes one and no length or width:
        // trim and baseboard (2026-11-23: "crown molding for 12 by 14 room"
        // filled a 12 ft stock length and 14 ft of openings).
        const perim = numberRows.filter((r) => rowUnit(r) === "ft" && termsByRow.get(r.d).has("perimeter"));
        if (!done && surface && perim.length === 1 && !len.length && !wid.length) {
          filled[perim[0].d] = String(Math.round(2 * (a + b) * 1e6) / 1e6); done = true;
        }
        // A room's volume, on a tile that takes one and no length, width or
        // area: the plan times its ceiling height ("room 12 by 12, 8 ft
        // ceiling" is 1,152 cu ft; 2026-11-23 it read "room 12" as 12 cu ft).
        const vols = numberRows.filter((r) => rowUnit(r) === "ft3" && termsByRow.get(r.d).has("volume"));
        const hm = text.match(/\bceiling(?:\s+height)?\s+(?:of\s+)?(\d+(?:\.\d+)?)\s*(?:ft|feet|foot)\b/) ||
          text.match(/(\d+(?:\.\d+)?)\s*(?:ft|feet|foot)\s+(?:high\s+)?ceilings?\b/);
        if (!done && hm && vols.length === 1 && !len.length && !wid.length) {
          filled[vols[0].d] = String(Math.round(a * b * Number(hm[1]) * 1e6) / 1e6); done = true;
          const hq = quantities.findIndex((q) => q.index >= hm.index && q.index < hm.index + hm[0].length);
          if (hq >= 0) { suppressed.add(hq); claimed.add(hq); }
        }
        if (done) for (const i of inPair) { suppressed.add(i); claimed.add(i); }
        // A surface's plan no rule here could use is still two sides of it,
        // never one field's value on its own ("room 12" is not a volume).
        else if (surface) for (const i of inPair) suppressed.add(i);
      }
    }
  }

  // --- A wall by its length and height: "40 ft wall 10 ft tall" ----------
  // On a tile that takes the wall as one area and asks for no length or
  // height, the two are its area (2026-11-23: siding filled nothing).
  {
    // ...or "a 10 by 8 wall", its length by its height.
    const m = text.match(/(\d+(?:\.\d+)?)\s*(?:ft|feet|foot)\s+(?:long\s+)?walls?\s+(\d+(?:\.\d+)?)\s*(?:ft|feet|foot)\s+(?:tall|high)\b/) ||
      text.match(/(\d+(?:\.\d+)?)\s*(?:by|x)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|foot)?\s+walls?\b/);
    const wallArea = numberRows.filter((r) => rowUnit(r) === "ft2" && termsByRow.get(r.d).has("wall"));
    const sides = numberRows.filter((r) => rowUnit(r) && unitFamily(rowUnit(r)) === "length" && ["length", "height"].some((w) => termsByRow.get(r.d).has(w)));
    if (m && wallArea.length === 1 && !sides.length && !(wallArea[0].d in filled)) {
      filled[wallArea[0].d] = String(Math.round(Number(m[1]) * Number(m[2]) * 1e6) / 1e6);
      quantities.forEach((q, i) => { if (q.index >= m.index && q.index < m.index + m[0].length) { suppressed.add(i); claimed.add(i); } });
    }
  }

  // --- A surface by its length and width in words: "30 ft driveway 10 ft wide"
  // The same shape as the wall above, for a plan rather than an elevation. On
  // a tile that takes the plan as one area and asks for no length or width,
  // the two sides are that area (2026-11-23: "how much gravel for a 30 ft
  // driveway 10 ft wide 4 in deep" read only the depth, and the calculator
  // refused on a zero area).
  {
    const SURF = "(?:floor|room|slab|patio|deck|yard|driveway|lawn|garden|bed|pad|lot|walkway|sidewalk|shed|porch|path)s?";
    const N = "(\\d+(?:\\.\\d+)?)\\s*(?:ft|feet|foot)";
    // ...and "a 3 ft wide bed 50 feet long", "a bed 50 ft long and 3 ft wide"
    // (2026-12-08).
    const m = text.match(new RegExp(`${N}\\s+(?:long\\s+)?${SURF}\\s+${N}\\s+wide\\b`)) ||
      text.match(new RegExp(`${N}\\s+wide\\s+${SURF}\\s+${N}\\s+long\\b`)) ||
      text.match(new RegExp(`${SURF}\\s+${N}\\s+long\\s+(?:and\\s+|by\\s+)?${N}\\s+wide\\b`));
    const plan = numberRows.filter((r) => rowUnit(r) === "ft2" && !/slop|surface|wall|ceiling/i.test(r.l) && !ITEM_AREA.test(r.l));
    const sides = numberRows.filter((r) => rowUnit(r) && unitFamily(rowUnit(r)) === "length" &&
      ["length", "width"].some((w) => termsByRow.get(r.d).has(w)));
    if (m && plan.length === 1 && !sides.length && !(plan[0].d in filled)) {
      filled[plan[0].d] = String(Math.round(Number(m[1]) * Number(m[2]) * 1e6) / 1e6);
      quantities.forEach((q, i) => { if (q.index >= m.index && q.index < m.index + m[0].length) { suppressed.add(i); claimed.add(i); } });
    }
  }

  // --- An item's two sides: "4 by 8 pavers", "6x24 tile" -------------------
  // A size pair followed by the name of an item whose two sides the tile asks
  // for in inches (length or height, and width) fills both, the larger as the
  // length (2026-11-23).
  for (const m of text.matchAll(/(^|[^\d.])(\d+(?:\.\d+)?)\s*(?:by|x)\s*(\d+(?:\.\d+)?)\s*(?:in\b|inch(?:es)?\b|")?\s+([a-z]+)/g)) {
    const noun = m[4].replace(/s$/, "");
    const side = (ws) => numberRows.filter((r) => rowUnit(r) === "in" && termsByRow.get(r.d).has(noun) && ws.some((w) => termsByRow.get(r.d).has(w)));
    const L = side(["length", "height"]), W = side(["width"]);
    const a = Number(m[2]), b = Number(m[3]);
    if (L.length !== 1 || W.length !== 1 || L[0].d === W[0].d || !(a > 0 && b > 0) || L[0].d in filled || W[0].d in filled) continue;
    filled[L[0].d] = String(Math.max(a, b)); filled[W[0].d] = String(Math.min(a, b));
    const start = m.index + m[1].length, end = start + m[0].length - m[1].length;
    quantities.forEach((q, i) => { if (q.index >= start && q.index < end) { suppressed.add(i); claimed.add(i); } });
  }

  // --- Nominal lumber on a tile that asks for thickness and width -----------
  // A 2x6 is 2 thick by 6 wide. The rewrite names the sides "width" and
  // "depth" (a joist's words), so on board-footage the 2 took Width and the 6
  // went nowhere (2026-11-23).
  {
    const lumber = quantities.map((q, i) => (q.lumber ? i : -1)).filter((i) => i >= 0);
    // ...but never into a box that asks for the DRESSED (actual) size. A 2x10
    // is 1.5 by 9.25 in, so writing the nominal call-out into a dressed box
    // overstates the piece by 44% -- and several calculators ask for the
    // dressed size by name, saying so in the label, because that is what the
    // stick measures (2026-11-24: lumber weight, the joist notch/bore limits,
    // the formwork members). A wrong value is worse than no value.
    const inRow = (w) => numberRows.filter((r) => rowUnit(r) === "in" && termsByRow.get(r.d).has(w) &&
      !/\b(dressed|actual)\b/i.test(String(r.l || "")));
    const thick = inRow("thickness"), wide = inRow("width");
    // "100 2x4": the number before the size is how many sticks (2026-11-23).
    const countBefore = () => {
      const before = lumber[0] - 1;
      const counts = numberRows.filter((r) => ["count", "quantity", "pieces"].some((w) => termsByRow.get(r.d).has(w)));
      if (before >= 0 && rawUnitOf(quantities[before], text) === "nominal" && counts.length === 1 && Number.isInteger(Number(quantities[before].value))) {
        filled[counts[0].d] = String(quantities[before].value);
        suppressed.add(before); claimed.add(before);
      }
    };
    if (lumber.length === 2 && thick.length === 1 && wide.length === 1 && !inRow("depth").length && thick[0].d !== wide[0].d) {
      filled[thick[0].d] = String(quantities[lumber[0]].value);
      filled[wide[0].d] = String(quantities[lumber[1]].value);
      for (const i of lumber) { suppressed.add(i); claimed.add(i); }
      countBefore();
    } else if (lumber.length === 2) {
      // A box that asks for the DRESSED size gets the dressed size: PS 20 dry
      // dimension lumber (nominal 2 to 4 thick), 2x12 = 1.5 x 11.25 in
      // (2026-12-08: "how much does a 20 foot 2x12 weigh" filled only the length).
      const DRESSED = { 1: 0.75, 2: 1.5, 3: 2.5, 4: 3.5, 5: 4.5, 6: 5.5, 8: 7.25, 10: 9.25, 12: 11.25, 14: 13.25, 16: 15.25 };
      const dRow = (w) => numberRows.filter((r) => rowUnit(r) === "in" && termsByRow.get(r.d).has(w) && /\bdressed\b/i.test(String(r.l || "")));
      const dt = dRow("thickness"), dw = dRow("width");
      const [t, w] = lumber.map((i) => Number(quantities[i].value));
      if (dt.length === 1 && dw.length === 1 && t >= 1 && t <= 4 && DRESSED[t] && DRESSED[w]) {
        filled[dt[0].d] = String(DRESSED[t]);
        filled[dw[0].d] = String(DRESSED[w]);
        for (const i of lumber) { suppressed.add(i); claimed.add(i); }
        countBefore();
      } else if (!thick.length && wide.length === 1 && inRow("depth").length === 1 && inRow("depth")[0].d !== wide[0].d &&
          rows.some((r) => /\b(?:fc\*?|fb|ft|fv|emin|species(?! exponent)|lumber|wood|sawn|timber)\b/i.test(String(r.l || ""))) &&
          !/\bnominal\b/i.test(String(wide[0].l || "")) && t >= 1 && t <= 4 && DRESSED[t] && DRESSED[w]) {
        // A member's width b and depth d are its DRESSED section: "a 2x4"
        // filled a wood column as 2 x 4 in, a third more area than the
        // 1.5 x 3.5 stick (2026-12-13).
        filled[wide[0].d] = String(DRESSED[t]);
        filled[inRow("depth")[0].d] = String(DRESSED[w]);
        for (const i of lumber) { suppressed.add(i); claimed.add(i); }
      }
    }
    // On a tile with no box for a stick's size, "2x4 studs" only says what the
    // studs are: not two unread values (2026-12-08: the stud count refused).
    if (lumber.length === 2 && !numberRows.some((r) => rowUnit(r) === "in" &&
        ["thickness", "width", "depth", "nominal", "lumber", "size"].some((w) => termsByRow.get(r.d).has(w)))) {
      for (const i of lumber) suppressed.add(i);
    }
  }

  // --- Phase A: name-then-value -------------------------------------------
  // The text between the previous number and this one is where a field name
  // lives: "length 40 width 20". This wins outright, because in a run of
  // readings the reverse reading manufactures a false hit for every one.
  const proposals = new Map();     // row key -> [quantity index]
  const rowsFor = new Map();       // quantity index -> [row key]
  const wholeByQi = new Map();     // quantity index -> hits whose label is written whole
  const windowByQi = new Map();    // quantity index -> the words written around it

  const optionWordsInText = new Set();
  for (const r of selectRows) for (const o of r.o) {
    const tok = String(o).toLowerCase();
    if (tok.length > 2 && /[a-z]/.test(tok) && text.includes(tok) && !valueNamed.has(tok)) for (const w of tok.split(/[^a-z]+/)) if (w) optionWordsInText.add(w);
  }
  const nameTokCount = new Map();
  for (const t of String((opts && opts.name) || "").toLowerCase().split(/[^a-z]+/)) if (t) nameTokCount.set(t, (nameTokCount.get(t) || 0) + 1);
  const firstQi = quantities.findIndex((q, i) => !suppressed.has(i));
  let prevEnd = 0;
  // Value-then-name. "100 ft of fence 8 ft apart", "a 12 ft wall 8 ft tall":
  // the words right AFTER a measured quantity describe it -- an "of" phrase,
  // or a dimension word on a length -- and they are not the next number's
  // name. Reading them forward swapped the fence's length and post spacing,
  // and gave a 12 ft wall's length to its 8 ft height (2026-11-16). Such a
  // quantity takes the one field those words name, or no field here at all.
  const backOf = new Map();          // quantity index -> { cut, keys }
  // Which way the whole question names its numbers. "1200 sq ft walls 600 sq
  // ft ceiling" names each AFTER it, and reading forward swapped the two
  // areas (2026-11-23). Backward only when the last number is followed by a
  // field's name and the first is not preceded by one, so "walls 1200 sq ft
  // ceiling 600 sq ft" still reads forward.
  const live = quantities.map((q, i) => i).filter((i) => !suppressed.has(i));
  const namesRow = (word, qty) => {
    const unit = canonicalUnit(rawUnitOf(qty, text));
    if (!unit || !word) return [];
    const w = word.toLowerCase();
    return numberRows.filter((r) => rowUnit(r) && unitsCompatible(unit, rowUnit(r)) &&
      (termsByRow.get(r.d).has(w) || termsByRow.get(r.d).has(w.replace(/s$/, ""))));
  };
  // The one box the word after a number names -- or, when that word is shared
  // ("108 inch total rise": Total rise and Total run), the word after it too
  // (2026-12-13). Returns { row, cut } or null.
  const nameAfter = (qty, after) => {
    const t = after.match(/^\s+([a-z]+)\b(?:\s+([a-z]+)\b)?/i);
    if (!t) return null;
    const a = namesRow(t[1], qty);
    if (a.length === 1) return { row: a[0], cut: t.index + t[0].indexOf(t[1]) + t[1].length };
    // ...or names nothing ("total" is no index word) and the next one does.
    if (t[2] && (a.length > 1 || (!a.length && /^(?:total|overall|the|of|in)$/i.test(t[1])))) {
      const b = namesRow(t[2], qty).filter((r) => !a.length || a.includes(r));
      if (b.length === 1) return { row: b[0], cut: t[0].length };
    }
    return null;
  };
  let namesAfter = false;
  if (live.length >= 2) {
    const first = quantities[live[0]], last = quantities[live[live.length - 1]];
    const tail = text.slice(last.end).match(/^\s+([a-z]+)\b/i);
    const nameTok = new Set(String((opts && opts.name) || "").toLowerCase().split(/[^a-z]+/));
    const lead = text.slice(0, first.index).toLowerCase().split(/[^a-z]+/).filter((w) => w && !nameTok.has(w));
    // A count's noun names after it too: "0.08 in wire 0.6 in mean diameter 10
    // active coils" read forward and put 0.6 in the wire (2026-12-13).
    const countAfter = () => {
      if (canonicalUnit(rawUnitOf(last, text))) return false;
      const w = String(rawUnitOf(last, text) || "").toLowerCase();
      if (!/^[a-z]{3,}$/.test(w) || NON_UNIT_WORDS.has(w)) return false;
      const noun = w.replace(/(?<=[a-z]{3})s$/, "");
      const after = text.slice(last.end).toLowerCase().match(/^\s*([a-z]+)/);
      const words = [noun, w].concat(after ? [after[1], after[1].replace(/(?<=[a-z]{3})s$/, "")] : []);
      return numberRows.filter((r) => (!rowUnit(r) || rowUnit(r) === "count") && words.some((x) => termsByRow.get(r.d).has(x))).length === 1;
    };
    namesAfter = (Boolean(tail) && Boolean(nameAfter(last, text.slice(last.end))) || countAfter()) && !lead.some((w) => namesRow(w, first).length);
  } else if (live.length === 1) {
    namesAfter = Boolean(nameAfter(quantities[live[0]], text.slice(quantities[live[0]].end)));
  }
  // Two figures in one unit, each followed by the name of its own box and
  // neither preceded by one: "54 f entering 44 f leaving", "350 f operating
  // 50 f installed". Read forward, the first figure's word named the second,
  // so the entering box took the leaving 44 (2026-12-15). Only the pair, and
  // only with nothing but a connector between the first name and the second
  // figure: in "set to 70 f outdoor 20 f" the word after 70 is the next name.
  const pairBack = new Map();      // quantity index -> { row, cut }
  {
    // The unit and where it ends; "54 f" is a spaced single letter the
    // scanner leaves off the number.
    const unitOf = (q) => {
      const u = canonicalUnit(rawUnitOf(q, text));
      if (u) return { unit: u, end: q.end };
      const sp = q.unit ? null : text.slice(q.index).match(/^[\d.,/]+ ([a-z])(?![a-z0-9])/);
      const lu = sp && canonicalUnit(sp[1]);
      return lu ? { unit: lu, end: q.index + sp[0].length } : null;
    };
    const named = (u, after) => {
      const t = after.match(/^\s+([a-z]+)\b/i);
      if (!t) return null;
      const ws = [...windowTerms(t[1])];
      const hit = numberRows.filter((r) => rowUnit(r) && unitsCompatible(u, rowUnit(r)) && ws.some((w) => termsByRow.get(r.d).has(w)));
      return hit.length === 1 ? { row: hit[0], len: t[0].length } : null;
    };
    for (let j = 0; j + 1 < live.length; j += 1) {
      const qa = quantities[live[j]], qb = quantities[live[j + 1]];
      const a = unitOf(qa), b = unitOf(qb);
      if (!a || !b || !unitsCompatible(a.unit, b.unit)) continue;
      const ha = named(a.unit, text.slice(a.end, qb.index));
      const hb = named(b.unit, text.slice(b.end, j + 2 < live.length ? quantities[live[j + 2]].index : text.length));
      if (!ha || !hb || ha.row === hb.row) continue;
      if (!/^[\s,;]*(?:and\s+)?$/i.test(text.slice(a.end + ha.len, qb.index))) continue;
      const before = text.slice(j > 0 ? quantities[live[j - 1]].end : 0, qa.index).toLowerCase().split(/[^a-z]+/);
      if (before.some((w) => w && named(a.unit, " " + w))) continue;
      pairBack.set(live[j], { row: ha.row, cut: a.end - qa.end + ha.len });
      pairBack.set(live[j + 1], { row: hb.row, cut: b.end - qb.end + hb.len });
    }
  }
  quantities.forEach((qty, qi) => {
    // A lumber size is not described by the word after it: "4x4 post" is no
    // post spacing (2026-12-08).
    if (suppressed.has(qi) || qty.lumber) return;
    // "3.50 per gallon" fills the one field whose label says "per gallon"
    // (2026-11-23), with or without a unit on the number.
    {
      // The extractor hands back "per" as the unit of "3.50 per gallon".
      const said = /^per$/i.test(String(qty.unit || "")) ? text.slice(qty.end).match(/^\s+([a-z]+)\b/i)
        : text.slice(qty.end).match(/^\s*per\s+([a-z]+)\b/i) || text.slice(qty.end).match(/^\s*an?\s+(hour|day|week|month|year|gallon)\b/i);
      if (said) {
        const w = said[1].toLowerCase().replace(/s$/, "");
        // ...and "25 dollars an hour" names "Hourly rate" (2026-12-08).
        const adj = { hour: "hourly", day: "daily", week: "weekly", month: "monthly", year: "yearly|annual" }[w];
        const hit = numberRows.filter((r) => new RegExp("\\bper " + w + "s?\\b" + (adj ? "|\\b(?:" + adj + ")\\b" : "")).test(String(r.l || "").toLowerCase()));
        if (hit.length === 1) { backOf.set(qi, { cut: 0, keys: [hit[0].d], dimension: false }); return; }
      }
    }
    const unit = canonicalUnit(rawUnitOf(qty, text));
    if (!unit) {
      // A count written with its noun -- "500 bricks", "10 post holes", "4
      // corners" -- fills the one count field (no unit, or "count") whose
      // label has that noun (2026-11-16).
      const raw = rawUnitOf(qty, text);
      if (!raw || !/^[a-z]{3,}$/.test(raw) || NON_UNIT_WORDS.has(raw)) return;
      const noun = raw.replace(/(?<=[a-z]{3})s$/, "");
      // The label's own words too: "6 air changes" names "Target air changes
      // per hour", though "air" is under the label-term floor (2026-11-23).
      // ...never a box that is "per" that noun: "20 joists" is not "Hung ends
      // per joist" (2026-12-13).
      let keys = numberRows.filter((r) => (!rowUnit(r) || rowUnit(r) === "count") &&
        !new RegExp("\\bper\\s+" + noun + "s?\\b", "i").test(String(r.l || "")) &&
        (termsByRow.get(r.d).has(noun) || termsByRow.get(r.d).has(raw) ||
         (raw.length === 3 && String(r.l || "").toLowerCase().split(/[^a-z]+/).includes(raw)))).map((r) => r.d);
      // "20 pieces" names no label, but it is the tile's one Count/Quantity.
      if (!keys.length && /^(?:pieces?|pcs)$/.test(raw)) {
        keys = numberRows.filter((r) => ["count", "quantity"].some((w) => termsByRow.get(r.d).has(w))).map((r) => r.d);
      }
      // "Corners" beside "Extra studs per corner": the label using the word
      // exactly as typed is the count.
      if (keys.length > 1) {
        const literal = keys.filter((k) => String(rows.find((r) => r.d === k).l).toLowerCase().split(/[^a-z]+/).includes(raw));
        if (literal.length === 1) keys = literal;
        // "50 head" beside "Gallons/head at low temp": the field that is a
        // count (2026-11-23).
        const counted = keys.filter((k) => ["count", "number"].some((w) => termsByRow.get(k).has(w)));
        if (keys.length > 1 && counted.length === 1) keys = counted;
      }
      if (keys.length === 1 && Number.isInteger(Number(qty.value)) && Number(qty.value) >= 0) backOf.set(qi, { cut: 0, keys, count: true, dimension: false });
      // "a 250000 loan": a bare number before "loan" or "mortgage" is the sum
      // the tile's one dollar field of that name asks for (2026-12-08; only
      // "loan of 250000" filled it before). Only those nouns: in "percent 100
      // taxable income 5000000" the word after 100 names the NEXT field.
      else if (!keys.length && /^(?:loan|mortgage)s?$/.test(raw) && Number(qty.value) >= 0) {
        const money = numberRows.filter((r) => rowUnit(r) === "usd" && (termsByRow.get(r.d).has(noun) || termsByRow.get(r.d).has(raw))).map((r) => r.d);
        if (money.length === 1) backOf.set(qi, { cut: 0, keys: money, dimension: false });
      }
      return;
    }
    const next = quantities[qi + 1];
    const after = text.slice(qty.end, next ? next.index : text.length);
    let m = after.match(/^\s+of\s+([a-z][a-z -]*)/i);
    let terms = null;
    if (m) terms = windowTerms(m[1]);
    else if (unitFamily(unit) === "length" && (m = after.match(/^\s+(tall|high|deep|wide|long|thick|apart|rise|drop|fall|run|shallow|round|span|spacing)\b(?![\s-]+end\b)/i))) {
      terms = new Set([m[1].toLowerCase(), ...POST_WORDS.get(m[1].toLowerCase())]);
    }
    // "12 inches on center" is a spacing (2026-11-23: beside an edge
    // clearance in inches it went unread).
    else if (unitFamily(unit) === "length" && (m = after.match(/^\s+(?:on\s+cent(?:er|re)|o\.?c\.?)(?![a-z])/i))) {
      terms = new Set(["spacing", "center"]);
    }
    if (!terms && pairBack.has(qi)) {
      const hit = pairBack.get(qi);
      backOf.set(qi, { cut: hit.cut, keys: [hit.row.d], dimension: false });
      return;
    }
    if (!terms && namesAfter) {
      const hit = nameAfter(qty, after);
      if (hit) { backOf.set(qi, { cut: hit.cut, keys: [hit.row.d], dimension: false }); return; }
    }
    if (!terms) {
      // "12 inch tile": a size followed by the name of an item whose two sides
      // the tile asks for (Tile width + Tile height) is a square item, and
      // fills both. Only that exact shape; any other trailing noun is left to
      // the usual rules.
      const n = after.match(/^\s+([a-z]+)\b/i);
      if (!n) return;
      const noun = n[1].toLowerCase().replace(/s$/, "");
      // ...but one size on a thing that is round unless said otherwise is a
      // DIAMETER, not a side. "A 6 inch duct" is round -- a rectangular one is
      // always written as two numbers -- and reading it as 6 by 6 put 27% more
      // air through it than it carries (2026-12-08). Six duct tiles ask for a
      // width and a height; none of the other round nouns has such a pair.
      if (/^(duct|pipe|tube|tubing|conduit|hose)$/.test(noun)) return;
      const pair = numberRows.filter((r) => rowUnit(r) && unitsCompatible(unit, rowUnit(r)) && termsByRow.get(r.d).has(noun) &&
        ["width", "height", "length"].some((w) => termsByRow.get(r.d).has(w)));
      const sides = pair.map((r) => ["width", "height", "length"].filter((w) => termsByRow.get(r.d).has(w)));
      if (pair.length === 2 && sides.every((x) => x.length === 1) && sides[0][0] !== sides[1][0]) {
        // A length-and-width pair named by one size is that LENGTH: "a 10 ft
        // hood" is a 10 ft run of hood, not a 10 by 10 one (2026-12-12).
        const run = sides.findIndex((x) => x[0] === "length");
        if (run >= 0 && sides[1 - run][0] === "width") { backOf.set(qi, { cut: n[0].length, keys: [pair[run].d], dimension: false }); return; }
        backOf.set(qi, { cut: n[0].length, keys: pair.map((r) => r.d), square: true, dimension: false });
      }
      return;
    }
    let keys = numberRows.filter((r) => rowUnit(r) && unitsCompatible(unit, rowUnit(r)) &&
      [...termsByRow.get(r.d)].some((t) => terms.has(t)) &&
      // "40 ft of pipe" is the pipe's length, never its OD (2026-12-08: 480 in).
      !(/^\s+of\s/i.test(m[0]) && /\b(od|id|diameter|dia|thickness|wall|leg|throat)\b/i.test(r.l || ""))).map((r) => r.d);
    // "9 ft rise" names "Total rise", not "Preferred riser height", which only
    // shares the synonym: the label using the written word itself wins
    // (2026-11-23; the tie dropped the rise and the stair tile filled nothing).
    if (keys.length > 1 && !/^\s+of\s/i.test(m[0])) {
      const word = m[1].toLowerCase();
      const literal = keys.filter((k) => termsByRow.get(k).has(word));
      if (literal.length === 1) keys = literal;
      // "50 ft long" beside a Wall length (ft) and a Block face length (in):
      // the field measured in the unit written (2026-11-23: 600 in of block).
      const exact = keys.filter((k) => rowUnit(numberRows.find((r) => r.d === k)) === unit);
      if (keys.length > 1 && exact.length === 1) keys = exact;
    }
    // "80 feet of gutter" is how much gutter, not the spacing of its hangers
    // (2026-12-08).
    if (keys.length > 1 && /^\s+of\s/i.test(m[0])) {
      const extent = keys.filter((k) => !/\b(spacing|apart|interval|height|drop|depth)\b/i.test(numberRows.find((r) => r.d === k).l || ""));
      if (extent.length === 1) keys = extent;
    }
    backOf.set(qi, { cut: m[0].length, keys, dimension: !/^\s+of\s/i.test(m[0]) });
  });
  quantities.forEach((qty, qi) => {
    let window = text.slice(prevEnd, qty.index);
    if (qi > 0 && backOf.has(qi - 1)) window = window.slice(backOf.get(qi - 1).cut);
    prevEnd = qty.end;
    if (suppressed.has(qi)) return;
    if (backOf.has(qi)) {
      const { keys, square, count } = backOf.get(qi);
      if (count) {
        if (keys[0] in filled) return;
        rowsFor.set(qi, keys);
        if (!proposals.has(keys[0])) proposals.set(keys[0], []);
        proposals.get(keys[0]).push(qi);
        return;
      }
      if (square) {
        if (keys.some((k) => k in filled)) return;
        const vals = keys.map((k) => valueFor(qty, numberRows.find((r) => r.d === k), text, labelWords));
        if (vals.some((v) => v === null)) return;
        keys.forEach((k, i) => { filled[k] = vals[i]; });
        claimed.add(qi);
        return;
      }
      if (keys.length !== 1) return;
      const row = numberRows.find((r) => r.d === keys[0]);
      if (valueFor(qty, row, text, labelWords) === null) return;
      rowsFor.set(qi, keys);
      if (!proposals.has(keys[0])) proposals.set(keys[0], []);
      proposals.get(keys[0]).push(qi);
      return;
    }
    const wanted = windowTerms(window);
    // labelTerms keeps a short label whole -- "AWG", "GPM", "Run", "APR" -- and
    // windowTerms dropped every query word under four characters, so the two
    // never met and "apr 6.5" left the rate empty. Admit a short window word
    // only when it names a field on THIS tile; the floor still drops
    // connectives everywhere else.
    for (const raw of String(window).toLowerCase().split(/[^a-z]+/)) {
      if (raw.length >= 2 && raw.length < 4 && labelWords.has(raw)) wanted.add(raw);
      if (raw.length === 1 && soloLetters.has(raw)) wanted.add(raw);
    }
    // A name word is the calculator's name only as many times as the name spells it, and
    // only in the first window, where the name is written. "ceiling speaker coverage,
    // ceiling height 9 ft" says "ceiling" twice: the second is the field (2026-11-15).
    const firstWindow = qi === firstQi;
    const toks = String(window).toLowerCase().split(/[^a-z]+/).filter(Boolean);
    for (const w of nameWords) {
      const inWindow = toks.filter((t) => t === w || t === w + "s").length;
      const inName = firstWindow ? (nameTokCount.get(w) || 0) : 0;
      if (inWindow <= inName) wanted.delete(w);
    }
    // A word the window holds ONLY as a select's whole option value is that
    // option, not a field name. "inch, 0.25, 20 tpi" chose the Inch thread
    // standard, and "inch" then named "Threads per inch", which took the 0.25
    // (2026-11-16). Written as part of a longer name ("threads per inch 20"),
    // the other words of that name still match.
    for (const r of selectRows) for (const o of r.o) {
      const tok = String(o).toLowerCase();
      if (!/^[a-z]+$/.test(tok) || !toks.includes(tok) || valueNamed.has(tok)) continue;
      // labelTerms also keeps a stem ("thickness" -> "thicknes"), so drop that too.
      for (const w of [...wanted]) if (tok.startsWith(w) && tok.length - w.length <= 2) wanted.delete(w);
    }
    if (!wanted.size) return;
    const hits = [];
    // Selects compete here even though only number rows get filled in this
    // phase. On `lv-dc-drop`, "System voltage 12" sits beside a
    // "Device min voltage" field: the select owns the words, but excluding it
    // from the contest left the number field as the sole match and it took the
    // 12. A fragment two fields can claim fills neither, and a select is a
    // field.
    for (const row of rows) {
      if (row.k === "select" || row.k === "checkbox") {
        // A select only competes for a number it could actually HOLD. On
        // `lv-dc-drop` the System-voltage select offers 12/24/48 and the query
        // says 12, so it is a genuine rival for that fragment and the nearby
        // "Device min voltage" field must not take it unopposed. On
        // `drainage-invert` the Slope-units select offers in_per_ft/percent
        // and the query says 2, which it can never hold -- treating it as a
        // rival there burned the fragment and cost 237 fills catalog-wide for
        // no safety gain.
        if (!Array.isArray(row.o)) continue;
        if (!row.o.some((o) => String(o) === String(qty.value))) continue;
        const terms = termsByRow.get(row.d);
        for (const t of terms) {
          const at = window.lastIndexOf(t);
          if (windowTerms(window).has(t) && at >= 0 && !isNegated(window, at)) { hits.push(row.d); break; }
        }
        continue;
      }
      const terms = termsByRow.get(row.d);
      let matched = false;
      for (const t of terms) {
        if (!wanted.has(t)) continue;
        const at = window.lastIndexOf(t);
        if (at >= 0 && isNegated(window, at)) continue;
        matched = true;
        break;
      }
      if (!matched) continue;
      // A number the lumber rewrite wrote only fills a field about the stick's size,
      // and never one that asks for the DRESSED size (see the block below).
      // A stick's size is inches: "4x4 post" never fills a span in feet that
      // only says "depth" (2026-12-08: deck-beam-post took a 0.33 ft joist span).
      if (qty.lumber && (/\b(dressed|actual)\b/i.test(String(row.l || "")) || (rowUnit(row) && rowUnit(row) !== "in") ||
          ![...termsByRow.get(row.d)].some((t) => ["nominal", "width", "depth", "thickness", "lumber"].includes(t)))) continue;
      if (valueFor(qty, row, text, labelWords) === null) continue;   // unit disagreement
      // The same in the other direction: "a 40 ft wall 16 on center" names the
      // wall AFTER its 40 ft, and reading "wall" forward handed the bare 16 to
      // Wall length (2026-11-16); "40 ft wall 16 in" handed it 16 in as 1.33 ft.
      // When the words between two numbers are nothing but this field's name
      // (connectives of one or two letters aside), and the number BEFORE them
      // carries the field's own unit while this one does not carry it exactly,
      // the name belongs to the number before. "8 in sheets for a 24" is a
      // phrase, not a name, and is left alone.
      {
        const between = String(window).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);
        const rowTerms = termsByRow.get(row.d);
        const ru = rowUnit(row);
        if (ru && qi > 0 && !suppressed.has(qi - 1) && between.length &&
            between.every((w) => rowTerms.has(w) || rowTerms.has(w.replace(/s$/, "")))) {
          const prevUnit = canonicalUnit(rawUnitOf(quantities[qi - 1], text));
          const thisUnit = canonicalUnit(rawUnitOf(qty, text));
          if (prevUnit === ru && thisUnit !== ru) continue;
          if (prevUnit && !thisUnit && unitsCompatible(prevUnit, ru)) continue;
        }
      }
      // A name beside the number is evidence; a unit ON the number is stronger,
      // and this phase weighed only the first. "310 lb worker and 6 ft free
      // fall" put the 6 into Workers attached -- a count -- because "worker"
      // sat in front of it, on a tile carrying a Free fall distance in feet.
      // So a unit-bearing quantity may not name a unitless field while some
      // other unfilled field is measured in a unit it fits. Narrow on purpose:
      // a unitless field still wins a unitless number, and still wins when
      // nothing else could hold this one.
      if (!rowUnit(row)) {
        const qtyUnit = canonicalUnit(rawUnitOf(qty, text));
        if (qtyUnit && rows.some((r) => !(r.d in filled) && rowUnit(r) && unitsCompatible(qtyUnit, rowUnit(r)))) continue;
      }
      hits.push(row.d);
    }
    if (!hits.length) return;
    // The word right in front of the figure names it over one further back:
    // "chiller tons ewt 54" filled Nameplate tons with the entering 54,
    // because "tons" sat in the same window and "ewt" is shorthand the
    // whole-label tests below never see (2026-12-15). Only when that one word
    // names exactly one of the rivals.
    if (hits.length > 1) {
      const last = String(window).toLowerCase().match(/([a-z]+)[^a-z]*$/);
      if (last) {
        const ws = new Set([...windowTerms(last[1]), last[1]]);
        const near = hits.filter((k) => [...ws].some((w) => termsByRow.get(k).has(w)));
        if (near.length === 1) hits.splice(0, hits.length, near[0]);
      }
    }
    // Two fields named by one fragment, where the words written are EXACTLY one
    // field's label: "principal 250000" beside Principal and "Extra principal
    // per month". The longer label's other words were not written, and every
    // word that was belongs to the short one, so it is that field (2026-11-15).
    // "extra principal 100" names neither exactly, and stays ambiguous.
    // The strongest name evidence there is: the field's WHOLE LABEL, written
    // as a phrase, right where the number is. "Line A voltage 480 v, Line B
    // voltage 475 v, Line C voltage 470 v" filled nothing -- the three labels
    // differ only by a single letter, the term floor drops a one-character
    // word, and "voltage" names all three (2026-11-23: 15 tiles recovered
    // NOTHING for this reason, among them the phase-imbalance,
    // neutral-current and ruling-span screens).
    //
    // Two words at least. A one-word label is a word the reader may have
    // written for any reason: "loan extra principal 100" holds "principal"
    // and means the extra one, and this rule must not hand it the short
    // field -- which is what the tie-break below already refuses.
    if (hits.length > 1) {
      const flat = (t) => String(t).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(" ");
      const said = ` ${flat(window)} `;
      const spelled = hits.filter((k) => {
        const l = flat((rows.find((r) => r.d === k) || {}).l || "");
        return l.split(" ").length > 1 && said.includes(` ${l} `);
      });
      if (spelled.length === 1) hits.splice(0, hits.length, spelled[0]);
    }
    if (hits.length > 1) {
      // Literal words only: shorthand ("w" -> power) is a unit, not a name the reader wrote,
      // and a word inside a select option written in the query ("power-ratio") is that
      // option, not a field name.
      const literal = new Set(String(window).toLowerCase().split(/[^a-z]+/).filter((w) => w && !optionWordsInText.has(w)));
      const written = new Set([...wanted].filter((w) => labelWords.has(w) && literal.has(w)));
      // ...and EXACTLY means every word of the label, the short ones the term
      // floor drops included: "Inverter Vdc max" is not the word "inverter"
      // (2026-11-23: "inverter 49" filled it beside the MPPT limits).
      const fullWords = (k) => String((rows.find((r) => r.d === k) || {}).l || "").toLowerCase().split(/[^a-z]+/)
        .filter((w) => w.length > 2 && !TERM_STOPWORDS.has(w));
      const exact = hits.filter((k) => { const t = termsByRow.get(k); return t && t.size > 0 && [...t].every((w) => written.has(w)) && [...written].every((w) => t.has(w)) &&
        fullWords(k).every((w) => literal.has(w) || literal.has(w + "s")); });
      if (exact.length === 1) hits.splice(0, hits.length, exact[0]);
      // ...and where no label is written exactly, the one whose label is
      // written WHOLE still beats one that only shares a word. "Number of
      // dryers 4" named both "Number of dryers" and "Each dryer nameplate",
      // because "dryer" is in each, so the count filled nothing and the door
      // answered for one dryer instead of four (2026-11-23). Every word of
      // "Number of dryers" is written here and "nameplate" is not, so the
      // shared word decides nothing. The same resolves "Entering water temp
      // 54 degf, Leaving water temp 44 degf", where "water" and "temp" are
      // both fields' words and only the direction word tells them apart.
      // Strictly stronger than sharing a word: "Inverter Vdc max" is still not
      // the word "inverter", because "vdc" and "max" are not written either.
      else {
        // Every word WRITTEN. A word that is also a select's option value
        // cannot distinguish two fields, which is why `literal` drops it --
        // but it is still written, and this test asks whether the whole label
        // is. On the chiller, "water" is the Fluid select's value and a word
        // of both "Entering water temp" and "Leaving water temp", so dropping
        // it left neither label whole and both temperatures went unread
        // (2026-11-23).
        //
        // A WHOLE option value only. A fragment of a hyphenated option is not
        // a word the reader wrote: "power-ratio, 1 w, 2 w" offers "power",
        // which is the whole of "Power p2" and would hand it the reference
        // power -- the swap `literal`'s option filter exists to stop, and the
        // terse lens caught it at once (decibel-converter, soil-permeability).
        const wholeOptionWords = new Set();
        for (const r of selectRows) for (const o of r.o) {
          const tok = String(o).toLowerCase();
          if (/^[a-z]{3,}$/.test(tok) && String(window).toLowerCase().includes(tok)) wholeOptionWords.add(tok);
        }
        const said = new Set([...literal, ...wholeOptionWords]);
        const inSaid = (w) => said.has(w) || said.has(w + "s") || said.has(w.replace(/s$/, ""));
        const whole = hits.filter((k) => {
          const fw = fullWords(k);
          if (!fw.length || !fw.every(inSaid)) return false;
          // ...and nothing written points at a RIVAL instead. "Extra principal
          // 100" writes every word of "Principal", but "extra" is the other
          // field's word and the reader wrote it, so the short label is not
          // what they named (2026-11-23). A word the two labels SHARE decides
          // nothing either way, which is the whole point of this branch.
          // Singular and plural are the same word here: "Number of dryers"
          // and "Each dryer nameplate" share "dryer", and treating them as
          // different words made the shared word look like the rival's own.
          const stem = (w) => w.replace(/s$/, "");
          const mine = new Set(fw.map(stem));
          return !hits.some((other) => other !== k &&
            fullWords(other).some((w) => !mine.has(stem(w)) && inSaid(w)));
        });
        if (whole.length === 1) hits.splice(0, hits.length, whole[0]);
        // ...and where no label is written whole, the one field with a word of
        // its own written, when no rival has one: "mean diameter 0.6 in" beside
        // "Wire diameter d" and "Mean coil diameter" filled nothing, "diameter"
        // being both's and "mean" only one's (2026-12-13).
        // Never between indexed siblings ("Span 1".."Span 4"), which the
        // sibling pass places by position.
        else if (!whole.length && new Set(hits.map((k) => fullWords(k).join(" "))).size === hits.length) {
          const stem = (w) => w.replace(/s$/, "");
          const own = hits.filter((k) => {
            const others = new Set(hits.filter((o) => o !== k).flatMap((o) => fullWords(o).map(stem)));
            // ...and no rival written whole: "loan extra principal 100" writes
            // all of "Principal", so it stays a tie to refuse.
            return fullWords(k).some((w) => !others.has(stem(w)) && inSaid(w)) &&
              !hits.some((o) => o !== k && fullWords(o).length && fullWords(o).every(inSaid));
          });
          if (own.length === 1) hits.splice(0, hits.length, own[0]);
        }
        // More than one written whole is not a tie to break here -- they may be
        // the indexed or repeated boxes the sibling pass places by position --
        // but the ones NOT written whole are already ruled out, and that pass
        // has no window to rule them out for itself. Two fields called "That
        // zone to outside" lost their group to a "House to outside" that was
        // never written whole (2026-11-24).
        else if (whole.length > 1) { wholeByQi.set(qi, whole); windowByQi.set(qi, said); }
      }
    }
    // A bare count of some OTHER thing is not the value of the name before
    // it: "how many bales of hay for 10 cows" put 10 in Number of bales
    // (2026-12-13). The noun after the number names no box.
    {
      const rawNoun = canonicalUnit(rawUnitOf(qty, text)) ? null : String(rawUnitOf(qty, text) || "").toLowerCase();
      if (rawNoun && /^[a-z]{3,}s$/.test(rawNoun) && !NON_UNIT_WORDS.has(rawNoun) && !TERM_STOPWORDS.has(rawNoun) && !ASKING.has(rawNoun) &&
          !optionWordsInText.has(rawNoun) && !optionWordsInText.has(rawNoun.replace(/s$/, "")) &&
          !numberRows.some((r) => termsByRow.get(r.d).has(rawNoun) || termsByRow.get(r.d).has(rawNoun.replace(/s$/, "")) || String(r.l || "").toLowerCase().includes(rawNoun.replace(/s$/, ""))) &&
          !(opts && opts.name && String(opts.name).toLowerCase().includes(rawNoun.replace(/s$/, "")))) hits.length = 0;
    }
    rowsFor.set(qi, hits);
    for (const key of hits) {
      if (!proposals.has(key)) proposals.set(key, []);
      proposals.get(key).push(qi);
    }
  });

  // INDEXED SIBLINGS, in the order they are written. "Span 1", "Span 2",
  // "Span 3" are one name and a counter: strip the digit and the labels are
  // identical, so every value named all of them and none was filled. A ruling
  // span recovered NOTHING, and so did the per-leg generator loads, the relief
  // valves, the ventilation zones, the wall layers and the harmonic orders --
  // the largest remaining group of misses (2026-11-23).
  //
  // Position is the only reading there is, and it is the one a person means:
  // the k-th value written goes to the k-th field. Narrow on purpose -- every
  // one of these values must name the SAME set of two or more sibling fields
  // and nothing else, there must be no more values than siblings, and the
  // siblings take them in the order the calculator declares them. A tie
  // between fields that are not siblings is still burned below.
  {
    const sigOf = (k) => {
      const r = rows.find((x) => x.d === k);
      return r ? String(r.l || "").toLowerCase().replace(/\d+/g, "").replace(/[^a-z]+/g, " ").trim() : "";
    };
    const byHitSet = new Map();      // "a|b|c" -> [quantity index, ...]
    const wordsOf = (k) => sigOf(k).split(" ").filter(Boolean).length;
    for (const [qi, raw] of rowsFor) {
      const hits = wholeByQi.get(qi) || raw;
      if (!hits || hits.length < 2 || suppressed.has(qi)) continue;
      // One field whose label merely CONTAINS the siblings' word is not one of
      // them: "Sag at the ruling span" joined all eight "Span N" fields and
      // broke the group, so a ruling span recovered nothing (2026-11-24). The
      // siblings are the signature the hits agree on; a hit carrying strictly
      // more label words than that is a different field, by the same rule that
      // prefers a label written whole.
      const tally = new Map();
      for (const k of hits) tally.set(sigOf(k), (tally.get(sigOf(k)) || 0) + 1);
      let sig = null, best = 0;
      for (const [g, n] of tally) if (n > best) { best = n; sig = g; }
      // Two groups of the same size are a tie the count cannot break, and the
      // window can: "Point 1 x".."Point 3 y" are three x's and three y's, and
      // `fullWords` drops the single distinguishing letter, so "Point x 4"
      // named all six and the circle recovered nothing (2026-11-24). The group
      // whose own words are all written beside the number is the one meant.
      const said = windowByQi.get(qi);
      if (said) {
        const written = (g) => g.split(" ").filter(Boolean).every((w) => said.has(w) || said.has(w + "s"));
        const tied = [...tally].filter(([, n]) => n === best).map(([g]) => g);
        if (tied.length > 1) {
          const only = tied.filter(written);
          if (only.length !== 1) continue;
          sig = only[0];
        }
      }
      if (!sig || best < 2) continue;
      const group = hits.filter((k) => sigOf(k) === sig);
      const sigWords = sig.split(" ").filter(Boolean).length;
      // A hit outside the group has to be ruled out, not merely outvoted: it
      // carries more label words than the siblings' signature (so it is a
      // different, longer-named field), or its own words are not all written
      // beside this number (so the reader did not name it here).
      const ruledOut = (k) => wordsOf(k) > sigWords
        || (said && !sigOf(k).split(" ").filter(Boolean).every((w) => said.has(w) || said.has(w + "s")));
      if (!hits.every((k) => sigOf(k) === sig || ruledOut(k))) continue;
      const tag = [...group].sort().join("|");
      if (!byHitSet.has(tag)) byHitSet.set(tag, []);
      byHitSet.get(tag).push(qi);
    }
    for (const [tag, qis] of byHitSet) {
      const keys = tag.split("|");
      // Declared order, not sorted-by-key order: "Layer 10" must not precede
      // "Layer 2", and the row list is the order the page shows.
      const ordered = rows.filter((r) => keys.includes(r.d)).map((r) => r.d);
      // INDEX-NUMBERED siblings may take a short list. "Span 1".."Span 8" are
      // numbered by the calculator itself, so the k-th value written is the
      // k-th span whether or not the reader fills all eight -- a ruling span
      // is five spans on a five-span line. Labels that are all IDENTICAL carry
      // no such order, and there a short list is exactly what went wrong
      // below, so they still need every sibling accounted for.
      const indexed = (() => {
        const tails = ordered.map((k) => {
          const l = String((rows.find((r) => r.d === k) || {}).l || "");
          const m = l.match(/(\d+)\s*$/) || l.match(/(\d+)/);
          return m ? m[1] : null;
        });
        return tails.every(Boolean) && new Set(tails).size === tails.length;
      })();
      // As MANY values as there are siblings, exactly -- unless they are
      // index-numbered. A short list cannot be
      // placed by position: `caz-depressurization-limit` carries four boxes all
      // labelled "Its limit", one of its four values reached this rule naming
      // something else as well, and the remaining three slid up a place -- the
      // furnace limit took the induced-draft figure (2026-11-23). Positional
      // reading is only sound when the question accounts for every sibling.
      if (ordered.length !== keys.length) continue;
      if (indexed ? qis.length > ordered.length : qis.length !== ordered.length) continue;
      // A SHORT list must be an unbroken run. "Fuel Oil Heating for Atomizing
      // Viscosity" repeats "viscosity" in its own name, so the first window
      // matched the siblings and the data-sheet temperature between the two
      // readings did not -- leaving a gapped candidate set that slid the
      // second viscosity into the first box (2026-11-24). Values a reader
      // writes as a list are consecutive; anything else is not that list.
      if (indexed && qis.length < ordered.length) {
        const order = [...qis].sort((x, y) => x - y);
        // An unbroken run: values a reader writes as a list are consecutive.
        if (order.some((q, i) => i > 0 && q !== order[i - 1] + 1)) continue;
        // ...and no OTHER value may have named a member of the group, or the
        // list is not the list it looks like. "Fuel Oil Heating for Atomizing
        // Viscosity" repeats "viscosity" in its own name, so the first of its
        // two data-sheet readings matched the siblings AND the target
        // viscosity -- a different hit set, which left the second reading
        // alone as a one-item "list" and put it in the first box
        // (2026-11-24). The exact-count branch needs no such test: it already
        // accounts for every sibling.
        const inGroup = new Set(keys);
        let stray = false;
        for (const [other, hits2] of rowsFor) {
          if (qis.includes(other) || suppressed.has(other)) continue;
          if ((wholeByQi.get(other) || hits2 || []).some((k) => inGroup.has(k))) { stray = true; break; }
        }
        if (stray) continue;
      }
      if (ordered.some((k) => k in filled)) continue;
      qis.sort((x, y) => x - y);
      let ok = true;
      const pending = [];
      for (let i = 0; i < qis.length; i += 1) {
        const row = rows.find((r) => r.d === ordered[i]);
        const v = valueFor(quantities[qis[i]], row, text, labelWords);
        if (v === null) { ok = false; break; }
        pending.push([ordered[i], v, qis[i]]);
      }
      if (!ok) continue;
      for (const [key, v, qi] of pending) {
        filled[key] = v;
        suppressed.add(qi); claimed.add(qi);
        rowsFor.set(qi, [key]);
      }
    }
  }

  // A fragment that named TWO fields is ambiguous, and it stays ambiguous.
  // Burning it here is the point: without this, "slope 2 in per ft" -- where
  // "slope" names both the Slope field and its Slope-units select -- falls
  // through Phase A's veto into Phase B, which matches the bare `in` against
  // the tile's Pipe OD field and writes a 2 into it. A weaker rule must never
  // get to re-home a fragment a stronger rule already refused.
  const burned = new Set(suppressed);
  for (const [qi, hits] of rowsFor) if (hits.length > 1) burned.add(qi);
  // "8 ft tall" on a tile with no height is not this tile's spacing or length
  // either: a number its own words describe as a dimension the tile does not
  // take goes nowhere, rather than to whichever field its unit fits.
  // Only where the tile names its dimensions in these words at all: a stair's
  // "Total rise" is not refused a "9 ft high" just because no label says height.
  const namesDimensions = numberRows.some((r) => [...termsByRow.get(r.d)].some((t) => DIMENSION_WORDS.has(t)));
  for (const [qi, b] of backOf) if (b.dimension && b.keys.length !== 1 && namesDimensions) burned.add(qi);

  // A field wanted twice, once by the words AFTER a number ("8 ft apart") and
  // once by the words before another ("fence posts for 150 ft"), goes to the
  // value-then-name reading, which names its own number; the other number is
  // left for the later phases (2026-11-23: the tie dropped both).
  for (const [key, qis] of proposals) {
    if (qis.length < 2) continue;
    const back = qis.filter((qi) => backOf.has(qi) && !backOf.get(qi).count);
    if (back.length !== 1) continue;
    for (const qi of qis) if (qi !== back[0]) rowsFor.set(qi, (rowsFor.get(qi) || []).filter((k) => k !== key));
    proposals.set(key, back);
  }

  // Resolve only the unambiguous pairs: one field wanted by one fragment, and
  // that fragment wanting only that field. Everything else is dropped.
  for (const [qi, hits] of rowsFor) {
    if (hits.length !== 1) continue;                       // fragment claimed twice
    const key = hits[0];
    if ((proposals.get(key) || []).length !== 1) continue; // field wanted twice
    const row = numberRows.find((r) => r.d === key);
    if (!row) continue;                                   // a select won the name
    const value = backOf.has(qi) && backOf.get(qi).count ? String(quantities[qi].value) : valueFor(quantities[qi], row, text, labelWords);
    if (value === null) continue;
    filled[key] = value;
    claimed.add(qi);
  }

  // --- Phase B0: a size a dropdown holds -----------------------------------
  // A select whose options are all numbers is a list of VALUES -- pipe-volume's
  // nominal size ("1", "2", "4"), lumber spans' span table, a gauge list. Phase
  // C will not touch those without the field's own name beside the number,
  // which is right for a bare "40", and wrong for the way people actually
  // write: "pipe volume 4 in 50 ft" left the size sitting on its first option
  // and the tile answered 2.24 gal for a 1" pipe -- an answer to a question
  // nobody asked, with nothing on screen saying the 4 had been dropped.
  //
  // So a number that CARRIES A UNIT may fill one, under the same one-and-only
  // rule the rest of this file uses: the quantity is still unclaimed, exactly
  // one option equals it, and exactly one such select on the tile can take it.
  // A bare number never qualifies -- the unit is the corroboration.
  //
  // It runs BEFORE the unit-agreement fallback, and only for a quantity no
  // number field claims EXACTLY. That ordering is the whole point: on
  // `pipe-volume` the only field that accepts a length is Length (ft), so the
  // fallback read "4 in" as a pipe 0.33 ft long, wrote 4 inches into it, and
  // then had nothing left to put the reader's real 50 ft into. A field
  // measured in the unit the reader wrote still wins -- "50 ft" into Length
  // (ft) -- so this only takes the leftovers a same-family guess would have
  // mangled.
  const numericSelects = selectRows.filter(
    (r) => !(r.d in filled) && r.o.length > 1 && r.o.every((o) => /^[\d.]+$/.test(String(o).trim())),
  );
  if (numericSelects.length) {
    quantities.forEach((qty, qi) => {
      if (claimed.has(qi) || burned.has(qi)) return;
      const qtyUnit = canonicalUnit(rawUnitOf(qty, text));
      if (!qtyUnit) {
        // ...except one written right before an option word of another of the
        // tile's dropdowns: "3/4 pex", "2 pvc" is a size of that pipe
        // (2026-11-23). It fills the one numeric dropdown holding that value.
        const raw = rawUnitOf(qty, text);
        if (!raw || !selectRows.some((r) => !numericSelects.includes(r) && r.o.some((o) => String(o).toLowerCase() === raw))) return;
        const takers = numericSelects.filter((r) => !(r.d in filled) && r.o.filter((o) => Number(o) === Number(qty.value)).length === 1);
        if (takers.length !== 1) return;
        filled[takers[0].d] = String(takers[0].o.find((o) => Number(o) === Number(qty.value)));
        optionSized.add(takers[0].d);
        claimed.add(qi);
        return;
      }
      // A number field measured in exactly this unit is the better home.
      if (numberRows.some((r) => !(r.d in filled) && rowUnit(r) === qtyUnit)) return;
      // The unit corroborates that the number means something. It does not
      // corroborate that it means something HERE, and this phase never asked.
      // `wire size for a 50 amp circuit 90 feet away` put 90 into the
      // Insulation rating select, whose options are 60 / 75 / 90 -- because the
      // value matched an option and the reader had written a unit, any unit.
      // 90 C is a real rating, so nothing downstream looks wrong.
      //
      // A tile that measures nothing in this dimension has no home for the
      // quantity at all. pipe-volume does -- its Length is in feet, so a pipe
      // size in inches is a length among lengths and the case this phase was
      // written for still fills. wire-ampacity measures amps, degrees and
      // counts, and a distance in feet belongs to none of them.
      // A dropdown whose own label names the unit's quantity -- "Horsepower"
      // for 5 hp, "Voltage" for 230 v -- is corroborated by the unit itself,
      // though no field on the tile declares one: motor-fla read "a 5 hp motor
      // 230v single phase" as phase only until 2026-11-16.
      const unitWords = UNIT_QUANTITY_WORDS[qtyUnit];
      if (unitWords) {
        const named = numericSelects.filter((r) => !(r.d in filled) && [...termsByRow.get(r.d)].some((t) => unitWords.includes(t)) &&
          r.o.filter((o) => Number(o) === Number(qty.value)).length === 1);
        if (named.length === 1) {
          filled[named[0].d] = String(named[0].o.find((o) => Number(o) === Number(qty.value)));
          claimed.add(qi);
          return;
        }
      }
      if (!rows.some((r) => rowUnit(r) && unitsCompatible(qtyUnit, rowUnit(r)))) return;
      const takers = [];
      for (const row of numericSelects) {
        if (row.d in filled) continue;
        const opts = row.o.filter((o) => Number(o) === Number(qty.value));
        if (opts.length === 1) takers.push({ row, opt: String(opts[0]) });
      }
      if (takers.length !== 1) return;
      filled[takers[0].row.d] = takers[0].opt;
      claimed.add(qi);
    });
  }

  // --- Phase B: unit agreement --------------------------------------------
  // For what is left, fall back to spec-v591's proven rule: a quantity fills a
  // field when EXACTLY ONE unfilled field can accept its unit. A unitless
  // number never reaches here -- it would match everything.
  quantities.forEach((qty, qi) => {
    if (claimed.has(qi) || burned.has(qi) || qty.lumber) return;
    const qtyUnit = canonicalUnit(rawUnitOf(qty, text));
    if (!qtyUnit) return;
    const compatible = numberRows.filter(
      (r) => !(r.d in filled) && rowUnit(r) && unitsCompatible(qtyUnit, rowUnit(r)),
    );
    // An EXACT unit match is strictly better corroborated than a same-family
    // one, so it breaks what would otherwise be a tie. "3 in" against a tile
    // holding both a depth in inches and a width in feet is not genuinely
    // ambiguous: the reader wrote inches. Only when no field matches the unit
    // exactly do same-family fields compete, and then one must win alone.
    const exact = compatible.filter((r) => sameUnit(rowUnit(r), qtyUnit));
    let candidates = exact.length ? exact : compatible;
    // The noun right after the number names one of them: "a 6000 lb trailer"
    // is the trailer's weight among several weights (2026-12-08).
    if (candidates.length > 1) {
      const nw = text.slice(qty.end).toLowerCase().match(/^\s+([a-z]{4,})\b/);
      if (nw && !TERM_STOPWORDS.has(nw[1])) {
        const named = candidates.filter((r) => termsByRow.get(r.d).has(nw[1]) || termsByRow.get(r.d).has(nw[1].replace(/s$/, "")));
        if (named.length === 1) candidates = named;
      }
    }
    // An unnamed area beside several area fields is the floor's, when exactly
    // one field says floor and the question names no other surface: "tons of
    // ac for 2000 square feet" left Manual J's floor area empty (2026-12-08).
    if (candidates.length > 1 && unitFamily(qtyUnit) === "area" &&
        !/\b(walls?|ceilings?|windows?|glass|glazing|roofs?|doors?)\b/i.test(text)) {
      const floor = candidates.filter((r) => termsByRow.get(r.d).has("floor"));
      if (floor.length === 1) candidates = floor;
    }
    // A total beside per-item or per-period amounts: "$5,000 at 5% for 10
    // years" is the starting amount, not the monthly addition, and "500 square
    // feet" is the area, not the coverage per batt, when nothing beside the
    // number says it is a rate (2026-12-08: both were left unread).
    const RATE = qtyUnit === "usd" ? /\b(monthly|weekly|annual|yearly|per\s+(?:month|week|year|period|payment)|each\s+(?:month|year|period)|payment)\b/i
      : unitFamily(qtyUnit) === "area" ? /\b(per|coverage)\b/i : null;
    if (candidates.length > 1 && RATE &&
        !/^\s*(?:(?:a|an|per|each|every)\s+[a-z]|\/|(?:monthly|weekly|yearly|annually|apiece|each)\b)/i.test(text.slice(qty.end))) {
      const lump = candidates.filter((r) => !RATE.test(r.l || ""));
      if (lump.length === 1 && lump.length < candidates.length) candidates = lump;
    }
    // A comparison, alternative or resupply box is never the one an unnamed
    // number means beside a plain one: "fill a 1000 gallon tank at 10 gpm"
    // is the flow, not the resupply (2026-12-08).
    const ASIDE = /\b(resupply|alternat\w*|comparison|compare)\b/i;
    if (candidates.length > 1 && !ASIDE.test(text)) {
      const plain = candidates.filter((r) => !ASIDE.test(r.l || ""));
      // Only a required box over optional asides.
      if (plain.length === 1 && plain[0].r === 1 && candidates.every((r) => r === plain[0] || r.r !== 1)) candidates = plain;
    }
    // A motor's or surge box is never the one an unnamed load means beside
    // the total: "an inverter to run a 1000 watt microwave" is the running
    // load, not the largest motor's starting watts (2026-12-08).
    const SURGE = /\b(largest|starting|surge|motor|inrush|locked)\b/i;
    if (candidates.length > 1 && /^(w|kw|hp|va|kva)$/.test(qtyUnit) && !SURGE.test(text)) {
      const total = candidates.filter((r) => !SURGE.test(r.l || ""));
      if (total.length === 1 && total[0].r === 1) candidates = total;
    }
    // Among boxes measured the same way, the one the tile cannot answer
    // without is what a LONE figure means; the rest refine an answer it can
    // already give. "The superheat at 118 psig and 55 degrees" left the line
    // temperature empty, because three optional degF boxes sat beside it and
    // the four-way tie filled none of them (2026-12-08). The test is the
    // door's own, so a field query-fill reads is a field the door asks for.
    //
    // Only for a lone figure. Two figures in one unit are a PAIR -- a suction
    // and a discharge, an indoor and an outdoor, a start and a target -- and
    // they must be matched in the order they were written. Preferring the
    // required box would hand it the first figure and leave the second in the
    // wrong box: that swapped 111 values across the corpus when this rule
    // first ran without the guard.
    // Every other figure in the unit counts, claimed or not. A question that
    // named two percentages had one of them taken by an earlier pass without
    // filling its box, so an "only" figure that was nothing of the kind took
    // the required box and the named value was dropped.
    if (candidates.length > 1) {
      const alsoFits = quantities.some((other, oi) => oi !== qi &&
        unitsCompatible(canonicalUnit(rawUnitOf(other, text)) || "", qtyUnit));
      if (!alsoFits) {
        const needed = candidates.filter((r) => (r.n !== undefined ? r.n === 1 : r.r === 1));
        if (needed.length === 1) candidates = needed;
      }
    }
    // A log's or tree's one diameter is its butt: "a 24 inch oak" is measured
    // at the trunk, not at the top of the piece. Left unread, the question
    // went to a root ball's weight (2026-12-15). Only a butt-and-top pair and
    // only a lone figure in that unit.
    if (candidates.length === 2 && candidates.some((r) => /\bbutt\b/i.test(r.l || "")) && candidates.some((r) => /\btop\b/i.test(r.l || "")) &&
        !quantities.some((other, oi) => oi !== qi && canonicalUnit(rawUnitOf(other, text)) === qtyUnit)) {
      candidates = candidates.filter((r) => /\bbutt\b/i.test(r.l || ""));
    }
    if (candidates.length !== 1) return;
    // A box measured "per" something holds a share, not a whole: "2000 sq ft
    // lawn" is not the area per sprinkler head (2026-12-08). Not when the word
    // after the number names some other thing and per, each or every is unsaid.
    {
      const nw = text.slice(qty.end).toLowerCase().match(/^\s+([a-z]{3,})\b/);
      const t = termsByRow.get(candidates[0].d);
      if (/\bper\b/i.test(candidates[0].l || "") && !/\b(per|each|every|apiece)\b|\//i.test(text) && nw &&
          !TERM_STOPWORDS.has(nw[1]) && canonicalUnit(nw[1]) === null && !t.has(nw[1]) && !t.has(nw[1].replace(/s$/, ""))) return;
    }
    // A conversion is the weakest fill there is, so the words right beside the
    // number may veto it: "40 ft wall" is not a mortar joint and "span 12 ft"
    // is not a tributary width (2026-11-16). A neighbouring content word that
    // is not a term of the target field means the number is something else.
    // Even an exact unit: "11 hour driving" is driving time, which a "Weekly
    // on-duty already used (hr)" field does not hold (2026-11-23). Only an
    // activity word (-ing) right after the number, and only when the field
    // does not name it.
    // ...and "150 lb nitrogen" names the nitrogen field: when the word right
    // after the number is another field's term and not this one's, the unit
    // alone does not make it this field (2026-11-23: it became a bag weight).
    {
      const nxt = text.slice(qty.end).toLowerCase().match(/^\s+([a-z]{4,})\b/);
      const own = termsByRow.get(candidates[0].d);
      // Only where that field's key carries this unit ("n_lb_per_1000" for
      // "150 lb"): "310 lb worker" names a head count, which holds no pounds.
      if (nxt && !own.has(nxt[1]) && !own.has(nxt[1].replace(/s$/, "")) &&
          numberRows.some((r) => r.d !== candidates[0].d && termsByRow.get(r.d).has(nxt[1]) &&
            r.d.toLowerCase().split("_").includes(qtyUnit))) return;
    }
    {
      const act = text.slice(qty.end).toLowerCase().match(/^\s+([a-z]{3,}ing)\b/);
      const t = termsByRow.get(candidates[0].d);
      // ...not for an electrical rating: "12 volts running a 300 watt load" is
      // still the system voltage; the verb is what the circuit does (2026-12-13).
      const electrical = ["voltage", "current", "power", "apparentpower"].includes(unitFamily(qtyUnit));
      // ...nor the name of the next figure's box in another unit: "240 gpm
      // entering 54 f" is the flow, and "entering" names the temperature
      // (2026-12-15: the flow went unread).
      const nextName = act && numberRows.some((r) => r !== candidates[0] && termsByRow.get(r.d).has(act[1]) && rowUnit(r) && !unitsCompatible(qtyUnit, rowUnit(r)));
      if (act && !electrical && !nextName && !t.has(act[1]) && !TERM_STOPWORDS.has(act[1]) && !String(candidates[0].l || "").toLowerCase().includes(act[1].slice(0, -3))) return;
    }
    if (!sameUnit(rowUnit(candidates[0]), qtyUnit)) {
      const before = text.slice(0, qty.index).toLowerCase().match(/([a-z]{3,})[^a-z0-9]*$/);
      const after = text.slice(qty.end).toLowerCase().match(/^[^a-z0-9]*([a-z]{3,})/);
      const t = termsByRow.get(candidates[0].d);
      // A question's own words name nothing: "how much does 1 cu ft of water
      // weigh" was vetoed on "does" (2026-12-08).
      // ...nor does another dropdown's option: "10 kw single phase" (2026-12-08).
      const foreign = (w) => w && !TERM_STOPWORDS.has(w) && !NON_UNIT_WORDS.has(w) && !ASKING.has(w) && !optionWordsInText.has(w) && canonicalUnit(w) === null &&
        !t.has(w) && !t.has(w.replace(/s$/, ""));
      if (foreign(before && before[1]) || foreign(after && after[1])) return;
      // A conversion yields to a figure already written in the box's own unit:
      // "100 feet of 2 inch pipe" became a 1,200 in diameter while the 2 inch
      // went unread (2026-12-12).
      if (quantities.some((o, oi) => oi !== qi && !claimed.has(oi) && sameUnit(rowUnit(candidates[0]), canonicalUnit(rawUnitOf(o, text)) || ""))) return;
      // Feet into an inch diameter or thickness box needs that measure said:
      // "a pump for 10 gpm at 50 feet" is a head, not a 600 in pipe (2026-12-08).
      if (rowUnit(candidates[0]) === "in" && qtyUnit === "ft" && /\b(diameter|thickness|bore)\b/i.test(candidates[0].l || "") &&
          !/\b(diameter|dia|across|round|pipe|thick|bore|wide)\b/i.test(text)) return;
      // A whole volume is not one bag's yield: "40 lb bags for 1 cubic yard"
      // put 27 ft3 in the yield per bag (2026-12-08).
      if (/\byield\b/i.test(candidates[0].l || "") && !/\byields?\b/i.test(text)) return;
    }
    const value = valueFor(qty, candidates[0], text, labelWords);
    if (value === null) return;
    filled[candidates[0].d] = value;
    if (!sameUnit(rowUnit(candidates[0]), qtyUnit)) converted.add(candidates[0].d);
    claimed.add(qi);
  });

  // --- Phase B2: a single-letter unit the reader typed with a space ---------
  //
  // `extractQuantities` takes a one-letter unit GLUED only -- "120V" is volts,
  // "120 v" is a bare number -- so an article ("a 50 amp circuit") and a
  // dimension separator ("20 x 30") can never read as units. Right rule, right
  // place: that function cannot see the tile. Its cost, measured 2026-09-02:
  // `ohms law 120 v, 10 a` filled NOTHING, the phrasing the home page's own
  // example chip advertised.
  //
  // Here there IS tile context. The letter is read back out of the reader's
  // text and fills only when it canonicalizes to a real unit AND exactly one
  // unfilled field declares that unit EXACTLY -- no same-family widening, since
  // the evidence is one character. `x` is not a unit, so "20 x 30" is
  // untouched; "50 amp" is three letters and Phase B already had it.
  const spacedLetterUnit = (qty) => {
    if (qty.unit || typeof qty.index !== "number") return null;
    const after = String(text).slice(qty.index).match(/^[\d.,/]+ ([a-z])(?![a-z0-9])/);
    return after ? canonicalUnit(after[1]) : null;
  };
  quantities.forEach((qty, qi) => {
    if (claimed.has(qi) || burned.has(qi)) return;
    const qtyUnit = spacedLetterUnit(qty);       // null when Phase B already had a real unit
    if (!qtyUnit) return;
    const exact = numberRows.filter((r) => !(r.d in filled) && rowUnit(r) === qtyUnit);
    if (exact.length !== 1) return;
    // Symmetric to the field test, and the fixture that caught it: "120 v 10 v"
    // on Ohm's Law is two candidate VALUES for one volts field, which is as
    // ambiguous as two fields for one value. One field and one value, or
    // nothing.
    const rivals = quantities.filter((other, oi) =>
      oi !== qi && !claimed.has(oi) && !burned.has(oi) && spacedLetterUnit(other) === qtyUnit);
    if (rivals.length) return;
    filled[exact[0].d] = String(qty.value);
    claimed.add(qi);
  });

  // --- Phase C: selects ----------------------------------------------------
  // A word-valued option matches on its own. A numeric or single-character
  // option needs the field's own name beside it, because a bare "40" is a
  // schedule, a percentage, and an ampacity all at once.
  const optionClaims = new Map();  // matched token -> [row key]
  const perRow = new Map();        // row key -> chosen option
  // A grouped number is one number: "1,250 ft" offered the AWG option "1" (and a
  // kcmil "250") as a second reading beside "12 awg", so the gauge filled neither
  // way until 2026-11-15. Options are searched with the thousands commas closed up.
  const optText = text.replace(/(^|[^\d.,])(\d{1,3}(?:,\d{3})+)(?![\d,])/g, (m, pre, n) => pre + n.replace(/,/g, ""));
  // The strongest evidence a dropdown can have, and the number path's own rule:
  // the field's WHOLE LABEL written as a phrase immediately before one of its
  // options. "Refrigerant A R-410A, Refrigerant B R-32" filled NEITHER, because
  // both fields offer both refrigerants and both options are written, so each
  // read two ways and burned (2026-11-24). Two words at least, so a one-word
  // label cannot claim an option it merely sits near.
  {
    const flat = (t) => String(t).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(" ");
    const said = " " + flat(optText) + " ";
    for (const row of selectRows) {
      if (row.d in filled) continue;
      const lab = flat(row.l);
      if (lab.split(" ").length < 2) continue;
      // Longest option first: one option's words can open another's. The
      // trowel offers `quarter` and `quarter_three_eighths`, which flattens to
      // "quarter three eighths", so the short one matched as its prefix and
      // filled a 1/4 in notch where the reader wrote 1/4 x 3/8 (2026-11-24).
      const byLength = [...row.o].sort((x, y) => flat(y).length - flat(x).length);
      for (const opt of byLength) {
        const tok = flat(opt);
        if (!tok) continue;
        if (said.includes(" " + lab + " " + tok + " ")) { filled[row.d] = String(opt); break; }
      }
    }
  }

  // A multi-word option whose every word the question wrote outranks a
  // shorter option it contains: "installed ducts inside conditioned space"
  // filled `installed`, not `installed-inside`; "plain and ground" filled
  // `plain`; "double braided nylon" filled `nylon` -- a different leakage
  // allowance, spring end and rope rating (2026-12-12). Words only (an option
  // with a digit is left to the literal pass); a stem may be inflected
  // ("braid" / "braided"); the option with the most words wins, a tie fills
  // nothing, and two fields claiming the same option fill neither.
  {
    const qWords = optText.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    const has = (w) => qWords.some((q) => q === w || (w.length >= 4 && q.startsWith(w) && q.length - w.length <= 3));
    const picks = new Map();
    for (const row of selectRows) {
      if (row.d in filled) continue;
      const full = row.o.map((o) => ({ o: String(o), w: String(o).toLowerCase().split(/[-_ ]+/).filter(Boolean) }))
        .filter((x) => x.w.length >= 2 && x.w.every((w) => /^[a-z]+$/.test(w)) && x.w.every(has));
      if (!full.length) continue;
      const most = Math.max(...full.map((x) => x.w.length));
      const top = full.filter((x) => x.w.length === most);
      if (top.length !== 1) continue;
      // It outranks only options it contains: an unrelated option also
      // written ("proximity" beside "pass-over") leaves it to the literal pass.
      const rival = row.o.some((o) => {
        const w = String(o).toLowerCase().split(/[-_ ]+/).filter(Boolean);
        return String(o) !== top[0].o && w.length && w.every(has) && !w.every((x) => top[0].w.includes(x));
      });
      if (!rival) picks.set(row.d, top[0].o);
    }
    const claimed = new Map();
    for (const v of picks.values()) claimed.set(v, (claimed.get(v) || 0) + 1);
    for (const [k, v] of picks) if (claimed.get(v) === 1) filled[k] = v;
  }

  for (const row of selectRows) {
    if (row.d in filled) continue;
    const terms = termsByRow.get(row.d);
    const nameNear = [...terms].some((t) => text.includes(t));
    // Where each option is written, so a shorter option read inside a longer
    // one is not a second reading: the "4" of "4/0" left an AWG dropdown with
    // two matches and the gauge on its default (2026-12-14).
    const spans = row.o.flatMap((o) => {
      const tok = String(o).toLowerCase().trim();
      if (!tok) return [];
      const esc = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return [...optText.matchAll(new RegExp(`(^|[^a-z0-9])${esc}(?=[^a-z0-9]|$)`, "g"))].map((m) => ({ s: m.index + m[1].length, n: tok.length }));
    });
    const inLonger = (pos, len) => spans.some((w) => w.n > len && w.s <= pos && pos + len <= w.s + w.n);
    const matches = [];
    for (const opt of row.o) {
      const token = String(opt).toLowerCase().trim();
      if (!token) continue;
      const needsName = token.length < 3 || /^[\d.]+$/.test(token);
      // "Cv 20" is the Cv box's value, not "solve for Cv".
      if (valueNamed.has(token) && new RegExp(`\\b${token}\\s+\\d`).test(optText)) continue;
      // One number, one box: a numeric option is not a second reading of a
      // number a field already took. "20 ft wall" filled the wall length AND
      // the 20 ft plate stock, named by "length" from the wall's own label
      // (2026-12-12).
      if (/^[\d.]+$/.test(token)) {
        const written = (optText.match(new RegExp(`(^|[^\\d.])${token.replace(/\./g, "\\.")}(?![\\d.])`, "g")) || []).length;
        if (Object.values(filled).filter((v) => String(v) === token).length >= written) continue;
      }
      // A hyphen in an option is also written as a space: "hazen williams" is
      // the option hazen-williams (2026-11-23). An underscore too ("natural
      // gas"), unless the spaced phrase is the tile's own wording: end_chill
      // and drag_chill sit in the label "End chill, or a drag chill", and
      // reading them there picked both.
      const spaced = token.replace(/_/g, " ");
      const ownWords = /_/.test(token) && (rows.some((r) => String(r.l || "").toLowerCase().includes(spaced)) || String((opts && opts.name) || "").toLowerCase().includes(spaced));
      const re = new RegExp(`(^|[^a-z0-9])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/-/g, "[- ]").replace(/_/g, ownWords ? "_" : "[_ ]")}([^a-z0-9]|$)`, "g");
      // An option written as the unit of a number that a field measured in that
      // unit can hold is that number's unit, not this select's choice: tank-mix
      // read "300 gal" (the tank) as Product unit = gal (2026-11-16).
      const asUnit = canonicalUnit(token);
      const ownsUnit = asUnit && numberRows.some((r) => rowUnit(r) && unitsCompatible(asUnit, rowUnit(r)));
      let at = -1;
      for (const m of optText.matchAll(re)) {
        const pos = m.index + m[1].length;
        if (ownsUnit && /\d\s*$/.test(optText.slice(0, pos))) continue;
        if (inLonger(pos, token.length)) continue;
        // The article is not option A: "a 10 ft trench in type c soil" read
        // both A and C and chose neither (2026-12-12).
        if (token === "a" && !/\b(?:type|class|exposure|category|zone|group|grade|soil|risk|seismic|site|occupancy)\s*$/i.test(optText.slice(0, pos))) continue;
        at = pos;
        break;
      }
      if (at < 0) continue;
      if (needsName && !nameNear) continue;
      if (isNegated(optText, at)) continue;
      // An option word sitting INSIDE another field's label is that label's
      // word, not this select's choice -- the same reasoning as `ownsUnit`.
      // `steam_basis` offers "pressure" beside a field labelled "Steam
      // specific volume at pressure", so naming the volume set the MODE and
      // five steam tiles then demanded a pressure the question never carried.
      // Narrow: the two words before the match must belong to that sibling's
      // label too, and not to this row's own, so "steam basis pressure" still
      // selects the mode. See query-fill-extra-fills.test.js.
      {
        const before = optText.slice(0, at).toLowerCase().match(/([a-z]+)[^a-z]+([a-z]+)[^a-z]*$/);
        if (before) {
          const own = String(row.l || "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
          const quoted = rows.some((r) => {
            if (r.d === row.d) return false;
            const w = String(r.l || "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
            return w.includes(token) && w.includes(before[1]) && w.includes(before[2]) &&
              !(own.includes(before[1]) && own.includes(before[2]));
          });
          if (quoted) continue;
        }
      }
      matches.push(String(opt));
    }
    if (matches.length !== 1) continue;   // two readings of one field: neither
    perRow.set(row.d, matches[0]);
    const key = matches[0].toLowerCase();
    if (!optionClaims.has(key)) optionClaims.set(key, []);
    optionClaims.get(key).push(row.d);
  }
  for (const [key, choice] of perRow) {
    // One token claimed by two fields fills neither.
    if ((optionClaims.get(choice.toLowerCase()) || []).length !== 1) continue;
    filled[key] = choice;
    // A numeric option it took is a number read: "#4 copper" filled the AWG
    // dropdown with 4, yet the 4 stayed unread, so the door ranked a tile
    // that could not take the size alongside the one that took it, and
    // answered the smallest passing size instead (2026-12-14). Only when
    // exactly one unread number is that value.
    if (/^\d+(?:\.\d+)?$/.test(choice)) {
      const same = quantities.map((q, i) => i).filter((i) => !claimed.has(i) && !suppressed.has(i) && String(quantities[i].value) === choice);
      if (same.length === 1) claimed.add(same[0]);
    }
  }

  // --- A mode dropdown named by what the question asks for -----------------
  // Options written "size-for-flow", "velocity-from-flow" lead with what the
  // mode computes. When exactly one option's leading word (4+ letters) is a
  // word of the question, that is the mode: "pipe size for 10 gpm" asks for
  // the size (2026-11-16).
  for (const r of selectRows) {
    if (r.d in filled || !/\bmode\b/i.test(r.l + " " + r.d)) continue;
    const words = new Set(text.split(/[^a-z]+/));
    const hits = r.o.filter((o) => {
      const lead = String(o).toLowerCase().split(/[-_ ]+/)[0];
      return lead.length >= 4 && /[-_]/.test(String(o)) && words.has(lead);
    });
    // "max-flow-for-velocity" leads with "max": a question asking for a most
    // or a how-much of its quantity ("how much water does a 3/4 inch pipe
    // flow", "max gpm for 1 inch pex") picks it (2026-12-08).
    const most = /\b(max|maximum|most|how much|how many)\b/.test(text) && r.o.filter((o) => {
      const [lead, what] = String(o).toLowerCase().split(/[-_ ]+/);
      return /^(max|maximum)$/.test(lead) && (words.has(what) || (what === "flow" && /\b(gpm|water|gallons?\s+(?:per|an?)\s+minute)\b/.test(text)));
    });
    if (hits.length === 1) filled[r.d] = String(hits[0]);
    else if (!hits.length && most && most.length === 1) filled[r.d] = String(most[0]);
  }

  // --- A "solve for" dropdown names the unknown ----------------------------
  // When its options name the tile's quantities and the question gives values
  // for all of them but one, that one is the unknown, whatever word the
  // question happened to use: "horsepower from torque 400 ft-lb at 5000 rpm"
  // chose "torque" (the word) and asked to solve for a torque it was handed
  // (2026-11-16).
  for (const r of selectRows) {
    if (!/\b(solve|find|unknown|calculate)\b/i.test(r.l)) continue;
    const map = r.o.map((o) => [o, numberRows.find((n) => n.d === o || n.d.startsWith(o + "_") || termsByRow.get(n.d).has(String(o).toLowerCase()))]);
    if (map.some(([, n]) => !n)) continue;
    const open = map.filter(([, n]) => !(n.d in filled));
    if (open.length === 1 && map.length - open.length >= 1) filled[r.d] = String(open[0][0]);
  }

  // A size the reader names is the member asked about: "how much can a 2x10
  // hold at 12 ft span" is that 2x10, not a search for the smallest size
  // (spec-v2062's required span).
  if ("nominal_size" in filled && "required_span_ft" in filled) delete filled.required_span_ft;

  // --- The unit-select veto ------------------------------------------------
  // 22 tiles put the unit in a SELECT beside the number rather than in the
  // number's label -- drainage-invert's "Slope" with a `slope_units` of
  // in_per_ft|percent, refrigerant-charging's "Suction pressure" with
  // psig|psia. Those number fields correctly declare no unit of their own, so
  // nothing above can check one.
  //
  // That makes an unfilled unit select dangerous: "slope 2 in per ft" fills
  // slope=2 by name while the select sits on whatever it defaults to, and if
  // that default is `percent` the tile computes a slope forty times too steep
  // with no sign anything is wrong. So when a unit select is left unfilled,
  // every UNITLESS number this query filled is dropped. Fields that carry
  // their own unit are unaffected -- they were checked on the way in.
  // A select is a unit select by its KEY, and not when it picks a masonry
  // unit's kind or answers yes/no: the drinking fountain's "Bi-level unit
  // ...?" and mortar's unit_kind dropped the fountain and brick counts
  // (2026-12-13).
  const unitSelects = selectRows.filter((r) => /units?\b/i.test(r.d) && !/^unit_(?:type|kind)$/.test(r.d) &&
    !(r.o || []).some((o) => /^(?:yes|no)$/i.test(String(o))));
  if (unitSelects.some((r) => !(r.d in filled))) {
    for (const r of numberRows) {
      // ...and never a number no unit select can govern: one whose key names
      // its own fixed unit (tank-mix's spray_volume_gpa, gallons per acre
      // whatever the product-unit select says; mg/L hardness) or a pH
      // (2026-12-13: each could never fill). Counts, ratios and duty cycles
      // stay vetoed: freed, "8 injectors at 80% duty" filled 80 injectors
      // and "50:1" a ratio of 1.
      if (/_gpa$|_mgl$|^ph$/.test(r.d)) continue;
      if (!rowUnit(r) && r.d in filled) delete filled[r.d];
    }
  }

  // --- The ambiguous pair veto --------------------------------------------
  // `12/2` survives the rewrites untouched. If it is still in the text and the
  // fill leaned on it, we cannot tell a pitch from a cable spec, so nothing
  // that came from it is trustworthy.
  if (AMBIGUOUS_PAIR.test(String(query).toLowerCase()) && !/\bpitch|slope|rise|run\b/.test(text)) {
    for (const qi of claimed) {
      const q = quantities[qi];
      // A fraction with a length unit on it ("1/2 inch drill") is a measurement,
      // not a cable spec or a pitch (2026-11-23).
      if (q && /\//.test(text.slice(q.index, q.end)) && unitFamily(canonicalUnit(rawUnitOf(q, text)) || "") !== "length") {
        for (const [k, v] of Object.entries(filled)) {
          if (v === String(q.value) && !optionSized.has(k)) delete filled[k];
        }
      }
    }
  }

  quantities.forEach((qty, qi) => {
    if (!claimed.has(qi) && !suppressed.has(qi)) unmatched.push(String(qty.value) + (qty.unit ? " " + qty.unit : ""));
  });

  // The number a reader wrote straight after a field's whole label, where the
  // phases could not use it (see the label-span pass above). Only an unfilled
  // field and an unspent number, so this adds readings and overturns none.
  for (const [key, qi] of labelAdjacent) {
    if (key in filled || claimed.has(qi)) continue;
    const qty = quantities[qi];
    if (!qty || !Number.isFinite(Number(qty.value))) continue;
    // Its unit still counts: "Bore 2 ft" filled a 2 INCH bore here, raw
    // (2026-12-13). Another family, or feet into a diameter, is no reading;
    // a convertible unit converts.
    const row = rows.find((r) => r.d === key);
    const fu = row && rowUnit(row), qu = canonicalUnit(rawUnitOf(qty, text) || "");
    let v = String(qty.value);
    if (fu && qu && qu !== fu) {
      if (!unitsCompatible(qu, fu) || ((fu === "in" || fu === "mm") && /^(?:ft|yd|mi)$/.test(qu) &&
          /\b(?:diameter|bore|dia|o\.?d\.?|i\.?d\.?|pipe size|nominal size)\b/i.test(String(row.l || "") + " " + row.d.replace(/_/g, " ")) && !diameterSaid(qty, text))) continue;
      const c = convertUnit(qty.value, qu, fu);
      if (c === null) continue;
      v = String(Number(c.toPrecision(12)));
    }
    filled[key] = v;
    claimed.add(qi);
  }

  // A LABEL THAT IS A CODE: "C1", "C2", "V2", "A260", "b2".
  //
  // Label terms and query words both have their digits stripped, so each of
  // those reduces to a bare letter -- and c1 and c2 then reduce to the SAME
  // one, so no term can tell them apart. molarity-dilution, nucleic-acid-a260
  // and linear-system-2x2 recovered NOTHING from their own examples.
  //
  // The single-letter rule above is the precedent. A code is a stronger claim,
  // so it asks for more: the whole label must BE the code (not a phrase
  // containing one, so "Point 1 x" cannot fire), the code must be unique among
  // this tile's number fields, and the field must still be unfilled -- the rule
  // can only add a reading, never overturn one. Measured in
  // query-fill-code-labels.test.js, which is its ONLY guard: measure-query-fill
  // drops digit-bearing label words, so it cannot see this rule at all.
  {
    const codeOf = (l) => {
      const flat = String(l || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      if (flat.length !== 1) return null;
      return /^[a-z]{1,2}\d{1,3}$/.test(flat[0]) ? flat[0] : null;
    };
    const seen = new Map();
    for (const r of numberRows) {
      const code = codeOf(r.l);
      if (!code) continue;
      seen.set(code, (seen.get(code) || 0) + 1);
    }
    for (const r of numberRows) {
      if (r.d in filled) continue;
      const code = codeOf(r.l);
      if (!code || seen.get(code) !== 1) continue;
      // Only "=" or ":" between a code and its number, never a HYPHEN: the
      // single-letter rule allows one, and borrowing that read "b2 -1" as a
      // separator plus 1, filling +1 for a coefficient of -1.
      const re = new RegExp("(?:^|[^a-z0-9])" + code + "\\s*(?:[=:]\\s*)?(-?\\d+(?:\\.\\d+)?)", "i");
      const m = re.exec(text);
      if (m) filled[r.d] = m[1];
    }
  }

  // A checkbox by the everyday word for it (2026-12-12: "how much primer for
  // 400 sq ft" answered 0 gallons of primer with the box left off). Keyed by
  // the box's own key, and only words that mean that box and nothing else;
  // "no primer" / "without insulation" leave it off.
  for (const r of rows) {
    if (r.k !== "checkbox" || r.d in filled) continue;
    const re = CHECKBOX_WORDS[r.d];
    if (!re) continue;
    const m = re.exec(String(query));
    if (!m) continue;
    const before = String(query).slice(Math.max(0, m.index - 16), m.index);
    if (/\b(?:no|not|without|w\/o|skip|minus)\s+(?:\w+\s+)?$/i.test(before)) continue;
    // "Surcharge near trench false" states the box, the other way.
    const after = String(query).slice(m.index + m[0].length, m.index + m[0].length + 40);
    if (/^(?:\s+[a-z]+){0,4}?\s*[:=]?\s*(?:false|no|off|0(?![\d.]))\b/i.test(after)) continue;
    filled[r.d] = "true";
  }

  return {
    filled,
    converted: [...converted].filter((k) => k in filled),
    // Declaration order, so spec-v1342 can ask for the first one. NOTE this is
    // "unfilled", not "required" -- the registry carries no required flag and
    // spec-v1342 derives the real thing.
    missing: rows.filter((r) => !(r.d in filled)).map((r) => r.d),
    unmatched,
  };
}

// ---------------------------------------------------------------------------
// Shard loading.
//
// Lazy, cached per session, never at first paint. A failed fetch is a no-op:
// prefill is an enhancement and the tile's own form is always there.
const shardCache = new Map();

export async function loadFields(tileId, group) {
  const bucket = bucketFor(group, tileId);
  if (!bucket) return null;
  if (!shardCache.has(bucket)) {
    shardCache.set(bucket, (async () => {
      try {
        const r = await fetch(`data/fields/${bucket}.json`, { credentials: "omit" });
        if (!r.ok) return null;
        const text = await r.text();
        await verifyShard("fields", `${bucket}.json`, text);
        const json = JSON.parse(text);
        return json && json.tiles ? json.tiles : null;
      } catch {
        return null;
      }
    })());
  }
  const tiles = await shardCache.get(bucket);
  return tiles && tiles[tileId] ? tiles[tileId] : null;
}
