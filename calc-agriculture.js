// Group L: Agriculture and Forestry (utilities 203-209).
// See spec-v4.md section 2.3.

import {
  DEBOUNCE_MS, debounce, makeNumber, makeSelect, makeText, makeCheckbox,
  makeOutputLine, attachExampleButton, fmt, makeRowField,
  stepsFor,
} from "./ui-fields.js";

// v18 §7 contract guard: reject a non-finite numeric input. A renderer
// coerces an empty number field to 0 (Number("") === 0), so a NaN or
// Infinity reaching a solver is genuinely unusable (a pasted 1e999, a
// degenerate computed slot); per the spec-v18 §2 output contract the
// solver returns {error} rather than leaking a non-finite output field.
// Generic over the input object, so it needs no per-tile slot list, and
// it inspects only own numeric values (strings/arrays/null pass through).
// Non-exported, so it adds no v14 derivation-corpus row.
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


// --- 203: Chemical Application Rate (GPA) ---
//
// GPA = (5940 * GPM) / (speed_mph * spacing_in)

// dims: in { gpm: L^3 T^-1, spacing_in: L, speed_mph: L T^-1, target_gpa: L }
//        out: { gpa: L, required_gpm: L^3 T^-1 }
// (GPA = volume / area; gal/acre collapses to a length `L` per the
//  §7.1 dimensional convention (volume `L^3` over area `L^2`).
//  Flow rate gpm is volume-per-time `L^3 T^-1`; nozzle spacing and
//  ground speed are length `L` and length-per-time `L T^-1`. The
//  5940 constant absorbs the in -> ft, gpm <-> gal/acre, and
//  mph -> ft/min unit conversions baked into the published formula.)
export function computeGPA({ gpm = 0, spacing_in = 0, speed_mph = 0, target_gpa = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(gpm >= 0)) return { error: "GPM must be non-negative." };
  if (!(spacing_in > 0)) return { error: "Nozzle spacing must be positive." };
  if (!(speed_mph > 0)) return { error: "Speed must be positive." };
  if (target_gpa < 0) return { error: "Target GPA cannot be negative." };
  const gpa = (5940 * gpm) / (speed_mph * spacing_in);
  let required_gpm = null;
  if (target_gpa > 0) required_gpm = (target_gpa * speed_mph * spacing_in) / 5940;
  return { gpa, required_gpm };
}

export const gpaExample = { inputs: { gpm: 0.4, spacing_in: 20, speed_mph: 5, target_gpa: 25 } };

// --- 204: Timber Cruise (Doyle, Scribner, International 1/4) ---
//
// Doyle:        BF = ((D-4)^2) * (L/16)
// Int'l 1/4:    BF = sum over 4 ft sections of 0.905 (0.22 D^2 - 0.71 D), D + 1/2 in per section
// Scribner:     Scribner Decimal C table by small-end DIB and log length.
//
// Scribner Decimal C, contents in board feet (the Decimal C figure x 10), from
// Koch (1972) as reprinted in Appendix 3, Table 1 of Briggs' forest mensuration
// text (ruraltech.org). Until 2026-09-24 the 16 ft column held figures that are
// in neither Decimal C nor the Scribner diagram rule -- 235 bf for a 20 in log
// where Decimal C scales 280 -- so a Scribner cruise read 10-16% light and the
// seller was paid for wood they delivered.
export const SCRIBNER_DECIMAL_C_LENGTHS_FT = [6, 8, 10, 12, 14, 16];
export const SCRIBNER_DECIMAL_C = {
  6: [5, 5, 10, 10, 10, 20],
  7: [5, 10, 10, 20, 20, 30],
  8: [10, 10, 20, 20, 20, 30],
  9: [10, 20, 30, 30, 30, 40],
  10: [20, 30, 30, 30, 40, 60],
  11: [20, 30, 40, 40, 50, 70],
  12: [30, 40, 50, 60, 70, 80],
  13: [40, 50, 60, 70, 80, 100],
  14: [40, 60, 70, 90, 100, 110],
  15: [50, 70, 90, 110, 120, 140],
  16: [60, 80, 100, 120, 140, 160],
  17: [70, 90, 120, 140, 160, 180],
  18: [80, 110, 130, 160, 190, 210],
  19: [90, 120, 150, 180, 210, 240],
  20: [110, 140, 170, 210, 240, 280],
  21: [120, 150, 190, 230, 270, 300],
  22: [130, 170, 210, 250, 290, 330],
  23: [140, 190, 230, 280, 330, 380],
  24: [150, 210, 250, 300, 350, 400],
  25: [170, 230, 290, 340, 400, 460],
  26: [190, 250, 310, 370, 440, 500],
  27: [210, 270, 340, 410, 480, 550],
  28: [220, 290, 360, 440, 510, 580],
  29: [230, 310, 380, 460, 530, 610],
  30: [250, 330, 410, 490, 570, 660],
};
export const SCRIBNER_TABLE_16FT = { 6: 20, 7: 30, 8: 30, 9: 40, 10: 60, 11: 70, 12: 80, 13: 100, 14: 110, 15: 140, 16: 160, 17: 180, 18: 210, 19: 240, 20: 280, 21: 300, 22: 330, 23: 380, 24: 400, 25: 460, 26: 500, 27: 550, 28: 580, 29: 610, 30: 660 };

// International 1/4-inch log rule: each 4 ft section scales 0.905 x
// (0.22 D^2 - 0.71 D), the 1/8-inch-kerf section formula cut to a 1/4-inch
// kerf, with D growing 1/2 in per section for taper (a leftover under 4 ft
// scales pro rata at the next diameter). A 10 in x 16 ft log scales 64.6 bf
// against the published 65. Until 2026-09-19 the 1/8-inch formula ran every
// section at the small-end diameter (59.6 bf; 24% low at 6 in).
function _international14Bf(D, L) {
  const sec = (d) => 0.905 * (0.22 * d * d - 0.71 * d);
  const n = Math.floor(L / 4 + 1e-9);
  let bf = 0;
  for (let i = 0; i < n; i++) bf += sec(D + 0.5 * i);
  const rem = L - 4 * n;
  if (rem > 0) bf += sec(D + 0.5 * n) * rem / 4;
  return Math.max(0, bf);
}
// dims: in { small_end_dib_in: L, log_length_ft: L, rule: dimensionless, price_per_bf: dimensionless }
//        out: { board_feet: L^3, rule: dimensionless, note: dimensionless, value_usd: dimensionless }
// (Diameter and length are lengths `L`; board-feet is a volume
//  `L^3` (one BF = 144 in^3). Doyle / International / Scribner
//  rules embed empirical taper and waste constants; the rule
//  selector is a categorical token (dimensionless). Monetary
//  price-per-BF and stand value follow the §7.1 dimensionless-
//  money convention.)
export function computeTimberCruise({ small_end_dib_in = 0, log_length_ft = 16, rule = "doyle", price_per_bf = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(small_end_dib_in > 0)) return { error: "Small-end DIB must be positive." };
  if (!(log_length_ft > 0)) return { error: "Log length must be positive." };
  let bf;
  if (rule === "doyle") {
    // Clamp the deduction, not the square: (D - 4)^2 is never negative, so a log under 4 in used to
    // GROW as it shrank (D 2 -> 4 bf, D 1 -> 9 bf). Doyle gives no board feet below a 4 in top.
    bf = Math.pow(Math.max(0, small_end_dib_in - 4), 2) * (log_length_ft / 16);
  } else if (rule === "international") {
    bf = _international14Bf(small_end_dib_in, log_length_ft);
  } else if (rule === "scribner") {
    // Scaling diameter is the small-end DIB rounded to the inch, as scalers read it.
    const dib = Math.round(small_end_dib_in);
    const row = SCRIBNER_DECIMAL_C[dib];
    if (!row) return { error: "Diameter outside the Scribner Decimal C table (6 to 30 in)." };
    const Ls = SCRIBNER_DECIMAL_C_LENGTHS_FT;
    const L = log_length_ft;
    if (L < Ls[0]) bf = row[0] * L / Ls[0];
    else if (L >= Ls[Ls.length - 1]) bf = row[row.length - 1] * L / Ls[Ls.length - 1];
    else {
      let i = 0;
      while (L > Ls[i + 1]) i++;
      bf = row[i] + (L - Ls[i]) / (Ls[i + 1] - Ls[i]) * (row[i + 1] - row[i]);
    }
  } else {
    return { error: "Unknown rule." };
  }
  const note = rule === "doyle" ? "Doyle is industry-standard but underestimates small logs."
    : rule === "international" ? "International 1/4 is most accurate for small logs."
    : "Scribner Decimal C per Koch (1972), read at the scaling diameter; logs outside 6-16 ft are prorated from the nearest tabulated length, which a scaler would instead scale as segments.";
  // v8 §C.6: optional stand-value output. value_usd = bf × $/bf when supplied.
  const value_usd = price_per_bf > 0 && bf > 0 ? bf * price_per_bf : null;
  return { board_feet: bf, rule, note, value_usd };
}

export const timberCruiseExample = { inputs: { small_end_dib_in: 14, log_length_ft: 16, rule: "doyle", price_per_bf: 0.4 } };

// --- 205: Planting Density and Seed Rate ---

// dims: in { row_width_in: L, in_row_spacing_in: L, target_pop_per_acre: L^-2, seeds_per_lb: M^-1, germination_pct: dimensionless, seed_price_per_lb: dimensionless }
//        out: { seeds_per_acre: L^-2, lbs_per_acre: M L^-2, cost_per_acre: dimensionless }
// (Row width and in-row spacing are lengths `L`; target population
//  per acre is a count per area `L^-2`; seeds-per-lb is a count
//  per mass `M^-1`; germination is a percent (dimensionless). The
//  derived lbs-per-acre is mass per area `M L^-2`. The 6,272,640
//  constant is acre-in-square-inches and absorbs the unit
//  conversion at the source level.)
export function computeSeedRate({ row_width_in = 0, in_row_spacing_in = 0, target_pop_per_acre = 0, seeds_per_lb = 0, germination_pct = 100, seed_price_per_lb = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(row_width_in > 0)) return { error: "Row width must be positive." };
  if (!(seeds_per_lb > 0)) return { error: "Seeds per lb must be positive." };
  if (!(germination_pct > 0 && germination_pct <= 100)) return { error: "Germination must be 1-100%." };
  if (seed_price_per_lb < 0) return { error: "Seed price cannot be negative ($/lb)." };
  // 1 acre = 43560 ft^2 = 6,272,640 in^2.
  const acre_in2 = 6272640;
  let seeds_per_acre;
  if (target_pop_per_acre > 0) {
    seeds_per_acre = target_pop_per_acre / (germination_pct / 100);
  } else if (in_row_spacing_in > 0) {
    seeds_per_acre = acre_in2 / (row_width_in * in_row_spacing_in);
  } else {
    return { error: "Provide either target population or in-row spacing." };
  }
  const lbs_per_acre = seeds_per_acre / seeds_per_lb;
  const cost_per_acre = seed_price_per_lb > 0 ? lbs_per_acre * seed_price_per_lb : null;
  return { seeds_per_acre, lbs_per_acre, cost_per_acre };
}

export const seedRateExample = { inputs: { row_width_in: 30, in_row_spacing_in: 0, target_pop_per_acre: 32000, seeds_per_lb: 1500, germination_pct: 95, seed_price_per_lb: 4.50 } };

// --- 206: Tractor Drawbar Power ---

// ASAE D497.5 Figure 1: ratio of drawbar to PTO power by tractor type and
// tractive condition. TRACTIVE_EFFICIENCY is the two-wheel-drive row. Until
// 2026-09-24 it held tilled 0.55 (D497's SOFT value) and sand 0.50 (in no
// row), and there was no tractor type, so a 4WD on tilled ground was charged
// 0.55 where D497 gives 0.75.
export const TRACTIVE_EFFICIENCY = {
  concrete: 0.87, firm_soil: 0.72, tilled_soil: 0.67, sand: 0.55,
};
export const TRACTIVE_EFFICIENCY_BY_TYPE = {
  "2wd": TRACTIVE_EFFICIENCY,
  mfwd: { concrete: 0.87, firm_soil: 0.76, tilled_soil: 0.72, sand: 0.64 },
  "4wd": { concrete: 0.88, firm_soil: 0.77, tilled_soil: 0.75, sand: 0.70 },
  track: { concrete: 0.88, firm_soil: 0.76, tilled_soil: 0.74, sand: 0.72 },
};
const SURFACE_OPTIONS = [
  { value: "concrete", label: "concrete" }, { value: "firm_soil", label: "firm soil" },
  { value: "tilled_soil", label: "tilled soil" }, { value: "sand", label: "soft or sandy soil" },
];
const TRACTOR_TYPE_OPTIONS = [
  { value: "2wd", label: "2WD" }, { value: "mfwd", label: "MFWD (front-wheel assist)" },
  { value: "4wd", label: "4WD" }, { value: "track", label: "Track" },
];

// dims: in { pull_lb: M L T^-2, speed_mph: L T^-1, surface: dimensionless, tractor_type: dimensionless }
//        out: { drawbar_hp: M L^2 T^-3, pto_hp_estimate: M L^2 T^-3, tractive_efficiency: dimensionless }
// (Drawbar pull is a force `M L T^-2` (lb-force in the field
//  context); ground speed is `L T^-1`. Their product is power
//  `M L^2 T^-3` and the 375 constant in (pull * mph)/375 = HP
//  absorbs the lbf*mph -> ft-lb/s -> HP unit conversion. The
//  ASABE D497 tractive-efficiency lookup converts drawbar to PTO,
//  both `M L^2 T^-3`; surface class is a categorical token.)
export function computeDrawbarPower({ pull_lb = 0, speed_mph = 0, surface = "firm_soil", tractor_type = "2wd" }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(pull_lb > 0)) return { error: "Pull must be positive." };
  if (!(speed_mph > 0)) return { error: "Speed must be positive." };
  const row = TRACTIVE_EFFICIENCY_BY_TYPE[tractor_type];
  if (!row) return { error: "Unknown tractor type." };
  const eff = row[surface];
  if (!Number.isFinite(eff)) return { error: "Unknown surface." };
  const dbhp = (pull_lb * speed_mph) / 375;
  // Public ASABE D497 drawbar-to-PTO benchmark: PTO ~= DBHP / tractive_efficiency.
  const pto_hp = dbhp / eff;
  return { drawbar_hp: dbhp, pto_hp_estimate: pto_hp, tractive_efficiency: eff };
}

export const drawbarPowerExample = { inputs: { pull_lb: 4500, speed_mph: 4.5, surface: "firm_soil" } };

// dims: in { power_hp: M L^2 T^-3, power_basis: dimensionless, speed_mph: L T^-1, surface: dimensionless, tractor_type: dimensionless } out: { pull_lb: M L T^-2, drawbar_hp: M L^2 T^-3, tractive_efficiency: dimensionless }
export function computeDrawbarPull({ power_hp = 0, power_basis = "drawbar", speed_mph = 0, surface = "firm_soil", tractor_type = "2wd" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const power = Number(power_hp) || 0;
  const basis = String(power_basis);
  const speed = Number(speed_mph) || 0;
  if (!(power > 0)) return { error: "Power must be positive (hp)." };
  if (!(speed > 0)) return { error: "Speed must be positive (mph)." };
  if (basis !== "drawbar" && basis !== "pto") return { error: "Power basis must be drawbar or pto." };
  const row = TRACTIVE_EFFICIENCY_BY_TYPE[tractor_type];
  if (!row) return { error: "Unknown tractor type." };
  const eff = row[surface];
  if (!Number.isFinite(eff)) return { error: "Unknown surface." };
  // Inverse of drawbar_hp = pull x speed / 375: pull = 375 x drawbar_hp / speed.
  // A PTO rating converts to drawbar first: drawbar_hp = pto_hp x tractive_efficiency.
  const drawbar_hp = basis === "pto" ? power * eff : power;
  const pull_lb = 375 * drawbar_hp / speed;
  if (!Number.isFinite(pull_lb) || !(pull_lb > 0)) return { error: "Drawbar-pull math is not a finite positive value." };
  return {
    pull_lb, drawbar_hp, tractive_efficiency: eff,
    note: "The drawbar pull a tractor can develop at a working speed for a given power, the inverse of the drawbar-power tile: from drawbar_hp = pull x speed / 375, pull = 375 x drawbar_hp / speed. A PTO rating is converted to drawbar first with the ASABE D497 tractive efficiency (drawbar_hp = pto_hp x efficiency; for a 2WD tractor concrete 0.87, firm soil 0.72, tilled soil 0.67, soft or sandy 0.55, and higher for MFWD, 4WD and tracks -- a 4WD on tilled ground keeps 0.75), because a soft surface wastes engine power as slip. Pull rises as speed drops, which is why heavy tillage is pulled in a low gear. This is the steady-state drawbar pull the power supports; traction (weight x soil coefficient) can limit the usable pull below this, and the ballast, tires, and conditions govern the real number."
  };
}
export const drawbarPullExample = { inputs: { power_hp: 75, power_basis: "pto", speed_mph: 4.5, surface: "firm_soil" } };

// --- 207: Irrigation Sprinkler Uniformity ---

// dims: in { catch_volumes: dimensionless }
//        out: { mean: dimensionless, CU: dimensionless, DU: dimensionless, pass_CU_85: dimensionless, pass_DU_75: dimensionless }
// (Catch-can readings are a caller-typed equal-units array (ml or
//  oz) treated as dimensionless per §7.1 array convention; the
//  Christiansen CU and Distribution Uniformity reduce to ratios of
//  identical-unit aggregates, so both surface as dimensionless
//  percents and the pass-flag booleans are dimensionless.)
export function computeUniformity({ catch_volumes = [] }) {
  if (!Array.isArray(catch_volumes) || catch_volumes.length < 4) return { error: "Need at least 4 catch-can readings." };
  // A negative or unreadable reading was dropped without a word until 2026-11-15.
  const badCan = catch_volumes.findIndex((v) => v === null || v === "" || !(Number(v) >= 0));
  if (badCan >= 0) return { error: "Catch-can reading " + (badCan + 1) + " is not a volume of zero or more." };
  const vals = catch_volumes.map(Number).filter((v) => Number.isFinite(v) && v >= 0);
  if (vals.length < 4) return { error: "Need at least 4 valid readings." };
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  if (mean <= 0) return { error: "Mean catch volume must be positive." };
  // Christiansen CU = 100 * (1 - sum|x - mean| / (n * mean))
  const sumAbs = vals.reduce((s, v) => s + Math.abs(v - mean), 0);
  const cu = 100 * (1 - sumAbs / (vals.length * mean));
  // DU = 100 * mean(low quartile) / mean.
  const sorted = [...vals].sort((a, b) => a - b);
  const lowQ = sorted.slice(0, Math.max(1, Math.floor(sorted.length / 4 + 1e-9)));
  const lowMean = lowQ.reduce((a, b) => a + b, 0) / lowQ.length;
  const du = (lowMean / mean) * 100;
  return { mean, CU: cu, DU: du, pass_CU_85: cu >= 85, pass_DU_75: du >= 75 };
}

export const uniformityExample = { inputs: { catch_volumes: [100, 95, 98, 102, 105, 99, 97, 101] } };

// --- 208: Soil Bulk Density and Compaction ---

// USDA NRCS Soil Quality Indicators, Bulk Density, Table 2 (g/cc): the bulk
// density that RESTRICTS root growth (the compaction threshold) and the lower
// one that already AFFECTS it. Until 2026-09-24 only sand matched the table
// (sandy loam 1.75, loam 1.55, clay loam 1.45, clay 1.40 are in no column),
// so loam read "compacted" at 1.55 where NRCS does not flag it at all until
// 1.63 and calls it restrictive at 1.80.
export const COMPACTION_THRESHOLDS_PCC = {
  sand: 1.80, sandy_loam: 1.80, loam: 1.80, silt_loam: 1.75, clay_loam: 1.75, silty_clay_loam: 1.65, clay: 1.47,
};
export const ROOT_GROWTH_AFFECTED_PCC = {
  sand: 1.69, sandy_loam: 1.63, loam: 1.63, silt_loam: 1.60, clay_loam: 1.60, silty_clay_loam: 1.55, clay: 1.39,
};

// dims: in { dry_mass_g: M, core_volume_cc: L^3, particle_density_pcc: M L^-3, texture: dimensionless }
//        out: { bulk_density: M L^-3, total_porosity: dimensionless, compaction_threshold: M L^-3, compacted: dimensionless, root_growth_threshold: M L^-3, root_growth_affected: dimensionless }
// (Dry mass is `M`; core sample volume in cc is `L^3`; particle
//  density and bulk density are both mass-per-volume `M L^-3`.
//  Porosity = 1 - (bulk/particle) is a ratio of like-dim mass-
//  densities, hence dimensionless. NRCS texture class is a
//  categorical token (dimensionless).)
export function computeBulkDensity({ dry_mass_g = 0, core_volume_cc = 0, particle_density_pcc = 2.65, texture = "loam" }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(dry_mass_g > 0)) return { error: "Dry mass must be positive." };
  if (!(core_volume_cc > 0)) return { error: "Core volume must be positive." };
  if (!(particle_density_pcc > 0)) return { error: "Particle density must be positive." };
  const bulk_density = dry_mass_g / core_volume_cc;
  const total_porosity = 1 - (bulk_density / particle_density_pcc);
  if (total_porosity < 0) return { error: "A bulk density of " + bulk_density.toFixed(2) + " g/cc is above the particle density, which leaves less than no pore space. Check the dry mass and the core volume." };
  const threshold = COMPACTION_THRESHOLDS_PCC[texture];
  if (!Number.isFinite(threshold)) return { error: "Unknown texture class." };
  const compacted = bulk_density > threshold;
  const root_growth_threshold = ROOT_GROWTH_AFFECTED_PCC[texture];
  const root_growth_affected = bulk_density >= root_growth_threshold;
  return { bulk_density, total_porosity, compaction_threshold: threshold, compacted, root_growth_threshold, root_growth_affected };
}

export const bulkDensityExample = { inputs: { dry_mass_g: 200, core_volume_cc: 150, particle_density_pcc: 2.65, texture: "loam" } };

// --- 209: Crop Yield and Harvest Loss ---
//
// Public extension-service practice: yield_bu_per_acre = (test_strip_weight_lb * 43560) / (length * row_width_ft * test_lb_per_bu)
// adjusted to standard moisture.

export const STD_MOISTURE_PCT = { corn: 15.5, soy: 13, wheat: 13.5 };
export const TEST_WEIGHT_LB_PER_BU = { corn: 56, soy: 60, wheat: 60 };

// dims: in { crop: dimensionless, rows_per_pass: dimensionless, row_spacing_in: L, measured_length_ft: L, weight_in_strip_lb: M, current_moisture_pct: dimensionless, ground_loss_lb_in_area: M, ground_loss_area_ft2: L^2 }
//        out: { yield_bu_per_acre: L, std_moisture_pct: dimensionless, harvest_loss_pct: dimensionless }
// (Crop token and row count are dimensionless; row spacing and
//  measured length are lengths `L`; strip and ground-loss weights
//  are mass `M`; ground-loss area is `L^2`. Yield bu/acre is a
//  volume-per-area ratio `L^3 L^-2 = L` (one bushel is the dry
//  volume 2150.42 in^3). The 43560 ft^2/acre and test-weight
//  lb/bu constants absorb the unit conversions at the source level.)
export function computeCropYield({
  crop = "corn", rows_per_pass = 6, row_spacing_in, measured_length_ft = 0,
  weight_in_strip_lb = 0, current_moisture_pct = 0, ground_loss_lb_in_area = 0,
  ground_loss_area_ft2 = 0,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (arguments[0]?.moisture_pct !== undefined && !(Number(arguments[0].moisture_pct) > 0)) return { error: "Enter the harvest moisture (%); a blank is not bone-dry grain." };
  const stdMoist = STD_MOISTURE_PCT[crop];
  const testWeight = TEST_WEIGHT_LB_PER_BU[crop];
  if (!Number.isFinite(stdMoist)) return { error: "Unknown crop." };
  // Wheat is drilled, not row-planted, so the 30 in corn row is four times its strip width.
  // Spacing varies by drill (6 to 10 in), so this is a starting point to be confirmed.
  if (row_spacing_in === undefined || row_spacing_in === null) row_spacing_in = crop === "wheat" ? 7.5 : 30;
  if (!(rows_per_pass >= 1)) return { error: "Rows per pass must be at least 1." };
  if (!(row_spacing_in > 0)) return { error: "Row spacing must be positive." };
  if (!(measured_length_ft > 0)) return { error: "Measured length must be positive." };
  if (!(weight_in_strip_lb >= 0)) return { error: "Strip weight must be non-negative." };
  if (!(current_moisture_pct >= 0 && current_moisture_pct < 100)) return { error: "Moisture must be 0-100%." };
  const strip_area_ft2 = rows_per_pass * (row_spacing_in / 12) * measured_length_ft;
  // Adjust for moisture: dry_lb = strip * (1 - cur)/(1 - std)
  const adjusted_lb = weight_in_strip_lb * ((100 - current_moisture_pct) / (100 - stdMoist));
  const acres = strip_area_ft2 / 43560;
  const bu_per_acre = acres > 0 ? (adjusted_lb / acres) / testWeight : 0;
  let loss_pct = null;
  if (ground_loss_area_ft2 > 0 && ground_loss_lb_in_area > 0 && weight_in_strip_lb > 0) {
    // Project ground loss to per-acre lb, compare to harvested per-acre lb.
    const loss_per_acre_lb = (ground_loss_lb_in_area / ground_loss_area_ft2) * 43560;
    const harvested_per_acre_lb = adjusted_lb / acres;
    loss_pct = (loss_per_acre_lb / (harvested_per_acre_lb + loss_per_acre_lb)) * 100;
  }
  return { yield_bu_per_acre: bu_per_acre, std_moisture_pct: stdMoist, harvest_loss_pct: loss_pct };
}

export const cropYieldExample = { inputs: { crop: "corn", rows_per_pass: 2, row_spacing_in: 30, measured_length_ft: 50, weight_in_strip_lb: 8, current_moisture_pct: 18, ground_loss_lb_in_area: 0, ground_loss_area_ft2: 0 } };

// --- Renderers (compact factory) ---

function _r(spec) {
  const _rlRender = function (inputRegion, outputRegion, citationEl) {
    citationEl.textContent = spec.citation;
    attachExampleButton(inputRegion, () => fillExample(spec.example));
    const fields = {};
    for (const f of spec.fields) {
      let field;
      if (f.kind === "select") field = makeSelect(f.label, f.id || f.key, f.options);
      else field = makeNumber(f.label, f.id || f.key, f.attrs || { step: "any" });
      fields[f.key] = field;
      if (f.default !== undefined) {
        if (f.kind === "select") field.select.value = f.default;
        else field.input.value = String(f.default);
      }
      inputRegion.appendChild(field.wrap);
    }
    const outs = {};
    for (const o of spec.outputs) outs[o.key] = makeOutputLine(outputRegion, o.label, o.id);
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
        else params[f.key] = fields[f.key].input.value === "" ? undefined : Number(fields[f.key].input.value);
      }
      const r = spec.compute(params); stepsFor(outputRegion, inputRegion, spec.fields, r, params);
      if (r.error) {
        for (const k of Object.keys(outs)) outs[k].textContent = "-";
        outs[spec.outputs[0].key].textContent = r.error;
        return;
      }
      for (const o of spec.outputs) outs[o.key].textContent = o.value(r);
    }, DEBOUNCE_MS);
    for (const f of spec.fields) {
      const el = f.kind === "select" ? fields[f.key].select : fields[f.key].input;
      el.addEventListener("input", update);
    }
  };

  _rlRender.schema = {
    inputs: (spec.fields || []).map((f) => ({ key: f.key, label: f.label, kind: f.kind ?? "number", options: f.options ?? null, default: f.default ?? null, attrs: f.attrs ?? (f.kind && f.kind !== "number" ? null : { step: "any" }) })),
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

const renderGPA = _r({
  citation: "Notice: Read and follow the product label. The label is the law. Citation: GPA = (5940 * GPM) / (speed * spacing).",
  example: gpaExample.inputs,
  fields: [
    { key: "gpm", label: "Nozzle GPM", kind: "number" , attrs: { min: "0" } },
    { key: "spacing_in", label: "Nozzle spacing (in)", kind: "number" , attrs: { min: "0" } },
    { key: "speed_mph", label: "Ground speed (mph)", kind: "number" , attrs: { min: "0" } },
    { key: "target_gpa", label: "Target GPA (optional)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "g", id: "gp-out-g", label: "GPA", value: (r) => fmt(r.gpa, 2) + " gal/acre" },
    { key: "r", id: "gp-out-r", label: "Required GPM for target", value: (r) => r.required_gpm === null ? "-" : fmt(r.required_gpm, 3) },
  ],
  compute: computeGPA,
 attrs: { min: "0" } });

const renderTimberCruise = _r({
  citation: "Citation: Public USDA Forest Service technical reports by name only. Doyle: BF = (D-4)^2 * (L/16). International 1/4: BF = 0.905 (0.22 D^2 - 0.71 D) per 4 ft section, D rising 1/2 in per section for taper.",
  example: timberCruiseExample.inputs,
  fields: [
    { key: "small_end_dib_in", label: "Small-end DIB (in)", kind: "number" , attrs: { min: "0" } },
    { key: "log_length_ft", label: "Log length (ft)", kind: "number", whenBlank: 16 , attrs: { min: "0" } },
    { key: "rule", label: "Rule", kind: "select", options: [{ value: "doyle", label: "Doyle" }, { value: "scribner", label: "Scribner" }, { value: "international", label: "International 1/4" }] },
    { key: "price_per_bf", label: "Price ($/bf, optional)", kind: "number", attrs: { step: "any", min: "0" } },
  ],
  outputs: [
    { key: "bf", id: "tc-out-bf", label: "Board feet", value: (r) => fmt(r.board_feet, 1) },
    { key: "n",  id: "tc-out-n",  label: "Note",       value: (r) => r.note },
    { key: "v",  id: "tc-out-v",  label: "Estimated stand value", value: (r) => r.value_usd === null ? "-" : "$" + fmt(r.value_usd, 2) + " (bf x $/bf)" },
  ],
  compute: computeTimberCruise,
});

const renderSeedRate = _r({
  citation: "Citation: Public agronomy practice. seeds/acre = 6,272,640 / (row * spacing) or population / germination.",
  example: seedRateExample.inputs,
  fields: [
    { key: "row_width_in", label: "Row width (in)", kind: "number" , attrs: { min: "0" } },
    { key: "in_row_spacing_in", label: "In-row spacing (in, optional)", kind: "number" },
    { key: "target_pop_per_acre", label: "Target population / acre", kind: "number" , attrs: { min: "0" } },
    { key: "seeds_per_lb", label: "Seeds per lb", kind: "number" , attrs: { min: "0" } },
    { key: "germination_pct", label: "Germination %", kind: "number", whenBlank: 100 , attrs: { min: "0" } },
    { key: "seed_price_per_lb", label: "Seed price ($/lb, optional)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "s", id: "sr-out-s", label: "Seeds / acre", value: (r) => fmt(r.seeds_per_acre, 0) },
    { key: "l", id: "sr-out-l", label: "Lbs / acre",   value: (r) => fmt(r.lbs_per_acre, 2) },
    { key: "c", id: "sr-out-c", label: "Cost / acre",  value: (r) => r.cost_per_acre === null ? "-" : "$" + fmt(r.cost_per_acre, 2) },
  ],
  compute: computeSeedRate,
 attrs: { min: "0" } });

const renderDrawbarPower = _r({
  citation: "Citation: ASAE D497.5 Figure 1 (drawbar-to-PTO power ratio by tractor type and tractive condition). Drawbar HP = (pull * speed) / 375; PTO HP = drawbar HP / ratio.",
  example: drawbarPowerExample.inputs,
  fields: [
    { key: "pull_lb", label: "Drawbar pull (lb)", kind: "number" , attrs: { min: "0" } },
    { key: "speed_mph", label: "Ground speed (mph)", kind: "number" , attrs: { min: "0" } },
    { key: "surface", label: "Surface", kind: "select", options: SURFACE_OPTIONS },
    { key: "tractor_type", label: "Tractor type", kind: "select", options: TRACTOR_TYPE_OPTIONS },
  ],
  outputs: [
    { key: "d", id: "tp-out-d", label: "Drawbar HP", value: (r) => fmt(r.drawbar_hp, 1) + " hp" },
    { key: "p", id: "tp-out-p", label: "PTO HP estimate", value: (r) => fmt(r.pto_hp_estimate, 1) + " hp" },
    { key: "e", id: "tp-out-e", label: "Tractive efficiency", value: (r) => fmt(r.tractive_efficiency, 2) },
  ],
  compute: computeDrawbarPower,
 attrs: { min: "0" } });

const renderDrawbarPull = _r({
  citation: "Citation: ASAE D497.5 Figure 1 (drawbar-to-PTO power ratio by tractor type and tractive condition). Drawbar pull = 375 x drawbar_hp / speed, from drawbar HP = (pull * speed) / 375. A PTO rating converts to drawbar with the tractive efficiency (drawbar_hp = pto_hp x efficiency).",
  example: drawbarPullExample.inputs,
  fields: [
    { key: "power_hp", label: "Power (hp)", kind: "number" , attrs: { min: "0" } },
    { key: "power_basis", label: "Power basis", kind: "select", options: [{ value: "drawbar", label: "Drawbar HP" }, { value: "pto", label: "PTO HP" }] },
    { key: "speed_mph", label: "Ground speed (mph)", kind: "number" , attrs: { min: "0" } },
    { key: "surface", label: "Surface", kind: "select", options: SURFACE_OPTIONS },
    { key: "tractor_type", label: "Tractor type", kind: "select", options: TRACTOR_TYPE_OPTIONS },
  ],
  outputs: [
    { key: "p", id: "dbp-out-p", label: "Drawbar pull", value: (r) => fmt(r.pull_lb, 0) + " lb" },
    { key: "d", id: "dbp-out-d", label: "Drawbar HP used", value: (r) => fmt(r.drawbar_hp, 1) + " hp (tractive eff " + fmt(r.tractive_efficiency, 2) + ")" },
    { key: "n", id: "dbp-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDrawbarPull,
});

function renderUniformity(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Christiansen 1942. CU = 100 * (1 - sum|x - mean| / (n * mean)). DU = 100 * mean(low quartile) / mean.";
  attachExampleButton(inputRegion, () => fillExample(uniformityExample.inputs));
  const list = document.createElement("div"); inputRegion.appendChild(list);
  const rows = [];
  for (let i = 0; i < 12; i++) {
    const wrap = document.createElement("div"); wrap.className = "field";
    const vF = makeRowField("Catch can " + (i + 1) + " volume", "iu-can" + i, { step: "any", min: "0" });
    const v = vF.input;
    wrap.appendChild(vF.wrap); list.appendChild(wrap);
    v.addEventListener("input", update);
    rows.push(v);
  }
  const oM = makeOutputLine(outputRegion, "Mean", "iu-out-m");
  const oC = makeOutputLine(outputRegion, "Christiansen CU", "iu-out-c");
  const oD = makeOutputLine(outputRegion, "Distribution Uniformity", "iu-out-d");
  const oF = makeOutputLine(outputRegion, "Pass / fail", "iu-out-f");
  function fillExample(v) {
    for (let i = 0; i < rows.length; i++) {
      rows[i].value = v.catch_volumes[i] !== undefined ? v.catch_volumes[i] : "";
    }
    update();
  }
  function update() {
    // A dry can typed as 0 is a reading; a blank row is not. Until 2026-11-15
    // Number("") read every blank row as a dry can, so the worked example's 8
    // cans in 12 rows printed DU 0.0% (2025's `v > 0` dropped real dry cans).
    // A negative reading is passed on so the compute names it; until 2026-11-15 it was dropped here.
    const vals = rows.filter((r) => r.value.trim() !== "").map((r) => Number(r.value));
    if (vals.length < 4) { oM.textContent = "Need at least 4 readings."; oC.textContent = "-"; oD.textContent = "-"; oF.textContent = "-"; return; }
    const r = computeUniformity({ catch_volumes: vals }); stepsFor(outputRegion, inputRegion, ["catch_volumes"], r);
    if (r.error) { oM.textContent = r.error; return; }
    oM.textContent = fmt(r.mean, 3);
    oC.textContent = fmt(r.CU, 1) + " %";
    oD.textContent = fmt(r.DU, 1) + " %";
    oF.textContent = (r.pass_CU_85 ? "CU pass" : "CU fail") + " / " + (r.pass_DU_75 ? "DU pass" : "DU fail");
  }
}

const renderBulkDensity = _r({
  citation: "Citation: USDA NRCS Soil Quality Indicators: Bulk Density, Table 2 (bulk density that affects and that restricts root growth, by texture). Bulk density = dry mass / core volume; porosity = 1 - (bulk / particle). Does not apply to red clayey soils or volcanic ash.",
  example: bulkDensityExample.inputs,
  fields: [
    { key: "dry_mass_g", label: "Dry core mass (g)", kind: "number" , attrs: { min: "0" } },
    { key: "core_volume_cc", label: "Core volume (cc)", kind: "number" , attrs: { min: "0" } },
    { key: "particle_density_pcc", label: "Particle density (g/cc)", kind: "number", whenBlank: 2.65 , attrs: { min: "0" } },
    { key: "texture", label: "Texture", kind: "select", options: Object.keys(COMPACTION_THRESHOLDS_PCC).map((k) => ({ value: k, label: k.replace(/_/g, " ") + (k === "clay" ? " (over 45% clay)" : "") })) },
  ],
  outputs: [
    { key: "b", id: "bd-out-b", label: "Bulk density", value: (r) => fmt(r.bulk_density, 2) + " g/cc" },
    { key: "p", id: "bd-out-p", label: "Porosity",     value: (r) => fmt(r.total_porosity * 100, 1) + " %" },
    { key: "f", id: "bd-out-f", label: "Compacted?",   value: (r) => r.compacted ? "YES, restricts root growth (> " + r.compaction_threshold + " g/cc)" : r.root_growth_affected ? "not yet restrictive, but root growth is affected (>= " + r.root_growth_threshold + " g/cc; restrictive above " + r.compaction_threshold + ")" : "no (below " + r.root_growth_threshold + " g/cc, where root growth starts to be affected)" },
  ],
  compute: computeBulkDensity,
});

const renderCropYield = _r({
  citation: "Citation: Public extension-service practice. Yield bu/acre = strip lb adjusted to standard moisture / acres in strip / test weight.",
  example: cropYieldExample.inputs,
  fields: [
    { key: "crop", label: "Crop", kind: "select", options: Object.keys(STD_MOISTURE_PCT).map((k) => ({ value: k, label: k })) },
    { key: "rows_per_pass", label: "Rows per pass", kind: "number", default: 6 , attrs: { min: "0" } },
    { key: "row_spacing_in", label: "Row spacing (in)", kind: "number" , attrs: { min: "0" } },
    { key: "measured_length_ft", label: "Measured length (ft)", kind: "number" , attrs: { min: "0" } },
    { key: "weight_in_strip_lb", label: "Weight in strip (lb)", kind: "number" , attrs: { min: "0" } },
    { key: "current_moisture_pct", label: "Current moisture %", kind: "number" , attrs: { min: "0" } },
    { key: "ground_loss_lb_in_area", label: "Ground-loss weight (lb, optional)", kind: "number" },
    { key: "ground_loss_area_ft2", label: "Ground-loss area (ft², optional)", kind: "number" },
  ],
  outputs: [
    { key: "y", id: "cy-out-y", label: "Yield (bu/acre, std moisture)", value: (r) => fmt(r.yield_bu_per_acre, 1) },
    { key: "s", id: "cy-out-s", label: "Standard moisture", value: (r) => r.std_moisture_pct + " %" },
    { key: "l", id: "cy-out-l", label: "Harvest loss", value: (r) => r.harvest_loss_pct === null ? "-" : fmt(r.harvest_loss_pct, 1) + " %" },
  ],
  compute: computeCropYield,
});

// =====================================================================
// v9 §H.4: Temperature-Humidity Index (THI) for livestock
// =====================================================================
//
// USDA-ARS / Kansas State Cooperative Extension public formula. The
// THI index combines dry-bulb temperature and relative humidity into
// a single heat-stress index, with species-specific stress bands.
//
//   THI = T_F - (0.55 - 0.0055 * RH) * (T_F - 58)
//
// Equivalent in Celsius:
//   THI = (1.8 * T_C + 32) - (0.55 - 0.0055 * RH) * (1.8 * T_C - 26)
//
// The two forms are algebraically equivalent given F = 1.8C + 32; the
// implementation works in Fahrenheit internally to avoid conversion
// noise.

// Species-specific stress thresholds. Mild / moderate / severe /
// emergency bands per USDA-ARS livestock heat-stress publications and
// Kansas State University Cooperative Extension. The dairy-cow values
// (THI 72 / 79 / 89 / 99 break points) are the most commonly cited;
// other species adapted from the same sources.
export const THI_THRESHOLDS = {
  "dairy-cow":  { mild: 72, moderate: 79, severe: 89, emergency: 99, label: "Dairy cattle (most heat-sensitive)" },
  "beef-cow":   { mild: 74, moderate: 80, severe: 90, emergency: 99, label: "Beef cattle" },
  "hog":        { mild: 75, moderate: 82, severe: 90, emergency: 99, label: "Swine (hog)" },
  "poultry":    { mild: 70, moderate: 75, severe: 85, emergency: 95, label: "Poultry (broiler)" },
  "horse":      { mild: 72, moderate: 79, severe: 89, emergency: 99, label: "Horse" },
};

const THI_INTERVENTIONS = {
  none:      "No intervention needed.",
  mild:      "Mild stress: provide shade and adequate fresh water.",
  moderate:  "Moderate stress: add fans or sprinklers; verify watering capacity.",
  severe:    "Severe stress: combine fans + sprinklers / soakers; reduce stocking density.",
  emergency: "Emergency: full cooling required; consider relocating animals to climate-controlled facilities.",
};

// dims: in { temperature: T, unit: dimensionless, rh_percent: dimensionless, animal: dimensionless, ventilation: dimensionless }
//        out: { THI: T, T_F: T, T_C: T, band: dimensionless, intervention: dimensionless, animal: dimensionless, species_label: dimensionless, species_thresholds: dimensionless, warnings: dimensionless }
// (Temperature inputs and outputs carry the §7.1 base-token `T`
//  (time-or-temperature shortcut). The unit toggle, species
//  selector, and ventilation mode are categorical tokens
//  (dimensionless); relative humidity is a percent (dimensionless).
//  The Kansas State THI formula combines temperature `T` with a
//  dimensionless humidity correction, so the index surfaces as a
//  temperature `T`.)
export function computeTHI({
  temperature = null,
  unit = "F",
  rh_percent = null,
  animal = "dairy-cow",
  ventilation = "closed",
} = {}) {
  if ([temperature, rh_percent].some((x) => x === null || x === "")) return { error: "Enter the air temperature and the relative humidity." };
  const T = Number(temperature);
  const RH = Number(rh_percent);
  if (!Number.isFinite(T)) return { error: "Temperature must be a number." };
  if (!(RH >= 0 && RH <= 100)) return { error: "Relative humidity must be 0 to 100 percent." };
  const species = THI_THRESHOLDS[animal];
  if (!species) return { error: "Unknown animal type. Use one of: " + Object.keys(THI_THRESHOLDS).join(", ") + "." };
  const u = String(unit).toUpperCase();
  if (u !== "F" && u !== "C") return { error: "Unit must be 'F' or 'C'." };

  const T_F = u === "F" ? T : (1.8 * T + 32);
  const T_C = u === "C" ? T : ((T - 32) / 1.8);
  const THI = T_F - (0.55 - 0.0055 * RH) * (T_F - 58);

  let band;
  let intervention_key;
  if (THI < species.mild)          { band = "none";      intervention_key = "none"; }
  else if (THI < species.moderate) { band = "mild";      intervention_key = "mild"; }
  else if (THI < species.severe)   { band = "moderate";  intervention_key = "moderate"; }
  else if (THI < species.emergency){ band = "severe";    intervention_key = "severe"; }
  else                             { band = "emergency"; intervention_key = "emergency"; }

  const warnings = [];
  if (T_F < 50) warnings.push("Temperature below 50 F: no heat stress expected; check cold-stress tools instead.");
  if (ventilation === "open") warnings.push("Open ventilation provides natural cooling; effective THI band may be one step lower than computed.");

  return {
    THI,
    T_F, T_C,
    band,
    intervention: THI_INTERVENTIONS[intervention_key],
    animal,
    species_label: species.label,
    species_thresholds: species,
    warnings,
  };
}

export const thiExample = {
  // 90 F, 60% RH, dairy cow -> THI 82.96, moderate band per the USDA-ARS table.
  inputs: { temperature: 90, unit: "F", rh_percent: 60, animal: "dairy-cow", ventilation: "closed" },
};

function renderTHI(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per USDA-ARS livestock heat-stress research publications and Kansas State University Cooperative Extension. Public domain. Free at usda.gov and at K-State Research and Extension.";

  const t = makeNumber("Temperature", "thi-t", { step: "any" });
  const u = makeSelect("Unit", "thi-u", [
    { value: "F", label: "Fahrenheit", selected: true },
    { value: "C", label: "Celsius" },
  ]);
  const rh = makeNumber("Relative humidity (%)", "thi-rh", { step: "any", min: "0", max: "100" });
  const a = makeSelect("Animal type", "thi-animal",
    Object.keys(THI_THRESHOLDS).map((k) => ({ value: k, label: THI_THRESHOLDS[k].label, selected: k === "dairy-cow" })),
  );
  const v = makeSelect("Ventilation", "thi-vent", [
    { value: "closed", label: "Closed / housed", selected: true },
    { value: "open",   label: "Open / pasture" },
  ]);
  for (const f of [t, u, rh, a, v]) inputRegion.appendChild(f.wrap);

  attachExampleButton(inputRegion, () => {
    t.input.value = "90"; u.select.value = "F"; rh.input.value = "60";
    a.select.value = "dairy-cow"; v.select.value = "closed"; update();
  });

  const oTHI = makeOutputLine(outputRegion, "THI", "thi-out-thi");
  const oB = makeOutputLine(outputRegion, "Stress band", "thi-out-b");
  const oI = makeOutputLine(outputRegion, "Recommended intervention", "thi-out-i");
  const oW = makeOutputLine(outputRegion, "Notes", "thi-out-w");

  function readNum(input) {
    if (input.value === "") return null;
    const n = Number(input.value);
    return Number.isFinite(n) ? n : null;
  }
  const update = debounce(() => {
    const r = computeTHI({
      temperature: readNum(t.input),
      unit: u.select.value,
      rh_percent: readNum(rh.input),
      animal: a.select.value,
      ventilation: v.select.value,
    }); stepsFor(outputRegion, inputRegion, ["temperature", "unit", "rh_percent", "animal", "ventilation"], r);
    if (r.error) {
      oTHI.textContent = r.error; oB.textContent = ""; oI.textContent = ""; oW.textContent = "";
      return;
    }
    oTHI.textContent = fmt(r.THI, 1);
    oB.textContent = r.band;
    oI.textContent = r.intervention;
    oW.textContent = r.warnings.length > 0 ? r.warnings.join(" ") : "USDA-ARS thresholds; consult a veterinarian for site-specific guidance.";
  }, DEBOUNCE_MS);
  for (const f of [t.input, u.select, rh.input, a.select, v.select]) f.addEventListener("input", update);
}

// =====================================================================
// v9 §H.3: Sprayer 1/128-acre calibration
// =====================================================================
//
// USDA Cooperative Extension public method. The 1/128-acre method
// exploits the convenient identity that 1 fluid ounce per nozzle
// collected over 1/128 acre equals 1 gallon per acre application
// rate, because there are 128 fl oz in a gallon.
//
//   acre_fraction      = 1 / 128 (definition)
//   1/128 acre (ft^2)  = 43560 / 128 = 340.3125
//   travel_distance_ft = 340.3125 / boom_width_ft
//   gpa_actual         = oz_per_nozzle  (when measured over 1/128 acre)
//
// The renderer surfaces the travel-distance lookup, the elapsed time
// (for ground-speed verification), and the application rate against
// an optional target. When the actual GPA exceeds the target, the
// calculator suggests reducing speed or pressure; when below, the
// opposite.

// dims: in { boom_width_ft: L, oz_per_nozzle: L^3, time_s: T, target_gpa: L }
//        out: { travel_distance_ft: L, gpa_actual: L, ground_speed_mph: L T^-1, suggested_speed_mph: L T^-1, adjustment: dimensionless, target_gpa: L, warnings: dimensionless }
// (Boom width and travel distance are lengths `L`; ounces per
//  nozzle is a volume `L^3`; travel time is `T` (time leg of the
//  shortcut). GPA carries volume-per-area `L^3 L^-2 = L` per the
//  same §7.1 convention as computeGPA. Ground speed is `L T^-1`.
//  The 43560/128 acre-fraction constant absorbs the 1/128-acre
//  identity at the source level. Adjustment / warnings are
//  categorical (dimensionless).)
export function computeSprayerCalibration({
  boom_width_ft = 0,
  oz_per_nozzle = 0,
  time_s = 0,
  target_gpa = 0,
  field_acres = 0,
  tank_size_gal = 0,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const W = Number(boom_width_ft) || 0;
  const oz = Number(oz_per_nozzle) || 0;
  const t = Number(time_s) || 0;
  const target = Number(target_gpa) || 0;
  if (!(W > 0)) return { error: "Boom width must be positive (ft)." };
  if (!(oz > 0)) return { error: "Ounces per nozzle must be positive." };
  if (!(t > 0)) return { error: "Travel time must be positive (s)." };
  if (target < 0) return { error: "Target GPA cannot be negative." };

  // 1/128 acre in square feet. W is the width ONE nozzle sprays -- the nozzle
  // spacing on a boom -- because the ounces are caught from one nozzle. Until
  // 2026-09-18 the field was labeled "Boom width", so a 20 ft boom with 20 in
  // spacing gave a 17 ft course and read 20 GPA where the rig applies 240.
  const acre_fraction_ft2 = 43560 / 128;
  const travel_distance_ft = acre_fraction_ft2 / W;
  // 1/128-acre identity: gpa_actual = oz_per_nozzle.
  const gpa_actual = oz;
  // Verify ground speed for record-keeping.
  const speed_mph = (travel_distance_ft / t) * (3600 / 5280);

  let adjustment = null;
  let suggested_speed_mph = null;
  if (target > 0) {
    if (Math.abs(gpa_actual - target) / target > 0.05) {
      // > 5% deviation; suggest a speed change to land at target.
      // GPA scales inversely with speed: speed_new / speed_now = gpa_actual / target.
      suggested_speed_mph = speed_mph * (gpa_actual / target);
      adjustment = gpa_actual > target
        ? "Over-applying: increase ground speed (or reduce pressure) to reduce GPA."
        : "Under-applying: reduce ground speed (or increase pressure) to raise GPA.";
    } else {
      adjustment = "Within 5% of target; calibration acceptable.";
    }
  }

  const warnings = [];
  if (travel_distance_ft < 50) warnings.push("Travel distance under 50 ft: the spray width is large enough that the precision degrades; consider 2x distance.");
  if (oz < 1) warnings.push("Volume per nozzle under 1 oz: below the precision threshold; re-collect at 2x distance.");

  // v23 EN.19: tank batches and refill points from field acres + tank size.
  // total spray volume = GPA x acres; loads = ceil(volume / tank); acres per
  // tank = tank / GPA. All optional; default (no field/tank) omits them.
  const facres = Number(field_acres) || 0;
  const tank = Number(tank_size_gal) || 0;
  let total_volume_gal = null, tank_loads = null, acres_per_tank = null;
  if (facres > 0 && Number.isFinite(facres) && gpa_actual > 0) {
    const v = gpa_actual * facres;
    if (Number.isFinite(v)) total_volume_gal = v;
  }
  if (tank > 0 && Number.isFinite(tank)) {
    if (total_volume_gal != null) tank_loads = Math.ceil(total_volume_gal / tank - 1e-9);
    if (gpa_actual > 0) { const a = tank / gpa_actual; if (Number.isFinite(a)) acres_per_tank = a; }
  }

  return {
    travel_distance_ft,
    gpa_actual,
    ground_speed_mph: speed_mph,
    suggested_speed_mph,
    adjustment,
    target_gpa: target > 0 ? target : null,
    total_volume_gal,
    tank_loads,
    acres_per_tank,
    warnings,
  };
}

export const sprayerCalibrationExample = {
  // Extension 1/128-acre method: 20 in (1.667 ft) nozzle spacing at 4 mph
  // course = 340.3125 / 1.6667 = 204.2 ft
  // time at 4 mph = 204.2 / (4 * 5280/3600) = 204.2 / 5.867 = 34.8 s
  // catch 20 oz from one nozzle -> 20 GPA at target 20 -> within 5%
  inputs: { boom_width_ft: 20 / 12, oz_per_nozzle: 20, time_s: 34.8, target_gpa: 20 },
};

function renderSprayerCalibration(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per USDA Cooperative Extension Service public 1/128-acre calibration method. Pesticide label rates govern application; pesticide-applicator license governs use. Free at extension.org and at land-grant university extension offices.";

  const w = makeNumber("Nozzle spacing -- width one nozzle sprays (ft)", "sc-w", { step: "any", min: "0" });
  const oz = makeNumber("Ounces collected per nozzle (over 1/128 acre)", "sc-oz", { step: "any", min: "0" });
  const t = makeNumber("Time to travel the distance (s)", "sc-t", { step: "any", min: "0" });
  const tg = makeNumber("Target application rate (GPA; optional)", "sc-tg", { step: "any", min: "0" });
  // v23 EN.19: field acres + tank size for tank-batches and refill points.
  const fa = makeNumber("Field acres (optional)", "sc-fa", { step: "any", min: "0" });
  const tk = makeNumber("Tank size (gal; optional)", "sc-tk", { step: "any", min: "0" });
  for (const f of [w, oz, t, tg, fa, tk]) inputRegion.appendChild(f.wrap);

  attachExampleButton(inputRegion, () => {
    w.input.value = "1.667"; oz.input.value = "20"; t.input.value = "34.8"; tg.input.value = "20"; fa.input.value = "80"; tk.input.value = "300"; update();
  });

  const oTD = makeOutputLine(outputRegion, "Travel distance for 1/128 acre (ft)", "sc-out-td");
  const oG = makeOutputLine(outputRegion, "Application rate (GPA)", "sc-out-g");
  const oS = makeOutputLine(outputRegion, "Ground speed (mph)", "sc-out-s");
  const oA = makeOutputLine(outputRegion, "Adjustment", "sc-out-a");
  const oTank = makeOutputLine(outputRegion, "Tank batches (if acres + tank)", "sc-out-tank");
  const oW = makeOutputLine(outputRegion, "Notes", "sc-out-w");

  function readNum(input) {
    if (input.value === "") return null;
    const n = Number(input.value);
    return Number.isFinite(n) ? n : null;
  }
  const update = debounce(() => {
    const r = computeSprayerCalibration({
      boom_width_ft: readNum(w.input),
      oz_per_nozzle: readNum(oz.input),
      time_s: readNum(t.input),
      target_gpa: readNum(tg.input) || 0,
      field_acres: readNum(fa.input) || 0,
      tank_size_gal: readNum(tk.input) || 0,
    }); stepsFor(outputRegion, inputRegion, ["boom_width_ft", "oz_per_nozzle", "time_s", "target_gpa", "field_acres", "tank_size_gal"], r);
    if (r.error) {
      oTD.textContent = r.error; oG.textContent = ""; oS.textContent = ""; oA.textContent = ""; oTank.textContent = ""; oW.textContent = "";
      return;
    }
    oTD.textContent = fmt(r.travel_distance_ft, 1) + " ft";
    oG.textContent = fmt(r.gpa_actual, 1) + " GPA";
    oS.textContent = fmt(r.ground_speed_mph, 2) + " mph";
    oTank.textContent = r.total_volume_gal == null ? "(enter field acres)" : (fmt(r.total_volume_gal, 0) + " gal total" + (r.tank_loads == null ? "" : ", " + r.tank_loads + " tank loads, " + fmt(r.acres_per_tank, 1) + " acres/tank"));
    if (r.adjustment) {
      oA.textContent = r.adjustment + (r.suggested_speed_mph ? " Try " + fmt(r.suggested_speed_mph, 2) + " mph." : "");
    } else {
      oA.textContent = "(no target entered)";
    }
    oW.textContent = r.warnings.length > 0 ? r.warnings.join(" ") : "USDA public-domain method; pesticide label governs.";
  }, DEBOUNCE_MS);
  // Until 2026-10-08 field acres and tank size had no listener.
  for (const f of [w.input, oz.input, t.input, tg.input, fa.input, tk.input]) f.addEventListener("input", update);
}

// --- spec-v17 L.1 Acre-foot irrigation requirement (ET-based) --------

// Mid-season crop coefficients Kc per FAO Irrigation and Drainage Paper
// 56 (Allen et al. 1998) Table 12. Representative single-value mid-season
// Kc; the full FAO 56 method varies Kc by growth stage. The reference ET
// (ET0) is user-supplied from the local CIMIS / Mesonet / NOAA station.
// Until 2026-09-24 alfalfa read 1.15, which Table 12 does not list (0.95
// averaged over cuttings, 1.20 within one), and turfgrass 0.80, below both
// the cool-season 0.95 and the warm-season 0.85 -- a cool-season lawn was
// scheduled 16% short.
export const FAO56_CROP_KC = {
  alfalfa: 0.95,
  alfalfa_cutting: 1.20,
  corn: 1.20,
  cotton: 1.15,
  wheat: 1.15,
  pasture: 0.95,
  turfgrass: 0.95,
  turfgrass_warm: 0.85,
  vegetables: 1.05,
};
const FAO56_CROP_LABELS = {
  alfalfa: "Alfalfa hay, season average", alfalfa_cutting: "Alfalfa hay, within one cutting",
  corn: "Corn (field, grain)", cotton: "Cotton", wheat: "Wheat", pasture: "Pasture (rotated grazing)",
  turfgrass: "Turfgrass, cool season", turfgrass_warm: "Turfgrass, warm season", vegetables: "Small vegetables",
};

// Application efficiency by irrigation method (NRCS Irrigation Guide).
export const IRRIGATION_EFFICIENCY_PCT = {
  drip: 90,
  sprinkler: 75,
  flood: 50,
};

const GAL_PER_ACRE_FT = 43560 * 1728 / 231;

// dims: in { crop: dimensionless, et_ref_in_per_day: L T^-1, period_days: T, area_acres: L^2, efficiency_pct: dimensionless, rainfall_in: L } out: { et_crop_in: L, gross_in: L, acre_ft: L^3, gallons: L^3, area_acres: L^2, efficiency_pct: dimensionless, net_in: L, period_days: T, rainfall_in: L, et_ref_in_per_day: L T^-1, kc: dimensionless }
export function computeIrrigationRequirement({
  crop = "corn",
  et_ref_in_per_day = 0,
  period_days = 0,
  area_acres = 0,
  efficiency_pct = 75,
  rainfall_in = 0,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A DECLARED bound is not an enforced one: the page's number box stops a
  // negative, the agent door hands it straight to the compute, and the
  // sign-typo guard skips any field declaring min >= 0 -- so this one was
  // unguarded on both counts. Checks the SUPPLIED value, so a blank box
  // still takes its default.
  if (Number(arguments[0]?.rainfall_in) < 0) return { error: "Effective rainfall cannot be negative (in)." };
  // An efficiency is a percent; 0 < value < 1 is a fraction typed into a percent field (added 2026-09-26).
  if (["efficiency_pct"].some((k) => { const v = Number(arguments[0]?.[k]); return v > 0 && v < 1; })) return { error: "Enter efficiencies as a percent (85 for 85%), not a fraction." };
  const kc = FAO56_CROP_KC[crop];
  if (kc === undefined) return { error: "Unknown crop '" + crop + "'." };
  const et0 = Number(et_ref_in_per_day);
  const days = Number(period_days);
  const area = Number(area_acres);
  const eff = Number(efficiency_pct);
  const rain = Number(rainfall_in) || 0;
  if (!(et0 > 0)) return { error: "Enter a positive reference ET (in/day)." };
  if (!(days > 0)) return { error: "Enter a positive period length (days)." };
  if (!(area > 0)) return { error: "Enter a positive field area (acres)." };
  if (!(eff > 0 && eff <= 100)) return { error: "Irrigation efficiency must be between 0 and 100 percent." };

  const et_crop_in = kc * et0 * days;
  const net_in = Math.max(0, et_crop_in - rain);
  const gross_in = net_in / (eff / 100);
  const acre_ft = (gross_in * area) / 12;
  const gallons = acre_ft * GAL_PER_ACRE_FT;

  const warnings = [];
  if (kc < 0.2 || kc > 1.4) warnings.push("Crop coefficient outside the typical 0.2-1.4 range; verify against FAO 56 Table 12 for the growth stage.");
  if (net_in === 0) warnings.push("Rainfall meets or exceeds crop ET for the period; no irrigation is required.");

  return {
    crop,
    kc,
    et_ref_in_per_day: et0,
    period_days: days,
    et_crop_in,
    rainfall_in: rain,
    net_in,
    efficiency_pct: eff,
    gross_in,
    area_acres: area,
    acre_ft,
    gallons,
    warnings,
  };
}

export const irrigationRequirementExample = {
  // Corn (Kc 1.20), 0.25 in/day ET0 over a 30-day period, 80 acres,
  // 90% drip efficiency, 1.0 in rainfall.
  // ET_crop = 1.20 * 0.25 * 30 = 9.0 in; net = 8.0; gross = 8.889 in;
  // acre-ft = 8.889 * 80 / 12 = 59.26.
  inputs: { crop: "corn", et_ref_in_per_day: 0.25, period_days: 30, area_acres: 80, efficiency_pct: 90, rainfall_in: 1.0 },
};

function renderIrrigationRequirement(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per FAO Irrigation and Drainage Paper 56 (Crop Evapotranspiration, Allen et al. 1998) and the USDA NRCS Irrigation Guide. ET_crop = Kc x ET0 x days; gross = max(0, ET_crop - rainfall) / efficiency; acre-ft = gross_in x acres / 12. Kc values from FAO 56 Table 12. Reference ET0 from your local CIMIS / Mesonet / NOAA station. Free at fao.org.";
  const crop = makeSelect("Crop", "ir-crop", Object.keys(FAO56_CROP_KC).map((k) => ({ value: k, label: FAO56_CROP_LABELS[k] + " (Kc " + FAO56_CROP_KC[k] + ")", selected: k === "corn" })));
  const et0 = makeNumber("Reference ET0 (in/day)", "ir-et0", { step: "any", min: "0" });
  const days = makeNumber("Period length (days)", "ir-days", { step: "any", min: "0" });
  const area = makeNumber("Field area (acres)", "ir-area", { step: "any", min: "0" });
  const eff = makeSelect("Irrigation method (efficiency)", "ir-eff", [
    { value: "90", label: "Drip (90%)", selected: true },
    { value: "75", label: "Sprinkler (75%)" },
    { value: "50", label: "Flood (50%)" },
  ]);
  const rain = makeNumber("Effective rainfall over the period (in)", "ir-rain", { step: "any", min: "0" });
  for (const f of [crop, et0, days, area, eff, rain]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    crop.select.value = "corn"; et0.input.value = "0.25"; days.input.value = "30";
    area.input.value = "80"; eff.select.value = "90"; rain.input.value = "1.0"; update();
  });

  const oEt = makeOutputLine(outputRegion, "Crop ET demand", "ir-out-et");
  const oNet = makeOutputLine(outputRegion, "Net / gross depth", "ir-out-net");
  const oVol = makeOutputLine(outputRegion, "Total water", "ir-out-vol");
  const oNote = makeOutputLine(outputRegion, "Notes", "ir-out-note");

  function readNum(input) { if (input.value === "") return null; const n = Number(input.value); return Number.isFinite(n) ? n : null; }
  const update = debounce(() => {
    const r = computeIrrigationRequirement({
      crop: crop.select.value,
      et_ref_in_per_day: readNum(et0.input),
      period_days: readNum(days.input),
      area_acres: readNum(area.input),
      efficiency_pct: Number(eff.select.value),
      rainfall_in: readNum(rain.input),
    }); stepsFor(outputRegion, inputRegion, ["crop", "et_ref_in_per_day", "period_days", "area_acres", "efficiency_pct", "rainfall_in"], r);
    if (r.error) { oEt.textContent = r.error; oNet.textContent = "-"; oVol.textContent = "-"; oNote.textContent = ""; return; }
    oEt.textContent = fmt(r.et_crop_in, 2) + " in (Kc " + r.kc + " x " + fmt(r.et_ref_in_per_day, 2) + " in/day x " + fmt(r.period_days, 0) + " d)";
    oNet.textContent = fmt(r.net_in, 2) + " in net / " + fmt(r.gross_in, 2) + " in gross (" + r.efficiency_pct + "% eff)";
    oVol.textContent = fmt(r.acre_ft, 2) + " acre-ft (" + fmt(r.gallons, 0) + " gal) over " + fmt(r.area_acres, 0) + " " + (fmt(r.area_acres, 0) === "1" ? "acre" : "acres");
    oNote.textContent = r.warnings.length ? r.warnings.join(" ") : "Gross depth applied across the field; compare against your water right or allocation.";
  }, DEBOUNCE_MS);
  for (const el of [et0.input, days.input, area.input, rain.input]) el.addEventListener("input", update);
  for (const s of [crop.select, eff.select]) s.addEventListener("change", update);
}

// --- spec-v17 L.3 Cattle stocking rate (AUM) -------------------------

// Animal-unit equivalents: USDA NRCS National Range and Pasture Handbook
// Table 6-5. One animal unit (AU) = a 1,000 lb cow with calf eating 26 lb of
// dry matter a day, and an animal-unit-month is 790 lb (26 x 30.4 days).
// Until 2026-09-24 the AUM was 780 (a 30-day month) and a yearling was 0.7 AU,
// which is in no row: the table gives cattle 1 year old 0.60, 2 years old 0.80.
export const ANIMAL_UNIT_EQUIV = {
  cow_calf: 1.0,
  yearling: 0.6,
  cattle_2yr: 0.8,
  bull: 1.35,
  sheep: 0.2,
  horse: 1.25,
};
const AUM_LB_DM = 790;
const AU_LB_DM_PER_DAY = 26;

// dims: in { area_acres: L^2, forage_lb_per_acre: M L^-2, utilization_pct: dimensionless, animal_class: dimensionless, herd_size: dimensionless } out: { available_forage_lb: M, aums_available: dimensionless, grazing_days: T, area_acres: L^2, utilization_pct: dimensionless, acres_per_head: L^2, au_equiv: dimensionless, forage_lb_per_acre: M L^-2, head_one_month: dimensionless, herd_size: dimensionless }
export function computeStockingRate({
  area_acres = 0,
  forage_lb_per_acre = 0,
  utilization_pct = 40,
  animal_class = "cow_calf",
  herd_size = 0,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A negative entry was accepted and changed the answer until 2026-11-15.
  if (["herd_size"].some((k) => Number(arguments[0]?.[k]) < 0)) return { error: "Herd size cannot be negative." };
  const au = ANIMAL_UNIT_EQUIV[animal_class];
  if (au === undefined) return { error: "Unknown animal class '" + animal_class + "'." };
  const area = Number(area_acres);
  const forage = Number(forage_lb_per_acre);
  const util = Number(utilization_pct);
  const herd = Number(herd_size) || 0;
  if (!(area > 0)) return { error: "Enter a positive pasture area (acres)." };
  if (!(forage > 0)) return { error: "Enter a positive forage production (lb/acre)." };
  if (!(util > 0 && util <= 100)) return { error: "Utilization must be between 0 and 100 percent." };

  const available_forage_lb = forage * area * (util / 100);
  const aums_available = available_forage_lb / AUM_LB_DM;
  // Head of this animal class the pasture carries for one 30-day month.
  const head_one_month = aums_available / au;
  // Grazing days for the entered herd of this class.
  const grazing_days = herd > 0 ? available_forage_lb / (herd * au * AU_LB_DM_PER_DAY) : null;
  const acres_per_head = herd > 0 ? area / herd : null;

  const warnings = [];
  if (util > 60) warnings.push("Utilization above 60% is an overgrazing risk on rangeland; the take-half-leave-half guideline targets 25-50% on arid range.");
  if (grazing_days != null && grazing_days < 30) warnings.push("The entered herd grazes the available forage in under a month; reduce herd size or supplement.");

  return {
    animal_class,
    au_equiv: au,
    area_acres: area,
    forage_lb_per_acre: forage,
    utilization_pct: util,
    available_forage_lb,
    aums_available,
    head_one_month,
    herd_size: herd,
    grazing_days,
    acres_per_head,
    warnings,
  };
}

export const stockingRateExample = {
  // 160 acres, 1,500 lb/acre forage, 40% utilization, cow-calf pairs,
  // herd of 30. available = 1500 * 160 * 0.40 = 96,000 lb; AUMs =
  // 96,000 / 790 = 121.52; grazing days (30 head) = 96,000 / (30*26) = 123.08.
  inputs: { area_acres: 160, forage_lb_per_acre: 1500, utilization_pct: 40, animal_class: "cow_calf", herd_size: 30 },
};

function renderStockingRate(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per USDA NRCS National Range and Pasture Handbook Ch. 6 (stocking rate). available forage = production x area x utilization; AUMs = available / 790 lb (26 lb dry matter/day x 30.4 days per animal unit, Table 6-5); animal-unit equivalents from Table 6-5. Drought and climate adjustments are essential. Free at nrcs.usda.gov for the handbook.";
  const area = makeNumber("Pasture area (acres)", "sr-area", { step: "any", min: "0" });
  const forage = makeNumber("Forage production (lb/acre)", "sr-forage", { step: "any", min: "0" });
  const util = makeNumber("Utilization (%)", "sr-util", { step: "any", min: "0", max: "100" });
  const cls = makeSelect("Animal class", "sr-cls", [
    { value: "cow_calf", label: "Cow-calf pair (1.0 AU)", selected: true },
    { value: "yearling", label: "Cattle, 1 year old (0.6 AU)" },
    { value: "cattle_2yr", label: "Cattle, 2 years old (0.8 AU)" },
    { value: "bull", label: "Bull, mature (1.35 AU)" },
    { value: "sheep", label: "Sheep (0.2 AU)" },
    { value: "horse", label: "Horse (1.25 AU)" },
  ]);
  const herd = makeNumber("Herd size (optional)", "sr-herd", { step: "1", min: "0" });
  for (const f of [area, forage, util, cls, herd]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    area.input.value = "160"; forage.input.value = "1500"; util.input.value = "40";
    cls.select.value = "cow_calf"; herd.input.value = "30"; update();
  });

  const oForage = makeOutputLine(outputRegion, "Available forage", "sr-out-forage");
  const oAum = makeOutputLine(outputRegion, "AUMs / carrying capacity", "sr-out-aum");
  const oDays = makeOutputLine(outputRegion, "Grazing days for the herd", "sr-out-days");
  const oNote = makeOutputLine(outputRegion, "Notes", "sr-out-note");

  function readNum(input) { if (input.value === "") return null; const n = Number(input.value); return Number.isFinite(n) ? n : null; }
  const update = debounce(() => {
    const r = computeStockingRate({
      area_acres: readNum(area.input),
      forage_lb_per_acre: readNum(forage.input),
      utilization_pct: readNum(util.input),
      animal_class: cls.select.value,
      herd_size: readNum(herd.input),
    }); stepsFor(outputRegion, inputRegion, ["area_acres", "forage_lb_per_acre", "utilization_pct", "animal_class", "herd_size"], r);
    if (r.error) { oForage.textContent = r.error; oAum.textContent = "-"; oDays.textContent = "-"; oNote.textContent = ""; return; }
    oForage.textContent = fmt(r.available_forage_lb, 0) + " lb dry matter (" + r.utilization_pct + "% of " + fmt(r.forage_lb_per_acre * r.area_acres, 0) + " lb)";
    oAum.textContent = fmt(r.aums_available, 1) + " AUMs; ~" + Math.floor(r.head_one_month) + " head of this class for one AUM (30.4 days)";
    oDays.textContent = r.grazing_days != null ? fmt(r.grazing_days, 0) + " " + (fmt(r.grazing_days, 0) === "1" ? "day" : "days") + " for " + r.herd_size + " head (" + fmt(r.acres_per_head, 1) + " acres/head)" : "enter a herd size";
    oNote.textContent = r.warnings.length ? r.warnings.join(" ") : "Carrying capacity from clip-and-weigh or the NRCS Ecological Site Description; adjust for drought.";
  }, DEBOUNCE_MS);
  for (const el of [area.input, forage.input, util.input, herd.input]) el.addEventListener("input", update);
  cls.select.addEventListener("change", update);
}

// --- spec-v17 L.4 Grain bin capacity ---------------------------------

// Standard (legal) bushel weights, lb per bushel. These are not FGIS grade figures: 7 CFR 810 sets
// minimum test weights by grade (corn No. 1 56, No. 2 54; oats No. 1 36, No. 2 33) and none for soybeans.
export const GRAIN_TEST_WEIGHT_LB_BU = {
  corn: 56,
  wheat: 60,
  soybeans: 60,
  oats: 32,
};
// 1 ft^3 = 0.8036 bushels (1 bushel = 1.2445 ft^3).
const BUSHELS_PER_FT3 = 0.8036;

// dims: in { diameter_ft: L, eave_height_ft: L, peak_height_ft: L, grain: dimensionless, packing_factor: dimensionless } out: { cylinder_ft3: L^3, cone_ft3: L^3, total_bushels: L^3, weight_lb: M, diameter_ft: L, packing_factor: dimensionless, total_ft3: L^3, cylinder_bushels: L^3, cone_bushels: L^3, test_weight_lb_bu: M L^-3 }
export function computeGrainBin({
  diameter_ft = 0,
  eave_height_ft = 0,
  peak_height_ft = 0,
  grain = "corn",
  packing_factor = 1.0,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const d = Number(diameter_ft);
  const eave = Number(eave_height_ft);
  const peak = Number(peak_height_ft) || 0;
  // A typed 0 was quietly replaced by the default until 2026-11-15.
  if (packing_factor != null && packing_factor !== "" && !(Number(packing_factor) > 0)) return { error: "Packing factor must be above 0 (1.0 for no packing)." };
  const pack = Number(packing_factor) || 1.0;
  const tw = GRAIN_TEST_WEIGHT_LB_BU[grain];
  if (tw === undefined) return { error: "Unknown grain '" + grain + "'." };
  if (!(d > 0)) return { error: "Enter a positive bin diameter (ft)." };
  if (!(eave > 0)) return { error: "Enter a positive eave (wall) height (ft)." };
  if (peak < 0) return { error: "Peak height cannot be negative." };
  if (!(pack > 0)) return { error: "Packing factor must be positive." };

  const area_ft2 = Math.PI * (d / 2) * (d / 2);
  const cylinder_ft3 = area_ft2 * eave;
  const cone_ft3 = (1 / 3) * area_ft2 * peak;
  const total_ft3 = (cylinder_ft3 + cone_ft3) * pack;
  const total_bushels = total_ft3 * BUSHELS_PER_FT3;
  const cylinder_bushels = cylinder_ft3 * pack * BUSHELS_PER_FT3;
  const cone_bushels = cone_ft3 * pack * BUSHELS_PER_FT3;
  const weight_lb = total_bushels * tw;

  const warnings = [];
  if (d > 105) warnings.push("Bin diameter above 105 ft is outside the typical farm range; verify the structure is commercial-engineered.");
  if (total_bushels > 1e6) warnings.push("Capacity above 1,000,000 bushels is commercial-elevator scale.");

  return {
    diameter_ft: d,
    grain,
    test_weight_lb_bu: tw,
    packing_factor: pack,
    cylinder_ft3,
    cone_ft3,
    total_ft3,
    cylinder_bushels,
    cone_bushels,
    total_bushels,
    weight_lb,
    warnings,
  };
}

export const grainBinExample = {
  // 30 ft diameter, 20 ft eave, 8 ft peak cone, corn, free-flow packing.
  // area = pi*15^2 = 706.86 ft^2; cyl = 14,137.2 ft^3; cone = 1,884.96;
  // total = 16,022.1 ft^3 -> 12,875 bu -> 721,022 lb at 56 lb/bu.
  inputs: { diameter_ft: 30, eave_height_ft: 20, peak_height_ft: 8, grain: "corn", packing_factor: 1.0 },
};

// dims: in { target_bushels: L^3, diameter_ft: L, peak_height_ft: L, packing_factor: dimensionless } out: { eave_height_ft: L, area_ft2: L^2, cone_bushels: L^3 }
export function computeGrainBinHeightForCapacity({ target_bushels = 0, diameter_ft = 0, peak_height_ft = 0, packing_factor = 1.0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const target = Number(target_bushels) || 0;
  const d = Number(diameter_ft) || 0;
  const peak = Number(peak_height_ft) || 0;
  // A typed 0 was quietly replaced by the default until 2026-11-15.
  if (packing_factor != null && packing_factor !== "" && !(Number(packing_factor) > 0)) return { error: "Packing factor must be above 0 (1.0 for no packing)." };
  const pack = Number(packing_factor) || 1.0;
  if (!(target > 0)) return { error: "Target capacity must be positive (bushels)." };
  if (!(d > 0)) return { error: "Bin diameter must be positive (ft)." };
  if (peak < 0) return { error: "Peak height cannot be negative." };
  if (!(pack > 0)) return { error: "Packing factor must be positive." };
  const area_ft2 = Math.PI * (d / 2) * (d / 2);
  const cone_ft3 = (1 / 3) * area_ft2 * peak;
  const target_ft3 = target / BUSHELS_PER_FT3;
  // Inverse of total_bushels = (area x eave + cone) x pack x 0.8036: eave = (target_ft3/pack - cone) / area.
  const eave_height_ft = (target_ft3 / pack - cone_ft3) / area_ft2;
  if (!Number.isFinite(eave_height_ft) || !(eave_height_ft > 0)) return { error: "The roof-cone capacity alone already meets the target at this diameter; no wall height is needed (lower the peak, narrow the bin, or raise the target)." };
  return {
    eave_height_ft, area_ft2, cone_bushels: cone_ft3 * pack * BUSHELS_PER_FT3,
    note: "The eave (wall) height a round bin needs to hold a target capacity, the inverse of the grain-bin-capacity tile: from bushels = (floor_area x eave + roof_cone) x packing x 0.8036, eave = (target_ft3/packing - cone_ft3) / floor_area, with 1 ft^3 = 0.8036 bushels. If a peaked (coned) fill is entered, its volume is credited first, so the wall is shorter. Capacity grows with the SQUARE of the diameter but only linearly with the wall, which is why a wider bin holds far more per foot of steel - doubling the diameter quarters the wall height for the same bushels on a level fill (with a peaked fill the cone grows with the floor area too, so the wall drops even further). This is the geometric fill volume, not a structural or aeration check; the bin manufacturer's rated capacity and the wall/foundation design govern."
  };
}
export const grainBinHeightForCapacityExample = { inputs: { target_bushels: 12875, diameter_ft: 30, peak_height_ft: 8, packing_factor: 1.0 } };

function renderGrainBinHeightForCapacity(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: bin geometry solved for the wall height: eave = (target_ft3/packing - roof_cone_ft3) / floor_area, from bushels = (area x eave + cone) x packing x 0.8036 (1 bushel = 1.2445 ft^3). A geometric fill volume; the bin manufacturer's rated capacity and the structure govern.";
  const bu = makeNumber("Target capacity (bushels)", "gbh-bu", { step: "any", min: "0" });
  const d = makeNumber("Bin diameter (ft)", "gbh-d", { step: "any", min: "0" });
  const peak = makeNumber("Roof/peak cone height (ft, 0 = flat)", "gbh-peak", { step: "any", min: "0" });
  const pack = makeNumber("Packing factor", "gbh-pack", { step: "any", min: "0" });
  for (const f of [bu, d, peak, pack]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { bu.input.value = "12875"; d.input.value = "30"; peak.input.value = "8"; pack.input.value = "1.0"; update(); });
  const oEave = makeOutputLine(outputRegion, "Required eave (wall) height", "gbh-out-eave");
  const oNote = makeOutputLine(outputRegion, "Note", "gbh-out-note");
  const update = debounce(() => {
    const r = computeGrainBinHeightForCapacity({ target_bushels: Number(bu.input.value) || 0, diameter_ft: Number(d.input.value) || 0, peak_height_ft: Number(peak.input.value) || 0, packing_factor: pack.input.value === "" ? 1.0 : Number(pack.input.value) }); stepsFor(outputRegion, inputRegion, ["target_bushels", "diameter_ft", "peak_height_ft", "packing_factor"], r);
    if (r.error) { oEave.textContent = r.error; oNote.textContent = ""; return; }
    oEave.textContent = fmt(r.eave_height_ft, 1) + " ft";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [bu, d, peak, pack]) f.input.addEventListener("input", update);
}

function renderGrainBin(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Bin geometry first-principles (cylinder + cone); bushels = ft^3 x 0.8036 (1 bushel = 1.2445 ft^3); standard (legal) bushel weights -- corn 56, wheat 60, soybeans 60, oats 32 lb -- which are not the USDA FGIS grade minimums in 7 CFR 810 (corn No. 1 56 / No. 2 54, oats No. 1 36). Free at ams.usda.gov/services/grain-inspection.";
  const d = makeNumber("Bin diameter (ft)", "gb-d", { step: "any", min: "0" });
  const eave = makeNumber("Eave (wall) height (ft)", "gb-eave", { step: "any", min: "0" });
  const peak = makeNumber("Peak cone height (ft; 0 for flat)", "gb-peak", { step: "any", min: "0" });
  const grain = makeSelect("Grain", "gb-grain", [
    { value: "corn", label: "Corn (56 lb/bu)", selected: true },
    { value: "wheat", label: "Wheat (60 lb/bu)" },
    { value: "soybeans", label: "Soybeans (60 lb/bu)" },
    { value: "oats", label: "Oats (32 lb/bu)" },
  ]);
  const pack = makeSelect("Packing factor", "gb-pack", [
    { value: "1.0", label: "Free-flow (1.00)", selected: true },
    { value: "1.05", label: "Packed (1.05)" },
  ]);
  for (const f of [d, eave, peak, grain, pack]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    d.input.value = "30"; eave.input.value = "20"; peak.input.value = "8";
    grain.select.value = "corn"; pack.select.value = "1.0"; update();
  });

  const oCyl = makeOutputLine(outputRegion, "Cylinder volume", "gb-out-cyl");
  const oCone = makeOutputLine(outputRegion, "Cone volume", "gb-out-cone");
  const oBu = makeOutputLine(outputRegion, "Total capacity", "gb-out-bu");
  const oNote = makeOutputLine(outputRegion, "Notes", "gb-out-note");

  function readNum(input) { if (input.value === "") return null; const n = Number(input.value); return Number.isFinite(n) ? n : null; }
  const update = debounce(() => {
    const r = computeGrainBin({
      diameter_ft: readNum(d.input),
      eave_height_ft: readNum(eave.input),
      peak_height_ft: readNum(peak.input),
      grain: grain.select.value,
      packing_factor: Number(pack.select.value),
    }); stepsFor(outputRegion, inputRegion, ["diameter_ft", "eave_height_ft", "peak_height_ft", "grain", "packing_factor"], r);
    if (r.error) { oCyl.textContent = r.error; oCone.textContent = "-"; oBu.textContent = "-"; oNote.textContent = ""; return; }
    oCyl.textContent = fmt(r.cylinder_ft3, 0) + " ft^3 (" + fmt(r.cylinder_bushels, 0) + " bu)";
    oCone.textContent = fmt(r.cone_ft3, 0) + " ft^3 (" + fmt(r.cone_bushels, 0) + " bu)";
    oBu.textContent = fmt(r.total_bushels, 0) + " bu (" + fmt(r.weight_lb, 0) + " lb at " + r.test_weight_lb_bu + " lb/bu)";
    oNote.textContent = r.warnings.length ? r.warnings.join(" ") : "Total capacity at the entered packing factor; actual fill depends on the fill cone angle and moisture.";
  }, DEBOUNCE_MS);
  for (const el of [d.input, eave.input, peak.input]) el.addEventListener("input", update);
  for (const s of [grain.select, pack.select]) s.addEventListener("change", update);
}

// --- v773: Horizontal (bunker) silo forage capacity (`bunker-silo-capacity`) ---
// Trapezoidal cross-section A = (bottom + top)/2 x depth; volume = A x length;
// tons = volume x density / 2000. Silage as-fed density is user-entered because
// it varies with dry matter and packing (~40-50 lb/ft^3 for corn silage).
// dims: in { bottom_width_ft: L, top_width_ft: L, average_depth_ft: L, length_ft: L, density_lb_ft3: M L^-3 } out: { cross_section_ft2: L^2, volume_ft3: L^3, volume_yd3: L^3, tons: M }
export function computeBunkerSiloCapacity({ bottom_width_ft = 0, top_width_ft = 0, average_depth_ft = 0, length_ft = 0, density_lb_ft3 = 44 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const b = Number(bottom_width_ft) || 0;
  const t = Number(top_width_ft) || 0;
  const h = Number(average_depth_ft) || 0;
  const L = Number(length_ft) || 0;
  const rho = Number(density_lb_ft3) || 0;
  if (!(b > 0)) return { error: "Bottom width must be positive (ft)." };
  if (!(t > 0)) return { error: "Top width must be positive (ft)." };
  if (!(h > 0)) return { error: "Average settled depth must be positive (ft)." };
  if (!(L > 0)) return { error: "Length must be positive (ft)." };
  if (!(rho > 0)) return { error: "As-fed density must be positive (lb/ft^3)." };
  const cross_section_ft2 = ((b + t) / 2) * h;
  const volume_ft3 = cross_section_ft2 * L;
  const volume_yd3 = volume_ft3 / 27;
  const tons = (volume_ft3 * rho) / 2000;
  return {
    cross_section_ft2, volume_ft3, volume_yd3, tons,
    note: "Horizontal (bunker or trench) silo capacity: the trapezoidal cross-section (bottom + top)/2 x average settled depth, times the length, times the as-fed density, over 2000 lb/ton. Enter equal bottom and top widths for a vertical-walled bunker; a wider top models sloped walls. The as-fed density is user-entered because it swings with dry matter and packing - corn silage runs about 40-50 lb/ft^3 as fed (denser deeper in the pile), haylage less. Use the SETTLED depth after packing, not the fill height. A planning estimate; the actual density from a core or a weigh-back governs the real inventory.",
  };
}
export const bunkerSiloCapacityExample = { inputs: { bottom_width_ft: 30, top_width_ft: 30, average_depth_ft: 8, length_ft: 100, density_lb_ft3: 44 } };

function renderBunkerSiloCapacity(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: horizontal (bunker/trench) silo capacity - trapezoidal cross-section (bottom + top)/2 x average depth, times length, times as-fed density, over 2000 lb/ton. Per NRCS / MWPS forage storage sizing, by name. As-fed silage density is user-entered (corn silage ~40-50 lb/ft^3, varies with dry matter and packing). Use the settled depth; a core sample or weigh-back governs the real inventory.";
  const b = makeNumber("Bottom width (ft)", "bsc-b", { step: "any", min: "0" });
  const t = makeNumber("Top width (ft; = bottom for vertical walls)", "bsc-t", { step: "any", min: "0" });
  const h = makeNumber("Average settled depth (ft)", "bsc-h", { step: "any", min: "0" });
  const L = makeNumber("Length (ft)", "bsc-l", { step: "any", min: "0" });
  const rho = makeNumber("As-fed density (lb/ft³)", "bsc-rho", { step: "any", min: "0" });
  for (const f of [b, t, h, L, rho]) inputRegion.appendChild(f.wrap);
  const oT = makeOutputLine(outputRegion, "Forage capacity", "bsc-out-tons");
  const oV = makeOutputLine(outputRegion, "Volume", "bsc-out-vol");
  const oA = makeOutputLine(outputRegion, "Cross-section area", "bsc-out-area");
  const oNote = makeOutputLine(outputRegion, "Note", "bsc-out-note");
  const update = debounce(() => {
    const r = computeBunkerSiloCapacity({ bottom_width_ft: Number(b.input.value) || 0, top_width_ft: Number(t.input.value) || 0, average_depth_ft: Number(h.input.value) || 0, length_ft: Number(L.input.value) || 0, density_lb_ft3: Number(rho.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["bottom_width_ft", "top_width_ft", "average_depth_ft", "length_ft", "density_lb_ft3"], r);
    if (r.error) { oT.textContent = r.error; oV.textContent = "-"; oA.textContent = "-"; oNote.textContent = ""; return; }
    oT.textContent = fmt(r.tons, 1) + " tons as fed";
    oV.textContent = fmt(r.volume_ft3, 0) + " ft^3 (" + fmt(r.volume_yd3, 0) + " yd^3)";
    oA.textContent = fmt(r.cross_section_ft2, 1) + " ft^2";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  attachExampleButton(inputRegion, () => { b.input.value = "30"; t.input.value = "30"; h.input.value = "8"; L.input.value = "100"; rho.input.value = "44"; update(); });
  for (const f of [b, t, h, L, rho]) f.input.addEventListener("input", update);
}

// --- v778: Livestock feed conversion ratio and average daily gain (`feed-conversion-ratio`) ---
// ADG = (final - initial)/days; FCR = total feed / total gain (as-fed basis).
// dims: in { initial_weight_lb: M, final_weight_lb: M, days_on_feed: T, total_feed_lb: M } out: { total_gain_lb: M, average_daily_gain_lb: M T^-1, feed_conversion_ratio: dimensionless }
export function computeFeedConversionRatio({ initial_weight_lb = 0, final_weight_lb = 0, days_on_feed = 0, total_feed_lb = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const w0 = Number(initial_weight_lb) || 0;
  const w1 = Number(final_weight_lb) || 0;
  const days = Number(days_on_feed) || 0;
  const feed = Number(total_feed_lb) || 0;
  if (!(w0 > 0)) return { error: "Initial weight must be positive (lb)." };
  if (!(w1 > w0)) return { error: "Final weight must be greater than the initial weight (the animal must gain)." };
  if (!(days > 0)) return { error: "Days on feed must be positive." };
  if (!(feed > 0)) return { error: "Total feed must be positive (lb)." };
  const total_gain_lb = w1 - w0;
  const average_daily_gain_lb = total_gain_lb / days;
  const feed_conversion_ratio = feed / total_gain_lb;
  return {
    total_gain_lb, average_daily_gain_lb, feed_conversion_ratio,
    note: "Two production metrics from a feeding period: average daily gain ADG = (final - initial weight) / days on feed, and feed conversion ratio FCR = total feed fed / total weight gained (lb of feed per lb of gain). Enter the feed on the basis you track - as-fed (the weight put in the bunk) is standard; convert to a dry-matter basis by multiplying as-fed by the ration DM fraction if you want DMI-based FCR. A lower FCR is more efficient. FCR rises as an animal finishes (fat gain costs more feed than lean), so a period FCR blends the growth curve. A benchmarking aid; the ration, breed, and environment drive the real numbers.",
  };
}
export const feedConversionRatioExample = { inputs: { initial_weight_lb: 650, final_weight_lb: 1250, days_on_feed: 200, total_feed_lb: 3900 } };

function renderFeedConversionRatio(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: livestock production metrics - average daily gain ADG = (final - initial weight)/days, and feed conversion ratio FCR = total feed / total gain (lb feed per lb gain). Standard USDA / land-grant extension animal-science definitions, by name. Enter feed on the as-fed basis (standard); a lower FCR is more efficient. A benchmarking aid; the ration and environment govern.";
  const w0 = makeNumber("Initial weight (lb)", "fcr-w0", { step: "any", min: "0" });
  const w1 = makeNumber("Final weight (lb)", "fcr-w1", { step: "any", min: "0" });
  const days = makeNumber("Days on feed", "fcr-days", { step: "any", min: "0" });
  const feed = makeNumber("Total feed fed, as-fed (lb)", "fcr-feed", { step: "any", min: "0" });
  for (const f of [w0, w1, days, feed]) inputRegion.appendChild(f.wrap);
  const oADG = makeOutputLine(outputRegion, "Average daily gain", "fcr-out-adg");
  const oFCR = makeOutputLine(outputRegion, "Feed conversion ratio", "fcr-out-fcr");
  const oGain = makeOutputLine(outputRegion, "Total gain", "fcr-out-gain");
  const oNote = makeOutputLine(outputRegion, "Note", "fcr-out-note");
  const update = debounce(() => {
    const r = computeFeedConversionRatio({ initial_weight_lb: Number(w0.input.value) || 0, final_weight_lb: Number(w1.input.value) || 0, days_on_feed: Number(days.input.value) || 0, total_feed_lb: Number(feed.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["initial_weight_lb", "final_weight_lb", "days_on_feed", "total_feed_lb"], r);
    if (r.error) { oADG.textContent = r.error; oFCR.textContent = "-"; oGain.textContent = "-"; oNote.textContent = ""; return; }
    oADG.textContent = fmt(r.average_daily_gain_lb, 2) + " lb/day";
    oFCR.textContent = fmt(r.feed_conversion_ratio, 2) + " : 1 (lb feed / lb gain)";
    oGain.textContent = fmt(r.total_gain_lb, 0) + " lb";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  attachExampleButton(inputRegion, () => { w0.input.value = "650"; w1.input.value = "1250"; days.input.value = "200"; feed.input.value = "3900"; update(); });
  for (const f of [w0, w1, days, feed]) f.input.addEventListener("input", update);
}

// --- spec-v17 L.2 NPK blend from soil test --------------------------

// Representative crop nutrient demand (lb/acre of N, P2O5, K2O) drawn from
// USDA NRCS Agronomy Technical Note ranges and typical Cooperative
// Extension recommendations. These are mid-range starting points only:
// the certified soil-test lab report and the state Extension
// recommendation for your soil and yield goal govern. Legumes (soybeans,
// alfalfa) fix their own nitrogen, so their fertilizer N demand is ~0.
export const CROP_NUTRIENT_DEMAND = {
  corn:     { n: 150, p: 60, k: 40 },
  wheat:    { n: 100, p: 50, k: 30 },
  cotton:   { n: 90,  p: 50, k: 60 },
  soybeans: { n: 0,   p: 45, k: 80 },
  alfalfa:  { n: 0,   p: 60, k: 200 },
  vegetables: { n: 120, p: 80, k: 100 },
};

// Default straight-fertilizer sources (grade as N-P2O5-K2O percent). The
// blend is solved from three straights, the standard Extension method:
// potash for K, DAP for P (which also carries N), urea for the balance of
// N. Each grade is user-overridable for the product on hand.
const NPK_DEFAULT_SOURCES = {
  urea_n_pct: 46,   // urea 46-0-0 (N source)
  dap_n_pct: 18,    // diammonium phosphate 18-46-0 (P source, adds N)
  dap_p_pct: 46,
  mop_k_pct: 60,    // muriate of potash 0-0-60 (K source)
};

// dims: in { crop: dimensionless, soil_n_lb_per_acre: M L^-2, soil_p_lb_per_acre: M L^-2, soil_k_lb_per_acre: M L^-2, area_acres: L^2, urea_n_pct: dimensionless, dap_n_pct: dimensionless, dap_p_pct: dimensionless, mop_k_pct: dimensionless, bag_weight_lb: M } out: { rec_n_lb_per_acre: M L^-2, rec_p_lb_per_acre: M L^-2, rec_k_lb_per_acre: M L^-2, urea_lb_per_acre: M L^-2, dap_lb_per_acre: M L^-2, mop_lb_per_acre: M L^-2, urea_total_lb: M, dap_total_lb: M, mop_total_lb: M, area_acres: L^2, bag_weight_lb: M, dap_bags: dimensionless, mop_bags: dimensionless, urea_bags: dimensionless, rec_k_kg_per_ha: M L^-2, rec_n_kg_per_ha: M L^-2, rec_p_kg_per_ha: M L^-2, n_delivered_lb_per_acre: M L^-2, p_delivered_lb_per_acre: M L^-2, k_delivered_lb_per_acre: M L^-2, total_blend_tons: M }
export function computeNpkBlend({
  crop = "corn",
  soil_n_lb_per_acre = 0,
  soil_p_lb_per_acre = 0,
  soil_k_lb_per_acre = 0,
  area_acres = 0,
  urea_n_pct = NPK_DEFAULT_SOURCES.urea_n_pct,
  dap_n_pct = NPK_DEFAULT_SOURCES.dap_n_pct,
  dap_p_pct = NPK_DEFAULT_SOURCES.dap_p_pct,
  mop_k_pct = NPK_DEFAULT_SOURCES.mop_k_pct,
  bag_weight_lb = 50,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const demand = CROP_NUTRIENT_DEMAND[crop];
  if (demand === undefined) return { error: "Unknown crop '" + crop + "'." };
  const area = Number(area_acres);
  if (!(area > 0)) return { error: "Enter a positive field area (acres)." };
  // A typed 0 was quietly read as a 50 lb bag until 2026-11-15.
  if (bag_weight_lb != null && bag_weight_lb !== "" && !(Number(bag_weight_lb) > 0)) return { error: "Bag weight must be positive (lb)." };
  // A negative entry was quietly read as 0 until 2026-11-15.
  if (Number(soil_n_lb_per_acre) < 0) return { error: "Soil-test nitrogen cannot be negative." };
  const soilN = Math.max(0, Number(soil_n_lb_per_acre) || 0);
  // A negative entry was quietly read as 0 until 2026-11-15.
  if (Number(soil_p_lb_per_acre) < 0) return { error: "Soil-test phosphorus cannot be negative." };
  const soilP = Math.max(0, Number(soil_p_lb_per_acre) || 0);
  // A negative entry was quietly read as 0 until 2026-11-15.
  if (Number(soil_k_lb_per_acre) < 0) return { error: "Soil-test potassium cannot be negative." };
  const soilK = Math.max(0, Number(soil_k_lb_per_acre) || 0);
  const ureaN = Number(urea_n_pct) / 100;
  const dapN = Number(dap_n_pct) / 100;
  const dapP = Number(dap_p_pct) / 100;
  const mopK = Number(mop_k_pct) / 100;
  // The grades are now page inputs (2026-11-15): a grade is a percent of the product's weight.
  for (const [g, name] of [[urea_n_pct, "Urea N"], [dap_n_pct, "DAP N"], [dap_p_pct, "DAP P2O5"], [mop_k_pct, "Potash K2O"]]) {
    if (!(Number(g) >= 0 && Number(g) <= 100)) return { error: name + " grade must be a percent from 0 to 100." };
  }
  if (Number(dap_n_pct) + Number(dap_p_pct) > 100) return { error: "DAP N plus P2O5 cannot exceed 100% of the product." };

  // Nutrient still needed after the soil-test credit (floored at zero).
  const rec_n = Math.max(0, demand.n - soilN);
  const rec_p = Math.max(0, demand.p - soilP);
  const rec_k = Math.max(0, demand.k - soilK);

  const warnings = [];

  // Solve the three straights in order: K from potash, P from DAP, then
  // the N balance from urea after crediting the N that DAP carries.
  let mop_lb = 0;
  if (rec_k > 0) {
    if (!(mopK > 0)) return { error: "Potash grade (K2O %) must be positive to supply potassium." };
    mop_lb = rec_k / mopK;
  }
  let dap_lb = 0;
  if (rec_p > 0) {
    if (!(dapP > 0)) return { error: "DAP grade (P2O5 %) must be positive to supply phosphorus." };
    dap_lb = rec_p / dapP;
  }
  const n_from_dap = dap_lb * dapN;
  let urea_lb = 0;
  const n_balance = rec_n - n_from_dap;
  if (n_balance > 0) {
    if (!(ureaN > 0)) return { error: "Urea grade (N %) must be positive to supply nitrogen." };
    urea_lb = n_balance / ureaN;
  } else if (rec_n > 0 && n_from_dap > rec_n) {
    warnings.push("The phosphorus source (DAP) alone supplies " + n_from_dap.toFixed(0) + " lb N/acre, more than the " + rec_n.toFixed(0) + " lb N/acre needed; no urea is added and N is over-applied by " + (n_from_dap - rec_n).toFixed(0) + " lb/acre. Consider a low-N phosphate (e.g. triple superphosphate 0-46-0).");
  }

  // Nutrients actually delivered by the blend.
  const n_delivered = urea_lb * ureaN + dap_lb * dapN;
  const p_delivered = dap_lb * dapP;
  const k_delivered = mop_lb * mopK;

  if (demand.n === 0) warnings.push(cap(crop) + " is a legume and fixes its own nitrogen; fertilizer N demand is treated as zero.");
  if (rec_n > 250) warnings.push("Nitrogen recommendation above 250 lb/acre is excessive for most crops; verify the soil test and yield goal.");
  if (rec_p > 100) warnings.push("Phosphorus recommendation above 100 lb P2O5/acre risks soil-test P buildup and runoff loss.");
  if (rec_n === 0 && rec_p === 0 && rec_k === 0) warnings.push("Soil-test levels meet or exceed crop demand for all three nutrients; no fertilizer is recommended.");

  return {
    crop,
    rec_n_lb_per_acre: rec_n,
    rec_p_lb_per_acre: rec_p,
    rec_k_lb_per_acre: rec_k,
    urea_lb_per_acre: urea_lb,
    dap_lb_per_acre: dap_lb,
    mop_lb_per_acre: mop_lb,
    urea_total_lb: urea_lb * area,
    dap_total_lb: dap_lb * area,
    mop_total_lb: mop_lb * area,
    n_delivered_lb_per_acre: n_delivered,
    p_delivered_lb_per_acre: p_delivered,
    k_delivered_lb_per_acre: k_delivered,
    area_acres: area,
    // v23 EN.18: bag count for the field, total blend tonnage, and a kg/ha
    // companion for the application rates (1 lb/acre = 1.12085 kg/ha).
    bag_weight_lb: (Number(bag_weight_lb) > 0 && Number.isFinite(Number(bag_weight_lb))) ? Number(bag_weight_lb) : 50,
    urea_bags: _npkBags(urea_lb * area, bag_weight_lb),
    dap_bags: _npkBags(dap_lb * area, bag_weight_lb),
    mop_bags: _npkBags(mop_lb * area, bag_weight_lb),
    total_blend_tons: ((urea_lb + dap_lb + mop_lb) * area) / 2000,
    rec_n_kg_per_ha: rec_n * 1.12085,
    rec_p_kg_per_ha: rec_p * 1.12085,
    rec_k_kg_per_ha: rec_k * 1.12085,
    warnings,
  };
}

function _npkBags(totalLb, bagLb) {
  const bw = (Number(bagLb) > 0 && Number.isFinite(Number(bagLb))) ? Number(bagLb) : 50;
  const t = Number(totalLb);
  if (!Number.isFinite(t) || t <= 0) return 0;
  return Math.ceil(t / bw - 1e-9);
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

export const npkBlendExample = {
  // Corn (demand 150-60-40 lb/acre N-P2O5-K2O), soil-test credit
  // 20 N / 10 P / 15 K lb/acre, 80 acres, default straights.
  // rec = 130 N / 50 P / 25 K. DAP = 50/0.46 = 108.7 lb/acre, carrying
  // 19.57 lb N/acre; urea = (130-19.57)/0.46 = 240.1 lb/acre; potash =
  // 25/0.60 = 41.67 lb/acre.
  inputs: { crop: "corn", soil_n_lb_per_acre: 20, soil_p_lb_per_acre: 10, soil_k_lb_per_acre: 15, area_acres: 80 },
};

function renderNpkBlend(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per USDA NRCS Agronomy Technical Note ranges and the state Cooperative Extension Service published recommendations (state-keyed). Recommendation = max(0, crop demand - soil-test credit); the blend is solved from three straights (potash 0-0-60 for K, DAP 18-46-0 for P, urea 46-0-0 for the N balance). Your certified soil-test lab report and state Extension recommendation govern. Free at nrcs.usda.gov.";
  const crop = makeSelect("Crop", "npk-crop", Object.keys(CROP_NUTRIENT_DEMAND).map((k) => ({ value: k, label: cap(k) + " (" + CROP_NUTRIENT_DEMAND[k].n + "-" + CROP_NUTRIENT_DEMAND[k].p + "-" + CROP_NUTRIENT_DEMAND[k].k + ")", selected: k === "corn" })));
  const soilN = makeNumber("Soil-test N credit (lb/acre)", "npk-sn", { step: "any", min: "0" });
  const soilP = makeNumber("Soil-test P2O5 credit (lb/acre)", "npk-sp", { step: "any", min: "0" });
  const soilK = makeNumber("Soil-test K2O credit (lb/acre)", "npk-sk", { step: "any", min: "0" });
  const area = makeNumber("Field area (acres)", "npk-area", { step: "any", min: "0" });
  for (const f of [crop, soilN, soilP, soilK, area]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    crop.select.value = "corn"; soilN.input.value = "20"; soilP.input.value = "10";
    soilK.input.value = "15"; area.input.value = "80"; update();
  });

  // v23 EN.18: bag weight for the bag-count output.
  const bag = makeNumber("Bag weight (lb)", "npk-bag", { step: "any", min: "0", value: "50" });
  inputRegion.appendChild(bag.wrap);
  // The compute always took the product grades; the page fixed 46-0-0, 18-46-0 and
  // 0-0-60 until 2026-11-15, so a different urea, MAP-for-DAP or 0-0-62 product could
  // not be entered.
  const gUreaN = makeNumber("Urea grade (% N; 46 standard)", "npk-gun", { step: "any", min: "0", max: "100", value: "46" });
  const gDapN = makeNumber("DAP grade (% N; 18 standard)", "npk-gdn", { step: "any", min: "0", max: "100", value: "18" });
  const gDapP = makeNumber("DAP grade (% P2O5; 46 standard)", "npk-gdp", { step: "any", min: "0", max: "100", value: "46" });
  const gMopK = makeNumber("Potash grade (% K2O; 60 standard)", "npk-gmk", { step: "any", min: "0", max: "100", value: "60" });
  gUreaN.input.value = "46"; gDapN.input.value = "18"; gDapP.input.value = "46"; gMopK.input.value = "60";
  for (const f of [gUreaN, gDapN, gDapP, gMopK]) inputRegion.appendChild(f.wrap);
  const oRec = makeOutputLine(outputRegion, "Nutrient recommendation", "npk-out-rec");
  const oRate = makeOutputLine(outputRegion, "Blend (lb/acre)", "npk-out-rate");
  const oKg = makeOutputLine(outputRegion, "Recommendation (kg/ha)", "npk-out-kg");
  const oTotal = makeOutputLine(outputRegion, "Total product", "npk-out-total");
  const oBags = makeOutputLine(outputRegion, "Bags / tonnage for the field", "npk-out-bags");
  const oNote = makeOutputLine(outputRegion, "Notes", "npk-out-note");

  function readNum(input) { if (input.value === "") return null; const n = Number(input.value); return Number.isFinite(n) ? n : null; }
  const update = debounce(() => {
    const r = computeNpkBlend({
      crop: crop.select.value,
      soil_n_lb_per_acre: readNum(soilN.input),
      soil_p_lb_per_acre: readNum(soilP.input),
      soil_k_lb_per_acre: readNum(soilK.input),
      area_acres: readNum(area.input),
      bag_weight_lb: bag.input.value === "" ? 50 : readNum(bag.input),
      urea_n_pct: gUreaN.input.value === "" ? undefined : readNum(gUreaN.input),
      dap_n_pct: gDapN.input.value === "" ? undefined : readNum(gDapN.input),
      dap_p_pct: gDapP.input.value === "" ? undefined : readNum(gDapP.input),
      mop_k_pct: gMopK.input.value === "" ? undefined : readNum(gMopK.input),
    }); stepsFor(outputRegion, inputRegion, ["crop", "soil_n_lb_per_acre", "soil_p_lb_per_acre", "soil_k_lb_per_acre", "area_acres", "bag_weight_lb", "urea_n_pct", "dap_n_pct", "dap_p_pct", "mop_k_pct"], r);
    if (r.error) { oRec.textContent = r.error; oRate.textContent = "-"; oKg.textContent = "-"; oTotal.textContent = "-"; oBags.textContent = "-"; oNote.textContent = ""; return; }
    oRec.textContent = fmt(r.rec_n_lb_per_acre, 0) + " N / " + fmt(r.rec_p_lb_per_acre, 0) + " P2O5 / " + fmt(r.rec_k_lb_per_acre, 0) + " K2O lb/acre still needed";
    oRate.textContent = "Urea " + fmt(r.urea_lb_per_acre, 1) + " + DAP " + fmt(r.dap_lb_per_acre, 1) + " + Potash " + fmt(r.mop_lb_per_acre, 1) + " lb/acre";
    oKg.textContent = fmt(r.rec_n_kg_per_ha, 0) + " N / " + fmt(r.rec_p_kg_per_ha, 0) + " P2O5 / " + fmt(r.rec_k_kg_per_ha, 0) + " K2O kg/ha";
    oTotal.textContent = "Urea " + fmt(r.urea_total_lb, 0) + " + DAP " + fmt(r.dap_total_lb, 0) + " + Potash " + fmt(r.mop_total_lb, 0) + " lb over " + fmt(r.area_acres, 0) + " " + (fmt(r.area_acres, 0) === "1" ? "acre" : "acres");
    oBags.textContent = r.urea_bags + " urea + " + r.dap_bags + " DAP + " + r.mop_bags + " potash bags (" + fmt(r.bag_weight_lb, 0) + " lb each); " + fmt(r.total_blend_tons, 2) + " tons total";
    oNote.textContent = r.warnings.length ? r.warnings.join(" ") : "Blend delivers " + fmt(r.n_delivered_lb_per_acre, 0) + " N / " + fmt(r.p_delivered_lb_per_acre, 0) + " P2O5 / " + fmt(r.k_delivered_lb_per_acre, 0) + " K2O lb/acre. Apply per your certified soil-test recommendation.";
  }, DEBOUNCE_MS);
  for (const el of [soilN.input, soilP.input, soilK.input, area.input, bag.input, gUreaN.input, gDapN.input, gDapP.input, gMopK.input]) el.addEventListener("input", update);
  crop.select.addEventListener("change", update);
}

// --- spec-v17 L.5 Pesticide tank-mix and acres-per-tank -------------

// Liquid product units expressed in fluid ounces; dry product units in
// ounces (avoirdupois). The nozzle-output calibration (GPA from nozzle
// GPM, spacing and speed) is the separate `gpa-rate` tile; this tile is
// the tank-loading accounting (acres per tank, product per tank, tanks
// and totals for a field) the calibration tile does not cover.
const FL_OZ_PER = { fl_oz: 1, pt: 16, qt: 32, gal: 128 };
const DRY_OZ_PER = { oz: 1, lb: 16 };
const ML_PER_FL_OZ = 29.5735295625;
const G_PER_OZ = 28.349523125;

// dims: in { tank_gal: L^3, spray_volume_gpa: L, liquid_rate_per_acre: L, dry_rate_per_acre: M L^-2, product_unit: dimensionless, field_area_acres: L^2 } out: { acres_per_tank: L^2, product_per_tank_unit: dimensionless, tanks_needed: dimensionless, total_carrier_water_gal: L^3, tank_gal: L^3, field_area_acres: L^2, spray_volume_gpa: L }
// A liquid rate (volume per acre) and a dry rate (weight per acre) are separate inputs;
// product_unit says which one is read. Until 2026-10-19 one product_rate_per_acre was either.
export function computeTankMix({
  tank_gal = 0,
  spray_volume_gpa = 0,
  liquid_rate_per_acre = 0,
  dry_rate_per_acre = 0,
  product_unit = "fl_oz",
  field_area_acres = 0,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const tank = Number(tank_gal);
  const gpa = Number(spray_volume_gpa);
  const isLiquid = Object.prototype.hasOwnProperty.call(FL_OZ_PER, product_unit);
  const isDry = Object.prototype.hasOwnProperty.call(DRY_OZ_PER, product_unit);
  if (!isLiquid && !isDry) return { error: "Unknown product unit '" + product_unit + "'." };
  const rate = Number(isLiquid ? liquid_rate_per_acre : dry_rate_per_acre);
  if (!(tank > 0)) return { error: "Enter a positive tank capacity (gal)." };
  if (!(gpa > 0)) return { error: "Enter a positive spray volume (GPA)." };
  if (!(rate > 0)) return { error: "Enter a positive " + (isLiquid ? "liquid" : "dry") + " product rate per acre." };
  // A negative entry was quietly read as 0 until 2026-11-15.
  if (Number(field_area_acres) < 0) return { error: "Field area cannot be negative." };
  const area = Math.max(0, Number(field_area_acres) || 0);

  const acres_per_tank = tank / gpa;
  const product_per_tank_unit = acres_per_tank * rate; // in the entered unit

  // Canonical conversions for readability.
  let liquid = null, dry = null;
  if (isLiquid) {
    const fl_oz = product_per_tank_unit * FL_OZ_PER[product_unit];
    liquid = { fl_oz, gal: fl_oz / 128, ml: fl_oz * ML_PER_FL_OZ };
  } else {
    const oz = product_per_tank_unit * DRY_OZ_PER[product_unit];
    dry = { oz, lb: oz / 16, g: oz * G_PER_OZ };
  }

  const warnings = [];
  if (gpa < 5 || gpa > 30) warnings.push("Spray volume " + gpa + " GPA is outside the typical 5-30 GPA boom-spray band; verify the label's carrier-volume range.");

  const out = {
    tank_gal: tank,
    spray_volume_gpa: gpa,
    product_rate_per_acre: rate,
    product_unit,
    acres_per_tank,
    product_per_tank_unit,
    liquid,
    dry,
    warnings,
  };

  if (area > 0) {
    out.field_area_acres = area;
    out.tanks_needed = Math.ceil(area / acres_per_tank - 1e-9);
    out.total_product_unit = area * rate;
    out.total_carrier_water_gal = area * gpa;
    if (isLiquid) {
      const tfl = out.total_product_unit * FL_OZ_PER[product_unit];
      out.total_liquid = { fl_oz: tfl, gal: tfl / 128, ml: tfl * ML_PER_FL_OZ };
    } else {
      const toz = out.total_product_unit * DRY_OZ_PER[product_unit];
      out.total_dry = { oz: toz, lb: toz / 16, g: toz * G_PER_OZ };
    }
  }
  return out;
}

export const tankMixExample = {
  // 300 gal tank, 15 GPA carrier, 1.5 pt/acre product, 80-acre field.
  // acres/tank = 300/15 = 20; product/tank = 20*1.5 = 30 pt = 3.75 gal;
  // tanks = ceil(80/20) = 4; total product = 120 pt = 15 gal; water = 1,200 gal.
  inputs: { tank_gal: 300, spray_volume_gpa: 15, liquid_rate_per_acre: 1.5, product_unit: "pt", field_area_acres: 80 },
};

function renderTankMix(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: The EPA pesticide label is the law (FIFRA); follow its rate, carrier volume, REI, and PPE. Tank-mix math first-principles: acres/tank = tank gal / GPA; product/tank = acres/tank x rate. NRCS Agronomy Technical Note 5 for spray calibration. The separate nozzle-output (GPA) calibration is the Chemical Application Rate (GPA) tile. Free at epa.gov/pesticide-labels.";
  const tank = makeNumber("Tank capacity (gal)", "tm-tank", { step: "any", min: "0" });
  const gpa = makeNumber("Spray volume (GPA)", "tm-gpa", { step: "any", min: "0" });
  const rate = makeNumber("Liquid product rate per acre (in the unit above)", "tm-rate", { step: "any", min: "0" });
  const dryRate = makeNumber("Dry product rate per acre (in the unit above)", "tm-dry-rate", { step: "any", min: "0" });
  const unit = makeSelect("Product unit", "tm-unit", [
    { value: "fl_oz", label: "fluid ounces (liquid)" },
    { value: "pt", label: "pints (liquid)", selected: true },
    { value: "qt", label: "quarts (liquid)" },
    { value: "gal", label: "gallons (liquid)" },
    { value: "oz", label: "ounces (dry)" },
    { value: "lb", label: "pounds (dry)" },
  ]);
  const area = makeNumber("Field area (acres; optional)", "tm-area", { step: "any", min: "0" });
  for (const f of [tank, gpa, unit, rate, dryRate, area]) inputRegion.appendChild(f.wrap);
  function sync() { const liquid = Object.prototype.hasOwnProperty.call(FL_OZ_PER, unit.select.value); rate.wrap.style.display = liquid ? "" : "none"; dryRate.wrap.style.display = liquid ? "none" : ""; }
  attachExampleButton(inputRegion, () => {
    tank.input.value = "300"; gpa.input.value = "15"; rate.input.value = "1.5"; dryRate.input.value = "";
    unit.select.value = "pt"; area.input.value = "80"; sync(); update();
  });

  const oAcres = makeOutputLine(outputRegion, "Acres per tank", "tm-out-acres");
  const oProduct = makeOutputLine(outputRegion, "Product per tank", "tm-out-product");
  const oField = makeOutputLine(outputRegion, "Field totals", "tm-out-field");
  const oNote = makeOutputLine(outputRegion, "Notes", "tm-out-note");

  function readNum(input) { if (input.value === "") return null; const n = Number(input.value); return Number.isFinite(n) ? n : null; }
  function unitLabel(u) { return u === "fl_oz" ? "fl oz" : u; }
  const update = debounce(() => {
    const r = computeTankMix({
      tank_gal: readNum(tank.input),
      spray_volume_gpa: readNum(gpa.input),
      liquid_rate_per_acre: readNum(rate.input),
      dry_rate_per_acre: readNum(dryRate.input),
      product_unit: unit.select.value,
      field_area_acres: readNum(area.input),
    }); stepsFor(outputRegion, inputRegion, ["tank_gal", "spray_volume_gpa", "liquid_rate_per_acre", "dry_rate_per_acre", "product_unit", "field_area_acres"], r);
    if (r.error) { oAcres.textContent = r.error; oProduct.textContent = "-"; oField.textContent = "-"; oNote.textContent = ""; return; }
    oAcres.textContent = fmt(r.acres_per_tank, 2) + " acres (" + fmt(r.tank_gal, 0) + " gal / " + fmt(r.spray_volume_gpa, 0) + " GPA)";
    if (r.liquid) {
      oProduct.textContent = fmt(r.product_per_tank_unit, 2) + " " + unitLabel(r.product_unit) + " = " + fmt(r.liquid.gal, 2) + " gal (" + fmt(r.liquid.ml, 0) + " mL)";
    } else {
      oProduct.textContent = fmt(r.product_per_tank_unit, 2) + " " + unitLabel(r.product_unit) + " = " + fmt(r.dry.lb, 2) + " lb (" + fmt(r.dry.g, 0) + " g)";
    }
    if (r.tanks_needed !== undefined) {
      const total = r.total_liquid ? fmt(r.total_liquid.gal, 2) + " gal" : fmt(r.total_dry.lb, 2) + " lb";
      oField.textContent = r.tanks_needed + " tank(s) for " + fmt(r.field_area_acres, 0) + " " + (fmt(r.field_area_acres, 0) === "1" ? "acre" : "acres") + "; " + fmt(r.total_product_unit, 1) + " " + unitLabel(r.product_unit) + " (" + total + ") product; " + fmt(r.total_carrier_water_gal, 0) + " gal carrier water";
    } else {
      oField.textContent = "Enter a field area for tanks-needed and totals.";
    }
    oNote.textContent = r.warnings.length ? r.warnings.join(" ") : "The EPA label is the law: follow its rate, REI, and PPE. Product volume displaces a negligible share of the carrier at label rates.";
  }, DEBOUNCE_MS);
  for (const el of [tank.input, gpa.input, rate.input, dryRate.input, area.input]) el.addEventListener("input", update);
  unit.select.addEventListener("change", () => { sync(); update(); });
  sync();
}

export const AGRICULTURE_RENDERERS = {
  "gpa-rate":      renderGPA,
  "timber-cruise": renderTimberCruise,
  "seed-rate":     renderSeedRate,
  "drawbar-power": renderDrawbarPower,
  "drawbar-pull": renderDrawbarPull,
  "irrigation-uniformity": renderUniformity,
  "bulk-density":  renderBulkDensity,
  "crop-yield":    renderCropYield,
  // v9
  "thi-livestock":       renderTHI,
  "sprayer-calibration": renderSprayerCalibration,
  // v17
  "irrigation-requirement": renderIrrigationRequirement,
  "cattle-stocking-rate":   renderStockingRate,
  "grain-bin-capacity":     renderGrainBin,
  "grain-bin-height-for-capacity": renderGrainBinHeightForCapacity,
  "bunker-silo-capacity": renderBunkerSiloCapacity,
  "feed-conversion-ratio": renderFeedConversionRatio,
  "npk-blend":              renderNpkBlend,
  "tank-mix":               renderTankMix,
};

// =====================================================================
// v23 shared simple-renderer (select + number fields). Non-exported.
// =====================================================================
function _v23SimpleRenderer(spec) {
  const _rlRender = function (inputRegion, outputRegion, citationEl) {
    citationEl.textContent = spec.citation;
    attachExampleButton(inputRegion, () => fillExample(spec.example));
    const fields = {};
    for (const f of spec.fields) {
      const field = f.kind === "select" ? makeSelect(f.label, f.id || f.key, f.options) : makeNumber(f.label, f.id || f.key, f.attrs || { step: "any" });
      fields[f.key] = field;
      if (f.default !== undefined) { if (f.kind === "select") field.select.value = f.default; else field.input.value = String(f.default); }
      inputRegion.appendChild(field.wrap);
    }
    const outs = {};
    for (const o of spec.outputs) outs[o.key] = makeOutputLine(outputRegion, o.label, o.id);
    function fillExample(v) {
      for (const f of spec.fields) {
        if (v[f.key] === undefined) continue;
        if (f.kind === "select") fields[f.key].select.value = v[f.key]; else fields[f.key].input.value = v[f.key];
      }
      update();
    }
    const update = debounce(() => {
      const params = {};
      for (const f of spec.fields) params[f.key] = f.kind === "select" ? fields[f.key].select.value : (fields[f.key].input.value === "" ? undefined : Number(fields[f.key].input.value));
      const r = spec.compute(params); stepsFor(outputRegion, inputRegion, spec.fields, r, params);
      if (r.error) { for (const k of Object.keys(outs)) outs[k].textContent = "-"; outs[spec.outputs[0].key].textContent = r.error; return; }
      for (const o of spec.outputs) outs[o.key].textContent = o.value(r);
    }, DEBOUNCE_MS);
    for (const f of spec.fields) (f.kind === "select" ? fields[f.key].select : fields[f.key].input).addEventListener("input", update);
  };

  _rlRender.schema = {
    inputs: (spec.fields || []).map((f) => ({ key: f.key, label: f.label, kind: f.kind ?? "number", options: f.options ?? null, default: f.default ?? null, attrs: f.attrs ?? (f.kind && f.kind !== "number" ? null : { step: "any" }) })),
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

// =====================================================================
// v23 L.1: Pesticide REI / PHI clock (EPA WPS 40 CFR 170 + label PHI)
// =====================================================================
// The restricted-entry interval (hr) and pre-harvest interval (days) come
// from the product label (the label is the law). This clock reports the
// time remaining and a violation flag from the elapsed time since
// application. The label always governs over any default.
//
// dims: in { rei_hours: T, phi_days: dimensionless, hours_since_application: dimensionless, days_since_application: dimensionless } out: { rei_remaining_hours: T, phi_remaining_days: dimensionless, rei_clear: dimensionless, phi_clear: dimensionless, early_entry_violation: dimensionless, early_harvest_violation: dimensionless }
export function computePesticideReiPhi({ rei_hours = 0, phi_days = 0, hours_since_application = 0, days_since_application = 0 } = {}) {
  // A blank or non-numeric label interval used to read CLEAR.
  for (const [k, v] of [["rei_hours", rei_hours], ["phi_days", phi_days]]) if (v === null || v === "" || !Number.isFinite(Number(v)) || Number(v) < 0) return { error: "Enter the label's " + (k === "rei_hours" ? "restricted-entry interval (hours)" : "pre-harvest interval (days)") + "; 0 only if the label says none." };
  if (!(Number(rei_hours) > 0) && !(Number(phi_days) > 0)) return { error: "Enter the label's restricted-entry interval (hours) and pre-harvest interval (days)." };
  const rei = Number(rei_hours) || 0;
  const phi = Number(phi_days) || 0;
  if (Number(hours_since_application) < 0) return { error: "Hours since application cannot be negative." };
  if (Number(days_since_application) < 0) return { error: "Days since application cannot be negative." };
  let he = Number(hours_since_application); if (!Number.isFinite(he) || he < 0) he = 0;
  let de = Number(days_since_application); if (!Number.isFinite(de) || de < 0) de = 0;
  if (!(rei >= 0 && Number.isFinite(rei))) return { error: "REI hours must be zero or positive." };
  if (!(phi >= 0 && Number.isFinite(phi))) return { error: "PHI days must be zero or positive." };
  const rei_remaining_hours = Math.max(0, rei - he);
  const phi_remaining_days = Math.max(0, phi - de);
  const rei_clear = he >= rei;
  const phi_clear = de >= phi;
  return { rei_remaining_hours, phi_remaining_days, rei_clear, phi_clear, early_entry_violation: !rei_clear, early_harvest_violation: !phi_clear };
}
export const pesticideReiPhiExample = { inputs: { rei_hours: 12, phi_days: 7, hours_since_application: 4, days_since_application: 2 } };
const renderPesticideReiPhi = _v23SimpleRenderer({
  citation: "Citation: Per the EPA Worker Protection Standard 40 CFR 170 (restricted-entry interval) and the product label's pre-harvest interval - the label is the law (FIFRA). REI/PHI values are user-supplied from the label; the label always governs over any default. Free at epa.gov and ecfr.gov.",
  example: pesticideReiPhiExample.inputs,
  fields: [
    { key: "rei_hours", label: "Restricted-entry interval (hr, from label)", kind: "number" , attrs: { min: "0" } },
    { key: "phi_days", label: "Pre-harvest interval (days, from label)", kind: "number" , attrs: { min: "0" } },
    { key: "hours_since_application", label: "Hours since application", kind: "number" , attrs: { min: "0" } },
    { key: "days_since_application", label: "Days since application", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "rei", id: "rei-out-rei", label: "REI status", value: (r) => r.rei_clear ? "CLEAR - early-entry restriction lifted" : ("RESTRICTED - " + fmt(r.rei_remaining_hours, 1) + " hr remaining (early-entry violation)") },
    { key: "phi", id: "rei-out-phi", label: "PHI status", value: (r) => r.phi_clear ? "CLEAR - harvest permitted" : ("HOLD - " + fmt(r.phi_remaining_days, 1) + " days remaining (early-harvest violation)") },
  ],
  compute: computePesticideReiPhi,
 attrs: { min: "0" } });
AGRICULTURE_RENDERERS["pesticide-rei-phi"] = renderPesticideReiPhi;

// ===========================================================================
// spec-v20 Phase L - three new agriculture tiles (v18/v21 tile contract).
// ===========================================================================

// --- v20 L.1: Growing degree days (`growing-degree-days`) ---
// GDD = ((min(Tmax,cutoff) + Tmin_adj)/2) - base, floored at 0. Modified
// method caps Tmax at cutoff AND floors Tmin at base before averaging.
// dims: in { days_series: dimensionless, base_f: T, cutoff_f: T, method: dimensionless } out: { accumulated_gdd: dimensionless, days: dimensionless, flagged_days: dimensionless }
export function computeGrowingDegreeDays({ days_series = [], base_f = 50, cutoff_f = 0, method = "standard" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (method !== "standard" && method !== "modified") return { error: "Method must be standard or modified." };
  if (!Number.isFinite(Number(base_f))) return { error: "Base temperature must be a number (F)." };
  if (Number(cutoff_f) > 0 && Number(cutoff_f) <= Number(base_f)) return { error: "The upper cutoff must be above the base temperature." };
  const base = Number(base_f) || 0;
  const cutoff = Number(cutoff_f) || 0;
  if (!Array.isArray(days_series) || days_series.length === 0) return { error: "Enter at least one day of Tmax/Tmin." };
  if (!Number.isFinite(base)) return { error: "Base temperature must be finite (F)." };
  let accumulated = 0, counted = 0, flagged = 0;
  const daily = [];
  for (const d of days_series) {
    const tmax = Number(d && d.tmax);
    const tmin = Number(d && d.tmin);
    if (!Number.isFinite(tmax) || !Number.isFinite(tmin)) { flagged++; daily.push(null); continue; }
    if (tmin > tmax) { flagged++; daily.push(null); continue; }
    let tmaxAdj = cutoff > 0 ? Math.min(tmax, cutoff) : tmax;
    // The cutoff caps BOTH temperatures: a 98/90 day at an 86 cutoff is 36 GDD, not 38.
    let tminAdj = cutoff > 0 ? Math.min(tmin, cutoff) : tmin;
    if (method === "modified") {
      if (cutoff > 0) tmaxAdj = Math.min(tmax, cutoff);
      tminAdj = Math.max(tminAdj, base);
    }
    const avg = (tmaxAdj + tminAdj) / 2;
    const gdd = Math.max(0, avg - base);
    accumulated += gdd;
    counted++;
    daily.push(gdd);
  }
  return {
    accumulated_gdd: Number.isFinite(accumulated) ? accumulated : null,
    days: counted,
    flagged_days: flagged,
    daily,
    note: "GDD is floored at 0 (never subtracted). The cutoff caps Tmax under BOTH methods here, because it is entered as its own field (0 = none); what the modified method adds is the floor on Tmin at the base, so the two diverge on COLD NIGHTS rather than on hot days. Days with Tmin > Tmax are skipped.",
  };
}
export const growingDegreeDaysExample = { inputs: { days_series: [{ tmax: 92, tmin: 64 }], base_f: 50, cutoff_f: 86, method: "modified" } };

function renderGrowingDegreeDays(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per the USDA / NWS growing-degree-day method and McMaster & Wilhelm (1997), 'Growing degree-days: one equation, two interpretations,' Agric. & Forest Meteorology 87, by name. Corn 50/86 F base/cutoff is the land-grant extension convention. Free at university extension sites.";
  const data = makeText("Daily Tmax/Tmin pairs (e.g. 92/64, 90/62)", "gdd-data", { value: "92/64" });
  data.input.value = "92/64";
  const base = makeNumber("Base temperature (°F)", "gdd-base", { step: "any" });
  const cutoff = makeNumber("Upper cutoff (°F, 0 = none)", "gdd-cut", { step: "any", min: "0" });
  const method = makeSelect("Method", "gdd-method", [{ value: "standard", label: "Standard" }, { value: "modified", label: "Modified (cap/floor)", selected: true }]);
  for (const f of [data, base, cutoff, method]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { data.input.value = "92/64"; base.input.value = "50"; cutoff.input.value = "86"; method.select.value = "modified"; update(); });
  const oAcc = makeOutputLine(outputRegion, "Accumulated GDD", "gdd-out-acc");
  const oDays = makeOutputLine(outputRegion, "Days counted", "gdd-out-days");
  const oNote = makeOutputLine(outputRegion, "Note", "gdd-out-note");
  function parseSeries(s) {
    return String(s).split(/[,;\n]+/).map((p) => p.trim()).filter(Boolean).map((p) => { const [a, b] = p.split("/"); return { tmax: Number(a), tmin: Number(b) }; });
  }
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeGrowingDegreeDays({ days_series: parseSeries(data.input.value), base_f: readNum(base.input), cutoff_f: readNum(cutoff.input), method: method.select.value }); stepsFor(outputRegion, inputRegion, ["days_series", "base_f", "cutoff_f", "method"], r);
    if (r.error) { oAcc.textContent = r.error; oDays.textContent = ""; oNote.textContent = ""; return; }
    oAcc.textContent = fmt(r.accumulated_gdd, 1) + " GDD";
    oDays.textContent = r.days + " day(s)" + (r.flagged_days ? " (" + r.flagged_days + " skipped)" : "");
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [data.input, base.input, cutoff.input, method.select]) f.addEventListener("input", update);
}
AGRICULTURE_RENDERERS["growing-degree-days"] = renderGrowingDegreeDays;

// --- v20 L.2: Pearson-square feed ration (`pearson-square-ration`) ---
// parts_a = |B - target|; parts_b = |A - target|; pct_a = parts_a/(parts_a+parts_b).
// dims: in { feed_a_pct: dimensionless, feed_b_pct: dimensionless, target_pct: dimensionless, batch_lb: M } out: { pct_a: dimensionless, pct_b: dimensionless, parts_a: dimensionless, verified_pct: dimensionless, parts_b: dimensionless }
export function computePearsonSquareRation({ feed_a_pct = 0, feed_b_pct = 0, target_pct = 0, batch_lb = 0 } = {}) {
  const A = Number(feed_a_pct), B = Number(feed_b_pct), T = Number(target_pct);
  let batch = Number(batch_lb) || 0;
  // A supplied out-of-range value was quietly replaced until 2026-11-15; blank still defaults.
  if (Number(batch_lb) < 0) return { error: "Batch size cannot be negative (lb)." };
  if (!Number.isFinite(batch) || batch < 0) batch = 0;
  if (!Number.isFinite(A) || !Number.isFinite(B) || !Number.isFinite(T)) return { error: "Nutrient percentages must be finite." };
  if (A < 0 || B < 0 || T < 0) return { error: "Nutrient percentages cannot be negative." };
  if (A === B) return { error: "Feed A and feed B nutrient percent are equal - blend is degenerate." };
  const lo = Math.min(A, B), hi = Math.max(A, B);
  if (!(T > lo && T < hi)) return { error: "Target must lie strictly between the two feed values - blend impossible otherwise." };
  const partsA = Math.abs(B - T);
  const partsB = Math.abs(A - T);
  const totalParts = partsA + partsB;
  const pctA = partsA / totalParts * 100;
  const pctB = partsB / totalParts * 100;
  const verify = (pctA / 100) * A + (pctB / 100) * B;
  return {
    parts_a: partsA, parts_b: partsB,
    pct_a: Number.isFinite(pctA) ? pctA : null,
    pct_b: Number.isFinite(pctB) ? pctB : null,
    lb_a: batch > 0 ? batch * pctA / 100 : null,
    lb_b: batch > 0 ? batch * pctB / 100 : null,
    verified_pct: Number.isFinite(verify) ? verify : null,
    note: "Single nutrient only - does not balance energy and protein simultaneously. The verified blend percent should equal the target.",
  };
}
export const pearsonSquareRationExample = { inputs: { feed_a_pct: 9, feed_b_pct: 44, target_pct: 16, batch_lb: 0 } };

function renderPearsonSquareRation(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Pearson square method - standard land-grant animal-science ration formulation (USDA / university extension; Ensminger 'Feeds & Nutrition'), by name. The square is public arithmetic. Single nutrient only. Free at university extension sites.";
  const a = makeNumber("Feed A nutrient %", "psr-a", { min: "0", step: "any" });
  const b = makeNumber("Feed B nutrient %", "psr-b", { min: "0", step: "any" });
  const target = makeNumber("Target %", "psr-t", { min: "0", step: "any" });
  const batch = makeNumber("Total batch (lb, optional)", "psr-batch", { step: "any", min: "0" });
  for (const f of [a, b, target, batch]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { a.input.value = "9"; b.input.value = "44"; target.input.value = "16"; batch.input.value = ""; update(); });
  const oPct = makeOutputLine(outputRegion, "Percent A / B", "psr-out-pct");
  const oLb = makeOutputLine(outputRegion, "Pounds A / B", "psr-out-lb");
  const oNote = makeOutputLine(outputRegion, "Note", "psr-out-note");
  function readNum(i) { if (i.value === "") return NaN; const n = Number(i.value); return Number.isFinite(n) ? n : NaN; }
  const update = debounce(() => {
    const r = computePearsonSquareRation({ feed_a_pct: readNum(a.input), feed_b_pct: readNum(b.input), target_pct: readNum(target.input), batch_lb: batch.input.value === "" ? 0 : readNum(batch.input) }); stepsFor(outputRegion, inputRegion, ["feed_a_pct", "feed_b_pct", "target_pct", "batch_lb"], r);
    if (r.error) { oPct.textContent = r.error; oLb.textContent = ""; oNote.textContent = ""; return; }
    oPct.textContent = fmt(r.pct_a, 1) + "% A, " + fmt(r.pct_b, 1) + "% B";
    oLb.textContent = r.lb_a != null ? fmt(r.lb_a, 1) + " lb A, " + fmt(r.lb_b, 1) + " lb B" : "Enter a batch size for pounds.";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [a.input, b.input, target.input, batch.input]) f.addEventListener("input", update);
}
AGRICULTURE_RENDERERS["pearson-square-ration"] = renderPearsonSquareRation;

// --- v20 L.3: Livestock water requirement (`livestock-water-requirement`) ---
// Table method: interpolate per-head gallons between two user-supplied
// temperature breakpoints. Intake-ratio method: gal = DMI * ratio / 8.345.
// dims: in { method: dimensionless, head: dimensionless, temp_f: T, t_low_f: T, gal_low: L^3, t_high_f: T, gal_high: L^3, dmi_lb: M, water_per_dmi: dimensionless, lactating: dimensionless } out: { per_head_gpd: L^3 T^-1, herd_gpd: L^3 T^-1 }
export function computeLivestockWaterRequirement({ method = "table", head = 1, temp_f = 0, t_low_f = 0, gal_low = 0, t_high_f = 0, gal_high = 0, dmi_lb = 0, water_per_dmi = 3.5, lactating = false } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A count of things is whole: fractional entries passed silently until 2026-11-15.
  if (head != null && head !== "" && !Number.isInteger(Number(head))) return { error: "Head count must be a whole number." };
  if (method !== "table" && method !== "intake") return { error: "Method must be table or intake." };
  if (Number(gal_low) < 0 || Number(gal_high) < 0) return { error: "Water intakes cannot be negative (gal)." };
  const n = Math.round(Number(head) || 0);
  if (!(n >= 1)) return { error: "Head count must be at least 1." };
  let perHead = 0;
  if (method === "intake") {
    const dmi = Number(dmi_lb) || 0;
    const ratio = Number(water_per_dmi) || 0;
    if (!(dmi > 0 && Number.isFinite(dmi))) return { error: "Dry-matter intake must be positive (lb)." };
    if (!(ratio > 0 && Number.isFinite(ratio))) return { error: "Water-per-DMI ratio must be positive." };
    perHead = dmi * ratio / 8.345; // lb water / (lb/gal) = gal
    var outRange = false;
  } else {
    // A blank temperature read as 0 F interpolated off a breakpoint nobody entered.
    if ([temp_f, t_low_f, t_high_f].some((x) => x === null || x === "")) return { error: "Enter the air temperature and both breakpoint temperatures (F)." };
    const t = Number(temp_f), tl = Number(t_low_f), th = Number(t_high_f), gl = Number(gal_low), gh = Number(gal_high);
    if (![t, tl, th, gl, gh].every(Number.isFinite)) return { error: "Temperature and gallon breakpoints must be finite." };
    if (th <= tl) return { error: "High-temperature breakpoint must exceed the low breakpoint." };
    perHead = gl + (gh - gl) * (t - tl) / (th - tl);
    var outRange = t < tl || t > th;
  }
  if (lactating) perHead *= 2;
  const herd = perHead * n;
  // Extrapolating a cold day below the low breakpoint can run the line through zero.
  if (!(perHead >= 0)) return { error: "The temperature is so far outside the entered breakpoints that the straight line gives a negative intake; enter breakpoints that bracket it." };
  return {
    per_head_gpd: Number.isFinite(perHead) ? perHead : null,
    herd_gpd: Number.isFinite(herd) ? herd : null,
    out_of_range: outRange,
    note: (outRange ? "Air temperature is outside the entered breakpoints - extrapolated, flagged. " : "")
      + (lactating ? "Lactation roughly doubles demand (applied). " : "")
      + "Per-class gallon breakpoints are user-supplied (NRC / NRCS table values, not bundled). The intake-ratio thumb rule is approximate vs. the table method.",
  };
}
export const livestockWaterRequirementExample = { inputs: { method: "table", head: 50, temp_f: 80, t_low_f: 40, gal_low: 8, t_high_f: 90, gal_high: 20, lactating: false } };

function renderLivestockWaterRequirement(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per NRC Nutrient Requirements of Beef Cattle / Dairy Cattle water-intake guidance and the USDA NRCS National Range and Pasture Handbook water section, by name; per-class gallon breakpoints user-supplied (table values, not reproduced). Distinct from thi-livestock. Free NRCS guidance at nrcs.usda.gov.";
  const method = makeSelect("Method", "lwr-method", [{ value: "table", label: "Temperature table (interpolate)", selected: true }, { value: "intake", label: "Intake ratio (water per DMI)" }]);
  const head = makeNumber("Head count", "lwr-head", { step: "1", min: "1" });
  const temp = makeNumber("Air temperature (°F)", "lwr-temp", { step: "any" });
  const tl = makeNumber("Low breakpoint temp (°F)", "lwr-tl", { step: "any", value: "40" }); tl.input.value = "40";
  const gl = makeNumber("Gallons/head at low temp", "lwr-gl", { step: "any", min: "0", value: "8" }); gl.input.value = "8";
  const th = makeNumber("High breakpoint temp (°F)", "lwr-th", { step: "any", value: "90" }); th.input.value = "90";
  const gh = makeNumber("Gallons/head at high temp", "lwr-gh", { step: "any", min: "0", value: "20" }); gh.input.value = "20";
  const dmi = makeNumber("Dry-matter intake (lb, intake method)", "lwr-dmi", { step: "any", min: "0" });
  const ratio = makeNumber("Water per lb DMI (lb water per lb dry matter; 3.5 typical)", "lwr-ratio", { step: "any", min: "0", value: "3.5" }); ratio.input.value = "3.5";
  const lact = makeCheckbox("Lactating (doubles demand)", "lwr-lact");
  for (const f of [method, head, temp, tl, gl, th, gh, dmi, ratio, lact]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { method.select.value = "table"; head.input.value = "50"; temp.input.value = "80"; tl.input.value = "40"; gl.input.value = "8"; th.input.value = "90"; gh.input.value = "20"; lact.input.checked = false; update(); });
  const oPer = makeOutputLine(outputRegion, "Gallons per head per day", "lwr-out-per");
  const oHerd = makeOutputLine(outputRegion, "Total herd gallons per day", "lwr-out-herd");
  const oNote = makeOutputLine(outputRegion, "Note", "lwr-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeLivestockWaterRequirement({ method: method.select.value, head: readNum(head.input), temp_f: temp.input.value === "" ? null : Number(temp.input.value), t_low_f: tl.input.value === "" ? null : Number(tl.input.value), gal_low: readNum(gl.input), t_high_f: th.input.value === "" ? null : Number(th.input.value), gal_high: readNum(gh.input), dmi_lb: readNum(dmi.input), water_per_dmi: ratio.input.value === "" ? 3.5 : readNum(ratio.input), lactating: lact.input.checked }); stepsFor(outputRegion, inputRegion, ["method", "head", "temp_f", "t_low_f", "gal_low", "t_high_f", "gal_high", "dmi_lb", "water_per_dmi", "lactating"], r);
    if (r.error) { oPer.textContent = r.error; oHerd.textContent = ""; oNote.textContent = ""; return; }
    oPer.textContent = fmt(r.per_head_gpd, 1) + " gal/head/day";
    oHerd.textContent = fmt(r.herd_gpd, 0) + " gal/day";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [method.select, head.input, temp.input, tl.input, gl.input, th.input, gh.input, dmi.input, ratio.input, lact.input]) f.addEventListener("input", update);
}
AGRICULTURE_RENDERERS["livestock-water-requirement"] = renderLivestockWaterRequirement;

// --- v35 L: Two-stroke fuel/oil mix (`two-stroke-mix`) ---
// oil volume = fuel volume / ratio (gas:oil by volume); 1 US gal = 128 fl oz.
// dims: in { ratio: dimensionless, fuel_amount: L^3, fuel_unit: dimensionless } out: { oil_oz: L^3, oil_ml: L^3, oz_per_gallon: dimensionless, fuel_amount: L^3, ratio: dimensionless, ml_per_liter: dimensionless }
export function computeTwoStrokeMix({ ratio = 50, fuel_amount = 0, fuel_unit = "gallon" } = {}) {
  const _g = _finiteGuard({ ratio, fuel_amount }); if (_g) return _g;
  // Anything but "liter" used to be gallons: "liters" asked for 3.8 times the oil.
  if (fuel_unit !== "gallon" && fuel_unit !== "liter") return { error: "Fuel unit must be gallon or liter." };
  const r = Number(ratio);
  const amt = Number(fuel_amount);
  if (!(r > 0)) return { error: "Mix ratio must be positive (the X in X:1)." };
  if (!(amt >= 0)) return { error: "Fuel amount must be zero or positive." };
  const unit = String(fuel_unit) === "liter" ? "liter" : "gallon";
  const ML_PER_OZ = 29.5735295625;
  const OZ_PER_GAL = 128;
  let oil_oz, oil_ml;
  if (unit === "liter") {
    oil_ml = (amt / r) * 1000;
    oil_oz = oil_ml / ML_PER_OZ;
  } else {
    oil_oz = (amt / r) * OZ_PER_GAL;
    oil_ml = oil_oz * ML_PER_OZ;
  }
  const oz_per_gallon = OZ_PER_GAL / r;
  const ml_per_liter = 1000 / r;
  const notes = [];
  notes.push("Oil volume = fuel volume / ratio (the ratio is gas:oil by volume). This mix is " + fmt(oz_per_gallon, 2) + " oz per gallon (" + fmt(ml_per_liter, 1) + " mL per liter).");
  notes.push("Use the oil grade and ratio the equipment maker specifies; modern air-cooled two-strokes are commonly 50:1 with a JASO/ISO oil. The equipment manual governs.");
  return { ratio: r, fuel_amount: amt, fuel_unit: unit, oil_oz, oil_ml, oz_per_gallon, ml_per_liter, notes };
}
export const twoStrokeMixExample = { inputs: { ratio: 50, fuel_amount: 1, fuel_unit: "gallon" } };

function renderTwoStrokeMix(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Two-stroke fuel/oil mix - oil volume = fuel volume / ratio (gas:oil by volume); 1 US gallon = 128 fl oz, 1 fl oz = 29.5735295625 mL - first-principles volume arithmetic, public. Use the oil grade and ratio the equipment maker specifies; the equipment manual governs.";
  const ratio = makeNumber("Mix ratio (X in X:1)", "tsm-ratio", { step: "any", min: "0" });
  const amt = makeNumber("Fuel amount", "tsm-amt", { step: "any", min: "0" });
  const unit = makeSelect("Fuel unit", "tsm-unit", [
    { value: "gallon", label: "US gallons", selected: true }, { value: "liter", label: "liters" },
  ]);
  for (const f of [ratio, amt, unit]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { ratio.input.value = "50"; amt.input.value = "1"; unit.select.value = "gallon"; update(); });
  const oOil = makeOutputLine(outputRegion, "Oil to add", "tsm-out-oil");
  const oDose = makeOutputLine(outputRegion, "Dose", "tsm-out-dose");
  const oNote = makeOutputLine(outputRegion, "Notes", "tsm-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeTwoStrokeMix({ ratio: readNum(ratio.input), fuel_amount: readNum(amt.input), fuel_unit: unit.select.value }); stepsFor(outputRegion, inputRegion, ["ratio", "fuel_amount", "fuel_unit"], r);
    if (r.error) { oOil.textContent = r.error; oDose.textContent = "-"; oNote.textContent = ""; return; }
    oOil.textContent = fmt(r.oil_oz, 2) + " fl oz (" + fmt(r.oil_ml, 1) + " mL) for " + fmt(r.fuel_amount, 2) + " " + (r.fuel_unit === "liter" ? "L" : "gal");
    oDose.textContent = fmt(r.oz_per_gallon, 2) + " oz/gal (" + fmt(r.ml_per_liter, 1) + " mL/L) at " + fmt(r.ratio, 0) + ":1";
    oNote.textContent = r.notes.join(" ");
  }, DEBOUNCE_MS);
  for (const f of [ratio.input, amt.input]) f.addEventListener("input", update);
  unit.select.addEventListener("change", update);
}
AGRICULTURE_RENDERERS["two-stroke-mix"] = renderTwoStrokeMix;

// --- spec-v653 L: two-stroke mix ratio CHECK (`two-stroke-mix-ratio-check`) ---
// The inverse of two-stroke-mix: the achieved gas:oil ratio from the oil you
// actually poured, flagged against a target. ratio = fuel volume / oil volume.
// dims: in { fuel_amount: L^3, fuel_unit: dimensionless, oil_amount: L^3, target_ratio: dimensionless } out: { ratio: dimensionless, oz_per_gallon: dimensionless, ml_per_liter: dimensionless }
export function computeTwoStrokeMixRatioCheck({ fuel_amount = 0, fuel_unit = "gallon", oil_amount = 0, target_ratio = 50 } = {}) {
  const _g = _finiteGuard({ fuel_amount, oil_amount, target_ratio }); if (_g) return _g;
  if (fuel_unit !== "gallon" && fuel_unit !== "liter") return { error: "Fuel unit must be gallon or liter." };
  const fuel = Number(fuel_amount);
  const oil = Number(oil_amount);
  const tr = Number(target_ratio);
  if (!(fuel > 0)) return { error: "Fuel amount must be positive." };
  if (!(oil > 0)) return { error: "Oil amount must be positive." };
  const unit = String(fuel_unit) === "liter" ? "liter" : "gallon";
  const OZ_PER_GAL = 128;
  const ratio = unit === "liter" ? (fuel * 1000) / oil : (fuel * OZ_PER_GAL) / oil;
  const oz_per_gallon = OZ_PER_GAL / ratio;
  const ml_per_liter = 1000 / ratio;
  let verdict;
  if (!(tr > 0)) {
    verdict = "Enter a target ratio to compare.";
  } else {
    const pct = (ratio / tr - 1) * 100;
    if (Math.abs(pct) <= 5 + 1e-9) verdict = "on spec - within 5% of the " + fmt(tr, 0) + ":1 target";
    else if (ratio > tr) verdict = "LEAN (too little oil) - " + fmt(ratio, 0) + ":1 vs the " + fmt(tr, 0) + ":1 target; a lean mix starves the bearings and risks scoring or seizure - add oil";
    else verdict = "RICH (too much oil) - " + fmt(ratio, 0) + ":1 vs the " + fmt(tr, 0) + ":1 target; a rich mix smokes and fouls the plug but is the safer error - thin with fuel";
  }
  return {
    ratio, oz_per_gallon, ml_per_liter, verdict,
    note: "The inverse of the two-stroke mix tile: the achieved gas:oil ratio from the oil actually poured, ratio = fuel volume / oil volume (both in the same units; 1 US gallon = 128 fl oz). This mix is " + fmt(oz_per_gallon, 2) + " oz per gallon (" + fmt(ml_per_liter, 1) + " mL per liter). A LEAN mix (a higher X:1 than the target, too little oil) starves the bearings and is the dangerous error; a RICH mix (a lower X:1, too much oil) smokes and fouls but protects the engine. Use the oil grade and ratio the equipment maker specifies (commonly 50:1 with a JASO/ISO oil on modern air-cooled two-strokes); the equipment manual governs.",
  };
}
export const twoStrokeMixRatioCheckExample = { inputs: { fuel_amount: 1, fuel_unit: "gallon", oil_amount: 2.56, target_ratio: 50 } };
function renderTwoStrokeMixRatioCheck(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Two-stroke mix ratio check - ratio = fuel volume / oil volume (gas:oil by volume); 1 US gallon = 128 fl oz - first-principles volume arithmetic, the inverse of the two-stroke mix tile, public. Use the oil grade and ratio the equipment maker specifies; the equipment manual governs.";
  const fuel = makeNumber("Fuel amount", "tsmc-fuel", { step: "any", min: "0" });
  const unit = makeSelect("Fuel unit", "tsmc-unit", [
    { value: "gallon", label: "US gallons", selected: true }, { value: "liter", label: "liters" },
  ]);
  const oil = makeNumber("Oil added (fl oz for gallons, mL for liters)", "tsmc-oil", { step: "any", min: "0" });
  const tr = makeNumber("Target ratio (X in X:1)", "tsmc-tr", { step: "any", min: "0" });
  for (const f of [fuel, unit, oil, tr]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { fuel.input.value = "1"; unit.select.value = "gallon"; oil.input.value = "2.56"; tr.input.value = "50"; update(); });
  const oRatio = makeOutputLine(outputRegion, "Achieved ratio", "tsmc-out-ratio");
  const oDose = makeOutputLine(outputRegion, "Dose", "tsmc-out-dose");
  const oVerdict = makeOutputLine(outputRegion, "Verdict", "tsmc-out-verdict");
  const oNote = makeOutputLine(outputRegion, "Note", "tsmc-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeTwoStrokeMixRatioCheck({ fuel_amount: readNum(fuel.input), fuel_unit: unit.select.value, oil_amount: readNum(oil.input), target_ratio: readNum(tr.input) }); stepsFor(outputRegion, inputRegion, ["fuel_amount", "fuel_unit", "oil_amount", "target_ratio"], r);
    if (r.error) { oRatio.textContent = r.error; oDose.textContent = "-"; oVerdict.textContent = "-"; oNote.textContent = ""; return; }
    oRatio.textContent = fmt(r.ratio, 1) + ":1";
    oDose.textContent = fmt(r.oz_per_gallon, 2) + " oz/gal (" + fmt(r.ml_per_liter, 1) + " mL/L)";
    oVerdict.textContent = r.verdict;
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [fuel.input, oil.input, tr.input]) f.addEventListener("input", update);
  unit.select.addEventListener("change", update);
}
AGRICULTURE_RENDERERS["two-stroke-mix-ratio-check"] = renderTwoStrokeMixRatioCheck;

// --- spec-v84 sprayer nozzle / drift / field-capacity bench (3 tiles, Group L) ---
// gpa-rate takes the nozzle flow as an input; these three derive that flow from
// the tip's rated flow and the operating pressure (the square-root law), size the
// downwind drift buffer a drift-sensitive job needs, and give the field time and
// tank count. Sources named, not reproduced: the nozzle-flow square-root relation,
// USDA / land-grant extension sprayer-calibration and drift-management guidance,
// and the EPA pesticide label / Worker Protection Standard (40 CFR 170).

// Representative base drift buffers (ft) by droplet class at the 10 mph / 20 in
// reference; editable planning values, NOT the label's mandatory buffer.
const _v84_DROPLET_BASE = { very_coarse: 5, coarse: 10, medium: 20, fine: 40 };

// dims: in { rated_gpm: L^3 T^-1, rated_psi: M L^-1 T^-2, new_psi: M L^-1 T^-2, target_gpm: L^3 T^-1 } out: { new_gpm: L^3 T^-1, req_psi: M L^-1 T^-2 }
export function computeNozzleFlowPressure({ rated_gpm, rated_psi, new_psi, target_gpm = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const ratedGpm = Number(rated_gpm);
  const ratedPsi = Number(rated_psi);
  const newPsi = Number(new_psi);
  const targetGpm = Number(target_gpm) || 0;
  if (!(ratedGpm > 0)) return { error: "Rated flow must be positive (gpm)." };
  if (!(ratedPsi > 0)) return { error: "Rated pressure must be positive (psi)." };
  if (!(newPsi > 0)) return { error: "Operating pressure must be positive (psi)." };
  const newGpm = ratedGpm * Math.sqrt(newPsi / ratedPsi);
  const reqPsi = targetGpm > 0 ? ratedPsi * Math.pow(targetGpm / ratedGpm, 2) : null;
  return {
    new_gpm: newGpm,
    req_psi: reqPsi,
    req_psi_in_band: reqPsi === null ? true : (reqPsi >= 15 && reqPsi <= 60),
    note: "Pressure changes flow only by its square root, so it is a fine-tuning lever, not a rate knob -- to change the application rate, swap to a different tip size; raising pressure also shrinks the droplets and increases drift, so stay inside the tip's rated band (typically 15 to 60 psi for flat-fan); and the per-nozzle flow feeds gpa-rate and sprayer-calibration to close on a target GPA.",
  };
}

// dims: in { base_buffer_ft: L, wind_mph: L T^-1, boom_height_in: L, ref_height_in: L } out: { buffer_ft: L, base_buffer_ft: L }
export function computeSprayDriftBuffer({ base_buffer_ft = 0, droplet_class = "medium", wind_mph, boom_height_in = 20, ref_height_in = 20 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!Object.hasOwn(_v84_DROPLET_BASE, String(droplet_class))) return { error: "Droplet class must be one of: " + Object.keys(_v84_DROPLET_BASE).join(", ") + "." };
  const classBase = _v84_DROPLET_BASE[String(droplet_class)] || _v84_DROPLET_BASE.medium;
  const base = Number(base_buffer_ft) > 0 ? Number(base_buffer_ft) : classBase;
  const wind = Number(wind_mph);
  const boom = Number(boom_height_in);
  const ref = Number(ref_height_in);
  if (!(base > 0)) return { error: "Base buffer must be positive (ft)." };
  if (!(wind > 0)) return { error: "Wind speed must be positive (mph)." };
  if (!(boom > 0)) return { error: "Release height must be positive (in)." };
  if (!(ref > 0)) return { error: "Reference height must be positive (in)." };
  const buffer = base * (wind / 10) * (boom / ref);
  return {
    buffer_ft: buffer,
    base_buffer_ft: base,
    note: "This is a RELATIVE planning estimate that grows with wind, release height, and finer droplets -- it is NOT the label's required buffer, which is the law (FIFRA); do not spray when the wind carries toward a sensitive area, during a temperature inversion, or above the label's maximum wind speed; and coarser droplets and a lower boom cut drift far more than any buffer can recover.",
  };
}

// dims: in { boom_width_ft: L, speed_mph: L T^-1, field_efficiency_pct: dimensionless, field_acres: L^2, tank_gal: L^3, gpa: L } out: { theoretical_ac_hr: L^2 T^-1, effective_ac_hr: L^2 T^-1, spray_time_hr: T, acres_per_tank: L^2, tanks_needed: dimensionless }
export function computeSprayerFieldCapacity({ boom_width_ft, speed_mph, field_efficiency_pct = 70, field_acres, tank_gal, gpa } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // An efficiency is a percent; 0 < value < 1 is a fraction typed into a percent field (added 2026-09-26).
  if (["field_efficiency_pct"].some((k) => { const v = Number(arguments[0]?.[k]); return v > 0 && v < 1; })) return { error: "Enter efficiencies as a percent (85 for 85%), not a fraction." };
  const boom = Number(boom_width_ft);
  const speed = Number(speed_mph);
  const eff = Number(field_efficiency_pct);
  const acres = Number(field_acres);
  const tank = Number(tank_gal);
  const gpaVal = Number(gpa);
  if (!(boom > 0)) return { error: "Boom width must be positive (ft)." };
  if (!(speed > 0)) return { error: "Ground speed must be positive (mph)." };
  if (!(eff > 0)) return { error: "Field efficiency must be positive (%)." };
  if (eff > 100) return { error: "Field efficiency cannot exceed 100%." };
  if (!(acres > 0)) return { error: "Field area must be positive (acres)." };
  if (!(tank > 0)) return { error: "Tank capacity must be positive (gal)." };
  if (!(gpaVal > 0)) return { error: "GPA must be positive." };
  const theoretical = (boom * speed) / 8.25;
  const effective = theoretical * (eff / 100);
  const sprayTime = acres / effective;
  const acresPerTank = tank / gpaVal;
  const tanksNeeded = Math.ceil(acres / acresPerTank - 1e-9);
  return {
    theoretical_ac_hr: theoretical,
    effective_ac_hr: effective,
    spray_time_hr: sprayTime,
    acres_per_tank: acresPerTank,
    tanks_needed: tanksNeeded,
    note: "Theoretical capacity assumes no overlap, turns, or refills, and the field efficiency (typically 60 to 80% for boom spraying) captures all of that loss; speed and pressure are linked, so changing speed changes the GPA unless you re-calibrate (gpa-rate, nozzle-flow-pressure); and the tank count pairs with tank-mix for the product to load per tank.",
  };
}

function _v84renderNozzleFlowPressure(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: nozzle-flow square-root relation Q proportional to sqrt(pressure) (standard spray-nozzle hydraulics), by name, and USDA / land-grant extension sprayer-calibration guidance. The product label is the law (FIFRA); your state lead agency governs. Pressure is a fine-tuning lever; change tips to change the rate.";
  const ratedGpm = makeNumber("Tip rated flow (gpm)", "nfp-rg", { step: "any", min: "0" });
  const ratedPsi = makeNumber("Rated pressure (psi)", "nfp-rp", { step: "any", min: "0" });
  const newPsi = makeNumber("Operating pressure (psi)", "nfp-np", { step: "any", min: "0" });
  const target = makeNumber("Target flow (gpm, optional)", "nfp-tg", { step: "any", min: "0", value: "0" });
  target.input.value = "0";
  for (const f of [ratedGpm, ratedPsi, newPsi, target]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { ratedGpm.input.value = "0.4"; ratedPsi.input.value = "40"; newPsi.input.value = "60"; target.input.value = "0"; update(); });
  const oFlow = makeOutputLine(outputRegion, "Flow at operating pressure", "nfp-out-flow");
  const oReq = makeOutputLine(outputRegion, "Pressure for target flow", "nfp-out-req");
  const update = debounce(() => {
    const r = computeNozzleFlowPressure({
      rated_gpm: Number(ratedGpm.input.value) || 0,
      rated_psi: Number(ratedPsi.input.value) || 0,
      new_psi: Number(newPsi.input.value) || 0,
      target_gpm: target.input.value === "" ? 0 : Number(target.input.value),
    }); stepsFor(outputRegion, inputRegion, ["rated_gpm", "rated_psi", "new_psi", "target_gpm"], r);
    if (r.error) { oFlow.textContent = r.error; oReq.textContent = "-"; return; }
    oFlow.textContent = fmt(r.new_gpm, 3) + " gpm";
    oReq.textContent = r.req_psi === null ? "n/a (enter a target flow)" : fmt(r.req_psi, 1) + " psi" + (r.req_psi_in_band ? "" : " (outside 15-60 psi -- change tips instead)");
  }, DEBOUNCE_MS);
  for (const f of [ratedGpm, ratedPsi, newPsi, target]) f.input.addEventListener("input", update);
}
AGRICULTURE_RENDERERS["nozzle-flow-pressure"] = _v84renderNozzleFlowPressure;

function _v84renderSprayDriftBuffer(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: USDA / land-grant extension drift-management guidance and the EPA pesticide label / Worker Protection Standard (40 CFR 170), by name. The product label is the law (FIFRA); the label's mandatory buffer and wind limits govern. This is a relative planning aid, not the required buffer.";
  const droplet = makeSelect("Droplet class", "sdb-dc", [
    { value: "very_coarse", label: "Very Coarse (base 5 ft)" },
    { value: "coarse", label: "Coarse (base 10 ft)" },
    { value: "medium", label: "Medium (base 20 ft)" },
    { value: "fine", label: "Fine (base 40 ft)" },
  ]);
  droplet.select.value = "medium";
  const base = makeNumber("Base buffer override (ft, 0 = use class)", "sdb-base", { step: "any", min: "0", value: "0" });
  base.input.value = "0";
  const wind = makeNumber("Wind speed (mph)", "sdb-wind", { step: "any", min: "0" });
  const boom = makeNumber("Release height (in)", "sdb-boom", { step: "any", min: "0", value: "20" });
  boom.input.value = "20";
  const ref = makeNumber("Reference height (in)", "sdb-ref", { step: "any", min: "0", value: "20" });
  ref.input.value = "20";
  for (const f of [droplet, base, wind, boom, ref]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { droplet.select.value = "medium"; base.input.value = "0"; wind.input.value = "15"; boom.input.value = "30"; ref.input.value = "20"; update(); });
  const oBuf = makeOutputLine(outputRegion, "Recommended downwind buffer", "sdb-out-buf");
  const update = debounce(() => {
    const r = computeSprayDriftBuffer({
      base_buffer_ft: base.input.value === "" ? 0 : Number(base.input.value),
      droplet_class: droplet.select.value,
      wind_mph: Number(wind.input.value) || 0,
      boom_height_in: boom.input.value === "" ? 20 : Number(boom.input.value),
      ref_height_in: ref.input.value === "" ? 20 : Number(ref.input.value),
    }); stepsFor(outputRegion, inputRegion, ["base_buffer_ft", "droplet_class", "wind_mph", "boom_height_in", "ref_height_in"], r);
    if (r.error) { oBuf.textContent = r.error; return; }
    oBuf.textContent = fmt(r.buffer_ft, 1) + " ft (planning aid -- the label buffer is the law)";
  }, DEBOUNCE_MS);
  droplet.select.addEventListener("input", update);
  for (const f of [base, wind, boom, ref]) f.input.addEventListener("input", update);
}
AGRICULTURE_RENDERERS["spray-drift-buffer"] = _v84renderSprayDriftBuffer;

function _v84renderSprayerFieldCapacity(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: USDA / land-grant extension sprayer field-efficiency guidance, by name. Theoretical acres/hr = boom width x speed / 8.25; effective applies the field efficiency. The product label is the law (FIFRA); your state lead agency governs.";
  const boom = makeNumber("Boom / swath width (ft)", "sfc-boom", { step: "any", min: "0" });
  const speed = makeNumber("Ground speed (mph)", "sfc-speed", { step: "any", min: "0" });
  const eff = makeNumber("Field efficiency (%)", "sfc-eff", { step: "any", min: "0", value: "70" });
  eff.input.value = "70";
  const acres = makeNumber("Field size (acres)", "sfc-ac", { step: "any", min: "0" });
  const tank = makeNumber("Tank capacity (gal)", "sfc-tank", { step: "any", min: "0" });
  const gpa = makeNumber("Spray volume (GPA)", "sfc-gpa", { step: "any", min: "0" });
  for (const f of [boom, speed, eff, acres, tank, gpa]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { boom.input.value = "30"; speed.input.value = "6"; eff.input.value = "70"; acres.input.value = "80"; tank.input.value = "300"; gpa.input.value = "15"; update(); });
  const oTheo = makeOutputLine(outputRegion, "Theoretical capacity", "sfc-out-theo");
  const oEff = makeOutputLine(outputRegion, "Effective capacity", "sfc-out-eff");
  const oTime = makeOutputLine(outputRegion, "Spray time for the field", "sfc-out-time");
  const oTanks = makeOutputLine(outputRegion, "Tank loads needed", "sfc-out-tanks");
  const update = debounce(() => {
    const r = computeSprayerFieldCapacity({
      boom_width_ft: Number(boom.input.value) || 0,
      speed_mph: Number(speed.input.value) || 0,
      field_efficiency_pct: eff.input.value === "" ? 70 : Number(eff.input.value),
      field_acres: Number(acres.input.value) || 0,
      tank_gal: Number(tank.input.value) || 0,
      gpa: Number(gpa.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["boom_width_ft", "speed_mph", "field_efficiency_pct", "field_acres", "tank_gal", "gpa"], r);
    if (r.error) { oTheo.textContent = r.error; for (const o of [oEff, oTime, oTanks]) o.textContent = "-"; return; }
    oTheo.textContent = fmt(r.theoretical_ac_hr, 1) + " ac/hr";
    oEff.textContent = fmt(r.effective_ac_hr, 1) + " ac/hr";
    oTime.textContent = fmt(r.spray_time_hr, 1) + " hr";
    oTanks.textContent = r.tanks_needed + " " + (r.tanks_needed === 1 ? "tank" : "tanks") + " (" + fmt(r.acres_per_tank, 1) + " ac/tank)";
  }, DEBOUNCE_MS);
  for (const f of [boom, speed, eff, acres, tank, gpa]) f.input.addEventListener("input", update);
}
AGRICULTURE_RENDERERS["sprayer-field-capacity"] = _v84renderSprayerFieldCapacity;

// =====================================================================
// spec-v118: hay-dry-matter (Group L) - hay dry-matter and safe-storage
// weight. The dry-matter pounds in a bale, the weight restated at a target
// moisture, and the heating/mold risk flag against a safe-storage ceiling.
// First-principles dry-matter balance; producer and extension guidance govern.
// =====================================================================

// dims: in { bale_weight_lb: M, moisture_pct: dimensionless, target_moisture_pct: dimensionless, safe_threshold_pct: dimensionless } out: { dry_matter_lb: M, weight_at_target_lb: M }
export function computeHayDryMatter({ bale_weight_lb = 0, moisture_pct = 0, target_moisture_pct = 15, safe_threshold_pct = 18 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(bale_weight_lb > 0)) return { error: "Bale weight must be positive (lb)." };
  if (moisture_pct < 0 || moisture_pct >= 100) return { error: "Moisture must be between 0 and 100 percent." };
  if (target_moisture_pct < 0 || target_moisture_pct >= 100) return { error: "Target moisture must be 0 or more and below 100 percent." };
  if (!(safe_threshold_pct > 0)) return { error: "Safe-storage threshold must be positive (percent)." };
  if (safe_threshold_pct > 100) return { error: "Safe-storage threshold cannot exceed 100 percent." };
  const dry_matter_lb = bale_weight_lb * (1 - moisture_pct / 100);
  const weight_at_target_lb = dry_matter_lb / (1 - target_moisture_pct / 100);
  const over_threshold = moisture_pct > safe_threshold_pct + 1e-9 * Math.abs(safe_threshold_pct);
  return {
    dry_matter_lb, weight_at_target_lb, over_threshold,
    // No storage verdict on a 0% entry: it is a dry-matter-basis conversion or a blank field, and
    // a blank used to earn "ok to store". The threshold prints unrounded (18.5 read "19").
    flag: !(moisture_pct > 0)
      ? "no storage verdict - enter the bale's actual moisture to check it against the " + fmt(safe_threshold_pct, 1) + "% safe ceiling"
      : over_threshold
        ? "above the " + fmt(safe_threshold_pct, 1) + "% safe ceiling - heating / mold risk; do not store tight, consider a preservative or further drying"
        : "at or below the " + fmt(safe_threshold_pct, 1) + "% safe ceiling - ok to store",
    note: "Dry matter is the bale weight times (1 - moisture). Restating at a target moisture (dry matter / (1 - target)) lets you compare loads bought and sold at different moistures on an equal basis. Bale tight only below the safe-storage moisture ceiling (about 18% for large packages, 20% for small squares - both editable); wetter hay heats and molds, and very wet stacks can spontaneously combust. The producer and local extension guidance govern.",
  };
}
export const hayDryMatterExample = { inputs: { bale_weight_lb: 1200, moisture_pct: 22, target_moisture_pct: 15, safe_threshold_pct: 18 } };

function renderHayDryMatter(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: first-principles dry-matter balance with USDA NRCS / land-grant extension safe-storage guidance (by name). Dry matter = weight x (1 - moisture); weight at target = dry matter / (1 - target). Safe ceiling 18% by default, the large-package ceiling (enter 20% for small squares). The producer and extension govern.";
  const wt = makeNumber("Bale weight, as-baled (lb)", "hdm-wt", { step: "any", min: "0" });
  const moist = makeNumber("Measured moisture (%)", "hdm-m", { step: "any", min: "0" });
  const tgt = makeNumber("Target moisture (%)", "hdm-t", { step: "any", min: "0" });
  const safe = makeNumber("Safe-storage ceiling (%)", "hdm-s", { step: "any", min: "0" });
  for (const f of [wt, moist, tgt, safe]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { wt.input.value = "1200"; moist.input.value = "22"; tgt.input.value = "15"; safe.input.value = "18"; update(); });
  const oDm = makeOutputLine(outputRegion, "Dry matter", "hdm-out-dm");
  const oWt = makeOutputLine(outputRegion, "Weight at target moisture", "hdm-out-wt");
  const oFlag = makeOutputLine(outputRegion, "Storage flag", "hdm-out-flag");
  const oN = makeOutputLine(outputRegion, "Note", "hdm-out-n");
  const update = debounce(() => {
    const r = computeHayDryMatter({
      bale_weight_lb: Number(wt.input.value) || 0, moisture_pct: Number(moist.input.value) || 0,
      target_moisture_pct: tgt.input.value === "" ? 15 : Number(tgt.input.value), safe_threshold_pct: safe.input.value === "" ? 18 : Number(safe.input.value),
    }); stepsFor(outputRegion, inputRegion, ["bale_weight_lb", "moisture_pct", "target_moisture_pct", "safe_threshold_pct"], r);
    if (r.error) { oDm.textContent = r.error; oWt.textContent = "-"; oFlag.textContent = "-"; oN.textContent = "-"; return; }
    oDm.textContent = fmt(r.dry_matter_lb, 0) + " lb";
    oWt.textContent = fmt(r.weight_at_target_lb, 0) + " lb";
    oFlag.textContent = r.flag;
    oN.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const el of [wt.input, moist.input, tgt.input, safe.input]) el.addEventListener("input", update);
}
AGRICULTURE_RENDERERS["hay-dry-matter"] = renderHayDryMatter;

// --- spec-v2013: hay-needed ---
// How many bales carry a herd through a feeding period. Daily dry-matter
// intake is a share of body weight (beef cows and horses about 2 to 2.5%,
// land-grant extension rule of thumb, entered); a bale's dry matter is its
// weight x (1 - moisture); storage and feeding waste is entered (10 to 40%
// across extension feeding trials, depending on storage and feeder).
// dims: in { head: dimensionless, body_weight_lb: M, intake_pct: dimensionless, days: T, bale_weight_lb: M, moisture_pct: dimensionless, waste_pct: dimensionless } out: { dm_per_head_day_lb: M T^-1, total_dm_lb: M, bale_dm_lb: M, bales: dimensionless, tons_as_fed: M, bales_per_week: T^-1 }
export function computeHayNeeded({ head = 10, body_weight_lb = 1200, intake_pct = 2.5, days = 180, bale_weight_lb = 1200, moisture_pct = 12, waste_pct = 15 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(head > 0)) return { error: "Number of animals must be positive." };
  if (!(body_weight_lb > 0)) return { error: "Body weight must be positive (lb)." };
  if (!(intake_pct > 0) || intake_pct > 5) return { error: "Daily dry-matter intake must be above 0 and at most 5% of body weight." };
  if (!(days > 0) || days > 3650) return { error: "Days on hay must be positive and at most 3,650." };
  if (!(bale_weight_lb > 0)) return { error: "Bale weight must be positive (lb)." };
  if (!(moisture_pct >= 0) || moisture_pct >= 100) return { error: "Bale moisture must be at least 0 and below 100%." };
  if (!(waste_pct >= 0) || waste_pct > 90) return { error: "Waste must be from 0 to 90%." };
  const dm_per_head_day_lb = body_weight_lb * intake_pct / 100;
  const total_dm_lb = head * dm_per_head_day_lb * days;
  const bale_dm_lb = bale_weight_lb * (1 - moisture_pct / 100);
  const fed_fraction = 1 - waste_pct / 100;
  const bales = Math.ceil(total_dm_lb / (bale_dm_lb * fed_fraction) - 1e-9);
  const tons_as_fed = total_dm_lb / (1 - moisture_pct / 100) / fed_fraction / 2000;
  const bales_per_week = 7 * head * dm_per_head_day_lb / (bale_dm_lb * fed_fraction);
  if (![dm_per_head_day_lb, total_dm_lb, bale_dm_lb, tons_as_fed, bales_per_week].every(Number.isFinite)) return { error: "Hay math is not a finite value." };
  return {
    dm_per_head_day_lb, total_dm_lb, bale_dm_lb, bales, tons_as_fed, bales_per_week,
    note: "Each animal eats about " + fmt(intake_pct, 1) + "% of its body weight in dry matter a day, " + fmt(dm_per_head_day_lb, 1) + " lb. A " + fmt(bale_weight_lb, 0) + " lb bale at " + fmt(moisture_pct, 0) + "% moisture holds " + fmt(bale_dm_lb, 0) + " lb of dry matter, and " + fmt(waste_pct, 0) + "% is lost to storage and feeding waste. "
      + "Lactating cows, growing animals, and cold weather eat more; poor hay is eaten less and may need supplement. A forage test and the local extension office govern the ration.",
  };
}
export const hayNeededExample = { inputs: { head: 10, body_weight_lb: 1200, intake_pct: 2.5, days: 180, bale_weight_lb: 1200, moisture_pct: 12, waste_pct: 15 } };
const renderHayNeeded = _v23SimpleRenderer({
  citation: "Citation: dry-matter balance -- bales = head x body weight x intake % x days / (bale weight x (1 - moisture) x (1 - waste)) -- with daily dry-matter intake near 2 to 2.5% of body weight for beef cows and horses and storage-plus-feeding losses of 10 to 40%, per land-grant extension forage guidance (by name). Both are entered.",
  example: hayNeededExample.inputs,
  fields: [
    { key: "head", label: "Number of animals", kind: "number", default: 10, attrs: { step: "1", min: "0" } },
    { key: "body_weight_lb", label: "Average body weight (lb)", kind: "number", default: 1200, attrs: { step: "any", min: "0" } },
    { key: "intake_pct", label: "Daily dry-matter intake (% of body weight, about 2 to 2.5)", kind: "number", default: 2.5, attrs: { step: "any", min: "0", max: "5" } },
    { key: "days", label: "Days on hay", kind: "number", default: 180, attrs: { step: "any", min: "0", max: "3650" } },
    { key: "bale_weight_lb", label: "Bale weight (lb)", kind: "number", default: 1200, attrs: { step: "any", min: "0" } },
    { key: "moisture_pct", label: "Bale moisture (%)", kind: "number", default: 12, attrs: { step: "any", min: "0", max: "99" } },
    { key: "waste_pct", label: "Storage and feeding waste (%)", kind: "number", default: 15, attrs: { step: "any", min: "0", max: "90" } },
  ],
  outputs: [
    { key: "b", id: "hn-out-b", label: "Bales needed", value: (r) => fmt(r.bales, 0) + (fmt(r.bales, 0) === "1" ? " bale" : " bales") + " (" + fmt(r.tons_as_fed, 1) + " tons as fed)" },
    { key: "w", id: "hn-out-w", label: "Bales a week", value: (r) => fmt(r.bales_per_week, 1) },
    { key: "d", id: "hn-out-d", label: "Dry matter", value: (r) => fmt(r.dm_per_head_day_lb, 1) + " lb per animal a day; " + fmt(r.total_dm_lb, 0) + " lb in all" },
    { key: "n", id: "hn-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeHayNeeded,
});
AGRICULTURE_RENDERERS["hay-needed"] = renderHayNeeded;

// ===================== spec-v2027: round bale weight =====================
// Penn State Extension ("How Much Does That Bale Really Weigh?") and University
// of Missouri Extension: bale volume = pi x (diameter / 2)^2 x width; dry matter
// = volume x the bale's dry-matter density, 9 lb DM/ft^3 for a loose bale to
// 12 for a very tight one (most modern round balers make 9 to 12); the as-fed
// weight is the dry matter / (1 - moisture).
// dims: in { width_ft: L, diameter_ft: L, dm_density_pcf: M*L^-3, moisture_pct: dimensionless, bales: dimensionless } out: { volume_ft3: L^3, bale_dm_lb: M, bale_as_fed_lb: M, total_as_fed_lb: M, total_tons: M }
export function computeRoundBaleWeight({ width_ft = 4, diameter_ft = 5, dm_density_pcf = 10, moisture_pct = 15, bales = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const W = Number(width_ft), D = Number(diameter_ft), rho = Number(dm_density_pcf), M = Number(moisture_pct), N = Number(bales);
  if (!(W > 0 && W <= 10)) return { error: "Bale width must be above 0 and at most 10 ft." };
  if (!(D > 0 && D <= 10)) return { error: "Bale diameter must be above 0 and at most 10 ft." };
  if (!(rho > 0 && rho <= 30)) return { error: "Dry-matter density must be above 0 and at most 30 lb/ft^3 (round bales run about 9 to 12)." };
  if (!(M >= 0 && M < 100)) return { error: "Moisture must be at least 0 and below 100%." };
  if (!(N > 0 && N <= 100000 && Number.isInteger(N))) return { error: "Number of bales must be a whole number from 1 to 100,000." };
  const volume_ft3 = Math.PI * (D / 2) * (D / 2) * W;
  const bale_dm_lb = volume_ft3 * rho;
  const bale_as_fed_lb = bale_dm_lb / (1 - M / 100);
  const total_as_fed_lb = bale_as_fed_lb * N;
  const total_tons = total_as_fed_lb / 2000;
  if (![volume_ft3, bale_dm_lb, bale_as_fed_lb, total_as_fed_lb, total_tons].every(Number.isFinite)) return { error: "Bale weight math is not a finite value." };
  return {
    volume_ft3, bale_dm_lb, bale_as_fed_lb, total_as_fed_lb, total_tons,
    note: "Volume = pi x (diameter / 2)^2 x width = " + fmt(volume_ft3, 1) + " ft^3; at " + fmt(rho, 1) + " lb of dry matter per ft^3 that is " + fmt(bale_dm_lb, 0) + " lb of dry matter, and at " + fmt(M, 0) + "% moisture " + fmt(bale_as_fed_lb, 0) + " lb as fed. "
      + "Extension guidance puts a loose bale near 9 lb DM/ft^3 and a very tight one (hard to push a spear into) near 12; most people overestimate both bale size and density, so weighing a few bales on a scale is the way to know. "
      + "Diameter is the round face; width is the length of the bale along its axis (a 4 x 5 bale is usually 4 ft wide, 5 ft across).",
  };
}
export const roundBaleWeightExample = { inputs: { width_ft: 4, diameter_ft: 5, dm_density_pcf: 10, moisture_pct: 15, bales: 1 } };
const renderRoundBaleWeight = _v23SimpleRenderer({
  citation: "Citation: Penn State Extension, \"How Much Does That Bale Really Weigh?\", and University of Missouri Extension: volume = pi x (diameter / 2)^2 x width; dry matter = volume x 9 to 12 lb DM per ft^3 (loose to very tight); as fed = dry matter / (1 - moisture).",
  example: roundBaleWeightExample.inputs,
  fields: [
    { key: "width_ft", label: "Bale width, along its axis (ft)", kind: "number", default: 4, attrs: { step: "any", min: "0", max: "10" } },
    { key: "diameter_ft", label: "Bale diameter, across the round face (ft)", kind: "number", default: 5, attrs: { step: "any", min: "0", max: "10" } },
    { key: "dm_density_pcf", label: "Dry-matter density (lb per ft^3: 9 loose, 10 to 11 typical, 12 very tight)", kind: "number", default: 10, attrs: { step: "any", min: "0", max: "30" } },
    { key: "moisture_pct", label: "Hay moisture (%)", kind: "number", default: 15, attrs: { step: "any", min: "0", max: "99" } },
    { key: "bales", label: "Number of bales", kind: "number", default: 1, attrs: { step: "1", min: "1", max: "100000" } },
  ],
  outputs: [
    { key: "w", id: "rbw-out-w", label: "Bale weight", value: (r) => fmt(r.bale_as_fed_lb, 0) + " lb as fed (" + fmt(r.bale_dm_lb, 0) + " lb dry matter, " + fmt(r.volume_ft3, 1) + " ft^3)" },
    { key: "t", id: "rbw-out-t", label: "All bales", value: (r) => fmt(r.total_as_fed_lb, 0) + " lb (" + fmt(r.total_tons, 2) + " tons) as fed" },
    { key: "n", id: "rbw-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeRoundBaleWeight,
});
AGRICULTURE_RENDERERS["round-bale-weight"] = renderRoundBaleWeight;

// --- spec-v2014: compost-cn-blend ---
// How much of a second ingredient to mix with a first to hit a target
// carbon-to-nitrogen ratio, by the two-ingredient mass balance in the Cornell
// Waste Management Institute composting guidance: carbon and nitrogen are
// counted on the DRY matter of each wet ingredient, so
//   Q2 / Q1 = N1 (R - R1)(100 - M1) / [N2 (R2 - R)(100 - M2)]
// with N in % of dry weight, R the C:N ratios, M moisture %. The target must
// lie between the two ingredients' ratios. Ingredient values are entered
// (they vary widely by source; a lab analysis governs).
// dims: in { n1_pct: dimensionless, cn1: dimensionless, moisture1_pct: dimensionless, n2_pct: dimensionless, cn2: dimensionless, moisture2_pct: dimensionless, target_cn: dimensionless, amount1_lb: M } out: { ratio_2_per_1: dimensionless, amount2_lb: M, mix_moisture_pct: dimensionless, mix_cn: dimensionless, total_lb: M }
export function computeCompostCnBlend({ n1_pct = 3.4, cn1 = 17, moisture1_pct = 82, n2_pct = 0.9, cn2 = 54, moisture2_pct = 38, target_cn = 30, amount1_lb = 100 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(n1_pct > 0) || !(n2_pct > 0) || n1_pct > 20 || n2_pct > 20) return { error: "Each nitrogen content must be above 0 and at most 20% of dry weight." };
  if (!(cn1 > 0) || !(cn2 > 0) || !(target_cn > 0)) return { error: "C:N ratios must be positive." };
  if (!(moisture1_pct >= 0) || !(moisture2_pct >= 0) || moisture1_pct >= 100 || moisture2_pct >= 100) return { error: "Moisture must be at least 0 and below 100%." };
  if (!(amount1_lb > 0)) return { error: "Amount of the first ingredient must be positive (lb)." };
  const lo = Math.min(cn1, cn2), hi = Math.max(cn1, cn2);
  if (!(target_cn > lo + 1e-9 * lo && target_cn < hi - 1e-9 * hi)) return { error: "The target C:N must lie strictly between the two ingredients' ratios (" + fmt(lo, 0) + " and " + fmt(hi, 0) + "); no blend of these two reaches it." };
  const ratio_2_per_1 = n1_pct * (target_cn - cn1) * (100 - moisture1_pct) / (n2_pct * (cn2 - target_cn) * (100 - moisture2_pct));
  const amount2_lb = amount1_lb * ratio_2_per_1;
  const total_lb = amount1_lb + amount2_lb;
  const mix_moisture_pct = (amount1_lb * moisture1_pct + amount2_lb * moisture2_pct) / total_lb;
  const dry1 = amount1_lb * (1 - moisture1_pct / 100), dry2 = amount2_lb * (1 - moisture2_pct / 100);
  const n_total = dry1 * n1_pct + dry2 * n2_pct;
  const mix_cn = (dry1 * n1_pct * cn1 + dry2 * n2_pct * cn2) / n_total;
  if (![ratio_2_per_1, amount2_lb, mix_moisture_pct, mix_cn].every(Number.isFinite) || !(ratio_2_per_1 > 0)) return { error: "Blend math is not a finite positive value." };
  const wet = mix_moisture_pct > 60 + 1e-9 * 60, dry = mix_moisture_pct < 50 - 1e-9 * 50;
  return {
    ratio_2_per_1, amount2_lb, total_lb, mix_moisture_pct, mix_cn,
    moisture_verdict: wet ? "wetter than the 50-60% target -- add more dry material or turn and aerate" : dry ? "drier than the 50-60% target -- add water as the pile is built" : "within the 50-60% moisture target",
    note: "Carbon and nitrogen are counted on each ingredient's dry matter, so a wet ingredient contributes less than its weight suggests. A C:N near 25 to 35 composts fastest; much higher is slow, much lower loses nitrogen as ammonia. Nitrogen and C:N for a real batch vary widely by source; a lab analysis governs.",
  };
}
export const compostCnBlendExample = { inputs: { n1_pct: 3.4, cn1: 17, moisture1_pct: 82, n2_pct: 0.9, cn2: 54, moisture2_pct: 38, target_cn: 30, amount1_lb: 100 } };
const renderCompostCnBlend = _v23SimpleRenderer({
  citation: "Citation: two-ingredient compost blend by mass balance on dry matter, Q2/Q1 = N1 (R - R1)(100 - M1) / [N2 (R2 - R)(100 - M2)], per the Cornell Waste Management Institute composting guidance (by name); target C:N about 25-35 and moisture 50-60% per the same guidance. Ingredient values are entered.",
  example: compostCnBlendExample.inputs,
  fields: [
    { key: "n1_pct", label: "Ingredient 1 nitrogen (% of dry weight)", kind: "number", default: 3.4, attrs: { step: "any", min: "0", max: "20" } },
    { key: "cn1", label: "Ingredient 1 C:N ratio", kind: "number", default: 17, attrs: { step: "any", min: "0" } },
    { key: "moisture1_pct", label: "Ingredient 1 moisture (%)", kind: "number", default: 82, attrs: { step: "any", min: "0", max: "99" } },
    { key: "n2_pct", label: "Ingredient 2 nitrogen (% of dry weight)", kind: "number", default: 0.9, attrs: { step: "any", min: "0", max: "20" } },
    { key: "cn2", label: "Ingredient 2 C:N ratio", kind: "number", default: 54, attrs: { step: "any", min: "0" } },
    { key: "moisture2_pct", label: "Ingredient 2 moisture (%)", kind: "number", default: 38, attrs: { step: "any", min: "0", max: "99" } },
    { key: "target_cn", label: "Target C:N ratio (about 25 to 35)", kind: "number", default: 30, attrs: { step: "any", min: "0" } },
    { key: "amount1_lb", label: "Amount of ingredient 1 (lb)", kind: "number", default: 100, attrs: { step: "any", min: "0" } },
  ],
  outputs: [
    { key: "a", id: "ccb-out-a", label: "Ingredient 2 to add", value: (r) => fmt(r.amount2_lb, 1) + " lb (" + fmt(r.ratio_2_per_1, 3) + " lb per lb of ingredient 1)" },
    { key: "m", id: "ccb-out-m", label: "Blend moisture", value: (r) => fmt(r.mix_moisture_pct, 1) + "% -- " + r.moisture_verdict },
    { key: "c", id: "ccb-out-c", label: "Blend C:N check", value: (r) => fmt(r.mix_cn, 1) + " (" + fmt(r.total_lb, 0) + " lb in the pile)" },
    { key: "n", id: "ccb-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeCompostCnBlend,
});
AGRICULTURE_RENDERERS["compost-cn-blend"] = renderCompostCnBlend;

// =====================================================================
// spec-v207..v211 (Group L) - landscape irrigation and planting install
// cluster: precipitation rate, zone runtime, drip flow, plant spacing,
// sod takeoff. First-principles design relations; the Irrigation
// Association and major-manufacturer design references govern by name.
// =====================================================================

// --- spec-v207: sprinkler-precip-rate ---
// dims: in { zone_gpm: L^3 T^-1, zone_ft2: L^2 } out: { precip_in_hr: L T^-1 }
export function computeSprinklerPrecipRate({ zone_gpm = 0, zone_ft2 = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(zone_gpm > 0)) return { error: "Zone flow must be positive (gpm)." };
  if (!(zone_ft2 > 0)) return { error: "Zone area must be positive (ft^2)." };
  const precip_in_hr = 96.3 * zone_gpm / zone_ft2;
  return {
    precip_in_hr,
    note: "Precipitation rate = 96.3 x zone gpm / zone area (ft^2): how fast a valve zone puts water on the ground, in in/hr. The 96.3 constant spreads 1 gpm over 1 ft^2 (231 in^3/gal / 144 in^2/ft^2 x 60 min/hr). This is the number that sets the zone's runtime, and the reason spray heads (~1.5-2 in/hr) and rotors (~0.4-0.8 in/hr) never share a valve - the same gpm applies water roughly three times faster from sprays. The head flows come from the manufacturer's nozzle chart at the operating pressure, the zone area is the area the heads actually cover, and this is a design-rate estimate, not a system audit (irrigation-uniformity audits the installed result).",
  };
}
export const sprinklerPrecipRateExample = { inputs: { zone_gpm: 15, zone_ft2: 1200 } };
const renderSprinklerPrecipRate = _v23SimpleRenderer({
  citation: "Citation: first-principles precipitation-rate relation with the Irrigation Association design references and the Rain Bird / Hunter design manuals (by name). PR = 96.3 x zone gpm / zone area (ft^2), in in/hr. The 96.3 constant is the standard irrigation conversion. Head flows come from the nozzle chart at the operating pressure; this is a design-rate estimate, not a system audit.",
  example: sprinklerPrecipRateExample.inputs,
  fields: [
    { key: "zone_gpm", label: "Zone flow, all heads (gpm)", kind: "number" , attrs: { min: "0" } },
    { key: "zone_ft2", label: "Zone area covered (ft²)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "pr", id: "spr-out-pr", label: "Precipitation rate", value: (r) => fmt(r.precip_in_hr, 2) + " in/hr" },
    { key: "n", id: "spr-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeSprinklerPrecipRate,
 attrs: { min: "0" } });
AGRICULTURE_RENDERERS["sprinkler-precip-rate"] = renderSprinklerPrecipRate;

// --- spec-v736: sprinkler zone gpm for a target precip rate (inverse of sprinkler-precip-rate) ---
// The forward tile gives the precip rate from the zone gpm and area; the inverse recovers the zone gpm a target precip
// rate needs over a covered area, which is how a designer picks the nozzles: from PR = 96.3 x gpm / area,
// gpm = PR x area / 96.3.
// dims: in { target_precip_in_hr: L T^-1, zone_ft2: L^2 } out: { required_gpm: L^3 T^-1 }
export function computeSprinklerGpmForPrecip({ target_precip_in_hr = 0, zone_ft2 = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(target_precip_in_hr > 0)) return { error: "Target precipitation rate must be positive (in/hr)." };
  if (!(zone_ft2 > 0)) return { error: "Zone area must be positive (ft^2)." };
  const required_gpm = target_precip_in_hr * zone_ft2 / 96.3;
  if (!Number.isFinite(required_gpm)) return { error: "Zone-flow math is not a finite value." };
  return {
    required_gpm,
    note: "Required zone gpm = target precip rate x zone area (ft^2) / 96.3, the inverse of PR = 96.3 x gpm / area. The 96.3 constant spreads 1 gpm over 1 ft^2 (231 in^3/gal / 144 in^2/ft^2 x 60 min/hr). This is the total head flow the zone needs to hit the design rate over the area the heads cover, so pick nozzles from the manufacturer's chart at the operating pressure that sum to about this gpm. Keep spray heads (~1.5-2 in/hr) and rotors (~0.4-0.8 in/hr) on separate valves - the same gpm applies water roughly three times faster from sprays. The zone gpm must also fit the supply and the valve; a design estimate, not a system audit.",
  };
}
export const sprinklerGpmForPrecipExample = { inputs: { target_precip_in_hr: 1.5, zone_ft2: 1200 } };
const renderSprinklerGpmForPrecip = _v23SimpleRenderer({
  citation: "Citation: first-principles precipitation-rate relation with the Irrigation Association design references and the Rain Bird / Hunter design manuals (by name), solved for the flow: gpm = PR x zone area (ft^2) / 96.3. The 96.3 constant is the standard irrigation conversion. Head flows come from the nozzle chart at the operating pressure; this is a design-rate estimate, not a system audit.",
  example: sprinklerGpmForPrecipExample.inputs,
  fields: [
    { key: "target_precip_in_hr", label: "Target precipitation rate (in/hr)", kind: "number" , attrs: { min: "0" } },
    { key: "zone_ft2", label: "Zone area covered (ft²)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "gpm", id: "sgp-out-gpm", label: "Required zone flow", value: (r) => fmt(r.required_gpm, 1) + " gpm" },
    { key: "n", id: "sgp-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeSprinklerGpmForPrecip,
 attrs: { min: "0" } });
AGRICULTURE_RENDERERS["sprinkler-gpm-for-precip"] = renderSprinklerGpmForPrecip;

// --- spec-v208: irrigation-zone-runtime ---
// dims: in { target_in: L, precip_in_hr: L T^-1, du: dimensionless, max_cycle_min: T } out: { net_min: T, gross_min: T, cycles: dimensionless, per_cycle_min: T, rtm: dimensionless }
export function computeIrrigationZoneRuntime({ target_in = 0, precip_in_hr = 0, du = 1.0, max_cycle_min = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(target_in > 0)) return { error: "Target depth must be positive (in)." };
  if (!(precip_in_hr > 0)) return { error: "Precipitation rate must be positive (in/hr)." };
  if (!(max_cycle_min > 0)) return { error: "Maximum cycle length must be positive (min)." };
  if (!(du > 0 && du <= 1)) return { error: "Distribution uniformity must be in (0, 1]." };
  const net_min = target_in / precip_in_hr * 60;
  // Irrigation Association Recommended Audit Guidelines (2009) Eq. 3-11: the scheduling (run-time) multiplier is
  // RTM = 1 / (0.4 + 0.6 DU_LQ), 1.18 at DU 0.75 (Table 3-8). Until 2026-09-26 the tile divided by DU (1.33 at 0.75)
  // while crediting IA, over-watering by about 13% at that DU.
  const rtm = 1 / (0.4 + 0.6 * du);
  const gross_min = net_min * rtm;
  const cycles = Math.ceil(gross_min / max_cycle_min - 1e-9);
  const per_cycle_min = gross_min / cycles;
  return {
    net_min, gross_min, rtm, cycles, per_cycle_min,
    note: "Net runtime = target depth / precipitation rate x 60. Gross runtime = net x the Irrigation Association run-time multiplier RTM = 1 / (0.4 + 0.6 x DU_LQ) (IA Audit Guidelines Eq. 3-11: 1.18 at DU 0.75), the extra water the lower quarter needs; dividing by DU alone (1.33 at 0.75) over-waters. Cycle-and-soak splits the gross time into runs no longer than the soil/slope's runoff limit (cycles = ceil(gross / max-cycle), each run = gross / cycles), with soak gaps between them so water infiltrates instead of running off. The DU comes from a catch-can audit (irrigation-uniformity), the soil intake rate that caps the cycle length comes from the soil type, and this is a scheduling estimate the controller and the site's actual runoff govern.",
  };
}
export const irrigationZoneRuntimeExample = { inputs: { target_in: 0.75, precip_in_hr: 1.20, du: 0.75, max_cycle_min: 10 } };
const renderIrrigationZoneRuntime = _v23SimpleRenderer({
  citation: "Citation: first-principles runtime and cycle-and-soak relations with the Irrigation Association scheduling references (by name). Net = depth / rate x 60; gross = net x RTM, RTM = 1 / (0.4 + 0.6 DU_LQ) (IA Recommended Audit Guidelines, 2009, Eq. 3-11); cycles = ceil(gross / max-cycle); per cycle = gross / cycles. DU from a catch-can audit, the max-cycle from the soil; this is a program aid, not a guaranteed schedule.",
  example: irrigationZoneRuntimeExample.inputs,
  fields: [
    { key: "target_in", label: "Target depth this run (in)", kind: "number" , attrs: { min: "0" } },
    { key: "precip_in_hr", label: "Precipitation rate (in/hr)", kind: "number" , attrs: { min: "0" } },
    { key: "du", label: "Distribution uniformity (0-1)", kind: "number", default: 1.0 , attrs: { min: "0" } },
    { key: "max_cycle_min", label: "Max cycle before runoff (min)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "net", id: "izr-out-net", label: "Net runtime", value: (r) => fmt(r.net_min, 1) + " min" },
    { key: "gross", id: "izr-out-gross", label: "Gross runtime (DU adjusted)", value: (r) => fmt(r.gross_min, 1) + " min" },
    { key: "prog", id: "izr-out-prog", label: "Program", value: (r) => r.cycles + (r.cycles === 1 ? " cycle of " : " cycles of ") + fmt(r.per_cycle_min, 1) + " min" },
    { key: "n", id: "izr-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeIrrigationZoneRuntime,
 attrs: { min: "0" } });
AGRICULTURE_RENDERERS["irrigation-zone-runtime"] = renderIrrigationZoneRuntime;

// --- spec-v209: drip-zone-flow ---
// dims: in { mode: dimensionless, tubing_ft: L, spacing_in: L, emitter_gph: L^3 T^-1, emitter_count: dimensionless, valve_gpm: L^3 T^-1 } out: { emitters: dimensionless, zone_gph: L^3 T^-1, zone_gpm: L^3 T^-1, utilization: dimensionless }
export function computeDripZoneFlow({ mode = "inline", tubing_ft = 0, spacing_in = 0, emitter_gph = 0, emitter_count = 0, valve_gpm = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // "point-source" (the option's own label) and any other spelling used to run as inline tubing.
  if (mode !== "inline" && mode !== "point") return { error: "Mode must be inline or point." };
  if (mode === "point" && !Number.isInteger(Number(emitter_count))) return { error: "Emitter count is a whole number." };
  if (!(emitter_gph > 0)) return { error: "Per-emitter flow must be positive (gph)." };
  if (!(valve_gpm > 0)) return { error: "Valve flow limit must be positive (gpm)." };
  let emitters;
  if (mode === "point") {
    if (!(emitter_count > 0)) return { error: "Emitter count must be positive." };
    emitters = Math.floor(emitter_count);
  } else {
    if (!(tubing_ft > 0)) return { error: "Tubing length must be positive (ft)." };
    if (!(spacing_in > 0)) return { error: "Emitter spacing must be positive (in)." };
    emitters = Math.floor(tubing_ft * 12 / spacing_in + 1e-9);
  }
  if (!(emitters >= 1)) return { error: "The tubing and spacing (or count) give no whole emitter." };
  const zone_gph = emitters * emitter_gph;
  const zone_gpm = zone_gph / 60;
  const utilization = zone_gpm / valve_gpm * 100;
  return {
    emitters, zone_gph, zone_gpm, utilization,
    over_limit: utilization > 100 + 1e-9 * Math.abs(100),
    note: "Total emitter flow = emitters x rated gph; convert to gpm (/60) and check it against the valve's and lateral tubing's flow limit. Inline mode derives the emitter count from the dripline length and emitter spacing (emitters = floor(length x 12 / spacing)); point-source mode takes the count directly. Keep utilization at or under 100% - over the valve or lateral limit, the far emitters starve. The per-emitter flow is the manufacturer's rated gph at the design pressure, the valve and lateral limits come from the product's published maximum flow, and this is a flow-budget check, not a hydraulic pressure-loss model.",
  };
}
export const dripZoneFlowExample = { inputs: { mode: "inline", tubing_ft: 300, spacing_in: 18, emitter_gph: 0.9, emitter_count: 0, valve_gpm: 12 } };
const renderDripZoneFlow = _v23SimpleRenderer({
  citation: "Citation: first-principles total-flow and utilization relations with the Irrigation Association low-volume references and the major-manufacturer drip design data (by name). zone gph = emitters x rated gph; zone gpm = gph / 60; utilization = zone gpm / valve gpm x 100. Per-emitter flow is the rated gph at the design pressure; this is a flow-budget check, not a full lateral-line hydraulic analysis.",
  example: dripZoneFlowExample.inputs,
  fields: [
    { key: "mode", label: "Input mode", kind: "select", options: [{ value: "inline", label: "Inline (length + spacing)" }, { value: "point", label: "Point-source (emitter count)" }] },
    { key: "tubing_ft", label: "Dripline length (ft, inline)", kind: "number" , attrs: { min: "0" } },
    { key: "spacing_in", label: "Emitter spacing (in, inline)", kind: "number" , attrs: { min: "0" } },
    { key: "emitter_count", label: "Emitter count (point-source)", kind: "number" },
    { key: "emitter_gph", label: "Rated flow per emitter (gph)", kind: "number" , attrs: { min: "0" } },
    { key: "valve_gpm", label: "Valve / lateral limit (gpm)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "e", id: "dzf-out-e", label: "Emitters", value: (r) => String(r.emitters) },
    { key: "f", id: "dzf-out-f", label: "Zone flow", value: (r) => fmt(r.zone_gph, 0) + " gph (" + fmt(r.zone_gpm, 2) + " gpm)" },
    { key: "u", id: "dzf-out-u", label: "Valve utilization", value: (r) => fmt(r.utilization, 1) + "%" + (r.over_limit ? " - OVER limit, far emitters starve" : " - within limit") },
    { key: "n", id: "dzf-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDripZoneFlow,
});
AGRICULTURE_RENDERERS["drip-zone-flow"] = renderDripZoneFlow;

// --- spec-v210: plant-spacing-count ---
// dims: in { bed_ft2: L^2, spacing_in: L } out: { square_n: dimensionless, triangular_n: dimensionless }
export function computePlantSpacingCount({ bed_ft2 = 0, spacing_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(bed_ft2 > 0)) return { error: "Bed area must be positive (ft^2)." };
  if (!(spacing_in > 0)) return { error: "On-center spacing must be positive (in)." };
  const s_ft = spacing_in / 12;
  const square_n = Math.ceil(bed_ft2 / (s_ft * s_ft) - 1e-9);
  const triangular_n = Math.ceil(bed_ft2 / (0.866 * s_ft * s_ft) - 1e-9);
  return {
    square_n, triangular_n,
    note: "Square grid: plants = bed area / spacing^2 (rows and columns square). Triangular (staggered 60-degree) grid: plants = bed area / (0.866 x spacing^2) - the 0.866 = sqrt(3)/2 row offset packs about 15% more plants into the same bed because the offset rows sit closer, the way groundcover is actually planted. The spacing comes from the plant's mature spread or the planting plan, edge plants are rounded up so the bed is covered, and this is a planting-density count, not a horticultural plan.",
  };
}
export const plantSpacingCountExample = { inputs: { bed_ft2: 200, spacing_in: 12 } };
const renderPlantSpacingCount = _v23SimpleRenderer({
  citation: "Citation: first-principles square- and triangular-grid relations with nursery / landscape estimating references for the staggered-grid 0.866 = sqrt(3)/2 factor (by name). square = area / spacing^2; triangular = area / (0.866 x spacing^2), about 15% more. Spacing from the mature spread or planting plan; this is a takeoff aid, not a horticultural plan.",
  example: plantSpacingCountExample.inputs,
  fields: [
    { key: "bed_ft2", label: "Bed area to plant (ft²)", kind: "number" , attrs: { min: "0" } },
    { key: "spacing_in", label: "On-center spacing (in)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "sq", id: "psc-out-sq", label: "Square grid", value: (r) => String(r.square_n) + " " + (String(r.square_n) === "1" ? "plant" : "plants") },
    { key: "tri", id: "psc-out-tri", label: "Triangular grid", value: (r) => String(r.triangular_n) + " " + (String(r.triangular_n) === "1" ? "plant" : "plants") + " (staggered, ~15% more)" },
    { key: "n", id: "psc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computePlantSpacingCount,
 attrs: { min: "0" } });
AGRICULTURE_RENDERERS["plant-spacing-count"] = renderPlantSpacingCount;

// --- spec-v211: sod-takeoff ---
// dims: in { lawn_ft2: L^2, waste_pct: dimensionless, slab_ft2: L^2, pallet_ft2: L^2 } out: { order_ft2: L^2, order_syd: L^2, slabs: dimensionless, pallets: dimensionless }
export function computeSodTakeoff({ lawn_ft2 = 0, waste_pct = 0, slab_ft2 = 10, pallet_ft2 = 450 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(lawn_ft2 > 0)) return { error: "Lawn area must be positive (ft^2)." };
  if (waste_pct < 0) return { error: "Waste allowance must be zero or positive (percent)." };
  if (!(slab_ft2 > 0)) return { error: "Slab coverage must be positive (ft^2)." };
  if (!(pallet_ft2 > 0)) return { error: "Pallet coverage must be positive (ft^2)." };
  const order_ft2 = lawn_ft2 * (1 + waste_pct / 100);
  const order_syd = order_ft2 / 9;
  const slabs = Math.ceil(order_ft2 / slab_ft2 - 1e-9);
  const pallets = Math.ceil(order_ft2 / pallet_ft2 - 1e-9);
  return {
    order_ft2, order_syd, slabs, pallets,
    note: "Ordered area = lawn area x (1 + waste/100), restated in square yards (/9); slabs = ceil(order / slab coverage); pallets = ceil(order / pallet coverage). The waste allowance covers the cuts and edges of a curvy lawn. Slab and pallet sizes vary by farm and grass (defaults ~10 ft^2 per slab, ~450 ft^2 per pallet, both editable); the supplier's published piece and skid sizes govern. This is a material takeoff, not a site-prep or establishment plan.",
  };
}
export const sodTakeoffExample = { inputs: { lawn_ft2: 2500, waste_pct: 5, slab_ft2: 10, pallet_ft2: 450 } };
const renderSodTakeoff = _v23SimpleRenderer({
  citation: "Citation: first-principles area-plus-waste takeoff relation with turfgrass producer / landscape estimating references (by name). order = lawn x (1 + waste/100); slabs = ceil(order / slab); pallets = ceil(order / pallet). Slab/pallet coverage vary by farm (defaults ~10 / ~450 ft^2, editable); this is an ordering aid, not an agronomic spec.",
  example: sodTakeoffExample.inputs,
  fields: [
    { key: "lawn_ft2", label: "Lawn area to sod (ft²)", kind: "number" , attrs: { min: "0" } },
    { key: "waste_pct", label: "Cut / edge waste (%)", kind: "number" , attrs: { min: "0" } },
    { key: "slab_ft2", label: "Slab coverage (ft²)", kind: "number", whenBlank: 10 , attrs: { min: "0" } },
    { key: "pallet_ft2", label: "Pallet coverage (ft²)", kind: "number", whenBlank: 450 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "o", id: "sod-out-o", label: "Order area", value: (r) => fmt(r.order_ft2, 0) + " ft^2 (" + fmt(r.order_syd, 1) + " syd)" },
    { key: "s", id: "sod-out-s", label: "Slabs", value: (r) => String(r.slabs) },
    { key: "p", id: "sod-out-p", label: "Pallets", value: (r) => String(r.pallets) },
    { key: "n", id: "sod-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeSodTakeoff,
 attrs: { min: "0" } });
AGRICULTURE_RENDERERS["sod-takeoff"] = renderSodTakeoff;

// --- spec-v338 L.x: Grain drying shrink & net market bushels (`grain-shrink-moisture`) ---
// Moisture shrink from wet to market moisture, dried weight, handling shrink, and
// net market bushels at the crop's test weight. moist_shrink = (Mw-Md)/(100-Md);
// W_dry = W(100-Mw)/(100-Md); W_net = W_dry(1-h/100); bu = W_net/tw.
// dims: in { W_lb: M, M_wet_pct: dimensionless, M_dry_pct: dimensionless, handling: dimensionless, tw_lbbu: M } out: { W_dry_lb: M, W_net_lb: M, bushels: dimensionless, moist_shrink_pct: dimensionless, total_shrink_pct: dimensionless }
export function computeGrainShrinkMoisture({ W_lb = 0, M_wet_pct = 0, M_dry_pct = 0, handling = 0.5, tw_lbbu = 56 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(Number(handling) >= 0 && Number(handling) <= 5)) return { error: "Handling shrink is a percent between 0 and 5 (0.5 is typical)." };
  if (!(Number(M_dry_pct) > 1) || !(Number(M_wet_pct) > 1)) return { error: "Enter both moistures as percents (20 and 15, not 0.20 and 0.15)." };
  const W = Number(W_lb) || 0;
  const Mw = Number(M_wet_pct) || 0;
  const Md = Number(M_dry_pct) || 0;
  const h = Number(handling) || 0;
  const tw = Number(tw_lbbu) || 0;
  if (!(W > 0)) return { error: "Enter a positive gross (wet) weight." };
  if (!(Mw > 0 && Mw < 100)) return { error: "Wet moisture must be above 0 and below 100 percent." };
  if (!(Md >= 0 && Md < 100)) return { error: "Market moisture must be 0 or more and below 100 percent." };
  if (!(Mw > Md)) return { error: "Wet moisture must be above the market moisture (you cannot dry up)." };
  if (!(tw > 0)) return { error: "Enter a positive test weight (lb/bu)." };
  const moist_shrink = (Mw - Md) / (100 - Md);
  const W_dry = W * (100 - Mw) / (100 - Md);
  // Handling loss is a percentage of the ORIGINAL wet weight, added to the water shrink (National
  // Corn Handbook NCH-61: 11.24% water + 0.5% handling = 11.74% total). Until 2026-09-25 it came off
  // the dried weight (11.69% on the same example).
  const W_net = W_dry - W * h / 100;
  const bushels = W_net / tw;
  const total_shrink = (W - W_net) / W * 100;
  return {
    W_dry_lb: W_dry, W_net_lb: W_net, bushels,
    moist_shrink_pct: moist_shrink * 100, total_shrink_pct: total_shrink,
  };
}
export const grainShrinkMoistureExample = { inputs: { W_lb: 10000, M_wet_pct: 20, M_dry_pct: 15, handling: 0.5, tw_lbbu: 56 } };

function renderGrainShrinkMoisture(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Grain drying shrink per the standard moisture-shrink relation used by USDA and land-grant extension: dry weight = wet weight x (100 - wet moisture)/(100 - market moisture), then a handling/invisible shrink deduction; net bushels = net weight / market test weight (56 lb corn, 60 wheat/soybeans). The buyer's contract, moisture discount schedule, and settlement scale govern.";
  const W = makeNumber("Gross wet weight (lb)", "gsm-w", { step: "any", min: "0" });
  const Mw = makeNumber("Wet moisture (%)", "gsm-mw", { step: "any", min: "0", max: "100" });
  const Md = makeNumber("Market moisture (%)", "gsm-md", { step: "any", min: "0", max: "100" });
  const h = makeNumber("Handling shrink (%)", "gsm-h", { step: "any", min: "0" });
  const tw = makeNumber("Test weight (lb/bu; 56 corn, 60 wheat/soy)", "gsm-tw", { step: "any", min: "0" });
  for (const f of [W, Mw, Md, h, tw]) inputRegion.appendChild(f.wrap);
  const oNet = makeOutputLine(outputRegion, "Net market weight", "gsm-out-net");
  const oBu = makeOutputLine(outputRegion, "Net market bushels", "gsm-out-bu");
  const oShrink = makeOutputLine(outputRegion, "Shrink", "gsm-out-shrink");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeGrainShrinkMoisture({
      W_lb: readNum(W.input), M_wet_pct: readNum(Mw.input), M_dry_pct: readNum(Md.input),
      handling: readNum(h.input), tw_lbbu: readNum(tw.input),
    }); stepsFor(outputRegion, inputRegion, ["W_lb", "M_wet_pct", "M_dry_pct", "handling", "tw_lbbu"], r);
    if (r.error) { oNet.textContent = r.error; oBu.textContent = ""; oShrink.textContent = ""; return; }
    oNet.textContent = fmt(r.W_net_lb, 0) + " lb (dried " + fmt(r.W_dry_lb, 0) + " lb)";
    oBu.textContent = fmt(r.bushels, 1) + " bu";
    oShrink.textContent = fmt(r.total_shrink_pct, 2) + "% total (" + fmt(r.moist_shrink_pct, 2) + "% moisture)";
  }, DEBOUNCE_MS);
  attachExampleButton(inputRegion, () => { W.input.value = "10000"; Mw.input.value = "20"; Md.input.value = "15"; h.input.value = "0.5"; tw.input.value = "56"; update(); });
  for (const f of [W.input, Mw.input, Md.input, h.input, tw.input]) f.addEventListener("input", update);
}
AGRICULTURE_RENDERERS["grain-shrink-moisture"] = renderGrainShrinkMoisture;

// --- spec-v339 L.x: Livestock dry-matter intake & as-fed ration (`livestock-dry-matter-intake`) ---
// DMI = BW x intake%; as-fed = DMI / (feed_DM%); herd as-fed = as-fed x head.
// Intake is always figured on a dry-matter basis; wet feeds weigh far more as-fed.
// dims: in { BW_lb: M, intake: dimensionless, feed_DM: dimensionless, head: dimensionless } out: { DMI_lb: M, asfed_lb: M, herd_asfed_lb: M, head: dimensionless }
export function computeLivestockDryMatterIntake({ BW_lb = 0, intake = 0, feed_DM = 0, head = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const BW = Number(BW_lb) || 0;
  const intk = Number(intake) || 0;
  const dm = Number(feed_DM) || 0;
  const hd = head === undefined || head === "" ? 1 : Number(head);
  if (!(BW > 0)) return { error: "Enter a positive body weight." };
  if (!(intk > 0)) return { error: "Enter a positive dry-matter intake percentage." };
  if (!(dm > 0 && dm <= 100)) return { error: "Feed dry matter must be between 0 and 100 percent." };
  // Percents, not fractions: 0.88 dry matter used to return 3,409 lb/day as-fed; 0 head used to read as 1.
  if (dm < 5) return { error: "Enter feed dry matter as a percent (88 for hay), not a fraction." };
  if (intk < 0.3) return { error: "Enter intake as a percent of body weight (2.5), not a fraction." };
  if (!(hd >= 1 && Number.isInteger(hd))) return { error: "Enter a whole number of animals, at least 1." };
  const DMI = BW * intk / 100;
  const asfed = DMI / (dm / 100);
  const herd_asfed = asfed * hd;
  return { DMI_lb: DMI, asfed_lb: asfed, herd_asfed_lb: herd_asfed, head: hd };
}
export const livestockDryMatterIntakeExample = { inputs: { BW_lb: 1200, intake: 2.5, feed_DM: 88, head: 1 } };

function renderLivestockDryMatterIntake(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Dry-matter intake per NRC Nutrient Requirements of Beef Cattle / Dairy Cattle: DMI = body weight x intake (% of BW on a dry-matter basis); as-fed = DMI / feed dry-matter fraction. Feed dry matter runs about 88% for dry hay and 30-40% for corn silage. A ration balancer and a nutritionist govern the actual diet.";
  const BW = makeNumber("Body weight (lb)", "ldm-bw", { step: "any", min: "0" });
  const intake = makeNumber("Dry-matter intake (% of body weight)", "ldm-in", { step: "any", min: "0" });
  const dm = makeNumber("Feed dry matter (%; 88 hay, 35 silage)", "ldm-dm", { step: "any", min: "0", max: "100" });
  const head = makeNumber("Number of animals", "ldm-head", { step: "1", min: "0", value: "1" });
  head.input.value = "1";
  for (const f of [BW, intake, dm, head]) inputRegion.appendChild(f.wrap);
  const oDMI = makeOutputLine(outputRegion, "Dry-matter intake", "ldm-out-dmi");
  const oAF = makeOutputLine(outputRegion, "As-fed intake", "ldm-out-af");
  const oHerd = makeOutputLine(outputRegion, "Herd as-fed", "ldm-out-herd");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeLivestockDryMatterIntake({
      BW_lb: readNum(BW.input), intake: readNum(intake.input), feed_DM: readNum(dm.input), head: readNum(head.input),
    }); stepsFor(outputRegion, inputRegion, ["BW_lb", "intake", "feed_DM", "head"], r);
    if (r.error) { oDMI.textContent = r.error; oAF.textContent = ""; oHerd.textContent = ""; return; }
    oDMI.textContent = fmt(r.DMI_lb, 1) + " lb/day dry matter";
    oAF.textContent = fmt(r.asfed_lb, 1) + " lb/day as-fed (bunk weight)";
    oHerd.textContent = r.head > 1 ? fmt(r.herd_asfed_lb, 0) + " lb/day for " + r.head + " head" : "(enter head count > 1 for herd total)";
  }, DEBOUNCE_MS);
  attachExampleButton(inputRegion, () => { BW.input.value = "1200"; intake.input.value = "2.5"; dm.input.value = "88"; head.input.value = "1"; update(); });
  for (const f of [BW.input, intake.input, dm.input, head.input]) f.addEventListener("input", update);
}
AGRICULTURE_RENDERERS["livestock-dry-matter-intake"] = renderLivestockDryMatterIntake;

// --- spec-v340 L.x: Nutrient-based manure application rate (`manure-application-rate`) ---
// available_per_unit = total_nutr x availability%; rate = crop_need / available_per_unit
// (ton/acre for solid, 1,000 gal/acre for liquid). Closes: rate x available = crop_need.
// dims: in { crop_need: dimensionless, total_nutr: dimensionless, availability: dimensionless } out: { available_per_unit: dimensionless, rate: dimensionless, applied_nutrient: dimensionless }
export function computeManureApplicationRate({ crop_need = 0, total_nutr = 0, availability = 0, form = "solid" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(availability) > 0 && Number(availability) <= 1) return { error: "Enter availability as a percent (50 for 50%), not a fraction." };
  if (form !== "solid" && form !== "liquid") return { error: "Form must be solid or liquid." };
  const need = Number(crop_need) || 0;
  const total = Number(total_nutr) || 0;
  const avail = Number(availability) || 0;
  if (!(need > 0)) return { error: "Enter a positive crop nutrient requirement (lb/acre)." };
  if (!(total > 0)) return { error: "Enter a positive total nutrient in the manure." };
  if (!(avail > 0 && avail <= 100)) return { error: "Availability must be between 0 and 100 percent." };
  const available_per_unit = total * avail / 100;
  const rate = need / available_per_unit;
  const applied_nutrient = rate * available_per_unit;
  return { available_per_unit, rate, applied_nutrient, form };
}
export const manureApplicationRateExample = { inputs: { crop_need: 150, total_nutr: 10, availability: 50, form: "solid" } };

function renderManureApplicationRate(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Nutrient-based manure rate per USDA NRCS Code 590 (Nutrient Management) and land-grant manure-management guidance: available nutrient per unit = total nutrient x first-year availability; application rate = crop requirement / available per unit. Solid manure is ton/acre, liquid is 1,000 gal/acre. The rate is set by the most limiting of N or P2O5 under the farm's nutrient-management plan; a manure test and the plan govern.";
  const need = makeNumber("Crop nutrient need (lb/acre, N or P2O5)", "mar-need", { step: "any", min: "0" });
  const form = makeSelect("Manure form", "mar-form", [
    { value: "solid", label: "Solid (lb/ton -> ton/acre)", selected: true },
    { value: "liquid", label: "Liquid (lb/1,000 gal -> 1,000 gal/acre)" },
  ]);
  const total = makeNumber("Total nutrient (lb/ton or lb/1,000 gal)", "mar-total", { step: "any", min: "0" });
  const avail = makeNumber("First-year availability (%)", "mar-avail", { step: "any", min: "0", max: "100" });
  for (const f of [need, form, total, avail]) inputRegion.appendChild(f.wrap);
  const oAvail = makeOutputLine(outputRegion, "Available nutrient per unit", "mar-out-avail");
  const oRate = makeOutputLine(outputRegion, "Application rate", "mar-out-rate");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeManureApplicationRate({
      crop_need: readNum(need.input), total_nutr: readNum(total.input),
      availability: readNum(avail.input), form: form.select.value,
    }); stepsFor(outputRegion, inputRegion, ["crop_need", "total_nutr", "availability", "form"], r);
    if (r.error) { oAvail.textContent = r.error; oRate.textContent = ""; return; }
    const solid = r.form === "solid";
    oAvail.textContent = fmt(r.available_per_unit, 2) + (solid ? " lb/ton available" : " lb/1,000 gal available");
    oRate.textContent = solid
      ? fmt(r.rate, 1) + " ton/acre"
      : fmt(r.rate, 2) + " (x1,000 gal) = " + fmt(r.rate * 1000, 0) + " gal/acre";
  }, DEBOUNCE_MS);
  attachExampleButton(inputRegion, () => { need.input.value = "150"; form.select.value = "solid"; total.input.value = "10"; avail.input.value = "50"; update(); });
  for (const f of [need.input, total.input, avail.input]) f.addEventListener("input", update);
  form.select.addEventListener("change", update);
}
AGRICULTURE_RENDERERS["manure-application-rate"] = renderManureApplicationRate;

// spec-v1859: agricultural production and farm-input calculators moved to calc-farmproduction.js.
