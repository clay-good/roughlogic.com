// spec-v1339: the unit vocabulary shared by the field-index build and the
// browser's query extractor.
//
// This catalog does not carry a `unit` field on its input descriptors. It
// carries the unit inside the human label, in a trailing parenthesis --
// "Length one-way (ft)", "Design pressure (psi)" -- a convention that is
// already governed (docs/unit-notation-in-labels.md) and already linted
// (scripts/check-us-defaults.mjs). 4,357 of the catalog's 7,322 field
// descriptors end in one.
//
// The trailing parenthesis is NOT always a unit, and that is the whole
// difficulty. A survey of every label in the catalog found 1,107 distinct
// trailing tokens: the head is clean units ("in" x723, "ft" x514, "lb" x156)
// and the tail is guidance addressed to the reader ("in; 0 = none",
// "1.0 NW, 0.75 LW", "psi, A307 = 36000", "leave 0 to solve"). So the rule
// here is deliberately narrow, in the direction of refusing:
//
//   1. Take the trailing parenthesis only, and only if it closes the label.
//   2. Keep the first comma- or semicolon-delimited segment. That turns
//      "ft, optional" into "ft" and "in; 0 = none" into "in", while leaving
//      "1.0 NW" as the first segment of "1.0 NW, 0.75 LW".
//   3. Accept it ONLY if that segment is a known unit token. Anything else
//      resolves to null -- no unit, rather than a guessed one.
//
// A field with no unit is not a broken field. It simply means a bare number
// in a query cannot be matched to it by unit agreement, which is the
// conservative answer.

// Canonical unit token -> every spelling that resolves to it. The left side
// is what the index stores; the right side covers both what labels write and
// what a person types into the search box ("150 feet", "12 awg", "20 amps").
const UNIT_SPELLINGS = {
  // length
  // spec-v1976: the Spanish spellings a reader types (pie, pulgada, libra...),
  // compared after diacritics are folded. Metro/metros are deliberately absent:
  // a metric length is refused, as it is in English.
  in: ["in", "inch", "inches", '"', "pulg", "pulgada", "pulgadas"],
  ft: ["ft", "foot", "feet", "'", "pie", "pies"],
  yd: ["yd", "yard", "yards"],
  mi: ["mi", "mile", "miles"],
  mm: ["mm", "millimeter", "millimeters"],
  cm: ["cm", "centimeter", "centimeters"],
  m: ["m", "meter", "meters", "metre", "metres"],
  km: ["km", "kilometer", "kilometers"],
  // area
  in2: ["in²", "in2", "in^2", "sq in", "sqin", "square inches", "square inch"],
  ft2: ["ft²", "ft2", "ft^2", "sq ft", "sqft", "square feet", "square foot"],
  yd2: ["yd²", "yd2", "yd^2", "sq yd", "sqyd", "square yards"],
  m2: ["m²", "m2", "m^2", "sq m", "sqm", "sq. m", "square meters", "square meter", "square metres", "square metre", "sq metres", "sq meters"],
  // Since 2026-11-16 (with ft^2, ft^3, lbf, h, km, Hz, TPI, psia, fl oz and the
  // dotted "in. w.c."): 80 labels wrote one of these and so declared no unit.
  acre: ["acre", "acres"],
  // second moment of area -- rare but real (in⁴ x9)
  in4: ["in⁴", "in4", "in^4"],
  // volume
  in3: ["in³", "in3", "in^3", "cu in", "cubic inches"],
  ft3: ["ft³", "ft3", "ft^3", "cu ft", "cuft", "cubic feet", "cubic foot", "cubic ft"],
  yd3: ["yd³", "yd3", "yd^3", "cu yd", "cubic yards"],
  cy: ["cy", "cubic yard", "cubic yards"],
  // Metric volume (2026-12-13): "how many cubic metres of concrete" read nothing.
  m3: ["m³", "m3", "m^3", "cu m", "cubic meters", "cubic meter", "cubic metres", "cubic metre"],
  gal: ["gal", "gallon", "gallons", "us gal", "us gallon", "us gallons", "galon", "galones"],
  l: ["l", "liter", "liters", "litre", "litres"],
  ml: ["ml", "milliliter", "milliliters"],
  floz: ["fl oz", "fl. oz", "floz", "fluid ounce", "fluid ounces"],
  // US quarts and pints (2026-12-13: "10 quarts" read nothing, or 10 gal).
  qt: ["qt", "qts", "quart", "quarts"],
  pint: ["pint", "pints"],
  // mass / force
  lb: ["lb", "lbs", "lbf", "pound", "pounds", "libra", "libras"],
  kg: ["kg", "kilogram", "kilograms"],
  g: ["g", "gram", "grams"],
  oz: ["oz", "ounce", "ounces"],
  ton: ["ton", "tons", "short ton", "short tons"],
  // A metric tonne is 1,000 kg (2,204.6 lb), not the 2,000-lb ton it was read
  // as: "5 tonnes" filled a 5-ton box, 10% light (2026-12-13).
  tonne: ["tonne", "tonnes", "metric ton", "metric tons"],
  kip: ["kip", "kips"],
  "kip-ft": ["kip-ft", "kipft"],
  "lb-ft": ["lb-ft", "ft-lb", "ftlb", "lbft"],
  // pressure / stress
  psi: ["psi", "lb/in2"],
  psig: ["psig"],
  psf: ["psf", "lb/ft2"],
  ksi: ["ksi"],
  pcf: ["pcf", "lb/ft3", "lb/ft^3", "lb/cu ft", "lb/ft³", "lb per cu ft", "lb/cubic ft", "lb per cubic ft", "lb per cubic foot", "pounds per cubic foot"],
  // Compound rates labels already state (2026-11-23). Each is its own family,
  // so they fill only a field in exactly that unit and never convert.
  lbhr: ["lbhr", "lb/hr", "lb/h", "lbs/hr", "pph"],
  btulb: ["btulb", "btu/lb"],
  inhr: ["inhr", "in/hr", "in/h"],
  lbgal: ["lbgal", "lb/gal", "ppg"],
  ft3lb: ["ft3lb", "ft^3/lb", "ft3/lb", "cu ft/lb"],
  plf: ["plf", "lb/ft"],
  klf: ["klf", "kip/ft"],
  kpa: ["kpa"],
  pa: ["pa", "pascal", "pascals"],
  ksf: ["ksf"],
  ma: ["ma", "milliamp", "milliamps"],
  ka: ["ka", "kiloamp", "kiloamps"],
  micron: ["micron", "microns"],
  mil: ["mil", "mils"],
  bar: ["bar"],
  inwc: ["inwc", "in wc", "in. wc", "iwc", "in w.c.", "in. w.c.", "in w.c", "in. w.c", "in wg", "in. wg", "in w.g.", "in. w.g.", "iwg"],
  // Inches of mercury, a pressure (2026-11-23: "(in Hg)" read as inches).
  inhg: ["inhg", "in hg", "in. hg", "\"hg"],
  // Absolute pressure is its own family: psia and psig differ by the
  // atmosphere, so neither may silently fill the other.
  psia: ["psia"],
  // temperature -- NOTE the deliberate omission of a bare "C" and "F".
  // "(C)" in this catalog is as often a coefficient (Hazen-Williams C,
  // Manning's C) as it is Celsius, so a bare letter never reads as a
  // temperature. Only the degree-marked spellings do.
  degf: ["°f", "degf", "deg f", "° f"],
  degc: ["°c", "degc", "deg c", "° c"],
  // angle
  deg: ["deg", "degree", "degrees", "°"],
  // dimensionless
  pct: ["%", "percent", "pct"],
  count: ["count", "each", "ea"],
  // money
  // A price per kWh in dollars: "Electricity rate ($/kWh)" takes "14 cents"
  // as 0.14 through the money family (2026-12-08).
  usd: ["$", "usd", "dollars", "$/kwh", "$ per kwh", "usd/kwh"],
  // A utility rate is quoted in cents (2026-11-23): "15 cents per kwh", and a
  // "$0.15" converts into it.
  cents: ["cents", "cent", "¢", "cents per kwh", "cents/kwh", "¢/kwh"],
  // Fuel economy (2026-12-13): with no unit an MPG box took whichever number
  // sat after its label, so "15 mpg 30 gallon tank" filled MPG 30, tank 15.
  mpg: ["mpg", "mi/gal", "miles per gallon"],
  // Welding shielding gas and fuel gas by the hour (2026-12-13): "25 cfh" read
  // nothing on the cylinder-runtime tile. Its own family: a gas cylinder's
  // flow is not a duct's airflow.
  cfh: ["cfh", "scfh", "cubic feet per hour", "cubic foot per hour", "ft3/hr"],
  // flow
  gpm: ["gpm", "gal/min"],
  // "gal per hour" in a label hid the unit, so "2 showers" filled a heater's
  // recovery (2026-12-13).
  gph: ["gph", "gal/hr", "gal/h", "gal per hour", "gallons per hour"],
  gpd: ["gpd", "gal/day"],
  cfm: ["cfm", "ft3/min"],
  lps: ["l/s", "lps", "liters per second", "litres per second"],
  cfs: ["cfs", "ft3/s"],
  mgd: ["mgd"],
  lpm: ["lpm", "l/min"],
  // electrical
  v: ["v", "volt", "volts", "vac", "vdc", "voltio", "voltios"],
  a: ["a", "amp", "amps", "ampere", "amperes", "amperio", "amperios"],
  w: ["w", "watt", "watts", "vatio", "vatios"],
  kw: ["kw", "kilowatt", "kilowatts"],
  kwh: ["kwh", "kilowatt-hours", "kilowatt hours", "kilowatt-hour", "kilowatt hour"],
  // Watt-hours and amp-hours (2026-12-13): "Daily load (Wh/day)" read no unit,
  // so "daily load 5 kwh" filled 5 Wh. A per-day label is that day's energy.
  wh: ["wh", "wh/day", "watt-hours", "watt hours", "watt-hour", "watt hour"],
  ah: ["ah", "amp-hours", "amp hours", "amp-hour", "amp hour", "amphours"],
  mah: ["mah", "milliamp-hours", "milliamp hours"],
  kva: ["kva"],
  va: ["va"],
  hp: ["hp", "horsepower"],
  ohm: ["ohm", "ohms"],
  awg: ["awg", "ga", "gauge", "calibre"],
  // heat
  btu: ["btu"],
  btuh: ["btu/hr", "btu/h", "btuh", "btu/hour"],
  ton_ref: ["tons refrigeration", "tons ref"],
  // rate / speed
  mph: ["mph", "mi/hr"],
  // Metric speed and airflow (2026-12-13: "50 km/h" and "100 l/s" read nothing
  // or filled as mph / cfm).
  kmh: ["km/h", "kmh", "kph", "km/hr", "kilometers per hour"],
  // Surface feet per minute is a cutting speed in ft/min (2026-11-23).
  // "feet per minute" spelled out since 2026-12-08, the counterpart of fps's
  // own "feet per second": a duct velocity is read aloud that way.
  fpm: ["fpm", "ft/min", "sfm", "sfpm", "feet per minute"],
  fps: ["fps", "ft/s", "ft/sec", "feet per second"],
  rpm: ["rpm"],
  kt: ["kt", "knot", "knots"],
  // time
  s: ["s", "sec", "secs", "second", "seconds"],
  min: ["min", "mins", "minute", "minutes"],
  hr: ["h", "hr", "hrs", "hour", "hours"],
  day: ["day", "days"],
  // Months and weeks since 2026-11-15: a loan "Term (months)" field had no unit, so
  // "360 months" could not fill it and "30 years" could not be converted into it.
  wk: ["wk", "wks", "week", "weeks"],
  mo: ["mo", "mos", "month", "months"],
  yr: ["yr", "yrs", "year", "years"],
  // concentration / level
  ppm: ["ppm", "parts per million"],
  "mg/l": ["mg/l", "mgl"],
  db: ["db", "dba", "dbа"],
  hz: ["hz", "hertz"],
  tpi: ["tpi"],
};

// Flattened lookup, built once. Spellings are compared lowercased and with
// internal whitespace collapsed.
const CANON = new Map();
for (const [canon, spellings] of Object.entries(UNIT_SPELLINGS)) {
  for (const s of spellings) CANON.set(s, canon);
}

function tidy(token) {
  return String(token || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

// Resolve one token to its canonical unit, or null when it is not a unit we
// recognize. Refusing is the correct answer for anything unlisted.
export function canonicalUnit(token) {
  const t = tidy(token);
  if (!t) return null;
  return CANON.get(t) || null;
}

// The trailing parenthetical of a label, or null. Only a parenthesis that
// closes the label counts -- "Rise (in) per foot" has a parenthetical but it
// is not a unit suffix, and reading it as one would be a guess.
function trailingParen(label) {
  const m = String(label || "").match(/\(([^()]*)\)\s*$/);
  return m ? m[1] : null;
}

// The unit a label declares, canonicalized, or null.
// A label that IS a unit word, with no parenthesis ("CFM", "AWG", "RPM").
// An allowlist, because a bare letter or symbol label is usually a variable:
// "G" is a gust factor, "Km" a Michaelis constant, "a" a coefficient, and
// "Tons" on cfm-per-ton are refrigeration tons, not 2,000 lb (2026-11-16).
const WHOLE_LABEL_UNITS = new Set(["awg", "hp", "horsepower", "cfm", "gpm", "rpm", "mph", "mpg", "hours", "years", "count"]);

export function unitFromLabel(label) {
  const inner = trailingParen(label);
  if (inner === null) {
    // A unit with a note after it: "Wind span (ft) -- half the span", "Per-cup
    // capacity (lb): holding capacity", "(lb, 0 if unknown; 1926.451(a)(2)
    // ...)". Never a single letter, which "(g)" and "(A)" make ambiguous
    // (2026-12-08: 12 boxes read no unit and took any number).
    const m = String(label || "").match(/\(([^()]*?)\)\s*(?:-{1,2}|\u2013|\u2014|:|\[)/) || String(label || "").match(/\(\s*([^(),;:]+?)\s*[,;]/);
    const head = m ? tidy(m[1].split(/[,;:]/)[0]) : "";
    if (head.length > 1 && canonicalUnit(head)) return canonicalUnit(head);
    const whole = tidy(label);
    return WHOLE_LABEL_UNITS.has(whole) ? canonicalUnit(whole) : null;
  }
  // A SUBSECTION REFERENCE is not a unit. "RV demand factor from Table
  // 551.73(A)" ends in a trailing "(A)", and canonicalUnit reads a bare "a" as
  // amps, so a demand factor would be declared in AMPS and take "20 amps".
  // "(B)", "(C)" and "(J)" are safe only because they are not spellings; the
  // file already refuses single letters elsewhere for exactly this ambiguity.
  // Keyed on the citation, not the letter: a label ending in a section number
  // is naming a code subsection (2026-12-08). "(A)" after a word still reads
  // as amps, which is what a label like "Phase current (A)" means.
  if (/^[a-z]$/i.test(inner.trim()) && /\d(?:\.\d+)*\s*$/.test(String(label).slice(0, String(label).lastIndexOf("(")))) return null;
  // "(in the unit above)" is not inches: see a-deferred-unit-is-not-a-unit.
  if (/\bunits?\s+(?:above|below)\b|\bsame\s+units?\b|\bas\s+above\b/i.test(inner)) return null;

  // Keep the first delimited segment: "ft, optional" -> "ft", and "in: cutter
  // for mill/drill" -> "in" (2026-11-23: the colon hid a machining diameter's
  // unit, and "2 inch diameter" became a 2 in chip load).
  const head = inner.split(/[,;:]/)[0];
  // "MPH (for RPM solve)": a parenthetical that is a note, not a unit, leaves
  // the lead word to say it (2026-11-23).
  const unit = canonicalUnit(head);
  if (unit) return unit;
  // "(% of ARV)", "(% APR)", "($ of basis)": the SYMBOL is the unit and the
  // words after it only say what it is a percent of, so canonicalUnit refuses
  // the segment whole. Symbols only -- a leading letter is ambiguous ("(A)",
  // "(g)") and is refused above. "per" or "/" means a rate (2026-12-09).
  const symbol = head.match(/^\s*([%$])\s+\S/);
  if (symbol && !/\bper\b|\//.test(head)) return canonicalUnit(symbol[1]);
  // "(F)" on a temperature label is degrees F. A bare letter is refused
  // elsewhere because "C" is as often Hazen-Williams C as Celsius; a label
  // about a temperature settles it (2026-11-23: 22 temperature fields had
  // no unit, so "95 f" could not fill them).
  const tidyHead = tidy(head);
  if ((tidyHead === "f" || tidyHead === "c") && /\b(temp|temperature|bulb|dew|ambient|superheat|subcool|rise|outdoor|indoor|supply|return|setpoint|design|coil|water|air)\b/i.test(labelLead(label))) {
    return tidyHead === "f" ? "degf" : "degc";
  }
  // "(in o.c.)", "(V on a 120 V base)": a unit word leading a note.
  // Not when the rest makes it a rate or a compound unit: "(in w.c. / 100 ft)"
  // is a friction rate, not inches (2026-11-23: "12 inch round" filled it).
  const first = tidyHead.split(/\s+/);
  // Only a unit followed by a connective: "in above the floor", "lb of CO2",
  // "in o.c.", "in w.c. at the unit". Not "min 2", "second number", "bar
  // diameters", "lb ft", "fl oz for gallons" (2026-11-23).
  const CONNECTIVE = /^(above|below|from|of|at|after|before|total|up|down|each|o\.?c\.?|absolute|a|the|in|on)$/;
  if (first.length > 1 && !/\/|\bper\b/.test(tidyHead)) {
    for (const n of [3, 2, 1]) {
      const u = first.length > n && canonicalUnit(first.slice(0, n).join(" "));
      if (u && (n > 1 || first[0].length > 1) && CONNECTIVE.test(first[n])) return u;
    }
  }
  const lead = tidy(labelLead(label));
  return WHOLE_LABEL_UNITS.has(lead) ? canonicalUnit(lead) : null;
}

// The label with its trailing parenthetical removed -- the human text the
// matcher derives search terms from. "Length one-way (ft)" -> "Length
// one-way". A label that is nothing BUT a parenthetical keeps its original
// text, since stripping it would leave no terms at all.
export function labelLead(label) {
  const s = String(label || "").trim();
  if (!s) return "";
  const stripped = s.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return stripped || s;
}

// ---------------------------------------------------------------------------
// spec-v1340: unit families and conversion.
//
// A number in a query can fill a field only when the two agree on what kind of
// quantity they are. `150 ft` may fill an `(in)` field; it may never fill a
// `(gpm)` one. Everything below exists to make that judgement, and to make it
// conservatively.
//
// TWO PAIRS ARE DELIBERATELY KEPT IN SEPARATE FAMILIES even though they are
// dimensionally identical, because converting them would be arithmetically
// right and semantically wrong:
//
//   air flow (cfm, cfs) vs liquid flow (gpm, gph, mgd)
//       Both are volume per time. "400 cfm" filling a "(gpm)" field would be a
//       duct airflow answering a pump question. Refuse.
//
//   real power (w, kw, hp) vs apparent power (va, kva)
//       Both are volt-amperes. They differ by power factor, which is the whole
//       point of half the electrical catalog. Refuse.
//
// Factors are "how many base units is one of this unit". Base unit is the
// first listed in each family.
const UNIT_FAMILIES = {
  length: { in: 1, ft: 12, yd: 36, mi: 63360, mil: 0.001, micron: 0.0000393700787, mm: 0.0393700787, cm: 0.393700787, m: 39.3700787, km: 39370.0787 },
  area: { in2: 1, ft2: 144, yd2: 1296, m2: 1550.0031, acre: 6272640 },
  volume: { in3: 1, ft3: 1728, yd3: 46656, cy: 46656, m3: 61023.7441, gal: 231, qt: 57.75, pint: 28.875, l: 61.0237441, ml: 0.0610237441, floz: 1.8046875 },
  mass: { lb: 1, kg: 2.20462262, g: 0.00220462262, oz: 0.0625, ton: 2000, tonne: 2204.62262, kip: 1000 },
  pressure: { psi: 1, psig: 1, psf: 0.00694444444, ksi: 1000, kpa: 0.145037738, pa: 0.000145037738, ksf: 6.94444444, bar: 14.5037738, inwc: 0.0361272893, inhg: 0.491154077 },
  moment: { "lb-ft": 1, "kip-ft": 1000 },
  angle: { deg: 1 },
  ratio: { pct: 1 },
  money: { usd: 1, cents: 0.01 },
  liquidflow: { gpm: 1, gph: 0.0166666667, gpd: 0.000694444444, mgd: 694.444444, lpm: 0.264172052 },
  airflow: { cfm: 1, cfs: 60, lps: 2.11888 },
  fueleconomy: { mpg: 1 },
  gasflow: { cfh: 1 },
  voltage: { v: 1 },
  current: { a: 1, ma: 0.001, ka: 1000 },
  power: { w: 1, kw: 1000, hp: 745.699872 },
  apparentpower: { va: 1, kva: 1000 },
  energy: { kwh: 1, wh: 0.001 },
  charge: { ah: 1, mah: 0.001 },
  resistance: { ohm: 1 },
  wiresize: { awg: 1 },
  heat: { btu: 1 },
  heatrate: { btuh: 1 },
  speed: { mph: 1, fpm: 0.0113636364, fps: 0.681818182, kt: 1.15077945, kmh: 0.621371192 },
  rotation: { rpm: 1 },
  time: { s: 1, min: 60, hr: 3600, day: 86400, wk: 604800, mo: 2629800, yr: 31557600 },
  density: { pcf: 1 },
  massflow: { lbhr: 1 },
  specificenergy: { btulb: 1 },
  intensity: { inhr: 1 },
  liquiddensity: { lbgal: 1 },
  specificvolume: { ft3lb: 1 },
  lineload: { plf: 1, klf: 1000 },
  abspressure: { psia: 1 },
  frequency: { hz: 1 },
  // in4 carried spellings but no family until 2026-12-08, so unitsCompatible
  // could never match it and 14 live moment-of-inertia fields were unreachable.
  inertia: { in4: 1 },
  threadpitch: { tpi: 1 },
  concentration: { ppm: 1, "mg/l": 1 },
  sound: { db: 1 },
  count: { count: 1 },
  // Temperature is affine, not linear, so it carries no factor table and is
  // converted by the special case in convertUnit() below.
  temperature: { degf: null, degc: null },
};

const FAMILY_OF = new Map();
for (const [family, units] of Object.entries(UNIT_FAMILIES)) {
  for (const u of Object.keys(units)) FAMILY_OF.set(u, family);
}

// The family a canonical unit belongs to, or null.
export function unitFamily(unit) {
  return FAMILY_OF.get(String(unit)) || null;
}

// Can a value in `from` legitimately fill a field measured in `to`?
export function unitsCompatible(from, to) {
  if (!from || !to) return false;
  const a = unitFamily(from);
  return Boolean(a) && a === unitFamily(to);
}

// Convert a number between two canonical units of the same family. Returns
// null when the units are not compatible -- never a guess, and never a
// silently unconverted number, which would be the more dangerous failure.
export function convertUnit(value, from, to) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (!unitsCompatible(from, to)) return null;
  if (from === to) return n;
  if (unitFamily(from) === "temperature") {
    if (from === "degf" && to === "degc") return (n - 32) * 5 / 9;
    if (from === "degc" && to === "degf") return n * 9 / 5 + 32;
    return null;
  }
  const table = UNIT_FAMILIES[unitFamily(from)];
  const f = table[from], t = table[to];
  if (!Number.isFinite(f) || !Number.isFinite(t) || t === 0) return null;
  return (n * f) / t;
}
