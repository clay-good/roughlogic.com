// Group C: Refrigerant-circuit bench (P-T lookup, superheat/subcool,
// refrigerant comparison, line-set charge, and full charging diagnostics).
//
// spec-v89 cap-relief split: this cohesive refrigerant-circuit bench -- the
// manufacturer P-T saturation lookup, the superheat/subcool diagnostic with
// fixed-orifice and TXV target verdicts, the side-by-side refrigerant
// comparison, the line-set charge estimator, and the full suction/liquid
// charging diagnostic -- was extracted out of calc-hvac.js (which had reached
// 94.3% of its gzip cap, the tightest remaining renderer module) into this
// module. All five tiles KEEP group: "C" (a tile's group letter is independent
// of the module that holds it, the v42/v70..v88 precedent); their ids,
// citations, worked examples, dimensional annotations, and behavior are
// byte-for-byte unchanged.
//
// The cut is clean: the bench reaches nothing outside the ./ui-fields.js
// helpers it imports, the single interpolateRefrigerant primitive from
// ./pure-math.js, and the per-module _finiteGuard (copied verbatim,
// non-exported, so it adds no v14 derivation-corpus row and the helper also
// remains in calc-hvac.js for its ~30 other tiles -- no cross-module import).
// The bundled REFRIGERANTS, CHARGE_OZ_PER_FT, REFRIGERANT_OAT_PRESETS, and
// REFRIGERANT_PT_TABLES_v7 tables are read only by these five tiles, so they
// move with the bench.
//
// Each calculator exports two things:
//   - compute(inputs): pure function returning the calculator output object.
//   - example: a known test case used by the "Test with example" button and
//     by the unit tests, with the expected output.
//
// The calculator views (renderXxx) wire DOM events and use compute().
// All DOM manipulation uses textContent / createElement only.

import { interpolateRefrigerant } from "./pure-math.js";
import { aFig,
  DEBOUNCE_MS, debounce, makeNumber, makeSelect,
  makeOutputLine, attachExampleButton, fmt,
  makeStepsPanel,
  stepsFor,
} from "./ui-fields.js";

// v18 §7 contract guard: reject a non-finite numeric input. A renderer
// coerces an empty number field to 0 (Number("") === 0), so a NaN or
// Infinity reaching a solver is genuinely unusable (a pasted 1e999, a
// degenerate computed slot); per the spec-v18 §2 output contract the
// solver returns {error} rather than leaking a non-finite output field.
// Generic over the input object, so it needs no per-tile slot list, and
// it inspects only own numeric values (strings/arrays/null pass through).
// Non-exported, so it adds no v14 derivation-corpus row. Copied verbatim
// from calc-hvac.js at the spec-v89 split (that module keeps its own copy
// for its remaining tiles, so the split leaves no cross-module import).
const _finiteGuard = (o) => {
  if (o && typeof o === "object" && !Array.isArray(o)) {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "number" && !Number.isFinite(v)) {
        return { error: "All numeric inputs must be finite numbers." };
      }
      // A temperature below absolute zero is a typo, not a reading (157 inputs answered one until 2026-11-15).
      if (typeof v === "number" && v < -459.67 && /(?:_f|_degf|temp_?f)$/i.test(k) && !/delta|_dt_|_dt$|rise|drop|diff|offset|range|toleran|margin|per_|gradient|change|cltd|_td_|_td$|swing|span/i.test(k)) {
        return { error: "A temperature cannot be below absolute zero (-459.67 F): " + k + "." };
      }
      if (typeof v === "number" && v < -273.15 && /(?:temp|temperature|ambient|amb|bulb|dew_point|record_low|record_high|rating|preheat)_c$|_degc$/i.test(k)) {
        return { error: "A temperature cannot be below absolute zero (-273.15 C): " + k + "." };
      }
    }
  }
  return null;
};

// --- Bundled refrigerant P-T data (manufacturer-published, attributed) ---

export const REFRIGERANTS = {
  "R-410A": {
    manufacturer: "Chemours / Honeywell published bulletins",
    pt_pairs: [
      { pressure_psig: 50, temperature_F: 1 },
      { pressure_psig: 75, temperature_F: 18 },
      { pressure_psig: 100, temperature_F: 32 },
      { pressure_psig: 118, temperature_F: 40 },
      { pressure_psig: 156, temperature_F: 55 },
      { pressure_psig: 200, temperature_F: 70 },
      { pressure_psig: 251, temperature_F: 85 },
      { pressure_psig: 313, temperature_F: 100 },
      { pressure_psig: 386, temperature_F: 115 },
    ],
  },
  "R-32": {
    manufacturer: "Daikin / Honeywell published bulletins",
    pt_pairs: [
      { pressure_psig: 50, temperature_F: 1 },
      { pressure_psig: 100, temperature_F: 30 },
      { pressure_psig: 150, temperature_F: 52 },
      { pressure_psig: 200, temperature_F: 68 },
      { pressure_psig: 300, temperature_F: 94 },
    ],
  },
  // R-22, R-404A and R-407C: Arkema Forane saturation P-T charts (psig,
  // generated from NIST REFPROP 9.0). Until 2026-09-24 the R-22 rows were up
  // to 2 F off the chart (30 psig read 5 F, the chart 6.9) and disagreed with
  // this repo's own psia table.
  "R-22": {
    manufacturer: "Arkema Forane 22 saturation P-T chart (NIST REFPROP)",
    pt_pairs: [
      { pressure_psig: 30, temperature_F: 6.9 },
      { pressure_psig: 50, temperature_F: 26.0 },
      { pressure_psig: 75, temperature_F: 44.3 },
      { pressure_psig: 100, temperature_F: 59.1 },
      { pressure_psig: 150, temperature_F: 82.7 },
      { pressure_psig: 200, temperature_F: 101.4 },
    ],
  },
  "R-134a": {
    manufacturer: "Chemours / Honeywell bulletins",
    pt_pairs: [
      { pressure_psig: 10, temperature_F: 7 },
      { pressure_psig: 30, temperature_F: 35 },
      { pressure_psig: 50, temperature_F: 54 },
      { pressure_psig: 100, temperature_F: 88 },
      { pressure_psig: 150, temperature_F: 111 },
    ],
  },
  // The zeotropic blends carry TWO curves. pt_pairs is the dew point (the
  // chart's Vapor column), which superheat reads; bubble_pairs is the bubble
  // point (Liquid column), which subcooling reads. Until 2026-09-24 R-407C had
  // only its dew curve and subcool read against it -- 9 to 11 F high, so a
  // system short of charge at 200 psig and a 90 F line showed 11 F ("check
  // overcharge") where the true subcool is 2 F.
  "R-404A": {
    manufacturer: "Arkema Forane 404A saturation P-T chart (NIST REFPROP)",
    pt_pairs: [
      { pressure_psig: 30, temperature_F: -2.8 },
      { pressure_psig: 60, temperature_F: 23.5 },
      { pressure_psig: 100, temperature_F: 48.1 },
      { pressure_psig: 150, temperature_F: 71.0 },
      { pressure_psig: 200, temperature_F: 89.2 },
    ],
    bubble_pairs: [
      { pressure_psig: 30, temperature_F: -3.8 },
      { pressure_psig: 60, temperature_F: 22.5 },
      { pressure_psig: 100, temperature_F: 47.3 },
      { pressure_psig: 150, temperature_F: 70.3 },
      { pressure_psig: 200, temperature_F: 88.5 },
    ],
  },
  "R-407C": {
    manufacturer: "Arkema Forane 407C saturation P-T chart (NIST REFPROP)",
    pt_pairs: [
      { pressure_psig: 30, temperature_F: 12.2 },
      { pressure_psig: 60, temperature_F: 37.8 },
      { pressure_psig: 100, temperature_F: 61.6 },
      { pressure_psig: 150, temperature_F: 83.8 },
      { pressure_psig: 200, temperature_F: 101.2 },
    ],
    bubble_pairs: [
      { pressure_psig: 30, temperature_F: 0.6 },
      { pressure_psig: 60, temperature_F: 26.6 },
      { pressure_psig: 100, temperature_F: 51.1 },
      { pressure_psig: 150, temperature_F: 73.9 },
      { pressure_psig: 200, temperature_F: 92.0 },
    ],
  },
};

// Saturation lookup for the psig P-T tiles. Inside a refrigerant's psig rows this is the
// interpolation it always was; outside them it reads the denser psia table the charging tile
// uses (psig + 14.696), and returns null where neither table reaches. Until 2026-10-07
// interpLinear extrapolated the end segments with no flag: R-22 at 300 psig read 138.8 F
// (the chart prints about 131), R-134a at 450 psig read 249 F, past its 214 F critical point.
function _satLookup(refrigerant, pairs, { pressure_psig = null, temperature_F = null }, bubble = false) {
  const ps = pairs.map((p) => p.pressure_psig), ts = pairs.map((p) => p.temperature_F);
  const key = String(refrigerant).replace("-", "_");
  const tbl = (!bubble && REFRIGERANT_DEW_TABLES_v7[key]) || REFRIGERANT_PT_TABLES_v7[key];
  if (pressure_psig !== null) {
    const p = Number(pressure_psig);
    if (p >= Math.min(...ps) && p <= Math.max(...ps)) return interpolateRefrigerant({ pairs, pressure_psig: p });
    if (!tbl) return null;
    const v = _interpRefSatT(key, p + 14.696, !bubble);
    return Number.isFinite(v) ? v : null;
  }
  const t = Number(temperature_F);
  if (t >= Math.min(...ts) && t <= Math.max(...ts)) return interpolateRefrigerant({ pairs, temperature_F: t });
  if (!tbl) return null;
  for (let i = 1; i < tbl.length; i++) {
    if (t >= tbl[i - 1].T_F && t <= tbl[i].T_F) {
      const lo = tbl[i - 1], hi = tbl[i];
      return lo.psia + (t - lo.T_F) / (hi.T_F - lo.T_F) * (hi.psia - lo.psia) - 14.696;
    }
  }
  return null;
}
const _OUT_OF_TABLE = (refrigerant) => "Outside the bundled saturation tables for " + refrigerant + "; read the manufacturer's P-T chart.";

// --- Utility 25: Refrigerant P-T Lookup ---

// dims: in { refrigerant: dimensionless, pressure_psig: M L^-1 T^-2, temperature_F: T, outdoor_F: T, indoor_wb_F: T } out: { pressure_psig: M L^-1 T^-2, target_superheat_F: T, saturated_temperature_F: T }
export function computeRefrigerantPT({ refrigerant, pressure_psig = null, temperature_F = null, outdoor_F = null, indoor_wb_F = null }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const r = REFRIGERANTS[refrigerant];
  if (!r) return { error: "Unknown refrigerant." };
  if (pressure_psig === null && temperature_F === null) return { error: "Provide pressure or temperature." };
  const value = _satLookup(refrigerant, r.pt_pairs, { pressure_psig, temperature_F });
  if (value === null) return { error: _OUT_OF_TABLE(refrigerant) };
  // v8 §C.3: target-superheat lookup for outdoor temp + indoor wet-bulb.
  // The published fixed-orifice charging-chart approximation is
  // target_SH = (3 × IWB − 80 − ODB) / 2 (superheat falls as outdoor temp
  // rises and rises with indoor wet-bulb) -- the same identity the sibling
  // superheat-subcool tile uses; the two must agree on this quantity. Clamped
  // to a sane [5, 30] °F band only at the extremes of the chart's domain.
  let target_superheat_F = null;
  if (outdoor_F !== null && indoor_wb_F !== null) {
    const t = (3 * Number(indoor_wb_F) - 80 - Number(outdoor_F)) / 2;
    target_superheat_F = Math.max(5, Math.min(30, t));
  }
  const out = pressure_psig !== null
    ? { saturated_temperature_F: value, manufacturer: r.manufacturer }
    : { saturated_pressure_psig: value, manufacturer: r.manufacturer };
  if (target_superheat_F !== null) {
    out.target_superheat_F = target_superheat_F;
    out.superheat_lookup_note = "Engineering-practice band; manufacturer-published charging chart governs.";
  }
  return out;
}

export const refrigerantPTExample = {
  inputs: { refrigerant: "R-410A", pressure_psig: 118 },
  expected: { saturated_temperature_F: 40 },
};

// --- Utility 26: Superheat and Subcool ---

// v8 §C.3: classify a superheat or subcool reading against typical bands
// and return a one-line diagnostic so the renderer doesn't have to.
function _v8shScDiagnostic(value, mode) {
  if (!Number.isFinite(value)) return null;
  if (mode === "superheat") {
    if (value < 5)  return { band: "low",  diagnostic: "low - check overcharge, low evaporator airflow or a fouled coil" };
    if (value > 25) return { band: "high", diagnostic: "high - check low charge or a restricted metering device" };
    return { band: "in-range", diagnostic: "in-range (5-25 F)" };
  }
  if (mode === "subcool") {
    if (value < 2)  return { band: "low",  diagnostic: "low - check undercharge" };
    if (value > 10) return { band: "high", diagnostic: "high - check overcharge" };
    return { band: "in-range", diagnostic: "in-range (2-10 F)" };
  }
  return null;
}

// dims: in { refrigerant: dimensionless, system_pressure_psig: M L^-1 T^-2, line_temperature_F: T, mode: dimensionless, indoor_wet_bulb_F: T, outdoor_dry_bulb_F: T, deadband_F: T } out: { target_superheat_F: T, saturated_temperature_F: T, superheat_F: T }
export function computeSuperheatSubcool({ refrigerant, system_pressure_psig, line_temperature_F, mode = "superheat", indoor_wet_bulb_F = 0, outdoor_dry_bulb_F = null, deadband_F = 5, target_subcool_F = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page's own Mode select opens on "Superheat", so a caller that names
  // no mode gets the answer the tile shows first (2026-12-08).
  const r = REFRIGERANTS[refrigerant];
  if (!r) return { error: "Unknown refrigerant." };
  // Subcooling reads the bubble point; superheat, the dew point.
  // A pressure or line temperature left out is undefined; the table lookup then returned its first row and
  // the tile answered with a saturation temperature for a pressure nobody gave.
  if (typeof system_pressure_psig !== "number" || typeof line_temperature_F !== "number") return { error: "System pressure (psig) and line temperature (degF) are both required." };
  const pairs = mode === "subcool" && r.bubble_pairs ? r.bubble_pairs : r.pt_pairs;
  const sat_T = _satLookup(refrigerant, pairs, { pressure_psig: system_pressure_psig }, mode === "subcool");
  if (sat_T === null) return { error: _OUT_OF_TABLE(refrigerant) };
  if (mode === "superheat") {
    const value = line_temperature_F - sat_T;
    const d = _v8shScDiagnostic(value, "superheat");
    // v23 EN.2: fixed-orifice target-superheat method + charge verdict. The
    // common charging-chart approximation target_SH = (3*IWB - 80 - ODB)/2
    // (user-confirmable against the manufacturer chart). Default off.
    let target_superheat_F = null, charge_verdict = null;
    const iwb = Number(indoor_wet_bulb_F) || 0, odb = Number(outdoor_dry_bulb_F) || 0;
    if (deadband_F != null && deadband_F !== "" && !(Number(deadband_F) >= 0)) return { error: "Superheat tolerance must be 0 or more (F)." };
    let dead = Number(deadband_F); if (!Number.isFinite(dead) || dead < 0) dead = 5;
    // A blank outdoor dry-bulb is not 0 F: without one there is no target superheat.
    const odbGiven = outdoor_dry_bulb_F !== null && outdoor_dry_bulb_F !== undefined && outdoor_dry_bulb_F !== "";
    if (iwb > 0 && odbGiven && Number.isFinite(iwb) && Number.isFinite(odb)) {
      // Clamped to [5, 30] F, the same band refrigerant-pt applies, so the two agree.
      const tgt = Math.max(5, Math.min(30, (3 * iwb - 80 - odb) / 2));
      if (Number.isFinite(tgt)) {
        target_superheat_F = tgt;
        if (Number.isFinite(value)) {
          charge_verdict = value > tgt + dead ? "undercharge (superheat above target)"
            : value < tgt - dead ? "overcharge (superheat below target)"
            : "within target band";
        }
      }
    }
    return { saturated_temperature_F: sat_T, superheat_F: value, band: d && d.band, diagnostic: d && d.diagnostic, target_superheat_F, charge_verdict };
  }
  if (mode === "subcool") {
    const value = sat_T - line_temperature_F;
    const d = _v8shScDiagnostic(value, "subcool");
    // spec-v27 EN: TXV/EEV target-subcooling charge verdict (mirrors the
    // fixed-orifice target-superheat path). Default off (no target -> prior
    // output unchanged). A negative subcool (no liquid seal) is surfaced by
    // the existing diagnostic band.
    let target_subcool_F_out = null, subcool_charge_verdict = null;
    const tgt = Number(target_subcool_F) || 0;
    if (deadband_F != null && deadband_F !== "" && !(Number(deadband_F) >= 0)) return { error: "Superheat tolerance must be 0 or more (F)." };
    let dead = Number(deadband_F); if (!Number.isFinite(dead) || dead < 0) dead = 5;
    if (tgt > 0 && Number.isFinite(value)) {
      target_subcool_F_out = tgt;
      subcool_charge_verdict = value < tgt - dead ? "undercharge (subcool below target; add refrigerant)"
        : value > tgt + dead ? "overcharge (subcool above target; recover refrigerant)"
        : "within target band";
    }
    return { saturated_temperature_F: sat_T, subcool_F: value, band: d && d.band, diagnostic: d && d.diagnostic, target_subcool_F: target_subcool_F_out, subcool_charge_verdict };
  }
  return { error: "Mode must be 'superheat' or 'subcool'." };
}

export const superheatSubcoolExample = {
  inputs: { refrigerant: "R-410A", system_pressure_psig: 118, line_temperature_F: 50, mode: "superheat" },
  expected: { superheat_F_approx: 10 },
};

// --- Utility 119: Compare Two Refrigerants ---
//
// Side-by-side P-T view at a chosen pressure or temperature. Each side
// surfaces the manufacturer attribution from data/hvac/refrigerants.json
// (mirrored in REFRIGERANTS).

// dims: in { refrigerant_a: dimensionless, refrigerant_b: dimensionless, pressure_psig: M L^-1 T^-2, temperature_F: T } out: { a: dimensionless, b: dimensionless }
export function computeCompareRefrigerants({ refrigerant_a, refrigerant_b, pressure_psig = null, temperature_F = null }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const a = REFRIGERANTS[refrigerant_a];
  const b = REFRIGERANTS[refrigerant_b];
  if (!a) return { error: "Unknown refrigerant A." };
  if (!b) return { error: "Unknown refrigerant B." };
  if (pressure_psig === null && temperature_F === null) return { error: "Provide pressure or temperature." };
  const lookup = (r) => {
    const v = _satLookup(r === a ? refrigerant_a : refrigerant_b, r.pt_pairs, { pressure_psig, temperature_F });
    if (v === null) return { error: _OUT_OF_TABLE(r === a ? refrigerant_a : refrigerant_b) };
    if (pressure_psig !== null) return { saturated_temperature_F: v, manufacturer: r.manufacturer };
    return { saturated_pressure_psig: v, manufacturer: r.manufacturer };
  };
  return {
    a: { id: refrigerant_a, ...lookup(a) },
    b: { id: refrigerant_b, ...lookup(b) },
    mode: pressure_psig !== null ? "pressure_to_temp" : "temp_to_pressure",
    input: pressure_psig !== null ? { pressure_psig } : { temperature_F },
  };
}

export const compareRefrigerantsExample = {
  inputs: { refrigerant_a: "R-410A", refrigerant_b: "R-32", pressure_psig: 118 },
  expected: { mode: "pressure_to_temp" },
};

// --- Utility 79: Line-set Refrigerant Charge ---
//
// oz = sum over each line section of (ft * oz_per_ft) using
// per-refrigerant per-line-diameter values. Manufacturer-attributed.

export const CHARGE_OZ_PER_FT = {
  "R-410A": { "1/4": 0.30, "3/8": 0.60, "1/2": 0.95, "5/8": 1.30, "3/4": 1.65 },
  "R-32":   { "1/4": 0.27, "3/8": 0.55, "1/2": 0.85, "5/8": 1.20, "3/4": 1.50 },
  "R-22":   { "1/4": 0.30, "3/8": 0.60, "1/2": 0.95, "5/8": 1.30, "3/4": 1.65 },
  "R-134a": { "1/4": 0.20, "3/8": 0.40, "1/2": 0.65, "5/8": 0.85, "3/4": 1.10 },
  "R-404A": { "1/4": 0.32, "3/8": 0.62, "1/2": 1.00, "5/8": 1.35, "3/4": 1.70 },
  "R-407C": { "1/4": 0.28, "3/8": 0.58, "1/2": 0.92, "5/8": 1.25, "3/4": 1.60 },
};

// dims: in { refrigerant: dimensionless, sections: dimensionless } out: { total_oz: M, total_lb: M }
export function computeRefrigerantCharge({ refrigerant, sections = [] }) {
  const table = CHARGE_OZ_PER_FT[refrigerant];
  if (!table) return { error: "Unknown refrigerant." };
  // A negative section length returned a NEGATIVE CHARGE: -10.25 oz on the
  // worked example, with the section itself reported at -15 oz. The page
  // cannot produce one (each length box carries min="0"), and the agent door
  // cannot warn about one, because the whole list arrives as a single field
  // whose attrs are null -- so nothing stood between a typo and a technician.
  if (Array.isArray(sections) && sections.some((s) => Number(s && s.length_ft) < 0)) {
    return { error: "A line-section length cannot be negative (ft)." };
  }
  let total = 0;
  const detail = [];
  for (const s of sections) {
    const oz_per_ft = table[s.diameter];
    if (oz_per_ft === undefined) return { error: "Unknown line diameter: " + s.diameter };
    const ft = Number(s.length_ft) || 0;
    const oz = oz_per_ft * ft;
    total += oz;
    detail.push({ diameter: s.diameter, length_ft: ft, oz });
  }
  return { total_oz: total, total_lb: total / 16, sections: detail };
}

export const refrigerantChargeExample = {
  // The worked-example registry's row (Chemours / Honeywell oz-per-ft tables): 19.75 oz.
  inputs: { refrigerant: "R-410A", sections: [{ diameter: "3/8", length_ft: 25 }, { diameter: "1/2", length_ft: 5 }] },
  expected: { total_oz: 25 * 0.60 + 5 * 0.95 },
};

// --- 243: Refrigerant Charging (suction/liquid superheat + subcool) ---

export const REFRIGERANT_PT_TABLES_v7 = {
  R_410A: [
    { psia: 30,  T_F: -34 }, { psia: 50,  T_F: -11 }, { psia: 80,  T_F: 12 },
    { psia: 100, T_F: 24 },  { psia: 130, T_F: 39 }, { psia: 170, T_F: 55 },
    { psia: 220, T_F: 71 },  { psia: 280, T_F: 88 }, { psia: 350, T_F: 104 },
    { psia: 430, T_F: 120 }, { psia: 520, T_F: 135 },
  ],
  R_32: [
    { psia: 30,  T_F: -34 }, { psia: 50,  T_F: -12 }, { psia: 80,  T_F: 11 },
    { psia: 100, T_F: 23 },  { psia: 130, T_F: 37 }, { psia: 170, T_F: 53 },
    { psia: 220, T_F: 70 },  { psia: 280, T_F: 86 }, { psia: 350, T_F: 102 },
    { psia: 430, T_F: 117 }, { psia: 520, T_F: 132 },
  ],
  R_454B: [
    { psia: 30,  T_F: -31 }, { psia: 50,  T_F: -9 }, { psia: 80,  T_F: 15 },
    { psia: 100, T_F: 27 },  { psia: 130, T_F: 42 }, { psia: 170, T_F: 58 },
    { psia: 220, T_F: 75 },  { psia: 280, T_F: 91 }, { psia: 350, T_F: 108 },
  ],
  R_22: [
    { psia: 25,  T_F: -20 }, { psia: 50,  T_F: 13 }, { psia: 75,  T_F: 34 },
    { psia: 100, T_F: 51 },  { psia: 150, T_F: 76 }, { psia: 200, T_F: 96 },
    { psia: 250, T_F: 113 }, { psia: 300, T_F: 127 }, { psia: 350, T_F: 140 },
  ],
  R_134a: [
    { psia: 15,  T_F: -14.3 }, { psia: 25,  T_F: 7 },  { psia: 40,  T_F: 29 },
    { psia: 60,  T_F: 50 },  { psia: 80,  T_F: 66 }, { psia: 100, T_F: 79 },
    { psia: 130, T_F: 96 },  { psia: 170, T_F: 113 }, { psia: 220, T_F: 132 },
  ],
};

// R-454B is a zeotropic blend: its bubble point (the table above, which the
// liquid-line subcooling reads) sits about 2 F below its dew point, and
// suction superheat must read the DEW point. From the black (saturated
// vapor) cells of the Chemours Opteon A/C P-T guide (OPTXLPTAC-2), which are
// printed through 50 F. Until 2026-09-24 suction read the bubble table, so
// superheat showed about 1.8 F high -- toward "add charge".
export const REFRIGERANT_DEW_TABLES_v7 = {
  R_454B: [
    { psia: 30, T_F: -29.3 }, { psia: 50, T_F: -6.6 }, { psia: 80, T_F: 16.8 },
    { psia: 100, T_F: 28.8 }, { psia: 130, T_F: 43.9 }, { psia: 144, T_F: 50 },
  ],
};

function _interpRefSatT(refrigerant, psia, dew = false) {
  const tbl = (dew && REFRIGERANT_DEW_TABLES_v7[refrigerant]) || REFRIGERANT_PT_TABLES_v7[refrigerant];
  if (!tbl) return null;
  // Outside the bundled rows the answer is NaN, not the end row: R-454B's
  // table ends at 350 psia, and until 2026-09-19 a 400 psig liquid line read
  // 108 F saturation, flipping a high subcooling to "low" (add charge).
  if (psia < tbl[0].psia || psia > tbl[tbl.length - 1].psia) return NaN;
  if (psia === tbl[0].psia) return tbl[0].T_F;
  for (let i = 1; i < tbl.length; i++) {
    if (psia <= tbl[i].psia) {
      const lo = tbl[i - 1], hi = tbl[i];
      const f = (psia - lo.psia) / (hi.psia - lo.psia);
      return lo.T_F + f * (hi.T_F - lo.T_F);
    }
  }
  return NaN;
}

// dims: in { refrigerant: dimensionless, suction_pressure: M L^-1 T^-2, suction_unit: dimensionless, suction_line_temp_F: T, liquid_pressure: M L^-1 T^-2, liquid_unit: dimensionless, liquid_line_temp_F: T } out: { suction_psia: M L^-1 T^-2, liquid_psia: M L^-1 T^-2, T_sat_liquid_F: T, T_sat_suction_F: T, subcool_F: T, superheat_F: T }
export function computeRefrigerantCharging({
  refrigerant = "R_410A",
  suction_pressure = 0, suction_unit = "psig", suction_line_temp_F = null,
  liquid_pressure = 0, liquid_unit = "psig", liquid_line_temp_F = null,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!REFRIGERANT_PT_TABLES_v7[refrigerant]) return { error: "Unknown refrigerant." };
  // 0 F is a real reading, so a blank line temperature cannot stand in for it.
  if ([suction_line_temp_F, liquid_line_temp_F].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the suction and liquid line temperatures (F)." };
  if (!(suction_pressure > 0) || !(liquid_pressure > 0)) return { error: "Pressures must be positive." };
  const suction_psia = suction_unit === "psig" ? suction_pressure + 14.696 : suction_pressure;
  const liquid_psia = liquid_unit === "psig" ? liquid_pressure + 14.696 : liquid_pressure;
  const T_sat_suction = _interpRefSatT(refrigerant, suction_psia, true);
  const T_sat_liquid = _interpRefSatT(refrigerant, liquid_psia);
  if (!Number.isFinite(T_sat_suction) || !Number.isFinite(T_sat_liquid)) {
    const t = !Number.isFinite(T_sat_suction) && REFRIGERANT_DEW_TABLES_v7[refrigerant] ? REFRIGERANT_DEW_TABLES_v7[refrigerant] : REFRIGERANT_PT_TABLES_v7[refrigerant];
    return { error: "A pressure is outside the bundled " + String(refrigerant).replace("_", "-") + " saturation table (" + t[0].psia + " to " + t[t.length - 1].psia + " psia); read the manufacturer's P-T chart." };
  }
  const superheat_F = Number(suction_line_temp_F) - T_sat_suction;
  const subcool_F = T_sat_liquid - Number(liquid_line_temp_F);
  const superheat_flag = superheat_F < 8 ? "low" : superheat_F > 12 ? "high" : "in-range";
  const subcool_flag = subcool_F < 8 ? "low" : subcool_F > 15 ? "high" : "in-range";
  return {
    suction_psia, liquid_psia,
    T_sat_suction_F: T_sat_suction, T_sat_liquid_F: T_sat_liquid,
    superheat_F, subcool_F, superheat_flag, subcool_flag,
  };
}

export const refrigerantChargingExample = {
  inputs: {
    refrigerant: "R_410A",
    suction_pressure: 130, suction_unit: "psig", suction_line_temp_F: 50,
    liquid_pressure: 350, liquid_unit: "psig", liquid_line_temp_F: 100,
  },
};

// v8 §C.3 + accessibility.md preset-chip pattern: common OAT charging
// conditions. One tap sets the OAT field on the refrigerant-pt view.
export const REFRIGERANT_OAT_PRESETS = [
  { id: "mild",     label: "Mild 75 F",     oat_F: 75,  description: "Mild summer day; AHRI 210/240 A2 / mild start-up" },
  { id: "design",   label: "Design 85 F",   oat_F: 85,  description: "ASHRAE 0.4% cooling design typical (varies by climate)" },
  { id: "hot",      label: "Hot 95 F",      oat_F: 95,  description: "AHRI 210/240 A condition (rated cooling)" },
  { id: "extreme",  label: "Extreme 105 F", oat_F: 105, description: "Direct-sun rooftop / desert summer peak" },
];

// =====================================================================
// Calculator views
// =====================================================================

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderRefrigerantPT(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Manufacturer-published P-T tables for common refrigerants. Each refrigerant attributes its publishing manufacturer.";
  const ref = makeSelect("Refrigerant", "rp-r", Object.keys(REFRIGERANTS).map((k) => ({ value: k, label: k })));
  const mode = makeSelect("Input", "rp-m", [{ value: "pressure", label: "Pressure (psig)" }, { value: "temperature", label: "Temperature (°F)" }]);
  const value = makeNumber("Value", "rp-v", { step: "any" });
  // v8 §C.3: optional outdoor air temp + indoor wet-bulb so the renderer
  // can also surface the typical target superheat for those conditions.
  const oat = makeNumber("Outdoor air temp (F, optional)", "rp-oat", { step: "any" });
  const wb = makeNumber("Indoor wet-bulb (F, optional)", "rp-wb", { step: "any" });
  // v8 §C.3 + accessibility.md preset-chip pattern: common OAT charging
  // conditions. One tap sets the OAT field.
  const oatChips = document.createElement("div");
  oatChips.className = "preset-chip-row";
  oatChips.setAttribute("role", "group");
  oatChips.setAttribute("aria-label", "Outdoor air temp presets");
  for (const p of REFRIGERANT_OAT_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-chip";
    btn.dataset.presetId = p.id;
    btn.textContent = p.label;
    btn.title = p.description;
    btn.addEventListener("click", () => { oat.input.value = String(p.oat_F); update(); });
    oatChips.appendChild(btn);
  }
  for (const f of [ref, mode, value, oat]) inputRegion.appendChild(f.wrap);
  inputRegion.appendChild(oatChips);
  inputRegion.appendChild(wb.wrap);
  attachExampleButton(inputRegion, () => { ref.select.value = "R-410A"; mode.select.value = "pressure"; value.input.value = "118"; update(); });
  const oT = makeOutputLine(outputRegion, "Saturated value", "rp-out-t");
  const oS = makeOutputLine(outputRegion, "Source", "rp-out-s");
  const oTSH = makeOutputLine(outputRegion, "Target superheat (if OAT + WB supplied)", "rp-out-tsh");
  const update = debounce(() => {
    const inputs = { refrigerant: ref.select.value };
    if (mode.select.value === "pressure") inputs.pressure_psig = Number(value.input.value);
    else inputs.temperature_F = Number(value.input.value);
    const oatVal = Number(oat.input.value);
    const wbVal = Number(wb.input.value);
    if (oat.input.value !== "" && wb.input.value !== "") {
      inputs.outdoor_F = oatVal;
      inputs.indoor_wb_F = wbVal;
    }
    const r = computeRefrigerantPT(inputs); stepsFor(outputRegion, inputRegion, null, r);
    if (r.error) { oT.textContent = r.error; oS.textContent = "-"; oTSH.textContent = "-"; return; }
    if (r.saturated_temperature_F !== undefined) oT.textContent = fmt(r.saturated_temperature_F, 1) + " F";
    else oT.textContent = fmt(r.saturated_pressure_psig, 1) + " psig";
    oS.textContent = r.manufacturer;
    oTSH.textContent = r.target_superheat_F == null ? "-" : (fmt(r.target_superheat_F, 1) + " F - " + r.superheat_lookup_note);
  }, DEBOUNCE_MS);
  for (const el of [ref.select, mode.select, value.input, oat.input, wb.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderSuperheatSubcool(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Superheat = line temperature minus saturated temperature at suction pressure. Subcool = saturated temperature at liquid pressure minus liquid line temperature.";
  const ref = makeSelect("Refrigerant", "ss-r", Object.keys(REFRIGERANTS).map((k) => ({ value: k, label: k })));
  const mode = makeSelect("Mode", "ss-m", [{ value: "superheat", label: "Superheat" }, { value: "subcool", label: "Subcool" }]);
  const press = makeNumber("System pressure (psig)", "ss-p", { step: "any" });
  const temp = makeNumber("Line temperature (°F)", "ss-t", { step: "any" });
  // v23 EN.2: optional fixed-orifice target-superheat from indoor wet-bulb +
  // outdoor dry-bulb, with a pass / overcharge / undercharge verdict.
  const iwb = makeNumber("Indoor wet-bulb (F, fixed-orifice target)", "ss-iwb", { step: "any", min: "0" });
  const odb = makeNumber("Outdoor dry-bulb (°F)", "ss-odb", { step: "any" });
  // spec-v27 EN: optional TXV/EEV target-subcooling charge verdict.
  const tsc = makeNumber("Target subcool (F, TXV/EEV)", "ss-tsc", { step: "any", min: "0" });
  // The compute took the target tolerance; the page fixed +/-5 F until 2026-11-15 (some
  // manufacturers' charging charts call for +/-3 F).
  const tol = makeNumber("Charge tolerance on the target (± F; 5 default)", "ss-tol", { step: "any", min: "0", value: "5" });
  tol.input.value = "5";
  for (const f of [ref, mode, press, temp, iwb, odb, tsc, tol]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { ref.select.value = "R-410A"; mode.select.value = "superheat"; press.input.value = "118"; temp.input.value = "50"; iwb.input.value = "63"; odb.input.value = "95"; tsc.input.value = ""; update(); });
  const oSat = makeOutputLine(outputRegion, "Saturated temperature", "ss-out-sat");
  const oR = makeOutputLine(outputRegion, "Result", "ss-out-r");
  // v8 §C.3: out-of-range diagnostic.
  const oD = makeOutputLine(outputRegion, "Diagnostic", "ss-out-diag");
  const oV = makeOutputLine(outputRegion, "Target superheat / charge", "ss-out-verdict");
  const update = debounce(() => {
    const r = computeSuperheatSubcool({
      refrigerant: ref.select.value,
      // A blank pressure or line temperature reaches the compute as undefined, which it refuses.
      system_pressure_psig: press.input.value === "" ? undefined : Number(press.input.value),
      line_temperature_F: temp.input.value === "" ? undefined : Number(temp.input.value),
      mode: mode.select.value,
      indoor_wet_bulb_F: Number(iwb.input.value) || 0,
      outdoor_dry_bulb_F: odb.input.value === "" ? null : Number(odb.input.value),
      target_subcool_F: Number(tsc.input.value) || 0,
      deadband_F: tol.input.value === "" ? undefined : Number(tol.input.value),
    }); stepsFor(outputRegion, inputRegion, ["refrigerant", "system_pressure_psig", "line_temperature_F", "mode", "indoor_wet_bulb_F", "outdoor_dry_bulb_F", "target_subcool_F", "deadband_F"], r);
    if (r.error) { oSat.textContent = r.error; oR.textContent = "-"; oD.textContent = "-"; oV.textContent = "-"; return; }
    oSat.textContent = fmt(r.saturated_temperature_F, 1) + " F";
    oR.textContent = mode.select.value === "superheat"
      ? (fmt(r.superheat_F, 1) + " F superheat")
      : (fmt(r.subcool_F, 1) + " F subcool");
    oD.textContent = r.diagnostic || "-";
    if (mode.select.value === "subcool") {
      oV.textContent = (r.target_subcool_F == null) ? "(enter target subcool)" : (fmt(r.target_subcool_F, 1) + " F target - " + (r.subcool_charge_verdict || "-"));
    } else {
      oV.textContent = (r.target_superheat_F == null) ? "(enter wet-bulb + outdoor dry-bulb)" : (fmt(r.target_superheat_F, 1) + " F target - " + (r.charge_verdict || "-"));
    }
  }, DEBOUNCE_MS);
  for (const el of [ref.select, mode.select, press.input, temp.input, iwb.input, odb.input, tsc.input, tol.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderCompareRefrigerants(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Manufacturer P-T table by attribution. ASHRAE 15-2022 governs refrigerant safety; manufacturer technical bulletin governs charge. Free read-only preview with a free account at ashrae.org/technical-resources/standards-and-guidelines.";
  const a = makeSelect("Refrigerant A", "cmp-a", Object.keys(REFRIGERANTS).map((k) => ({ value: k, label: k })));
  const b = makeSelect("Refrigerant B", "cmp-b", Object.keys(REFRIGERANTS).map((k) => ({ value: k, label: k })));
  const mode = makeSelect("Mode", "cmp-mode", [
    { value: "pressure", label: "Pressure -> Temperature" },
    { value: "temperature", label: "Temperature -> Pressure" },
  ]);
  const v = makeNumber("Value", "cmp-v", { step: "any" });
  for (const f of [a, b, mode, v]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { a.select.value = "R-410A"; b.select.value = "R-32"; mode.select.value = "pressure"; v.input.value = "118"; update(); });
  const oA = makeOutputLine(outputRegion, "Refrigerant A", "cmp-out-a");
  const oAttrA = makeOutputLine(outputRegion, "A source", "cmp-out-a-src");
  const oB = makeOutputLine(outputRegion, "Refrigerant B", "cmp-out-b");
  const oAttrB = makeOutputLine(outputRegion, "B source", "cmp-out-b-src");
  const update = debounce(() => {
    const num = Number(v.input.value);
    const args = { refrigerant_a: a.select.value, refrigerant_b: b.select.value };
    if (mode.select.value === "pressure") args.pressure_psig = num; else args.temperature_F = num;
    const r = computeCompareRefrigerants(args); stepsFor(outputRegion, inputRegion, null, r);
    if (r.error) { oA.textContent = r.error; oAttrA.textContent = "-"; oB.textContent = "-"; oAttrB.textContent = "-"; return; }
    const fmtSide = (side) => side.saturated_temperature_F !== undefined
      ? fmt(side.saturated_temperature_F, 2) + " F"
      : fmt(side.saturated_pressure_psig, 2) + " psig";
    oA.textContent = a.select.value + ": " + fmtSide(r.a);
    oAttrA.textContent = r.a.manufacturer;
    oB.textContent = b.select.value + ": " + fmtSide(r.b);
    oAttrB.textContent = r.b.manufacturer;
  }, DEBOUNCE_MS);
  for (const el of [a.select, b.select, mode.select, v.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderRefrigerantCharge(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Manufacturer line-set charge tables (oz per foot per refrigerant per diameter). Attribute manufacturer per entry.";
  const ref = makeSelect("Refrigerant", "rc-r", Object.keys(CHARGE_OZ_PER_FT).map((k) => ({ value: k, label: k })));
  const dia = makeSelect("Line diameter (in)", "rc-d", ["1/4", "3/8", "1/2", "5/8", "3/4"].map((d) => ({ value: d, label: d })));
  const len = makeNumber("Total line length (ft)", "rc-l", { step: "any", min: "0" });
  // A second section for a line set that changes size. Until 2026-10-08 the page took
  // one section and its example (50 ft of 3/8) was not the documented two-section one.
  const dia2 = makeSelect("Second section diameter (in, optional)", "rc-d2", [{ value: "", label: "(none)" }].concat(["1/4", "3/8", "1/2", "5/8", "3/4"].map((d) => ({ value: d, label: d }))));
  const len2 = makeNumber("Second section length (ft)", "rc-l2", { step: "any", min: "0" });
  for (const f of [ref, dia, len, dia2, len2]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    const x = refrigerantChargeExample.inputs;
    ref.select.value = x.refrigerant; dia.select.value = x.sections[0].diameter; len.input.value = x.sections[0].length_ft;
    dia2.select.value = x.sections[1] ? x.sections[1].diameter : ""; len2.input.value = x.sections[1] ? x.sections[1].length_ft : "";
    update();
  });
  const oOz = makeOutputLine(outputRegion, "Total charge", "rc-out-oz");
  const oLb = makeOutputLine(outputRegion, "Total charge (lb)", "rc-out-lb");
  const update = debounce(() => {
    const r = computeRefrigerantCharge({
      refrigerant: ref.select.value,
      sections: [{ diameter: dia.select.value, length_ft: Number(len.input.value) || 0 }]
        .concat(dia2.select.value && Number(len2.input.value) > 0 ? [{ diameter: dia2.select.value, length_ft: Number(len2.input.value) }] : []),
    }); stepsFor(outputRegion, inputRegion, ["refrigerant", "sections"], r);
    if (r.error) { oOz.textContent = r.error; oLb.textContent = "-"; return; }
    oOz.textContent = fmt(r.total_oz, 2) + " oz";
    oLb.textContent = fmt(r.total_lb, 3) + " lb";
  }, DEBOUNCE_MS);
  for (const el of [ref.select, dia.select, len.input, dia2.select, len2.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function renderRefrigerantCharging(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Manufacturer-attributed P-T tables (data/hvac/refrigerant-pt-tables.json). psig is the gauge default; toggle to psia per input. Manufacturer typical 8-12 °F superheat / 8-15 °F subcool when no charging chart applies.";
  attachExampleButton(inputRegion, () => fillExample(refrigerantChargingExample.inputs));
  const ref = makeSelect("Refrigerant", "rc-ref", Object.keys(REFRIGERANT_PT_TABLES_v7).map((k) => ({ value: k, label: k.replace("_", "-") })));
  const sp = makeNumber("Suction pressure", "rc-sp", { step: "any", min: "0" });
  const su = makeSelect("Suction unit", "rc-su", [{ value: "psig", label: "psig (gauge)" }, { value: "psia", label: "psia (absolute)" }]);
  const st = makeNumber("Suction line T (°F)", "rc-st", { step: "any" });
  const lp = makeNumber("Liquid pressure", "rc-lp", { step: "any", min: "0" });
  const lu = makeSelect("Liquid unit", "rc-lu", [{ value: "psig", label: "psig (gauge)" }, { value: "psia", label: "psia (absolute)" }]);
  const lt = makeNumber("Liquid line T (°F)", "rc-lt", { step: "any" });
  for (const f of [ref, sp, su, st, lp, lu, lt]) inputRegion.appendChild(f.wrap);
  const oTSS = makeOutputLine(outputRegion, "T_sat at suction", "rc-out-tss");
  const oTSL = makeOutputLine(outputRegion, "T_sat at liquid", "rc-out-tsl");
  const oSH = makeOutputLine(outputRegion, "Superheat", "rc-out-sh");
  const oSC = makeOutputLine(outputRegion, "Subcool", "rc-out-sc");
  function fillExample(x) {
    ref.select.value = x.refrigerant; sp.input.value = x.suction_pressure; su.select.value = x.suction_unit;
    st.input.value = x.suction_line_temp_F; lp.input.value = x.liquid_pressure; lu.select.value = x.liquid_unit;
    lt.input.value = x.liquid_line_temp_F; update();
  }
  const update = debounce(() => {
    const r = computeRefrigerantCharging({
      refrigerant: ref.select.value,
      suction_pressure: Number(sp.input.value) || 0, suction_unit: su.select.value,
      suction_line_temp_F: st.input.value === "" ? null : Number(st.input.value),
      liquid_pressure: Number(lp.input.value) || 0, liquid_unit: lu.select.value,
      liquid_line_temp_F: lt.input.value === "" ? null : Number(lt.input.value),
    }); stepsFor(outputRegion, inputRegion, ["refrigerant", "suction_pressure", "suction_unit", "suction_line_temp_F", "liquid_pressure", "liquid_unit", "liquid_line_temp_F"], r);
    if (r.error) { oTSS.textContent = r.error; oTSL.textContent = "-"; oSH.textContent = "-"; oSC.textContent = "-"; return; }
    oTSS.textContent = fmt(r.T_sat_suction_F, 1) + " °F (" + fmt(r.suction_psia, 1) + " psia)";
    oTSL.textContent = fmt(r.T_sat_liquid_F, 1) + " °F (" + fmt(r.liquid_psia, 1) + " psia)";
    oSH.textContent = fmt(r.superheat_F, 1) + " °F (" + r.superheat_flag + ")";
    oSC.textContent = fmt(r.subcool_F, 1) + " °F (" + r.subcool_flag + ")";
  }, DEBOUNCE_MS);
  for (const f of [ref.select, sp.input, su.select, st.input, lp.input, lu.select, lt.input]) f.addEventListener("input", update);
}

export const REFRIGERANT_RENDERERS = {
  "refrigerant-pt": renderRefrigerantPT,
  "superheat-subcool": renderSuperheatSubcool,
  "compare-refrigerants": renderCompareRefrigerants,
  "refrigerant-charge": renderRefrigerantCharge,
  "refrigerant-charging": renderRefrigerantCharging,
};

// ===================== spec-v320..v322: refrigeration-cycle batch =====================
// The P-h-diagram quantities the catalog uses but never computes: the
// refrigerant mass flow from the load and the refrigeration effect, the cycle
// COP and its Carnot ceiling, and the condenser total heat of rejection.

// dims: in { q: M L^2 T^-3, unit_tons: M L^2 T^-3, h1_btulb: L^2 T^-2, h4_btulb: L^2 T^-2 } out: { re_btulb: L^2 T^-2, m_dot_lbmin: M T^-1, m_dot_lbh: M T^-1 }
export function computeRefrigerantMassFlow({ q = 0, unit_tons = 0, h1_btulb = 0, h4_btulb = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(q > 0)) return { error: "Capacity must be positive." };
  const re_btulb = h1_btulb - h4_btulb;
  if (!(re_btulb > 0)) return { error: "The refrigeration effect must be positive (h1 must exceed h4)." };
  const q_btumin = unit_tons === 1 ? q * 200 : q / 60;
  const m_dot_lbmin = q_btumin / re_btulb;
  const m_dot_lbh = m_dot_lbmin * 60;
  return {
    re_btulb, m_dot_lbmin, m_dot_lbh,
    note: "Refrigerant mass flow m_dot = Q / (h1 - h4), the cooling load over the refrigeration effect RE = h1 - h4 (the evaporator enthalpy rise off the P-h diagram), with 1 ton = 200 Btu/min = 12,000 Btu/h and h4 = hf at the condensing pressure (isenthalpic throttling). A lower refrigeration effect (a warmer, less-subcooled liquid line) demands more mass flow for the same tons, which is why subcooling matters to capacity. Take the enthalpies off the refrigerant's P-h diagram or tables at the operating condition; steady flow, 100% evaporator effectiveness - the compressor displacement is compressor-displacement and the volumetric efficiency is compressor-volumetric-efficiency; it does not compute the enthalpies themselves. An engineering aid; the refrigerant property data at the operating condition govern.",
  };
}
export const refrigerantMassFlowExample = { inputs: { q: 5, unit_tons: 1, h1_btulb: 180, h4_btulb: 120 } };

function _v320renderRefrigerantMassFlow(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: refrigerant mass flow m_dot = Q / (h1 - h4), the refrigeration effect RE = h1 - h4 from the P-h diagram, 1 ton = 200 Btu/min, and h4 = hf at the condenser (isenthalpic throttling), by name. Enter the enthalpies; steady flow. An engineering aid; the refrigerant property data govern.";
  const q = makeNumber("Capacity (tons, or Btu/h if unit set to 0)", "rmf-q", { step: "any", min: "0" });
  const unit = makeSelect("Capacity unit", "rmf-unit", [{ value: "1", label: "Tons" }, { value: "0", label: "Btu/h" }]);
  const h1 = makeNumber("Suction enthalpy h1 (Btu/lb)", "rmf-h1", { step: "any" });
  const h4 = makeNumber("Evaporator-inlet enthalpy h4 (Btu/lb)", "rmf-h4", { step: "any" });
  for (const f of [q, unit, h1, h4]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { q.input.value = "5"; unit.select.value = "1"; h1.input.value = "180"; h4.input.value = "120"; update(); });
  const oRe = makeOutputLine(outputRegion, "Refrigeration effect", "rmf-out-re");
  const oM = makeOutputLine(outputRegion, "Refrigerant mass flow", "rmf-out-m");
  const oNote = makeOutputLine(outputRegion, "Note", "rmf-out-note");
  const update = debounce(() => {
    const r = computeRefrigerantMassFlow({ q: Number(q.input.value) || 0, unit_tons: Number(unit.select.value), h1_btulb: Number(h1.input.value) || 0, h4_btulb: Number(h4.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["q", "unit_tons", "h1_btulb", "h4_btulb"], r);
    if (r.error) { oRe.textContent = r.error; oM.textContent = "-"; oNote.textContent = "-"; return; }
    oRe.textContent = fmt(r.re_btulb, 1) + " Btu/lb";
    oM.textContent = fmt(r.m_dot_lbmin, 1) + " lb/min (" + fmt(r.m_dot_lbh, 0) + " lb/h)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [q.input, unit.select, h1.input, h4.input]) f.addEventListener(f === unit.select ? "change" : "input", update);
}
REFRIGERANT_RENDERERS["refrigerant-mass-flow"] = _v320renderRefrigerantMassFlow;

// dims: in { h1_btulb: L^2 T^-2, h2_btulb: L^2 T^-2, h4_btulb: L^2 T^-2, tevap_f: T, tcond_f: T } out: { cop: dimensionless, cop_carnot: dimensionless, eta_2nd: dimensionless, eer: dimensionless }
export function computeRefrigerationCop({ h1_btulb = 0, h2_btulb = 0, h4_btulb = 0, tevap_f = null, tcond_f = null } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A blank evaporator temperature read as 0 F set the Carnot ceiling.
  if ([tevap_f, tcond_f].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the evaporator and condenser saturation temperatures (F)." };
  const re = h1_btulb - h4_btulb;
  const w = h2_btulb - h1_btulb;
  if (!(re > 0)) return { error: "The refrigeration effect must be positive (h1 must exceed h4)." };
  if (!(w > 0)) return { error: "The compressor work must be positive (h2 must exceed h1)." };
  const cop = re / w;
  const eer = 3.412 * cop;
  const t_evap_r = tevap_f + 459.67;
  const t_cond_r = tcond_f + 459.67;
  if (!(t_cond_r > t_evap_r)) return { error: "The condenser temperature must exceed the evaporator temperature." };
  const cop_carnot = t_evap_r / (t_cond_r - t_evap_r);
  // No cycle beats Carnot between the same two temperatures; a result that does has inconsistent inputs.
  if (cop > cop_carnot * (1 + 1e-9)) return { error: "These enthalpies give a COP above the Carnot limit for these temperatures; the readings are not consistent." };
  const eta_2nd = cop / cop_carnot;
  return {
    cop, cop_carnot, eta_2nd, eer,
    note: "Cooling coefficient of performance COP = (h1 - h4)/(h2 - h1), the refrigeration effect over the compressor work off the P-h diagram; the Carnot ceiling COP_Carnot = T_evap/(T_cond - T_evap) in absolute (Rankine) temperature; the second-law efficiency COP/COP_Carnot; and EER = 3.412 x COP. A smaller lift (a higher evaporator, a cooler condenser) raises the Carnot ceiling - the lever a tech pulls for efficiency. Enter the enthalpies from the P-h diagram (ideal isentropic or actual work), saturation temperatures for the Carnot lift; the system COP is lower once motor/drive and parasitic loads are added. An engineering aid; the refrigerant property data and measured state points govern.",
  };
}
export const refrigerationCopExample = { inputs: { h1_btulb: 180, h2_btulb: 205, h4_btulb: 120, tevap_f: 40, tcond_f: 120 } };

function _v321renderRefrigerationCop(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: cooling COP = (h1 - h4)/(h2 - h1), the Carnot limit COP_Carnot = T_evap/(T_cond - T_evap) in Rankine, the second-law efficiency COP/COP_Carnot, and EER = 3.412 x COP, by name. Enter the P-h enthalpies and saturation temperatures; no parasitic loads. An engineering aid; the property data govern.";
  const h1 = makeNumber("Suction enthalpy h1 (Btu/lb)", "rc-h1", { step: "any" });
  const h2 = makeNumber("Discharge enthalpy h2 (Btu/lb)", "rc-h2", { step: "any" });
  const h4 = makeNumber("Evaporator-inlet enthalpy h4 (Btu/lb)", "rc-h4", { step: "any" });
  const te = makeNumber("Evaporator saturation temp (°F)", "rc-te", { step: "any", min: "-459.67" });
  const tc = makeNumber("Condenser saturation temp (°F)", "rc-tc", { step: "any", min: "-459.67" });
  for (const f of [h1, h2, h4, te, tc]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { h1.input.value = "180"; h2.input.value = "205"; h4.input.value = "120"; te.input.value = "40"; tc.input.value = "120"; update(); });
  const oCop = makeOutputLine(outputRegion, "Cycle COP (EER)", "rc-out-cop");
  const oCarnot = makeOutputLine(outputRegion, "Carnot COP / second-law efficiency", "rc-out-carnot");
  const oNote = makeOutputLine(outputRegion, "Note", "rc-out-note");
  const update = debounce(() => {
    const r = computeRefrigerationCop({ h1_btulb: Number(h1.input.value) || 0, h2_btulb: Number(h2.input.value) || 0, h4_btulb: Number(h4.input.value) || 0, tevap_f: te.input.value === "" ? null : Number(te.input.value), tcond_f: tc.input.value === "" ? null : Number(tc.input.value) }); stepsFor(outputRegion, inputRegion, ["h1_btulb", "h2_btulb", "h4_btulb", "tevap_f", "tcond_f"], r);
    if (r.error) { oCop.textContent = r.error; oCarnot.textContent = "-"; oNote.textContent = "-"; return; }
    oCop.textContent = fmt(r.cop, 2) + " (EER " + fmt(r.eer, 2) + ")";
    oCarnot.textContent = fmt(r.cop_carnot, 2) + " / " + fmt(r.eta_2nd * 100, 0) + "% of ideal";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [h1, h2, h4, te, tc]) f.input.addEventListener("input", update);
}
REFRIGERANT_RENDERERS["refrigeration-cop"] = _v321renderRefrigerationCop;

// dims: in { q_evap: M L^2 T^-3, unit_tons: M L^2 T^-3, cop: dimensionless } out: { w_comp_btuh: M L^2 T^-3, thr_btuh: M L^2 T^-3, thr_tons: M L^2 T^-3, factor: dimensionless }
export function computeCondenserHeatRejection({ q_evap = 0, unit_tons = 0, cop = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(q_evap > 0)) return { error: "Evaporator capacity must be positive." };
  if (!(cop > 0)) return { error: "COP must be positive." };
  const q_btuh = unit_tons === 1 ? q_evap * 12000 : q_evap;
  const w_comp_btuh = q_btuh / cop;
  const thr_btuh = q_btuh + w_comp_btuh;
  const factor = 1 + 1 / cop;
  const thr_tons = thr_btuh / 12000;
  return {
    w_comp_btuh, thr_btuh, thr_tons, factor,
    note: "Total heat of rejection THR = Q_evap + W_comp = Q_evap (1 + 1/COP), the compressor work W_comp = Q_evap/COP added to the evaporator load - the number that sizes the condenser, the cooling tower, or the air-cooled coil. The heat-rejection factor 1 + 1/COP is about 1.25 for comfort cooling and higher at lower COP / low-temperature refrigeration, so a struggling (low-COP) system overloads its own condenser and drives head pressure higher still. Uses the compressor work implied by the COP; the condenser is assumed to reject the full evaporator-plus-compressor heat (no desuperheater/heat-recovery split), and it counts all of the compressor input as reaching the condenser, which is right for a hermetic or suction-cooled compressor (its motor heat goes into the refrigerant); an open or belt-drive compressor rejects its motor losses to the room, so its THR is slightly lower. An engineering aid; the equipment's rated heat-of-rejection data govern.",
  };
}
export const condenserHeatRejectionExample = { inputs: { q_evap: 5, unit_tons: 1, cop: 2.4 } };

function _v322renderCondenserHeatRejection(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: total heat of rejection THR = Q_evap (1 + 1/COP), compressor work W_comp = Q_evap/COP, and the ~1.25 comfort-cooling heat-rejection factor, by name. No heat-recovery split; hermetic / suction-cooled basis (an open-drive motor rejects its losses to the room). An engineering aid; the rated heat-of-rejection data govern.";
  const q = makeNumber("Evaporator capacity (tons, or Btu/h if unit set to 0)", "chr-q", { step: "any", min: "0" });
  const unit = makeSelect("Capacity unit", "chr-unit", [{ value: "1", label: "Tons" }, { value: "0", label: "Btu/h" }]);
  const cop = makeNumber("Coefficient of performance COP", "chr-cop", { step: "any", min: "0" });
  for (const f of [q, unit, cop]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { q.input.value = "5"; unit.select.value = "1"; cop.input.value = "2.4"; update(); });
  const oW = makeOutputLine(outputRegion, "Compressor work", "chr-out-w");
  const oThr = makeOutputLine(outputRegion, "Total heat of rejection", "chr-out-thr");
  const oFactor = makeOutputLine(outputRegion, "Heat-rejection factor", "chr-out-factor");
  const oNote = makeOutputLine(outputRegion, "Note", "chr-out-note");
  const update = debounce(() => {
    const r = computeCondenserHeatRejection({ q_evap: Number(q.input.value) || 0, unit_tons: Number(unit.select.value), cop: Number(cop.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["q_evap", "unit_tons", "cop"], r);
    if (r.error) { oW.textContent = r.error; oThr.textContent = "-"; oFactor.textContent = "-"; oNote.textContent = "-"; return; }
    oW.textContent = fmt(r.w_comp_btuh, 0) + " Btu/h";
    oThr.textContent = fmt(r.thr_btuh, 0) + " Btu/h (" + fmt(r.thr_tons, 2) + " tons)";
    oFactor.textContent = fmt(r.factor, 3) + " (THR / Q_evap)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [q.input, unit.select, cop.input]) f.addEventListener(f === unit.select ? "change" : "input", update);
}
REFRIGERANT_RENDERERS["condenser-heat-rejection"] = _v322renderCondenserHeatRejection;

// condenser-cop-for-heat-rejection: inverse of condenser-heat-rejection. The forward tile gives the total heat of
// rejection from the COP; the inverse backs out the implied COP from a measured or rated heat of rejection and the
// evaporator capacity, so a commissioning tech reads the operating efficiency off the condenser duty. From
// THR = Q_evap (1 + 1/COP), COP = Q_evap / (THR - Q_evap). THR must exceed Q_evap (compressor work adds heat).
// dims: in { q_evap: M L^2 T^-3, target_thr: M L^2 T^-3, unit_tons: M L^2 T^-3 } out: { cop: dimensionless, w_comp_btuh: M L^2 T^-3, factor: dimensionless }
export function computeCondenserCopForHeatRejection({ q_evap = 0, target_thr = 0, unit_tons = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const q = Number(q_evap) || 0;
  const thr = Number(target_thr) || 0;
  if (!(q > 0)) return { error: "Evaporator capacity must be positive." };
  if (!(thr > 0)) return { error: "Total heat of rejection must be positive." };
  if (!(thr > q)) return { error: "The heat of rejection must exceed the evaporator capacity (the compressor work adds heat)." };
  const q_btuh = unit_tons === 1 ? q * 12000 : q;
  const thr_btuh = unit_tons === 1 ? thr * 12000 : thr;
  const w_comp_btuh = thr_btuh - q_btuh;
  const cop = q_btuh / w_comp_btuh;
  const factor = thr_btuh / q_btuh;
  if (![cop, w_comp_btuh, factor].every(Number.isFinite)) return { error: "COP math is not a finite value." };
  return {
    cop, w_comp_btuh, factor,
    note: "Implied COP from the heat of rejection: from THR = Q_evap + W_comp = Q_evap (1 + 1/COP), the compressor work is W_comp = THR - Q_evap and COP = Q_evap / (THR - Q_evap). This reads the operating efficiency off the condenser duty and the cooling capacity - a low COP means a large heat-rejection factor (THR/Q_evap), so a struggling system overloads its own condenser and drives head pressure higher still. This uses the compressor work implied by the heat balance. A hermetic or suction-cooled compressor puts its motor heat into the refrigerant, so the measured THR includes it and the implied COP is the electrical COP; an open or belt-drive compressor rejects its motor losses to the room, so the COP implied from its THR reads high (the motor losses never reach the condenser); any desuperheater / heat-recovery split must be added back. An engineering aid; the equipment's rated data govern.",
  };
}
export const condenserCopForHeatRejectionExample = { inputs: { q_evap: 60000, target_thr: 100000, unit_tons: 0 } };

function _renderCondenserCopForHeatRejection(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: total heat of rejection THR = Q_evap (1 + 1/COP) solved for the COP: COP = Q_evap / (THR - Q_evap); compressor work W_comp = THR - Q_evap. A hermetic compressor's motor heat is in the measured THR, so the implied COP is the electrical COP; an open-drive compressor rejects its motor losses to the room, so its implied COP reads high. An engineering aid; the rated heat-of-rejection data govern.";
  const q = makeNumber("Evaporator capacity (tons, or Btu/h if unit set to 0)", "ccp-q", { step: "any", min: "0" });
  const unit = makeSelect("Capacity unit", "ccp-unit", [{ value: "1", label: "Tons" }, { value: "0", label: "Btu/h" }]);
  const thr = makeNumber("Total heat of rejection (same unit as capacity)", "ccp-thr", { step: "any", min: "0" });
  for (const f of [q, unit, thr]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { q.input.value = "60000"; unit.select.value = "0"; thr.input.value = "100000"; update(); });
  const oCop = makeOutputLine(outputRegion, "Implied COP", "ccp-out-cop");
  const oW = makeOutputLine(outputRegion, "Compressor work", "ccp-out-w");
  const oFactor = makeOutputLine(outputRegion, "Heat-rejection factor", "ccp-out-factor");
  const oNote = makeOutputLine(outputRegion, "Note", "ccp-out-note");
  const update = debounce(() => {
    const r = computeCondenserCopForHeatRejection({ q_evap: Number(q.input.value) || 0, target_thr: Number(thr.input.value) || 0, unit_tons: Number(unit.select.value) }); stepsFor(outputRegion, inputRegion, ["q_evap", "target_thr", "unit_tons"], r);
    if (r.error) { oCop.textContent = r.error; oW.textContent = "-"; oFactor.textContent = "-"; oNote.textContent = "-"; return; }
    oCop.textContent = fmt(r.cop, 2);
    oW.textContent = fmt(r.w_comp_btuh, 0) + " Btu/h";
    oFactor.textContent = fmt(r.factor, 3) + " (THR / Q_evap)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [q.input, thr.input]) f.addEventListener("input", update);
  unit.select.addEventListener("change", update);
}
REFRIGERANT_RENDERERS["condenser-cop-for-heat-rejection"] = _renderCondenserCopForHeatRejection;

// ===================== spec-v432..v434: walk-in refrigeration trio (Group C) =====================

// dims: in { u_factor: dimensionless, area_ft2: L^2, delta_t_f: T, infiltration_btuh: M L^2 T^-3, product_btuh: M L^2 T^-3, internal_btuh: M L^2 T^-3, safety: dimensionless, run_hours: T } out: { transmission_btuh: M L^2 T^-3, total_btuh: M L^2 T^-3, tons: M, equipment_btuh: M L^2 T^-3, run_hours: T, subtotal_btuh: M L^2 T^-3, equipment_tons: M L^2 T^-3 }
export function computeWalkInCoolerLoad({ u_factor = 0, area_ft2 = 0, delta_t_f = 0, infiltration_btuh = 0, product_btuh = 0, internal_btuh = 0, safety = 1.10, run_hours = 16 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const u = Number(u_factor) || 0;
  const area = Number(area_ft2) || 0;
  const dt = Number(delta_t_f) || 0;
  const infil = Number(infiltration_btuh) || 0;
  const prod = Number(product_btuh) || 0;
  const internal = Number(internal_btuh) || 0;
  // A typed 0 or negative was quietly read as the default until 2026-11-15.
  if (safety != null && safety !== "" && !(Number(safety) > 0)) return { error: "Safety factor must be above 0 (1.10 default)." };
  if (run_hours != null && run_hours !== "" && !(Number(run_hours) > 0)) return { error: "Run time must be above 0 hours a day (16 default)." };
  const sf = Number(safety) > 0 ? Number(safety) : 1.10;
  if (!(u > 0)) return { error: "Panel U-factor must be positive (Btu/hr-ft^2-F)." };
  if (!(area > 0)) return { error: "Envelope area must be positive (ft^2)." };
  if (!(dt > 0)) return { error: "Temperature difference must be positive (F)." };
  if (infil < 0 || prod < 0 || internal < 0) return { error: "Load components must be non-negative (Btu/hr)." };
  if (sf < 1) return { error: "Safety factor must be at least 1 (1.10 typical; 1.0 for none)." };
  const run = Number(run_hours) > 0 ? Number(run_hours) : 16;
  if (!(run <= 24)) return { error: "Run time must be at most 24 hours per day." };
  const transmission_btuh = u * area * dt;
  const subtotal_btuh = transmission_btuh + infil + prod + internal;
  const total_btuh = subtotal_btuh * sf;
  // The box load is a 24-hour average; the equipment must remove it in its run time (Heatcraft / Copeland AE103:
  // 16 hr for a 35 F room without a defrost timer, 18 hr with one). Added 2026-09-26; before, only the average showed.
  const equipment_btuh = total_btuh * 24 / run;
  return {
    transmission_btuh, subtotal_btuh, total_btuh, tons: total_btuh / 12000, equipment_btuh, equipment_tons: equipment_btuh / 12000, run_hours: run,
    note: "Walk-in cooler/freezer heat load: the transmission (conduction) through the panels = U x envelope area x the ambient-to-box temperature difference, plus the infiltration/door load, the product load (see product-pull-down-load), and the internal load (lights, evaporator-fan motors, people), all times a safety factor (commonly 1.10). Thicker insulation (a lower U) shrinks the transmission and the compressor directly. The evaporator is sized for a run time: Heatcraft uses 16 hours for a 35 F room without a defrost timer and 18 hours with one, so the equipment total = load x 24/16 or 24/18. A sizing aid; the manufacturer's box-load method and the equipment ratings govern.",
  };
}
export const walkInCoolerLoadExample = { inputs: { u_factor: 0.05, area_ft2: 800, delta_t_f: 60, infiltration_btuh: 3000, product_btuh: 5000, internal_btuh: 1500, safety: 1.10 } };
function _v432renderWalkInCoolerLoad(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Walk-in cooler heat load (ASHRAE Refrigeration / box-load practice): transmission = U x area x deltaT, plus infiltration + product + internal loads, times a safety factor (~1.10). Size the evaporator for a 16-hour (no defrost timer) or 18-hour (timer) run. A sizing aid; the box-load method and equipment ratings govern.";
  const u = makeNumber("Panel U-factor (4 in styrene ~0.06, 4 in urethane ~0.04, Heatcraft)", "wic-u", { step: "any", min: "0" });
  const area = makeNumber("Envelope area (ft²)", "wic-a", { step: "any", min: "0" });
  const dt = makeNumber("Ambient-to-box deltaT (°F)", "wic-dt", { step: "any", min: "0" });
  const infil = makeNumber("Infiltration/door load (Btu/hr)", "wic-inf", { step: "any", min: "0" });
  const prod = makeNumber("Product load (Btu/hr)", "wic-prod", { step: "any", min: "0" });
  const internal = makeNumber("Internal load: lights/motors/people (Btu/hr)", "wic-int", { step: "any", min: "0" });
  const sf = makeNumber("Safety factor (default 1.10)", "wic-sf", { step: "any", min: "0", value: "1.1" });
  const rh = makeNumber("Equipment run time (hr/day; 16 no defrost timer, 18 with)", "wic-rh", { step: "any", min: "0" }); rh.input.value = "16";
  for (const f of [u, area, dt, infil, prod, internal, sf, rh]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { u.input.value = "0.05"; area.input.value = "800"; dt.input.value = "60"; infil.input.value = "3000"; prod.input.value = "5000"; internal.input.value = "1500"; sf.input.value = "1.10"; update(); });
  const oT = makeOutputLine(outputRegion, "Transmission load", "wic-out-t");
  const oTot = makeOutputLine(outputRegion, "Total load (24-hr average)", "wic-out-tot");
  const oEq = makeOutputLine(outputRegion, "Equipment capacity at the run time", "wic-out-eq");
  const oNote = makeOutputLine(outputRegion, "Note", "wic-out-n");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeWalkInCoolerLoad({ u_factor: readNum(u.input), area_ft2: readNum(area.input), delta_t_f: readNum(dt.input), infiltration_btuh: readNum(infil.input), product_btuh: readNum(prod.input), internal_btuh: readNum(internal.input), safety: sf.input.value === "" ? undefined : Number(sf.input.value), run_hours: readNum(rh.input) }); stepsFor(outputRegion, inputRegion, ["u_factor", "area_ft2", "delta_t_f", "infiltration_btuh", "product_btuh", "internal_btuh", "safety", "run_hours"], r);
    if (r.error) { oT.textContent = r.error; oTot.textContent = "-"; oEq.textContent = "-"; oNote.textContent = ""; return; }
    oT.textContent = fmt(r.transmission_btuh, 0) + " Btu/hr";
    oTot.textContent = fmt(r.total_btuh, 0) + " Btu/hr (" + fmt(r.tons, 2) + " tons)";
    oEq.textContent = fmt(r.equipment_btuh, 0) + " Btu/hr (" + fmt(r.equipment_tons, 2) + " tons) at " + fmt(r.run_hours, 0) + " hr/day";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [u, area, dt, infil, prod, internal, sf, rh]) f.input.addEventListener("input", update);
}
REFRIGERANT_RENDERERS["walk-in-cooler-load"] = _v432renderWalkInCoolerLoad;

// dims: in { mass_lb: M, cp_above: dimensionless, t_enter_f: T, t_storage_f: T, t_freeze_f: T, hif_btu_lb: dimensionless, cp_below: dimensionless, hours: T } out: { q_btu: M L^2 T^-2, rate_btuh: M L^2 T^-3 }
export function computeProductPullDownLoad({ mass_lb = 0, cp_above = 0, t_enter_f = null, t_storage_f = null, t_freeze_f = 0, hif_btu_lb = 0, cp_below = 0, hours = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // 0 F is a real storage temperature, so a blank cannot stand in for it.
  if ([t_enter_f, t_storage_f].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the entering and storage temperatures (F)." };
  // Freezing product needs all three of the freeze point, the latent heat and the frozen specific
  // heat; with one blank the load used to fall back to sensible-only, 60% short on the example.
  if (Number(t_storage_f) < 32 && Number(t_enter_f) > Number(t_storage_f) && (Number(t_freeze_f) !== 0 || Number(hif_btu_lb) > 0 || Number(cp_below) > 0) && !(Number(t_freeze_f) !== 0 && Number(hif_btu_lb) > 0 && Number(cp_below) > 0)) return { error: "Freezing a product needs its freeze point, latent heat and frozen specific heat; enter all three (or none for a load that stays unfrozen)." };
  const mass = Number(mass_lb) || 0;
  const cpa = Number(cp_above) || 0;
  const tEnter = Number(t_enter_f);
  const tStore = Number(t_storage_f);
  const tFreeze = Number(t_freeze_f) || 0;
  const hif = Number(hif_btu_lb) || 0;
  const cpb = Number(cp_below) || 0;
  const hrs = Number(hours) || 0;
  if (!(mass > 0)) return { error: "Product mass must be positive (lb)." };
  if (!(cpa > 0)) return { error: "Specific heat above freezing must be positive (Btu/lb-F)." };
  if (!Number.isFinite(tEnter) || !Number.isFinite(tStore)) return { error: "Enter valid temperatures (F)." };
  if (!(hrs > 0)) return { error: "Pull-down time must be positive (hr)." };
  if (tEnter < tStore) return { error: "The product must enter warmer than storage (this is a cooling load)." };
  const freezing = tFreeze !== 0 && tStore < tFreeze && hif > 0;
  let q_btu;
  if (freezing && tEnter <= tFreeze) {
    // Already frozen on arrival: only the frozen product's sensible cooling. Until 2026-09-26 it was still charged the
    // full latent heat (veal entering at 20 F read 95,920 Btu where about 7,800 is right).
    if (!(cpb > 0)) return { error: "Product enters already frozen: enter the specific heat below freezing." };
    q_btu = mass * cpb * (tEnter - tStore);
  } else if (freezing) {
    q_btu = mass * cpa * (tEnter - tFreeze) + mass * hif + mass * cpb * (tFreeze - tStore);
  } else {
    q_btu = mass * cpa * (tEnter - tStore);
  }
  const rate_btuh = q_btu / hrs;
  const latent_included = freezing && tEnter > tFreeze;
  return {
    q_btu, rate_btuh, freezing, latent_included,
    note: "Product pull-down (cooling) load: the heat to bring the product from its entering temperature to storage over the pull-down period. Above freezing it is a single sensible term mass x cp x deltaT; for a freezer it is the sensible cooling to the freezing point, plus the latent heat of fusion (the bulk of the load), plus the sensible cooling of the frozen product to storage. The rate = total heat / the pull-down hours (commonly 24) is the product contribution to the box load. Respiration heat of live produce is a separate, smaller add. A sizing aid; the product property tables (ASHRAE Refrigeration) govern.",
  };
}
export const productPullDownLoadExample = { inputs: { mass_lb: 2000, cp_above: 0.9, t_enter_f: 80, t_storage_f: 35, t_freeze_f: 0, hif_btu_lb: 0, cp_below: 0, hours: 24 } };
function _v433renderProductPullDownLoad(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Product pull-down load (ASHRAE Refrigeration): above freezing Q = m cp deltaT; for a freezer Q = sensible-to-freezing + m x latent heat of fusion + sensible-of-frozen (product entering at or below its freezing point: m cp_below (t_enter - t_storage), no latent term); rate = Q / pull-down hours. A sizing aid; the product property tables govern.";
  const mass = makeNumber("Product mass (lb)", "ppd-m", { step: "any", min: "0" });
  const cpa = makeNumber("Specific heat above freezing (Btu/lb-F)", "ppd-cpa", { step: "any", min: "0" });
  const tEnter = makeNumber("Entering temperature (°F)", "ppd-te", { step: "any" });
  const tStore = makeNumber("Storage (target) temperature (°F)", "ppd-ts", { step: "any" });
  const tFreeze = makeNumber("Freezing point (°F, optional for freezers)", "ppd-tf", { step: "any" });
  const hif = makeNumber("Latent heat of fusion (Btu/lb, optional)", "ppd-hif", { step: "any", min: "0" });
  const cpb = makeNumber("Specific heat below freezing (Btu/lb-F, optional)", "ppd-cpb", { step: "any", min: "0" });
  const hrs = makeNumber("Pull-down time (hr)", "ppd-h", { step: "any", min: "0" });
  for (const f of [mass, cpa, tEnter, tStore, tFreeze, hif, cpb, hrs]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { mass.input.value = "2000"; cpa.input.value = "0.9"; tEnter.input.value = "80"; tStore.input.value = "35"; tFreeze.input.value = ""; hif.input.value = ""; cpb.input.value = ""; hrs.input.value = "24"; update(); });
  const oQ = makeOutputLine(outputRegion, "Total heat to remove", "ppd-out-q");
  const oR = makeOutputLine(outputRegion, "Load rate", "ppd-out-r");
  const oNote = makeOutputLine(outputRegion, "Note", "ppd-out-n");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeProductPullDownLoad({ mass_lb: readNum(mass.input), cp_above: readNum(cpa.input), t_enter_f: tEnter.input.value === "" ? null : readNum(tEnter.input), t_storage_f: tStore.input.value === "" ? null : readNum(tStore.input), t_freeze_f: readNum(tFreeze.input), hif_btu_lb: readNum(hif.input), cp_below: readNum(cpb.input), hours: readNum(hrs.input) }); stepsFor(outputRegion, inputRegion, ["mass_lb", "cp_above", "t_enter_f", "t_storage_f", "t_freeze_f", "hif_btu_lb", "cp_below", "hours"], r);
    if (r.error) { oQ.textContent = r.error; oR.textContent = "-"; oNote.textContent = ""; return; }
    oQ.textContent = fmt(r.q_btu, 0) + " Btu" + (r.latent_included ? " (incl. latent freezing)" : "");
    oR.textContent = fmt(r.rate_btuh, 0) + " Btu/hr";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [mass, cpa, tEnter, tStore, tFreeze, hif, cpb, hrs]) f.input.addEventListener("input", update);
}
REFRIGERANT_RENDERERS["product-pull-down-load"] = _v433renderProductPullDownLoad;

// product-pull-down-time: inverse of product-pull-down-load. The forward tile
// gives rate = Q / hours; given the refrigeration capacity dedicated to the
// product load, the pull-down time is hours = Q / capacity. Q (with the freezer
// latent branch) is reused from computeProductPullDownLoad at hours = 1.
// dims: in { mass_lb: M, cp_above: dimensionless, t_enter_f: T, t_storage_f: T, t_freeze_f: T, hif_btu_lb: dimensionless, cp_below: dimensionless, capacity_btuh: M L^2 T^-3 } out: { hours: T, q_btu: M L^2 T^-2, rate_btuh: M L^2 T^-3 }
export function computeProductPullDownTime({ mass_lb = 0, cp_above = 0, t_enter_f = null, t_storage_f = null, t_freeze_f = 0, hif_btu_lb = 0, cp_below = 0, capacity_btuh = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const cap = Number(capacity_btuh) || 0;
  if (!(cap > 0)) return { error: "Available refrigeration capacity must be positive (Btu/hr)." };
  const base = computeProductPullDownLoad({ mass_lb, cp_above, t_enter_f, t_storage_f, t_freeze_f, hif_btu_lb, cp_below, hours: 1 });
  if (base.error) return { error: base.error };
  if (!(base.q_btu > 0)) return { error: "Pull-down heat is not positive; the product must enter warmer than storage." };
  const hours = base.q_btu / cap;
  return {
    hours, q_btu: base.q_btu, rate_btuh: cap, freezing: base.freezing, latent_included: base.latent_included,
    note: "Pull-down time = total product heat / the refrigeration capacity dedicated to product load. Q above freezing is a single sensible term m x cp x deltaT; for a freezer it adds the latent heat of fusion (the bulk) plus the sensible cooling of the frozen product. If the time exceeds the design window (commonly 24 h), add capacity or stage the loading. A sizing aid; the product property tables (ASHRAE Refrigeration) govern.",
  };
}
export const productPullDownTimeExample = { inputs: { mass_lb: 2000, cp_above: 0.9, t_enter_f: 80, t_storage_f: 35, capacity_btuh: 3375 } };
function _v698renderProductPullDownTime(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Product pull-down time (ASHRAE Refrigeration): hours = Q / capacity, with Q = m cp deltaT above freezing, or sensible-to-freezing + m x latent heat of fusion + sensible-of-frozen for a freezer; product entering at or below its freezing point is charged only m cp_below (t_enter - t_storage), no latent term. A sizing aid; the product property tables govern.";
  const mass = makeNumber("Product mass (lb)", "ppt-m", { step: "any", min: "0" });
  const cpa = makeNumber("Specific heat above freezing (Btu/lb-F)", "ppt-cpa", { step: "any", min: "0" });
  const tEnter = makeNumber("Entering temperature (°F)", "ppt-te", { step: "any" });
  const tStore = makeNumber("Storage (target) temperature (°F)", "ppt-ts", { step: "any" });
  const tFreeze = makeNumber("Freezing point (°F, optional for freezers)", "ppt-tf", { step: "any" });
  const hif = makeNumber("Latent heat of fusion (Btu/lb, optional)", "ppt-hif", { step: "any", min: "0" });
  const cpb = makeNumber("Specific heat below freezing (Btu/lb-F, optional)", "ppt-cpb", { step: "any", min: "0" });
  const cap = makeNumber("Refrigeration capacity for product (Btu/hr)", "ppt-cap", { step: "any", min: "0" });
  for (const f of [mass, cpa, tEnter, tStore, tFreeze, hif, cpb, cap]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { mass.input.value = "2000"; cpa.input.value = "0.9"; tEnter.input.value = "80"; tStore.input.value = "35"; tFreeze.input.value = ""; hif.input.value = ""; cpb.input.value = ""; cap.input.value = "3375"; update(); });
  const oH = makeOutputLine(outputRegion, "Pull-down time", "ppt-out-h");
  const oQ = makeOutputLine(outputRegion, "Total heat to remove", "ppt-out-q");
  const oNote = makeOutputLine(outputRegion, "Note", "ppt-out-n");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeProductPullDownTime({ mass_lb: readNum(mass.input), cp_above: readNum(cpa.input), t_enter_f: tEnter.input.value === "" ? null : readNum(tEnter.input), t_storage_f: tStore.input.value === "" ? null : readNum(tStore.input), t_freeze_f: readNum(tFreeze.input), hif_btu_lb: readNum(hif.input), cp_below: readNum(cpb.input), capacity_btuh: readNum(cap.input) }); stepsFor(outputRegion, inputRegion, ["mass_lb", "cp_above", "t_enter_f", "t_storage_f", "t_freeze_f", "hif_btu_lb", "cp_below", "capacity_btuh"], r);
    if (r.error) { oH.textContent = r.error; oQ.textContent = "-"; oNote.textContent = ""; return; }
    oH.textContent = fmt(r.hours, 1) + " hr";
    oQ.textContent = fmt(r.q_btu, 0) + " Btu" + (r.latent_included ? " (incl. latent freezing)" : "");
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [mass, cpa, tEnter, tStore, tFreeze, hif, cpb, cap]) f.input.addEventListener("input", update);
}
REFRIGERANT_RENDERERS["product-pull-down-time"] = _v698renderProductPullDownTime;

// dims: in { box_temp_f: T, sst_f: T } out: { dtd: T, capacity_at_dtd_btuh: M L^2 T^-3, capacity_at_rating_btuh: M L^2 T^-3, capacity_ratio: dimensionless, td_required_f: T, ua_ratio_vs_rating: dimensionless, ua_required_btuh_f: M L^2 T^-4 }
export function computeEvaporatorTdDtd({ box_temp_f = null, sst_f = null, design_load_btuh = 0, coil_ua_btuh_f = 0, rating_td_f = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // 0 F is a real box or suction temperature, so a blank cannot stand in for it.
  if ([box_temp_f, sst_f].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the box and saturated suction temperatures (F)." };
  const box = Number(box_temp_f);
  const sst = Number(sst_f);
  if (!Number.isFinite(box) || !Number.isFinite(sst)) return { error: "Enter valid temperatures (F)." };
  const dtd = box - sst;
  if (!(dtd > 0)) return { error: "Saturated suction must be below the box temperature (a positive TD is required)." };
  let band;
  // Heatcraft Engineering Manual H-ENGM0408 p. 21 classes: 7-9 F TD ~90% RH, 10-12 F 80-85% (packaged meats),
  // 12-16 F 65-80%, 17-22 F 50-65%. Until 2026-09-26 a 10 F TD read "~90% RH (produce)" and 12-16 F "75-80% (meat)".
  if (dtd < 10) band = "~90% RH (7-9 F TD: produce, flowers, cut greens)";
  else if (dtd <= 12) band = "~80-85% RH (10-12 F TD: general cooler, packaged meats)";
  else if (dtd <= 16) band = "~65-80% RH (12-16 F TD)";
  else if (dtd <= 22) band = "~50-65% RH (17-22 F TD: low-humidity storage)";
  else band = "<50% RH (TD above the 22 F coil-selection classes)";
  // spec-v1486 (CUT to this tile): coil capacity is very nearly LINEAR in TD,
  // Q = UA x TD, which is the arithmetic behind the humidity band above. That
  // linearity is what makes a low-TD coil expensive: halving the TD doubles the
  // surface needed for the same load. All three of these inputs default to
  // zero, and at zero the answer above is exactly what it was before.
  const has_ua = coil_ua_btuh_f > 0;
  const capacity_at_dtd_btuh = has_ua ? coil_ua_btuh_f * dtd : 0;
  const has_rating_td = has_ua && rating_td_f > 0;
  const capacity_at_rating_btuh = has_rating_td ? coil_ua_btuh_f * rating_td_f : 0;
  const capacity_ratio = has_rating_td ? dtd / rating_td_f : 0;
  const has_load = design_load_btuh > 0;
  // The two questions a coil selection actually asks: does this coil carry the
  // load at this TD, and what TD would it need to.
  const load_met = has_ua && has_load && capacity_at_dtd_btuh >= design_load_btuh * (1 - 1e-9);
  const ua_required_btuh_f = has_load ? design_load_btuh / dtd : 0;
  const td_required_f = has_ua && has_load ? design_load_btuh / coil_ua_btuh_f : 0;
  const ua_ratio_vs_rating = has_rating_td && ua_required_btuh_f > 0 ? ua_required_btuh_f / coil_ua_btuh_f : 0;
  const capacity_verdict = !has_ua
    ? "(no coil UA entered)"
    : has_load
      ? (load_met
        ? "the coil makes " + fmt(capacity_at_dtd_btuh, 0) + " BTU/h at this TD against " + aFig(fmt(design_load_btuh, 0)) + " BTU/h load -- it carries it, and would still do so down to " + aFig(fmt(td_required_f, 1)) + " F TD"
        : "the coil makes only " + fmt(capacity_at_dtd_btuh, 0) + " BTU/h at this TD against " + aFig(fmt(design_load_btuh, 0)) + " BTU/h load -- it needs " + aFig(fmt(td_required_f, 1)) + " F TD to carry it, or " + fmt(ua_required_btuh_f, 0) + " BTU/h-F of UA at the TD entered")
      : "the coil makes " + fmt(capacity_at_dtd_btuh, 0) + " BTU/h at this TD";
  const rating_verdict = !has_rating_td
    ? "(no rating TD entered)"
    : "at its " + fmt(rating_td_f, 1) + " F rating TD the same coil makes " + fmt(capacity_at_rating_btuh, 0) + " BTU/h, so running it at " + fmt(dtd, 1) + " F delivers " + fmt(capacity_ratio * 100, 0) + "% of the rated capacity -- capacity is linear in TD, which is what a lower TD costs in coil";
  if (![capacity_at_dtd_btuh, capacity_at_rating_btuh, ua_required_btuh_f, td_required_f].every(Number.isFinite)) return { error: "Evaporator capacity math is not a finite value." };
  return {
    dtd, band,
    has_ua, capacity_at_dtd_btuh, has_rating_td, capacity_at_rating_btuh, capacity_ratio,
    has_load, load_met, ua_required_btuh_f, td_required_f, ua_ratio_vs_rating,
    capacity_verdict, rating_verdict,
    note: "Evaporator design TD (DTD) = box temperature - the saturated suction temperature at the coil, the single number that sets the resulting box humidity. A small TD (a coil running close to the box temperature) holds a high relative humidity for produce and flowers; a large TD dries the air, which suits packaged or frozen goods but wilts produce. Heatcraft's coil-selection classes: 7-9 F TD ~90% RH, 10-12 F ~80-85% (packaged meats), 12-16 F ~65-80%, 17-22 F ~50-65%. Coil selection trades TD (humidity) against coil size (a smaller TD needs more coil). A selection aid; the coil manufacturer's rating at the design TD governs. Capacity is the other half of the same choice and it is very nearly LINEAR in TD: Q = UA x TD, so halving the TD roughly doubles the coil surface needed for the same load. That is why the cheap design is a high TD, and what it costs is water -- a colder coil surface condenses and freezes more moisture out of the room air, the room's relative humidity falls, and the product loses weight. For a produce cooler that weight loss is the revenue. In a freezer the same physics appears as frost: a high TD frosts the coil faster, which drives more defrost cycles, and each defrost puts heat into the room that the plant then removes again. Entering a coil UA and a design load reports the capacity at this TD, the capacity at the coil's own published rating TD for comparison, and the TD the coil would need to carry the load -- so the capital cost of a lower TD sits next to what it buys. Those three inputs are optional and default to zero; with them empty this is the TD and humidity band alone.",
  };
}
export const evaporatorTdDtdExample = { inputs: { box_temp_f: 35, sst_f: 25, design_load_btuh: 24000, coil_ua_btuh_f: 2600, rating_td_f: 12 } };
function _v434renderEvaporatorTdDtd(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Evaporator design TD (DTD) = box temperature - saturated suction temperature, which sets the box humidity: a small TD holds high RH (produce), a large TD dries the air (packaged/frozen). A selection aid; the coil manufacturer's rating at the design TD governs.";
  const box = makeNumber("Box (room) temperature (°F)", "etd-box", { step: "any" });
  const sst = makeNumber("Saturated suction temperature (°F)", "etd-sst", { step: "any" });
  const load = makeNumber("Design load (BTU/h, 0 to skip the capacity check)", "etd-load", { step: "any", min: "0" });
  const ua = makeNumber("Coil UA (BTU/h per °F, 0 to skip)", "etd-ua", { step: "any", min: "0" });
  const rtd = makeNumber("Coil published rating TD (°F, 0 to skip)", "etd-rtd", { step: "any", min: "0" });
  for (const f of [box, sst, load, ua, rtd]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { box.input.value = "35"; sst.input.value = "25"; load.input.value = "24000"; ua.input.value = "2600"; rtd.input.value = "12"; update(); });
  const oD = makeOutputLine(outputRegion, "Design TD (DTD)", "etd-out-d");
  const oB = makeOutputLine(outputRegion, "Expected humidity band", "etd-out-b");
  const oC = makeOutputLine(outputRegion, "Capacity at this TD", "etd-out-c");
  const oR = makeOutputLine(outputRegion, "Against the rating TD", "etd-out-r");
  const oNote = makeOutputLine(outputRegion, "Note", "etd-out-n");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeEvaporatorTdDtd({ box_temp_f: box.input.value === "" ? null : readNum(box.input), sst_f: sst.input.value === "" ? null : readNum(sst.input), design_load_btuh: readNum(load.input), coil_ua_btuh_f: readNum(ua.input), rating_td_f: readNum(rtd.input) }); stepsFor(outputRegion, inputRegion, ["box_temp_f", "sst_f", "design_load_btuh", "coil_ua_btuh_f", "rating_td_f"], r);
    if (r.error) { oD.textContent = r.error; oB.textContent = "-"; oC.textContent = "-"; oR.textContent = "-"; oNote.textContent = ""; return; }
    oD.textContent = fmt(r.dtd, 1) + " F";
    oB.textContent = r.band;
    oC.textContent = r.capacity_verdict;
    oR.textContent = r.rating_verdict;
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [box, sst, load, ua, rtd]) f.input.addEventListener("input", update);
}
REFRIGERANT_RENDERERS["evaporator-td-dtd"] = _v434renderEvaporatorTdDtd;

// ===================== spec-v586 C: liquid-line subcooling to prevent flash gas =====================
// dP_lift = static_gradient*lift. dP_total = dP_lift + friction. required_subcool = dP_total/pt_slope.
// dims: in { vertical_lift_ft: L, friction_dp_psi: M L^-1 T^-2, static_gradient: dimensionless, pt_slope: dimensionless } out: { dp_lift_psi: M L^-1 T^-2, dp_total_psi: M L^-1 T^-2, required_subcool_f: T }
export function computeFlashGasSubcool({ vertical_lift_ft = 0, friction_dp_psi = 0, static_gradient = 0.43, pt_slope = 5 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const lift = Number(vertical_lift_ft) || 0;
  const friction = Number(friction_dp_psi) || 0;
  const grad = Number(static_gradient) || 0;
  const slope = Number(pt_slope) || 0;
  if (lift < 0) return { error: "Vertical lift cannot be negative (ft)." };
  if (friction < 0) return { error: "Friction pressure drop cannot be negative (psi)." };
  if (grad < 0) return { error: "Static gradient cannot be negative (psi/ft)." };
  if (!(slope > 0)) return { error: "Pressure-temperature slope must be positive (psi/degF)." };
  const dp_lift_psi = grad * lift;
  const dp_total_psi = dp_lift_psi + friction;
  const required_subcool_f = dp_total_psi / slope;
  // Against the 8-12 F a TXV system is typically charged to. Until 2026-11-07 a `meets_target`
  // flag was true only INSIDE 8-12, so a requirement under 8 F (the easy case) read as failing,
  // and the page never said when the requirement passed 12 F, which is when the line flashes.
  const typical_charge_covers = required_subcool_f <= 12 + 1e-9 * 12;
  const verdict = required_subcool_f <= 8 + 1e-9 * 8
    ? "inside what a typical 8-12 F charge already holds; confirm it at the metering device"
    : typical_charge_covers
      ? "in the upper part of the typical 8-12 F range; charge toward the top of it and confirm at the metering device"
      : "MORE than a typical 8-12 F charge holds, so the liquid will flash at a normal charge; cut the lift or the friction, or provide the extra subcooling the manufacturer allows";
  return {
    dp_lift_psi, dp_total_psi, required_subcool_f, typical_charge_covers, verdict,
    note: "Techs often credit only the friction and forget the 0.43 psi/ft vertical-lift column, which dominates on a tall riser. Liquid-line heat gain also flashes liquid. Subcooling should be measured at the metering device, not the condenser outlet. The ~5 psi/degF P-T slope (R-410A near 100 F condensing) steepens at higher condensing pressure and flattens at lower; enter the slope at the actual condensing temperature. Add margin to reach the 8 to 12 F field target. The manufacturer data and the actual refrigerant govern - a design aid, not a commissioning measurement.",
  };
}
export const flashGasSubcoolExample = { inputs: { vertical_lift_ft: 40, friction_dp_psi: 15, static_gradient: 0.43, pt_slope: 5 } };
function _v586renderFlashGasSubcool(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: A design aid, not a commissioning measurement; the manufacturer data and the actual refrigerant govern. Citation: ASHRAE Refrigeration Handbook / refrigerant piping guides liquid-line subcooling to prevent flash gas, by name. dP_lift = static_gradient x lift (0.43 psi/ft R-410A liquid); dP_total = dP_lift + friction; required_subcool = dP_total / pt_slope (~5 psi/degF R-410A near condensing). Techs often forget the vertical-lift column that dominates on a tall riser; measure subcooling at the metering device, add margin to the 8-12 F field target.";
  const lift = makeNumber("Vertical liquid lift (ft, evap above condenser)", "fgs-lift", { step: "any", min: "0" });
  const friction = makeNumber("Liquid-line friction drop (psi)", "fgs-fric", { step: "any", min: "0" });
  const grad = makeNumber("Static gradient (psi/ft, 0.43 R-410A liquid)", "fgs-grad", { step: "any", min: "0" });
  const slope = makeNumber("P-T slope near condensing (psi/°F, ~5 R-410A)", "fgs-slope", { step: "any", min: "0" });
  for (const f of [lift, friction, grad, slope]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { lift.input.value = "40"; friction.input.value = "15"; grad.input.value = "0.43"; slope.input.value = "5"; update(); });
  const oLift = makeOutputLine(outputRegion, "Static-lift pressure drop", "fgs-out-lift");
  const oTotal = makeOutputLine(outputRegion, "Total pressure drop", "fgs-out-total");
  const oSub = makeOutputLine(outputRegion, "Required subcooling", "fgs-out-sub");
  const oNote = makeOutputLine(outputRegion, "Note", "fgs-out-note");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeFlashGasSubcool({ vertical_lift_ft: readNum(lift.input), friction_dp_psi: readNum(friction.input), static_gradient: grad.input.value === "" ? 0.43 : readNum(grad.input), pt_slope: slope.input.value === "" ? 5 : readNum(slope.input) }); stepsFor(outputRegion, inputRegion, ["vertical_lift_ft", "friction_dp_psi", "static_gradient", "pt_slope"], r);
    if (r.error) { oLift.textContent = r.error; oTotal.textContent = "-"; oSub.textContent = "-"; oNote.textContent = ""; return; }
    oLift.textContent = fmt(r.dp_lift_psi, 1) + " psi";
    oTotal.textContent = fmt(r.dp_total_psi, 1) + " psi";
    oSub.textContent = fmt(r.required_subcool_f, 1) + " F minimum -- " + r.verdict;
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [lift, friction, grad, slope]) f.input.addEventListener("input", update);
}
REFRIGERANT_RENDERERS["flash-gas-subcool"] = _v586renderFlashGasSubcool;

// ===================== spec-v792 C: compressor theoretical displacement =====================
// Swept-volume geometry: each cylinder sweeps (pi/4) D^2 L per revolution; times cylinders times
// RPM is the volumetric flow rate at 100% volumetric efficiency. Divide in^3/min by 1728 for CFM.
// dims: in { bore_in: L, stroke_in: L, cylinders: dimensionless, rpm: T^-1 } out: { displacement_cid_per_rev: L^3, displacement_cfm: L^3 T^-1, displacement_cid_per_min: L^3 T^-1 }
export function computeCompressorDisplacement({ bore_in = 0, stroke_in = 0, cylinders = 0, rpm = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A count of things is whole: fractional entries passed silently until 2026-11-15.
  if (cylinders != null && cylinders !== "" && !Number.isInteger(Number(cylinders))) return { error: "Number of cylinders must be a whole number." };
  const bore = Number(bore_in) || 0;
  const stroke = Number(stroke_in) || 0;
  const n = Number(cylinders) || 0;
  const speed = Number(rpm) || 0;
  if (!(bore > 0)) return { error: "Bore must be positive (in)." };
  if (!(stroke > 0)) return { error: "Stroke must be positive (in)." };
  if (!(n >= 1)) return { error: "Cylinder count must be at least 1." };
  if (!(speed > 0)) return { error: "Speed must be positive (RPM)." };
  const displacement_cid_per_rev = (Math.PI / 4) * bore * bore * stroke * n;
  const displacement_cid_per_min = displacement_cid_per_rev * speed;
  const displacement_cfm = displacement_cid_per_min / 1728;
  if (![displacement_cid_per_rev, displacement_cfm].every(Number.isFinite)) return { error: "Compressor-displacement math is not a finite value." };
  return {
    displacement_cid_per_rev, displacement_cid_per_min, displacement_cfm,
    note: "Theoretical (swept) displacement of a reciprocating compressor: each cylinder sweeps (pi/4) x bore^2 x stroke per revolution, so the pumped volume is (pi/4) x bore^2 x stroke x cylinders x RPM, converted to CFM by dividing in^3/min by 1728. This is the DISPLACEMENT at 100% volumetric efficiency -- the actual delivered (suction) volume is this times the volumetric efficiency, which falls as the compression ratio rises (clearance-volume re-expansion), as valves and rings leak, and as the suction gas heats up, so a real compressor moves noticeably less. It is the geometric ceiling the pumping capacity is measured against and the number to compare two compressors on. Reciprocating positive-displacement only; scroll, screw, and rotary machines have their own displacement definitions. A comparison figure; the compressor's rated capacity at the operating condition governs.",
  };
}
export const compressorDisplacementExample = { inputs: { bore_in: 2.0, stroke_in: 1.5, cylinders: 4, rpm: 1750 } };
function _v792renderCompressorDisplacement(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: reciprocating compressor theoretical displacement (ASHRAE Refrigeration; positive-displacement swept-volume geometry): displacement = (pi/4) x bore^2 x stroke x cylinders x RPM, / 1728 for CFM. This is the 100%-volumetric-efficiency ceiling; actual delivered volume = displacement x volumetric efficiency, which drops with compression ratio, leakage, and suction superheat. Reciprocating only. A comparison figure; the rated capacity at the operating condition governs.";
  const bore = makeNumber("Bore (in)", "cdisp-bore", { step: "any", min: "0" });
  const stroke = makeNumber("Stroke (in)", "cdisp-stroke", { step: "any", min: "0" });
  const cyl = makeNumber("Number of cylinders", "cdisp-cyl", { step: "1", min: "1" });
  const rpm = makeNumber("Speed (RPM)", "cdisp-rpm", { step: "any", min: "0" });
  for (const f of [bore, stroke, cyl, rpm]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { bore.input.value = "2.0"; stroke.input.value = "1.5"; cyl.input.value = "4"; rpm.input.value = "1750"; update(); });
  const oR = makeOutputLine(outputRegion, "Displacement per revolution", "cdisp-out-r");
  const oC = makeOutputLine(outputRegion, "Theoretical displacement", "cdisp-out-c");
  const oNote = makeOutputLine(outputRegion, "Note", "cdisp-out-n");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeCompressorDisplacement({ bore_in: readNum(bore.input), stroke_in: readNum(stroke.input), cylinders: readNum(cyl.input), rpm: readNum(rpm.input) }); stepsFor(outputRegion, inputRegion, ["bore_in", "stroke_in", "cylinders", "rpm"], r);
    if (r.error) { oR.textContent = r.error; oC.textContent = "-"; oNote.textContent = ""; return; }
    oR.textContent = fmt(r.displacement_cid_per_rev, 2) + " in^3/rev";
    oC.textContent = fmt(r.displacement_cfm, 2) + " CFM (" + fmt(r.displacement_cid_per_min, 0) + " in^3/min) at 100% VE";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [bore, stroke, cyl, rpm]) f.input.addEventListener("input", update);
}
REFRIGERANT_RENDERERS["compressor-displacement"] = _v792renderCompressorDisplacement;

// ===================== spec-v861: line-set length refrigerant charge adder =====================
// dims: in { lineset_length_ft: L, factory_charge_length_ft: L, rate_oz_per_ft: M L^-1 } out: { extra_oz: M, extra_lb: M }
export function computeRefrigerantLinesetChargeAdjust({ lineset_length_ft = 60, factory_charge_length_ft = 15, rate_oz_per_ft = 0.6 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(lineset_length_ft > 0)) return { error: "Line-set length must be positive (ft)." };
  if (!(rate_oz_per_ft > 0)) return { error: "Charge rate must be positive (oz/ft)." };
  if (factory_charge_length_ft < 0) return { error: "Factory length cannot be negative (ft)." };
  const extra_oz = Math.max(0, lineset_length_ft - factory_charge_length_ft) * rate_oz_per_ft;
  const extra_lb = extra_oz / 16;
  if (![extra_oz, extra_lb].every(Number.isFinite)) return { error: "Charge-adder math is not a finite value." };
  return {
    extra_oz,
    extra_lb,
    note: "The per-foot rate and the factory pre-charge length come from the equipment nameplate - they vary by refrigerant and liquid-line size (R-410A on a 3/8 in liquid line runs about 0.6 oz/ft). Only the liquid line adds meaningful charge. Over- or under-charging cuts capacity and drives callbacks; the total is weighed in, not guessed.",
  };
}

export const refrigerantLinesetChargeAdjustExample = { inputs: { lineset_length_ft: 60, factory_charge_length_ft: 15, rate_oz_per_ft: 0.6 } };

function _v861renderRefrigerantLinesetChargeAdjust(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: charge-adder identity by name. extra = max(0, actual line-set length - factory pre-charge length) x rate (oz/ft). The rate and factory length come from the nameplate; only the liquid line adds meaningful charge, and the total is weighed in.";
  const ll = makeNumber("Actual line-set length (ft)", "rlc-ll", { step: "any", min: "0" });
  const fl = makeNumber("Factory pre-charge length (ft)", "rlc-fl", { step: "any", min: "0" });
  const rt = makeNumber("Charge rate (oz/ft)", "rlc-rt", { step: "any", min: "0" });
  for (const f of [ll, fl, rt]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { ll.input.value = "60"; fl.input.value = "15"; rt.input.value = "0.6"; update(); });
  const oOz = makeOutputLine(outputRegion, "Refrigerant to add", "rlc-out-oz");
  const update = debounce(() => {
    const r = computeRefrigerantLinesetChargeAdjust({
      lineset_length_ft: ll.input.value === "" ? 60 : Number(ll.input.value), factory_charge_length_ft: fl.input.value === "" ? 15 : Number(fl.input.value),
      rate_oz_per_ft: rt.input.value === "" ? 0.6 : Number(rt.input.value),
    }); stepsFor(outputRegion, inputRegion, ["lineset_length_ft", "factory_charge_length_ft", "rate_oz_per_ft"], r);
    if (r.error) { oOz.textContent = r.error; return; }
    oOz.textContent = fmt(r.extra_oz, 1) + " oz (" + fmt(r.extra_lb, 2) + " lb)";
  }, DEBOUNCE_MS);
  for (const f of [ll, fl, rt]) f.input.addEventListener("input", update);
}
REFRIGERANT_RENDERERS["refrigerant-lineset-charge-adjust"] = _v861renderRefrigerantLinesetChargeAdjust;

// ===================== spec-v978: reciprocating compressor volumetric efficiency (clearance re-expansion) =====================
// dims: in { clearance_ratio: dimensionless, suction_pressure_psia: M L^-1 T^-2, discharge_pressure_psia: M L^-1 T^-2, polytropic_exponent: dimensionless } out: { compression_ratio: dimensionless, volumetric_efficiency_pct: dimensionless }
export function computeCompressorVolumetricEfficiency({ clearance_ratio = 0.045, suction_pressure_psia = 70, discharge_pressure_psia = 300, polytropic_exponent = 1.11 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(clearance_ratio) > 0.5) return { error: "Clearance is a ratio (0.045 for 4.5%), not a percent." };
  if (!(clearance_ratio >= 0)) return { error: "Clearance ratio cannot be negative." };
  if (!(suction_pressure_psia > 0)) return { error: "Suction pressure must be positive (psia)." };
  if (!(discharge_pressure_psia > suction_pressure_psia)) return { error: "Discharge pressure must exceed suction pressure (compression ratio > 1)." };
  if (!(polytropic_exponent > 0)) return { error: "Polytropic exponent must be positive." };
  // Clearance-volume re-expansion: the clearance gas re-expands on the suction stroke, cutting the intake.
  const compression_ratio = discharge_pressure_psia / suction_pressure_psia;
  const volumetric_efficiency_pct = 100 * (1 + clearance_ratio - clearance_ratio * Math.pow(compression_ratio, 1 / polytropic_exponent));
  if (![compression_ratio, volumetric_efficiency_pct].every(Number.isFinite)) return { error: "Volumetric-efficiency math is not a finite value." };
  if (!(volumetric_efficiency_pct > 0)) return { error: "At this compression ratio and clearance the re-expanding gas fills the whole stroke: the compressor pumps nothing. Reduce the ratio or stage the compression." };
  return {
    compression_ratio,
    volumetric_efficiency_pct,
    note: "The clearance (theoretical) volumetric efficiency of a reciprocating compressor -- the fraction of its swept volume it actually draws in as fresh suction vapor, the number the compressor-displacement tile names as a gap. At the top of the stroke a small CLEARANCE volume of high-pressure gas is trapped; on the down-stroke it re-expands and fills part of the cylinder before the suction valve can open, so less fresh vapor is admitted. VE = 1 + C - C x (Pd/Ps)^(1/n), where C is the clearance ratio (clearance volume / swept volume, typically 0.03-0.06), Pd/Ps is the absolute compression ratio, and n is the polytropic re-expansion exponent (about 1.11 for R-22, 1.16 for R-410A). A 0.045-clearance machine at a 300/70 = 4.3 compression ratio (R-22) has a clearance VE of about 88%; push the head pressure up (a dirty condenser, a hot day) and the compression ratio and the re-expansion loss BOTH rise, so VE and capacity fall -- the reason a compressor pumps far less on a high-ratio day. This is the CLEARANCE VE only; the real (actual) VE is lower still because suction-gas superheating, valve and ring leakage, and pressure drop across the valves each subtract a few more points, so field capacity runs below this. Multiply the swept displacement by VE for the actual pumped suction volume. A reciprocating-compressor model; the manufacturer's rated capacity at the operating condition governs.",
  };
}

export const compressorVolumetricEfficiencyExample = { inputs: { clearance_ratio: 0.045, suction_pressure_psia: 70, discharge_pressure_psia: 300, polytropic_exponent: 1.11 } };

function _v978renderCompressorVolumetricEfficiency(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: reciprocating compressor clearance volumetric efficiency (ASHRAE Refrigeration / Dossat clearance re-expansion), by name. VE = 1 + C - C x (Pd/Ps)^(1/n); C = clearance ratio (~0.03-0.06), n = polytropic exponent (~1.11 R-22, 1.16 R-410A). Clearance VE only -- superheat, leakage, and valve drop lower the actual VE further. The rated capacity at the operating condition governs.";
  const cl = makeNumber("Clearance ratio (~0.03-0.06)", "cve-cl", { step: "any", min: "0" });
  const sp = makeNumber("Suction pressure (psia)", "cve-sp", { step: "any", min: "0" });
  const dp = makeNumber("Discharge pressure (psia)", "cve-dp", { step: "any", min: "0" });
  const nn = makeNumber("Polytropic exponent n (~1.11 R-22)", "cve-nn", { step: "any", min: "0" });
  for (const f of [cl, sp, dp, nn]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cl.input.value = "0.045"; sp.input.value = "70"; dp.input.value = "300"; nn.input.value = "1.11"; update(); });
  const oC = makeOutputLine(outputRegion, "Compression ratio", "cve-out-c");
  const oV = makeOutputLine(outputRegion, "Clearance volumetric efficiency", "cve-out-v");
  const update = debounce(() => {
    const r = computeCompressorVolumetricEfficiency({
      clearance_ratio: cl.input.value === "" ? 0.045 : Number(cl.input.value), suction_pressure_psia: sp.input.value === "" ? 70 : Number(sp.input.value),
      discharge_pressure_psia: dp.input.value === "" ? 300 : Number(dp.input.value), polytropic_exponent: nn.input.value === "" ? 1.11 : Number(nn.input.value),
    }); stepsFor(outputRegion, inputRegion, ["clearance_ratio", "suction_pressure_psia", "discharge_pressure_psia", "polytropic_exponent"], r);
    if (r.error) { oC.textContent = r.error; oV.textContent = "-"; return; }
    oC.textContent = fmt(r.compression_ratio, 2) + ":1";
    oV.textContent = fmt(r.volumetric_efficiency_pct, 1) + "% (clearance only; actual is lower)";
  }, DEBOUNCE_MS);
  for (const f of [cl, sp, dp, nn]) f.input.addEventListener("input", update);
}
REFRIGERANT_RENDERERS["compressor-volumetric-efficiency"] = _v978renderCompressorVolumetricEfficiency;

// ===========================================================================
// spec-v1413, v1414, v1417, v1418, v1419: the refrigeration-service half of
// the 2026-08-26 trade-expansion Group C band. See scope-trade-expansion.md.
// (The two air- and water-side control tiles live in calc-hvacservice.js.)
// ===========================================================================

// Compact renderer factory, copied from the sibling calc-hvacservice.js
// factory (number and select inputs; same schema shape). Non-exported, so it
// adds no v14 derivation-corpus row.
function _simpleRenderer(spec) {
  const _rlRender = function (inputRegion, outputRegion, citationEl) {
    citationEl.textContent = spec.citation;
    attachExampleButton(inputRegion, () => fillExample(spec.example));
    const fields = {};
    for (const f of spec.fields) {
      let field;
      if (f.kind === "select") field = makeSelect(f.label, f.id || f.key, f.options);
      else field = makeNumber(f.label, f.id || f.key, f.attrs || { step: "any", min: "0" });
      fields[f.key] = field;
      if (f.default !== undefined) {
        if (f.kind === "select") field.select.value = f.default;
        else field.input.value = String(f.default);
      }
      inputRegion.appendChild(field.wrap);
    }
    const outs = {};
    for (const o of spec.outputs) outs[o.key] = makeOutputLine(outputRegion, o.label, o.id);
    const _steps = makeStepsPanel(outputRegion);
    function fillExample(v) {
      for (const f of spec.fields) {
        if (v[f.key] === undefined) continue;
        if (f.kind === "select") fields[f.key].select.value = v[f.key];
        else fields[f.key].input.value = v[f.key];
      }
      update();
    }
    const update = debounce(() => {
      const params = {};
      for (const f of spec.fields) {
        if (f.kind === "select") params[f.key] = fields[f.key].select.value;
        // A field marked `required` passes null when blank, so the compute can
        // tell a cleared temperature from a typed 0.
        else params[f.key] = f.required && fields[f.key].input.value === "" ? null : fields[f.key].input.value === "" ? undefined : Number(fields[f.key].input.value);
      }
      const r = spec.compute(params); _steps.update(spec.fields, params, r);
      if (r.error) { for (const k of Object.keys(outs)) outs[k].textContent = "-"; outs[spec.outputs[0].key].textContent = r.error; return; }
      for (const o of spec.outputs) outs[o.key].textContent = o.value(r);
    }, DEBOUNCE_MS);
    for (const f of spec.fields) {
      const el = f.kind === "select" ? fields[f.key].select : fields[f.key].input;
      el.addEventListener(f.kind === "select" ? "change" : "input", update);
    }
  };

  _rlRender.schema = {
    inputs: (spec.fields || []).map((f) => ({ key: f.key, label: f.label, kind: f.kind ?? "number", options: f.options ?? null, default: f.default ?? null, attrs: f.attrs ?? (f.kind && f.kind !== "number" ? null : { step: "any", min: "0" }) })),
    // spec-v1964 disclosure: the default each calculator applies to a BLANK
    // box, so the steps panel can print it and the harness can count it per
    // tile. Deliberately NOT inside `inputs` -- describe_calculator reports
    // `default: null` for these, so the agent door keeps refusing a default
    // the page does not show. scripts/check-blank-defaults.mjs holds every
    // value to its compute's own signature.
    blankDefaults: Object.fromEntries((spec.fields || []).filter((f) => typeof f.whenBlank === "number").map((f) => [f.key, f.whenBlank])),
    outputs: (spec.outputs || []).map((o) => ({ key: o.key, label: o.label, unit: o.unit ?? null, format: o.value })),
    citation: spec.citation ?? null,
    scope: spec.scope ?? null,
  };
  return _rlRender;
}

// ===================== spec-v1413: TXV capacity correction and sizing =====================
// dims: in { nominal_tons: M L^2 T^-3, rated_dp_psi: M L^-1 T^-2, actual_dp_psi: M L^-1 T^-2, liquid_temp_factor: dimensionless, evaporator_load_tons: M L^2 T^-3 } out: { pressure_factor: dimensionless, installed_capacity_tons: M L^2 T^-3, sizing_ratio_pct: dimensionless }
export function computeTxvCapacityCheck({ nominal_tons = 0, rated_dp_psi = 100, actual_dp_psi = 0, liquid_temp_factor = 1.0, evaporator_load_tons = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(nominal_tons > 0)) return { error: "Nominal valve tonnage must be positive." };
  if (!(rated_dp_psi > 0)) return { error: "Rated pressure drop must be positive." };
  if (!(actual_dp_psi > 0)) return { error: "Actual pressure drop across the valve must be positive." };
  if (!(liquid_temp_factor > 0)) return { error: "Liquid-temperature correction factor must be positive." };
  if (!(evaporator_load_tons > 0)) return { error: "Evaporator design load must be positive." };
  // A TXV is an ORIFICE: flow follows the square root of the NET pressure difference across
  // it -- condensing less evaporating less distributor and line losses, not head pressure.
  const pressure_factor = Math.sqrt(actual_dp_psi / rated_dp_psi);
  const installed_capacity_tons = nominal_tons * liquid_temp_factor * pressure_factor;
  const sizing_ratio_pct = installed_capacity_tons / evaporator_load_tons * 100;
  const verdict = sizing_ratio_pct < 100 - 1e-9 * 100
    ? "UNDERSIZED at " + fmt(sizing_ratio_pct, 0) + "% of load: the valve starves the coil at design conditions -- high superheat, lost capacity, and a compressor that never satisfies"
    : sizing_ratio_pct <= 130 + 1e-9 * 130
      ? "inside the 100-130% window"
      : "OVERSIZED at " + fmt(sizing_ratio_pct, 0) + "% of load: the valve hunts -- it overfeeds, floods back, closes, starves, and cycles, and the symptom looks like a bad bulb rather than a sizing error";
  if (![pressure_factor, installed_capacity_tons, sizing_ratio_pct].every(Number.isFinite)) return { error: "TXV capacity math is not a finite value." };
  return {
    pressure_factor,
    installed_capacity_tons,
    sizing_ratio_pct,
    verdict,
    note: "What a thermostatic expansion valve actually delivers where it is installed, against the load it has to feed. A TXV is an orifice, so its flow follows the square root of the pressure difference across it -- and that is the NET difference, condensing pressure less evaporating pressure less the distributor and line losses, not the system's head pressure. A valve rated at 100 psi of drop passes about 10% more at 120 psi and 30% less at 50 psi. The liquid-temperature factor is the second correction and it runs the other way from intuition: colder, more subcooled liquid entering the valve carries more refrigerating effect per pound, so the valve delivers MORE tons for the same mass flow, gaining capacity below its rating temperature and losing it above. The sizing window is what the corrections are for. A valve under 100% of load starves the coil at design conditions, with high superheat, lost capacity, and a compressor that never satisfies. A valve much over 130% hunts: it overfeeds, floods back, closes, starves, and cycles, and the symptom looks like a bad bulb rather than a sizing error. A 3-ton valve rated at 100 psi and 100 F liquid, installed at 120 psi of drop with 90 F liquid, delivers 3.52 tons and sits at 117% of a 3-ton coil -- comfortable. Put the same valve on a low-ambient day when the drop collapses to 50 psi and it delivers 2.27 tons, 76% of load, and starves the coil. That is precisely why head-pressure control exists on systems that run in winter, and it is a valve problem before it is a compressor problem. A selection check; the valve manufacturer's published capacity tables at the actual conditions govern.",
  };
}

export const txvCapacityCheckExample = { inputs: { nominal_tons: 3.0, rated_dp_psi: 100, actual_dp_psi: 120, liquid_temp_factor: 1.07, evaporator_load_tons: 3.0 } };

REFRIGERANT_RENDERERS["txv-capacity-check"] = _simpleRenderer({
  citation: "Citation: thermostatic expansion valve capacity correction from the orifice relation -- capacity scales as the square root of the NET pressure drop across the valve -- with the manufacturer's liquid-temperature correction factor applied, by name. The 100-130% of load sizing window is standard refrigeration-service practice. The valve manufacturer's published capacity tables at the actual conditions govern.",
  example: txvCapacityCheckExample.inputs,
  fields: [
    { key: "nominal_tons", label: "Nominal valve capacity (tons)", kind: "number" },
    { key: "rated_dp_psi", label: "Rated pressure drop (psi)", kind: "number", whenBlank: 100 },
    { key: "actual_dp_psi", label: "Actual net pressure drop across the valve (psi)", kind: "number" },
    { key: "liquid_temp_factor", label: "Liquid-temperature correction factor", kind: "number", whenBlank: 1 },
    { key: "evaporator_load_tons", label: "Evaporator design load (tons)", kind: "number" },
  ],
  outputs: [
    { key: "f", id: "txvc-out-f", label: "Pressure-drop factor", value: (r) => fmt(r.pressure_factor, 3) },
    { key: "c", id: "txvc-out-c", label: "Installed capacity", value: (r) => fmt(r.installed_capacity_tons, 2) + " tons" },
    { key: "s", id: "txvc-out-s", label: "Sizing ratio", value: (r) => fmt(r.sizing_ratio_pct, 1) + " % of load" },
    { key: "v", id: "txvc-out-v", label: "Against the window", value: (r) => r.verdict },
    { key: "n", id: "txvc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeTxvCapacityCheck,
});

// ===================== spec-v1414: evaporator defrost heat and cycle time =====================
// dims: in { frost_lb: M, coil_temp_f: T, coil_mass_lb: M, coil_specific_heat: L^2 T^-2, coil_temp_rise_f: T, heater_btuh: M L^2 T^-3, defrost_efficiency: dimensionless, drain_temp_f: T } out: { sensible_btu: M L^2 T^-2, latent_btu: M L^2 T^-2, meltwater_btu: M L^2 T^-2, total_btu: M L^2 T^-2, defrost_min: T, box_gain_btu: M L^2 T^-2, coil_warmup_btu: M L^2 T^-2, latent_share_pct: dimensionless, defrost_hr: T }
export function computeDefrostCycleSizing({ frost_lb = 0, coil_temp_f = -10, coil_mass_lb = 0, coil_specific_heat = 0.10, coil_temp_rise_f = 0, heater_btuh = 0, defrost_efficiency = 0.8, drain_temp_f = 32 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null; 0 F is a real reading, so a blank cannot stand in for it.
  if ([coil_temp_f].some((x) => x === null || x === "")) return { error: "Enter the coil temperature at defrost start (F)." };
  if (Number(coil_temp_rise_f) > 0 && Number(coil_temp_f) + Number(coil_temp_rise_f) < 32) return { error: "The coil must rise past 32 F to melt the frost; the entered rise ends below freezing." };
  if (!(frost_lb > 0)) return { error: "Frost mass per cycle must be positive." };
  if (!(coil_temp_f < 32)) return { error: "The coil must start below 32 F, or there is no frost to melt." };
  if (!(coil_mass_lb >= 0)) return { error: "Coil mass cannot be negative." };
  if (!(coil_specific_heat > 0)) return { error: "Coil specific heat must be positive." };
  if (!(coil_temp_rise_f >= 0)) return { error: "Coil temperature rise cannot be negative." };
  if (!(heater_btuh > 0)) return { error: "Defrost heater rating must be positive." };
  if (!(defrost_efficiency > 0 && defrost_efficiency <= 1)) return { error: "Defrost efficiency must be between 0 and 1." };
  if (!(drain_temp_f >= 32)) return { error: "Melt-water drain temperature cannot be below 32 F." };
  // Three terms and they are NOT the same size: latent dominates at 144 BTU/lb, and the
  // coil warm-up term is the one that gets forgotten.
  const sensible_btu = frost_lb * 0.5 * (32 - coil_temp_f);
  const latent_btu = frost_lb * 144;
  // ORNL (Fricke & Sharma) Eq. 1 also warms the melt water to the drain
  // temperature; 32 F (the default) leaves that term out.
  const meltwater_btu = frost_lb * 1.0 * (drain_temp_f - 32);
  const coil_warmup_btu = coil_mass_lb * coil_specific_heat * coil_temp_rise_f;
  const useful_btu = sensible_btu + latent_btu + meltwater_btu + coil_warmup_btu;
  const total_btu = useful_btu / defrost_efficiency;
  const defrost_hr = total_btu / heater_btuh;
  const defrost_min = defrost_hr * 60;
  // Everything that is not melting frost is heat going into the box.
  const box_gain_btu = total_btu - useful_btu + coil_warmup_btu;
  const latent_share_pct = latent_btu / useful_btu * 100;
  if (![sensible_btu, latent_btu, coil_warmup_btu, total_btu, defrost_min].every(Number.isFinite)) return { error: "Defrost math is not a finite value." };
  return {
    sensible_btu,
    latent_btu,
    meltwater_btu,
    coil_warmup_btu,
    total_btu,
    defrost_hr,
    defrost_min,
    box_gain_btu,
    latent_share_pct,
    note: "How much heat a defrost takes and how long it runs, from the three terms that make it up. They are not the same size: melting the ice costs 144 BTU per pound against about 21 to warm that same ice from a freezer coil's temperature up to 32 F, so the latent term dominates -- but the coil warm-up term is the one that gets forgotten, and on a large coil with heavy fin stock it is real. Defrost efficiency captures everything that is NOT melting frost: heat going into the box instead of the coil, into the drain pan, and out through the insulation, and it varies so widely with coil, case and termination that it has to be entered -- the 80% default is optimistic, and ORNL's display-case study implies far lower for electric defrost. The last relation closes the loop, because frost accumulates at the coil's moisture removal rate, which is set by the box's latent load -- door openings, product respiration, infiltration. That determines how much frost is on the coil when defrost initiates, which determines how long defrost takes, so a box with heavy traffic needs more defrosts and each one is longer, and every minute of defrost is a minute of heat going into a freezer. A freezer coil at -10 F with 20 lb of frost, 60 lb of coil warmed 60 F, a 3 kW heater and 80% efficiency needs 4,575 BTU and runs 26.8 minutes, which lines up with the 20 to 30 minute terminations most controllers are set to. But halve the frost by fixing a door gasket and it falls to 14.7 minutes; double it and it climbs to 51.0. A fixed termination time is right for exactly one frost load, which is the argument for demand defrost. A sizing estimate; the manufacturer's defrost data and a measured coil temperature at termination govern.",
  };
}

export const defrostCycleSizingExample = { inputs: { frost_lb: 20, coil_temp_f: -10, coil_mass_lb: 60, coil_specific_heat: 0.10, coil_temp_rise_f: 60, heater_btuh: 10236, defrost_efficiency: 0.80 } };

REFRIGERANT_RENDERERS["defrost-cycle-sizing"] = _simpleRenderer({
  citation: "Citation: defrost heat from the sensible, latent, melt-water, and coil warm-up terms -- 144 BTU/lb to melt ice, about 0.5 BTU/lb-F to warm it to 32 F, 1.0 BTU/lb-F to warm the melt water to the drain temperature -- divided by the defrost efficiency, by name; public thermodynamics with the efficiency entered rather than bundled. The equipment manufacturer's defrost data and a measured coil temperature at termination govern.",
  example: defrostCycleSizingExample.inputs,
  fields: [
    { key: "frost_lb", label: "Frost mass per cycle (lb)", kind: "number" },
    { key: "coil_temp_f", label: "Coil temperature at defrost start (F)", kind: "number", required: true, default: -10, attrs: { step: "any" } },
    { key: "coil_mass_lb", label: "Coil mass (lb)", kind: "number" },
    { key: "coil_specific_heat", label: "Coil specific heat (BTU/lb-F)", kind: "number", whenBlank: 0.1 },
    { key: "coil_temp_rise_f", label: "Coil temperature rise during defrost (F)", kind: "number" },
    { key: "heater_btuh", label: "Defrost heater rating (BTU/hr)", kind: "number" },
    { key: "defrost_efficiency", label: "Defrost efficiency (0-1; entered -- it varies widely)", kind: "number", whenBlank: 0.8 },
    { key: "drain_temp_f", label: "Melt-water drain temperature (F; 32 to leave out)", kind: "number", default: 32 },
  ],
  outputs: [
    { key: "s", id: "dfrc-out-s", label: "Sensible heat to bring the ice to 32 F", value: (r) => fmt(r.sensible_btu, 0) + " BTU" },
    { key: "l", id: "dfrc-out-l", label: "Latent heat to melt it", value: (r) => fmt(r.latent_btu, 0) + " BTU (" + fmt(r.latent_share_pct, 0) + "% of the useful heat)" },
    { key: "c", id: "dfrc-out-c", label: "Coil warm-up", value: (r) => fmt(r.coil_warmup_btu, 0) + " BTU" },
    { key: "t", id: "dfrc-out-t", label: "Total defrost heat", value: (r) => fmt(r.total_btu, 0) + " BTU" },
    { key: "d", id: "dfrc-out-d", label: "Defrost time", value: (r) => fmt(r.defrost_min, 1) + " min" },
    { key: "b", id: "dfrc-out-b", label: "Heat left in the box", value: (r) => fmt(r.box_gain_btu, 0) + " BTU per defrost" },
    { key: "n", id: "dfrc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDefrostCycleSizing,
});

// ===================== spec-v1417: refrigerant leak rate and the repair threshold =====================
// 40 CFR 82.152 allows two leak-rate methods. Annualizing: the pounds of one
// addition over the time since the previous addition (capped at 365 days),
// scaled to a year. Rolling average: the pounds added over the previous 365
// days (or since the last successful follow-up verification test), NOT scaled.
// Until 2026-09-25 the tile scaled every period, which is the annualizing
// method only when the pounds are one addition.
// dims: in { full_charge_lb: M, pounds_added_lb: M, period_months: T, threshold_pct: dimensionless, method: dimensionless } out: { leak_rate_pct: dimensionless, allowed_lb: M, pounds_over_lb: M }
export function computeRefrigerantLeakRate({ full_charge_lb = 0, pounds_added_lb = 0, period_months = 12, threshold_pct = 0, method = "annualizing" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(full_charge_lb > 0)) return { error: "Full charge must be positive -- a system whose full charge has never been recorded cannot compute a compliant leak rate at all." };
  if (!(pounds_added_lb >= 0)) return { error: "Pounds added cannot be negative." };
  if (!(period_months > 0 && period_months <= 12)) return { error: "The period must be above 0 and at most 12 months." };
  if (!(threshold_pct > 0 && threshold_pct <= 100)) return { error: "The threshold percentage must be above 0 and at most 100." };
  if (method !== "annualizing" && method !== "rolling") return { error: "Method must be annualizing or rolling." };
  // Annualizing scales a short window up to a year; the rolling average does not.
  const scale = method === "annualizing" ? 12 / period_months : 1;
  const leak_rate_pct = pounds_added_lb / full_charge_lb * scale * 100;
  const allowed_lb = threshold_pct / 100 * full_charge_lb / scale;
  const pounds_over_lb = pounds_added_lb - allowed_lb;
  const exceeded = leak_rate_pct > threshold_pct + 1e-9 * Math.abs(threshold_pct);
  const verdict = exceeded
    ? "EXCEEDED: " + fmt(leak_rate_pct, 1) + "% against " + aFig(fmt(threshold_pct, 1)) + "% threshold, " + fmt(pounds_over_lb, 1) + " lb over the allowance -- this starts the repair clock, the verification tests, and, if the leak cannot be repaired, a retrofit or retirement plan"
    : "not exceeded: " + fmt(leak_rate_pct, 1) + "% against " + aFig(fmt(threshold_pct, 1)) + "% threshold, with " + fmt(-pounds_over_lb, 1) + " lb of allowance left in this period";
  if (![leak_rate_pct, allowed_lb, pounds_over_lb].every(Number.isFinite)) return { error: "Leak-rate math is not a finite value." };
  return {
    leak_rate_pct,
    allowed_lb,
    pounds_over_lb,
    exceeded,
    verdict,
    note: "The annualized refrigerant leak rate that decides whether a repair clock has started. The rule is simple arithmetic with real teeth: for an appliance containing 50 pounds or more of an ozone-depleting refrigerant (40 CFR 82 Subpart F) -- or, from January 1, 2026, 15 pounds or more of an HFC (any GWP) or of a substitute with a GWP above 53 (EPA's AIM Act rule, 40 CFR 84.106), which takes in commercial and industrial refrigeration such as R-404A and R-448A systems but expressly excludes residential and light commercial air conditioning and heat pumps, where most R-410A and R-454B equipment sits -- the owner or operator tracks refrigerant added, annualizes it against the FULL CHARGE -- the amount the system is designed to hold, not what happens to be in it -- and compares the result against the threshold for that appliance type, which differs by category, with commercial and industrial process refrigeration at higher percentages than comfort cooling. Two details cause most of the errors. Full charge must be established and documented, and a system whose full charge has never been recorded cannot compute a compliant leak rate at all. And there are two permitted methods, and a facility must use one for all its appliances (40 CFR 82.152). The ANNUALIZING method takes the pounds of one addition over the time since the previous addition and scales it to a year, so a top-off three months after the last one is magnified four times. The ROLLING-AVERAGE method sums everything added over the previous 365 days and does not scale a shorter window up. A 200 lb system with 34 lb added over twelve months is at 17.0%: over a 10% threshold by 14 lb, and comfortably under a 20% one. The same 34 pounds is a violation on one appliance type and unremarkable on another, which is why identifying the category correctly is the first step and not a formality -- and if those 34 pounds went in as one addition six months after the previous one, the annualizing method reads 34% and the system is over even the higher threshold, with nothing about the leak having changed (the rolling average would still read 17%). Exceeding the threshold starts a clock: repairs within a set number of days, verification tests, and a retrofit or retirement plan if the leak cannot be repaired. A compliance screen; 40 CFR Part 82 Subpart F in full, the appliance's own category and threshold, and the service records govern.",
  };
}

export const refrigerantLeakRateExample = { inputs: { full_charge_lb: 200, pounds_added_lb: 34, period_months: 12, threshold_pct: 10, method: "annualizing" } };

REFRIGERANT_RENDERERS["refrigerant-leak-rate"] = _simpleRenderer({
  citation: "Citation: the leak-rate calculation of 40 CFR 82.152 (and 84.106 for HFCs from 2026) -- pounds added divided by the FULL CHARGE, by the annualizing method (one addition scaled to a year) or the rolling-average method (365-day sum), against the threshold for the appliance type -- cited by section and not reproduced. The thresholds differ by appliance category and are entered rather than bundled. 40 CFR Part 82 in full, the appliance's category, and the service records govern.",
  example: refrigerantLeakRateExample.inputs,
  fields: [
    { key: "full_charge_lb", label: "Full charge (lb, as designed and documented)", kind: "number" },
    { key: "pounds_added_lb", label: "Refrigerant added (lb; annualizing: this addition, rolling: all in the window)", kind: "number" },
    { key: "period_months", label: "Months since the previous addition (annualizing) or in the window (rolling)", kind: "number", whenBlank: 12 },
    { key: "threshold_pct", label: "Threshold for this appliance type (%)", kind: "number" },
    { key: "method", label: "Leak-rate method (40 CFR 82.152)", kind: "select", options: [{ value: "annualizing", label: "Annualizing (scales to 12 months)", selected: true }, { value: "rolling", label: "Rolling average (365-day sum, not scaled)" }] },
  ],
  outputs: [
    { key: "r", id: "rflk-out-r", label: "Leak rate", value: (r) => fmt(r.leak_rate_pct, 1) + " %" },
    { key: "a", id: "rflk-out-a", label: "Allowance in this period", value: (r) => fmt(r.allowed_lb, 1) + " lb" },
    { key: "o", id: "rflk-out-o", label: "Against the allowance", value: (r) => (r.pounds_over_lb > 0 ? fmt(r.pounds_over_lb, 1) + " lb over" : fmt(-r.pounds_over_lb, 1) + " lb remaining") },
    { key: "v", id: "rflk-out-v", label: "Threshold determination", value: (r) => r.verdict },
    { key: "n", id: "rflk-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeRefrigerantLeakRate,
});

// ===================== spec-v1418: refrigerant recovery time and phase split =====================
// dims: in { total_charge_lb: M, liquid_charge_lb: M, liquid_rate_lb_min: M T^-1, vapor_rate_lb_min: M T^-1, evacuation_min: T, cylinder_net_lb: M } out: { liquid_min: T, vapor_min: T, total_min: T, speedup_factor: dimensionless, cylinders: dimensionless, all_vapor_min: T, minutes_saved: T, recovery_min: T }
export function computeRefrigerantRecoveryTime({ total_charge_lb = 0, liquid_charge_lb = 0, liquid_rate_lb_min = 0, vapor_rate_lb_min = 0, evacuation_min = 0, cylinder_net_lb = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(total_charge_lb > 0)) return { error: "Total charge must be positive." };
  if (!(liquid_charge_lb >= 0)) return { error: "Liquid charge cannot be negative." };
  if (!(liquid_charge_lb <= total_charge_lb)) return { error: "The liquid portion cannot exceed the total charge." };
  if (liquid_charge_lb > 0 && !(liquid_rate_lb_min > 0)) return { error: "Liquid recovery rate must be positive when a liquid portion is recovered." };
  if (!(vapor_rate_lb_min > 0)) return { error: "Vapor recovery rate must be positive." };
  if (!(evacuation_min >= 0)) return { error: "Evacuation time cannot be negative." };
  if (!(cylinder_net_lb >= 0)) return { error: "Cylinder net capacity cannot be negative." };
  // Recovery time is dominated by the VAPOR phase, and by a large margin.
  const vapor_charge_lb = total_charge_lb - liquid_charge_lb;
  const liquid_min = liquid_charge_lb > 0 ? liquid_charge_lb / liquid_rate_lb_min : 0;
  const vapor_min = vapor_charge_lb / vapor_rate_lb_min;
  const recovery_min = liquid_min + vapor_min;
  const total_min = recovery_min + evacuation_min;
  const all_vapor_min = total_charge_lb / vapor_rate_lb_min;
  const speedup_factor = all_vapor_min / recovery_min;
  const minutes_saved = all_vapor_min - recovery_min;
  const cylinders = cylinder_net_lb > 0 ? Math.ceil(total_charge_lb / cylinder_net_lb - 1e-9) : null;
  if (![vapor_charge_lb, liquid_min, vapor_min, recovery_min, total_min, all_vapor_min, speedup_factor].every(Number.isFinite)) return { error: "Recovery-time math is not a finite value." };
  return {
    liquid_min,
    vapor_min,
    recovery_min,
    total_min,
    all_vapor_min,
    speedup_factor,
    minutes_saved,
    cylinders,
    note: "How long a recovery takes, and what recovering liquid first is worth. Recovery time is dominated by the vapor phase and by a large margin: a machine moving liquid in push-pull handles pounds per minute, while the same machine pulling the last vapor out to the required vacuum moves a fraction of that and slows further as pressure falls. Recovering liquid first, wherever the system and the machine allow it, is the difference between a ten-minute job and an hour-long one. The speed-up factor is the output that changes behavior, because setting up for push-pull or liquid recovery costs a few minutes of hose work and the calculation puts a number on how many minutes it buys -- which is what makes the argument on a hot roof at four in the afternoon. On a small charge the setup costs more than it saves; on a large one it saves the afternoon. A 45 lb charge taken 30 lb as liquid at 8 lb/min and 15 lb as vapor at 3 lb/min recovers in 8.75 min against 15.0 all-vapor, a 1.7 times speed-up, and the gap widens with charge size because the liquid fraction grows while the vapor tail stays roughly fixed: a 200 lb charge taken 170 as liquid is 31.3 min against 66.7, saving thirty-five minutes. The evacuation term is the tail and it is the part that cannot be rushed -- the rate falls as pressure falls, and stopping short is both a regulatory violation and a system left with refrigerant in it. A planning estimate; the recovery machine's rated performance, the required evacuation level, and EPA Section 608 requirements govern.",
  };
}

export const refrigerantRecoveryTimeExample = { inputs: { total_charge_lb: 45, liquid_charge_lb: 30, liquid_rate_lb_min: 8, vapor_rate_lb_min: 3, evacuation_min: 10, cylinder_net_lb: 40.4 } };

REFRIGERANT_RENDERERS["refrigerant-recovery-time"] = _simpleRenderer({
  citation: "Citation: recovery time split by phase -- liquid at the machine's liquid or push-pull rate, vapor at its much lower vapor rate, plus evacuation to the required level -- by name, with the all-vapor case reported for comparison. Rates are the recovery machine's published figures, entered rather than bundled. The machine's rated performance, the required evacuation level, and EPA Section 608 requirements govern.",
  example: refrigerantRecoveryTimeExample.inputs,
  fields: [
    { key: "total_charge_lb", label: "Total charge (lb)", kind: "number" },
    { key: "liquid_charge_lb", label: "Portion recovered as liquid (lb)", kind: "number" },
    { key: "liquid_rate_lb_min", label: "Liquid recovery rate (lb/min)", kind: "number" },
    { key: "vapor_rate_lb_min", label: "Vapor recovery rate (lb/min)", kind: "number" },
    { key: "evacuation_min", label: "Evacuation to the required vacuum (min)", kind: "number" },
    { key: "cylinder_net_lb", label: "Cylinder net capacity (lb, 0 to skip)", kind: "number" },
  ],
  outputs: [
    { key: "l", id: "rfrt-out-l", label: "Liquid phase", value: (r) => fmt(r.liquid_min, 2) + " min" },
    { key: "v", id: "rfrt-out-v", label: "Vapor phase", value: (r) => fmt(r.vapor_min, 2) + " min" },
    { key: "t", id: "rfrt-out-t", label: "Total with evacuation", value: (r) => fmt(r.total_min, 2) + " min (" + fmt(r.recovery_min, 2) + " min of recovery)" },
    { key: "a", id: "rfrt-out-a", label: "All-vapor comparison", value: (r) => fmt(r.all_vapor_min, 2) + " min" },
    { key: "s", id: "rfrt-out-s", label: "Speed-up from recovering liquid first", value: (r) => fmt(r.speedup_factor, 2) + (r.minutes_saved < 0 ? " x, costing " : " x, saving ") + fmt(Math.abs(r.minutes_saved), 1) + " min" },
    { key: "c", id: "rfrt-out-c", label: "Cylinders the charge fills", value: (r) => r.cylinders === null ? "-" : String(r.cylinders) + " cylinder(s)" },
    { key: "n", id: "rfrt-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeRefrigerantRecoveryTime,
});

// ===================== spec-v1419: low-ambient head pressure control =====================
// dims: in { refrigerant: dimensionless, evaporator_psig: M L^-1 T^-2, valve_dp_psi: M L^-1 T^-2, line_losses_psi: M L^-1 T^-2, condenser_volume_cf: L^3, flooded_fraction: dimensionless, liquid_density_pcf: M L^-3, receiver_capacity_lb: M, summer_charge_lb: M } out: { min_head_psig: M L^-1 T^-2, flooding_charge_lb: M, winter_charge_lb: M, min_condensing_f: T }
export function computeHeadPressureControl({ refrigerant = "R_410A", evaporator_psig = 0, valve_dp_psi = 0, line_losses_psi = 0, condenser_volume_cf = 0, flooded_fraction = 0.8, liquid_density_pcf = 70, receiver_capacity_lb = 0, summer_charge_lb = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(evaporator_psig >= 0)) return { error: "Evaporator pressure cannot be negative." };
  if (!(valve_dp_psi > 0)) return { error: "The expansion valve's required pressure drop must be positive." };
  if (!(line_losses_psi >= 0)) return { error: "Distributor and line losses cannot be negative." };
  if (!(condenser_volume_cf > 0)) return { error: "Condenser internal volume must be positive." };
  if (!(flooded_fraction > 0 && flooded_fraction <= 1)) return { error: "Flooded fraction must be above 0 and at most 1." };
  if (!(liquid_density_pcf > 0)) return { error: "Liquid density must be positive." };
  if (!(receiver_capacity_lb >= 0)) return { error: "Receiver working capacity cannot be negative." };
  if (!(summer_charge_lb >= 0)) return { error: "Summer charge cannot be negative." };
  // The valve does not care about head pressure as such -- it cares about the pressure
  // DIFFERENCE across itself, so the minimum head is built up from the bottom.
  const min_head_psig = evaporator_psig + valve_dp_psi + line_losses_psi;
  const min_condensing_f = _interpRefSatT(refrigerant, min_head_psig + 14.7);
  if (!Number.isFinite(min_condensing_f)) return { error: "The minimum head pressure is outside the bundled saturation table for this refrigerant." };
  const flooding_charge_lb = condenser_volume_cf * flooded_fraction * liquid_density_pcf;
  const winter_charge_lb = summer_charge_lb + flooding_charge_lb;
  const receiver_ok = receiver_capacity_lb >= flooding_charge_lb * (1 - 1e-9);
  const receiver_verdict = receiver_capacity_lb === 0
    ? "no receiver capacity entered"
    : receiver_ok
      ? "the receiver holds the flooding charge in summer with " + fmt(receiver_capacity_lb - flooding_charge_lb, 1) + " lb to spare"
      : "the receiver is " + fmt(flooding_charge_lb - receiver_capacity_lb, 1) + " lb SHORT of holding the flooding charge in summer -- the system will either flood the compressor in summer or starve in winter, depending on where the charge was set";
  if (![min_head_psig, flooding_charge_lb, winter_charge_lb].every(Number.isFinite)) return { error: "Head-pressure-control math is not a finite value." };
  return {
    min_head_psig,
    min_condensing_f,
    flooding_charge_lb,
    winter_charge_lb,
    receiver_ok,
    receiver_verdict,
    note: "The lowest head pressure a system can be allowed to run at in cold weather, and the extra refrigerant that holding it takes. The expansion valve does not care about head pressure as such -- it cares about the pressure DIFFERENCE across itself, because that is what drives flow through the orifice. As ambient falls, condensing pressure falls with it, the difference across the valve shrinks, and at some point the valve can no longer feed the coil. The minimum head pressure is therefore built up from the bottom: whatever the evaporator is at, plus the drop the valve needs at full load, plus everything lost in the distributor and the liquid line. Fan cycling is the cheap fix and it is coarse, because head pressure swings between fan stages and on a multi-fan condenser in a cold, windy location it may not hold at all. Flooding the condenser is the fix that works: a head-pressure-control valve backs liquid up into the condenser, reducing its effective surface until it can only reject heat at an acceptable pressure. That backed-up liquid is real refrigerant and it has to be in the system, which means a receiver sized to hold it in summer and a winter charge substantially above the summer one. A system at 20 psig evaporator with a valve needing 100 psi and 15 psi of line losses must hold 135 psig, and a 0.35 cubic ft condenser flooded 80% at 70 lb per cubic foot backs up 19.6 lb -- which in summer, when the condenser drains, all has to live in the receiver. Systems converted to flooded-condenser control without adding charge starve in exactly the weather they were supposed to fix. A design screen; the equipment manufacturer's data, the control valve's setting, and a qualified refrigeration engineer govern.",
  };
}

export const headPressureControlExample = { inputs: { refrigerant: "R_410A", evaporator_psig: 20, valve_dp_psi: 100, line_losses_psi: 15, condenser_volume_cf: 0.35, flooded_fraction: 0.80, liquid_density_pcf: 70, receiver_capacity_lb: 25, summer_charge_lb: 40 } };

REFRIGERANT_RENDERERS["head-pressure-control"] = _simpleRenderer({
  citation: "Citation: minimum head pressure built up from the evaporator pressure plus the expansion valve's required pressure drop plus distributor and liquid-line losses, by name, with the flooding charge from the condenser's internal volume at the design flooded fraction. The saturated condensing temperature is read from the same bundled P-T tables this module already carries for its P-T tile. The equipment manufacturer's data, the control valve's setting, and a qualified refrigeration engineer govern.",
  example: headPressureControlExample.inputs,
  fields: [
    { key: "refrigerant", label: "Refrigerant", kind: "select", options: Object.keys(REFRIGERANT_PT_TABLES_v7).map((k) => ({ value: k, label: k.replace(/_/g, "-") })) },
    { key: "evaporator_psig", label: "Evaporator saturation pressure (psig)", kind: "number" },
    { key: "valve_dp_psi", label: "Expansion valve required drop (psi)", kind: "number" },
    { key: "line_losses_psi", label: "Distributor and liquid-line losses (psi)", kind: "number" },
    { key: "condenser_volume_cf", label: "Condenser internal volume (cubic ft)", kind: "number" },
    { key: "flooded_fraction", label: "Flooded fraction at design low ambient (0-1)", kind: "number", whenBlank: 0.8 },
    { key: "liquid_density_pcf", label: "Liquid refrigerant density (lb/cubic ft)", kind: "number", whenBlank: 70 },
    { key: "receiver_capacity_lb", label: "Receiver working capacity (lb, 0 to skip)", kind: "number" },
    { key: "summer_charge_lb", label: "Summer charge (lb)", kind: "number" },
  ],
  outputs: [
    { key: "p", id: "hpc-out-p", label: "Minimum head pressure", value: (r) => fmt(r.min_head_psig, 1) + " psig" },
    { key: "t", id: "hpc-out-t", label: "Minimum saturated condensing temperature", value: (r) => r.min_condensing_f === null ? "-" : fmt(r.min_condensing_f, 1) + " F" },
    { key: "f", id: "hpc-out-f", label: "Flooding charge", value: (r) => fmt(r.flooding_charge_lb, 1) + " lb" },
    { key: "w", id: "hpc-out-w", label: "Total winter charge", value: (r) => fmt(r.winter_charge_lb, 1) + " lb" },
    { key: "r", id: "hpc-out-r", label: "Receiver check", value: (r) => r.receiver_verdict },
    { key: "n", id: "hpc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeHeadPressureControl,
});
