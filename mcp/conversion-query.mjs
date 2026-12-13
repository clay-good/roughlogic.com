// A plain unit conversion, read whole: "convert 100 psi to bar", "50 feet in
// meters", "how many square feet in an acre" (2026-12-08). The Unit Converter
// builds its From and To lists only after a category is chosen, so its schema
// carries neither and no question could fill them: every one of these came
// back NO_MATCH or NO_VALUES. parseConversion reads the value and both units
// into the converter's own keys, or returns null.
//
// Only a question that is NOTHING BUT a conversion is read: the whole text must
// match, so "how many gallons in a 10 foot round pool" is never taken for one.
// Both units must name one category, except HVAC's "btu" (per hour) and
// "tons" (of cooling) beside a power, read below.

// [category, converter key, spellings]. A spelling is matched whole.
const UNIT_WORDS = [
  ["length", "m", ["m", "meter", "meters", "metre", "metres"]],
  ["length", "cm", ["cm", "centimeter", "centimeters", "centimetre", "centimetres"]],
  ["length", "mm", ["mm", "millimeter", "millimeters", "millimetre", "millimetres"]],
  ["length", "km", ["km", "kilometer", "kilometers", "kilometre", "kilometres"]],
  ["length", "in", ["in", "inch", "inches"]],
  ["length", "ft", ["ft", "foot", "feet"]],
  ["length", "yd", ["yd", "yds", "yard", "yards"]],
  ["length", "mi", ["mi", "mile", "miles"]],
  ["area", "m^2", ["m2", "sq m", "square meter", "square meters", "square metre", "square metres"]],
  ["area", "cm^2", ["cm2", "sq cm", "square centimeter", "square centimeters"]],
  ["area", "ft^2", ["ft2", "sq ft", "sqft", "square foot", "square feet"]],
  ["area", "in^2", ["in2", "sq in", "square inch", "square inches"]],
  ["area", "yd^2", ["yd2", "sq yd", "square yard", "square yards"]],
  ["area", "acre", ["acre", "acres"]],
  ["area", "hectare", ["ha", "hectare", "hectares"]],
  ["volume", "L", ["l", "liter", "liters", "litre", "litres"]],
  ["volume", "mL", ["ml", "milliliter", "milliliters", "millilitre", "millilitres"]],
  ["volume", "m^3", ["m3", "cubic meter", "cubic meters", "cubic metre", "cubic metres"]],
  ["volume", "ft^3", ["ft3", "cu ft", "cubic foot", "cubic feet"]],
  ["volume", "yd^3", ["yd3", "cu yd", "cubic yard", "cubic yards"]],
  ["volume", "in^3", ["in3", "cu in", "cubic inch", "cubic inches"]],
  ["volume", "gal_us", ["gal", "gallon", "gallons", "us gallon", "us gallons"]],
  ["volume", "gal_uk", ["imperial gallon", "imperial gallons", "uk gallon", "uk gallons"]],
  ["volume", "qt_us", ["qt", "quart", "quarts"]],
  ["volume", "pt_us", ["pt", "pint", "pints"]],
  ["volume", "fl_oz_us", ["fl oz", "fluid ounce", "fluid ounces"]],
  ["volume", "cup_us", ["cup", "cups"]],
  ["volume", "tbsp_us", ["tbsp", "tablespoon", "tablespoons"]],
  ["volume", "tsp_us", ["tsp", "teaspoon", "teaspoons"]],
  ["mass", "kg", ["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms"]],
  ["mass", "g", ["gram", "grams"]],
  ["mass", "lb", ["lb", "lbs", "pound", "pounds"]],
  ["mass", "oz", ["oz", "ounce", "ounces"]],
  ["mass", "ton_short", ["ton", "tons", "short ton", "short tons"]],
  ["mass", "tonne_metric", ["tonne", "tonnes", "metric ton", "metric tons"]],
  ["force", "N", ["newton", "newtons"]],
  ["force", "kN", ["kn", "kilonewton", "kilonewtons"]],
  ["force", "lbf", ["lbf", "pound force", "pounds force", "pound-force", "pounds-force"]],
  ["force", "kip", ["kip", "kips"]],
  ["pressure", "Pa", ["pa", "pascal", "pascals"]],
  ["pressure", "kPa", ["kpa", "kilopascal", "kilopascals"]],
  ["pressure", "MPa", ["mpa", "megapascal", "megapascals"]],
  ["pressure", "bar", ["bar", "bars"]],
  ["pressure", "psi", ["psi", "psig"]],
  ["pressure", "atm", ["atm", "atmosphere", "atmospheres"]],
  ["pressure", "in_h2o", ["in wc", "in h2o", "inches of water", "inches of water column", "inches water column"]],
  ["pressure", "ft_h2o", ["ft h2o", "feet of water", "feet of head", "ft of head"]],
  ["pressure", "mm_hg", ["mmhg", "mm hg", "millimeters of mercury"]],
  ["pressure", "in_hg", ["inhg", "in hg", "inches of mercury"]],
  ["energy", "J", ["j", "joule", "joules"]],
  ["energy", "kJ", ["kj", "kilojoule", "kilojoules"]],
  ["energy", "kWh", ["kwh", "kilowatt hour", "kilowatt hours", "kilowatt-hour", "kilowatt-hours"]],
  ["energy", "Wh", ["wh", "watt hour", "watt hours", "watt-hour", "watt-hours"]],
  ["energy", "btu", ["btu", "btus"]],
  ["energy", "cal", ["cal", "calorie", "calories"]],
  ["energy", "kcal", ["kcal", "kilocalorie", "kilocalories"]],
  ["energy", "ft_lb", ["ft-lb", "ft lb", "foot pound", "foot pounds", "foot-pound", "foot-pounds"]],
  ["power", "W", ["w", "watt", "watts"]],
  ["power", "kW", ["kw", "kilowatt", "kilowatts"]],
  ["power", "hp", ["hp", "horsepower"]],
  ["power", "btu_h", ["btu/h", "btu/hr", "btuh", "btu per hour", "btus per hour"]],
  ["power", "ton_refrigeration", ["tons of refrigeration", "tons of cooling", "refrigeration tons", "ton of refrigeration", "ton of cooling"]],
  ["flow", "L/s", ["l/s", "liters per second", "litres per second"]],
  ["flow", "L/min", ["l/min", "lpm", "liters per minute", "litres per minute"]],
  ["flow", "m^3/h", ["m3/h", "m3/hr", "cubic meters per hour", "cubic metres per hour"]],
  ["flow", "gpm_us", ["gpm", "gallons per minute"]],
  ["flow", "cfm", ["cfm", "cubic feet per minute"]],
  ["flow", "ft^3/s", ["cfs", "cubic feet per second"]],
  ["speed", "m/s", ["m/s", "meters per second", "metres per second"]],
  ["speed", "km/h", ["km/h", "kph", "kmh", "kilometers per hour", "kilometres per hour"]],
  ["speed", "mph", ["mph", "miles per hour"]],
  ["speed", "ft/s", ["ft/s", "fps", "feet per second"]],
  ["speed", "ft/min", ["ft/min", "fpm", "feet per minute"]],
  ["speed", "knot", ["knot", "knots", "kt", "kts"]],
  ["electrical_voltage", "V", ["v", "volt", "volts"]],
  ["electrical_voltage", "mV", ["mv", "millivolt", "millivolts"]],
  ["electrical_voltage", "kV", ["kv", "kilovolt", "kilovolts"]],
  ["electrical_current", "A", ["a", "amp", "amps", "ampere", "amperes"]],
  ["electrical_current", "mA", ["ma", "milliamp", "milliamps", "milliampere", "milliamperes"]],
  ["electrical_current", "kA", ["ka", "kiloamp", "kiloamps"]],
  ["electrical_resistance", "ohm", ["ohm", "ohms"]],
  ["electrical_resistance", "kohm", ["kohm", "kohms", "kilohm", "kilohms"]],
  ["electrical_resistance", "Mohm", ["mohm", "mohms", "megohm", "megohms"]],
  ["electrical_capacitance", "F", ["farad", "farads"]],
  ["electrical_capacitance", "uF", ["uf", "µf", "mfd", "microfarad", "microfarads"]],
  ["electrical_capacitance", "nF", ["nf", "nanofarad", "nanofarads"]],
  ["electrical_capacitance", "pF", ["pf", "picofarad", "picofarads"]],
  ["temperature", "C", ["c", "celsius", "centigrade", "degrees c", "degrees celsius"]],
  ["temperature", "F", ["f", "fahrenheit", "degrees f", "degrees fahrenheit"]],
  ["temperature", "K", ["k", "kelvin", "kelvins"]],
  ["temperature", "R", ["rankine", "degrees r", "degrees rankine"]],
];

const BY_SPELLING = new Map();
for (const [category, key, spellings] of UNIT_WORDS) for (const s of spellings) BY_SPELLING.set(s, { category, key });
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const UNIT = "(" + [...BY_SPELLING.keys()].sort((a, b) => b.length - a.length).map(esc).join("|") + ")";
const NUM = "(-?\\d[\\d,]*(?:\\.\\d+)?(?:\\s*/\\s*\\d+)?|-?\\.\\d+)";
const ONE = "(a|an|one|1)";

const SHAPES = [
  // "convert 100 psi to bar", "50 feet in meters", "what is 20 c in f",
  // "how fast is 100 km/h in mph"
  { re: new RegExp(`^(?:(?:convert|change|what\\s+is|what's|whats|how\\s+(?:fast|far|long|heavy|hot|cold|big|much)\\s+is)\\s+)?${NUM}\\s*${UNIT}\\s+(?:to|in|into|as|=|equals|is\\s+how\\s+many|in\\s+terms\\s+of)\\s+${UNIT}$`), v: 1, from: 2, to: 3 },
  // "how many square feet in an acre", "how many feet are in a mile"
  { re: new RegExp(`^how\\s+many\\s+${UNIT}\\s+(?:are\\s+|is\\s+)?(?:in|per)\\s+(?:${ONE}|${NUM})\\s*${UNIT}$`), to: 1, one: 2, v: 3, from: 4 },
  // "how many feet is 50 meters"
  { re: new RegExp(`^how\\s+many\\s+${UNIT}\\s+(?:is|are|in)\\s+${NUM}\\s*${UNIT}$`), to: 1, v: 2, from: 3 },
];

function readNumber(s) {
  const t = String(s).replace(/,/g, "").replace(/\s+/g, "");
  const frac = t.match(/^(-?\d+)\/(\d+)$/);
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : NaN;
  return Number(t);
}

export function parseConversion(query) {
  const text = String(query || "").toLowerCase()
    .replace(/°\s*/g, "degrees ")
    .replace(/\bdeg(?:rees?)?\s+(?=[a-z])/g, "degrees ")
    .replace(/[?!.]+\s*$/, "")
    .replace(/\s+(?:please|pls)$/, "")
    // "a 2 ton ac" is 2 tons of cooling (2026-12-13).
    .replace(/\b(?:an?\s+)?(\d+(?:\.\d+)?)[\s-]*tons?\s+(?:ac|a\/c|air\s+conditioners?|units?|systems?|heat\s+pumps?|condensers?|mini[\s-]?splits?)\b/g, "$1 tons")
    // "a 40 yard dumpster", "a yard of mulch": a yard of material is a cubic yard.
    .replace(/\b(?:(?:an?\s+)?(\d+(?:\.\d+)?)|an?|one)[\s-]*yards?\s+(?:dumpsters?|roll[\s-]?offs?|containers?|(?:of\s+)?(?:dirt|mulch|gravel|topsoil|soil|concrete|sand|fill))\b/g, (m, n) => `${n || 1} cubic yards`)
    // "cubic feet in ..." asks how many.
    .replace(/^(cubic\s+(?:feet|foot|yards?|inches|meters)|square\s+feet|gallons|liters)\s+(?=in\s)/, "how many $1 ")
    // "pressure at the bottom of a 30 ft tank", "head pressure from a 30 ft
    // tall tank": a full tank's water column, in psi (2026-12-13).
    .replace(/^(?:how\s+much\s+|what\s+is\s+|whats\s+|what's\s+)?(?:the\s+)?(?:water\s+|head\s+|static\s+)?pressure\s+(?:at\s+the\s+bottom\s+of|from|under)\s+(?:a|an|the)\s+(\d+(?:\.\d+)?)\s*(?:feet|foot|ft|')\s+(?:tall\s+|high\s+|deep\s+)?(?:water\s+)?(?:tank|tower|column|standpipe)$/, "$1 feet of water in psi")
    // "how many litres in a 55 gallon drum": the container is its volume
    // (2026-12-13: it went to the drum's weight).
    .replace(/^(how\s+many\s+(?:liters?|litres?|quarts?|pints?|cups?|ounces|fl\s+oz|gallons?|cubic\s+(?:feet|foot|inches|meters?|metres?))\s+(?:are\s+)?in\s+)(?:an?\s+|one\s+)?(\d+(?:\.\d+)?)[\s-]*(gallons?|gal|liters?|litres?|quarts?)\s+(?:drums?|buckets?|tanks?|barrels?|jugs?|cans?|totes?|pails?|containers?|jerry\s+cans?)$/, "$1$2 $3")
    // "the head pressure of 50 feet of water" is that head in psi.
    .replace(/^(?:what\s+is\s+|whats\s+|what's\s+)?(?:the\s+)?(?:head\s+)?pressure\s+(?:of|at|from)\s+(\d+(?:\.\d+)?)\s*(?:feet|ft)\s+of\s+(?:water|head)$/, "$1 feet of water in psi")
    .replace(/\b(?:an?\s+)?(\d[\d,]*(?:\.\d+)?)\s*btus?\s+(?:ac|a\/c|air\s+conditioners?|units?|systems?|heat\s+pumps?|mini[\s-]?splits?)\b/g, "$1 btu")
    .replace(/\s+/g, " ")
    .trim();
  for (const shape of SHAPES) {
    const m = text.match(shape.re);
    if (!m) continue;
    const value = shape.one && m[shape.one] ? 1 : readNumber(m[shape.v]);
    let from = BY_SPELLING.get(m[shape.from]);
    let to = BY_SPELLING.get(m[shape.to]);
    if (!Number.isFinite(value) || !from || !to) return null;
    // HVAC shorthand, read only where the units would otherwise not meet: a
    // "btu" beside a power is btu per hour, and "tons" beside a power or a btu
    // are tons of cooling. "how many btu is 3 tons" and "convert 1500 watts to
    // btu" were NO_MATCH (2026-12-12); "tons to pounds" is still a mass.
    if (from.category !== to.category) {
      const asPower = (u, other) => (u.key === "btu" && other.category === "power" ? { category: "power", key: "btu_h" }
        : u.key === "ton_short" && (other.category === "power" || other.key === "btu") ? { category: "power", key: "ton_refrigeration" }
        // "ounces in 2 liters": an ounce beside a volume is a fluid ounce (2026-12-13).
        : u.key === "oz" && other.category === "volume" ? { category: "volume", key: "fl_oz_us" } : u);
      for (let pass = 0; pass < 2; pass++) { const f = asPower(from, to); to = asPower(to, from); from = f; }
    }
    if (from.category !== to.category || from.key === to.key) return null;
    return { category: from.category, value, from: from.key, to: to.key };
  }
  return null;
}
