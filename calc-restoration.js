// Group D: Water Damage and Mold Restoration calculators (32 through 39).
//
// Water classes/categories, drying times, mold conditions, and PPE selection
// reference IICRC S500 by name only; the standard text is not reproduced.

import { psychrometric, F_to_C } from "./pure-math.js";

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


// --- Utility 32: Psychrometric Calculator ---

// dims: in { temperature_F: T, RH_percent: dimensionless, atmospheric_pressure_hPa: M L^-1 T^-2 }
//        out: { dew_point_F: T, GPP: dimensionless, vapor_pressure_hPa: M L^-1 T^-2, saturation_pressure_hPa: M L^-1 T^-2, specific_humidity_kg_kg: dimensionless }
// (Temperature inputs / outputs carry the §7.1 base-token `T`;
//  pressure surfaces as `M L^-1 T^-2` (one pascal = kg m^-1 s^-2).
//  Grains-per-pound is a dimensionless mass-fraction (7000 grains
//  per pound divides out). RH and specific humidity are dimensionless.)
export function computePsychrometric({ temperature_F, RH_percent, atmospheric_pressure_hPa = 1013.25 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if ([temperature_F, RH_percent].some((x) => x === null || x === undefined || x === "" || !Number.isFinite(Number(x)))) return { error: "Enter the dry-bulb temperature (F) and the relative humidity (%)." };
  if (!(Number(RH_percent) >= 0 && Number(RH_percent) <= 100)) return { error: "Relative humidity is between 0 and 100%." };
  if (!(Number(atmospheric_pressure_hPa) > 300)) return { error: "Atmospheric pressure must be a real station pressure (hPa)." };
  if (Number(temperature_F) >= 200) return { error: "Above about 200 F the vapor pressure approaches atmospheric and this relation does not apply." };
  const T_C = F_to_C(temperature_F);
  const r = psychrometric({ T_C, RH_percent, P_hPa: atmospheric_pressure_hPa });
  return {
    dew_point_F: Number.isFinite(r.dewPoint_C) ? r.dewPoint_C * 9 / 5 + 32 : null,
    GPP: r.GPP,
    vapor_pressure_hPa: r.e_hPa,
    saturation_pressure_hPa: r.e_s_hPa,
    specific_humidity_kg_kg: r.W_kg_kg,
  };
}

export const psychrometricExample = {
  inputs: { temperature_F: 75, RH_percent: 50 },
  expectedRange: { GPP: { min: 55, max: 75 }, dew_point_F: { min: 50, max: 60 } },
};

// --- Utility 33: Drying Goal ---
//
// Target indoor GPP based on outdoor conditions. The standard restoration
// rule is to dry the structure to a GPP at least 5 to 10 grains below the
// outdoor GPP so moisture moves out of materials when ventilated.

// dims: in { outdoor_temperature_F: T, outdoor_RH_percent: dimensionless, indoor_temperature_F: T, margin_GPP: dimensionless }
//        out: { outdoor_GPP: dimensionless, target_indoor_GPP: dimensionless, target_indoor_RH_percent: dimensionless }
// (Restoration rule of thumb: target indoor GPP at least 5-10
//  grains below outdoor. GPP is a dimensionless mass-fraction
//  (grains-per-pound); temperatures carry `T`; RH and margin are
//  dimensionless percentages / counts.)
export function computeDryingGoal({ outdoor_temperature_F, outdoor_RH_percent, indoor_temperature_F = 70, margin_GPP = 10 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const out = computePsychrometric({ temperature_F: outdoor_temperature_F, RH_percent: outdoor_RH_percent });
  if (out.error) return { error: out.error };
  const target_GPP = Math.max(0, out.GPP - margin_GPP);
  // Convert target GPP back into an indoor RH at indoor temperature.
  // RH = e / e_s. e from W = 0.622 * e / (P - e); GPP = W * 7000 -> W = GPP/7000.
  const W = target_GPP / 7000;
  const P = 1013.25;
  const e = (W * P) / (0.622 + W);
  // saturation at indoor temp
  const T_C = F_to_C(indoor_temperature_F);
  const e_s = 6.1094 * Math.exp((17.625 * T_C) / (T_C + 243.04));
  const indoor_RH_percent = (e / e_s) * 100;
  return {
    outdoor_GPP: out.GPP,
    target_indoor_GPP: target_GPP,
    target_indoor_RH_percent: Math.max(0, Math.min(100, indoor_RH_percent)),
  };
}

export const dryingGoalExample = {
  inputs: { outdoor_temperature_F: 80, outdoor_RH_percent: 70, indoor_temperature_F: 72, margin_GPP: 10 },
};

// --- Utility 34: Dehumidifier Sizing ---
//
// Two methods. AHAM (rated at 80 F / 60 percent RH) and a field method that
// accounts for the actual load class. Returns capacity in pints per day.

// IICRC S500 initial dehumidification factor chart, low-grain refrigerant:
// AHAM pints/day = ft^3 / factor, factors 100 / 50 / 40 / 40 for Classes
// 1-4 (IICRC's metric chart prints 6 / 3 / 2.4 / 2.4 m^3 per L/day; converted
// with 35.3147 ft^3/m^3 and 2.11338 pt/L). The chart factor already sizes for
// the job. Until 2026-09-18 this used 0.025-0.080 pt per ft^3 and then a
// further unsourced 1.55 "field" multiplier: 372 pt/day where IICRC gives 120.
const IICRC_LGR_FT3_PER_PINT_BY_CLASS = { "1": 100, "2": 50, "3": 40, "4": 40 };

// dims: in { room_cubic_feet: L^3, water_class: dimensionless, expected_pints_per_day: L^3 T^-1 }
//        out: { aham_pints_per_day: L^3 T^-1, field_pints_per_day: L^3 T^-1, expected_pints_per_day: L^3 T^-1, recommendation: L^3 T^-1, operational_guidance: dimensionless }
// (Room volume is `L^3`; IICRC water-class token is categorical.
//  Pints-per-day is volume-per-time `L^3 T^-1`. The AHAM 80F/60%RH
//  rating and the 1.55x field-method factor are dimensionless
//  multipliers; the operational-guidance string is categorical.)
export function computeDehumidifierSize({ room_cubic_feet, water_class = "2", expected_pints_per_day = null }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(Number(room_cubic_feet) > 0)) return { error: "Enter the room volume (cubic feet)." };
  if (!["1", "2", "3", "4"].includes(String(water_class))) return { error: "Water class must be 1, 2, 3 or 4." };
  // Every threshold below is `>=`, so a negative volume clears none of them and
  // the tile recommends the SMALLEST equipment: measured 2026-09-10,
  // `room_cubic_feet = -6000` moved this tile's own example from "stage
  // two-or-more large LGRs" to "one small portable LGR". Under-drying a
  // structure is the failure this tile exists to prevent.
  if (Number(room_cubic_feet) < 0) return { error: "Room volume cannot be negative (cubic feet)." };
  const factor = IICRC_LGR_FT3_PER_PINT_BY_CLASS[String(water_class)];
  const aham = factor ? room_cubic_feet / factor : null;
  // The IICRC chart is already the field recommendation in AHAM pints; the
  // field figure is kept as an output key and now equals it.
  const field = aham;
  // v8 §C.6: operational guidance based on the field-method recommendation.
  // Sizing thresholds mirror commercial LGR / dessicant unit ratings.
  let operational_guidance = null;
  if (field !== null) {
    if (field <= 75)        operational_guidance = "one small portable LGR (~ 75 PPD AHAM) is sufficient";
    else if (field <= 130)  operational_guidance = "one mid-range LGR (~ 130 PPD AHAM) sufficient; consider two smaller units for redundancy";
    else if (field <= 250)  operational_guidance = "one large LGR (~ 250 PPD AHAM) or two mid-range units; redundancy preferred for Class 3 / Cat 3";
    else                    operational_guidance = "stage two-or-more large LGRs OR a single dessicant unit; verify air-balance";
  }
  return {
    aham_pints_per_day: aham,
    field_pints_per_day: field,
    expected_pints_per_day,
    recommendation: field ?? expected_pints_per_day,
    operational_guidance,
  };
}

export const dehumidifierExample = {
  // IICRC S500 LGR factor chart: 6000 ft^3 Class 2 / 50 = 120 pints/day AHAM.
  inputs: { room_cubic_feet: 6000, water_class: "2" },
  expectedRange: { aham_pints_per_day: { min: 119, max: 121 } },
};

// --- Utility 35: Air Mover Placement ---
//
// IICRC Airmover and Gallons Calculation Worksheet (US imperial, rev.
// 7.1.22): one per affected room, plus one per 50-70 ft^2 of wet floor
// (lower walls to 2 ft included), plus one per 100-150 ft^2 of wet wall and
// ceiling above 2 ft, plus one per wall inset / offset over 18 in. Each
// fraction rounds up. The worksheet does not vary by water class. Until
// 2026-09-24 this used one per 150 / 100 / 75 / 50 ft^2 by class, which put
// the 600 ft^2 Class 2 example at 6 units against the worksheet's 10-13.

// dims: in { affected_area_ft2: L^2, water_class: dimensionless, rooms: dimensionless, wall_ceiling_ft2: L^2, insets: dimensionless }
//        out: { air_mover_count: dimensionless, air_mover_count_high: dimensionless, water_class: dimensionless, total_cfm: L^3 T^-1, cfm_per_ft2: L T^-1, placement_pattern: dimensionless, placement_note: dimensionless, rooms: dimensionless, wall_ceiling_ft2: L^2, insets: dimensionless }
// (Floor and wall/ceiling areas are `L^2`. CFM is volume-per-time
//  `L^3 T^-1`; CFM per ft^2 collapses to a surface-velocity `L T^-1`.
//  Counts, the class token and the placement pattern are dimensionless.)
export function computeAirMovers({ affected_area_ft2, water_class = "2", rooms = 1, wall_ceiling_ft2 = 0, insets = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!["1", "2", "3", "4"].includes(String(water_class))) return { error: "Unknown water class." };
  // A negative area yields a negative count, which then reads as the smallest
  // placement pattern: measured 2026-09-10, `affected_area_ft2 = -600` moved
  // this tile's own example from "corners + perimeter" to "corners".
  if (Number(affected_area_ft2) < 0) return { error: "Affected area cannot be negative (ft2)." };
  const wc = Number(wall_ceiling_ft2) || 0;
  const nRooms = Number(rooms);
  const nInsets = Number(insets) || 0;
  if (wc < 0) return { error: "Wet wall and ceiling area cannot be negative (ft2)." };
  if (!(nRooms >= 1) || !Number.isInteger(nRooms)) return { error: "Affected rooms must be a whole number, at least 1." };
  if (nInsets < 0 || !Number.isInteger(nInsets)) return { error: "Insets and offsets must be a whole number, 0 or more." };
  const floor = Number(affected_area_ft2) || 0;
  const count = nRooms + Math.ceil(floor / 70 - 1e-9) + Math.ceil(wc / 150 - 1e-9) + nInsets;
  const count_high = nRooms + Math.ceil(floor / 50 - 1e-9) + Math.ceil(wc / 100 - 1e-9) + nInsets;
  // Typical air mover ~ 2500 CFM at low setting. Coverage in CFM/ft^2.
  const cfm_per_unit = 2500;
  const total_cfm = count * cfm_per_unit;
  const cfm_per_ft2 = floor > 0 ? total_cfm / floor : 0;
  // v8 §C.6: placement pattern guidance per IICRC S500 §12 typical.
  // 1-3 units → corner placement (45° vortex). 4-6 → corners + perimeter.
  // 7+ → continuous perimeter spaced at 10-16 linear ft.
  let placement_pattern, placement_note;
  if (count <= 3) {
    placement_pattern = "corners";
    placement_note = "Place each unit in a corner aimed across the wall at a 45° angle. Creates a circulating vortex over the affected floor.";
  } else if (count <= 6) {
    placement_pattern = "corners + perimeter";
    placement_note = "Start with corner placement; add units along the perimeter at 10-16 linear ft spacing. Aim each unit so the airflow rotates in the same direction.";
  } else {
    placement_pattern = "continuous perimeter";
    placement_note = "Space units along the perimeter at 10-16 linear ft. Aim to maintain a single direction of airflow rotation. Verify coverage at the chamber corners.";
  }
  return {
    air_mover_count: count, air_mover_count_high: count_high, water_class: String(water_class),
    rooms: nRooms, wall_ceiling_ft2: wc, insets: nInsets, total_cfm, cfm_per_ft2,
    placement_pattern, placement_note,
  };
}

export const airMoversExample = {
  // IICRC worksheet: 1 room + ceil(600/70) = 10 (low); 1 + 600/50 = 13 (high).
  inputs: { affected_area_ft2: 600, water_class: "2", rooms: 1, wall_ceiling_ft2: 0, insets: 0 },
  expected: { air_mover_count: 10 },
};

// --- Utility 36: Class and Category of Water Loss Reference ---

export const WATER_CATEGORIES = [
  { id: "1", name: "Category 1", summary: "Water from a sanitary source. Generally clean. Time and contact may shift to category 2 or 3." },
  { id: "2", name: "Category 2", summary: "Significantly contaminated water that could cause discomfort or sickness if consumed." },
  { id: "3", name: "Category 3", summary: "Grossly contaminated water. May contain pathogens, sewage, or harmful chemicals." },
];

export const WATER_CLASSES = [
  { id: "1", name: "Class 1", summary: "Least amount of water absorption and evaporation load: less than about 5% of the combined floor, wall and ceiling surface in the area is wet." },
  { id: "2", name: "Class 2", summary: "Significant water absorption and evaporation load: about 5 to 40% of the combined floor, wall and ceiling surface is wet." },
  { id: "3", name: "Class 3", summary: "Greatest water absorption and evaporation load: more than about 40% of the combined floor, wall and ceiling surface is wet." },
  { id: "4", name: "Class 4", summary: "Specialty drying situations. Materials with low porosity holding bound water (hardwood, plaster, masonry)." },
];

// dims: in { args: dimensionless } out: { categories: dimensionless, classes: dimensionless }
// (Pure categorical IICRC S500 water-category and water-class
//  reference lookup.)
export function computeWaterReference() {
  return { categories: WATER_CATEGORIES, classes: WATER_CLASSES };
}

// --- Utility 37: Material Drying Times Reference ---

export const DRYING_TIMES = {
  drywall: { typical_days: "2-4", notes: "Faster with airflow. Saturated drywall is often replaced." },
  carpet_padding: { typical_days: "1-2", notes: "Padding usually replaced; carpet face dries faster than back." },
  hardwood_floor: { typical_days: "5-10+", notes: "Bound water dries slowly; specialty drying is often required." },
  plaster: { typical_days: "5-14", notes: "Low porosity; drying time depends on thickness and lath." },
  concrete_slab: { typical_days: "varies", notes: "Bound moisture can persist for weeks; measure with a calibrated meter." },
  framing_lumber: { typical_days: "3-7", notes: "Target moisture content below 16 percent for common framing." },
};

// dims: in { material: dimensionless } out: { material: dimensionless, typical_days: dimensionless, notes: dimensionless }
// (Pure categorical material-drying-time reference lookup; typical
//  days values are reference text spans, not measured quantities.)
export function computeDryingTime({ material }) {
  const m = DRYING_TIMES[material];
  if (!m) return { error: "Unknown material." };
  return { material, typical_days: m.typical_days, notes: m.notes };
}

// --- Utility 38: Mold Growth Conditions ---

// dims: in { rh_percent: dimensionless, temperature_F: T, hours_elevated: T }
//        out: { risk: dimensionless, threshold_rh_growth_percent: dimensionless, threshold_rh_high_percent: dimensionless, minimum_growth_temperature_F: T, typical_germination_hours: T, notes: dimensionless }
// (RH percent and risk-band token are dimensionless; temperatures
//  and the germination-hours interval carry the §7.1 base-token `T`.)
export function computeMoldRisk({ rh_percent, temperature_F, hours_elevated }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Out-of-range values passed silently until 2026-11-15 (the page box already bounds them).
  { const x = arguments[0]?.rh_percent; if (x != null && x !== "" && (Number(x) < 0 || Number(x) > 100)) return { error: "Relative humidity must be from 0 to 100%." }; }
  // Both thresholds below are `>=`, so a NEGATIVE humidity or duration clears
  // neither and the tile reports "low" -- a reassurance derived from an
  // impossible reading. Measured 2026-09-10: `rh_percent = -81` took this
  // tile's own example from "high" to "low". Temperature is deliberately not
  // guarded: it is the one input here that is legitimately negative. `< 0`
  // rather than `>= 0` so a blank field behaves exactly as it did.
  if (Number(rh_percent) < 0 || Number(hours_elevated) < 0) {
    return { error: "Relative humidity and hours at elevated RH cannot be negative." };
  }
  let risk = "low";
  if (rh_percent >= 70 && hours_elevated >= 24) risk = "high";
  else if (rh_percent >= 60 && hours_elevated >= 48) risk = "moderate";
  if (temperature_F < 40 || temperature_F > 100) risk = "low (out of typical growth range)";
  return {
    risk,
    threshold_rh_growth_percent: 60,
    threshold_rh_high_percent: 70,
    minimum_growth_temperature_F: 40,
    typical_germination_hours: 24,
    notes: "Risk increases with sustained elevated RH on a food source. Reduce moisture below 60 percent RH to inhibit growth.",
  };
}

export const moldExample = {
  // The publisher-verified case the tile page prints (EPA / IICRC S520-2024):
  // 80% RH for 60 elevated hours -> high risk.
  inputs: { rh_percent: 80, temperature_F: 75, hours_elevated: 60 },
  expected: { risk: "high" },
};

// --- Utility 39: PPE Selection ---

export const PPE_RECOMMENDATIONS = {
  "1": { ppe: "Nitrile gloves, safety glasses, work clothing. N95 if visibly dusty work.", notes: "Category 1 work is similar to general construction PPE." },
  "2": { ppe: "Nitrile gloves, splash-resistant goggles, N95 respirator, fluid-resistant outer garment.", notes: "Avoid skin contact and dust exposure." },
  "3": { ppe: "Full-face P100 respirator (or PAPR), nitrile gloves under chemical-resistant outer gloves, fluid-impervious suit, rubber boots, splash-resistant goggles.", notes: "Sewage and biohazard. Decontaminate and discard outer garments per facility policy." },
};

// dims: in { category: dimensionless } out: { category: dimensionless, ppe: dimensionless, notes: dimensionless }
// (Pure categorical PPE-by-water-category lookup.)
export function computePPE({ category }) {
  const e = PPE_RECOMMENDATIONS[String(category)];
  if (!e) return { error: "Unknown category. Use 1, 2, or 3." };
  return { category, ppe: e.ppe, notes: e.notes };
}

// --- Renderers ---

import { aFig,
  DEBOUNCE_MS, debounce, makeNumber, makeTextarea, makeSelect, makeCheckbox,
  makeOutputLine, attachExampleButton, fmt,
  makeStepsPanel,
  stepsFor,
} from "./ui-fields.js";

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderPsychrometric(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: August-Roche-Magnus saturation vapor pressure approximation; standard psychrometric definitions.";
  const T = makeNumber("Temperature (°F)", "py-t", { step: "any" });
  const RH = makeNumber("Relative humidity (percent)", "py-rh", { step: "any", min: "0", max: "100" });
  // v593: US-facing in Hg field, converted at this boundary into the hPa-native
  // compute (29.92 in Hg = 1013.21 hPa; 1 in Hg = 33.8638866667 hPa).
  const P = makeNumber("Atmospheric pressure (in Hg)", "py-p", { step: "any", min: "23.6", max: "35.5", value: "29.92" });
  P.input.value = "29.92";
  for (const f of [T, RH, P]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { T.input.value = "75"; RH.input.value = "50"; P.input.value = "29.92"; update(); });
  const oDP = makeOutputLine(outputRegion, "Dew point", "py-out-dp");
  const oGP = makeOutputLine(outputRegion, "Grains per pound", "py-out-gp");
  const oVP = makeOutputLine(outputRegion, "Vapor pressure", "py-out-vp");
  const update = debounce(() => {
    const r = computePsychrometric({ temperature_F: T.input.value === "" ? null : Number(T.input.value), RH_percent: RH.input.value === "" ? null : Number(RH.input.value), atmospheric_pressure_hPa: (Number(P.input.value) || 29.92) * 33.8638866667 }); stepsFor(outputRegion, inputRegion, ["temperature_F", "RH_percent", "atmospheric_pressure_hPa"], r);
    if (r.error) { oDP.textContent = r.error; oGP.textContent = "-"; oVP.textContent = "-"; return; }
    oDP.textContent = fmt(r.dew_point_F, 1) + " F";
    oGP.textContent = fmt(r.GPP, 1);
    oVP.textContent = fmt(r.vapor_pressure_hPa / 33.8638866667, 3) + " in Hg (" + fmt(r.vapor_pressure_hPa, 2) + " hPa)";
  }, DEBOUNCE_MS);
  for (const el of [T.input, RH.input, P.input]) el.addEventListener("input", update);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderDryingGoal(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Standard restoration rule of thumb. Target indoor GPP at least 5 to 10 grains below outdoor GPP for effective drying.";
  const oT = makeNumber("Outdoor temperature (°F)", "dg-ot", { step: "any" });
  const oR = makeNumber("Outdoor RH (percent)", "dg-or", { step: "any", min: "0", max: "100" });
  const iT = makeNumber("Indoor temperature (°F)", "dg-it", { step: "any", value: "72" });
  iT.input.value = "72";
  const m = makeNumber("Margin (GPP below outdoor)", "dg-m", { step: "any", min: "0", value: "10" });
  m.input.value = "10";
  for (const f of [oT, oR, iT, m]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { oT.input.value = "80"; oR.input.value = "70"; iT.input.value = "72"; m.input.value = "10"; update(); });
  const ogpp = makeOutputLine(outputRegion, "Outdoor GPP", "dg-out-ogpp");
  const tgpp = makeOutputLine(outputRegion, "Target indoor GPP", "dg-out-tgpp");
  const trh = makeOutputLine(outputRegion, "Target indoor RH", "dg-out-trh");
  const update = debounce(() => {
    const r = computeDryingGoal({
      outdoor_temperature_F: oT.input.value === "" ? null : Number(oT.input.value),
      outdoor_RH_percent: oR.input.value === "" ? null : Number(oR.input.value),
      // A blank indoor box takes the compute's own default; a typed 0 is no longer replaced by it.
      indoor_temperature_F: iT.input.value === "" ? undefined : Number(iT.input.value),
      margin_GPP: m.input.value === "" ? 10 : Number(m.input.value),
    }); stepsFor(outputRegion, inputRegion, ["outdoor_temperature_F", "outdoor_RH_percent", "indoor_temperature_F", "margin_GPP"], r);
    if (r.error) { ogpp.textContent = r.error; tgpp.textContent = "-"; trh.textContent = "-"; return; }
    ogpp.textContent = fmt(r.outdoor_GPP, 1);
    tgpp.textContent = fmt(r.target_indoor_GPP, 1);
    trh.textContent = fmt(r.target_indoor_RH_percent, 1) + " %";
  }, DEBOUNCE_MS);
  for (const el of [oT.input, oR.input, iT.input, m.input]) el.addEventListener("input", update);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderDehumidifier(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IICRC S500 LGR sizing chart (AHAM pints/day = ft³ / 100, 50, 40, 40 for Classes 1-4), rated at the AHAM 80 F / 60 percent RH condition; the chart figure is already the field recommendation.";
  const v = makeNumber("Room volume (ft³)", "dh-v", { step: "any", min: "0" });
  const c = makeSelect("Water class", "dh-c", [
    { value: "1", label: "Class 1" }, { value: "2", label: "Class 2", selected: true }, { value: "3", label: "Class 3" }, { value: "4", label: "Class 4" },
  ]);
  for (const f of [v, c]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { v.input.value = "6000"; c.select.value = "2"; update(); });
  const oA = makeOutputLine(outputRegion, "AHAM pints/day", "dh-out-a");
  const oF = makeOutputLine(outputRegion, "Field pints/day", "dh-out-f");
  // v8 §C.6: operational guidance ("one large LGR or two mid-range for redundancy") row.
  const oG = makeOutputLine(outputRegion, "Operational guidance", "dh-out-g");
  const update = debounce(() => {
    const r = computeDehumidifierSize({ room_cubic_feet: Number(v.input.value) || 0, water_class: c.select.value }); stepsFor(outputRegion, inputRegion, ["room_cubic_feet", "water_class"], r);
    if (r.error) { oA.textContent = r.error; oF.textContent = "-"; oG.textContent = "-"; return; }
    oA.textContent = fmt(r.aham_pints_per_day, 1);
    oF.textContent = fmt(r.field_pints_per_day, 1);
    oG.textContent = r.operational_guidance ?? "-";
  }, DEBOUNCE_MS);
  for (const el of [v.input, c.select]) el.addEventListener("input", update);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderAirMovers(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IICRC Airmover and Gallons Calculation Worksheet (rev. 7.1.22), which accompanies IICRC S500: one per affected room, one per 50-70 ft^2 of wet floor, one per 100-150 ft^2 of wet wall and ceiling above 2 ft, and one per wall inset or offset over 18 in, each rounded up. The count does not vary by water class.";
  const a = makeNumber("Wet floor area (ft²)", "am-a", { step: "any", min: "0" });
  const rm = makeNumber("Affected rooms", "am-rooms", { step: "1", min: "1", value: "1" });
  const wcf = makeNumber("Wet wall and ceiling above 2 ft (ft²)", "am-wc", { step: "any", min: "0", value: "0" });
  const ins = makeNumber("Wall insets and offsets over 18 in", "am-ins", { step: "1", min: "0", value: "0" });
  const c = makeSelect("Water class", "am-c", [
    { value: "1", label: "Class 1" }, { value: "2", label: "Class 2", selected: true }, { value: "3", label: "Class 3" }, { value: "4", label: "Class 4" },
  ]);
  for (const f of [a, rm, wcf, ins, c]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { a.input.value = "600"; rm.input.value = "1"; wcf.input.value = "0"; ins.input.value = "0"; c.select.value = "2"; update(); });
  const oC = makeOutputLine(outputRegion, "Air mover count", "am-out-c");
  const oCFM = makeOutputLine(outputRegion, "Total CFM", "am-out-cfm");
  // v8 §C.6: placement-pattern + placement-note rows per IICRC S500 §12 typical.
  const oP = makeOutputLine(outputRegion, "Placement pattern", "am-out-p");
  const oN = makeOutputLine(outputRegion, "Placement note", "am-out-n");
  const update = debounce(() => {
    const r = computeAirMovers({ affected_area_ft2: Number(a.input.value) || 0, rooms: rm.input.value === "" ? 1 : Number(rm.input.value), wall_ceiling_ft2: Number(wcf.input.value) || 0, insets: Number(ins.input.value) || 0, water_class: c.select.value }); stepsFor(outputRegion, inputRegion, ["affected_area_ft2", "rooms", "wall_ceiling_ft2", "insets", "water_class"], r);
    if (r.error) { oC.textContent = r.error; oCFM.textContent = "-"; oP.textContent = "-"; oN.textContent = "-"; return; }
    oC.textContent = String(r.air_mover_count) + " to " + String(r.air_mover_count_high) + " (IICRC low and high range)";
    oCFM.textContent = fmt(r.total_cfm, 0) + " CFM";
    oP.textContent = r.placement_pattern;
    oN.textContent = r.placement_note;
  }, DEBOUNCE_MS);
  for (const el of [a.input, rm.input, wcf.input, ins.input, c.select]) el.addEventListener("input", update);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderWaterClasses(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Original plain-English summaries by the project author. References IICRC S500 by name; the standard text is not reproduced.";
  const r = computeWaterReference(); stepsFor(outputRegion, inputRegion, null, r);
  const sec1 = document.createElement("section");
  const h1 = document.createElement("h2"); h1.textContent = "Categories"; sec1.appendChild(h1);
  const dl1 = document.createElement("dl");
  for (const c of r.categories) {
    const dt = document.createElement("dt"); dt.textContent = c.name; dl1.appendChild(dt);
    const dd = document.createElement("dd"); dd.textContent = c.summary; dl1.appendChild(dd);
  }
  sec1.appendChild(dl1); outputRegion.appendChild(sec1);
  const sec2 = document.createElement("section");
  const h2 = document.createElement("h2"); h2.textContent = "Classes"; sec2.appendChild(h2);
  const dl2 = document.createElement("dl");
  for (const c of r.classes) {
    const dt = document.createElement("dt"); dt.textContent = c.name; dl2.appendChild(dt);
    const dd = document.createElement("dd"); dd.textContent = c.summary; dl2.appendChild(dd);
  }
  sec2.appendChild(dl2); outputRegion.appendChild(sec2);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderDryingTimes(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Original plain-English notes on typical drying behavior of common building materials.";
  const m = makeSelect("Material", "dt-m", Object.keys(DRYING_TIMES).map((k) => ({ value: k, label: k.replace(/_/g, " ") })));
  inputRegion.appendChild(m.wrap);
  attachExampleButton(inputRegion, () => { m.select.value = "drywall"; update(); });
  const oD = makeOutputLine(outputRegion, "Typical drying", "dt-out-d");
  const oN = makeOutputLine(outputRegion, "Notes", "dt-out-n");
  const update = debounce(() => {
    const r = computeDryingTime({ material: m.select.value }); stepsFor(outputRegion, inputRegion, ["material"], r);
    if (r.error) { oD.textContent = r.error; oN.textContent = "-"; return; }
    oD.textContent = r.typical_days + " " + (r.typical_days === 1 ? "day" : "days"); oN.textContent = r.notes;
  }, DEBOUNCE_MS);
  m.select.addEventListener("input", update);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderMold(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Public mold-growth research literature summarized in original plain English. Risk increases with sustained elevated RH on a food source.";
  const rh = makeNumber("Relative humidity (percent)", "mr-rh", { step: "any", min: "0", max: "100" });
  const T = makeNumber("Temperature (°F)", "mr-t", { step: "any" });
  const h = makeNumber("Hours of elevated humidity (hr)", "mr-h", { step: "any", min: "0" });
  for (const f of [rh, T, h]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { rh.input.value = "80"; T.input.value = "75"; h.input.value = "60"; update(); });
  const oR = makeOutputLine(outputRegion, "Risk", "mr-out");
  const update = debounce(() => {
    const r = computeMoldRisk({ rh_percent: Number(rh.input.value) || 0, temperature_F: Number(T.input.value) || 0, hours_elevated: Number(h.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["rh_percent", "temperature_F", "hours_elevated"], r);
    if (r.error) { oR.textContent = r.error;  return; }
    oR.textContent = r.risk;
  }, DEBOUNCE_MS);
  for (const el of [rh.input, T.input, h.input]) el.addEventListener("input", update);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderPPE(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Typical PPE selection per OSHA general duty considerations and IICRC S500 (referenced, not reproduced).";
  const c = makeSelect("Water category", "ppe-c", [
    { value: "1", label: "Category 1" }, { value: "2", label: "Category 2", selected: true }, { value: "3", label: "Category 3" },
  ]);
  inputRegion.appendChild(c.wrap);
  attachExampleButton(inputRegion, () => { c.select.value = "1"; update(); });
  const oP = makeOutputLine(outputRegion, "Recommended PPE", "ppe-out-p");
  const oN = makeOutputLine(outputRegion, "Notes", "ppe-out-n");
  const update = debounce(() => {
    const r = computePPE({ category: c.select.value }); stepsFor(outputRegion, inputRegion, ["category"], r);
    if (r.error) { oP.textContent = r.error; oN.textContent = "-"; return; }
    oP.textContent = r.ppe; oN.textContent = r.notes;
  }, DEBOUNCE_MS);
  c.select.addEventListener("input", update);
}

// =====================================================================
// v2 utilities (86-89): spec-v2.md section 2 Group D extensions.
// =====================================================================

// --- Utility 86: Standing Water Volume ---
//
// gallons = area_ft2 * depth_in / 12 * 7.48052
// (1 ft^3 = 7.48052 gal)

// dims: in { area_ft2: L^2, depth_in: L }
//        out: { gallons: L^3, cubic_feet: L^3, pounds: M }
// (Area `L^2` * depth `L` = volume `L^3`; the 7.48052 gal/ft^3 and
//  62.4 lb/ft^3 (water-at-60F) constants absorb the unit
//  conversion to volume `L^3` and mass `M` respectively.)
export function computeStandingWater({ area_ft2, depth_in }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const a = Number(area_ft2) || 0;
  const d = Number(depth_in) || 0;
  if (a <= 0 || d <= 0) return { error: "Provide positive area and depth." };
  const cubic_feet = (a * d) / 12;
  const gallons = cubic_feet * (1728 / 231);
  const pounds = cubic_feet * 62.4;
  return { gallons, cubic_feet, pounds };
}

export const standingWaterExample = {
  inputs: { area_ft2: 500, depth_in: 1 },
  expectedRange: { gallons: { min: 310, max: 315 } },
};

// --- Utility 87: Negative Air Machine (NAM) Sizing ---
//
// Required CFM = volume_ft^3 * ACH / 60.

export const NAM_UNIT_SIZES_CFM = [500, 1000, 2000];

// dims: in { room_volume_ft3: L^3, target_ach: T^-1 }
//        out: { required_cfm: L^3 T^-1, recommendations: dimensionless, clean_filter_cfm: L^3 T^-1, filter_loading_derate_pct: dimensionless, makeup_discharge_coefficient: dimensionless }
// (Room volume `L^3` * air-changes-per-hour `T^-1` / 60 = CFM
//  `L^3 T^-1`. The recommendations array enumerates the standard
//  500 / 1000 / 2000 CFM unit sizes (each `L^3 T^-1` internally)
//  with dimensionless unit counts.)
export function computeNAMSizing({ room_volume_ft3, target_ach = 6, filter_loading_derate_pct = 0, target_negative_wc = 0, makeup_opening_ft2 = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const v = Number(room_volume_ft3) || 0;
  const ach = Number(target_ach) || 0;
  if (v <= 0 || ach <= 0) return { error: "Provide positive volume and ACH." };
  const derate = Number(filter_loading_derate_pct) || 0;
  const negWc = Number(target_negative_wc) || 0;
  const makeup = Number(makeup_opening_ft2) || 0;
  if (derate < 0 || derate >= 100) return { error: "The filter loading derate must be at least 0 and below 100 percent." };
  if (negWc < 0) return { error: "The negative pressure target cannot be negative (in wc)." };
  if (makeup < 0) return { error: "The makeup opening area cannot be negative (sq ft)." };
  const required_cfm = (v * ach) / 60;
  // Units are counted on their RATED (clean-filter) airflow, so a loaded-filter derate raises the
  // airflow they must be rated for. Until 2026-10-03 the counts ignored the derate the tile computes.
  const count_cfm = derate > 0 ? required_cfm / (1 - derate / 100) : required_cfm;
  // Recommend NAM count using the largest unit that divides cleanly, then
  // size up. We pick the smallest unit count that meets demand.
  const recommendations = NAM_UNIT_SIZES_CFM.map((unit) => ({
    unit_cfm: unit,
    units_needed: Math.ceil(count_cfm / unit - 1e-9),
    total_cfm: Math.ceil(count_cfm / unit - 1e-9) * unit,
  }));
  // spec-v1690 negative-air-ach was CUT here rather than built: the airflow
  // above IS its relation, and the machine count is these recommendations.
  // What it had that this did not is the OTHER half of a containment -- the
  // negative pressure, which is a separate requirement from the air change
  // rate, and the fact that a machine's rated airflow is a CLEAN-FILTER
  // figure that falls as the HEPA loads. Leaving the new inputs at zero
  // leaves the answer as it was.
  const clean_filter_cfm = required_cfm;
  const rated_cfm_needed = derate > 0 ? required_cfm / (1 - derate / 100) : null;
  // A containment cannot go negative unless air can get in. The opening a
  // given flow needs at a given pressure follows the orifice relation for
  // air, with 4,005 the standard velocity-pressure constant in fpm and in wc,
  // and a sharp-edged opening's discharge coefficient of 0.61:
  // Q = Cd x A x 4,005 x sqrt(in wc).
  const makeup_discharge_coefficient = 0.61;
  const makeup_velocity_fpm = (negWc > 0) ? 4005 * Math.sqrt(negWc) : null;
  const makeup_area_needed_ft2 = (makeup_velocity_fpm !== null && makeup_velocity_fpm > 0)
    ? required_cfm / (makeup_discharge_coefficient * makeup_velocity_fpm)
    : null;
  const makeup_adequate = (makeup_area_needed_ft2 !== null && makeup > 0)
    ? makeup >= makeup_area_needed_ft2
    : null;
  return {
    required_cfm, recommendations, clean_filter_cfm,
    filter_loading_derate_pct: derate, rated_cfm_needed,
    target_negative_wc: negWc > 0 ? negWc : null,
    makeup_velocity_fpm, makeup_area_needed_ft2, makeup_discharge_coefficient,
    makeup_opening_ft2: makeup > 0 ? makeup : null, makeup_adequate,
  };
}

export const namSizingExample = {
  inputs: { room_volume_ft3: 8000, target_ach: 6 },
  expected: { required_cfm: 800 },
};

// --- Utility 88: HEPA Scrubber Filter Life ---
//
// filter_days = capacity_loading / (CFM * hours_per_day * loading_per_CFM_hour)
// Bundled per-category loading values (low/medium/high).

export const HEPA_LOADING = {
  // grams of particulate per CFM-hour (typical engineering values).
  loading_per_CFM_hour: { low: 0.02, medium: 0.05, high: 0.10 },
  // grams capacity per filter (typical commercial HEPA pre-filter assembly).
  default_capacity_grams: 1500,
};

// dims: in { cfm: L^3 T^-1, hours_per_day: T, particulate_category: dimensionless, capacity_grams: M, job_days: dimensionless, filter_cost_usd: dimensionless }
//        out: { days: T, grams_per_day: M T^-1, capacity_grams: M, particulate_category: dimensionless, filters_for_job: dimensionless, total_cost_usd: dimensionless }
// (Loading rate (g per CFM-hour) is `M L^-3` (mass per
//  volume-time-product), so cfm `L^3 T^-1` * hours `T` * loading
//  rate = mass `M`. Days-of-filter-life = capacity `M` / grams-
//  per-day `M T^-1` = `T`. Job-days and filters_for_job are
//  dimensionless integer counts; monetary outputs are dimensionless
//  dollar aggregates per the §7.1 convention.)
export function computeHEPALife({ cfm, hours_per_day, particulate_category = "medium", capacity_grams = HEPA_LOADING.default_capacity_grams, job_days = 0, filter_cost_usd = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Out-of-range values passed silently until 2026-11-15 (the page box already bounds them).
  { const x = arguments[0]?.hours_per_day; if (x != null && x !== "" && (Number(x) < 0 || Number(x) > 24)) return { error: "Hours per day must be from 0 to 24." }; }
  const c = Number(cfm) || 0;
  const h = Number(hours_per_day) || 0;
  const cap = Number(capacity_grams) || 0;
  const rate = HEPA_LOADING.loading_per_CFM_hour[particulate_category];
  if (rate === undefined) return { error: "Unknown particulate category." };
  if (c <= 0 || h <= 0 || cap <= 0) return { error: "Provide positive CFM, hours, capacity." };
  const grams_per_day = c * h * rate;
  const days = cap / grams_per_day;
  // v8 §C.6: full-job filter count + optional cost.
  const filters_for_job = job_days > 0 && days > 0 ? Math.ceil(job_days / days - 1e-9) : null;
  const total_cost_usd = filters_for_job !== null && filter_cost_usd > 0
    ? filters_for_job * filter_cost_usd : null;
  return {
    days, grams_per_day, capacity_grams: cap, particulate_category,
    filters_for_job, total_cost_usd,
  };
}

export const hepaLifeExample = {
  inputs: { cfm: 1000, hours_per_day: 8, particulate_category: "medium", job_days: 5, filter_cost_usd: 80 },
  expectedRange: { days: { min: 1, max: 5 } },
};

// --- Utility 89: Thermal Imager Delta-T Reference ---

export const THERMAL_DELTA_T_REFERENCE = [
  { scenario: "Moisture intrusion behind drywall", typical_delta_T_F: "2 to 5", note: "Wet substrate cools the surface relative to surrounding dry areas; difference grows with evaporation." },
  { scenario: "Missing or compressed insulation", typical_delta_T_F: "3 to 10", note: "Heat-flow gradient through the assembly creates a visible thermal pattern at the cavity boundary." },
  { scenario: "Active leak around penetration", typical_delta_T_F: "3 to 8", note: "Cool tail downstream of the leak path; reflects evaporative cooling and conductive loss." },
  { scenario: "Electrical hotspot (loose lug, overloaded conductor)", typical_delta_T_F: "10 to 50+", note: "Compare phase to phase under load; a single hot lug indicates a loose or oxidized connection." },
  { scenario: "Bearing or motor overheating", typical_delta_T_F: "10 to 30", note: "Compare to ambient and similar units; trend over time matters more than a single reading." },
];

// dims: in { args: dimensionless } out: { scenarios: dimensionless }
// (Pure categorical thermal-imager delta-T scenario reference.)
export function computeThermalDeltaTReference() {
  return { scenarios: THERMAL_DELTA_T_REFERENCE };
}

export const thermalDeltaTExample = {
  inputs: {},
  expected: { count: 5 },
};

// --- v2 view renderers ---

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderStandingWater(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: 1 ft^3 = 7.48052 gal. gallons = area_ft^2 * depth_in / 12 * 7.48052. Water at 60 F ~ 62.4 lb/ft^3.";
  const a = makeNumber("Affected area (ft²)", "sw-a", { step: "any", min: "0" });
  const d = makeNumber("Standing depth (in)", "sw-d", { step: "any", min: "0" });
  for (const f of [a, d]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { a.input.value = "500"; d.input.value = "1"; update(); });
  const oG = makeOutputLine(outputRegion, "Volume", "sw-out-g");
  const oC = makeOutputLine(outputRegion, "Cubic feet", "sw-out-c");
  const oW = makeOutputLine(outputRegion, "Weight", "sw-out-w");
  const update = debounce(() => {
    const r = computeStandingWater({ area_ft2: Number(a.input.value) || 0, depth_in: Number(d.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["area_ft2", "depth_in"], r);
    if (r.error) { oG.textContent = r.error; oC.textContent = "-"; oW.textContent = "-"; return; }
    oG.textContent = fmt(r.gallons, 1) + " gal";
    oC.textContent = fmt(r.cubic_feet, 2) + " ft^3";
    oW.textContent = fmt(r.pounds, 0) + " lb";
  }, DEBOUNCE_MS);
  for (const el of [a.input, d.input]) el.addEventListener("input", update);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderNAMSizing(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Required CFM = room volume x ACH / 60, by name. Typical NAM unit sizes 500 / 1000 / 2000 CFM (manufacturer technical bulletins). A machine's rated airflow is a CLEAN-FILTER figure and falls as the HEPA loads, so the rated capacity needed is the requirement divided by (1 - the derate). The NEGATIVE PRESSURE is a separate requirement from the air change rate, commonly 0.02 in wc and continuously monitored, and a containment cannot go negative unless makeup air can enter: the opening a flow needs follows the orifice relation, Q = Cd x A x 4,005 x sqrt(in wc), with a sharp-edged discharge coefficient Cd of 0.61. The applicable standard, the project design, and the licensed contractor govern.";
  const v = makeNumber("Room volume (ft³)", "nam-v", { step: "any", min: "0" });
  const ach = makeNumber("Target air changes per hour", "nam-ach", { step: "any", min: "0", value: "6" });
  ach.input.value = "6";
  const derate = makeNumber("HEPA loading derate (%, 0 to skip)", "nam-derate", { step: "any", min: "0", value: "0" });
  derate.input.value = "0";
  const negwc = makeNumber("Negative pressure target (in wc, 0 to skip)", "nam-negwc", { step: "any", min: "0", value: "0" });
  negwc.input.value = "0";
  const makeup = makeNumber("Makeup air opening (ft\u00b2, 0 to skip)", "nam-makeup", { step: "any", min: "0", value: "0" });
  makeup.input.value = "0";
  for (const f of [v, ach, derate, negwc, makeup]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { v.input.value = "8000"; ach.input.value = "6"; derate.input.value = "0"; negwc.input.value = "0"; makeup.input.value = "0"; update(); });
  const oC = makeOutputLine(outputRegion, "Required CFM", "nam-out-c");
  const o500 = makeOutputLine(outputRegion, "Using 500 CFM units", "nam-out-500");
  const o1000 = makeOutputLine(outputRegion, "Using 1000 CFM units", "nam-out-1000");
  const o2000 = makeOutputLine(outputRegion, "Using 2000 CFM units", "nam-out-2000");
  const oRated = makeOutputLine(outputRegion, "Rated capacity to allow for filter loading", "nam-out-rated");
  const oNeg = makeOutputLine(outputRegion, "Makeup air for the negative pressure", "nam-out-neg");
  const update = debounce(() => {
    const r = computeNAMSizing({
      room_volume_ft3: Number(v.input.value) || 0,
      target_ach: Number(ach.input.value) || 0,
      filter_loading_derate_pct: Number(derate.input.value) || 0,
      target_negative_wc: Number(negwc.input.value) || 0,
      makeup_opening_ft2: Number(makeup.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["room_volume_ft3", "target_ach", "filter_loading_derate_pct", "target_negative_wc", "makeup_opening_ft2"], r);
    if (r.error) { oC.textContent = r.error; o500.textContent = "-"; o1000.textContent = "-"; o2000.textContent = "-"; oRated.textContent = "-"; oNeg.textContent = "-"; return; }
    oC.textContent = fmt(r.required_cfm, 0) + " CFM";
    const get = (cfm) => r.recommendations.find((x) => x.unit_cfm === cfm);
    o500.textContent = get(500).units_needed + " unit(s) (" + fmt(get(500).total_cfm, 0) + " CFM)";
    o1000.textContent = get(1000).units_needed + " unit(s) (" + fmt(get(1000).total_cfm, 0) + " CFM)";
    o2000.textContent = get(2000).units_needed + " unit(s) (" + fmt(get(2000).total_cfm, 0) + " CFM)";
    oRated.textContent = r.rated_cfm_needed === null ? "(enter a HEPA loading derate) -- a machine is rated at a CLEAN filter and delivers less as it loads" : fmt(r.rated_cfm_needed, 0) + " CFM rated to still deliver " + fmt(r.required_cfm, 0) + " at " + aFig(fmt(r.filter_loading_derate_pct, 0)) + "% derate";
    oNeg.textContent = r.makeup_area_needed_ft2 === null ? "(enter a negative pressure target) -- pressure is a SEPARATE requirement from the air change rate, and a containment cannot go negative unless air can get in" : fmt(r.makeup_area_needed_ft2, 2) + " ft\u00b2 of opening (Cd 0.61) at " + fmt(r.makeup_velocity_fpm, 0) + " fpm ideal velocity for " + fmt(r.target_negative_wc, 3) + " in wc" + (r.makeup_adequate === null ? "" : r.makeup_adequate ? " -- the entered opening is adequate" : " -- the entered opening is SMALLER than that, so the pressure will overshoot and the flow fall short");
  }, DEBOUNCE_MS);
  for (const el of [v.input, ach.input, derate.input, negwc.input, makeup.input]) el.addEventListener("input", update);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderHEPALife(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Estimated days = filter capacity (g) / (CFM * hours/day * loading rate). Loading rates from typical commercial HEPA pre-filter behavior.";
  const cfm = makeNumber("CFM", "hl-c", { step: "any", min: "0" });
  const hpd = makeNumber("Hours per day", "hl-h", { step: "any", min: "0", max: "24", value: "24" });
  hpd.input.value = "24";
  const cap = makeNumber("Filter capacity (g)", "hl-cap", { step: "any", min: "0", value: "1500" });
  cap.input.value = "1500";
  const cat = makeSelect("Particulate category", "hl-cat", [
    { value: "low", label: "Low (light dust)" },
    { value: "medium", label: "Medium (typical remediation)", selected: true },
    { value: "high", label: "High (heavy demolition)" },
  ]);
  // v8 §C.6: optional job duration + filter cost so the renderer can show
  // total filters needed for the full job and total cost.
  const jd = makeNumber("Job duration (days, optional)", "hl-jd", { step: "any", min: "0" });
  const fc = makeNumber("Filter cost ($, optional)", "hl-fc", { step: "any", min: "0" });
  for (const f of [cfm, hpd, cap, cat, jd, fc]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cfm.input.value = "1000"; hpd.input.value = "8"; cap.input.value = "1500"; cat.select.value = "medium"; jd.input.value = "5"; fc.input.value = "80"; update(); });
  const oD = makeOutputLine(outputRegion, "Estimated filter life", "hl-out-d");
  const oG = makeOutputLine(outputRegion, "Loading rate", "hl-out-g");
  const oFJ = makeOutputLine(outputRegion, "Filters for full job (if days supplied)", "hl-out-fj");
  const oTC = makeOutputLine(outputRegion, "Total filter cost", "hl-out-tc");
  const update = debounce(() => {
    const r = computeHEPALife({
      cfm: Number(cfm.input.value) || 0,
      hours_per_day: Number(hpd.input.value) || 0,
      capacity_grams: Number(cap.input.value) || 0,
      particulate_category: cat.select.value,
      job_days: Number(jd.input.value) || 0,
      filter_cost_usd: Number(fc.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["cfm", "hours_per_day", "capacity_grams", "particulate_category", "job_days", "filter_cost_usd"], r);
    if (r.error) { oD.textContent = r.error; oG.textContent = "-"; oFJ.textContent = "-"; oTC.textContent = "-"; return; }
    oD.textContent = fmt(r.days, 1) + " days";
    oG.textContent = fmt(r.grams_per_day, 1) + " g/day";
    oFJ.textContent = r.filters_for_job === null ? "-" : String(r.filters_for_job) + " filter(s) for the full job";
    oTC.textContent = r.total_cost_usd === null ? "-" : "$" + fmt(r.total_cost_usd, 2);
  }, DEBOUNCE_MS);
  for (const el of [cfm.input, hpd.input, cap.input, cat.select, jd.input, fc.input]) el.addEventListener("input", update);
}

// dims: in { inputRegion: dimensionless, outputRegion: dimensionless, citationEl: dimensionless }
//        out: { dom_side_effect: dimensionless }
// (DOM-mount renderer; HTMLElement refs are categorical.)
export function renderThermalDeltaT(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Original plain-English summaries of typical surface-temperature differentials. NFA / OSHA training generally; not a substitute for vendor-specific imaging guidance.";
  const note = document.createElement("p");
  note.textContent = "Use these as orientation. Always compare like-to-like: same load, same ambient, same time of day. Trend matters more than a single reading.";
  inputRegion.appendChild(note);
  const dl = document.createElement("dl");
  for (const s of THERMAL_DELTA_T_REFERENCE) {
    const dt = document.createElement("dt");
    dt.textContent = s.scenario + " (" + s.typical_delta_T_F + " F)";
    dl.appendChild(dt);
    const dd = document.createElement("dd");
    dd.textContent = s.note;
    dl.appendChild(dd);
  }
  outputRegion.appendChild(dl);
}

// =====================================================================
// v3 utilities (145, 146). See spec-v3.md section 2.4.
// =====================================================================

// --- Utility 145: Containment Air Balance ---
//
// Q (cfm) = 2610 * A (ft^2) * sqrt(delta_P (in wc))
// (orifice flow form for negative-pressure containment; 2610 = 0.65 * 4005,
//  the discharge-coefficient x velocity-pressure constant for standard air).
// The leakage area is entered in in^2, so it is divided by 144 to ft^2.

// dims: in { target_dp_in_wc: M L^-1 T^-2, leakage_area_in2: L^2 }
//        out: { required_cfm: L^3 T^-1, recommendations: dimensionless }
// (Public orifice-flow form Q (cfm) = 2610 * A (ft^2) * sqrt(dP
//  (in wc)). Pressure in inches-water-column is `M L^-1 T^-2`;
//  leakage area is entered as `L^2` in in^2 and converted to ft^2 (/144);
//  the 2610 constant absorbs the cfm + ft^2 + in-WC unit conversions.
//  Required CFM surfaces as volume-per-time `L^3 T^-1`.)
export function computeContainmentAirBalance({
  target_dp_in_wc = 0.02, leakage_area_in2 = 0,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The negative-pressure exhaust is leakage-driven (orifice flow), so it does
  // not depend on the containment volume -- the volume-based minimum air-change
  // exhaust is the separate chamber-turnover tile.
  if (!(target_dp_in_wc > 0)) return { error: "Target pressure differential must be positive." };
  if (!(leakage_area_in2 >= 0)) return { error: "Leakage area must be non-negative." };
  const required_cfm = 2610 * (leakage_area_in2 / 144) * Math.sqrt(target_dp_in_wc);
  // Recommend NAM count from typical 500 / 1000 / 2000 CFM units (reuse u87 logic).
  const recommendations = NAM_UNIT_SIZES_CFM.map((unit) => ({
    unit_cfm: unit,
    units_needed: Math.ceil(required_cfm / unit - 1e-9),
    total_cfm: Math.ceil(required_cfm / unit - 1e-9) * unit,
  }));
  return { required_cfm, recommendations };
}

export const containmentAirBalanceExample = {
  inputs: { target_dp_in_wc: 0.02, leakage_area_in2: 8 },
};

// --- Utility 146: Drying Chamber Air Turnover ---
//
// ACH = (air_mover_cfm + dehu_cfm) * 60 / chamber_volume_ft3

// dims: in { chamber_volume_ft3: L^3, target_ach: T^-1, air_mover_total_cfm: L^3 T^-1, dehu_cfm: L^3 T^-1 }
//        out: { actual_ach: T^-1, required_cfm: L^3 T^-1, gap_cfm: L^3 T^-1 }
// (ACH = total CFM `L^3 T^-1` * 60 (min/hr) / chamber volume `L^3`
//  = inverse-time `T^-1`. The 60 constant absorbs the min->hr leg
//  of the unit conversion.)
export function computeChamberTurnover({
  chamber_volume_ft3 = 0, target_ach = 60, air_mover_total_cfm = 0, dehu_cfm = 0,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(chamber_volume_ft3 > 0)) return { error: "Chamber volume must be positive." };
  if (!(target_ach > 0)) return { error: "Target ACH must be positive." };
  if (air_mover_total_cfm < 0 || dehu_cfm < 0) return { error: "CFM values must be non-negative." };
  const total_cfm = air_mover_total_cfm + dehu_cfm;
  const actual_ach = (total_cfm * 60) / chamber_volume_ft3;
  const required_cfm = (target_ach * chamber_volume_ft3) / 60;
  const gap_cfm = Math.max(0, required_cfm - total_cfm);
  return { actual_ach, required_cfm, gap_cfm };
}

export const chamberTurnoverExample = {
  inputs: { chamber_volume_ft3: 1500, target_ach: 60, air_mover_total_cfm: 1200, dehu_cfm: 250 },
};

// --- v3 renderers ---

import {
  DEBOUNCE_MS as _D3, debounce as _deb3, makeNumber as _mn3,
  makeOutputLine as _mo3, attachExampleButton as _ae3, fmt as _fmt3,
} from "./ui-fields.js";

function renderContainmentAirBalance(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Public orifice-flow form Q (cfm) = 2610 * A (ft^2) * sqrt(delta_P (in wc)); leakage area entered in in^2 is converted to ft^2 (/144). Engineering practice.";
  _ae3(inputRegion, () => fillExample(containmentAirBalanceExample.inputs));
  const dp = _mn3("Target pressure differential (in wc)", "cb-dp", { step: "any", min: "0", value: "0.02" });
  dp.input.value = "0.02";
  const a = _mn3("Estimated leakage area (in^2)", "cb-a", { step: "any", min: "0" });
  for (const f of [dp, a]) inputRegion.appendChild(f.wrap);
  const oR = _mo3(outputRegion, "Required net negative CFM", "cb-out-r");
  const oU = _mo3(outputRegion, "Recommended NAMs", "cb-out-u");
  function fillExample(x) { dp.input.value = x.target_dp_in_wc; a.input.value = x.leakage_area_in2; update(); }
  const update = _deb3(() => {
    const r = computeContainmentAirBalance({
      target_dp_in_wc: Number(dp.input.value) || 0,
      leakage_area_in2: Number(a.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["target_dp_in_wc", "leakage_area_in2"], r);
    if (r.error) { oR.textContent = r.error; oU.textContent = "-"; return; }
    oR.textContent = _fmt3(r.required_cfm, 0) + " cfm";
    oU.textContent = r.recommendations.map((x) => x.units_needed + "x " + _fmt3(x.unit_cfm, 0) + " cfm").join(", ");
  }, _D3);
  for (const el of [dp.input, a.input]) el.addEventListener("input", update);
}

function renderChamberTurnover(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: ACH = (air mover total cfm + dehu cfm) * 60 / chamber volume. Companion to NAM sizing.";
  _ae3(inputRegion, () => fillExample(chamberTurnoverExample.inputs));
  const v = _mn3("Chamber volume (ft^3)", "ct-v", { step: "any", min: "0" });
  const t = _mn3("Target ACH", "ct-t", { step: "any", min: "0", value: "60" });
  t.input.value = "60";
  const am = _mn3("Air mover total CFM", "ct-am", { step: "any", min: "0" });
  const dh = _mn3("Dehumidifier CFM", "ct-dh", { step: "any", min: "0" });
  for (const f of [v, t, am, dh]) inputRegion.appendChild(f.wrap);
  const oA = _mo3(outputRegion, "Actual ACH", "ct-out-a");
  const oR = _mo3(outputRegion, "Required CFM", "ct-out-r");
  const oG = _mo3(outputRegion, "Gap to target", "ct-out-g");
  function fillExample(x) { v.input.value = x.chamber_volume_ft3; t.input.value = x.target_ach; am.input.value = x.air_mover_total_cfm; dh.input.value = x.dehu_cfm; update(); }
  const update = _deb3(() => {
    const r = computeChamberTurnover({
      chamber_volume_ft3: Number(v.input.value) || 0, target_ach: Number(t.input.value) || 0,
      air_mover_total_cfm: Number(am.input.value) || 0, dehu_cfm: Number(dh.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["chamber_volume_ft3", "target_ach", "air_mover_total_cfm", "dehu_cfm"], r);
    if (r.error) { oA.textContent = r.error; oR.textContent = "-"; oG.textContent = "-"; return; }
    oA.textContent = _fmt3(r.actual_ach, 1) + " ACH";
    oR.textContent = _fmt3(r.required_cfm, 0) + " cfm";
    oG.textContent = _fmt3(r.gap_cfm, 0) + " cfm";
  }, _D3);
  for (const el of [v.input, t.input, am.input, dh.input]) el.addEventListener("input", update);
}

export const RESTORATION_RENDERERS = {
  "psychrometric": renderPsychrometric,
  "drying-goal": renderDryingGoal,
  "dehumidifier": renderDehumidifier,
  "air-movers": renderAirMovers,
  "water-classes": renderWaterClasses,
  "drying-times": renderDryingTimes,
  "mold": renderMold,
  "ppe": renderPPE,
  // v2
  "standing-water": renderStandingWater,
  "nam-sizing": renderNAMSizing,
  "hepa-filter-life": renderHEPALife,
  "thermal-delta-t": renderThermalDeltaT,
  // v3
  "containment-air-balance": renderContainmentAirBalance,
  "chamber-turnover": renderChamberTurnover,
};

// v9 §H.1 restoration psychrometric drying log.
// Multi-row drying-log tile: paired ambient / chamber readings per day,
// boundary-humidity test per IICRC S500. Returns GPP at each reading,
// a per-day boundary-pass flag, the chamber-GPP trend slope, and an
// estimated dry-down completion date.

function _v9_rGPP(T_F, RH) {
  const r = computePsychrometric({ temperature_F: T_F, RH_percent: RH });
  return r.GPP;
}

function _v9_linearRegression(xs, ys) {
  const n = xs.length;
  if (n < 2) return { slope: 0, intercept: ys[0] || 0 };
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; }
  const denom = n * sxx - sx * sx;
  if (denom === 0) return { slope: 0, intercept: sy / n };
  const slope = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  return { slope, intercept };
}

// dims: in { readings: dimensionless, drying_target_GPP: dimensionless }
//        out: { rows: dimensionless, boundary_pass_all: dimensionless, trend_GPP_per_day: T^-1, target_GPP: dimensionless, days_to_target: T, warnings: dimensionless }
// (Readings is a caller-typed dimensionless array of per-day
//  ambient/chamber observations. GPP is a dimensionless mass-
//  fraction; per-day GPP trend collapses to inverse-time `T^-1`.
//  Days-to-target carries the §7.1 base-token `T`. Boundary-pass
//  flags and warning strings are categorical (dimensionless).)
export function computeDryingLog({
  readings = [],
  drying_target_GPP = null,
} = {}) {
  if (!Array.isArray(readings) || readings.length === 0) return { error: "Provide at least one drying-log reading." };
  if (readings.length > 14) return { error: "Up to 14 readings supported (one per day for a typical drying job)." };
  for (const r of readings) {
    for (const k of ["ambient_T_F", "ambient_RH", "chamber_T_F", "chamber_RH"]) {
      if (!Number.isFinite(Number(r[k]))) return { error: "Reading missing or non-numeric field '" + k + "'." };
    }
    if (Number(r.ambient_RH) < 0 || Number(r.ambient_RH) > 100) return { error: "Ambient RH must be 0 - 100 percent." };
    if (Number(r.chamber_RH) < 0 || Number(r.chamber_RH) > 100) return { error: "Chamber RH must be 0 - 100 percent." };
    if (Number(r.ambient_T_F) >= 200 || Number(r.chamber_T_F) >= 200) return { error: "Temperatures of 200 F or more are outside the psychrometric relation." };
  }

  const rows = readings.map((r, i) => {
    const a_GPP = _v9_rGPP(Number(r.ambient_T_F), Number(r.ambient_RH));
    const c_GPP = _v9_rGPP(Number(r.chamber_T_F), Number(r.chamber_RH));
    const boundary_pass = c_GPP < a_GPP; // chamber must trend below ambient.
    const day_index = Number.isFinite(Number(r.day_index)) ? Number(r.day_index) : i;
    return {
      day_index,
      ambient_GPP: a_GPP,
      chamber_GPP: c_GPP,
      boundary_pass,
      boundary_margin_GPP: a_GPP - c_GPP,
    };
  });

  const xs = rows.map((r) => r.day_index);
  const ys = rows.map((r) => r.chamber_GPP);
  const { slope, intercept } = _v9_linearRegression(xs, ys);
  // Slope in GPP per day index unit (typically days).
  const trend_GPP_per_day = slope;

  // Estimate dry-down completion: when chamber_GPP <= target.
  // target default: boundary check uses ambient floor at last reading minus 5 grains.
  const last = rows[rows.length - 1];
  const target = (drying_target_GPP !== null && Number.isFinite(Number(drying_target_GPP)))
    ? Number(drying_target_GPP)
    : Math.max(0, last.ambient_GPP - 5);
  let days_to_target = null;
  if (rows.length >= 2 && trend_GPP_per_day < 0) {
    // chamber_GPP(t) = intercept + slope * t. Solve for t when y = target.
    const t_target = (target - intercept) / slope;
    // DR-28 (D-1/C-1): a near-zero (or -0) slope can drive t_target to
    // +/-Infinity, which Math.max would pass through as a non-finite field.
    // Guard finiteness before the projection is used.
    if (Number.isFinite(t_target)) days_to_target = Math.max(0, t_target - last.day_index);
    // The trend line can cross the target while the last actual reading is still above it; "0 days"
    // is only said when the chamber is really there.
    if (days_to_target === 0 && last.chamber_GPP > target + 1e-9) days_to_target = null;
  }

  const warnings = [];
  const failing_days = rows.filter((r) => !r.boundary_pass);
  if (failing_days.length > 0) warnings.push(failing_days.length + " day(s) failed the boundary-humidity test (chamber GPP at or above ambient GPP); check equipment placement and exhaust per IICRC S500.");
  if (rows.length >= 2 && trend_GPP_per_day >= 0) warnings.push("Chamber GPP trend is flat or rising; drying is not progressing - re-evaluate the drying plan.");
  if (rows.length < 2) warnings.push("Single reading: no trend slope or dry-down estimate available. Add additional daily readings to compute the trend.");

  return {
    rows,
    boundary_pass_all: failing_days.length === 0,
    trend_GPP_per_day,
    target_GPP: target,
    days_to_target,
    warnings,
  };
}

export const dryingLogExample = {
  // Spec-v9 §H.1 worked example: 7-day drying log showing chamber GPP
  // trending below ambient GPP throughout. Ambient at warm-humid summer
  // conditions; chamber heated and dehumidified so chamber GPP stays
  // below ambient on day 0 and trends down across the week.
  inputs: {
    readings: [
      { day_index: 0, ambient_T_F: 78, ambient_RH: 60, chamber_T_F: 90, chamber_RH: 30 },
      { day_index: 1, ambient_T_F: 78, ambient_RH: 60, chamber_T_F: 90, chamber_RH: 27 },
      { day_index: 2, ambient_T_F: 78, ambient_RH: 60, chamber_T_F: 88, chamber_RH: 24 },
      { day_index: 3, ambient_T_F: 78, ambient_RH: 60, chamber_T_F: 86, chamber_RH: 22 },
      { day_index: 4, ambient_T_F: 78, ambient_RH: 60, chamber_T_F: 84, chamber_RH: 20 },
      { day_index: 5, ambient_T_F: 78, ambient_RH: 60, chamber_T_F: 82, chamber_RH: 18 },
      { day_index: 6, ambient_T_F: 78, ambient_RH: 60, chamber_T_F: 80, chamber_RH: 16 },
    ],
  },
};

function _v9d_renderDryingLog(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per IICRC S500-2021 (Standard for Professional Water Damage Restoration). IICRC certification governs. Boundary-humidity test - chamber GPP must trend below ambient GPP for drying to be in progress - is the public method; the standard governs acceptance. Free at iicrc.org for TOC; full standard is licensed.";

  const exampleText = dryingLogExample.inputs.readings
    .map((r) => [r.ambient_T_F, r.ambient_RH, r.chamber_T_F, r.chamber_RH].join(", "))
    .join("\n");

  const help = document.createElement("p");
  help.className = "tile-help";
  help.textContent = "One line per day, in drying order. Each line is four numbers separated by commas: outside air temp (F), outside RH (%), drying-chamber temp (F), chamber RH (%). Up to 14 days.";
  inputRegion.appendChild(help);

  const log = makeTextarea("Daily readings (one line per day: outside F, outside RH, chamber F, chamber RH)", "dl-log", { rows: "8" });
  log.input.value = exampleText;
  inputRegion.appendChild(log.wrap);
  const target = makeNumber("Drying target (grains/lb; blank = outside GPP minus 5)", "dl-target", { step: "any", min: "0" });
  inputRegion.appendChild(target.wrap);

  attachExampleButton(inputRegion, () => {
    log.input.value = exampleText;
    target.input.value = "";
    update();
  });

  const oBP = makeOutputLine(outputRegion, "Boundary-pass (all days)", "dl-out-bp");
  const oSL = makeOutputLine(outputRegion, "Chamber GPP trend (GPP / day)", "dl-out-sl");
  const oTG = makeOutputLine(outputRegion, "Target GPP", "dl-out-tg");
  const oDT = makeOutputLine(outputRegion, "Days remaining to target", "dl-out-dt");
  const oTbl = makeOutputLine(outputRegion, "Per-day rows", "dl-out-tbl");
  const oW = makeOutputLine(outputRegion, "Notes", "dl-out-w");

  function parseReadings(text) {
    const out = [];
    for (const raw of String(text).split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      const parts = line.split(",").map((s) => Number(s.trim()));
      // A fifth field (a stray comma) was ignored until 2026-11-15.
      if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
      out.push({ ambient_T_F: parts[0], ambient_RH: parts[1], chamber_T_F: parts[2], chamber_RH: parts[3] });
    }
    return out;
  }

  const update = debounce(() => {
    const readings = parseReadings(log.input.value);
    if (readings === null) {
      oBP.textContent = "Each line needs four numbers separated by commas: outside F, outside RH, chamber F, chamber RH.";
      oSL.textContent = ""; oTG.textContent = ""; oDT.textContent = ""; oTbl.textContent = ""; oW.textContent = "";
      return;
    }
    const r = computeDryingLog({
      readings,
      drying_target_GPP: target.input.value === "" ? null : Number(target.input.value),
    }); stepsFor(outputRegion, inputRegion, ["readings", "drying_target_GPP"], r);
    if (r.error) {
      oBP.textContent = r.error;
      oSL.textContent = ""; oTG.textContent = ""; oDT.textContent = ""; oTbl.textContent = ""; oW.textContent = "";
      return;
    }
    oBP.textContent = r.boundary_pass_all ? "PASS - chamber GPP below ambient on every reading" : "FAIL - chamber GPP at or above ambient on at least one reading";
    oSL.textContent = fmt(r.trend_GPP_per_day, 2) + " GPP / day";
    oTG.textContent = fmt(r.target_GPP, 1) + " GPP";
    oDT.textContent = r.days_to_target == null ? "n/a (trend not negative)" : fmt(r.days_to_target, 1) + " day(s)";
    oTbl.textContent = r.rows.map((row, i) => "Day " + (i + 1) + ": outside " + fmt(row.ambient_GPP, 1) + " GPP / chamber " + fmt(row.chamber_GPP, 1) + " GPP" + (row.boundary_pass ? " (pass)" : " (FAIL)")).join("; ");
    oW.textContent = r.warnings.join(" ");
  }, DEBOUNCE_MS);
  log.input.addEventListener("input", update);
  target.input.addEventListener("input", update);
}

RESTORATION_RENDERERS["drying-log"] = _v9d_renderDryingLog;

// --- spec-v16 D.5 Equipment power draw vs available circuit capacity --

// Representative running-current nameplate values (amps at 120 V) for
// common water-damage drying equipment. These are typical published
// cut-sheet values (Phoenix / Dri-Eaz / B-Air class units); the user
// overrides per the actual nameplate on the unit in hand. Inlined (not a
// data shard): the values are user-overridable defaults, not a fixed
// reference table.
export const RESTORATION_EQUIPMENT_AMPS = {
  lgr_dehu: { amps: 8.5, label: "LGR refrigerant dehumidifier" },
  air_mover: { amps: 2.5, label: "1/4 HP air mover" },
  hepa_500: { amps: 3.5, label: "HEPA air scrubber (500 CFM)" },
  heat_dryer: { amps: 12, label: "Heat-drying / heat-pump unit" },
};

// NEC 210.20(A): a branch circuit supplying a continuous load (3 hr or
// more, which drying equipment is) must be sized so the continuous load
// does not exceed 80% of the breaker rating.
const _V16D_CONTINUOUS_FACTOR = 0.8;

// dims: in { qty_lgr_dehu: dimensionless, qty_air_mover: dimensionless, qty_hepa_500: dimensionless, qty_heat_dryer: dimensionless, other_amps: I, breaker_A: I, voltage: M L^2 T^-3 I^-1 } out: { total_amps: I, continuous_limit_A: I, circuits_required: dimensionless, total_va: M L^2 T^-3, breaker_A: I, max_unit_amps: I, other_amps: I, single_circuit_utilization: dimensionless, voltage: M L^2 T^-3 I^-1 }
export function computeEquipmentCircuitLoad({
  qty_lgr_dehu = 0,
  qty_air_mover = 0,
  qty_hepa_500 = 0,
  qty_heat_dryer = 0,
  other_amps = 0,
  breaker_A = 20,
  voltage = 120,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const counts = {
    lgr_dehu: Math.max(0, Math.floor(Number(qty_lgr_dehu) || 0)),
    air_mover: Math.max(0, Math.floor(Number(qty_air_mover) || 0)),
    hepa_500: Math.max(0, Math.floor(Number(qty_hepa_500) || 0)),
    heat_dryer: Math.max(0, Math.floor(Number(qty_heat_dryer) || 0)),
  };
  // A negative entry was quietly read as 0 until 2026-11-15.
  if (Number(other_amps) < 0) return { error: "Other load cannot be negative." };
  const other = Math.max(0, Number(other_amps) || 0);
  const breaker = Number(breaker_A) || 0;
  // A typed 0 was quietly read as the default until 2026-11-15.
  if (voltage != null && voltage !== "" && !(Number(voltage) > 0)) return { error: "Voltage must be above 0 (V)." };
  const volts = Number(voltage) || 120;
  if (!(breaker > 0)) return { error: "Enter a positive branch-circuit breaker rating (A)." };

  let total_amps = other;
  const breakdown = [];
  let max_unit_amps = 0;
  for (const [key, n] of Object.entries(counts)) {
    if (n <= 0) continue;
    const a = RESTORATION_EQUIPMENT_AMPS[key].amps;
    total_amps += n * a;
    max_unit_amps = Math.max(max_unit_amps, a);
    breakdown.push({ key, label: RESTORATION_EQUIPMENT_AMPS[key].label, qty: n, unit_amps: a, group_amps: n * a });
  }
  if (total_amps <= 0) return { error: "Enter at least one piece of equipment (or an other-load amperage)." };

  const continuous_limit_A = _V16D_CONTINUOUS_FACTOR * breaker;
  // Whole machines cannot be split across breakers, so the count is the larger of the amperage
  // total and what packing each type onto its own circuits needs. Until 2026-10-10 three 8.5 A
  // dehumidifiers read "2 circuits" on 20 A breakers, though no two of them fit on one.
  const mixed_bound = Math.ceil(total_amps / continuous_limit_A - 1e-9);
  const type_bound = Object.entries(counts).reduce((worst, [key, n]) => {
    const per = Math.floor(continuous_limit_A / RESTORATION_EQUIPMENT_AMPS[key].amps + 1e-9);
    return n > 0 && per >= 1 ? Math.max(worst, Math.ceil(n / per - 1e-9)) : worst;
  }, 0);
  const circuits_required = Math.max(mixed_bound, type_bound);
  const total_va = total_amps * volts;
  // Utilization if every unit shared one breaker (the field shortcut to avoid).
  const single_circuit_utilization = total_amps / breaker;

  const warnings = [];
  // The headline NEC check: a continuous load above 80% of the breaker
  // cannot share one circuit.
  if (total_amps > continuous_limit_A + 1e-9) {
    warnings.push("Total continuous draw " + total_amps.toFixed(1) + " A exceeds the " + continuous_limit_A.toFixed(1) + " A (80% of " + breaker + " A) NEC 210.20(A) limit for one circuit; spread the equipment across " + circuits_required + " circuits.");
  }
  // A single unit that cannot even fit on its own dedicated circuit.
  if (max_unit_amps > continuous_limit_A + 1e-9) {
    warnings.push("A single unit draws " + max_unit_amps.toFixed(1) + " A, above the " + continuous_limit_A.toFixed(1) + " A continuous limit of one " + breaker + " A circuit; it needs a larger dedicated circuit.");
  }

  return {
    breakdown,
    other_amps: other,
    breaker_A: breaker,
    voltage: volts,
    total_amps,
    continuous_limit_A,
    circuits_required,
    total_va,
    single_circuit_utilization,
    max_unit_amps,
    warnings,
  };
}

export const equipmentCircuitLoadExample = {
  // 4 air movers (4 x 2.5 = 10 A) + 1 LGR dehumidifier (8.5 A) = 18.5 A
  // on 20 A / 120 V circuits. NEC 210.20(A) continuous limit = 0.8 x 20
  // = 16 A per circuit, so the set needs 2 circuits (18.5 / 16 -> 2).
  inputs: { qty_air_mover: 4, qty_lgr_dehu: 1, breaker_A: 20, voltage: 120 },
};

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function _v16d_renderEquipmentCircuitLoad(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: total draw = sum(quantity x nameplate amps); NEC 2023 210.20(A) limits a continuous load to 80% of the branch-circuit rating, so circuits required = the larger of ceil(total / (0.8 x breaker)) and the circuits each equipment type needs with whole machines per circuit. Nameplate amps are representative cut-sheet defaults (Phoenix / Dri-Eaz / B-Air class); the actual unit nameplate governs. Free at nfpa.org/freeaccess for NFPA 70 (NEC).";
  const lgr = makeNumber("LGR dehumidifiers (8.5 A)", "ec5-lgr", { step: "1", min: "0"});
  const am = makeNumber("Air movers (2.5 A)", "ec5-am", { step: "1", min: "0"});
  const hepa = makeNumber("HEPA scrubbers, 500 CFM (3.5 A)", "ec5-hepa", { step: "1", min: "0", value: "0" });
  const heat = makeNumber("Heat-drying units (12 A)", "ec5-heat", { step: "1", min: "0", value: "0" });
  const other = makeNumber("Other continuous load (A, optional)", "ec5-other", { step: "any", min: "0" });
  const breaker = makeSelect("Breaker rating (A)", "ec5-breaker", [
    { value: "15", label: "15 A" },
    { value: "20", label: "20 A", selected: true },
    { value: "30", label: "30 A" },
  ]);
  const volts = makeSelect("Circuit voltage", "ec5-volts", [
    { value: "120", label: "120 V", selected: true },
    { value: "240", label: "240 V" },
  ]);
  for (const f of [lgr, am, hepa, heat, other, breaker, volts]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    lgr.input.value = "1"; am.input.value = "4"; hepa.input.value = "0"; heat.input.value = "0";
    other.input.value = ""; breaker.select.value = "20"; volts.select.value = "120"; update();
  });

  const oTotal = makeOutputLine(outputRegion, "Total continuous draw", "ec5-out-total");
  const oLimit = makeOutputLine(outputRegion, "Continuous limit / circuit", "ec5-out-limit");
  const oCirc = makeOutputLine(outputRegion, "Circuits required", "ec5-out-circ");
  const oNote = makeOutputLine(outputRegion, "Notes", "ec5-out-note");

  const update = debounce(() => {
    const r = computeEquipmentCircuitLoad({
      qty_lgr_dehu: lgr.input.value === "" ? 0 : Number(lgr.input.value),
      qty_air_mover: am.input.value === "" ? 0 : Number(am.input.value),
      qty_hepa_500: hepa.input.value === "" ? 0 : Number(hepa.input.value),
      qty_heat_dryer: heat.input.value === "" ? 0 : Number(heat.input.value),
      other_amps: other.input.value === "" ? 0 : Number(other.input.value),
      breaker_A: Number(breaker.select.value),
      voltage: Number(volts.select.value),
    }); stepsFor(outputRegion, inputRegion, ["qty_lgr_dehu", "qty_air_mover", "qty_hepa_500", "qty_heat_dryer", "other_amps", "breaker_A", "voltage"], r);
    if (r.error) { oTotal.textContent = r.error; oLimit.textContent = "-"; oCirc.textContent = "-"; oNote.textContent = ""; return; }
    oTotal.textContent = fmt(r.total_amps, 1) + " A (" + fmt(r.total_va, 0) + " VA at " + r.voltage + " V)";
    oLimit.textContent = fmt(r.continuous_limit_A, 1) + " A (80% of " + r.breaker_A + " A)";
    oCirc.textContent = r.circuits_required + " circuit(s) at " + r.breaker_A + " A";
    oNote.textContent = r.warnings.length ? r.warnings.join(" ") : "Fits on " + r.circuits_required + " circuit(s) within the NEC 210.20(A) continuous limit.";
  }, DEBOUNCE_MS);
  for (const el of [lgr.input, am.input, hepa.input, heat.input, other.input]) el.addEventListener("input", update);
  for (const s of [breaker.select, volts.select]) s.addEventListener("change", update);
}

RESTORATION_RENDERERS["equipment-power-draw"] = _v16d_renderEquipmentCircuitLoad;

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
// v23 D.1: Drying-chamber fresh-air / CO2 buildup (ASHRAE 62.1 mass balance)
// =====================================================================
// dims: in { containment_volume_ft3: L^3, co2_generation_cfm: L^3 T^-1, target_indoor_ppm: dimensionless, outdoor_ppm: dimensionless } out: { fresh_air_cfm: L^3 T^-1, ach: T^-1, above_target: dimensionless }
export function computeDryingChamberCO2({ containment_volume_ft3 = 0, co2_generation_cfm = 0, target_indoor_ppm = 1000, outdoor_ppm = 420 } = {}) {
  // A cleared outdoor field used to be 0 ppm, which understates the fresh air about 40%.
  if (!(Number(outdoor_ppm) >= 300)) return { error: "Outdoor CO2 is about 420 ppm; a value under 300 is not a real atmosphere." };
  const V = Number(containment_volume_ft3) || 0;
  const gen = Number(co2_generation_cfm) || 0;
  const Ci = Number(target_indoor_ppm) || 0;
  const Co = Number(outdoor_ppm) || 0;
  if (!(V > 0 && Number.isFinite(V))) return { error: "Containment volume must be positive (ft^3)." };
  if (!(gen > 0 && Number.isFinite(gen))) return { error: "CO2 generation must be positive (cfm of CO2)." };
  if (Co < 0) return { error: "Outdoor CO2 cannot be negative (ppm)." };
  if (!(Number.isFinite(Ci) && Number.isFinite(Co) && Ci > Co)) return { error: "Target indoor CO2 must exceed outdoor CO2 (no driving gradient otherwise)." };
  const fresh_air_cfm = (gen * 1e6) / (Ci - Co);
  const ach = (fresh_air_cfm * 60) / V;
  const above_target = Ci > 1000;
  return { fresh_air_cfm, ach, above_target };
}
export const dryingChamberCO2Example = { inputs: { containment_volume_ft3: 2000, co2_generation_cfm: 0.06, target_indoor_ppm: 1000, outdoor_ppm: 400 } };
const renderDryingChamberCO2 = _v23SimpleRenderer({
  citation: "Citation: Per the ASHRAE 62.1 ventilation-rate mass-balance basis (Q_fresh = generation / (C_indoor - C_outdoor); ACH = Q*60 / V). Complements the chamber-turnover tile (which sizes air movers, not fresh air). IICRC S500 governs the drying plan.",
  example: dryingChamberCO2Example.inputs,
  fields: [
    { key: "containment_volume_ft3", label: "Containment volume (ft³)", kind: "number" , attrs: { min: "0" } },
    { key: "co2_generation_cfm", label: "CO2 generation (cfm of CO2)", kind: "number" , attrs: { min: "0" } },
    { key: "target_indoor_ppm", label: "Target indoor CO2 (ppm)", kind: "number", whenBlank: 1000 , attrs: { min: "0" } },
    { key: "outdoor_ppm", label: "Outdoor CO2 (ppm)", kind: "number", default: 420 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "fresh", id: "dcc-out-f", label: "Required fresh air", value: (r) => fmt(r.fresh_air_cfm, 1) + " cfm" + (r.above_target ? " (target > 1000 ppm - increase fresh air)" : "") },
    { key: "ach", id: "dcc-out-a", label: "Air changes per hour", value: (r) => fmt(r.ach, 2) + " ACH" },
  ],
  compute: computeDryingChamberCO2,
 attrs: { min: "0" } });
RESTORATION_RENDERERS["drying-chamber-co2"] = renderDryingChamberCO2;

// ===========================================================================
// spec-v20 Phase D - two new restoration tiles (v18/v21 tile contract).
// ===========================================================================

// --- v20 D.1: Moisture removed by grain depression (`grains-removed`) ---
// dG = inlet - outlet; mass air = CFM*60/13.33 lb-dry-air/hr; water lb/hr =
// mass-air * dG / 7000; gal = lb/hr * hours / 8.345.
// dims: in { cfm: L^3*T^-1, inlet_gpp: dimensionless, outlet_gpp: dimensionless, hours: T } out: { water_lb_hr: M*T^-1, water_gal: L^3, grain_depression_gpp: dimensionless, water_pints_hr: L^3 T^-1 }
export function computeGrainsRemoved({ cfm = 0, inlet_gpp = 0, outlet_gpp = 0, hours = 0 } = {}) {
  if (!(Number(inlet_gpp) > 0) || !(Number(outlet_gpp) > 0)) return { error: "Enter the inlet and outlet humidity ratios (grains per pound); a dehumidifier does not deliver 0 GPP air." };
  const CFM = Number(cfm) || 0;
  const inG = Number(inlet_gpp) || 0;
  const outG = Number(outlet_gpp) || 0;
  const hrs = Number(hours) || 0;
  if (!(CFM > 0 && Number.isFinite(CFM))) return { error: "Process airflow must be positive (CFM)." };
  if (!Number.isFinite(inG) || !Number.isFinite(outG)) return { error: "Grain readings must be finite (GPP)." };
  if (outG >= inG) return { error: "Outlet GPP must be below inlet GPP (sensor/placement error otherwise)." };
  if (!(hrs >= 0 && Number.isFinite(hrs))) return { error: "Run hours must be non-negative." };
  const dG = inG - outG;
  const massAir = CFM * 60 / 13.33; // lb dry air per hour
  const lbHr = massAir * dG / 7000;
  const pintsHr = lbHr * 8 / 8.345;
  const gal = lbHr * hrs / 8.345;
  return {
    grain_depression_gpp: dG,
    water_lb_hr: Number.isFinite(lbHr) ? lbHr : null,
    water_pints_hr: Number.isFinite(pintsHr) ? pintsHr : null,
    water_gal: Number.isFinite(gal) ? gal : null,
    note: "First-principles psychrometric mass balance (7000 grains/lb; ~13.33 ft3/lb dry air). Verifies in-situ performance from measured inlet/outlet readings, not the AHAM rating. The 13.33 humid-volume constant drifts at high temperature. IICRC S500 governs the drying plan.",
  };
}
export const grainsRemovedExample = { inputs: { cfm: 250, inlet_gpp: 90, outlet_gpp: 50, hours: 24 } };

function renderGrainsRemoved(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: First-principles psychrometric mass balance (7000 grains/lb; ~13.33 ft3/lb dry air at standard conditions). IICRC S500 grain-depression field method, by name. Distinct from the psychrometric and dehumidifier-sizing tiles - this verifies in-situ performance from measured inlet/outlet readings. IICRC S500 governs the drying plan.";
  const cfm = makeNumber("Process airflow (CFM)", "gr-cfm", { step: "any", min: "0" });
  const inG = makeNumber("Inlet grains-per-pound (GPP)", "gr-in", { step: "any", min: "0" });
  const outG = makeNumber("Outlet grains-per-pound (GPP)", "gr-out", { step: "any", min: "0" });
  const hrs = makeNumber("Run hours (hr)", "gr-hrs", { step: "any", min: "0" });
  for (const f of [cfm, inG, outG, hrs]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cfm.input.value = "250"; inG.input.value = "90"; outG.input.value = "50"; hrs.input.value = "24"; update(); });
  const oDG = makeOutputLine(outputRegion, "Grain depression", "gr-out-dg");
  const oRate = makeOutputLine(outputRegion, "Water removal rate", "gr-out-rate");
  const oGal = makeOutputLine(outputRegion, "Total water over run", "gr-out-gal");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeGrainsRemoved({ cfm: readNum(cfm.input), inlet_gpp: readNum(inG.input), outlet_gpp: readNum(outG.input), hours: readNum(hrs.input) }); stepsFor(outputRegion, inputRegion, ["cfm", "inlet_gpp", "outlet_gpp", "hours"], r);
    if (r.error) { oDG.textContent = r.error; oRate.textContent = ""; oGal.textContent = ""; return; }
    oDG.textContent = fmt(r.grain_depression_gpp, 1) + " GPP";
    oRate.textContent = fmt(r.water_lb_hr, 2) + " lb/hr (" + fmt(r.water_pints_hr, 2) + " pints/hr)";
    oGal.textContent = fmt(r.water_gal, 1) + " gal";
  }, DEBOUNCE_MS);
  for (const f of [cfm.input, inG.input, outG.input, hrs.input]) f.addEventListener("input", update);
}
RESTORATION_RENDERERS["grains-removed"] = renderGrainsRemoved;

// --- v20 D.2: Evaporation load / dehu demand (`evaporation-load`) ---
// load_gal = area * load_factor(class); lb = gal * 8.345; first-24h pints =
// load_gal * 8 * fraction; suggested AHAM pints = target / derating.
const WATER_CLASS_LOAD_GAL_FT2 = { 1: 0.02, 2: 0.04, 3: 0.08, 4: 0.1 };
// dims: in { area_ft2: L^2, water_class: dimensionless, load_factor: dimensionless, first24_fraction: dimensionless, derating: dimensionless } out: { load_gal: L^3, aham_pints: L^3, first24_pints: L^3, load_factor_used: dimensionless, load_lb: M }
export function computeEvaporationLoad({ area_ft2 = 0, water_class = 3, load_factor = 0, first24_fraction = 0.4, derating = 0.5 } = {}) {
  const area = Number(area_ft2) || 0;
  const cls = Math.round(Number(water_class) || 0);
  let lf = Number(load_factor) || 0;
  const frac = Number(first24_fraction);
  const der = Number(derating);
  if (!(area > 0 && Number.isFinite(area))) return { error: "Affected floor area must be positive (ft2)." };
  if (!(cls >= 1 && cls <= 4)) return { error: "Water class must be 1-4." };
  if (!(lf > 0)) lf = WATER_CLASS_LOAD_GAL_FT2[cls];
  if (!(lf > 0 && Number.isFinite(lf))) return { error: "Load factor must be positive (gal/ft2)." };
  if (!(frac > 0 && frac <= 1)) return { error: "First-24-hour fraction must be in (0, 1]." };
  if (!(der > 0 && der <= 1)) return { error: "Dehumidifier derating factor must be in (0, 1]." };
  const loadGal = area * lf;
  const loadLb = loadGal * 8.345;
  const first24Pints = loadGal * 8 * frac;
  const ahamPints = first24Pints / der;
  return {
    load_gal: Number.isFinite(loadGal) ? loadGal : null,
    load_lb: Number.isFinite(loadLb) ? loadLb : null,
    first24_pints: Number.isFinite(first24Pints) ? first24Pints : null,
    aham_pints: Number.isFinite(ahamPints) ? ahamPints : null,
    load_factor_used: lf,
    note: "Per-class load factors are editable field estimates - the output is only as good as the class assessment. Class 4 (bound water) is non-linear in area. Ignores HVAC / open-air contribution. IICRC S500 governs.",
  };
}
export const evaporationLoadExample = { inputs: { area_ft2: 800, water_class: 3, load_factor: 0.08, first24_fraction: 0.4, derating: 0.5 } };

function renderEvaporationLoad(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per the IICRC S500 water-class framework and evaporation-load drying principle, by name (not reproduced); per-class load factors are editable field defaults the user tunes to the standard and the job. Class 4 (bound water) is non-linear in area. IICRC S500 governs.";
  const area = makeNumber("Affected floor area (ft2)", "el-area", { step: "any", min: "0" });
  const cls = makeSelect("Water class", "el-cls", [1, 2, 3, 4].map((c) => ({ value: String(c), label: "Class " + c, selected: c === 3 })));
  const lf = makeNumber("Load factor (gal/ft2, blank = class default)", "el-lf", { step: "any", min: "0" });
  const frac = makeNumber("First-24-hour fraction (0-1)", "el-frac", { step: "any", min: "0", max: "1", value: "0.4" });
  frac.input.value = "0.4";
  const der = makeNumber("Dehumidifier derating factor (0-1)", "el-der", { step: "any", min: "0", max: "1", value: "0.5" });
  der.input.value = "0.5";
  for (const f of [area, cls, lf, frac, der]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "800"; cls.select.value = "3"; lf.input.value = ""; frac.input.value = "0.4"; der.input.value = "0.5"; update(); });
  const oLoad = makeOutputLine(outputRegion, "Initial water load", "el-out-load");
  const o24 = makeOutputLine(outputRegion, "First-24-hour removal target", "el-out-24");
  const oAHAM = makeOutputLine(outputRegion, "Suggested AHAM pints", "el-out-aham");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeEvaporationLoad({ area_ft2: readNum(area.input), water_class: Number(cls.select.value), load_factor: readNum(lf.input), first24_fraction: frac.input.value === "" ? 0.4 : readNum(frac.input), derating: der.input.value === "" ? 0.5 : readNum(der.input) }); stepsFor(outputRegion, inputRegion, ["area_ft2", "water_class", "load_factor", "first24_fraction", "derating"], r);
    if (r.error) { oLoad.textContent = r.error; o24.textContent = ""; oAHAM.textContent = ""; return; }
    oLoad.textContent = fmt(r.load_gal, 1) + " gal (" + fmt(r.load_lb, 0) + " lb)";
    o24.textContent = fmt(r.first24_pints, 1) + " pints";
    oAHAM.textContent = fmt(r.aham_pints, 0) + " AHAM pints";
  }, DEBOUNCE_MS);
  for (const f of [area.input, cls.select, lf.input, frac.input, der.input]) f.addEventListener("input", update);
}
RESTORATION_RENDERERS["evaporation-load"] = renderEvaporationLoad;

// =====================================================================
// spec-v58: Mold remediation scoping (Group D).
// =====================================================================

// --- mold-remediation-level: Remediation Scope by Affected Area ---
//
// Deterministic EPA 402-K-01-001 area band + NYC DOHMH 2008 category (small < 10 ft2, medium
// 10-100, large > 100; HVAC small < 10 and large >= 10) -> containment, PPE tier, IEP, and clearance
// recommendations. Scope guidance, not a hazard judgment.
// dims: in { affected_area_ft2: L^2, porous: dimensionless, hvac_involved: dimensionless, vulnerable_occupant: dimensionless }
//        out: { band: dimensionless, level: dimensionless, containment: dimensionless, ppe_tier: dimensionless, iep_assess: dimensionless, clearance: dimensionless }
// (Affected area carries L^2; the porous / HVAC / vulnerable flags and
//  every output token are categorical. A bounded five-band lookup, not a
//  measurement.)
export function computeMoldRemediationLevel({ affected_area_ft2, porous = false, hvac_involved = false, vulnerable_occupant = false } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const area = Number(affected_area_ft2) || 0;
  if (!(area > 0 && Number.isFinite(area))) return { error: "Affected area must be positive (ft2)." };
  const porousB = !!porous, hvac = !!hvac_involved, vuln = !!vulnerable_occupant;
  // EPA 402-K-01-001 area bands.
  const band = area < 10 ? "small" : area <= 100 ? "medium" : "large";
  // NYC DOHMH Guidelines (November 2008, which "supersedes all prior editions"): small isolated
  // (< 10 ft2), medium isolated (10-100), large (> 100), and HVAC systems split at 10 ft2. Until
  // 2026-09-25 this used the superseded 2000 edition's Levels I-V, with a 30 ft2 split the current
  // guideline does not have.
  let level;
  if (hvac) level = area < 10 ? "HVAC, small (< 10 ft2)" : "HVAC, large (>= 10 ft2)";
  else if (area < 10) level = "Small isolated area (< 10 ft2)";
  else if (area <= 100) level = "Medium isolated area (10-100 ft2)";
  else level = "Large area (> 100 ft2)";
  const full = band === "large" || hvac || (band === "medium" && porousB);
  // EPA 402-K-01-001 Table 1: under 10 ft2 (no HVAC) needs no containment.
  const containment = full
    ? "full (decontamination chamber + negative air)"
    : band === "small"
    ? "none required (EPA 402-K-01-001 Table 1, under 10 ft2)"
    : "limited (poly sheeting + negative air)";
  const ppe_tier = band === "large"
    ? "full-face respirator / PAPR, suit, gloves"
    : band === "medium"
    ? "half-face P100 respirator, suit, gloves, eye protection"
    : "N95 respirator, gloves, eye protection";
  const iep_assess = (area > 100 || hvac || vuln) ? "recommended" : "optional";
  const clearance = (band !== "small" || hvac || vuln) ? "recommended" : "optional";
  return {
    band, level, containment, ppe_tier, iep_assess, clearance,
    note: "Scope guidance keyed to EPA 402-K-01-001, the NYC DOHMH guidelines, and IICRC S520 - not a substitute for an assessment. Sum visible plus reasonably suspected growth; the highest moisture reading and the protocol govern the cut line. Hidden Condition 3 growth can exceed the visible estimate; a vulnerable occupant raises the recommended controls independent of area. HVAC involvement moves the job to the NYC 2008 HVAC category and forces full containment.",
  };
}

export const moldRemediationLevelExample = {
  inputs: { affected_area_ft2: 45, porous: true, hvac_involved: false, vulnerable_occupant: false },
  expected: { band: "medium", level: "Medium isolated area (10-100 ft2)" },
};

function renderMoldRemediationLevel(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: EPA 402-K-01-001 (Mold Remediation in Schools and Commercial Buildings, free at epa.gov/mold) area bands; NYC DOHMH Guidelines on Assessment and Remediation of Fungi in Indoor Environments (November 2008) area categories; IICRC S520-2024 (licensed) by name. Scope guidance; the protocol of the assessor and remediator governs.";
  const area = makeNumber("Affected area (ft2, summed visible + suspected)", "mrl-area", { step: "any", min: "0" });
  const porous = makeCheckbox("Porous material present (drywall, carpet, ceiling tile, insulation)", "mrl-porous");
  const hvac = makeCheckbox("Growth in or fed by the HVAC system", "mrl-hvac");
  const vuln = makeCheckbox("Vulnerable occupant (infant, elderly, asthmatic, immunocompromised)", "mrl-vuln");
  for (const f of [area, porous, hvac, vuln]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "45"; porous.input.checked = true; hvac.input.checked = false; vuln.input.checked = false; update(); });
  const oBand = makeOutputLine(outputRegion, "EPA band", "mrl-out-band");
  const oLevel = makeOutputLine(outputRegion, "NYC DOHMH (2008) category", "mrl-out-level");
  const oCont = makeOutputLine(outputRegion, "Containment", "mrl-out-cont");
  const oPPE = makeOutputLine(outputRegion, "PPE tier", "mrl-out-ppe");
  const oIEP = makeOutputLine(outputRegion, "Independent assessor", "mrl-out-iep");
  const oClr = makeOutputLine(outputRegion, "Post-remediation verification", "mrl-out-clr");
  const update = debounce(() => {
    const r = computeMoldRemediationLevel({
      affected_area_ft2: Number(area.input.value) || 0,
      porous: porous.input.checked, hvac_involved: hvac.input.checked, vulnerable_occupant: vuln.input.checked,
    }); stepsFor(outputRegion, inputRegion, ["affected_area_ft2", "porous", "hvac_involved", "vulnerable_occupant"], r);
    if (r.error) { oBand.textContent = r.error; for (const o of [oLevel, oCont, oPPE, oIEP, oClr]) o.textContent = "-"; return; }
    oBand.textContent = r.band; oLevel.textContent = r.level; oCont.textContent = r.containment;
    oPPE.textContent = r.ppe_tier; oIEP.textContent = r.iep_assess; oClr.textContent = r.clearance;
  }, DEBOUNCE_MS);
  for (const el of [area.input, porous.input, hvac.input, vuln.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["mold-remediation-level"] = renderMoldRemediationLevel;

// --- mold-conditions: IICRC S520 Condition Reference ---
//
// Reference page, no compute, parallel to water-classes. The three S520
// Conditions in plain English; remediation returns Condition 2 and 3 to 1.
export const MOLD_CONDITIONS = [
  { name: "Condition 1 (normal fungal ecology)", summary: "An indoor environment that may have settled spores, fungal fragments, or traces of growth whose identity, location, and quantity are reflective of a normal fungal ecology for a similar indoor environment. This is the goal state of remediation." },
  { name: "Condition 2 (settled spores)", summary: "An indoor environment primarily contaminated with settled spores dispersed directly or indirectly from a Condition 3 area. No actual growth, but an elevated settled-spore load." },
  { name: "Condition 3 (actual growth)", summary: "An indoor environment contaminated with actual mold growth and associated spores. Growth may be active or dormant, visible or hidden." },
];

// dims: in { args: dimensionless } out: { conditions: dimensionless, goal: dimensionless }
// (Pure categorical IICRC S520-2024 Condition reference lookup; no compute.)
export function computeMoldConditions() {
  return { conditions: MOLD_CONDITIONS, goal: "Goal of remediation: return Condition 2 and Condition 3 areas to Condition 1." };
}

function renderMoldConditions(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IICRC S520-2024 (Standard for Professional Mold Remediation, licensed) Condition framework, named by section; original plain-English summaries by the project author. The standard text is not reproduced.";
  const r = computeMoldConditions(); stepsFor(outputRegion, inputRegion, null, r);
  const sec = document.createElement("section");
  const h = document.createElement("h2"); h.textContent = "IICRC S520 Conditions"; sec.appendChild(h);
  const dl = document.createElement("dl");
  for (const c of r.conditions) {
    const dt = document.createElement("dt"); dt.textContent = c.name; dl.appendChild(dt);
    const dd = document.createElement("dd"); dd.textContent = c.summary; dl.appendChild(dd);
  }
  sec.appendChild(dl); outputRegion.appendChild(sec);
  const p = document.createElement("p"); p.textContent = r.goal; outputRegion.appendChild(p);
}
RESTORATION_RENDERERS["mold-conditions"] = renderMoldConditions;

// =====================================================================
// spec-v59: Remediation chemistry and air sampling (Group D).
// =====================================================================

// --- antimicrobial-dilution: Antimicrobial Mix and Coverage ---
//
// finished_gal = area / coverage; conc_oz_per_gal = oz_per_gal (mode A) or
// 128/(N+1) (mode B, 1:N by volume; 128 fl oz per gallon); concentrate_oz =
// finished_gal * conc_oz_per_gal; water_gal = finished_gal - conc_oz/128;
// tanks = ceil(finished_gal / tank); per-tank conc = conc_oz_per_gal * tank.
// dims: in { affected_area_ft2: L^2, coverage_ft2_per_gal: L^-1, tank_size_gal: L^3, mode: dimensionless, oz_per_gal: dimensionless, ratio_N: dimensionless }
//        out: { finished_gal: L^3, water_gal: L^3, concentrate_oz: dimensionless, per_tank_conc_oz: dimensionless, tanks_needed: dimensionless, conc_oz_per_gal: dimensionless }
// (Area L^2 over coverage L^-1 = finished volume L^3; fluid-ounce amounts are
//  marked dimensionless (the 128 fl oz/gal constant absorbs the unit), the
//  evaporation-load pints precedent.)
export function computeAntimicrobialDilution({ affected_area_ft2, coverage_ft2_per_gal, tank_size_gal, mode = "oz_per_gal", oz_per_gal = 0, ratio_N = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (mode !== "oz_per_gal" && mode !== "ratio") return { error: "Mode must be oz_per_gal or ratio." };
  if (mode === "oz_per_gal" && Number(oz_per_gal) > 128) return { error: "More than 128 fl oz per gallon is more concentrate than the gallon holds; check the label rate." };
  const area = Number(affected_area_ft2) || 0;
  const cov = Number(coverage_ft2_per_gal) || 0;
  const tank = Number(tank_size_gal) || 0;
  if (!(area > 0)) return { error: "Affected area must be positive (ft2)." };
  if (!(cov > 0)) return { error: "Coverage rate must be positive (ft2/gal)." };
  if (!(tank > 0)) return { error: "Tank size must be positive (gal)." };
  let concPerGal;
  if (mode === "ratio") {
    const N = Number(ratio_N) || 0;
    if (!(N >= 1)) return { error: "Dilution ratio 1:N must have N >= 1." };
    concPerGal = 128 / (N + 1);
  } else {
    concPerGal = Number(oz_per_gal) || 0;
    if (!(concPerGal > 0)) return { error: "Concentrate oz per gallon must be positive." };
  }
  const finishedGal = area / cov;
  const concentrateOz = finishedGal * concPerGal;
  const waterGal = finishedGal - concentrateOz / 128;
  const tanksNeeded = Math.ceil(finishedGal / tank - 1e-9);
  const perTankConcOz = concPerGal * tank;
  return {
    finished_gal: finishedGal,
    water_gal: waterGal,
    concentrate_oz: concentrateOz,
    per_tank_conc_oz: perTankConcOz,
    tanks_needed: tanksNeeded,
    conc_oz_per_gal: concPerGal,
    note: "Read and follow the EPA-registered product label - the label is the law (FIFRA). The dilution and coverage defaults are placeholders, not a recommendation. Antimicrobials do not substitute for the physical removal of mold growth (IICRC S520); apply after cleaning, where the protocol calls for it. The label's contact / dwell time governs efficacy.",
  };
}

export const antimicrobialDilutionExample = {
  inputs: { affected_area_ft2: 400, coverage_ft2_per_gal: 200, tank_size_gal: 1.5, mode: "oz_per_gal", oz_per_gal: 4 },
  expectedRange: { finished_gal: { min: 1.99, max: 2.01 }, concentrate_oz: { min: 7.99, max: 8.01 } },
};

function renderAntimicrobialDilution(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: The EPA-registered product label governs (FIFRA - the label is the law); dilution and coverage are read off the label, the defaults here are placeholders. IICRC S520-2024 by name: antimicrobials do not replace physical removal of growth. 128 fl oz per US gallon.";
  const area = makeNumber("Area to treat (ft2)", "ad-area", { step: "any", min: "0" });
  const cov = makeNumber("Label coverage (ft2 per gallon)", "ad-cov", { step: "any", min: "0", value: "200" });
  cov.input.value = "200";
  const tank = makeNumber("Sprayer tank size (gal)", "ad-tank", { step: "any", min: "0", value: "1.5" });
  tank.input.value = "1.5";
  const mode = makeSelect("Dilution mode", "ad-mode", [
    { value: "oz_per_gal", label: "Ounces per gallon", selected: true }, { value: "ratio", label: "Ratio 1:N" },
  ]);
  const oz = makeNumber("Concentrate (oz per finished gallon)", "ad-oz", { step: "any", min: "0", value: "4" });
  oz.input.value = "4";
  const ratio = makeNumber("Ratio 1:N (parts water)", "ad-ratio", { step: "any", min: "1" });
  for (const f of [area, cov, tank, mode, oz, ratio]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "400"; cov.input.value = "200"; tank.input.value = "1.5"; mode.select.value = "oz_per_gal"; oz.input.value = "4"; ratio.input.value = ""; update(); });
  const oFin = makeOutputLine(outputRegion, "Finished solution", "ad-out-fin");
  const oConc = makeOutputLine(outputRegion, "Total concentrate", "ad-out-conc");
  const oWater = makeOutputLine(outputRegion, "Total water", "ad-out-water");
  const oTank = makeOutputLine(outputRegion, "Per full tank", "ad-out-tank");
  const oFills = makeOutputLine(outputRegion, "Tank fills", "ad-out-fills");
  const update = debounce(() => {
    const r = computeAntimicrobialDilution({
      affected_area_ft2: Number(area.input.value) || 0,
      coverage_ft2_per_gal: Number(cov.input.value) || 0,
      tank_size_gal: Number(tank.input.value) || 0,
      mode: mode.select.value,
      oz_per_gal: Number(oz.input.value) || 0,
      ratio_N: Number(ratio.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["affected_area_ft2", "coverage_ft2_per_gal", "tank_size_gal", "mode", "oz_per_gal", "ratio_N"], r);
    if (r.error) { oFin.textContent = r.error; for (const o of [oConc, oWater, oTank, oFills]) o.textContent = "-"; return; }
    oFin.textContent = fmt(r.finished_gal, 2) + " gal";
    oConc.textContent = fmt(r.concentrate_oz, 2) + " oz (" + fmt(r.conc_oz_per_gal, 2) + " oz/gal)";
    oWater.textContent = fmt(r.water_gal, 2) + " gal";
    oTank.textContent = fmt(r.per_tank_conc_oz, 2) + " oz concentrate";
    oFills.textContent = String(r.tanks_needed);
  }, DEBOUNCE_MS);
  for (const el of [area.input, cov.input, tank.input, mode.select, oz.input, ratio.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["antimicrobial-dilution"] = renderAntimicrobialDilution;

// --- air-sample-volume: Air Sample Run Time and Volume ---
//
// run_time_min = target_volume / flow; total_volume = target * count;
// total_time = run_time * count (sequential on one pump).
// dims: in { flow_rate_lpm: L^3 T^-1, target_volume_L: L^3, sample_count: dimensionless }
//        out: { run_time_min: T, run_time_sec: T, total_volume_L: L^3, total_time_min: T }
// (Target volume L^3 over flow L^3 T^-1 = time T; the count is dimensionless.)
export function computeAirSampleVolume({ flow_rate_lpm, target_volume_L, sample_count = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const flow = Number(flow_rate_lpm) || 0;
  const vol = Number(target_volume_L) || 0;
  const count = Math.round(Number(sample_count) || 0);
  if (!(flow > 0)) return { error: "Flow rate must be positive (L/min)." };
  if (!(vol > 0)) return { error: "Target volume must be positive (L)." };
  if (!(count >= 1)) return { error: "Sample count must be at least 1." };
  const runMin = vol / flow;
  const runSec = runMin * 60;
  const totalVol = vol * count;
  const totalMin = runMin * count;
  return {
    run_time_min: runMin,
    run_time_sec: runSec,
    total_volume_L: totalVol,
    total_time_min: totalMin,
    note: "The calibrated flow on the rotameter governs, not the pump's nominal rating. The cassette manufacturer's instructions and ASTM D7391 set the acceptable volume window for the medium - over-sampling overloads the trap, under-sampling misses low counts. An AIHA-accredited laboratory governs the analysis. Standard event design is at least one outdoor control plus one sample per affected area.",
  };
}

export const airSampleVolumeExample = {
  inputs: { flow_rate_lpm: 15, target_volume_L: 75, sample_count: 3 },
  expectedRange: { run_time_min: { min: 4.99, max: 5.01 }, total_volume_L: { min: 224.9, max: 225.1 } },
};

function renderAirSampleVolume(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: ASTM D7391 (spore-trap method) and the cassette manufacturer's instructions set the acceptable sampled-volume window; an AIHA-accredited laboratory governs the analysis. Run time = target volume / calibrated flow.";
  const flow = makeNumber("Pump flow (L/min, calibrated)", "as-flow", { step: "any", min: "0" });
  const vol = makeNumber("Target volume per cassette (L)", "as-vol", { step: "any", min: "0" });
  const count = makeNumber("Cassettes in the event (incl. outdoor control)", "as-count", { step: "1", min: "1" });
  for (const f of [flow, vol, count]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { flow.input.value = "15"; vol.input.value = "75"; count.input.value = "3"; update(); });
  const oRun = makeOutputLine(outputRegion, "Run time per cassette", "as-out-run");
  const oTotVol = makeOutputLine(outputRegion, "Total sampled volume", "as-out-totvol");
  const oTotTime = makeOutputLine(outputRegion, "Total pump time (sequential)", "as-out-tottime");
  const update = debounce(() => {
    const r = computeAirSampleVolume({
      flow_rate_lpm: Number(flow.input.value) || 0,
      target_volume_L: Number(vol.input.value) || 0,
      sample_count: Number(count.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["flow_rate_lpm", "target_volume_L", "sample_count"], r);
    if (r.error) { oRun.textContent = r.error; oTotVol.textContent = "-"; oTotTime.textContent = "-"; return; }
    oRun.textContent = fmt(r.run_time_min, 2) + " min (" + fmt(r.run_time_sec, 0) + " s)";
    oTotVol.textContent = fmt(r.total_volume_L, 0) + " L";
    oTotTime.textContent = fmt(r.total_time_min, 1) + " min";
  }, DEBOUNCE_MS);
  for (const el of [flow.input, vol.input, count.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["air-sample-volume"] = renderAirSampleVolume;

// =====================================================================
// spec-v119: wood-emc (Group D) - equilibrium moisture content of wood from
// air temperature and relative humidity, via the USDA Forest Products Lab
// (Hailwood-Horrobin) sorption equation. The moisture content wood drifts
// toward at given conditions - the reference for a restoration drying goal.
// =====================================================================

// dims: in { temperature_F: T, rh_pct: dimensionless } out: { emc_pct: dimensionless }
export function computeWoodEmc({ temperature_F = 0, rh_pct = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(Number(temperature_F) >= 30 && Number(temperature_F) <= 212)) return { error: "The Wood Handbook EMC fit covers 30 to 212 F; enter the air temperature." };
  if (rh_pct < 0 || rh_pct > 100) return { error: "Relative humidity must be between 0 and 100 percent." };
  const T = temperature_F;
  const h = rh_pct / 100;
  const W = 330 + 0.452 * T + 0.00415 * T * T;
  const K = 0.791 + 0.000463 * T - 0.000000844 * T * T;
  const K1 = 6.34 + 0.000775 * T - 0.0000935 * T * T;
  const K2 = 1.09 + 0.0284 * T - 0.0000904 * T * T;
  const Kh = K * h;
  if (!(W > 0) || Kh >= 1) return { error: "Inputs fall outside the sorption model's valid range." };
  const term1 = Kh / (1 - Kh);
  const num = K1 * Kh + 2 * K1 * K2 * Kh * Kh;
  const den = 1 + K1 * Kh + K1 * K2 * Kh * Kh;
  const emc_pct = (1800 / W) * (term1 + num / den);
  if (!Number.isFinite(emc_pct)) return { error: "EMC is not a finite value." };
  return {
    emc_pct,
    note: "Equilibrium moisture content (EMC) is the moisture content wood drifts toward at a given temperature and relative humidity, from the USDA Forest Products Laboratory (Hailwood-Horrobin) sorption equation. It is the target a restoration drying setup moves a material toward - lower the air's RH (dehumidify) to lower the EMC and the wood follows. The exact value varies by species and history; the IICRC S500 dry standard and the dry, unaffected reference reading (not a single computed number) govern when a material is called 'dry.'",
  };
}
export const woodEmcExample = { inputs: { temperature_F: 70, rh_pct: 50 } };

function renderWoodEmc(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: USDA Forest Products Laboratory Wood Handbook (Hailwood-Horrobin sorption equation, by name, not reproduced) with its four temperature polynomials W, K, K1, K2 (T in degrees F). The exact EMC varies by species; the IICRC S500 dry standard and the unaffected reference reading govern.";
  const temp = makeNumber("Air temperature (°F)", "emc-t", { step: "any" });
  const rh = makeNumber("Relative humidity (%)", "emc-rh", { step: "any", min: "0", max: "100" });
  for (const f of [temp, rh]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { temp.input.value = "70"; rh.input.value = "50"; update(); });
  const oE = makeOutputLine(outputRegion, "Equilibrium moisture content", "emc-out-e");
  const oN = makeOutputLine(outputRegion, "Note", "emc-out-n");
  const update = debounce(() => {
    const r = computeWoodEmc({ temperature_F: Number(temp.input.value) || 0, rh_pct: Number(rh.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["temperature_F", "rh_pct"], r);
    if (r.error) { oE.textContent = r.error; oN.textContent = "-"; return; }
    oE.textContent = fmt(r.emc_pct, 1) + "%";
    oN.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const el of [temp.input, rh.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["wood-emc"] = renderWoodEmc;

// =====================================================================
// spec-v136..v140 (Group D) - the on-arrival water-loss bench: the
// flood-cut demolition takeoff, the overhead collapse screen, the
// dehumidifier field derate, the S500 class-of-loss screen, and the
// desiccant process-airflow sizing. All lazy-loaded, absent from home
// first paint. IICRC S500 referenced by name; the meter, the inspector,
// and the manufacturer's performance map govern, not these screens.
// =====================================================================

// --- spec-v136: flood-cut-takeoff (Group D) ---
// Wicking-height flood cut turned into the demolition takeoff a tech
// writes on the wall before the saw comes out. Pure wall geometry; the
// moisture meter sets the cut line, not a round number.
// dims: in { wall_perimeter_ft: L, cut_height_in: L, removed_faces: dimensionless, has_insulation: dimensionless, has_baseboard: dimensionless }
//        out: { cut_line_lf: L, drywall_sf: L^2, drywall_sheets: dimensionless, insulation_sf: L^2, baseboard_lf: L }
export function computeFloodCutTakeoff({ wall_perimeter_ft = 0, cut_height_in = 24, removed_faces = 1, has_insulation = 1, has_baseboard = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(removed_faces) !== 1 && Number(removed_faces) !== 2) return { error: "Removed faces is 1 (one side of the wall) or 2 (both sides)." };
  const perim = Number(wall_perimeter_ft) || 0;
  const cut = Number(cut_height_in) || 0;
  const faces = Number(removed_faces) || 0;
  if (!(perim > 0)) return { error: "Wall perimeter must be positive (ft)." };
  if (!(cut > 0)) return { error: "Cut height must be positive (in)." };
  if (!(faces >= 1)) return { error: "Removed faces must be at least 1." };
  const ins = has_insulation ? 1 : 0;
  const base = has_baseboard ? 1 : 0;
  const cut_height_ft = cut / 12;
  // Both faces open means a score cut and a baseboard run on EACH side of the wall.
  const cut_line_lf = perim * Number(removed_faces);
  const drywall_sf = perim * cut_height_ft * faces;
  const drywall_sheets = Math.ceil(drywall_sf / 32 - 1e-9); // standard 4x8 sheet = 32 ft^2
  const insulation_sf = ins ? perim * cut_height_ft : 0;
  const baseboard_lf = base ? perim * Number(removed_faces) : 0;
  return { cut_line_lf, drywall_sf, drywall_sheets, insulation_sf, baseboard_lf };
}
export const floodCutTakeoffExample = { inputs: { wall_perimeter_ft: 60, cut_height_in: 24, removed_faces: 1, has_insulation: 1, has_baseboard: 1 } };

function renderFloodCutTakeoff(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Flood-cut demolition takeoff geometry per IICRC S500 practice, by name (not reproduced): cut a few inches above the highest moisture-meter reading. drywall_sf = perimeter * (cut_height_in/12) * faces; standard 4x8 board = 32 ft^2. The moisture meter governs the cut line, not a round number.";
  const perim = makeNumber("Affected wall run / perimeter (ft)", "fct-p", { step: "any", min: "0" });
  const cut = makeNumber("Flood-cut height above floor (in)", "fct-h", { step: "any", min: "0", value: "24" });
  cut.input.value = "24";
  const faces = makeNumber("Board faces opened (1, or 2 for a wet partition)", "fct-f", { step: "1", min: "1", value: "1" });
  faces.input.value = "1";
  const ins = makeCheckbox("Cavity insulation present", "fct-i", true);
  const base = makeCheckbox("Baseboard / trim to pull", "fct-b", true);
  for (const f of [perim, cut, faces, ins, base]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { perim.input.value = "60"; cut.input.value = "24"; faces.input.value = "1"; ins.input.checked = true; base.input.checked = true; update(); });
  const oCut = makeOutputLine(outputRegion, "Score-cut line", "fct-out-cut");
  const oBoard = makeOutputLine(outputRegion, "Drywall removed", "fct-out-board");
  const oSheets = makeOutputLine(outputRegion, "Replacement 4x8 sheets", "fct-out-sheets");
  const oIns = makeOutputLine(outputRegion, "Cavity insulation removed", "fct-out-ins");
  const oBase = makeOutputLine(outputRegion, "Baseboard to pull", "fct-out-base");
  const update = debounce(() => {
    const r = computeFloodCutTakeoff({
      wall_perimeter_ft: Number(perim.input.value) || 0,
      cut_height_in: Number(cut.input.value) || 0,
      removed_faces: Number(faces.input.value) || 0,
      has_insulation: ins.input.checked ? 1 : 0,
      has_baseboard: base.input.checked ? 1 : 0,
    }); stepsFor(outputRegion, inputRegion, ["wall_perimeter_ft", "cut_height_in", "removed_faces", "has_insulation", "has_baseboard"], r);
    if (r.error) { oCut.textContent = r.error; oBoard.textContent = "-"; oSheets.textContent = "-"; oIns.textContent = "-"; oBase.textContent = "-"; return; }
    oCut.textContent = fmt(r.cut_line_lf, 0) + " lf";
    oBoard.textContent = fmt(r.drywall_sf, 0) + " ft^2";
    oSheets.textContent = r.drywall_sheets + " sheet(s)";
    oIns.textContent = r.insulation_sf > 0 ? fmt(r.insulation_sf, 0) + " ft^2" : "none";
    oBase.textContent = r.baseboard_lf > 0 ? fmt(r.baseboard_lf, 0) + " lf" : "none";
  }, DEBOUNCE_MS);
  for (const el of [perim.input, cut.input, faces.input, ins.input, base.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["flood-cut-takeoff"] = renderFloodCutTakeoff;

// --- spec-v137: ceiling-water-load (Group D) ---
// Trapped overhead water turned into the distributed load and the
// drain-before-entry call. A foot of water is 62.4 psf; wet gypsum lets
// go well below any structural rating. The threshold is an editable
// screen, not a code capacity.
// dims: in { pooled_area_ft2: L^2, avg_depth_in: L, threshold_psf: M L^-2 }
//        out: { water_volume_gal: L^3, water_weight_lb: M, load_psf: M L^-2, drain_first: dimensionless }
export function computeCeilingWaterLoad({ pooled_area_ft2 = 0, avg_depth_in = 0, threshold_psf = 5 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const area = Number(pooled_area_ft2) || 0;
  const depth = Number(avg_depth_in) || 0;
  const thr = Number(threshold_psf) || 0;
  if (!(area > 0)) return { error: "Pooled area must be positive (ft2)." };
  if (!(depth > 0)) return { error: "Average depth must be positive (in)." };
  const depth_ft = depth / 12;
  const water_volume_gal = area * depth_ft * (1728 / 231); // 1 ft^3 = 7.48052 gal
  const water_weight_lb = area * depth_ft * 62.4;      // water ~ 62.4 lb/ft^3
  const load_psf = depth_ft * 62.4;                    // distributed load, depth-only
  const drain_first = load_psf > thr;
  return { water_volume_gal, water_weight_lb, load_psf, drain_first };
}
export const ceilingWaterLoadExample = { inputs: { pooled_area_ft2: 20, avg_depth_in: 2, threshold_psf: 5 } };

function renderCeilingWaterLoad(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Hydrostatic load load_psf = (depth_in/12) * 62.4, with water at ~62.4 lb/ft^3 and 7.48052 gal/ft^3. IICRC S500 safety practice, by name. The threshold is an editable drain-first screen, NOT a code capacity - the fastening, span, and a structural engineer govern.";
  const area = makeNumber("Bulging / saturated ceiling area (ft²)", "cwl-a", { step: "any", min: "0" });
  const depth = makeNumber("Average trapped water depth (in)", "cwl-d", { step: "any", min: "0" });
  const thr = makeNumber("Drain-first screen load (psf, editable)", "cwl-t", { step: "any", min: "0", value: "5" });
  thr.input.value = "5";
  for (const f of [area, depth, thr]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "20"; depth.input.value = "2"; thr.input.value = "5"; update(); });
  const oLoad = makeOutputLine(outputRegion, "Distributed load", "cwl-out-load");
  const oWt = makeOutputLine(outputRegion, "Total trapped weight", "cwl-out-wt");
  const oVol = makeOutputLine(outputRegion, "Trapped water volume", "cwl-out-vol");
  const oFlag = makeOutputLine(outputRegion, "Drain before working beneath?", "cwl-out-flag");
  const update = debounce(() => {
    const r = computeCeilingWaterLoad({
      pooled_area_ft2: Number(area.input.value) || 0,
      avg_depth_in: Number(depth.input.value) || 0,
      threshold_psf: Number(thr.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["pooled_area_ft2", "avg_depth_in", "threshold_psf"], r);
    if (r.error) { oLoad.textContent = r.error; oWt.textContent = "-"; oVol.textContent = "-"; oFlag.textContent = "-"; return; }
    oLoad.textContent = fmt(r.load_psf, 1) + " lb/ft^2";
    oWt.textContent = fmt(r.water_weight_lb, 0) + " lb";
    oVol.textContent = fmt(r.water_volume_gal, 1) + " gal";
    oFlag.textContent = r.drain_first ? "YES - punch-drain from a safe distance first" : "below screen - still verify the fastening";
  }, DEBOUNCE_MS);
  for (const el of [area.input, depth.input, thr.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["ceiling-water-load"] = renderCeilingWaterLoad;

// --- spec-v138: dehumidifier-derate (Group D) ---
// Nameplate AHAM pints derated to field output at the current chamber
// grain depression, and the honest unit count that follows - which goes
// UP, not down, as the chamber dries (the classic drying plateau). The
// operator reads the derate off the unit's own performance curve.
// dims: in { aham_pints_per_day: L^3 T^-1, derate_factor: dimensionless, required_pints_per_day: L^3 T^-1 }
//        out: { effective_pints: M T^-1, units_by_nameplate: dimensionless, units_by_field: dimensionless, shortfall_units: dimensionless }
export function computeDehumidifierDerate({ aham_pints_per_day = 0, derate_factor = 0.5, required_pints_per_day = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const aham = Number(aham_pints_per_day) || 0;
  const derate = Number(derate_factor) || 0;
  const demand = Number(required_pints_per_day) || 0;
  if (!(aham > 0)) return { error: "AHAM nameplate rating must be positive (pints/day)." };
  if (!(demand > 0)) return { error: "Required removal must be positive (pints/day)." };
  if (!(derate > 0 && derate <= 1)) return { error: "Derate factor must be in (0, 1]." };
  const effective_pints = aham * derate;
  const units_by_nameplate = Math.ceil(demand / aham - 1e-9);
  const units_by_field = Math.ceil(demand / effective_pints - 1e-9);
  const shortfall_units = units_by_field - units_by_nameplate;
  return { effective_pints, units_by_nameplate, units_by_field, shortfall_units };
}
export const dehumidifierDerateExample = { inputs: { aham_pints_per_day: 130, derate_factor: 0.5, required_pints_per_day: 300 } };

function renderDehumidifierDerate(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IICRC S500 cautions that the AHAM nameplate (a high-grain-depression test condition) overstates field output as the chamber dries, by name. effective = nameplate * derate; the derate is read off the unit's published performance curve at the measured chamber GPP. The curve and psychrometric reality govern; this carries the multiplication and the count.";
  const aham = makeNumber("Nameplate AHAM rating (pints/day)", "ddr-a", { step: "any", min: "0", value: "130" });
  aham.input.value = "130";
  const derate = makeNumber("Derate factor (0-1, off the unit's curve)", "ddr-d", { step: "any", min: "0", max: "1", value: "0.5" });
  derate.input.value = "0.5";
  const demand = makeNumber("Required removal (pints/day)", "ddr-r", { step: "any", min: "0" });
  for (const f of [aham, derate, demand]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { aham.input.value = "130"; derate.input.value = "0.5"; demand.input.value = "300"; update(); });
  const oEff = makeOutputLine(outputRegion, "Field-effective output per unit", "ddr-out-eff");
  const oNom = makeOutputLine(outputRegion, "Units by nameplate (optimistic)", "ddr-out-nom");
  const oField = makeOutputLine(outputRegion, "Units by field output (honest)", "ddr-out-field");
  const oShort = makeOutputLine(outputRegion, "Shortfall the nameplate hides", "ddr-out-short");
  const update = debounce(() => {
    const r = computeDehumidifierDerate({
      aham_pints_per_day: Number(aham.input.value) || 0,
      derate_factor: Number(derate.input.value) || 0,
      required_pints_per_day: Number(demand.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["aham_pints_per_day", "derate_factor", "required_pints_per_day"], r);
    if (r.error) { oEff.textContent = r.error; oNom.textContent = "-"; oField.textContent = "-"; oShort.textContent = "-"; return; }
    oEff.textContent = fmt(r.effective_pints, 0) + " " + (fmt(r.effective_pints, 0) === "1" ? "pint" : "pints") + "/day";
    oNom.textContent = r.units_by_nameplate + " unit(s)";
    oField.textContent = r.units_by_field + " unit(s)";
    oShort.textContent = (r.shortfall_units > 0 ? "+" : "") + r.shortfall_units + " unit(s)";
  }, DEBOUNCE_MS);
  for (const el of [aham.input, derate.input, demand.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["dehumidifier-derate"] = renderDehumidifierDerate;

// --- spec-v139: class-of-loss-screen (Group D) ---
// Wetted-surface field read turned into a candidate S500 Class of water
// intrusion - the input every drying-load tile already assumes - plus
// the matching per-class evaporation factor to feed evaporation-load.
// A deterministic screen, not a verdict; the inspector and the moisture
// map govern the classification.
// IICRC S500 (4th ed. 2015 and 5th ed. 2021) classifies by the WET SHARE of the combined floor, wall
// and ceiling surface in the affected area: Class 1 under 5%, Class 2 5-40%, Class 3 over 40%; Class 4
// is the specialty low-evaporation case. Until 2026-09-25 this used the pre-2015 rules (floor >= 40% ->
// Class 2, wick over 24 in or walls >= 40% -> Class 3), which read a room with 30% of its floor and 30%
// of its walls wet as Class 1. Room areas are optional; without them the shares are weighted by a
// 12 x 12 x 8 ft room (floor 144, walls 384, ceiling 144 ft2). Wick height is kept for the record only.
// dims: in { floor_wet_fraction: dimensionless, wall_wet_fraction: dimensionless, wick_height_ft: L, low_evap_materials: dimensionless, ceiling_wet_fraction: dimensionless, floor_area_ft2: L^2, wall_area_ft2: L^2, ceiling_area_ft2: L^2 }
//        out: { water_class: dimensionless, rationale: dimensionless, evap_factor_gal_ft2: dimensionless, wet_share_pct: dimensionless, wick_height_ft: L }
export function computeWaterClassScreen({ floor_wet_fraction = 0, wall_wet_fraction = 0, wick_height_ft = 0, low_evap_materials = 0, ceiling_wet_fraction = 0, floor_area_ft2 = 0, wall_area_ft2 = 0, ceiling_area_ft2 = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const floor = Number(floor_wet_fraction);
  const wall = Number(wall_wet_fraction);
  const ceil = Number(ceiling_wet_fraction) || 0;
  const wick = Number(wick_height_ft);
  if (!(floor >= 0 && floor <= 1)) return { error: "Floor wet fraction must be in [0, 1]." };
  if (!(wall >= 0 && wall <= 1)) return { error: "Wall wet fraction must be in [0, 1]." };
  if (!(ceil >= 0 && ceil <= 1)) return { error: "Ceiling wet fraction must be in [0, 1]." };
  if (!(wick >= 0)) return { error: "Wick height must be non-negative (ft)." };
  const Fa = Number(floor_area_ft2) || 0, Wa = Number(wall_area_ft2) || 0, Ca = Number(ceiling_area_ft2) || 0;
  if (Fa < 0 || Wa < 0 || Ca < 0) return { error: "Room areas cannot be negative (ft2)." };
  // A partly entered room used to weight the blank surfaces at zero, so fully wet walls dropped out.
  if (Fa + Wa + Ca > 0 && ((floor > 0 && !(Fa > 0)) || (wall > 0 && !(Wa > 0)) || (ceil > 0 && !(Ca > 0)))) return { error: "Enter the area of every surface that is wet (floor, wall, ceiling), or leave all three areas blank to use a typical room's proportions." };
  const useRoom = Fa + Wa + Ca > 0;
  const F = useRoom ? Fa : 144, W = useRoom ? Wa : 384, C = useRoom ? Ca : 144;
  const wet_share_pct = (floor * F + wall * W + ceil * C) / (F + W + C) * 100;
  const basis = useRoom ? "the entered room areas" : "a 12 x 12 x 8 ft room's proportions (enter the room areas for your own)";
  const lowEvap = low_evap_materials ? 1 : 0;
  let water_class, rationale;
  if (lowEvap) {
    water_class = 4;
    rationale = "Low-evaporation materials wet (hardwood, plaster, lightweight concrete, masonry) - specialty Class 4 drying regardless of the wet share.";
  } else if (wet_share_pct > 40) {
    water_class = 3;
    rationale = "More than 40% of the combined floor, wall and ceiling surface is wet (" + wet_share_pct.toFixed(1) + "%, by " + basis + ") - Class 3, the greatest absorption and evaporation load.";
  } else if (wet_share_pct >= 5) {
    water_class = 2;
    rationale = "5 to 40% of the combined floor, wall and ceiling surface is wet (" + wet_share_pct.toFixed(1) + "%, by " + basis + ") - Class 2, significant absorption.";
  } else {
    water_class = 1;
    rationale = "Less than 5% of the combined floor, wall and ceiling surface is wet (" + wet_share_pct.toFixed(1) + "%, by " + basis + ") - Class 1, least absorption.";
  }
  const evap_factor_gal_ft2 = WATER_CLASS_LOAD_GAL_FT2[water_class];
  return { water_class, rationale, evap_factor_gal_ft2, wet_share_pct, wick_height_ft: wick };
}
export const waterClassScreenExample = { inputs: { floor_wet_fraction: 1.0, wall_wet_fraction: 0.30, wick_height_ft: 1.5, low_evap_materials: 0 } };

function renderWaterClassScreen(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IICRC S500 (4th ed. 2015 / 5th ed. 2021) class definitions by name (not reproduced; percentages as published in trade summaries), keyed to the wet share of the combined floor, wall and ceiling surface: under 5% Class 1, 5-40% Class 2, over 40% Class 3; low-evaporation materials Class 4. The pre-2015 floor and 24 in wick rules no longer define the class. The inspector's classification and a moisture map govern; this proposes a Class and states the rationale.";
  const floor = makeNumber("Floor area wet (fraction 0-1)", "cls-floor", { step: "any", min: "0", max: "1" });
  const wall = makeNumber("Wall area wet (fraction 0-1)", "cls-wall", { step: "any", min: "0", max: "1" });
  const wick = makeNumber("Highest wicking up the walls (ft)", "cls-wick", { step: "any", min: "0" });
  const ceil = makeNumber("Ceiling area wet (fraction 0-1)", "cls-ceil", { step: "any", min: "0", max: "1" });
  const fa = makeNumber("Floor area (ft2, optional)", "cls-fa", { step: "any", min: "0" });
  const wa = makeNumber("Wall area (ft2, optional)", "cls-wa", { step: "any", min: "0" });
  const ca = makeNumber("Ceiling area (ft2, optional)", "cls-ca", { step: "any", min: "0" });
  const lowEvap = makeCheckbox("Low-evaporation materials wet (hardwood / plaster / masonry)", "cls-le", false);
  for (const f of [floor, wall, ceil, fa, wa, ca, wick, lowEvap]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { floor.input.value = "1.0"; wall.input.value = "0.30"; wick.input.value = "1.5"; lowEvap.input.checked = false; update(); });
  const oClass = makeOutputLine(outputRegion, "Candidate water class", "cls-out-class");
  const oWhy = makeOutputLine(outputRegion, "Rationale", "cls-out-why");
  const oFactor = makeOutputLine(outputRegion, "Evaporation load factor (feeds evaporation-load)", "cls-out-factor");
  const update = debounce(() => {
    const r = computeWaterClassScreen({
      floor_wet_fraction: Number(floor.input.value) || 0,
      wall_wet_fraction: Number(wall.input.value) || 0,
      wick_height_ft: Number(wick.input.value) || 0,
      low_evap_materials: lowEvap.input.checked ? 1 : 0,
      ceiling_wet_fraction: Number(ceil.input.value) || 0,
      floor_area_ft2: Number(fa.input.value) || 0, wall_area_ft2: Number(wa.input.value) || 0, ceiling_area_ft2: Number(ca.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["floor_wet_fraction", "wall_wet_fraction", "wick_height_ft", "low_evap_materials", "ceiling_wet_fraction", "floor_area_ft2", "wall_area_ft2", "ceiling_area_ft2"], r);
    if (r.error) { oClass.textContent = r.error; oWhy.textContent = "-"; oFactor.textContent = "-"; return; }
    oClass.textContent = "Class " + r.water_class;
    oWhy.textContent = r.rationale;
    oFactor.textContent = r.evap_factor_gal_ft2 + " gal/ft^2";
  }, DEBOUNCE_MS);
  for (const el of [floor.input, wall.input, ceil.input, fa.input, wa.input, ca.input, wick.input, lowEvap.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["class-of-loss-screen"] = renderWaterClassScreen;

// --- spec-v140: desiccant-airflow-sizing (Group D) ---
// Desiccant dehumidifier sized by process airflow - the deep / low-temp
// drying path the refrigerant sizing never covers, from the same
// psychrometric mass balance grains-removed uses in reverse. The
// performance map governs the achievable depression; reactivation air
// ducts outside.
// dims: in { required_pints_per_day: L^3 T^-1, design_grain_depression: dimensionless, nameplate_process_cfm: L^3 T^-1 }
//        out: { lb_per_hr: M T^-1, process_cfm: L^3 T^-1, units_needed: dimensionless }
export function computeDesiccantAirflow({ required_pints_per_day = 0, design_grain_depression = 60, nameplate_process_cfm = 2000 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const demand = Number(required_pints_per_day) || 0;
  const depression = Number(design_grain_depression) || 0;
  const nameplate = Number(nameplate_process_cfm) || 0;
  if (!(demand > 0)) return { error: "Required removal must be positive (pints/day)." };
  if (!(depression > 0)) return { error: "Design grain depression must be positive." };
  if (!(nameplate > 0)) return { error: "Nameplate process airflow must be positive (cfm)." };
  // 1.043 lb/pint water; 4.5 = 60 min/hr * 0.075 lb/ft^3 standard air; 7000 grains/lb.
  const lb_per_hr = (demand * 1.043) / 24;
  const process_cfm = (lb_per_hr * 7000) / (4.5 * depression);
  const units_needed = Math.ceil(process_cfm / nameplate - 1e-9);
  return { lb_per_hr, process_cfm, units_needed };
}
export const desiccantAirflowExample = { inputs: { required_pints_per_day: 300, design_grain_depression: 60, nameplate_process_cfm: 2000 } };

function renderDesiccantAirflow(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Psychrometric mass balance, desiccant process-airflow method, by name (IICRC S500). process_cfm = lb/hr * 7000 / (4.5 * depression), with 4.5 = 60 min/hr * 0.075 lb/ft^3 standard air, 7000 grains/lb, 1.043 lb/pint. The manufacturer's performance map and chamber conditions govern the achievable depression; reactivation exhaust air must be ducted outside.";
  const demand = makeNumber("Water-removal demand (pints/day)", "des-r", { step: "any", min: "0" });
  const depression = makeNumber("Design grain depression (grains/lb across the wheel)", "des-g", { step: "any", min: "0", value: "60" });
  depression.input.value = "60";
  const nameplate = makeNumber("Candidate unit process airflow (cfm)", "des-n", { step: "any", min: "0", value: "2000" });
  nameplate.input.value = "2000";
  for (const f of [demand, depression, nameplate]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { demand.input.value = "300"; depression.input.value = "60"; nameplate.input.value = "2000"; update(); });
  const oRate = makeOutputLine(outputRegion, "Removal rate", "des-out-rate");
  const oCfm = makeOutputLine(outputRegion, "Required process airflow", "des-out-cfm");
  const oUnits = makeOutputLine(outputRegion, "Desiccant units needed", "des-out-units");
  const update = debounce(() => {
    const r = computeDesiccantAirflow({
      required_pints_per_day: Number(demand.input.value) || 0,
      design_grain_depression: Number(depression.input.value) || 0,
      nameplate_process_cfm: Number(nameplate.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["required_pints_per_day", "design_grain_depression", "nameplate_process_cfm"], r);
    if (r.error) { oRate.textContent = r.error; oCfm.textContent = "-"; oUnits.textContent = "-"; return; }
    oRate.textContent = fmt(r.lb_per_hr, 2) + " lb/hr";
    oCfm.textContent = fmt(r.process_cfm, 0) + " cfm";
    oUnits.textContent = r.units_needed + " unit(s)";
  }, DEBOUNCE_MS);
  for (const el of [demand.input, depression.input, nameplate.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["desiccant-airflow-sizing"] = renderDesiccantAirflow;

// =====================================================================
// spec-v189..v198: water-damage restoration second/third pass (Group D).
// Closes the structural-drying loop (balance, bound water, completion
// projection), the antimicrobial dwell/keep-wet reference, the S500
// carpet and category decisions, occupied-space hydroxyl deodorization,
// and injection wall-cavity drying. All lazy-loaded; absent from the
// home first paint. ANSI/IICRC S500/S520/S700 govern.
// =====================================================================

// --- spec-v189: Drying-system balance (`drying-balance`) ---
// balance_ppd = installed - evap; ratio = installed / evap; verdict from
// the ratio against the target margin (default 1.2).
// dims: in { evap_load_ppd: L^3 T^-1, installed_ppd: L^3 T^-1, target_margin: dimensionless } out: { balance_ppd: L^3 T^-1, ratio: dimensionless, add_ppd: L^3 T^-1 }
export function computeDryingBalance({ evap_load_ppd = 0, installed_ppd = 0, target_margin = 1.2 } = {}) {
  const evap = Number(evap_load_ppd);
  const installed = Number(installed_ppd);
  let margin = Number(target_margin);
  if (!Number.isFinite(evap) || !Number.isFinite(installed) || !Number.isFinite(margin)) return { error: "Inputs must be finite numbers." };
  if (!(evap > 0)) return { error: "Evaporation load must be positive (pints/day)." };
  if (!(installed > 0)) return { error: "Installed dehumidification capacity must be positive (pints/day)." };
  // A supplied out-of-range value was quietly replaced until 2026-11-15; blank still defaults.
  if (target_margin != null && target_margin !== "" && !(margin > 0)) return { error: "The capacity margin must be above 0 (1.2 default)." };
  if (!(margin > 0)) margin = 1.2;
  // A margin is a multiplier of at least 1 (1.2 = 20% over); below 1 is a deficit called balanced,
  // and 120 is a percent typed as a multiplier. Both were accepted until 2026-10-03.
  if (margin < 1 || margin > 5) return { error: "Target margin is a multiplier from 1 to 5 (1.2 for 20% over the load)." };
  const balance = installed - evap;
  const ratio = installed / evap;
  let verdict;
  let add_ppd = 0;
  if (ratio >= margin * (1 - 1e-9)) {
    verdict = "Balanced with margin.";
  } else if (ratio >= 1 - 1e-9) {
    verdict = "Meeting the load with no margin - add capacity or improve airflow.";
    add_ppd = margin * evap - installed;
  } else {
    verdict = "Deficit - chamber over-humidifying; add capacity.";
    add_ppd = margin * evap - installed;
  }
  return {
    balance_ppd: Number.isFinite(balance) ? balance : null,
    ratio: Number.isFinite(ratio) ? ratio : null,
    verdict,
    add_ppd: add_ppd > 0 ? add_ppd : 0,
    note: "Field dehumidification capacity falls below the AHAM nameplate as the air dries. The restorer's daily monitoring governs. IICRC S500 governs.",
  };
}
export const dryingBalanceExample = { inputs: { evap_load_ppd: 200, installed_ppd: 260, target_margin: 1.2 } };

function renderDryingBalance(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Balanced-drying-system principle (ANSI/IICRC S500), by name. A balanced system keeps installed dehumidification at or above the evaporation load with margin. Field capacity is below the AHAM nameplate as grain depression falls; the restorer's daily monitoring governs equipment adjustments.";
  const evap = makeNumber("Evaporation load (pints/day, from evaporation-load)", "db-evap", { step: "any", min: "0" });
  const installed = makeNumber("Installed dehu capacity (pints/day; field, not AHAM)", "db-inst", { step: "any", min: "0" });
  const margin = makeNumber("Target capacity-to-load ratio", "db-margin", { step: "any", min: "0" });
  for (const f of [evap, installed, margin]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { evap.input.value = "200"; installed.input.value = "260"; margin.input.value = "1.2"; update(); });
  const oBal = makeOutputLine(outputRegion, "Balance", "db-out-bal");
  const oRatio = makeOutputLine(outputRegion, "Capacity-to-load ratio", "db-out-ratio");
  const oVerdict = makeOutputLine(outputRegion, "Verdict", "db-out-verdict");
  const update = debounce(() => {
    const r = computeDryingBalance({ evap_load_ppd: Number(evap.input.value) || 0, installed_ppd: Number(installed.input.value) || 0, target_margin: margin.input.value === "" ? 1.2 : Number(margin.input.value) }); stepsFor(outputRegion, inputRegion, ["evap_load_ppd", "installed_ppd", "target_margin"], r);
    if (r.error) { oBal.textContent = r.error; oRatio.textContent = "-"; oVerdict.textContent = "-"; return; }
    oBal.textContent = fmt(r.balance_ppd, 0) + " ppd";
    oRatio.textContent = fmt(r.ratio, 2);
    oVerdict.textContent = r.verdict + (r.add_ppd > 0 ? " Add about " + fmt(r.add_ppd, 0) + " ppd." : "");
  }, DEBOUNCE_MS);
  for (const el of [evap.input, installed.input, margin.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["drying-balance"] = renderDryingBalance;

// --- spec-v190: Bound water in wet materials (`bound-water`) ---
// dry_mass = volume * dry_density; water_lb = dry_mass * (mc_cur - mc_goal)/100;
// water_gal = water_lb / 8.34 (lb/gal).
// dims: in { material_volume_ft3: L^3, dry_density_lb_ft3: M L^-3, mc_current_pct: dimensionless, mc_goal_pct: dimensionless } out: { dry_mass_lb: M, water_lb: M, water_gal: L^3 }
export function computeBoundWater({ material_volume_ft3 = 0, dry_density_lb_ft3 = 0, mc_current_pct = 0, mc_goal_pct = 0 } = {}) {
  // A negative entry was accepted and changed the answer until 2026-11-15.
  if (["mc_goal_pct"].some((k) => Number(arguments[0]?.[k]) < 0)) return { error: "The goal moisture content cannot be negative (percent)." };
  const vol = Number(material_volume_ft3);
  const density = Number(dry_density_lb_ft3);
  const cur = Number(mc_current_pct);
  const goal = Number(mc_goal_pct);
  if (![vol, density, cur, goal].every(Number.isFinite)) return { error: "Inputs must be finite numbers." };
  if (!(vol > 0)) return { error: "Material volume must be positive (ft^3)." };
  if (!(density > 0)) return { error: "Dry density must be positive (lb/ft^3)." };
  if (!(cur > goal)) return { error: "Current moisture content must be above the goal." };
  const dryMass = vol * density;
  const waterLb = dryMass * (cur - goal) / 100;
  const waterGal = waterLb / 8.34;
  return {
    dry_mass_lb: Number.isFinite(dryMass) ? dryMass : null,
    water_lb: Number.isFinite(waterLb) ? waterLb : null,
    water_gal: Number.isFinite(waterGal) ? waterGal : null,
    note: "Moisture content is on a dry-weight basis (consistent with wood-emc). Dry density and material moisture vary by species and product; this is a planning estimate, not a gravimetric measurement. In-situ meter readings and IICRC S500 govern.",
  };
}
export const boundWaterExample = { inputs: { material_volume_ft3: 10, dry_density_lb_ft3: 32, mc_current_pct: 40, mc_goal_pct: 12 } };

function renderBoundWater(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Gravimetric water-mass relation (ANSI/IICRC S500), by name. Moisture content is dry-weight basis (consistent with wood-emc). Dry density and material moisture vary by species and product; meter readings and the restorer's judgment govern. This is a planning estimate, not a gravimetric measurement.";
  const vol = makeNumber("Material volume (ft³, area x thickness)", "bw-vol", { step: "any", min: "0" });
  const density = makeNumber("Oven-dry density (lb/ft³; softwood ~32, gypsum ~40)", "bw-den", { step: "any", min: "0" });
  const cur = makeNumber("Current moisture content (percent)", "bw-cur", { step: "any", min: "0" });
  const goal = makeNumber("Goal moisture content (percent)", "bw-goal", { step: "any", min: "0" });
  for (const f of [vol, density, cur, goal]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { vol.input.value = "10"; density.input.value = "32"; cur.input.value = "40"; goal.input.value = "12"; update(); });
  const oMass = makeOutputLine(outputRegion, "Oven-dry mass", "bw-out-mass");
  const oLb = makeOutputLine(outputRegion, "Water to evaporate", "bw-out-lb");
  const oGal = makeOutputLine(outputRegion, "Water volume", "bw-out-gal");
  const update = debounce(() => {
    const r = computeBoundWater({ material_volume_ft3: Number(vol.input.value) || 0, dry_density_lb_ft3: Number(density.input.value) || 0, mc_current_pct: Number(cur.input.value) || 0, mc_goal_pct: Number(goal.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["material_volume_ft3", "dry_density_lb_ft3", "mc_current_pct", "mc_goal_pct"], r);
    if (r.error) { oMass.textContent = r.error; oLb.textContent = "-"; oGal.textContent = "-"; return; }
    oMass.textContent = fmt(r.dry_mass_lb, 0) + " lb";
    oLb.textContent = fmt(r.water_lb, 1) + " lb";
    oGal.textContent = fmt(r.water_gal, 1) + " gal";
  }, DEBOUNCE_MS);
  for (const el of [vol.input, density.input, cur.input, goal.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["bound-water"] = renderBoundWater;

// --- spec-v193: Disinfectant contact (dwell) time reference (`disinfectant-dwell`) ---
const DISINFECTANT_DWELL = {
  quat: { label: "quaternary ammonium (quat)", contact: "10 min" },
  ahp: { label: "accelerated hydrogen peroxide (AHP)", contact: "1-5 min" },
  bleach: { label: "sodium hypochlorite (bleach solution)", contact: "10 min" },
  phenolic: { label: "phenolic", contact: "10 min" },
  botanical: { label: "botanical / thymol", contact: "10 min" },
};
// dims: in { product_class: dimensionless } out: { typical_contact_min: dimensionless, keep_wet_rule: dimensionless, pre_clean_rule: dimensionless, authority: dimensionless }
export function computeDisinfectantDwell({ product_class = "quat" } = {}) {
  const row = DISINFECTANT_DWELL[product_class];
  if (!row) return { error: "Unknown product class." };
  return {
    product_class: row.label,
    typical_contact_min: row.contact,
    keep_wet_rule: "Keep the surface visibly wet for the full contact time; re-apply if it dries.",
    pre_clean_rule: "Pre-clean to remove soil first; disinfectant cannot penetrate organic load.",
    authority: "The EPA-registered product label governs the exact dwell (FIFRA).",
  };
}
export const disinfectantDwellExample = { inputs: { product_class: "quat" } };

function renderDisinfectantDwell(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Antimicrobial contact-time principle (ANSI/IICRC S500 and S520), by name. Antimicrobials are EPA-registered pesticides whose label is the legal authority (FIFRA); the ranges shown are guidance and the specific product label governs the exact dwell. The surface must stay visibly wet for the full contact time, and disinfection requires pre-cleaning because product cannot penetrate soil.";
  const cls = makeSelect("Product class", "dd-cls", [
    { value: "quat", label: "Quaternary ammonium (quat)", selected: true },
    { value: "ahp", label: "Accelerated hydrogen peroxide (AHP)" },
    { value: "bleach", label: "Sodium hypochlorite (bleach solution)" },
    { value: "phenolic", label: "Phenolic" },
    { value: "botanical", label: "Botanical / thymol" },
  ]);
  inputRegion.appendChild(cls.wrap);
  attachExampleButton(inputRegion, () => { cls.select.value = "quat"; update(); });
  const oContact = makeOutputLine(outputRegion, "Typical wet contact time", "dd-out-contact");
  const oWet = makeOutputLine(outputRegion, "Keep-wet rule", "dd-out-wet");
  const oClean = makeOutputLine(outputRegion, "Pre-clean rule", "dd-out-clean");
  const oAuth = makeOutputLine(outputRegion, "Authority", "dd-out-auth");
  const update = debounce(() => {
    const r = computeDisinfectantDwell({ product_class: cls.select.value }); stepsFor(outputRegion, inputRegion, ["product_class"], r);
    if (r.error) { oContact.textContent = r.error; oWet.textContent = "-"; oClean.textContent = "-"; oAuth.textContent = "-"; return; }
    oContact.textContent = r.typical_contact_min;
    oWet.textContent = r.keep_wet_rule;
    oClean.textContent = r.pre_clean_rule;
    oAuth.textContent = r.authority;
  }, DEBOUNCE_MS);
  cls.select.addEventListener("input", update);
}
RESTORATION_RENDERERS["disinfectant-dwell"] = renderDisinfectantDwell;

// --- spec-v194: Carpet / cushion restore-vs-replace reference (`carpet-restore-replace`) ---
const WATER_CATEGORY_LABELS = {
  cat1: "Category 1 (clean)",
  cat2: "Category 2 (gray)",
  cat3: "Category 3 (black)",
};
// dims: in { water_category: dimensionless, component: dimensionless, delaminated: dimensionless } out: { decision: dimensionless, rationale: dimensionless }
export function computeCarpetRestoreReplace({ water_category = "cat1", component = "carpet", delaminated = 0 } = {}) {
  const cat = WATER_CATEGORY_LABELS[water_category];
  if (!cat) return { error: "Unknown water category." };
  if (component !== "carpet" && component !== "cushion") return { error: "Component must be carpet or cushion." };
  const delam = Number(delaminated) ? 1 : 0;
  let decision;
  let rationale;
  if (component === "carpet" && delam === 1) {
    decision = "Replace (delamination).";
    rationale = "Delaminated carpet is replaced regardless of category.";
  } else if (water_category === "cat3") {
    decision = "Remove and dispose (not restorable).";
    rationale = "Category 3 porous flooring is generally removed and disposed.";
  } else if (component === "cushion") {
    decision = "Typically remove and replace.";
    rationale = "Saturated cushion (pad) is usually removed; replacement costs less than drying.";
  } else if (water_category === "cat2") {
    decision = "Restorable case-by-case after cleaning and sanitizing.";
    rationale = "Category 2 carpet may be restored after cleaning; the cushion is removed.";
  } else {
    decision = "May be dried in place or floated and restored.";
    rationale = "Category 1 carpet that is not delaminated can usually be dried and saved.";
  }
  return {
    water_category: cat,
    decision,
    rationale,
    note: "A professional determination case by case: age, condition, contamination, customer agreement, and the AHJ all bear on it. IICRC S500 governs.",
  };
}
export const carpetRestoreReplaceExample = { inputs: { water_category: "cat1", component: "carpet", delaminated: 0 } };

function renderCarpetRestoreReplace(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Carpet and cushion restore-vs-replace mapping (ANSI/IICRC S500), by name. The decision is a professional determination case by case (age, condition, contamination, customer agreement, and the AHJ all bear on it). Delaminated carpet is replaced; saturated cushion in any category is typically removed; Category 3 porous flooring is generally removed and disposed.";
  const cat = makeSelect("Water category", "cr-cat", [
    { value: "cat1", label: "Category 1 (clean)", selected: true },
    { value: "cat2", label: "Category 2 (gray)" },
    { value: "cat3", label: "Category 3 (black)" },
  ]);
  const comp = makeSelect("Component", "cr-comp", [
    { value: "carpet", label: "Carpet", selected: true },
    { value: "cushion", label: "Cushion / pad" },
  ]);
  const delam = makeCheckbox("Carpet delamination present", "cr-delam");
  for (const f of [cat, comp, delam]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cat.select.value = "cat1"; comp.select.value = "carpet"; delam.input.checked = false; update(); });
  const oDec = makeOutputLine(outputRegion, "Decision", "cr-out-dec");
  const oWhy = makeOutputLine(outputRegion, "Rationale", "cr-out-why");
  const update = debounce(() => {
    const r = computeCarpetRestoreReplace({ water_category: cat.select.value, component: comp.select.value, delaminated: delam.input.checked ? 1 : 0 }); stepsFor(outputRegion, inputRegion, ["water_category", "component", "delaminated"], r);
    if (r.error) { oDec.textContent = r.error; oWhy.textContent = "-"; return; }
    oDec.textContent = r.decision;
    oWhy.textContent = r.rationale;
  }, DEBOUNCE_MS);
  for (const el of [cat.select, comp.select, delam.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["carpet-restore-replace"] = renderCarpetRestoreReplace;

// --- spec-v195: Water category deterioration over time (`category-deterioration`) ---
// dims: in { origin_category: dimensionless, elapsed_hours: T, warm_environment: dimensionless, contacted_contaminant: dimensionless } out: { likely_category: dimensionless }
export function computeCategoryDeterioration({ origin_category = "cat1", elapsed_hours = 0, warm_environment = 0, contacted_contaminant = 0 } = {}) {
  const origin = WATER_CATEGORY_LABELS[origin_category];
  if (!origin) return { error: "Unknown origin category." };
  const hours = Number(elapsed_hours);
  if (!Number.isFinite(hours) || hours < 0) return { error: "Elapsed time must be a finite, non-negative number of hours." };
  const warm = Number(warm_environment) ? 1 : 0;
  const contaminant = Number(contacted_contaminant) ? 1 : 0;
  const threshold = warm ? 24 : 48;
  let likely = origin_category;
  let rationale;
  if (contaminant === 1) {
    likely = "cat3";
    rationale = "Contact with soil, sewage, or contaminated materials escalates toward Category 3 regardless of the clock.";
  } else if (origin_category === "cat1" && hours >= threshold) {
    likely = "cat2";
    rationale = "Standing time and temperature have driven microbial amplification; clean water reclassifies to Category 2.";
  } else if (origin_category === "cat2" && warm === 1 && hours >= threshold) {
    likely = "cat3";
    rationale = "Category 2 left wet and warm may degrade to Category 3.";
  } else {
    rationale = "Within the amplification window for the conditions; remains at the origin category. When in doubt, assume the higher category.";
  }
  return {
    origin_category: origin,
    likely_category: WATER_CATEGORY_LABELS[likely],
    rationale,
    note: "Category is a professional determination made at the time of restoration, not by the source alone. The amplification window commonly cited is on the order of 48-72 hours under favorable conditions; the screen here reclassifies at 48 h, or 24 h when warm. When in doubt, the higher category is assumed. IICRC S500 governs.",
  };
}
export const categoryDeteriorationExample = { inputs: { origin_category: "cat1", elapsed_hours: 72, warm_environment: 1, contacted_contaminant: 0 } };

function renderCategoryDeterioration(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Category-at-time-of-remediation principle (ANSI/IICRC S500), by name. Category is a professional determination made at the time of restoration, not by the source alone; elevated temperature and contact with contaminated materials accelerate the shift. The amplification window commonly cited is 48-72 hours under favorable conditions; the screen here reclassifies at 48 h, or 24 h when warm. When in doubt, the higher category is assumed.";
  const cat = makeSelect("Origin category", "cd-cat", [
    { value: "cat1", label: "Category 1 (clean)", selected: true },
    { value: "cat2", label: "Category 2 (gray)" },
    { value: "cat3", label: "Category 3 (black)" },
  ]);
  const hours = makeNumber("Elapsed wet time (hours)", "cd-hours", { step: "any", min: "0" });
  const warm = makeCheckbox("Warm environment (favors microbial amplification)", "cd-warm");
  warm.input.checked = true;
  const contaminant = makeCheckbox("Contacted soil / sewage / contaminated materials", "cd-contam");
  for (const f of [cat, hours, warm, contaminant]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cat.select.value = "cat1"; hours.input.value = "72"; warm.input.checked = true; contaminant.input.checked = false; update(); });
  const oLikely = makeOutputLine(outputRegion, "Likely current category", "cd-out-likely");
  const oWhy = makeOutputLine(outputRegion, "Rationale", "cd-out-why");
  const update = debounce(() => {
    const r = computeCategoryDeterioration({ origin_category: cat.select.value, elapsed_hours: Number(hours.input.value) || 0, warm_environment: warm.input.checked ? 1 : 0, contacted_contaminant: contaminant.input.checked ? 1 : 0 }); stepsFor(outputRegion, inputRegion, ["origin_category", "elapsed_hours", "warm_environment", "contacted_contaminant"], r);
    if (r.error) { oLikely.textContent = r.error; oWhy.textContent = "-"; return; }
    oLikely.textContent = r.likely_category;
    oWhy.textContent = r.rationale;
  }, DEBOUNCE_MS);
  for (const el of [cat.select, hours.input, warm.input, contaminant.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["category-deterioration"] = renderCategoryDeterioration;

// --- spec-v196: Hydroxyl generator sizing (`hydroxyl-sizing`) ---
// units = ceil(structure_volume / unit_coverage); occupied-safe; run continuously.
// dims: in { structure_volume_ft3: L^3, unit_coverage_ft3: L^3, expected_days: T } out: { units: dimensionless, expected_days: T }
export function computeHydroxylSizing({ structure_volume_ft3 = 0, unit_coverage_ft3 = 0, expected_days = 3 } = {}) {
  const vol = Number(structure_volume_ft3);
  const coverage = Number(unit_coverage_ft3);
  const days = Number(expected_days);
  if (!Number.isFinite(vol) || !Number.isFinite(coverage) || !Number.isFinite(days)) return { error: "Inputs must be finite numbers." };
  if (!(vol > 0)) return { error: "Structure volume must be positive (ft^3)." };
  if (!(coverage > 0)) return { error: "Unit coverage rating must be positive (ft^3/unit)." };
  const units = Math.ceil(vol / coverage - 1e-9);
  return {
    units,
    expected_days: days > 0 ? days : null,
    note: "Hydroxyl generators are safe for occupied spaces (unlike ozone, which requires an evacuated, sealed structure) but work more slowly, commonly running continuously for several days. Coverage and run times are manufacturer-specific. Remove the odor source and clean smoke residue first. The manufacturer and IICRC S700 govern.",
  };
}
export const hydroxylSizingExample = { inputs: { structure_volume_ft3: 12000, unit_coverage_ft3: 6000, expected_days: 3 } };

function renderHydroxylSizing(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Volume-and-coverage sizing (ANSI/IICRC S700), by name. Hydroxyl generators are safe for occupied spaces but work more slowly than ozone, commonly running continuously for several days. Coverage ratings and run times are manufacturer-specific. Severe odor still requires source removal and cleaning first. The manufacturer and S700 govern.";
  const vol = makeNumber("Structure volume (ft³)", "hx-vol", { step: "any", min: "0" });
  const coverage = makeNumber("Coverage per generator (ft³/unit)", "hx-cov", { step: "any", min: "0" });
  const days = makeNumber("Anticipated continuous run time (days)", "hx-days", { step: "any", min: "0" });
  for (const f of [vol, coverage, days]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { vol.input.value = "12000"; coverage.input.value = "6000"; days.input.value = "3"; update(); });
  const oUnits = makeOutputLine(outputRegion, "Hydroxyl generators needed", "hx-out-units");
  const oRun = makeOutputLine(outputRegion, "Run time", "hx-out-run");
  const update = debounce(() => {
    const r = computeHydroxylSizing({ structure_volume_ft3: Number(vol.input.value) || 0, unit_coverage_ft3: Number(coverage.input.value) || 0, expected_days: days.input.value === "" ? 3 : Number(days.input.value) }); stepsFor(outputRegion, inputRegion, ["structure_volume_ft3", "unit_coverage_ft3", "expected_days"], r);
    if (r.error) { oUnits.textContent = r.error; oRun.textContent = "-"; return; }
    oUnits.textContent = r.units + " unit(s)";
    oRun.textContent = (r.expected_days ? fmt(r.expected_days, 0) + " day(s), " : "") + "run continuously; occupied-safe.";
  }, DEBOUNCE_MS);
  for (const el of [vol.input, coverage.input, days.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["hydroxyl-sizing"] = renderHydroxylSizing;

// --- spec-v197: Injection / wall-cavity drying system sizing (`cavity-drying-system`) ---
// bays = ceil(wall_ft * 12 / stud_spacing_in); ports = bays * ports_per_bay;
// systems = ceil(ports / ports_per_system).
// dims: in { affected_wall_ft: L, stud_spacing_in: L, ports_per_bay: dimensionless, ports_per_system: dimensionless } out: { bays: dimensionless, ports: dimensionless, systems: dimensionless }
export function computeCavityDryingSystem({ affected_wall_ft = 0, stud_spacing_in = 16, ports_per_bay = 1, ports_per_system = 12 } = {}) {
  if (!Number.isInteger(Number(ports_per_bay)) || !(Number(ports_per_bay) >= 1)) return { error: "Ports per bay is a whole number, 1 or more." };
  const wall = Number(affected_wall_ft);
  const spacing = Number(stud_spacing_in);
  const perBay = Number(ports_per_bay);
  const perSystem = Number(ports_per_system);
  if (![wall, spacing, perBay, perSystem].every(Number.isFinite)) return { error: "Inputs must be finite numbers." };
  if (!(wall > 0)) return { error: "Affected wall length must be positive (ft)." };
  if (!(spacing > 0)) return { error: "Stud spacing must be positive (in)." };
  if (!(perBay > 0)) return { error: "Ports per bay must be positive." };
  if (!(perSystem > 0)) return { error: "Ports per system must be positive." };
  const bays = Math.ceil(wall * 12 / spacing - 1e-9);
  const ports = bays * perBay;
  const systems = Math.ceil(ports / perSystem - 1e-9);
  return {
    bays,
    ports,
    systems,
    note: "Port count, airflow per port, and ports per system are equipment-manufacturer specific (the bundled defaults are typical, not prescriptive). Respect cavity contamination: do not push Category 2/3 cavity air into clean spaces. The cavity-drying decision versus a flood cut and access drilling follow IICRC S500.",
  };
}
export const cavityDryingSystemExample = { inputs: { affected_wall_ft: 32, stud_spacing_in: 16, ports_per_bay: 1, ports_per_system: 12 } };

function renderCavityDryingSystem(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Bays-from-length geometry (ANSI/IICRC S500), by name. Port count, airflow per port, and ports per system are equipment-manufacturer specific; the bundled defaults are typical, not prescriptive. Respect cavity air-pressure direction and contamination - do not push Category 2/3 cavity air into clean spaces. The cavity-drying decision versus a flood cut follows S500.";
  const wall = makeNumber("Affected wall length (ft)", "cs-wall", { step: "any", min: "0" });
  const spacing = makeNumber("Stud spacing (in, on-center)", "cs-spacing", { step: "any", min: "0" });
  const perBay = makeNumber("Injection ports per stud bay", "cs-perbay", { step: "any", min: "0" });
  const perSystem = makeNumber("Ports a single air system serves", "cs-persys", { step: "any", min: "0" });
  for (const f of [wall, spacing, perBay, perSystem]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { wall.input.value = "32"; spacing.input.value = "16"; perBay.input.value = "1"; perSystem.input.value = "12"; update(); });
  const oBays = makeOutputLine(outputRegion, "Stud bays", "cs-out-bays");
  const oPorts = makeOutputLine(outputRegion, "Injection ports", "cs-out-ports");
  const oSystems = makeOutputLine(outputRegion, "Air systems", "cs-out-sys");
  const update = debounce(() => {
    const r = computeCavityDryingSystem({ affected_wall_ft: Number(wall.input.value) || 0, stud_spacing_in: spacing.input.value === "" ? 16 : Number(spacing.input.value), ports_per_bay: perBay.input.value === "" ? 1 : Number(perBay.input.value), ports_per_system: perSystem.input.value === "" ? 12 : Number(perSystem.input.value) }); stepsFor(outputRegion, inputRegion, ["affected_wall_ft", "stud_spacing_in", "ports_per_bay", "ports_per_system"], r);
    if (r.error) { oBays.textContent = r.error; oPorts.textContent = "-"; oSystems.textContent = "-"; return; }
    oBays.textContent = r.bays + " " + (r.bays === 1 ? "bay" : "bays");
    oPorts.textContent = r.ports + " " + (r.ports === 1 ? "port" : "ports");
    oSystems.textContent = r.systems + " system(s)";
  }, DEBOUNCE_MS);
  for (const el of [wall.input, spacing.input, perBay.input, perSystem.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["cavity-drying-system"] = renderCavityDryingSystem;

// --- spec-v198: Drying completion projection (`dry-time-projection`) ---
// remaining = current - goal; days = remaining / daily_drop (constant-rate,
// optimistic near goal). A non-positive daily drop reports "not progressing".
// dims: in { current_mc_pct: dimensionless, goal_mc_pct: dimensionless, daily_drop_pct: dimensionless } out: { remaining_pts: dimensionless, days_to_goal: T }
export function computeDryTimeProjection({ current_mc_pct = 0, goal_mc_pct = 0, daily_drop_pct = 0 } = {}) {
  // A negative entry was accepted and changed the answer until 2026-11-15.
  if (["goal_mc_pct"].some((k) => Number(arguments[0]?.[k]) < 0)) return { error: "The goal moisture content cannot be negative (percent)." };
  const cur = Number(current_mc_pct);
  const goal = Number(goal_mc_pct);
  const drop = Number(daily_drop_pct);
  if (![cur, goal, drop].every(Number.isFinite)) return { error: "Inputs must be finite numbers." };
  if (!(cur > goal)) return { error: "Current reading must be above the goal." };
  const remaining = cur - goal;
  if (!(drop > 0)) {
    return {
      remaining_pts: remaining,
      days_to_goal: null,
      progressing: false,
      note: "Not progressing - reassess airflow, dehumidification, and access.",
    };
  }
  const days = remaining / drop;
  return {
    remaining_pts: remaining,
    days_to_goal: Number.isFinite(days) ? days : null,
    progressing: true,
    note: "Drying is non-linear and slows near the goal, so this constant-rate projection runs optimistic at the end. The drying-log boundary readings and the restorer's daily monitoring govern the actual endpoint. The dry standard is the unaffected reference. IICRC S500 governs.",
  };
}
export const dryTimeProjectionExample = { inputs: { current_mc_pct: 28, goal_mc_pct: 12, daily_drop_pct: 4 } };

function renderDryTimeProjection(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Linear-trend completion projection (ANSI/IICRC S500), by name. Drying is non-linear and slows as it approaches the goal, so a constant-rate projection is a planning estimate that runs optimistic near the end. The drying-log boundary readings and the restorer's daily monitoring govern the actual endpoint; the dry standard is the unaffected reference, not an absolute number.";
  const cur = makeNumber("Current moisture content (percent)", "dt-cur", { step: "any", min: "0" });
  const goal = makeNumber("Goal moisture content (percent)", "dt-goal", { step: "any", min: "0" });
  const drop = makeNumber("Drop over the last 24 hours (points)", "dt-drop", { step: "any" });
  for (const f of [cur, goal, drop]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cur.input.value = "28"; goal.input.value = "12"; drop.input.value = "4"; update(); });
  const oRem = makeOutputLine(outputRegion, "Remaining to goal", "dt-out-rem");
  const oDays = makeOutputLine(outputRegion, "Projected days to goal", "dt-out-days");
  const update = debounce(() => {
    const r = computeDryTimeProjection({ current_mc_pct: Number(cur.input.value) || 0, goal_mc_pct: Number(goal.input.value) || 0, daily_drop_pct: Number(drop.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["current_mc_pct", "goal_mc_pct", "daily_drop_pct"], r);
    if (r.error) { oRem.textContent = r.error; oDays.textContent = "-"; return; }
    oRem.textContent = fmt(r.remaining_pts, 1) + " points";
    oDays.textContent = r.progressing ? fmt(r.days_to_goal, 1) + " days (optimistic near goal)" : r.note;
  }, DEBOUNCE_MS);
  for (const el of [cur.input, goal.input, drop.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["dry-time-projection"] = renderDryTimeProjection;

// --- spec-v141: Drying-equipment sensible heat load + ventilation (`equipment-heat-load`) ---
// Every watt the air movers / dehus / scrubbers draw lands in the chamber as
// sensible heat (3.412 BTU/hr per watt); required_cfm holds a target rise via
// the 1.08 sensible relation (60 min x 0.075 lb/ft^3 x 0.24 BTU/lb-degF). A
// sealed chamber (exhaust_cfm 0) reports a null rise rather than dividing.
// dims: in { total_equipment_watts: M L^2 T^-3, target_temp_rise_f: T, exhaust_cfm: L^3 T^-1 } out: { sensible_btu_hr: M L^2 T^-3, required_cfm: L^3 T^-1, temp_rise_at_exhaust: T }
export function computeEquipmentHeatLoad({ total_equipment_watts = 0, target_temp_rise_f = 10, exhaust_cfm = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const watts = Number(total_equipment_watts);
  const rise = Number(target_temp_rise_f);
  const exhaust = Number(exhaust_cfm);
  if (!(watts > 0)) return { error: "Equipment draw must be a positive number of watts." };
  if (!(rise > 0)) return { error: "Target temperature rise must be positive." };
  const sensible = watts * 3.412;
  const requiredCfm = sensible / (1.08 * rise);
  const tempRiseAtExhaust = exhaust > 0 ? sensible / (1.08 * exhaust) : null;
  return {
    sensible_btu_hr: sensible,
    required_cfm: requiredCfm,
    temp_rise_at_exhaust: tempRiseAtExhaust,
    note: "Every watt the chamber draws becomes sensible heat (3.412 BTU/hr per watt); the 1.08 factor is standard-air sensible (60 min x 0.075 lb/ft^3 x 0.24 BTU/lb-degF). An overheated chamber leaves the efficient-evaporation band and drives secondary damage. Envelope losses and the building HVAC govern the real number; this is a screen. ANSI/IICRC S500 names the efficient-evaporation band.",
  };
}
export const equipmentHeatLoadExample = { inputs: { total_equipment_watts: 4000, target_temp_rise_f: 10, exhaust_cfm: 600 } };

function renderEquipmentHeatLoad(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Watt-to-heat conversion (3.412 BTU/hr per watt) and the 1.08 standard-air sensible-heat relation (ANSI/IICRC S500), by name. Every watt of equipment draw becomes sensible heat in the chamber; an overheated chamber leaves the efficient-evaporation band. Envelope losses and the building HVAC govern; this is a screen.";
  const watts = makeNumber("Total equipment draw (watts)", "eh-watts", { step: "any", min: "0" });
  const rise = makeNumber("Acceptable temperature rise (°F)", "eh-rise", { step: "any", min: "0" });
  const exhaust = makeNumber("Ventilation / AC airflow (cfm, 0 = sealed)", "eh-exhaust", { step: "any", min: "0" });
  for (const f of [watts, rise, exhaust]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { watts.input.value = "4000"; rise.input.value = "10"; exhaust.input.value = "600"; update(); });
  const oHeat = makeOutputLine(outputRegion, "Sensible heat load", "eh-out-heat");
  const oCfm = makeOutputLine(outputRegion, "Ventilation to hold the rise", "eh-out-cfm");
  const oRise = makeOutputLine(outputRegion, "Rise at the entered airflow", "eh-out-rise");
  const update = debounce(() => {
    const r = computeEquipmentHeatLoad({ total_equipment_watts: Number(watts.input.value) || 0, target_temp_rise_f: rise.input.value === "" ? 10 : Number(rise.input.value), exhaust_cfm: Number(exhaust.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["total_equipment_watts", "target_temp_rise_f", "exhaust_cfm"], r);
    if (r.error) { oHeat.textContent = r.error; oCfm.textContent = "-"; oRise.textContent = "-"; return; }
    oHeat.textContent = fmt(r.sensible_btu_hr, 0) + " BTU/hr";
    oCfm.textContent = fmt(r.required_cfm, 0) + " cfm";
    oRise.textContent = r.temp_rise_at_exhaust === null ? "Sealed (no exhaust airflow entered)" : fmt(r.temp_rise_at_exhaust, 1) + " degF rise";
  }, DEBOUNCE_MS);
  for (const el of [watts.input, rise.input, exhaust.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["equipment-heat-load"] = renderEquipmentHeatLoad;

// --- spec-v146: Fire-exposed wood char depth + residual bending capacity (`char-depth-capacity`) ---
// AWC/NDS one-dimensional char model: char_depth = rate x hours^0.813 (NDS 16.2.1);
// the effective char is 1.2 x that plus any added zero-strength layer; the residual section drives
// the bending-capacity (section-modulus) fraction. A residual dimension at or
// below zero reports `consumed` with zero capacity, never a negative number.
// dims: in { exposure_min: T, nominal_width_in: L, nominal_depth_in: L, faces_across_width: dimensionless, faces_across_depth: dimensionless, char_rate_in_hr: L T^-1, zero_strength_in: L } out: { char_depth_in: L, effective_char_in: L, residual_width_in: L, residual_depth_in: L, residual_area_in2: L^2, section_modulus_ratio: dimensionless }
export function computeCharDepthCapacity({ exposure_min = 0, nominal_width_in = 0, nominal_depth_in = 0, faces_across_width = 2, faces_across_depth = 1, char_rate_in_hr = 1.5, zero_strength_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const t = Number(exposure_min), b = Number(nominal_width_in), d = Number(nominal_depth_in);
  const fw = Number(faces_across_width), fd = Number(faces_across_depth);
  const rate = Number(char_rate_in_hr), zs = Number(zero_strength_in);
  if (!(t > 0)) return { error: "Exposure time must be a positive number of minutes." };
  if (!(b > 0) || !(d > 0)) return { error: "Member width and depth must be positive." };
  if (!(rate > 0)) return { error: "Char rate must be positive." };
  if (fw < 0 || fd < 0) return { error: "Face counts cannot be negative." };
  if (zs < 0) return { error: "Zero-strength layer cannot be negative." };
  // AWC NDS 16.2.1: char is NONLINEAR in time, a_char = beta_n t^0.813 (t in
  // hours, beta_n the 1.5 in/hr nominal rate), and the effective depth adds 20%
  // for the heat-degraded zone, a_eff = 1.2 a_char -- 1.8 / 2.5 / 3.2 in at
  // 1 / 1.5 / 2 hr, NDS Table 16.2.1A. Until 2026-09-18 this was linear plus a
  // flat 0.2 in (1.7 in at 1 hr), overstating residual capacity 13% at an hour.
  // zero_strength_in is now any ADDITIONAL layer beyond the NDS 1.2 factor.
  const charDepth = rate * Math.pow(t / 60, 0.813);
  const effective = 1.2 * charDepth + zs;
  let residualWidth = b - effective * fw;
  let residualDepth = d - effective * fd;
  const consumed = residualWidth <= 0 || residualDepth <= 0;
  if (residualWidth < 0) residualWidth = 0;
  if (residualDepth < 0) residualDepth = 0;
  const residualArea = residualWidth * residualDepth;
  const sRatio = consumed ? 0 : (residualWidth * residualDepth * residualDepth) / (b * d * d);
  return {
    char_depth_in: charDepth,
    effective_char_in: effective,
    residual_width_in: residualWidth,
    residual_depth_in: residualDepth,
    residual_area_in2: residualArea,
    section_modulus_ratio: sRatio,
    consumed,
    note: "AWC/NDS one-dimensional char model with a heat-degraded zero-strength layer; screens the residual BENDING section only. A structural engineer governs - connections, splitting, char-line judgment, and the load path are out of scope. The engineer of record makes the keep-or-replace call.",
  };
}
export const charDepthCapacityExample = { inputs: { exposure_min: 30, nominal_width_in: 5.5, nominal_depth_in: 9.5, faces_across_width: 2, faces_across_depth: 1, char_rate_in_hr: 1.5, zero_strength_in: 0 } };

function renderCharDepthCapacity(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: AWC National Design Specification one-dimensional char model (about 1.5 in/hr nominal) plus a heat-degraded zero-strength layer, by name. Screens the residual BENDING section only; a structural engineer governs connections, splitting, char-line judgment, and the load path. This is a keep-or-replace screen, not a stamped calculation.";
  const t = makeNumber("Fire exposure (minutes)", "ch-t", { step: "any", min: "0" });
  const b = makeNumber("Member width b (in, actual)", "ch-b", { step: "any", min: "0" });
  const d = makeNumber("Member depth d (in, actual)", "ch-d", { step: "any", min: "0" });
  const fw = makeNumber("Charred faces across the width", "ch-fw", { step: "any", min: "0" });
  const fd = makeNumber("Charred faces across the depth", "ch-fd", { step: "any", min: "0" });
  const rate = makeNumber("Nominal char rate (in/hr)", "ch-rate", { step: "any", min: "0" });
  const zs = makeNumber("Zero-strength layer (in)", "ch-zs", { step: "any", min: "0" });
  for (const f of [t, b, d, fw, fd, rate, zs]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { t.input.value = "30"; b.input.value = "5.5"; d.input.value = "9.5"; fw.input.value = "2"; fd.input.value = "1"; rate.input.value = "1.5"; zs.input.value = "0"; update(); });
  const oChar = makeOutputLine(outputRegion, "Effective char depth", "ch-out-char");
  const oRes = makeOutputLine(outputRegion, "Residual section", "ch-out-res");
  const oRatio = makeOutputLine(outputRegion, "Bending capacity remaining", "ch-out-ratio");
  const update = debounce(() => {
    const r = computeCharDepthCapacity({
      exposure_min: Number(t.input.value) || 0, nominal_width_in: Number(b.input.value) || 0, nominal_depth_in: Number(d.input.value) || 0,
      faces_across_width: fw.input.value === "" ? 2 : Number(fw.input.value), faces_across_depth: fd.input.value === "" ? 1 : Number(fd.input.value),
      char_rate_in_hr: rate.input.value === "" ? 1.5 : Number(rate.input.value), zero_strength_in: zs.input.value === "" ? 0 : Number(zs.input.value),
    }); stepsFor(outputRegion, inputRegion, ["exposure_min", "nominal_width_in", "nominal_depth_in", "faces_across_width", "faces_across_depth", "char_rate_in_hr", "zero_strength_in"], r);
    if (r.error) { oChar.textContent = r.error; oRes.textContent = "-"; oRatio.textContent = "-"; return; }
    oChar.textContent = fmt(r.effective_char_in, 2) + " in (char " + fmt(r.char_depth_in, 2) + " in x 1.2, NDS)";
    oRes.textContent = r.consumed ? "Consumed - no sound section remains" : fmt(r.residual_width_in, 2) + " x " + fmt(r.residual_depth_in, 2) + " in (" + fmt(r.residual_area_in2, 1) + " in^2)";
    oRatio.textContent = r.consumed ? "0% (engineer governs)" : fmt(r.section_modulus_ratio * 100, 0) + "% of bending capacity";
  }, DEBOUNCE_MS);
  for (const el of [t.input, b.input, d.input, fw.input, fd.input, rate.input, zs.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["char-depth-capacity"] = renderCharDepthCapacity;

// --- spec-v147: Dry-sponge soot cleaning takeoff + seal coat (`soot-cleaning-takeoff`) ---
// Affected area / per-sponge coverage -> chemical sponges; area / production
// rate -> labor hours; an optional odor-seal primer is area / coverage gallons.
// dims: in { affected_sf: L^2, sponge_coverage_sf: L^2, production_sf_per_hr: L^2 T^-1, seal_coat: dimensionless, primer_sf_per_gal: L^-1 } out: { dry_sponges: dimensionless, labor_hours: T, sealer_gal: L^3, seal_coat: dimensionless }
export function computeSootCleaningTakeoff({ affected_sf = 0, sponge_coverage_sf = 100, production_sf_per_hr = 150, seal_coat = 1, primer_sf_per_gal = 300 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const area = Number(affected_sf), cov = Number(sponge_coverage_sf), prod = Number(production_sf_per_hr), primer = Number(primer_sf_per_gal);
  const seal = Number(seal_coat) ? 1 : 0;
  if (!(area > 0)) return { error: "Affected area must be positive." };
  if (!(cov > 0)) return { error: "Sponge coverage must be positive." };
  if (!(prod > 0)) return { error: "Production rate must be positive." };
  if (seal && !(primer > 0)) return { error: "Primer coverage must be positive when a seal coat is included." };
  const sponges = Math.ceil(area / cov - 1e-9);
  const labor = area / prod;
  const sealer = seal ? area / primer : 0;
  return {
    dry_sponges: sponges,
    labor_hours: labor,
    sealer_gal: sealer,
    seal_coat: seal,
    note: "Dry sponging lifts DRY smoke residue only; protein, wet, fuel-oil/puffback, and synthetic residues need wet cleaning or solvents (see the residue-method screen). A quantity screen, not a cleaning protocol. ANSI/IICRC S700 governs.",
  };
}
export const sootCleaningTakeoffExample = { inputs: { affected_sf: 1200, sponge_coverage_sf: 100, production_sf_per_hr: 150, seal_coat: 1, primer_sf_per_gal: 300 } };

function renderSootCleaningTakeoff(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Dry-sponge soot cleaning takeoff and the 300 ft^2/gal primer coverage (ANSI/IICRC S700 fire and smoke restoration), by name. The RESIDUE TYPE governs the method - dry sponging is for dry smoke; protein, wet, and fuel-oil residues need wet cleaning instead. A quantity screen, not a cleaning protocol.";
  const area = makeNumber("Soot-affected wall + ceiling area (ft²)", "st-area", { step: "any", min: "0" });
  const cov = makeNumber("Area per chem sponge before fouling (ft²)", "st-cov", { step: "any", min: "0" });
  const prod = makeNumber("Dry-sponging production rate (ft²/hr)", "st-prod", { step: "any", min: "0" });
  const seal = makeCheckbox("Odor-seal primer to follow", "st-seal");
  seal.input.checked = true;
  const primer = makeNumber("Primer coverage (ft²/gal)", "st-primer", { step: "any", min: "0" });
  for (const f of [area, cov, prod, seal, primer]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "1200"; cov.input.value = "100"; prod.input.value = "150"; seal.input.checked = true; primer.input.value = "300"; update(); });
  const oSponges = makeOutputLine(outputRegion, "Chem sponges", "st-out-sponges");
  const oLabor = makeOutputLine(outputRegion, "Dry-sponging labor", "st-out-labor");
  const oSealer = makeOutputLine(outputRegion, "Odor-seal primer", "st-out-sealer");
  const update = debounce(() => {
    const r = computeSootCleaningTakeoff({ affected_sf: Number(area.input.value) || 0, sponge_coverage_sf: cov.input.value === "" ? 100 : Number(cov.input.value), production_sf_per_hr: prod.input.value === "" ? 150 : Number(prod.input.value), seal_coat: seal.input.checked ? 1 : 0, primer_sf_per_gal: primer.input.value === "" ? 300 : Number(primer.input.value) }); stepsFor(outputRegion, inputRegion, ["affected_sf", "sponge_coverage_sf", "production_sf_per_hr", "seal_coat", "primer_sf_per_gal"], r);
    if (r.error) { oSponges.textContent = r.error; oLabor.textContent = "-"; oSealer.textContent = "-"; return; }
    oSponges.textContent = r.dry_sponges + " " + (r.dry_sponges === 1 ? "sponge" : "sponges");
    oLabor.textContent = fmt(r.labor_hours, 1) + " hr";
    oSealer.textContent = r.seal_coat ? fmt(r.sealer_gal, 1) + " gal" : "No seal coat";
  }, DEBOUNCE_MS);
  for (const el of [area.input, cov.input, prod.input, seal.input, primer.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["soot-cleaning-takeoff"] = renderSootCleaningTakeoff;

// --- spec-v148: Ozone deodorization sizing, time, and lockout (`ozone-shock-treatment`) ---
// Generators = ceil(volume / rated treatable volume). The lockout is a CONSTANT
// precondition, never computed off: the space is unoccupied and sealed, then
// aired below the 0.1 ppm OSHA limit before reentry.
// dims: in { structure_volume_ft3: L^3, rated_volume_per_unit: L^3, treatment_time_hr: T, aeration_min: T } out: { generators_needed: dimensionless, aeration_min: T, treatment_time_hr: T }
export function computeOzoneShockTreatment({ structure_volume_ft3 = 0, rated_volume_per_unit = 2000, treatment_time_hr = 24, aeration_min = 120 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const vol = Number(structure_volume_ft3), rated = Number(rated_volume_per_unit), time = Number(treatment_time_hr), aer = Number(aeration_min);
  if (!(vol > 0)) return { error: "Structure volume must be positive." };
  if (!(rated > 0)) return { error: "Rated treatable volume must be positive." };
  if (!(time > 0)) return { error: "Treatment time must be positive." };
  const generators = Math.ceil(vol / rated - 1e-9);
  return {
    generators_needed: generators,
    treatment_time_hr: time,
    aeration_min: Number.isFinite(aer) && aer > 0 ? aer : 120,
    lockout_required: true,
    reentry_note: "Ventilate at least the aeration minimum and verify ozone is below 0.1 ppm (OSHA) before anyone reenters.",
    note: "DANGER: ozone is a strong oxidizer and respiratory toxin. The space MUST be unoccupied and sealed during treatment - people, pets, and plants out - then aired below the 0.1 ppm OSHA limit before reentry. Use a hydroxyl generator where the space must stay occupied. This sizes equipment; it is not authority to run ozone in an occupied space. ANSI/IICRC S700 governs.",
  };
}
export const ozoneShockTreatmentExample = { inputs: { structure_volume_ft3: 8000, rated_volume_per_unit: 2000, treatment_time_hr: 24, aeration_min: 120 } };

function renderOzoneShockTreatment(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Volume-based ozone deodorization sizing (ANSI/IICRC S700) and the 0.1 ppm OSHA ozone limit, by name. DANGER: ozone is a respiratory toxin - the space must be unoccupied, sealed, and aired below 0.1 ppm before reentry; a hydroxyl generator is the occupied-space alternative. This sizes equipment; it is not authority to run ozone in an occupied space.";
  const vol = makeNumber("Volume to deodorize (ft³ = area x ceiling height)", "oz-vol", { step: "any", min: "0" });
  const rated = makeNumber("Generator rated treatable volume (ft³)", "oz-rated", { step: "any", min: "0" });
  const time = makeNumber("Shock duration (hours)", "oz-time", { step: "any", min: "0" });
  const aer = makeNumber("Minimum ventilate-before-reentry (minutes)", "oz-aer", { step: "any", min: "0" });
  for (const f of [vol, rated, time, aer]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { vol.input.value = "8000"; rated.input.value = "2000"; time.input.value = "24"; aer.input.value = "120"; update(); });
  const oGen = makeOutputLine(outputRegion, "Ozone generators", "oz-out-gen");
  const oLock = makeOutputLine(outputRegion, "Lockout", "oz-out-lock");
  const oReentry = makeOutputLine(outputRegion, "Before reentry", "oz-out-re");
  const update = debounce(() => {
    const r = computeOzoneShockTreatment({ structure_volume_ft3: Number(vol.input.value) || 0, rated_volume_per_unit: rated.input.value === "" ? 2000 : Number(rated.input.value), treatment_time_hr: time.input.value === "" ? 24 : Number(time.input.value), aeration_min: aer.input.value === "" ? 120 : Number(aer.input.value) }); stepsFor(outputRegion, inputRegion, ["structure_volume_ft3", "rated_volume_per_unit", "treatment_time_hr", "aeration_min"], r);
    if (r.error) { oGen.textContent = r.error; oLock.textContent = "-"; oReentry.textContent = "-"; return; }
    oGen.textContent = r.generators_needed + " unit(s) for " + fmt(r.treatment_time_hr, 0) + " hr";
    oLock.textContent = "Required: unoccupied + sealed (people, pets, plants out)";
    oReentry.textContent = "Ventilate >= " + fmt(r.aeration_min, 0) + " min and verify < 0.1 ppm (OSHA)";
  }, DEBOUNCE_MS);
  for (const el of [vol.input, rated.input, time.input, aer.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["ozone-shock-treatment"] = renderOzoneShockTreatment;

// --- spec-v152: Smoke residue type -> cleaning method screen (`smoke-residue-method`) ---
// A reference/screen tile (family of water-classes): a residue selector maps to
// descriptive guidance strings; no arithmetic. An unknown selector errors.
const SMOKE_RESIDUE_TABLE = {
  dry: { source: "fast, hot fire", appearance: "dry, powdery residue", method: "dry-sponge first, then dry/wet cleaning", deodorization_note: "lightest residue to remove", caution: "test-clean an inconspicuous area first" },
  wet: { source: "slow, smoldering fire", appearance: "smeary, sticky residue", method: "wet clean with solvents, agitate", deodorization_note: "heavier deodorization", caution: "sets if rubbed dry - do not dry-sponge" },
  protein: { source: "kitchen / stovetop", appearance: "near-invisible greasy film, intense odor", method: "degrease and deodorize aggressively", deodorization_note: "heavy deodorization required", caution: "do NOT dry-sponge - it smears the film" },
  fueloil: { source: "furnace puffback", appearance: "oily black residue", method: "specialty petroleum solvents", deodorization_note: "ventilate and deodorize", caution: "ventilate and use PPE for petroleum residue" },
  synthetic: { source: "burning plastics", appearance: "smeary black, acidic residue", method: "wet clean, neutralize, corrosion check", deodorization_note: "deodorize after neutralizing", caution: "time-sensitive on metals - acidic residue corrodes" },
};
// dims: in { residue_type: dimensionless } out: { method: dimensionless }
export function computeSmokeResidueMethod({ residue_type = "dry" } = {}) {
  const row = Object.hasOwn(SMOKE_RESIDUE_TABLE, String(residue_type)) ? SMOKE_RESIDUE_TABLE[residue_type] : undefined;
  if (!row) return { error: "Unknown residue type." };
  return { ...row, note: "A test-clean of an inconspicuous area GOVERNS the final method; solvent selection and substrate compatibility are the cleaner's call. This screen narrows the method, it is not a procedure. ANSI/IICRC S700 governs." };
}
export const smokeResidueMethodExample = { inputs: { residue_type: "dry" } };

function renderSmokeResidueMethod(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Smoke residue type to cleaning method mapping (ANSI/IICRC S700), by name. A test-clean of an inconspicuous area GOVERNS the final method; solvent selection and substrate compatibility are the cleaner's call. This screen narrows the method, it is not a procedure.";
  const sel = makeSelect("Observed smoke residue", "sr-sel", [
    { value: "dry", label: "Dry (fast, hot fire)", selected: true },
    { value: "wet", label: "Wet (slow, smoldering)" },
    { value: "protein", label: "Protein (kitchen)" },
    { value: "fueloil", label: "Fuel oil / puffback" },
    { value: "synthetic", label: "Synthetic (plastics)" },
  ]);
  inputRegion.appendChild(sel.wrap);
  attachExampleButton(inputRegion, () => { sel.select.value = "dry"; update(); });
  const oMethod = makeOutputLine(outputRegion, "Cleaning method", "sr-out-method");
  const oAppear = makeOutputLine(outputRegion, "Appearance", "sr-out-appear");
  const oCaution = makeOutputLine(outputRegion, "Caution", "sr-out-caution");
  const update = debounce(() => {
    const r = computeSmokeResidueMethod({ residue_type: sel.select.value }); stepsFor(outputRegion, inputRegion, ["residue_type"], r);
    if (r.error) { oMethod.textContent = r.error; oAppear.textContent = "-"; oCaution.textContent = "-"; return; }
    oMethod.textContent = r.method;
    oAppear.textContent = r.source + "; " + r.appearance;
    oCaution.textContent = r.caution;
  }, DEBOUNCE_MS);
  sel.select.addEventListener("input", update);
}
RESTORATION_RENDERERS["smoke-residue-method"] = renderSmokeResidueMethod;

// --- spec-v153: Thermal/ULV fog deodorizer dosage (`thermal-fog-deodorization`) ---
// deodorant_oz = (volume / 1000) x label dose rate x treatments; gallons via the
// 128 fl oz/gal constant. ULV is the cold alternative to a hot thermal fog.
// dims: in { structure_volume_ft3: L^3, dose_oz_per_1000ft3: dimensionless, treatments: dimensionless } out: { deodorant_oz: L^3, deodorant_gal: L^3 }
export function computeThermalFogDeodorization({ structure_volume_ft3 = 0, dose_oz_per_1000ft3 = 5, treatments = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const vol = Number(structure_volume_ft3), dose = Number(dose_oz_per_1000ft3), passes = Number(treatments);
  if (!(vol > 0)) return { error: "Structure volume must be positive." };
  if (!(dose > 0)) return { error: "Dose rate must be positive." };
  if (!(passes >= 1)) return { error: "Treatment count must be at least 1." };
  const oz = (vol / 1000) * dose * passes;
  const gal = oz / 128;
  return { deodorant_oz: oz, deodorant_gal: gal, note: "The product LABEL rate and dwell govern. A thermal fogger produces a HOT fog from an open flame - the space is unoccupied, smoke detectors are managed, and a fire watch applies; ULV is the cold alternative. Sizes quantity only. ANSI/IICRC S700 governs." };
}
export const thermalFogDeodorizationExample = { inputs: { structure_volume_ft3: 8000, dose_oz_per_1000ft3: 5, treatments: 1 } };

function renderThermalFogDeodorization(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Volume-based fogging dosage (ANSI/IICRC S700) and the 128 fl oz/gal constant, by name. The product LABEL rate and dwell govern. A thermal fogger produces a HOT fog - the space is unoccupied and a fire watch applies; ULV is the cold alternative. Sizes quantity only.";
  const vol = makeNumber("Volume to treat (ft³ = area x ceiling height)", "tf-vol", { step: "any", min: "0" });
  const dose = makeNumber("Label dose rate (oz per 1,000 ft³)", "tf-dose", { step: "any", min: "0" });
  const passes = makeNumber("Fogging passes", "tf-passes", { step: "any", min: "1" });
  for (const f of [vol, dose, passes]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { vol.input.value = "8000"; dose.input.value = "5"; passes.input.value = "1"; update(); });
  const oOz = makeOutputLine(outputRegion, "Deodorant to mix", "tf-out-oz");
  const oGal = makeOutputLine(outputRegion, "Deodorant (gallons)", "tf-out-gal");
  const update = debounce(() => {
    const r = computeThermalFogDeodorization({ structure_volume_ft3: Number(vol.input.value) || 0, dose_oz_per_1000ft3: dose.input.value === "" ? 5 : Number(dose.input.value), treatments: passes.input.value === "" ? 1 : Number(passes.input.value) }); stepsFor(outputRegion, inputRegion, ["structure_volume_ft3", "dose_oz_per_1000ft3", "treatments"], r);
    if (r.error) { oOz.textContent = r.error; oGal.textContent = "-"; return; }
    oOz.textContent = fmt(r.deodorant_oz, 1) + " oz (unoccupied, fire watch)";
    oGal.textContent = fmt(r.deodorant_gal, 2) + " gal";
  }, DEBOUNCE_MS);
  for (const el of [vol.input, dose.input, passes.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["thermal-fog-deodorization"] = renderThermalFogDeodorization;

// --- spec-v154: Contents pack-out volume, boxes, and storage (`contents-packout-inventory`) ---
// contents = floor area x density; boxes = ceil(contents / box volume); storage
// = contents x stacking; truck loads = ceil(storage / truck volume).
// dims: in { floor_area_ft2: L^2, contents_ft3_per_ft2: L, box_volume_ft3: L^3, stacking_factor: dimensionless, truck_volume_ft3: L^3 } out: { contents_volume_ft3: L^3, boxes: dimensionless, storage_volume_ft3: L^3, truck_loads: dimensionless }
export function computeContentsPackoutInventory({ floor_area_ft2 = 0, contents_ft3_per_ft2 = 2, box_volume_ft3 = 3, stacking_factor = 1.5, truck_volume_ft3 = 1000 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const area = Number(floor_area_ft2), density = Number(contents_ft3_per_ft2), box = Number(box_volume_ft3), stack = Number(stacking_factor), truck = Number(truck_volume_ft3);
  if (!(area > 0)) return { error: "Floor area must be positive." };
  if (!(density > 0)) return { error: "Contents density must be positive." };
  if (!(box > 0)) return { error: "Box volume must be positive." };
  if (!(stack > 0)) return { error: "Stacking factor must be positive." };
  if (!(truck > 0)) return { error: "Truck volume must be positive." };
  const contents = area * density;
  const boxes = Math.ceil(contents / box - 1e-9);
  const storage = contents * stack;
  const truckLoads = Math.ceil(storage / truck - 1e-9);
  return {
    contents_volume_ft3: contents,
    boxes,
    storage_volume_ft3: storage,
    truck_loads: truckLoads,
    note: "The actual inventory and the box mix GOVERN; the densities are starting rules of thumb. An estimating screen for the contents side of the loss. Restoration estimating practice and ANSI/IICRC S500/S700 govern.",
  };
}
export const contentsPackoutInventoryExample = { inputs: { floor_area_ft2: 200, contents_ft3_per_ft2: 2, box_volume_ft3: 3, stacking_factor: 1.5, truck_volume_ft3: 1000 } };

function renderContentsPackoutInventory(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Volume-based pack-out estimating method (restoration estimating practice; ANSI/IICRC S500/S700), by name. The actual inventory and the box mix GOVERN; the densities are starting rules of thumb. This is an estimating screen.";
  const area = makeNumber("Affected floor area (ft²)", "pk-area", { step: "any", min: "0" });
  const density = makeNumber("Contents volume per floor area (ft³/ft²)", "pk-density", { step: "any", min: "0" });
  const box = makeNumber("Usable volume per box (ft³)", "pk-box", { step: "any", min: "0" });
  const stack = makeNumber("Warehouse stacking allowance", "pk-stack", { step: "any", min: "0" });
  const truck = makeNumber("Box-truck cargo volume (ft³)", "pk-truck", { step: "any", min: "0" });
  for (const f of [area, density, box, stack, truck]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "200"; density.input.value = "2"; box.input.value = "3"; stack.input.value = "1.5"; truck.input.value = "1000"; update(); });
  const oContents = makeOutputLine(outputRegion, "Contents volume", "pk-out-contents");
  const oBoxes = makeOutputLine(outputRegion, "Boxes", "pk-out-boxes");
  const oStorage = makeOutputLine(outputRegion, "Storage volume", "pk-out-storage");
  const oTruck = makeOutputLine(outputRegion, "Truck loads", "pk-out-truck");
  const update = debounce(() => {
    const r = computeContentsPackoutInventory({ floor_area_ft2: Number(area.input.value) || 0, contents_ft3_per_ft2: density.input.value === "" ? 2 : Number(density.input.value), box_volume_ft3: box.input.value === "" ? 3 : Number(box.input.value), stacking_factor: stack.input.value === "" ? 1.5 : Number(stack.input.value), truck_volume_ft3: truck.input.value === "" ? 1000 : Number(truck.input.value) }); stepsFor(outputRegion, inputRegion, ["floor_area_ft2", "contents_ft3_per_ft2", "box_volume_ft3", "stacking_factor", "truck_volume_ft3"], r);
    if (r.error) { oContents.textContent = r.error; oBoxes.textContent = "-"; oStorage.textContent = "-"; oTruck.textContent = "-"; return; }
    oContents.textContent = fmt(r.contents_volume_ft3, 0) + " ft^3";
    oBoxes.textContent = r.boxes + " " + (r.boxes === 1 ? "box" : "boxes");
    oStorage.textContent = fmt(r.storage_volume_ft3, 0) + " ft^3";
    oTruck.textContent = r.truck_loads + " load(s)";
  }, DEBOUNCE_MS);
  for (const el of [area.input, density.input, box.input, stack.input, truck.input]) el.addEventListener("input", update);
}
RESTORATION_RENDERERS["contents-packout-inventory"] = renderContentsPackoutInventory;

// --- Utility (spec-v143): Surface Condensation Risk and Dew-Point Margin ---
//
// The failure mode psychrometric never screens: warm, humid drying air meeting
// a cold single-pane window, uninsulated wall, or slab edge and condensing
// there -- secondary water the tech did not extract, in the worst place for
// mold. The dew point follows the Magnus relation from air temperature and RH;
// the risk is whether the surface sits below it and by what margin.
// dims: in { air_temp_f: T, air_rh_pct: dimensionless, surface_temp_f: T }
//        out: { dew_point_f: T, margin_f: T, condensing: dimensionless }
// (The Magnus coefficients 17.625 and 243.04 degC and the degF/degC conversion
//  are dimensioned constants; the dew point is a temperature `T`, the margin is
//  a temperature difference `T`, and the condensing flag is dimensionless.)
export function computeSurfaceCondensationRisk({ air_temp_f = null, air_rh_pct = 0, surface_temp_f = null } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // 0 F is a real surface reading, so a blank cannot stand in for it.
  if ([air_temp_f, surface_temp_f].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the chamber air and coldest surface temperatures (F)." };
  const tf = Number(air_temp_f), rh = Number(air_rh_pct), sf = Number(surface_temp_f);
  if (!(rh > 0 && rh <= 100)) return { error: "Relative humidity must be between 0 and 100 percent." };
  const tc = (tf - 32) * 5 / 9;
  const g = Math.log(rh / 100) + (17.625 * tc) / (243.04 + tc);
  const dewC = (243.04 * g) / (17.625 - g);
  const dewF = dewC * 9 / 5 + 32;
  const margin = sf - dewF;
  return {
    dew_point_f: dewF,
    margin_f: margin,
    condensing: margin <= 1e-9 ? 1 : 0,
    note: "Magnus dew-point approximation; the IR-read surface temperature GOVERNS. Keep surfaces above the dew point (ANSI/IICRC S500) -- lower the humidity or warm the surface to clear the risk. A screen, not the psychrometric chamber reference.",
  };
}

function renderSurfaceCondensationRisk(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Magnus dew-point relation and the keep-surfaces-above-dew-point rule (ANSI/IICRC S500), by name. The Magnus form is an approximation and the IR-read surface temperature GOVERNS; psychrometric is the chamber reference. A screen.";
  const at = makeNumber("Chamber air temp (°F)", "scr-at", { step: "any" });
  const rh = makeNumber("Chamber relative humidity (%)", "scr-rh", { step: "any", min: "0", max: "100" });
  const st = makeNumber("Coldest surface temp (°F, IR read)", "scr-st", { step: "any" });
  for (const f of [at, rh, st]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { at.input.value = "80"; rh.input.value = "50"; st.input.value = "50"; update(); });
  const oDew = makeOutputLine(outputRegion, "Dew point", "scr-out-dew");
  const oMargin = makeOutputLine(outputRegion, "Surface margin", "scr-out-margin");
  const oFlag = makeOutputLine(outputRegion, "Condensation", "scr-out-flag");
  const update = debounce(() => {
    const r = computeSurfaceCondensationRisk({ air_temp_f: at.input.value === "" ? null : Number(at.input.value), air_rh_pct: Number(rh.input.value) || 0, surface_temp_f: st.input.value === "" ? null : Number(st.input.value) }); stepsFor(outputRegion, inputRegion, ["air_temp_f", "air_rh_pct", "surface_temp_f"], r);
    if (r.error) { oDew.textContent = r.error; oMargin.textContent = "-"; oFlag.textContent = "-"; return; }
    oDew.textContent = fmt(r.dew_point_f, 1) + " degF";
    oMargin.textContent = fmt(r.margin_f, 1) + " degF";
    oFlag.textContent = r.condensing ? "Condensing -- surface at/below dew point" : "Clear -- surface above dew point";
  }, DEBOUNCE_MS);
  for (const el of [at.input, rh.input, st.input]) el.addEventListener("input", update);
  update();
}
RESTORATION_RENDERERS["surface-condensation-risk"] = renderSurfaceCondensationRisk;

// --- Utility (spec-v150): Indoor/Outdoor Spore Ratio and Marker Screen ---
//
// The everyday clearance read: post-remediation indoor airborne spore
// concentration should be at or below the outdoor control (ratio <= 1), and the
// genera should resemble outdoor with no indoor-dominant water-damage markers
// (Stachybotrys, Chaetomium) elevated inside.
// dims: in { indoor_spores_m3: L^-3, outdoor_spores_m3: L^-3, indoor_marker: dimensionless }
//        out: { io_ratio: dimensionless, pass: dimensionless }
// (Spore concentrations are a count per volume `L^-3`; their ratio and the
//  marker/pass flags are dimensionless.)
export function computeSporeIoRatio({ indoor_spores_m3 = 0, outdoor_spores_m3 = 0, indoor_marker = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const ind = Number(indoor_spores_m3), out = Number(outdoor_spores_m3), marker = Number(indoor_marker) ? 1 : 0;
  if (!(ind >= 0)) return { error: "Indoor concentration must be zero or positive." };
  if (!(out > 0)) return { error: "Outdoor control concentration must be positive." };
  const ratio = ind / out;
  return {
    io_ratio: ratio,
    pass: ratio <= 1 + 1e-9 && marker === 0 ? 1 : 0,
    note: "A screen, not a clearance certificate. An independent environmental professional (IEP/CIH) interprets the genera and the full criteria (ANSI/IICRC S520); a ratio at or under 1 alone does not clear a project.",
  };
}

function renderSporeIoRatio(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Indoor/outdoor spore ratio and the marker-genera principle (ANSI/IICRC S520), by name. An independent environmental professional interprets clearance; a ratio at or under 1 alone does not clear a project. A screen, not a certificate.";
  const ind = makeNumber("Indoor spore concentration (spores/m³)", "sio-ind", { step: "any", min: "0" });
  const out = makeNumber("Outdoor control (spores/m³)", "sio-out", { step: "any", min: "0" });
  const mark = makeCheckbox("Water-damage marker (Stachybotrys / Chaetomium) elevated indoors", "sio-mark", false);
  for (const f of [ind, out]) inputRegion.appendChild(f.wrap);
  inputRegion.appendChild(mark.wrap);
  attachExampleButton(inputRegion, () => { ind.input.value = "800"; out.input.value = "1500"; mark.input.checked = false; update(); });
  const oRatio = makeOutputLine(outputRegion, "Indoor/outdoor ratio", "sio-out-ratio");
  const oPass = makeOutputLine(outputRegion, "Clearance screen", "sio-out-pass");
  const update = debounce(() => {
    const r = computeSporeIoRatio({ indoor_spores_m3: Number(ind.input.value) || 0, outdoor_spores_m3: Number(out.input.value) || 0, indoor_marker: mark.input.checked ? 1 : 0 }); stepsFor(outputRegion, inputRegion, ["indoor_spores_m3", "outdoor_spores_m3", "indoor_marker"], r);
    if (r.error) { oRatio.textContent = r.error; oPass.textContent = "-"; return; }
    oRatio.textContent = fmt(r.io_ratio, 2);
    oPass.textContent = r.pass ? "Supportable -- indoor at/below outdoor, no marker" : "Not supportable -- see ratio / marker";
  }, DEBOUNCE_MS);
  for (const el of [ind.input, out.input]) el.addEventListener("input", update);
  mark.input.addEventListener("change", update);
  update();
}
RESTORATION_RENDERERS["spore-io-ratio"] = renderSporeIoRatio;

// --- Utility (spec-v155): Hardwood Floor Drying-Mat System Sizing ---
//
// The Class 4 specialty method for saving a wet wood floor without tearing it
// out: panels laid on the floor and pulled by a suction unit that draws
// moisture up through the boards. Sized by floor area against per-mat coverage
// and the mats a suction unit can drive.
// dims: in { floor_area_ft2: L^2, mat_coverage_ft2: L^2, mats_per_unit: dimensionless }
//        out: { mats_needed: dimensionless, suction_units: dimensionless }
// (Area over per-mat area is a dimensionless count; the unit count divides one
//  dimensionless count by another.)
export function computeHardwoodFloorDryingMat({ floor_area_ft2 = 0, mat_coverage_ft2 = 6, mats_per_unit = 16 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const area = Number(floor_area_ft2), cov = Number(mat_coverage_ft2), per = Number(mats_per_unit);
  if (!(area > 0)) return { error: "Floor area must be positive." };
  if (!(cov > 0)) return { error: "Mat coverage must be positive." };
  if (!(per > 0)) return { error: "Mats per unit must be positive." };
  const mats = Math.ceil(area / cov - 1e-9);
  const units = Math.ceil(mats / per - 1e-9);
  return {
    mats_needed: mats,
    suction_units: units,
    note: "The mat-system manufacturer's coverage and unit ratings GOVERN; subfloor construction and finish affect feasibility (ANSI/IICRC S500 Class 4 specialty drying). A sizing screen.",
  };
}

function renderHardwoodFloorDryingMat(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Hardwood floor drying-mat system sizing (ANSI/IICRC S500 Class 4 specialty drying), by name. The mat-system manufacturer's coverage and unit ratings GOVERN; subfloor construction and finish affect feasibility. A sizing screen.";
  const area = makeNumber("Wet hardwood floor area (ft²)", "hfm-area", { step: "any", min: "0" });
  const cov = makeNumber("Coverage per mat (ft²)", "hfm-cov", { step: "any", min: "0", value: "6" });
  const per = makeNumber("Mats per suction unit", "hfm-per", { step: "any", min: "0", value: "16" });
  for (const f of [area, cov, per]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "120"; cov.input.value = "6"; per.input.value = "16"; update(); });
  const oMats = makeOutputLine(outputRegion, "Mats needed", "hfm-out-mats");
  const oUnits = makeOutputLine(outputRegion, "Suction units", "hfm-out-units");
  const update = debounce(() => {
    const r = computeHardwoodFloorDryingMat({ floor_area_ft2: Number(area.input.value) || 0, mat_coverage_ft2: cov.input.value === "" ? 6 : Number(cov.input.value), mats_per_unit: per.input.value === "" ? 16 : Number(per.input.value) }); stepsFor(outputRegion, inputRegion, ["floor_area_ft2", "mat_coverage_ft2", "mats_per_unit"], r);
    if (r.error) { oMats.textContent = r.error; oUnits.textContent = "-"; return; }
    oMats.textContent = r.mats_needed + " " + (r.mats_needed === 1 ? "mat" : "mats");
    oUnits.textContent = r.suction_units + " unit(s)";
  }, DEBOUNCE_MS);
  for (const el of [area.input, cov.input, per.input]) el.addEventListener("input", update);
  update();
}
RESTORATION_RENDERERS["hardwood-floor-drying-mat"] = renderHardwoodFloorDryingMat;

// --- Utility (spec-v156): Mold Surface Remediation Labor and HEPA Vacuuming ---
//
// The cost driver between the scope tier and the chemistry: the labor to
// physically clean the surfaces. S520 source removal is a multi-pass operation
// (HEPA vacuum, damp wipe, HEPA vacuum again) at a production rate the substrate
// and access set, split across the crew.
// dims: in { affected_sf: L^2, production_sf_per_hr: L^2 T^-1, passes: dimensionless, crew_size: dimensionless }
//        out: { labor_hours: T, crew_hours: T }
// (Area `L^2` times a dimensionless pass count over a production rate
//  `L^2 T^-1` is a time `T`; dividing by the dimensionless crew size keeps `T`.)
export function computeMoldCleaningLabor({ affected_sf = 0, production_sf_per_hr = 100, passes = 2, crew_size = 2 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A count of things is whole: fractional entries passed silently until 2026-11-15.
  if (crew_size != null && crew_size !== "" && !Number.isInteger(Number(crew_size))) return { error: "Crew size must be a whole number." };
  const area = Number(affected_sf), prod = Number(production_sf_per_hr), pass = Number(passes), crew = Number(crew_size);
  if (!(area > 0)) return { error: "Affected area must be positive." };
  if (!(prod > 0)) return { error: "Production rate must be positive." };
  if (!(pass >= 1)) return { error: "Passes must be at least 1." };
  if (!(crew > 0)) return { error: "Crew size must be positive." };
  const laborHours = (area * pass) / prod;
  const crewHours = laborHours / crew;
  return {
    labor_hours: laborHours,
    crew_hours: crewHours,
    note: "The Condition, substrate, and access GOVERN the production rate (ANSI/IICRC S520 source removal); non-cleanable porous materials are removed, not cleaned. A labor screen, not a remediation protocol.",
  };
}

function renderMoldCleaningLabor(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Source-removal multi-pass cleaning labor method (ANSI/IICRC S520), by name. The Condition, substrate, and access GOVERN the production rate; non-cleanable porous materials are removed, not cleaned. A labor screen.";
  const area = makeNumber("Cleanable affected surface (ft²)", "mcl-area", { step: "any", min: "0" });
  const prod = makeNumber("Production rate (ft²/hr per pass)", "mcl-prod", { step: "any", min: "0", value: "100" });
  const pass = makeNumber("Cleaning passes (vac / wipe / vac)", "mcl-pass", { step: "any", min: "1", value: "2" });
  const crew = makeNumber("Crew size", "mcl-crew", { step: "any", min: "0", value: "2" });
  for (const f of [area, prod, pass, crew]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "500"; prod.input.value = "100"; pass.input.value = "2"; crew.input.value = "2"; update(); });
  const oLabor = makeOutputLine(outputRegion, "Labor", "mcl-out-labor");
  const oCrew = makeOutputLine(outputRegion, "Crew calendar time", "mcl-out-crew");
  const update = debounce(() => {
    const r = computeMoldCleaningLabor({ affected_sf: Number(area.input.value) || 0, production_sf_per_hr: prod.input.value === "" ? 100 : Number(prod.input.value), passes: pass.input.value === "" ? 2 : Number(pass.input.value), crew_size: crew.input.value === "" ? 2 : Number(crew.input.value) }); stepsFor(outputRegion, inputRegion, ["affected_sf", "production_sf_per_hr", "passes", "crew_size"], r);
    if (r.error) { oLabor.textContent = r.error; oCrew.textContent = "-"; return; }
    oLabor.textContent = fmt(r.labor_hours, 1) + " labor-hr";
    oCrew.textContent = fmt(r.crew_hours, 1) + " hr on the clock";
  }, DEBOUNCE_MS);
  for (const el of [area.input, prod.input, pass.input, crew.input]) el.addEventListener("input", update);
  update();
}
RESTORATION_RENDERERS["mold-cleaning-labor"] = renderMoldCleaningLabor;


// ===========================================================================
// spec-v1445, v1446: the restoration band of the 2026-08-26 trade expansion.
// See specs/scope-trade-expansion.md.
//
// This module had no declarative renderer factory of its own; the one below is
// copied verbatim from calc-finish.js, which imports the same ui-fields
// helpers under the same bare names. The schema-coverage gates read it.
// ===========================================================================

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
        else params[f.key] = fields[f.key].input.value === "" ? undefined : Number(fields[f.key].input.value);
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

// ===================== spec-v1445: water extraction volume and time =====================
// dims: in { area_sqft: L^2, standing_depth_in: L, absorption_gal_per_sqft: L, extraction_rate_gpm: L^3 T^-1, waste_tank_gal: L^3, dehu_gal_per_day: L^3 T^-1 } out: { total_gal: L^3, wand_time_min: T, water_weight_lb: M L T^-2, absorbed_gal: L^3, speed_ratio: dimensionless, standing_gal: L^3, dehu_days: T, tank_dumps: dimensionless, wand_time_hr: T }
export function computeWaterExtractionRate({ area_sqft = 0, standing_depth_in = 0, absorption_gal_per_sqft = 0, extraction_rate_gpm = 0, waste_tank_gal = 0, dehu_gal_per_day = 15 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(area_sqft > 0)) return { error: "Affected area must be positive." };
  if (!(standing_depth_in >= 0)) return { error: "Standing water depth cannot be negative." };
  if (!(absorption_gal_per_sqft >= 0)) return { error: "Absorption rate cannot be negative." };
  if (!(standing_depth_in > 0 || absorption_gal_per_sqft > 0)) return { error: "Enter standing depth, absorbed water, or both." };
  if (!(extraction_rate_gpm > 0)) return { error: "Effective extraction rate must be positive." };
  if (!(waste_tank_gal > 0)) return { error: "Waste tank capacity must be positive." };
  if (!(dehu_gal_per_day > 0)) return { error: "Dehumidifier removal rate must be positive." };
  const standing_gal = area_sqft * (standing_depth_in / 12) * (1728 / 231);
  const absorbed_gal = area_sqft * absorption_gal_per_sqft;
  const total_gal = standing_gal + absorbed_gal;
  const wand_time_min = total_gal / extraction_rate_gpm;
  const tank_dumps = Math.ceil(total_gal / waste_tank_gal - 1e-9);
  const water_weight_lb = total_gal * 8.3454;
  // The comparison that justifies every extra pass: a gallon extracted is a
  // gallon the dehumidifiers never have to evaporate.
  const dehu_days = total_gal / dehu_gal_per_day;
  if (![standing_gal, absorbed_gal, total_gal, wand_time_min, water_weight_lb, dehu_days].every(Number.isFinite)) return { error: "Extraction math is not a finite value." };
  return {
    standing_gal, absorbed_gal, total_gal, wand_time_min,
    wand_time_hr: wand_time_min / 60, tank_dumps, water_weight_lb, dehu_days,
    speed_ratio: dehu_days * 24 * 60 / wand_time_min,
    note: "The three numbers that plan day one of a water loss, and the first rule of the trade stated as arithmetic: every gallon extracted is a gallon the dehumidifiers never have to evaporate. Extraction is not a preliminary step, it is the step. Two sources of water behave differently. STANDING water is a straight volume calculation and it comes up fast. ABSORBED water is held in the carpet, the pad, and the substrate, it comes up slowly, and it is what decides whether a second and third pass is worth making -- which it almost always is, because the marginal gallon from a slow pass is still hundreds of times cheaper than evaporating it. Eight hundred square feet under an inch of water, over carpet and pad holding 0.15 gallons per square foot, is 499 gallons standing plus 120 absorbed. At an effective 5 gpm through the wand that is a little over two hours of wand time and seven trips to the drain with a 100 gallon waste tank. Then the comparison that justifies all of it: 619 gallons is about 5,160 pounds of water, and a large LGR dehumidifier pulling a real-world 15 gallons a day would take 41 days to remove it. The wand did it in an afternoon, and everything the drying equipment does afterward is the small remainder. The volume half of this is the standing-water calculation extended -- what it adds is the absorbed fraction, the wand time, and the dump count. Volume, time, and logistics. The effective extraction rate is not the pump's rated flow: it depends on the wand, the operator, the substrate, and how much of each pass is spent moving rather than pulling, and it falls sharply as the material dries out, which is exactly why later passes take longer for less water. Absorption rates vary widely by assembly and by how long the water sat, and a saturated pad, a cushion-back carpet, and a wood subfloor all behave differently. This does not classify the water, set the drying goal, size the dehumidification or air movement, address antimicrobial application, or decide what is salvageable -- and on a Category 2 or 3 loss the extracted water is contaminated and its disposal is regulated. ANSI/IICRC S500, the local sewer authority, and the restorer's own moisture readings govern.",
  };
}

export const waterExtractionRateExample = { inputs: { area_sqft: 800, standing_depth_in: 1, absorption_gal_per_sqft: 0.15, extraction_rate_gpm: 5, waste_tank_gal: 100, dehu_gal_per_day: 15 } };

RESTORATION_RENDERERS["water-extraction-rate"] = _simpleRenderer({
  citation: "Citation: standing volume from area and depth at 7.48052 gallons per cubic foot, absorbed water from an assembly absorption rate in gallons per square foot, and water weight at 8.3454 lb per gallon, by name; the extraction-versus-evaporation comparison uses the dehumidifier's real-world daily removal, which is entered rather than assumed. Volume, time, and logistics only -- no water classification, drying goal, equipment sizing, or salvageability determination. ANSI/IICRC S500, the local sewer authority, and the restorer's own moisture readings govern.",
  example: waterExtractionRateExample.inputs,
  fields: [
    { key: "area_sqft", label: "Affected area (sq ft)", kind: "number" },
    { key: "standing_depth_in", label: "Standing water depth (in)", kind: "number" },
    { key: "absorption_gal_per_sqft", label: "Absorbed water (gal per sq ft of assembly)", kind: "number" },
    { key: "extraction_rate_gpm", label: "Effective extraction rate (gpm at the wand)", kind: "number" },
    { key: "waste_tank_gal", label: "Waste tank capacity (gal)", kind: "number" },
    { key: "dehu_gal_per_day", label: "Dehumidifier removal, real-world (gal per day)", kind: "number", whenBlank: 15 },
  ],
  outputs: [
    { key: "v", id: "wer-out-v", label: "Water to extract", value: (r) => fmt(r.total_gal, 0) + " gal = " + fmt(r.standing_gal, 0) + " standing + " + fmt(r.absorbed_gal, 0) + " absorbed (" + fmt(r.water_weight_lb, 0) + " lb)" },
    { key: "t", id: "wer-out-t", label: "Wand time", value: (r) => fmt(r.wand_time_min, 0) + " min = " + fmt(r.wand_time_hr, 1) + " hr at the rate entered" },
    { key: "d", id: "wer-out-d", label: "Waste tank dumps", value: (r) => fmt(r.tank_dumps, 0) + " " + (fmt(r.tank_dumps, 0) === "1" ? "trip" : "trips") + " to the drain" },
    { key: "c", id: "wer-out-c", label: "If the dehumidifiers had to do it", value: (r) => fmt(r.dehu_days, 0) + " " + (fmt(r.dehu_days, 0) === "1" ? "day" : "days") + " of dehumidification -- extraction is about " + fmt(r.speed_ratio, 0) + " times faster" },
    { key: "n", id: "wer-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeWaterExtractionRate,
});

// ===================== spec-v1446: Category 3 disposal volume and routing =====================
// dims: in { soft_area_sqft: L^2, soft_thickness_in: L, board_area_sqft: L^2, board_thickness_in: L, bulking_factor: dimensionless, bag_capacity_gal: L^3, container_cy: L^3, extracted_gal: L^3 } out: { in_place_cf: L^3, loose_cf: L^3, bag_count: dimensionless, container_utilization_pct: dimensionless, bag_cf: L^3, board_cf: L^3, container_cf: L^3, soft_cf: L^3, liquid_weight_lb: M }
export function computeSewageLossDisposal({ soft_area_sqft = 0, soft_thickness_in = 0, board_area_sqft = 0, board_thickness_in = 0, bulking_factor = 3, bag_capacity_gal = 33, container_cy = 10, extracted_gal = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(soft_area_sqft >= 0 && board_area_sqft >= 0)) return { error: "Removed areas cannot be negative." };
  if (!(soft_area_sqft > 0 || board_area_sqft > 0)) return { error: "Enter at least one material removed." };
  if (!(soft_thickness_in >= 0 && board_thickness_in >= 0)) return { error: "Material thicknesses cannot be negative." };
  if (soft_area_sqft > 0 && !(soft_thickness_in > 0)) return { error: "Carpet and pad thickness must be positive." };
  if (board_area_sqft > 0 && !(board_thickness_in > 0)) return { error: "Board thickness must be positive." };
  if (!(bulking_factor >= 1)) return { error: "Bulking factor cannot be below 1.0." };
  if (!(bag_capacity_gal > 0)) return { error: "Bag capacity must be positive." };
  if (!(container_cy > 0)) return { error: "Container size must be positive." };
  if (!(extracted_gal >= 0)) return { error: "Extracted liquid cannot be negative." };
  const soft_cf = soft_area_sqft * (soft_thickness_in / 12);
  const board_cf = board_area_sqft * (board_thickness_in / 12);
  const in_place_cf = soft_cf + board_cf;
  // Debris does not stay the size it was on the wall: carpet and pad in
  // particular bulk enormously once cut out and rolled.
  const loose_cf = in_place_cf * bulking_factor;
  const bag_cf = bag_capacity_gal / (1728 / 231);
  const bag_count = Math.ceil(loose_cf / bag_cf - 1e-9);
  const container_cf = container_cy * 27;
  const container_utilization_pct = loose_cf / container_cf * 100;
  const liquid_weight_lb = extracted_gal * 8.3454;
  if (![in_place_cf, loose_cf, bag_cf, container_cf, container_utilization_pct].every(Number.isFinite)) return { error: "Disposal math is not a finite value." };
  return {
    soft_cf, board_cf, in_place_cf, loose_cf, bag_cf, bag_count,
    container_cf, container_utilization_pct, liquid_weight_lb,
    oversized: container_utilization_pct < 50 - 1e-9 * Math.abs(50),
    note: "The waste stream a Category 3 loss produces, sized on the volume it actually occupies and split the way it actually leaves the building. Demolition debris does not stay the size it was on the wall. Carpet and pad in particular bulk enormously once they are cut out and rolled -- a factor of two to three is ordinary -- so a takeoff done on in-place thickness underestimates the container by that factor, which is why both numbers are printed and the container is sized on the loose one. The routing split is the part specific to Category 3, and it is the reason the liquid is reported separately rather than folded in. SOLIDS are bagged, sealed, and removed through the containment. LIQUIDS are the extracted water, they are the bigger number by weight on most losses, and they do not go in the box at all -- they are routed to sanitary sewer where the authority permits it, which is a question to ask before the truck leaves rather than after. A sewage loss with 500 sq ft of carpet and pad and 120 sq ft of half-inch board from a flood cut is about 26 cubic ft in place and 78 loose at a factor of three, which is 18 contractor bags and a 10 yard box that is under a third full. That last finding is the useful one, because the box was going to be ordered by habit. Volume, containers, and routing only. It does not weigh the debris, and weight rather than volume governs a haul on dense material -- the roll-off haul-count calculation handles that side and takes a debris volume as its input. Bulking factors are observational and vary with the material, how it is cut, and how it is rolled or folded. Whether Category 3 solids are ordinary construction debris or a regulated waste stream is a LOCAL determination that differs by jurisdiction and is worth a phone call, and sanitary discharge of extracted water requires the sewer authority's approval. This does not address containment construction, negative pressure, PPE, worker decontamination, or the antimicrobial and cleaning steps that precede removal. ANSI/IICRC S500, the local solid waste and sewer authorities, and OSHA govern.",
  };
}

export const sewageLossDisposalExample = { inputs: { soft_area_sqft: 500, soft_thickness_in: 0.5, board_area_sqft: 120, board_thickness_in: 0.5, bulking_factor: 3, bag_capacity_gal: 33, container_cy: 10, extracted_gal: 620 } };

RESTORATION_RENDERERS["sewage-loss-disposal"] = _simpleRenderer({
  citation: "Citation: in-place debris volume from area times thickness, a bulking factor applied to get the loose volume the container actually sees, bag count at 7.48052 gallons per cubic foot, and a container at 27 cubic ft per cubic yard, by name. The liquid fraction is reported separately because it routes separately. Whether Category 3 solids are ordinary construction debris or a regulated waste stream is a LOCAL determination, and sanitary discharge of extracted water requires the sewer authority's approval. ANSI/IICRC S500, the local solid waste and sewer authorities, and OSHA govern.",
  example: sewageLossDisposalExample.inputs,
  fields: [
    { key: "soft_area_sqft", label: "Carpet and pad removed (sq ft)", kind: "number" },
    { key: "soft_thickness_in", label: "Carpet and pad thickness (in)", kind: "number" },
    { key: "board_area_sqft", label: "Drywall or board removed (sq ft)", kind: "number" },
    { key: "board_thickness_in", label: "Board thickness (in)", kind: "number" },
    { key: "bulking_factor", label: "Bulking factor once cut and rolled", kind: "number", whenBlank: 3 },
    { key: "bag_capacity_gal", label: "Disposal bag capacity (gal)", kind: "number", whenBlank: 33 },
    { key: "container_cy", label: "Roll-off container size (cubic yards)", kind: "number", whenBlank: 10 },
    { key: "extracted_gal", label: "Extracted liquid (gal)", kind: "number" },
  ],
  outputs: [
    { key: "v", id: "sld-out-v", label: "Debris volume", value: (r) => fmt(r.in_place_cf, 1) + " cubic ft in place, " + fmt(r.loose_cf, 1) + " cubic ft loose" },
    { key: "b", id: "sld-out-b", label: "Bags", value: (r) => fmt(r.bag_count, 0) + " " + (fmt(r.bag_count, 0) === "1" ? "bag" : "bags") + " at " + fmt(r.bag_cf, 2) + " cubic ft each" },
    { key: "c", id: "sld-out-c", label: "Container", value: (r) => fmt(r.container_cf, 0) + " cubic ft of box, " + fmt(r.container_utilization_pct, 0) + "% used" + (r.oversized ? " -- the box is oversized for this debris" : "") },
    { key: "l", id: "sld-out-l", label: "Liquid, routed separately", value: (r) => fmt(r.liquid_weight_lb, 0) + " lb of extracted water, which does not go in the box" },
    { key: "n", id: "sld-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeSewageLossDisposal,
});

// ===================== spec-v2048: room or box volume =====================
// The volume of a rectangular room, container or box from its three sides:
// cubic feet = length x width x height, then cubic yards (27 cu ft), US
// gallons (7.48052 per cu ft), liters (28.3168 per cu ft) and cubic meters.
// dims: in { length_ft: L, width_ft: L, height_ft: L } out: { cubic_feet: L^3, cubic_yards: L^3, gallons: L^3, liters: L^3, cubic_meters: L^3, floor_area_ft2: L^2 }
export function computeRoomVolume({ length_ft, width_ft, height_ft } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const L = Number(length_ft), W = Number(width_ft), H = Number(height_ft);
  if (!(L > 0 && L <= 10000 && W > 0 && W <= 10000)) return { error: "Length and width must each be more than 0 and at most 10,000 ft." };
  if (!(H > 0 && H <= 1000)) return { error: "Height must be more than 0 and at most 1,000 ft." };
  const cubic_feet = L * W * H;
  return {
    cubic_feet,
    cubic_yards: cubic_feet / 27,
    gallons: cubic_feet * 1728 / 231,
    liters: cubic_feet * 28.316846592,
    cubic_meters: cubic_feet * 0.028316846592,
    floor_area_ft2: L * W,
    note: "Volume = length x width x height, measured inside. A 12 x 10 ft room with an 8 ft ceiling holds 960 cubic ft. That figure sizes air changes (CFM x 60 / volume), air scrubbers and purifiers, foggers and ozone treatments, and the air a dehumidifier works on; in yards it orders fill or debris space, and in gallons it is what the space would hold as water. For a room that is not one rectangle, split it into rectangles and add them; a vaulted or sloped ceiling uses the average height.",
  };
}

export const roomVolumeExample = { inputs: { length_ft: 12, width_ft: 10, height_ft: 8 } };

RESTORATION_RENDERERS["room-volume"] = _simpleRenderer({
  citation: "Citation: volume arithmetic (first principles): cubic feet = length x width x height; 27 cubic ft per cubic yard; 1,728 / 231 = 7.48052 US gallons per cubic ft; 28.316846592 liters per cubic ft (NIST SP 811).",
  example: roomVolumeExample.inputs,
  fields: [
    { key: "length_ft", label: "Length (ft)", kind: "number", attrs: { step: "any", min: "0", max: "10000" } },
    { key: "width_ft", label: "Width (ft)", kind: "number", attrs: { step: "any", min: "0", max: "10000" } },
    { key: "height_ft", label: "Height or ceiling height (ft)", kind: "number", attrs: { step: "any", min: "0", max: "1000" } },
  ],
  outputs: [
    { key: "v", id: "rvol-out-v", label: "Volume", value: (r) => fmt(r.cubic_feet, 1) + " cubic ft = " + fmt(r.cubic_yards, 2) + " cubic yd" },
    { key: "g", id: "rvol-out-g", label: "As liquid", value: (r) => fmt(r.gallons, 0) + " US gal = " + fmt(r.liters, 0) + " L (" + fmt(r.cubic_meters, 2) + " m³)" },
    { key: "a", id: "rvol-out-a", label: "Floor area", value: (r) => fmt(r.floor_area_ft2, 1) + " sq ft" },
    { key: "n", id: "rvol-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeRoomVolume,
});

// ===================== spec-v2049: cylinder volume =====================
// The volume of a round tank, tube, column form, hole or pond from its inside
// diameter and height: cubic feet = pi x (D/2)^2 x H, then cubic yards, US
// gallons, liters and cubic meters.
// dims: in { diameter_ft: L, height_ft: L } out: { cubic_feet: L^3, cubic_yards: L^3, gallons: L^3, liters: L^3, cubic_meters: L^3, base_area_ft2: L^2 }
export function computeCylinderVolume({ diameter_ft, height_ft } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const D = Number(diameter_ft), H = Number(height_ft);
  if (!(D > 0 && D <= 1000)) return { error: "Diameter must be more than 0 and at most 1,000 ft." };
  if (!(H > 0 && H <= 1000)) return { error: "Height or depth must be more than 0 and at most 1,000 ft." };
  const base_area_ft2 = Math.PI * (D / 2) * (D / 2);
  const cubic_feet = base_area_ft2 * H;
  return {
    cubic_feet,
    cubic_yards: cubic_feet / 27,
    gallons: cubic_feet * 1728 / 231,
    liters: cubic_feet * 28.316846592,
    cubic_meters: cubic_feet * 0.028316846592,
    base_area_ft2,
    note: "Volume = pi x (diameter / 2)^2 x height, measured inside. One 2 ft wide, 4 ft tall drum holds 12.57 cubic ft, or 94 US gallons. Use it for a round tank, a column form or sonotube, a post hole, a well casing or a round pond of even depth; a tank with domed or dished ends, or one lying on its side and partly full, needs a tank calculator.",
  };
}

export const cylinderVolumeExample = { inputs: { diameter_ft: 2, height_ft: 4 } };

RESTORATION_RENDERERS["cylinder-volume"] = _simpleRenderer({
  citation: "Citation: volume of a right circular cylinder (first principles): V = pi r^2 h; 27 cubic ft per cubic yard; 1,728 / 231 = 7.48052 US gallons per cubic ft; 28.316846592 liters per cubic ft (NIST SP 811).",
  example: cylinderVolumeExample.inputs,
  fields: [
    { key: "diameter_ft", label: "Inside diameter (ft)", kind: "number", attrs: { step: "any", min: "0", max: "1000" } },
    { key: "height_ft", label: "Height or depth (ft)", kind: "number", attrs: { step: "any", min: "0", max: "1000" } },
  ],
  outputs: [
    { key: "v", id: "cvol-out-v", label: "Volume", value: (r) => fmt(r.cubic_feet, 2) + " cubic ft = " + fmt(r.cubic_yards, 3) + " cubic yd" },
    { key: "g", id: "cvol-out-g", label: "As liquid", value: (r) => fmt(r.gallons, 1) + " US gal = " + fmt(r.liters, 0) + " L (" + fmt(r.cubic_meters, 3) + " m³)" },
    { key: "a", id: "cvol-out-a", label: "Base area", value: (r) => fmt(r.base_area_ft2, 2) + " sq ft" },
    { key: "n", id: "cvol-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeCylinderVolume,
});

// ===================== spec-v2050: percent of a number =====================
// The part a percentage is of a number, and the number raised or lowered by
// it: part = number x percent / 100. The arithmetic behind a tip, a sales tax,
// a discount, a markup on cost or a waste allowance.
// dims: in { percent: dimensionless, number: dimensionless } out: { part: dimensionless, increased: dimensionless, decreased: dimensionless }
export function computePercentOf({ percent, number } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (percent == null || percent === "" || number == null || number === "") return { error: "Enter both the percent and the number." };
  const p = Number(percent), n = Number(number);
  if (!(Math.abs(p) <= 1e6)) return { error: "Percent must be between -1,000,000 and 1,000,000." };
  if (!(Math.abs(n) <= 1e15)) return { error: "Number must be between -1e15 and 1e15." };
  const part = n * p / 100;
  return {
    part,
    increased: n + part,
    decreased: n - part,
    note: "Part = number x percent / 100. 15% of 240 is 36, so 240 raised by 15% is 276 and lowered by 15% is 204. Raising by a percent and then lowering by the same percent does not return the start: 240 up 15% then down 15% is 234.6, because the second percent is taken of the larger number.",
  };
}

export const percentOfExample = { inputs: { percent: 15, number: 240 } };

RESTORATION_RENDERERS["percent-of"] = _simpleRenderer({
  citation: "Citation: percentage arithmetic (first principles): part = number x percent / 100; increased = number + part; decreased = number - part.",
  example: percentOfExample.inputs,
  fields: [
    { key: "percent", label: "Percent (%)", kind: "number", attrs: { step: "any" } },
    { key: "number", label: "Of this number", kind: "number", attrs: { step: "any" } },
  ],
  outputs: [
    { key: "p", id: "pct-out-p", label: "Part", value: (r) => fmt(r.part, 4) },
    { key: "u", id: "pct-out-u", label: "Number increased by it", value: (r) => fmt(r.increased, 4) },
    { key: "d", id: "pct-out-d", label: "Number decreased by it", value: (r) => fmt(r.decreased, 4) },
    { key: "n", id: "pct-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computePercentOf,
});
