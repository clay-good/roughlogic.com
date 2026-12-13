// Group C: HVAC calculators (utilities 21 through 31).
//
// Manual J cooling and heating estimators (utilities 21 and 22) are
// simplified and run in a Web Worker. Every Manual J view carries the
// inline notice that the result is a simplified estimate and that a
// code-compliant load calculation requires Manual J.

import {
  darcyWeisbachFrictionLoss,
  hazenWilliamsFrictionLoss,
  psychrometric,
  saturationVaporPressure_hPa,
  dewPointFromVaporPressure_C,
  colebrookFrictionFactor,
  F_to_C,
  C_to_F,
} from "./pure-math.js";
import { renderLimitationBanner, getLimitationCopy } from "./limitation-banner.js";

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


// --- Utility 21 + 22: Manual J Cooling/Heating (simplified) ---
//
// The full Manual J methodology is licensed by ACCA. This is a simplified
// engineering estimator using the underlying physics: conductive transmission
// through the envelope, infiltration, internal gains, latent and solar load
// fractions. The output is for sizing-orientation only; a code-compliant
// load calculation requires Manual J.

// U-factor presets (BTU/hr*ft^2*F) drawn from typical engineering references.
// These are physical heat-transfer coefficients, not ASHRAE table reproductions.
export const U_FACTORS = {
  wall: { poor: 0.20, average: 0.10, good: 0.06 },
  ceiling: { poor: 0.10, average: 0.05, good: 0.03 },
  floor: { poor: 0.15, average: 0.08, good: 0.04 },
  window: { single: 1.10, double: 0.50, triple: 0.30 },
};

// dims: in { floor_area_ft2: L^2, wall_area_ft2: L^2, window_area_ft2: L^2, ceiling_area_ft2: L^2, insulation_level: dimensionless, window_type: dimensionless, occupants: dimensionless, outdoor_design_F: T, indoor_design_F: T, solar_factor: dimensionless, ach: T^-1, ceiling_height_ft: L, outdoor_RH_percent: dimensionless } out: { conductive_BTU_hr: M L^2 T^-3, solar_BTU_hr: M L^2 T^-3, internal_gain_BTU_hr: M L^2 T^-3, infiltration_BTU_hr: M L^2 T^-3, sensible_BTU_hr: M L^2 T^-3, latent_BTU_hr: M L^2 T^-3, total_BTU_hr: M L^2 T^-3, tons: M L^2 T^-3, SHR: dimensionless }
export function manualJCooling({
  floor_area_ft2,
  wall_area_ft2,
  window_area_ft2,
  ceiling_area_ft2,
  insulation_level = "average",
  window_type = "double",
  occupants = 2,
  outdoor_design_F,
  indoor_design_F = 75,
  solar_factor = 30,
  ach = 0.5,
  ceiling_height_ft = 8,
  outdoor_RH_percent = 50,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A DECLARED bound is not an enforced one: the page's number box stops a
  // negative, the agent door hands it straight to the compute, and the
  // sign-typo guard skips any field declaring min >= 0 -- so this one was
  // unguarded on both counts. Checks the SUPPLIED value, so a blank box
  // still takes its default.
  if (Number(arguments[0]?.window_area_ft2) < 0 || Number(arguments[0]?.wall_area_ft2) < 0 || Number(arguments[0]?.floor_area_ft2) < 0) return { error: "Floor, wall, and window areas cannot be negative (ft^2)." };
  // ach and ceiling height (and the cooling solar factor) were door-only until 2026-12-07 and
  // unguarded: a negative ach returned a negative infiltration load with no error.
  if (!(Number(ach) >= 0 && Number(ach) <= 5)) return { error: "Air changes per hour must be from 0 to 5 (0.35 tight, 0.5 average, 1 or more leaky)." };
  if (!(Number(ceiling_height_ft) > 0 && Number(ceiling_height_ft) <= 50)) return { error: "Ceiling height must be above 0 and at most 50 ft." };
  if (!(Number(solar_factor) >= 0 && Number(solar_factor) <= 300)) return { error: "Solar factor must be from 0 to 300 BTU/hr per ft^2 of window (30 typical)." };
  if ([floor_area_ft2].some((x) => Number(x) < 0)) return { error: "Floor area cannot be negative." };
  // A blank outdoor design temperature read as 0 F gave a zero conduction load.
  if (outdoor_design_F === null || outdoor_design_F === undefined || outdoor_design_F === "") return { error: "Enter the outdoor design temperature (F)." };
  const dT = Math.max(0, outdoor_design_F - indoor_design_F);
  const Uw = U_FACTORS.wall[insulation_level];
  const Uc = U_FACTORS.ceiling[insulation_level];
  const Uf = U_FACTORS.floor[insulation_level];
  const Uwin = U_FACTORS.window[window_type];

  const conductive_BTU_hr =
    Uw * wall_area_ft2 * dT +
    Uc * ceiling_area_ft2 * dT +
    Uf * floor_area_ft2 * (dT * 0.3) +
    Uwin * window_area_ft2 * dT;

  const solar_BTU_hr = solar_factor * window_area_ft2;

  const internal_gain_BTU_hr = occupants * 230 + floor_area_ft2 * 0.5;

  const volume_ft3 = floor_area_ft2 * ceiling_height_ft;
  // 1.08 = sensible heat factor for air at standard conditions.
  const infiltration_BTU_hr = 1.08 * (ach * volume_ft3) / 60 * dT;

  const sensible_BTU_hr = conductive_BTU_hr + solar_BTU_hr + internal_gain_BTU_hr + infiltration_BTU_hr;

  // Latent load: outdoor humidity above indoor target drives moisture removal.
  // 0.68 = latent factor at standard conditions; convert RH to grains/lb diff.
  const indoor = psychrometric({ T_C: F_to_C(indoor_design_F), RH_percent: 50 });
  const outdoor = psychrometric({ T_C: F_to_C(outdoor_design_F), RH_percent: outdoor_RH_percent });
  const dW_grains_per_lb = Math.max(0, outdoor.GPP - indoor.GPP);
  const latent_BTU_hr = 0.68 * (ach * volume_ft3) / 60 * dW_grains_per_lb;

  const total_BTU_hr = sensible_BTU_hr + latent_BTU_hr;
  const tons = total_BTU_hr / 12000;

  return {
    conductive_BTU_hr,
    solar_BTU_hr,
    internal_gain_BTU_hr,
    infiltration_BTU_hr,
    sensible_BTU_hr,
    latent_BTU_hr,
    total_BTU_hr,
    tons,
    SHR: total_BTU_hr > 0 ? sensible_BTU_hr / total_BTU_hr : null,
  };
}

export const manualJCoolingExample = {
  inputs: {
    floor_area_ft2: 1500, wall_area_ft2: 1200, window_area_ft2: 200, ceiling_area_ft2: 1500,
    insulation_level: "average", window_type: "double", occupants: 4, outdoor_design_F: 95, indoor_design_F: 75,
  },
  expectedRange: { tons: { min: 1.5, max: 6 } },
};

// dims: in { floor_area_ft2: L^2, wall_area_ft2: L^2, window_area_ft2: L^2, ceiling_area_ft2: L^2, insulation_level: dimensionless, window_type: dimensionless, outdoor_design_F: T, indoor_design_F: T, ach: T^-1, ceiling_height_ft: L } out: { conductive_BTU_hr: M L^2 T^-3, infiltration_BTU_hr: M L^2 T^-3, total_BTU_hr: M L^2 T^-3, tons: M L^2 T^-3 }
export function manualJHeating({
  floor_area_ft2,
  wall_area_ft2,
  window_area_ft2,
  ceiling_area_ft2,
  insulation_level = "average",
  window_type = "double",
  outdoor_design_F,
  indoor_design_F = 70,
  ach = 0.5,
  ceiling_height_ft = 8,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // ach and ceiling height (and the cooling solar factor) were door-only until 2026-12-07 and
  // unguarded: a negative ach returned a negative infiltration load with no error.
  if (!(Number(ach) >= 0 && Number(ach) <= 5)) return { error: "Air changes per hour must be from 0 to 5 (0.35 tight, 0.5 average, 1 or more leaky)." };
  if (!(Number(ceiling_height_ft) > 0 && Number(ceiling_height_ft) <= 50)) return { error: "Ceiling height must be above 0 and at most 50 ft." };
  if ([floor_area_ft2].some((x) => Number(x) < 0)) return { error: "Floor area cannot be negative." };
  if (outdoor_design_F === null || outdoor_design_F === undefined || outdoor_design_F === "") return { error: "Enter the outdoor design temperature (F)." };
  const dT = Math.max(0, indoor_design_F - outdoor_design_F);
  const Uw = U_FACTORS.wall[insulation_level];
  const Uc = U_FACTORS.ceiling[insulation_level];
  const Uf = U_FACTORS.floor[insulation_level];
  const Uwin = U_FACTORS.window[window_type];

  const conductive_BTU_hr =
    Uw * wall_area_ft2 * dT +
    Uc * ceiling_area_ft2 * dT +
    Uf * floor_area_ft2 * (dT * 0.5) +
    Uwin * window_area_ft2 * dT;

  const volume_ft3 = floor_area_ft2 * ceiling_height_ft;
  const infiltration_BTU_hr = 1.08 * (ach * volume_ft3) / 60 * dT;

  const total_BTU_hr = conductive_BTU_hr + infiltration_BTU_hr;
  // v8 §C.3: surface tons alongside BTU/hr (1 ton = 12 000 BTU/hr).
  // Heat-pump sizing typically reads in tons; gas furnaces in BTU/hr.
  // Showing both eliminates a mental conversion at a sizing decision.
  const tons = total_BTU_hr / 12000;
  return {
    conductive_BTU_hr,
    infiltration_BTU_hr,
    total_BTU_hr,
    tons,
  };
}

export const manualJHeatingExample = {
  inputs: {
    floor_area_ft2: 1500, wall_area_ft2: 1200, window_area_ft2: 200, ceiling_area_ft2: 1500,
    insulation_level: "average", window_type: "double", outdoor_design_F: 10, indoor_design_F: 70,
  },
};

// --- Utility 23: Duct Sizing ---
//
// From CFM and friction rate, compute required round duct diameter using
// Darcy-Weisbach with standard surface roughness. Equivalent rectangular
// dimensions via the standard equivalent-diameter formula.

const AIR_DENSITY_LB_FT3 = 0.075;
const DUCT_ROUGHNESS_FT = 0.0003; // galvanized steel default

// dims: in { cfm: L^3 T^-1, friction_in_wc_per_100ft: dimensionless, roughness_ft: L, material: dimensionless } out: { velocity_fpm: L T^-1, round_diameter_in: L, equivalent_square_in: L }
export function computeDuctSize({ cfm, friction_in_wc_per_100ft = 0.08, roughness_ft = DUCT_ROUGHNESS_FT, material = null }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page could only size galvanized duct until 2026-11-15; flex is about ten times
  // rougher and needs a larger diameter at the same friction rate. An explicit
  // roughness_ft still overrides the material.
  if (material != null && material !== "") {
    if (!Object.hasOwn(DUCT_ROUGHNESS_FT_v7, material)) return { error: "Duct material must be one of: " + Object.keys(DUCT_ROUGHNESS_FT_v7).join(", ") + "." };
    if (!(arguments[0] && Object.hasOwn(arguments[0], "roughness_ft") && arguments[0].roughness_ft != null && arguments[0].roughness_ft !== "")) roughness_ft = DUCT_ROUGHNESS_FT_v7[material];
  }
  // `!(x > 0)` rather than `x <= 0`: a CFM left out is undefined, and NaN <= 0 is false, so a call with no
  // airflow used to return a 2 in duct.
  // A blank (null) friction rate is the declared 0.08 design rate, the same
  // value the page prefills; a typed 0 is still refused (2026-11-23).
  if (friction_in_wc_per_100ft == null || friction_in_wc_per_100ft === "") friction_in_wc_per_100ft = 0.08;
  if (!(cfm > 0) || !(friction_in_wc_per_100ft > 0)) return { error: "Provide positive CFM and friction rate." };

  // Solve d (in inches) such that Darcy-Weisbach friction rate equals target.
  // 1 in w.c./100 ft = 5.197 lb/ft^2 / 100 ft = 0.05197 lb/ft^3 of head loss along pipe.
  // Convert h_f (m) per L (m) to in w.c. per 100 ft: 1 m of air column ~ unchanged
  // because air density is fixed; instead compute pressure drop directly.
  // Pressure loss per 100 ft: dP_pa = f * (100*0.3048 / d_m) * 0.5 * rho_air * v^2
  // dP_in_wc = dP_pa / 248.84

  const rho_air = 1.204; // SI for default
  const mu = 1.825e-5;

  let d_m_low = 0.05, d_m_high = 1.5;
  for (let i = 0; i < 60; i++) {
    const d_m = (d_m_low + d_m_high) / 2;
    const A = Math.PI * (d_m / 2) ** 2;
    const Q_m3_s = (cfm * 0.000471947);
    const v = Q_m3_s / A;
    const Re = (rho_air * v * d_m) / mu;
    let f;
    if (Re < 2300) f = 64 / Re;
    else {
      let invSqrtF = -2 * Math.log10((roughness_ft * 0.3048) / d_m / 3.7 + 2.51 / (Re * 0.04));
      for (let k = 0; k < 20; k++) {
        const fk = 1 / (invSqrtF * invSqrtF);
        invSqrtF = -2 * Math.log10((roughness_ft * 0.3048) / d_m / 3.7 + 2.51 / (Re * Math.sqrt(fk)));
      }
      f = 1 / (invSqrtF * invSqrtF);
    }
    const L_m = 100 * 0.3048;
    const dP_pa = f * (L_m / d_m) * 0.5 * rho_air * v * v;
    const dP_in_wc = dP_pa / 248.84;
    if (dP_in_wc > friction_in_wc_per_100ft) d_m_low = d_m; else d_m_high = d_m;
  }
  const d_in = ((d_m_low + d_m_high) / 2) / 0.0254;

  // Equivalent rectangular: D_e = 1.30 * (a*b)^0.625 / (a+b)^0.250
  // For a square duct s, D_e = 1.30 * s^1.25 / (2s)^0.25 = 1.30 * s / 2^0.25 = 1.0925 * s.
  // So square s = D_e / 1.0925.
  const square_in = d_in / 1.0925;

  // v8 §C.3: friction-rate benchmark color so the renderer can show a
  // green / yellow / red badge against ACCA Manual D typical bands.
  // green ≤ 0.08 in WC/100 ft; yellow 0.08-0.12; red > 0.12.
  let friction_color, friction_label;
  if (friction_in_wc_per_100ft <= 0.08) { friction_color = "green"; friction_label = "low (<= 0.08 in WC / 100 ft; quiet, lower static)"; }
  else if (friction_in_wc_per_100ft <= 0.12) { friction_color = "yellow"; friction_label = "moderate (0.08-0.12 in WC / 100 ft; typical residential)"; }
  else { friction_color = "red"; friction_label = "high (> 0.12 in WC / 100 ft; check noise + AHU static budget)"; }
  // spec-v27 EN: residential velocity ceiling check (ACCA Manual D / SMACNA):
  // trunk <= 900 fpm, branch <= 600 fpm. Additive; reported alongside the
  // friction band so the prior output is unchanged.
  const velocity_fpm = (cfm / (Math.PI * (d_in / 12 / 2) ** 2));
  const within_trunk = velocity_fpm <= 900 + 1e-9 * Math.abs(900);
  const within_branch = velocity_fpm <= 600 + 1e-9 * Math.abs(600);
  let velocity_label;
  if (within_branch) velocity_label = "within branch ceiling (<= 600 fpm) and trunk ceiling (<= 900 fpm)";
  else if (within_trunk) velocity_label = "within trunk ceiling (<= 900 fpm) but over the 600 fpm branch ceiling";
  else velocity_label = "over the 900 fpm trunk ceiling (check noise/comfort)";
  return {
    round_diameter_in: d_in,
    velocity_fpm,
    equivalent_square_in: square_in,
    friction_color,
    friction_label,
    velocity_within_trunk: within_trunk,
    velocity_within_branch: within_branch,
    velocity_label,
  };
}

export const ductSizingExample = {
  inputs: { cfm: 400, friction_in_wc_per_100ft: 0.08 },
  expectedRange: { round_diameter_in: { min: 8, max: 14 } },
};

// --- Utility 24: Static Pressure (HVAC) ---

// dims: in { elements: dimensionless } out: { total_in_wc: M L^-1 T^-2 }
export function computeStaticPressureHvac({ elements }) {
  // elements: array of { name, dp_in_wc }.
  // A negative pressure drop was added in and lowered the total until 2026-11-15.
  const neg = (elements || []).find((e) => Number(e.dp_in_wc) < 0);
  if (neg) return { error: (neg.name || "A component") + " pressure drop cannot be negative (in. w.c.)." };
  let total = 0;
  for (const e of elements || []) total += Number(e.dp_in_wc) || 0;
  return { total_in_wc: total, items: elements || [] };
}

export const staticPressureHvacExample = {
  inputs: { elements: [
    { name: "Filter", dp_in_wc: 0.10 },
    { name: "Coil", dp_in_wc: 0.30 },
    { name: "Supply duct", dp_in_wc: 0.20 },
    { name: "Return duct", dp_in_wc: 0.10 },
  ]},
  expected: { total_in_wc: 0.70 },
};

// --- Utility 27: SEER and EER Conversion ---

// dims: in { value: dimensionless, from: dimensionless, cooling_load_btu_hr: M L^2 T^-3, annual_hours: T, electricity_rate: dimensionless } out: { seer: dimensionless, annual_kwh: M L^2 T^-2, annual_cost_usd: dimensionless, SEER: dimensionless, SEER2_estimate: dimensionless }
export function computeSeerEer({ value, from, cooling_load_btu_hr = 0, annual_hours = 0, electricity_rate = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // NREL Building America House Simulation Protocols (Wassmer 2003): EER = -0.02 SEER^2 + 1.12 SEER;
  // the inverse is the smaller root, SEER = (1.12 - sqrt(1.2544 - 0.08 EER)) / 0.04. Until 2026-10-02
  // this took EER = SEER / 1.12, which drops the square term and read 12% high at SEER 16, 24% at 20.
  // The 0.95 factor is the ~4.5% DOE 10 CFR 430 App. M1 external-static delta
  // (SEER2 ~ SEER * 0.95), user-confirmable against the nameplate.
  const eerOf = (S) => -0.02 * S * S + 1.12 * S;
  const seerOf = (E) => (1.12 - Math.sqrt(1.2544 - 0.08 * E)) / 0.04;
  if (from === "EER" || from === "EER2") {
    const E = from === "EER" ? value : value / 0.95;
    if (!(E > 0 && E <= 15.68)) return { error: "EER must be above 0 and at most 15.68, where the NREL SEER-EER curve peaks." };
  } else if ((from === "SEER" || from === "SEER2") && !(value > 0 && (from === "SEER" ? value : value / 0.95) <= 28)) {
    return { error: "SEER must be above 0 and at most 28, the range of the NREL SEER-EER relation." };
  }
  let out, seer;
  if (from === "EER") { seer = seerOf(value); out = { SEER: seer, SEER2_estimate: seer * 0.95 }; }
  else if (from === "SEER") { seer = value; out = { EER: eerOf(value), EER2_estimate: eerOf(value) * 0.95 }; }
  else if (from === "SEER2") { seer = value / 0.95; out = { SEER: seer, EER: eerOf(seer) }; }
  else if (from === "EER2") { seer = seerOf(value / 0.95); out = { EER: value / 0.95, SEER: seer }; }
  else return { error: "Unknown rating system." };
  // v23 EN.1: optional annual-kWh / $ cross-check from a cooling load + rate.
  // annual_kWh = load_BTU/hr * hours / (SEER * 1000). Default (no load) omits it.
  const load = Number(cooling_load_btu_hr) || 0, hrs = Number(annual_hours) || 0, rate = Number(electricity_rate) || 0;
  let annual_kwh = null, annual_cost_usd = null;
  if (load > 0 && hrs > 0 && seer > 0 && Number.isFinite(load) && Number.isFinite(hrs) && Number.isFinite(seer)) {
    const kwh = (load * hrs) / (seer * 1000);
    if (Number.isFinite(kwh)) {
      annual_kwh = kwh;
      if (rate > 0 && Number.isFinite(rate)) annual_cost_usd = kwh * rate;
    }
  }
  return { ...out, annual_kwh, annual_cost_usd };
}

export const seerEerExample = {
  inputs: { value: 12, from: "EER" },
  expectedRange: { SEER: { min: 14, max: 15 } },
};

// --- Utility 28: Heat Pump Balance Point ---

// dims: in { heating_capacity_btu_hr_at_design: M L^2 T^-3, design_outdoor_F: T, building_heat_loss_btu_hr: M L^2 T^-3, indoor_F: T } out: { balance_point_F: T, aux_heat_btu_hr: M L^2 T^-3, aux_strip_kw: M L^2 T^-3 }
export function computeBalancePoint({ heating_capacity_btu_hr_at_design, design_outdoor_F, building_heat_loss_btu_hr, indoor_F = 65 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (![heating_capacity_btu_hr_at_design, design_outdoor_F, building_heat_loss_btu_hr].every((x) => x !== null && x !== undefined && x !== "" && Number.isFinite(Number(x)))) return { error: "Enter the heat pump capacity, the design outdoor temperature and the building heat loss." };
  if (!(Number(heating_capacity_btu_hr_at_design) > 0) || !(Number(building_heat_loss_btu_hr) > 0)) return { error: "Capacity and heat loss must be positive (Btu/h)." };
  if (!(Number(design_outdoor_F) <= Number(indoor_F) - 1)) return { error: "The design outdoor temperature must be at least a degree below the indoor balance temperature." };
  // Capacity falls roughly linearly with outdoor temperature; building load
  // is linear in (indoor - outdoor). Solve for outdoor temp where they meet.
  // Capacity model: Q_cap(T) = Q_design + slope * (T - design_F).
  // Use a simple slope: capacity rises 1 percent per degree F above design.
  const slope_capacity = heating_capacity_btu_hr_at_design * 0.01;
  const slope_load = building_heat_loss_btu_hr / Math.max(1, (indoor_F - design_outdoor_F));
  // Q_cap(T) = Q_design + s_c * (T - design); Q_load(T) = s_l * (indoor - T)
  // Solve s_c*(T - d) + Q_d = s_l*(indoor - T)
  // T*(s_c + s_l) = s_l*indoor + s_c*d - Q_d
  const T = (slope_load * indoor_F + slope_capacity * design_outdoor_F - heating_capacity_btu_hr_at_design) / (slope_capacity + slope_load);
  // v23 EN.3: supplemental (strip) heat required at the design condition.
  // Q_aux = design heat loss - heat-pump capacity at design (>= 0); kW = Q_aux / 3412.
  let aux_heat_btu_hr = Math.max(0, building_heat_loss_btu_hr - heating_capacity_btu_hr_at_design);
  if (!Number.isFinite(aux_heat_btu_hr)) aux_heat_btu_hr = null;
  const aux_strip_kw = aux_heat_btu_hr === null ? null : aux_heat_btu_hr / 3412;
  return { balance_point_F: T, aux_heat_btu_hr, aux_strip_kw };
}

export const balancePointExample = {
  inputs: { heating_capacity_btu_hr_at_design: 30000, design_outdoor_F: 17, building_heat_loss_btu_hr: 50000, indoor_F: 65 },
};

// --- Utility 29: Sensible Heat Ratio ---

// dims: in { sensible_btu_hr: M L^2 T^-3, total_btu_hr: M L^2 T^-3 } out: { SHR: dimensionless }
export function computeSHR({ sensible_btu_hr, total_btu_hr }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(Number(total_btu_hr) > 0) || !(Number(sensible_btu_hr) >= 0)) return { error: "Enter a positive total load and a sensible load of zero or more (Btu/h)." };
  if (Number(sensible_btu_hr) > Number(total_btu_hr) * (1 + 1e-9)) return { error: "The sensible load cannot exceed the total load." };
  if (total_btu_hr <= 0) return { error: "Total load must be positive." };
  return { SHR: sensible_btu_hr / total_btu_hr };
}

export const shrExample = {
  inputs: { sensible_btu_hr: 24000, total_btu_hr: 30000 },
  expected: { SHR: 0.8 },
};

// --- Utility 30: CFM per Ton ---

// dims: in { tons: M L^2 T^-3, climate: dimensionless } out: { cfm_per_ton: dimensionless, total_cfm: L^3 T^-1 }
export function computeCfmPerTon({ tons, climate = "standard" }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const map = {
    dry:      { factor: 450, label: "Dry climate", hint: "high SHR (~0.85+); raise CFM to keep coil warmer and avoid over-dehumidification." },
    standard: { factor: 400, label: "Standard / mixed", hint: "typical SHR 0.75-0.80; default ACCA Manual S target." },
    humid:    { factor: 350, label: "Humid climate", hint: "low SHR (<0.75); reduce CFM to drive more latent removal." },
  };
  // v8 §C.3: explicit climate-selector input mode with a one-line hint.
  const m = Object.hasOwn(map, String(climate)) ? map[climate] : map.standard;
  if (!(tons > 0)) return { error: "Tons must be positive." };
  return {
    cfm_per_ton: m.factor,
    total_cfm: tons * m.factor,
    climate_label: m.label,
    climate_hint: m.hint,
  };
}

export const cfmPerTonExample = {
  inputs: { tons: 3, climate: "standard" },
  expected: { total_cfm: 1200 },
};

// --- Utility 31: Combustion Air ---

// dims: in { btu_input: M L^2 T^-3, room_volume_ft3: L^3 } out: { required_volume_ft3: L^3, opening_outdoor_in2: L^2, opening_indoor_in2: L^2 }
export function computeCombustionAir({ btu_input, room_volume_ft3 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(Number(btu_input) > 0)) return { error: "Enter the total appliance input (Btu/h)." };
  // Until 2026-09-26 a negative entry here returned a negative quantity with no error.
  if (["btu_input", "room_volume_ft3"].some((k) => Number(arguments[0]?.[k]) < 0)) return { error: "Appliance input and room volume cannot be negative." };
  // If room volume >= 50 ft^3 per 1000 BTU/hr, combustion air is "adequate
  // by volume" (standard rule of thumb). Otherwise combustion air must be
  // supplied; opening size approx 1 in^2 per 4000 BTU/hr from outdoors (two
  // openings, direct/vertical), or the larger 1 in^2 per 1000 BTU/hr from
  // indoor adjacent communicating spaces (that reservoir of air is limited).
  const required_volume_ft3 = (btu_input / 1000) * 50;
  const adequate_by_volume = room_volume_ft3 >= required_volume_ft3 - 1e-9 * Math.abs(required_volume_ft3);
  const opening_outdoor_in2 = btu_input / 4000;
  // IFGC 304.5.3.1: each indoor opening at least 1 in^2 per 1,000 Btu/h and
  // never less than 100 in^2 (the floor was missing until 2026-09-19).
  const opening_indoor_in2 = Math.max(btu_input / 1000, 100);
  return { required_volume_ft3, adequate_by_volume, opening_outdoor_in2, opening_indoor_in2 };
}

export const combustionAirExample = {
  inputs: { btu_input: 100000, room_volume_ft3: 4000 },
};

// combustion-air-max-input: the inverse of combustion-air. The standard
// (volume) method treats a space as adequate at 50 ft^3 per 1000 BTU/hr, so
// the largest appliance input a confined space supports WITHOUT added
// combustion-air openings is (room_volume_ft3 / 50) * 1000.
// dims: in { room_volume_ft3: L^3 } out: { max_btu_input: dimensionless, max_kbtu_input: dimensionless }
export function computeCombustionAirMaxInput({ room_volume_ft3 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const V = Number(room_volume_ft3);
  if (!(V > 0)) return { error: "Room volume must be positive (ft^3)." };
  const max_btu_input = (V / 50) * 1000;
  return {
    max_btu_input,
    max_kbtu_input: max_btu_input / 1000,
    note: "Standard (volume) method: 50 ft^3 per 1000 BTU/hr. Above this input the space is 'confined' and needs combustion-air openings (1 in^2 per 4000 BTU/hr from outdoors, the larger 1 in^2 per 1000 BTU/hr from adjacent indoor spaces), or use the known-air-infiltration-rate method. AHJ governs.",
  };
}

export const combustionAirMaxInputExample = {
  inputs: { room_volume_ft3: 4000 },
};

// =====================================================================
// v2 utilities (79-85): spec-v2.md section 2 Group C extensions.
// =====================================================================

// --- Utility 80: Approach and delta-T Diagnostics ---

// dims: in { value: dimensionless, low: dimensionless, high: dimensionless } out: { band: dimensionless }
export function bandLabel(value, low, high) {
  if (value < low) return "low";
  if (value > high) return "high";
  return "normal";
}

// dims: in { outdoor_F: T, condenser_saturation_F: T, supply_F: T, return_F: T, approach_normal_low: T, approach_normal_high: T, delta_T_normal_low: T, delta_T_normal_high: T } out: { approach_F: T, delta_T_F: T }
export function computeApproachDeltaT({
  outdoor_F, condenser_saturation_F, supply_F, return_F,
  approach_normal_low = 5, approach_normal_high = 20,
  delta_T_normal_low = 16, delta_T_normal_high = 22,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The bands are page inputs now (2026-11-15): an inverted pair is refused.
  if (Number(approach_normal_low) > Number(approach_normal_high) || Number(delta_T_normal_low) > Number(delta_T_normal_high)) return { error: "Each normal band's low end must not exceed its high end (F)." };
  // 0 F is a real reading, so a blank temperature cannot stand in for it.
  if (![outdoor_F, condenser_saturation_F, supply_F, return_F].every((x) => x !== null && x !== undefined && x !== "")) return { error: "Enter all four temperatures (F)." };
  const approach = condenser_saturation_F - outdoor_F;
  const delta_T = return_F - supply_F;
  return {
    approach_F: approach,
    approach_band: bandLabel(approach, approach_normal_low, approach_normal_high),
    delta_T_F: delta_T,
    delta_T_band: bandLabel(delta_T, delta_T_normal_low, delta_T_normal_high),
  };
}

export const approachDeltaTExample = {
  inputs: { outdoor_F: 90, condenser_saturation_F: 105, supply_F: 55, return_F: 75 },
  expected: { approach_F: 15, delta_T_F: 20 },
};

// --- Utility 81: Outdoor Air Mix ---
//
// mixed_T = OA_fraction * OA_T + (1 - OA_fraction) * RA_T
// mixed_W = mass-mixing of humidity ratios from psychrometric helpers.

// dims: in { return_T_F: T, return_RH_percent: dimensionless, outdoor_T_F: T, outdoor_RH_percent: dimensionless, oa_fraction: dimensionless } out: { mixed_T_F: T, oa_fraction: dimensionless, mixed_GPP: dimensionless, mixed_W_kg_kg: dimensionless, outdoor_W_kg_kg: dimensionless, return_W_kg_kg: dimensionless }
export function computeOutdoorAirMix({ return_T_F, return_RH_percent, outdoor_T_F, outdoor_RH_percent, oa_fraction }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (![return_T_F, return_RH_percent, outdoor_T_F, outdoor_RH_percent, oa_fraction].every((x) => x !== null && x !== undefined && x !== "" && Number.isFinite(Number(x)))) return { error: "Enter both air states (F and % RH) and the outdoor-air fraction." };
  if (![return_RH_percent, outdoor_RH_percent].every((x) => Number(x) >= 0 && Number(x) <= 100)) return { error: "Relative humidity is between 0 and 100%." };
  // -0.2 and 1.2 were clamped to 0 and 1 without a word until 2026-11-15.
  if (!(Number(oa_fraction) >= 0 && Number(oa_fraction) <= 1)) return { error: "Outdoor-air fraction must be from 0 to 1 (0.25, not 25)." };
  const f = Math.max(0, Math.min(1, Number(oa_fraction) || 0));
  const ra_T_C = F_to_C(return_T_F);
  const oa_T_C = F_to_C(outdoor_T_F);
  const ra = psychrometric({ T_C: ra_T_C, RH_percent: return_RH_percent });
  const oa = psychrometric({ T_C: oa_T_C, RH_percent: outdoor_RH_percent });
  // W = 0.622 e / (P - e) turns negative once the vapor pressure passes the
  // barometer (375 F at 50% RH read -4,037 grains per pound).
  if (![ra.W_kg_kg, oa.W_kg_kg].every((w) => Number.isFinite(w) && w >= 0)) return { error: "One of these air states has a vapor pressure above atmospheric, which moist air cannot hold; check the temperatures (F) and humidities." };
  const mixed_T_F = f * outdoor_T_F + (1 - f) * return_T_F;
  const mixed_W = f * oa.W_kg_kg + (1 - f) * ra.W_kg_kg;
  const mixed_GPP = mixed_W * 7000;
  return {
    mixed_T_F, mixed_W_kg_kg: mixed_W, mixed_GPP,
    return_W_kg_kg: ra.W_kg_kg, outdoor_W_kg_kg: oa.W_kg_kg, oa_fraction: f,
  };
}

export const outdoorAirMixExample = {
  inputs: { return_T_F: 75, return_RH_percent: 50, outdoor_T_F: 95, outdoor_RH_percent: 60, oa_fraction: 0.2 },
  expectedRange: { mixed_T_F: { min: 78.9, max: 79.1 } },
};

// --- Utility 82: Equivalent Length of Fittings ---

export const FITTING_EQUIVALENT_LENGTH_FT = {
  elbow_90_long: { "0.5": 1.0, "0.75": 1.4, "1": 1.7, "1.25": 2.3, "1.5": 2.7, "2": 3.5 },
  elbow_90_short: { "0.5": 1.5, "0.75": 2.0, "1": 2.5, "1.25": 3.5, "1.5": 4.0, "2": 5.0 },
  elbow_45: { "0.5": 0.8, "0.75": 1.0, "1": 1.3, "1.25": 1.7, "1.5": 2.0, "2": 2.6 },
  tee_branch: { "0.5": 4.0, "0.75": 5.0, "1": 6.0, "1.25": 7.0, "1.5": 8.0, "2": 10.0 },
  tee_run: { "0.5": 1.0, "0.75": 1.4, "1": 1.7, "1.25": 2.3, "1.5": 2.7, "2": 3.5 },
  gate_valve: { "0.5": 0.4, "0.75": 0.5, "1": 0.6, "1.25": 0.8, "1.5": 1.0, "2": 1.2 },
  ball_valve: { "0.5": 0.3, "0.75": 0.4, "1": 0.5, "1.25": 0.7, "1.5": 0.9, "2": 1.1 },
  check_valve: { "0.5": 4.0, "0.75": 5.0, "1": 7.0, "1.25": 9.0, "1.5": 11.0, "2": 13.0 },
};

// dims: in { items: dimensionless } out: { total_equivalent_ft: L }
export function computeEquivalentLength({ items = [] }) {
  let total = 0;
  const detail = [];
  for (const it of items) {
    const t = FITTING_EQUIVALENT_LENGTH_FT[it.type];
    if (!t) return { error: "Unknown fitting type: " + it.type };
    const ft = t[String(it.diameter)];
    if (ft === undefined) return { error: "Unknown diameter for " + it.type + ": " + it.diameter };
    const c = Number(it.count) || 0;
    if (!Number.isInteger(c) || c < 0) return { error: "Fitting counts must be whole numbers of zero or more." };
    total += ft * c;
    detail.push({ type: it.type, diameter: it.diameter, count: c, equivalent_ft_each: ft });
  }
  return { total_equivalent_ft: total, items: detail };
}

export const equivalentLengthExample = {
  inputs: { items: [
    { type: "elbow_90_long", diameter: "1", count: 4 },
    { type: "tee_branch", diameter: "1", count: 1 },
  ] },
  expected: { total_equivalent_ft: 4 * 1.7 + 1 * 6.0 },
};

// --- Utility 83: Wet-Bulb / Sling Psychrometer ---
//
// Solve for RH given dry-bulb (Td) and wet-bulb (Tw) using the standard
// psychrometric wet-bulb relation:
//   e = e_s(Tw) - A * P * (Td - Tw)
// where A is the psychrometric constant ~ 0.000662 1/C at sea-level
// pressure (1013.25 hPa). RH = e / e_s(Td).

// dims: in { dry_bulb_F: T, wet_bulb_F: T, P_hPa: M L^-1 T^-2 } out: { RH_percent: dimensionless, dew_point_F: T, GPP: dimensionless }
export function computeWetBulbPsychrometer({ dry_bulb_F, wet_bulb_F, P_hPa = 1013.25 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if ([dry_bulb_F, wet_bulb_F].some((x) => x === null || x === undefined || x === "" || !Number.isFinite(Number(x)))) return { error: "Enter the dry-bulb and wet-bulb temperatures (F)." };
  if (Number(wet_bulb_F) > Number(dry_bulb_F)) return { error: "The wet-bulb cannot be above the dry-bulb." };
  if (!(Number(P_hPa) > 300)) return { error: "Station pressure must be a real atmospheric pressure (hPa)." };
  const Td_C = F_to_C(dry_bulb_F);
  const Tw_C = F_to_C(wet_bulb_F);
  if (Tw_C > Td_C) return { error: "Wet-bulb cannot exceed dry-bulb." };
  const e_sw = saturationVaporPressure_hPa(Tw_C);
  const A = 0.000662; // 1/C
  const e = e_sw - A * P_hPa * (Td_C - Tw_C);
  // 160 F dry over 67 F wet used to return -51 grains per pound and a dew point of -213 F.
  if (!(e > 0)) return { error: "No air is that dry: a wet-bulb this far below the dry-bulb would need a negative vapor pressure. Check the two readings." };
  const e_sd = saturationVaporPressure_hPa(Td_C);
  const RH = Math.max(0, Math.min(100, (e / e_sd) * 100));
  // dew point from e:
  const ln = Math.log(Math.max(1e-9, e) / 6.1094);
  const dew_C = (243.04 * ln) / (17.625 - ln);
  const W = (0.622 * e) / (P_hPa - e);
  const GPP = W * 7000;
  return { RH_percent: RH, dew_point_F: dew_C * 9 / 5 + 32, GPP };
}

export const wetBulbPsychrometerExample = {
  inputs: { dry_bulb_F: 80, wet_bulb_F: 67 },
  expectedRange: { RH_percent: { min: 40, max: 60 } },
};

// --- Utility 84: Pipe Insulation Thickness ---
//
// Q = 2*pi*(k/12)*L*dT / ln(r2/r1) per unit length L=1, k entered per inch.
// Outer surface temperature is governed by ambient + Q*R_out where R_out
// is the outside film resistance. For estimation, iterate on r2 (i.e.
// thickness = r2 - r1) until Q matches a target heat loss that yields
// the desired surface temperature for a given outside film coefficient.
//
// For this calculator we accept ambient_F, surface_temp_limit_F, and pipe
// surface_temp_F (the warmer surface), insulation k (BTU*in/hr*ft^2*F),
// pipe outer diameter d_in. We solve for thickness such that the steady
// outer surface is below the limit, with an outside film coefficient of
// 1.65 BTU/hr/ft^2/F (still air on a horizontal pipe, public engineering
// reference value).

// Computed film added 2026-10-09: film_mode "computed" takes the outer coefficient from bare-pipe-heat-loss
// (Churchill-Chu natural convection + gray-body radiation + optional Churchill-Bernstein wind) at the jacket OD
// and the target surface temperature, inside the thickness bisection.
// dims: in { pipe_od_in: L, surface_temp_F: T, ambient_F: T, surface_limit_F: T, k_btu_in_per_hr_ft2_F: M L^2 T^-3, outside_film_coeff_btu_hr_ft2_F: M T^-3, at_thickness_in: L, alt_film_coeff_btu_hr_ft2_F: M T^-3, film_mode: dimensionless, jacket_emissivity: dimensionless, wind_mph: L T^-1 } out: { thickness_in: L, film_used_btu_hr_ft2_F: M T^-3, r2_in: L, r1_in: L, alt_thickness_in: L, alt_surface_at_thickness_F: T, surface_at_thickness_F: T }
export function computeInsulationThickness({
  pipe_od_in, surface_temp_F, ambient_F, surface_limit_F, k_btu_in_per_hr_ft2_F,
  outside_film_coeff_btu_hr_ft2_F = 1.65,
  at_thickness_in = 0, alt_film_coeff_btu_hr_ft2_F = 0,
  film_mode = "entered", jacket_emissivity = 0.9, wind_mph = 0,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Out-of-range values passed silently until 2026-11-15 (the page box already bounds them).
  { const x = arguments[0]?.jacket_emissivity; if (x != null && x !== "" && (Number(x) < 0 || Number(x) > 1)) return { error: "Jacket emissivity must be from 0 to 1." }; }
  if (film_mode !== "entered" && film_mode !== "computed") return { error: "The film coefficient must be entered or computed." };
  const computedFilm = film_mode === "computed";
  if (computedFilm && !(jacket_emissivity > 0 && jacket_emissivity <= 1)) return { error: "Jacket emissivity must be above 0 and at most 1 (0.9 painted or PVC, 0.1 bright aluminum)." };
  if (!(wind_mph >= 0)) return { error: "Wind speed cannot be negative (mph)." };
  // A non-positive pipe diameter has no geometry: the log-ratio the radial forms
  // use goes non-finite rather than merely wrong.
  if (!(pipe_od_in > 0)) return { error: "Pipe outside diameter must be positive." };
  if (!(k_btu_in_per_hr_ft2_F > 0)) return { error: "Insulation conductivity must be positive." };
  if (!computedFilm && !(outside_film_coeff_btu_hr_ft2_F > 0)) return { error: "The outer film coefficient must be positive." };
  // A temperature left out is undefined, and NaN fails every "<= 0" test below: until 2026-10-09 a call with
  // no surface temperature returned 0.001 in.
  if (![surface_temp_F, ambient_F, surface_limit_F].every((t) => typeof t === "number" && Number.isFinite(t))) return { error: "Pipe surface, ambient and surface-limit temperatures are all required (degF)." };
  const r1 = pipe_od_in / 2;
  const dT = surface_temp_F - ambient_F;
  if (dT <= 0) return { error: "Pipe surface must exceed ambient." };
  const allowable_outer_dT = surface_limit_F - ambient_F;
  if (allowable_outer_dT <= 0) return { error: "Surface limit must exceed ambient." };
  // Iterate r2 such that q (per ft) flows through insulation and equals
  // outside film flux at allowable surface dT:
  //   q_through = 2*pi*(k/12)*(Td - Tsurf) / ln(r2/r1)
  //   q_out     = h * A_out * dT_out = h * (pi*2*r2/12) * allowable_outer_dT
  // Both per foot of pipe. k is entered per INCH of thickness, so conduction
  // per foot of pipe takes k/12 (BTU/hr-ft-F); until 2026-09-18 it took k
  // itself, which ran conduction 12 times high and asked for 2.61 in of
  // insulation where 0.36 in holds the example's 120 F surface.
  // Set Td - Tsurf = surface_temp_F - surface_limit_F.
  // Solve for r2.
  const k = k_btu_in_per_hr_ft2_F / 12; // BTU / (hr ft F)
  const Td_minus_Ts = surface_temp_F - surface_limit_F;
  if (Td_minus_Ts <= 0) {
    return { error: "Surface limit must be below pipe surface temp." };
  }
  // Bisection on r2 in inches. Conduction falls and film loss rises with r2,
  // so the root is unique; if conduction still wins at 12 in, it lies beyond
  // the bracket and bisection would return the bracket edge as an answer.
  // The outer coefficient at a jacket radius (in) and surface temperature (F): entered, or computed.
  const filmAt = (rOut, tSurf) => {
    if (!computedFilm) return outside_film_coeff_btu_hr_ft2_F;
    const bp = computeBarePipeHeatLoss({ od_in: 2 * rOut, surface_f: tSurf, amb_f: ambient_F, emissivity: jacket_emissivity, wind_mph });
    return bp.error ? NaN : bp.conv_coefficient + bp.rad_coefficient;
  };
  let lo = r1 + 1e-3;
  let hi = r1 + 12;
  if (!(filmAt(hi, surface_limit_F) > 0)) return { error: "The computed film coefficient is not a finite value; check the temperatures." };
  if ((2 * Math.PI * k * Td_minus_Ts) / Math.log(hi / r1) > filmAt(hi, surface_limit_F) * (Math.PI * 2 * hi / 12) * allowable_outer_dT) {
    return { error: "More than 12 in of insulation would be needed to hold that surface limit; check the inputs or raise the limit." };
  }
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const q_through = (2 * Math.PI * k * Td_minus_Ts) / Math.log(mid / r1);
    const q_out = filmAt(mid, surface_limit_F) * (Math.PI * 2 * mid / 12) * allowable_outer_dT;
    if (q_through > q_out) lo = mid; else hi = mid;
  }
  const r2 = (lo + hi) / 2;
  const thickness_in = r2 - r1;
  const film_used_btu_hr_ft2_F = filmAt(r2, surface_limit_F);
  // spec-v1675 (cut into this tile): the FORWARD direction -- the surface
  // temperature AT a stated thickness -- and the same question at a second film
  // condition. Both optional; zero leaves every figure above untouched.
  if (!(at_thickness_in >= 0)) return { error: "The stated thickness cannot be negative (0 to skip the surface-temperature check)." };
  if (!(alt_film_coeff_btu_hr_ft2_F >= 0)) return { error: "The alternative film coefficient cannot be negative (0 to skip)." };
  // Setting conduction through the insulation equal to the outer film flux and
  // solving for the surface gives a closed form, no iteration needed.
  const surfaceAt = (thk, h) => {
    const rOut = r1 + thk;
    if (!(r1 > 0) || !(rOut > r1) || !(h > 0)) return null;
    const A = (2 * Math.PI * k) / Math.log(rOut / r1);
    const B = h * (Math.PI * 2 * rOut / 12);
    return (A * surface_temp_F + B * ambient_F) / (A + B);
  };
  const has_at_thickness = at_thickness_in > 0;
  // With a computed film the coefficient depends on the surface temperature it sets, so iterate.
  let surface_at_thickness_F = null;
  if (has_at_thickness) {
    surface_at_thickness_F = surfaceAt(at_thickness_in, filmAt(r1 + at_thickness_in, surface_limit_F));
    if (computedFilm) {
      for (let i = 0; i < 60 && surface_at_thickness_F !== null; i++) {
        const next = surfaceAt(at_thickness_in, filmAt(r1 + at_thickness_in, surface_at_thickness_F));
        const settled = next !== null && Math.abs(next - surface_at_thickness_F) < 1e-10;
        surface_at_thickness_F = next;
        if (settled) break;
      }
    }
  }
  const at_thickness_meets = has_at_thickness && surface_at_thickness_F !== null && surface_at_thickness_F <= surface_limit_F + 1e-9; // round-off: the solved thickness fed back lands within 1e-14 F
  const at_thickness_verdict = !has_at_thickness
    ? "(no stated thickness entered)"
    : fmt(at_thickness_in, 2) + " in of insulation leaves the surface at " + fmt(surface_at_thickness_F, 0)
      + " degF, " + (at_thickness_meets ? "at or below" : "ABOVE") + " the " + fmt(surface_limit_F, 0)
      + " degF target" + (at_thickness_meets ? "" : " -- " + fmt(thickness_in, 2) + " in is what the target takes");
  // The counterintuitive installation effect, and the reason the film coefficient
  // is an input rather than a constant.
  const has_alt_film = alt_film_coeff_btu_hr_ft2_F > 0;
  let alt_thickness_in = 0;
  let alt_beyond_bracket = false;
  if (has_alt_film) {
    let alo = r1 + 1e-3, ahi = r1 + 12;
    // Same bracket guard as the main solve: past 12 in, say so rather than
    // report the bracket edge as the answer.
    alt_beyond_bracket = (2 * Math.PI * k * Td_minus_Ts) / Math.log(ahi / r1) > alt_film_coeff_btu_hr_ft2_F * (Math.PI * 2 * ahi / 12) * allowable_outer_dT;
    for (let i = 0; i < 80; i++) {
      const mid = (alo + ahi) / 2;
      const q_through = (2 * Math.PI * k * Td_minus_Ts) / Math.log(mid / r1);
      const q_out = alt_film_coeff_btu_hr_ft2_F * (Math.PI * 2 * mid / 12) * allowable_outer_dT;
      if (q_through > q_out) alo = mid; else ahi = mid;
    }
    alt_thickness_in = alt_beyond_bracket ? null : (alo + ahi) / 2 - r1;
  }
  const alt_surface_at_thickness_F = has_alt_film && has_at_thickness ? surfaceAt(at_thickness_in, alt_film_coeff_btu_hr_ft2_F) : null;
  const alt_film_verdict = !has_alt_film
    ? "(no alternative film coefficient entered)"
    : "at a film coefficient of " + fmt(alt_film_coeff_btu_hr_ft2_F, 2) + " the target takes "
      + (alt_beyond_bracket ? "more than 12" : fmt(alt_thickness_in, 2)) + " in against " + fmt(thickness_in, 2) + " in at "
      + fmt(outside_film_coeff_btu_hr_ft2_F, 2)
      + (alt_surface_at_thickness_F !== null
        ? ", and the stated thickness would run " + fmt(alt_surface_at_thickness_F, 0) + " degF at the surface rather than " + fmt(surface_at_thickness_F, 0)
        : "")
      + ". A HIGHER film coefficient carries heat off the jacket faster, so the surface runs COOLER for the same insulation -- which is why the same line outdoors in wind is cooler to touch than indoors in still air, and why a thickness taken from an outdoor calculation can leave an indoor surface above the target. That is the reverse of what most people expect.";
  return {
    thickness_in, r2_in: r2, r1_in: r1, film_used_btu_hr_ft2_F, film_computed: computedFilm,
    has_at_thickness, surface_at_thickness_F, at_thickness_meets, at_thickness_verdict,
    has_alt_film, alt_thickness_in, alt_surface_at_thickness_F, alt_film_verdict,
    note: "The insulation thickness that holds a hot pipe's outer surface at or below a target, from cylindrical conduction balanced against the outer film. Two things about this calculation are worth stating plainly. The first is that the PERSONNEL case and the ENERGY case are independent, and the personnel case is usually the lighter one: a line insulated to an economic heat-loss target already satisfies touch protection, but a line insulated only for touch protection is not insulated for energy. That asymmetry is the one that gets used backwards, when someone proposes stripping insulation from a line 'that is only there for touch safety' -- see `insulation-thickness-for-heat-loss` and `economic-insulation-thickness` for the other case. The second is that the surface film coefficient is what makes the answer sensitive to installation, and it runs against intuition: a higher film coefficient carries heat off the jacket faster, so a line OUTDOORS in wind runs COOLER at the surface than the same line indoors in still air. A thickness calculated for outdoor conditions can therefore be inadequate indoors, which is why the coefficient is an entered value rather than a constant. The default 1.65 BTU/hr/sq ft/degF is a still-air horizontal-pipe reference value; choose computed and the coefficient comes from natural convection, radiation at the jacket emissivity and any wind across the jacket (the bare-pipe-heat-loss model) at the jacket diameter and the target surface temperature, so a bright aluminum jacket (low emissivity) needs more insulation than a painted one. The jacket is the part this arithmetic does not capture at all. Skin contact temperature depends on how fast the surface can deliver heat INTO skin, so a metal jacket at 140 degF burns faster than a mastic or PVC finish at the same temperature, and standards set different acceptable surface temperatures for different jacket materials. Specifying a maximum surface temperature without specifying the jacket leaves the criterion unstated, and a metal-jacketed line meeting a number written for mastic is not protected. Conduction and the outer film only: it does not address the insulation's k varying with mean temperature, joints, hangers, supports and the thermal bridges they make, moisture in the insulation, or the alternative of guarding where insulation is impractical. The insulation manufacturer's data and the applicable personnel-protection standard govern.",
  };
}

export const insulationThicknessExample = {
  inputs: { pipe_od_in: 1, surface_temp_F: 250, ambient_F: 75, surface_limit_F: 120, k_btu_in_per_hr_ft2_F: 0.27 },
  // Corrected 2026-11-26: the band said min 0.4 and the verified answer is
  // 0.364 in, since conduction per foot takes k/12. The fix that changed the
  // answer updated calc-hvac-v2.test.js and left this claim behind.
  expectedRange: { thickness_in: { min: 0.3, max: 0.45 } },
};

// --- Utility 85: Latent Heat Evaporative Cooling ---
//
// Q (BTU/hr) = mass_flow (lb/hr) * h_fg (BTU/lb)
// h_fg of water ~ 1054 BTU/lb at typical evaporation conditions.

export const HFG_WATER_BTU_PER_LB = 1054;

// dims: in { evaporation_rate_lb_hr: M T^-1, hfg_btu_per_lb: dimensionless } out: { cooling_btu_hr: M L^2 T^-3, cooling_tons: M L^2 T^-3 }
export function computeEvaporativeCooling({ evaporation_rate_lb_hr, hfg_btu_per_lb = HFG_WATER_BTU_PER_LB }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const m = Number(evaporation_rate_lb_hr) || 0;
  if (m <= 0) return { error: "Evaporation rate must be positive." };
  if (!(Number(hfg_btu_per_lb) > 0)) return { error: "Latent heat must be positive (Btu/lb)." };
  const Q = m * hfg_btu_per_lb;
  return { cooling_btu_hr: Q, cooling_tons: Q / 12000 };
}

export const evaporativeCoolingExample = {
  inputs: { evaporation_rate_lb_hr: 10 },
  expected: { cooling_btu_hr: 10540 },
};

// dims: in { dry_bulb_F: T, wet_bulb_F: T, effectiveness: dimensionless } out: { leaving_db_F: T, wet_bulb_depression_F: T, temp_drop_F: T }
// Direct-evaporative (swamp) cooler leaving dry-bulb from pad saturation
// effectiveness: T_out = T_db - eff x (T_db - T_wb). The wet-bulb is the floor.
export function computeEvaporativeCoolerEffectiveness({ dry_bulb_F, wet_bulb_F, effectiveness = 0.85 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A blank (null) would read as 0 F; only a typed temperature counts.
  const db = dry_bulb_F === null || dry_bulb_F === "" ? NaN : Number(dry_bulb_F);
  const wb = wet_bulb_F === null || wet_bulb_F === "" ? NaN : Number(wet_bulb_F);
  const eff = Number(effectiveness);
  if (!Number.isFinite(db)) return { error: "Dry-bulb temperature must be a number (F)." };
  if (!Number.isFinite(wb)) return { error: "Wet-bulb temperature must be a number (F)." };
  if (!(db > wb)) return { error: "Dry-bulb must be greater than wet-bulb (the wet-bulb is the evaporation floor)." };
  if (!(eff > 0 && eff <= 1)) return { error: "Saturation effectiveness must be in (0, 1] (a fraction, e.g. 0.85)." };
  const wet_bulb_depression_F = db - wb;
  const temp_drop_F = eff * wet_bulb_depression_F;
  const leaving_db_F = db - temp_drop_F;
  return {
    leaving_db_F, wet_bulb_depression_F, temp_drop_F,
    note: "Direct-evaporative (swamp) cooler leaving dry-bulb: T_out = T_db - saturation_effectiveness x (T_db - T_wb). The wet-bulb depression (T_db - T_wb) is the maximum possible drop - a 100%-effective pad would cool the air all the way to the wet-bulb; a real rigid-media pad runs about 80-90% (eff 0.80-0.90), an aspen pad less. Cooling is limited by the wet-bulb, so a dry climate (large depression) cools far more than a humid one. This is a sensible-cooling process that ADDS moisture: the leaving air rides up the constant-wet-bulb line, so the leaving relative humidity is high. Direct (single-stage) only; an indirect or indirect/direct stage is indirect-evaporative-cooling. The pad effectiveness is a manufacturer rating; a shop estimate, and the equipment data govern.",
  };
}
export const evaporativeCoolerEffectivenessExample = { inputs: { dry_bulb_F: 95, wet_bulb_F: 65, effectiveness: 0.85 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function renderEvaporativeCoolerEffectiveness(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: direct-evaporative (swamp) cooler leaving dry-bulb T_out = T_db - saturation_effectiveness x (T_db - T_wb), the standard ASHRAE Fundamentals saturation-effectiveness relation. Pad effectiveness ~0.80-0.90 for rigid media, less for aspen; the leaving air rides the constant-wet-bulb line so its RH is high. Direct single-stage only. A shop estimate; the equipment data govern.";
  const db = makeNumber("Entering dry-bulb (°F)", "ece-db", { step: "any" });
  const wb = makeNumber("Entering wet-bulb (°F)", "ece-wb", { step: "any" });
  const eff = makeNumber("Pad saturation effectiveness (0-1)", "ece-eff", { step: "any", min: "0", max: "1" });
  for (const f of [db, wb, eff]) inputRegion.appendChild(f.wrap);
  const oT = makeOutputLine(outputRegion, "Leaving dry-bulb", "ece-out-t");
  const oD = makeOutputLine(outputRegion, "Temperature drop", "ece-out-d");
  const oW = makeOutputLine(outputRegion, "Wet-bulb depression (max drop)", "ece-out-w");
  const oNote = makeOutputLine(outputRegion, "Note", "ece-out-note");
  const update = debounce(() => {
    const r = computeEvaporativeCoolerEffectiveness({ dry_bulb_F: db.input.value === "" ? null : Number(db.input.value), wet_bulb_F: wb.input.value === "" ? null : Number(wb.input.value), effectiveness: Number(eff.input.value) }); stepsFor(outputRegion, inputRegion, ["dry_bulb_F", "wet_bulb_F", "effectiveness"], r);
    if (r.error) { oT.textContent = r.error; oD.textContent = "-"; oW.textContent = "-"; oNote.textContent = ""; return; }
    oT.textContent = fmt(r.leaving_db_F, 1) + " F";
    oD.textContent = fmt(r.temp_drop_F, 1) + " F";
    oW.textContent = fmt(r.wet_bulb_depression_F, 1) + " F";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  attachExampleButton(inputRegion, () => { db.input.value = "95"; wb.input.value = "65"; eff.input.value = "0.85"; update(); });
  for (const f of [db.input, wb.input, eff.input]) f.addEventListener("input", update);
}

// ===================== spec-v1217: indirect evaporative cooler leaving temperature =====================
// The direct-evap tile's own note names this gap: "Direct (single-stage) only; an indirect or
// indirect/direct stage is separate." This adds the indirect stage. Unlike a direct pad, an indirect
// exchanger cools the product air SENSIBLY (no moisture added), approaching the SECONDARY (scavenger)
// stream's wet-bulb: T_out = T_ent - eff_ix (T_ent - T_wb,secondary). The product air stays dry, so a
// direct pad can follow it (a two-stage/IDEC machine) to reach below the direct-only result.
// dims: in { dry_bulb_F: T, secondary_wet_bulb_F: T, effectiveness: dimensionless } out: { leaving_db_F: T, temp_drop_F: T, wet_bulb_depression_F: T }
export function computeIndirectEvaporativeCooling({ dry_bulb_F, secondary_wet_bulb_F, effectiveness = 0.65 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const db = dry_bulb_F === null || dry_bulb_F === "" ? NaN : Number(dry_bulb_F);
  const wb = secondary_wet_bulb_F === null || secondary_wet_bulb_F === "" ? NaN : Number(secondary_wet_bulb_F);
  const eff = Number(effectiveness);
  if (!Number.isFinite(db)) return { error: "Entering dry-bulb temperature must be a number (F)." };
  if (!Number.isFinite(wb)) return { error: "Secondary-stream wet-bulb temperature must be a number (F)." };
  if (!(db > wb)) return { error: "Entering dry-bulb must be greater than the secondary wet-bulb (the secondary wet-bulb is the sensible-cooling floor)." };
  if (!(eff > 0 && eff <= 1)) return { error: "Indirect effectiveness must be in (0, 1] (a fraction, e.g. 0.65)." };
  const wet_bulb_depression_F = db - wb;
  const temp_drop_F = eff * wet_bulb_depression_F;
  const leaving_db_F = db - temp_drop_F;
  if (![leaving_db_F, temp_drop_F, wet_bulb_depression_F].every(Number.isFinite)) return { error: "Indirect-cooling math is not a finite value." };
  return {
    leaving_db_F, temp_drop_F, wet_bulb_depression_F,
    note: "Indirect-evaporative cooler leaving dry-bulb: T_out = T_ent - indirect_effectiveness x (T_ent - T_wb,secondary). The secondary (scavenger) air is evaporatively cooled and then cools the product air through a heat exchanger, so the product air is cooled SENSIBLY toward the secondary stream's wet-bulb -- and, unlike a direct swamp cooler, NO moisture is added to the product air (its humidity ratio is unchanged and its relative humidity actually falls). Indirect exchangers run a lower effectiveness than a direct pad, about 0.5 to 0.75, so the temperature drop is smaller: 95 F product air against a 65 F secondary wet-bulb at eff 0.65 leaves at 75.5 F but bone dry, where a direct pad would reach ~69 F but leave the air near saturation. The payoff is a two-stage (indirect/direct, IDEC) machine: because the indirect stage pre-cools the product air dry, its wet-bulb drops, so a direct pad placed downstream (run through the direct evaporative-cooler tile on this leaving air) cools below what a single direct stage could, without the full humidity penalty. Standard indirect approaches the secondary wet-bulb; a regenerative/dew-point (Maisotsenko) design can go lower and is separate. The exchanger effectiveness is a manufacturer rating; a shop estimate, and the equipment data govern.",
  };
}
export const indirectEvaporativeCoolingExample = { inputs: { dry_bulb_F: 95, secondary_wet_bulb_F: 65, effectiveness: 0.65 } };
function renderIndirectEvaporativeCooling(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: indirect-evaporative cooler leaving dry-bulb T_out = T_ent - indirect_effectiveness x (T_ent - T_wb,secondary), the ASHRAE Handbook (HVAC Systems & Equipment, Ch. 41) sensible-effectiveness relation. The product air is cooled sensibly (no added moisture) toward the secondary stream's wet-bulb; indirect effectiveness ~0.5-0.75. A shop estimate; the equipment data govern.";
  const db = makeNumber("Entering product dry-bulb (°F)", "iec-db", { step: "any" });
  const wb = makeNumber("Secondary-stream wet-bulb (°F)", "iec-wb", { step: "any" });
  const eff = makeNumber("Indirect effectiveness (0-1, ~0.5-0.75)", "iec-eff", { step: "any", min: "0", max: "1" });
  for (const f of [db, wb, eff]) inputRegion.appendChild(f.wrap);
  const oT = makeOutputLine(outputRegion, "Leaving dry-bulb (dry, no moisture added)", "iec-out-t");
  const oD = makeOutputLine(outputRegion, "Temperature drop", "iec-out-d");
  const oW = makeOutputLine(outputRegion, "Wet-bulb depression (max drop)", "iec-out-w");
  const oNote = makeOutputLine(outputRegion, "Note", "iec-out-note");
  const update = debounce(() => {
    const r = computeIndirectEvaporativeCooling({ dry_bulb_F: db.input.value === "" ? null : Number(db.input.value), secondary_wet_bulb_F: wb.input.value === "" ? null : Number(wb.input.value), effectiveness: Number(eff.input.value) }); stepsFor(outputRegion, inputRegion, ["dry_bulb_F", "secondary_wet_bulb_F", "effectiveness"], r);
    if (r.error) { oT.textContent = r.error; oD.textContent = "-"; oW.textContent = "-"; oNote.textContent = ""; return; }
    oT.textContent = fmt(r.leaving_db_F, 1) + " F";
    oD.textContent = fmt(r.temp_drop_F, 1) + " F";
    oW.textContent = fmt(r.wet_bulb_depression_F, 1) + " F";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  attachExampleButton(inputRegion, () => { db.input.value = "95"; wb.input.value = "65"; eff.input.value = "0.65"; update(); });
  for (const f of [db.input, wb.input, eff.input]) f.addEventListener("input", update);
}

// --- v2 view renderers ---

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderApproachDeltaT(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Approach = T_sat_cond - T_outdoor; delta-T = T_return - T_supply. Bands from public engineering practice.";
  const od = makeNumber("Outdoor air (°F)", "ad-od", { step: "any", min: "-459.67" });
  const sat = makeNumber("Condenser saturation (°F)", "ad-sat", { step: "any", min: "-459.67" });
  const supply = makeNumber("Supply air (°F)", "ad-supply", { step: "any", min: "-459.67" });
  const ret = makeNumber("Return air (°F)", "ad-return", { step: "any", min: "-459.67" });
  // The compute took the "normal" bands; the page fixed 5-20 F approach and 16-22 F
  // delta-T until 2026-11-15. A high-efficiency condenser's own normal approach is tighter.
  const aLo = makeNumber("Normal approach, low (°F; 5 default, from the equipment data)", "ad-alo", { step: "any", value: "5" });
  const aHi = makeNumber("Normal approach, high (°F; 20 default)", "ad-ahi", { step: "any", value: "20" });
  const dLo = makeNumber("Normal delta-T, low (°F; 16 default)", "ad-dlo", { step: "any", value: "16" });
  const dHi = makeNumber("Normal delta-T, high (°F; 22 default)", "ad-dhi", { step: "any", value: "22" });
  aLo.input.value = "5"; aHi.input.value = "20"; dLo.input.value = "16"; dHi.input.value = "22";
  for (const f of [od, sat, supply, ret, aLo, aHi, dLo, dHi]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { od.input.value = "90"; sat.input.value = "105"; supply.input.value = "55"; ret.input.value = "75"; update(); });
  const oA = makeOutputLine(outputRegion, "Approach", "ad-out-a");
  const oAB = makeOutputLine(outputRegion, "Approach band", "ad-out-ab");
  const oD = makeOutputLine(outputRegion, "Delta-T", "ad-out-d");
  const oDB = makeOutputLine(outputRegion, "Delta-T band", "ad-out-db");
  const update = debounce(() => {
    const r = computeApproachDeltaT({
      outdoor_F: od.input.value === "" ? null : Number(od.input.value),
      condenser_saturation_F: sat.input.value === "" ? null : Number(sat.input.value),
      supply_F: supply.input.value === "" ? null : Number(supply.input.value),
      return_F: ret.input.value === "" ? null : Number(ret.input.value),
      approach_normal_low: aLo.input.value === "" ? undefined : Number(aLo.input.value),
      approach_normal_high: aHi.input.value === "" ? undefined : Number(aHi.input.value),
      delta_T_normal_low: dLo.input.value === "" ? undefined : Number(dLo.input.value),
      delta_T_normal_high: dHi.input.value === "" ? undefined : Number(dHi.input.value),
    }); stepsFor(outputRegion, inputRegion, ["outdoor_F", "condenser_saturation_F", "supply_F", "return_F", "approach_normal_low", "approach_normal_high", "delta_T_normal_low", "delta_T_normal_high"], r);
    if (r.error) { oA.textContent = r.error; oAB.textContent = "-"; oD.textContent = "-"; oDB.textContent = "-"; return; }
    oA.textContent = fmt(r.approach_F, 1) + " F";
    oAB.textContent = r.approach_band;
    oD.textContent = fmt(r.delta_T_F, 1) + " F";
    oDB.textContent = r.delta_T_band;
  }, DEBOUNCE_MS);
  for (const el of [od.input, sat.input, supply.input, ret.input, aLo.input, aHi.input, dLo.input, dHi.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderOutdoorAirMix(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Mixed air dry-bulb is OA_fraction-weighted; mixed humidity ratio is mass-weighted via the psychrometric helpers.";
  // v10 §B.3 wiring: simplified-screening banner (ASHRAE 62.1 disclaimer).
  renderLimitationBanner(inputRegion, getLimitationCopy("outdoor-air-mix"));
  const rt = makeNumber("Return air temp (°F)", "om-rt", { step: "any" });
  const rh = makeNumber("Return RH (%)", "om-rh", { step: "any", min: "0", max: "100" });
  const ot = makeNumber("Outdoor air temp (°F)", "om-ot", { step: "any" });
  const oh = makeNumber("Outdoor RH (%)", "om-oh", { step: "any", min: "0", max: "100" });
  const f = makeNumber("OA fraction (0-1)", "om-f", { step: "any", min: "0", max: "1" });
  for (const x of [rt, rh, ot, oh, f]) inputRegion.appendChild(x.wrap);
  attachExampleButton(inputRegion, () => { rt.input.value = "75"; rh.input.value = "50"; ot.input.value = "95"; oh.input.value = "60"; f.input.value = "0.2"; update(); });
  const oT = makeOutputLine(outputRegion, "Mixed dry-bulb", "om-out-t");
  const oG = makeOutputLine(outputRegion, "Mixed grains", "om-out-g");
  const update = debounce(() => {
    const r = computeOutdoorAirMix({
      return_T_F: rt.input.value === "" ? null : Number(rt.input.value),
      return_RH_percent: rh.input.value === "" ? null : Number(rh.input.value),
      outdoor_T_F: ot.input.value === "" ? null : Number(ot.input.value),
      outdoor_RH_percent: oh.input.value === "" ? null : Number(oh.input.value),
      oa_fraction: f.input.value === "" ? null : Number(f.input.value),
    }); stepsFor(outputRegion, inputRegion, ["return_T_F", "return_RH_percent", "outdoor_T_F", "outdoor_RH_percent", "oa_fraction"], r);
    if (r.error) { oT.textContent = r.error; oG.textContent = "-"; return; }
    oT.textContent = fmt(r.mixed_T_F, 2) + " F";
    oG.textContent = fmt(r.mixed_GPP, 1) + " GPP";
  }, DEBOUNCE_MS);
  for (const el of [rt.input, rh.input, ot.input, oh.input, f.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderEquivalentLength(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Public engineering equivalent-length tables for common fittings and valves.";
  const type = makeSelect("Fitting type", "el-t", Object.keys(FITTING_EQUIVALENT_LENGTH_FT).map((k) => ({ value: k, label: k.replace(/_/g, " ") })));
  const dia = makeSelect("Diameter (in)", "el-d", ["0.5", "0.75", "1", "1.25", "1.5", "2"].map((s) => ({ value: s, label: s })));
  const cnt = makeNumber("Count", "el-c", { step: "1", min: "0", value: "1" });
  cnt.input.value = "1";
  // A second fitting group. Until 2026-10-08 the page took one group and its example
  // (four elbows) left out the documented example's tee.
  const type2 = makeSelect("Second fitting type (optional)", "el-t2", [{ value: "", label: "(none)" }].concat(Object.keys(FITTING_EQUIVALENT_LENGTH_FT).map((k) => ({ value: k, label: k.replace(/_/g, " ") }))));
  const dia2 = makeSelect("Second fitting diameter (in)", "el-d2", ["0.5", "0.75", "1", "1.25", "1.5", "2"].map((s) => ({ value: s, label: s })));
  const cnt2 = makeNumber("Second fitting count", "el-c2", { step: "1", min: "0" });
  for (const f of [type, dia, cnt, type2, dia2, cnt2]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    const [a, b] = equivalentLengthExample.inputs.items;
    type.select.value = a.type; dia.select.value = String(a.diameter); cnt.input.value = a.count;
    type2.select.value = b ? b.type : ""; dia2.select.value = b ? String(b.diameter) : "1"; cnt2.input.value = b ? b.count : "";
    update();
  });
  const oT = makeOutputLine(outputRegion, "Total equivalent length", "el-out-t");
  const oE = makeOutputLine(outputRegion, "Per fitting", "el-out-e");
  const update = debounce(() => {
    const r = computeEquivalentLength({
      items: [{ type: type.select.value, diameter: dia.select.value, count: Number(cnt.input.value) || 0 }]
        .concat(type2.select.value && Number(cnt2.input.value) > 0 ? [{ type: type2.select.value, diameter: dia2.select.value, count: Number(cnt2.input.value) }] : []),
    }); stepsFor(outputRegion, inputRegion, ["items"], r);
    if (r.error) { oT.textContent = r.error; oE.textContent = "-"; return; }
    oT.textContent = fmt(r.total_equivalent_ft, 2) + " ft";
    oE.textContent = r.items.length ? fmt(r.items[0].equivalent_ft_each, 2) + " ft" : "-";
  }, DEBOUNCE_MS);
  for (const el of [type.select, dia.select, cnt.input, type2.select, dia2.select, cnt2.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderWetBulbPsychrometer(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Standard psychrometric wet-bulb relation e = e_s(Tw) - A * P * (Td - Tw); A ~ 0.000662 1/C at sea level.";
  const td = makeNumber("Dry-bulb (°F)", "wb-td", { step: "any", min: "-459.67" });
  const tw = makeNumber("Wet-bulb (°F)", "wb-tw", { step: "any", min: "-459.67" });
  for (const f of [td, tw]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { td.input.value = "80"; tw.input.value = "67"; update(); });
  const oRH = makeOutputLine(outputRegion, "Relative humidity", "wb-out-rh");
  const oDP = makeOutputLine(outputRegion, "Dew point", "wb-out-dp");
  const oG = makeOutputLine(outputRegion, "GPP", "wb-out-g");
  const update = debounce(() => {
    const r = computeWetBulbPsychrometer({
      dry_bulb_F: Number(td.input.value) || 0,
      wet_bulb_F: Number(tw.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["dry_bulb_F", "wet_bulb_F"], r);
    if (r.error) { oRH.textContent = r.error; oDP.textContent = "-"; oG.textContent = "-"; return; }
    oRH.textContent = fmt(r.RH_percent, 1) + " %";
    oDP.textContent = fmt(r.dew_point_F, 1) + " F";
    oG.textContent = fmt(r.GPP, 1);
  }, DEBOUNCE_MS);
  for (const el of [td.input, tw.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderInsulationThickness(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Cylindrical conduction Q = 2*pi*(k/12)*L*dT / ln(r2/r1), k per inch of thickness, iterated against an outside film coefficient (~1.65 BTU/hr/ft^2/F still air).";
  const od = makeNumber("Pipe OD (in)", "it-od", { step: "any", min: "0" });
  const ts = makeNumber("Pipe surface (°F)", "it-ts", { step: "any" });
  const amb = makeNumber("Ambient (°F)", "it-amb", { step: "any" });
  const lim = makeNumber("Outer surface limit (°F)", "it-lim", { step: "any" });
  const k = makeNumber("Insulation k (BTU*in/hr*ft²*F)", "it-k", { step: "any", min: "0", value: "0.27" });
  k.input.value = "0.27";
  // The film coefficient and the two checks the compute already carries were
  // not on the page until 2026-10-01; the note said the film was entered.
  const h = makeNumber("Outside film coefficient (BTU/hr*ft²*F; 1.65 still air)", "it-h", { step: "any", min: "0", value: "1.65" });
  h.input.value = "1.65";
  const fm = makeSelect("Outside film coefficient", "it-fm", [
    { value: "entered", label: "Entered below" },
    { value: "computed", label: "Computed: natural convection + radiation (+ wind) at the jacket" },
  ]);
  const je = makeNumber("Jacket emissivity (computed film; 0.9 painted or PVC, 0.1 aluminum)", "it-je", { step: "any", min: "0", max: "1", value: "0.9" });
  je.input.value = "0.9";
  const wind = makeNumber("Wind speed (mph, computed film; 0 for still air)", "it-wind", { step: "any", min: "0", value: "0" });
  wind.input.value = "0";
  const at = makeNumber("Stated thickness to check (in, 0 to skip)", "it-at", { step: "any", min: "0" });
  const alt = makeNumber("Alternative film coefficient (0 to skip)", "it-alt", { step: "any", min: "0" });
  for (const f of [od, ts, amb, lim, k, fm, h, je, wind, at, alt]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    od.input.value = "1"; ts.input.value = "250"; amb.input.value = "75"; lim.input.value = "120"; k.input.value = "0.27"; fm.select.value = "entered"; h.input.value = "1.65"; je.input.value = "0.9"; wind.input.value = "0"; at.input.value = ""; alt.input.value = ""; update();
  });
  const oT = makeOutputLine(outputRegion, "Required thickness", "it-out-t");
  const oA = makeOutputLine(outputRegion, "At the stated thickness", "it-out-a");
  const oF = makeOutputLine(outputRegion, "At the alternative film", "it-out-f");
  const oN = makeOutputLine(outputRegion, "Note", "it-out-n");
  const update = debounce(() => {
    const r = computeInsulationThickness({
      pipe_od_in: Number(od.input.value) || 0,
      surface_temp_F: Number(ts.input.value) || 0,
      ambient_F: Number(amb.input.value) || 0,
      surface_limit_F: Number(lim.input.value) || 0,
      k_btu_in_per_hr_ft2_F: Number(k.input.value) || 0,
      outside_film_coeff_btu_hr_ft2_F: h.input.value === "" ? 1.65 : Number(h.input.value) || 0,
      at_thickness_in: Number(at.input.value) || 0,
      alt_film_coeff_btu_hr_ft2_F: Number(alt.input.value) || 0,
      film_mode: fm.select.value,
      jacket_emissivity: Number(je.input.value) || 0,
      wind_mph: Number(wind.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["pipe_od_in", "surface_temp_F", "ambient_F", "surface_limit_F", "k_btu_in_per_hr_ft2_F", "outside_film_coeff_btu_hr_ft2_F", "at_thickness_in", "alt_film_coeff_btu_hr_ft2_F", "film_mode", "jacket_emissivity", "wind_mph"], r);
    if (r.error) { oT.textContent = r.error; oA.textContent = ""; oF.textContent = ""; oN.textContent = ""; return; }
    oT.textContent = fmt(r.thickness_in, 3) + " in" + (r.film_computed ? " (computed film " + fmt(r.film_used_btu_hr_ft2_F, 2) + " BTU/hr-ft2-F at the jacket)" : "");
    oA.textContent = r.at_thickness_verdict;
    oF.textContent = r.alt_film_verdict;
    oN.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const el of [od.input, ts.input, amb.input, lim.input, k.input, h.input, je.input, wind.input, at.input, alt.input]) el.addEventListener("input", update);
  fm.select.addEventListener("change", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderEvaporativeCooling(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Q = m_dot * h_fg with h_fg of water ~ 1054 BTU/lb at typical evaporation conditions.";
  const m = makeNumber("Evaporation rate (lb/hr)", "ev-m", { step: "any", min: "0" });
  const h = makeNumber("Latent heat (BTU/lb)", "ev-h", { step: "any", min: "0", value: String(HFG_WATER_BTU_PER_LB) });
  h.input.value = String(HFG_WATER_BTU_PER_LB);
  for (const f of [m, h]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { m.input.value = "10"; h.input.value = String(HFG_WATER_BTU_PER_LB); update(); });
  const oQ = makeOutputLine(outputRegion, "Cooling effect", "ev-out-q");
  const oT = makeOutputLine(outputRegion, "Cooling effect (tons)", "ev-out-t");
  const update = debounce(() => {
    const r = computeEvaporativeCooling({
      evaporation_rate_lb_hr: Number(m.input.value) || 0,
      hfg_btu_per_lb: h.input.value === "" ? HFG_WATER_BTU_PER_LB : Number(h.input.value),
    }); stepsFor(outputRegion, inputRegion, ["evaporation_rate_lb_hr", "hfg_btu_per_lb"], r);
    if (r.error) { oQ.textContent = r.error; oT.textContent = "-"; return; }
    oQ.textContent = fmt(r.cooling_btu_hr, 0) + " BTU/hr";
    oT.textContent = fmt(r.cooling_tons, 3) + " tons";
  }, DEBOUNCE_MS);
  for (const el of [m.input, h.input]) el.addEventListener("input", update);
}

// --- Renderers ---

import { aFig,
  DEBOUNCE_MS, debounce, makeNumber, makeText, makeSelect, makeCheckbox, makeTextarea,
  makeOutputLine, attachExampleButton, fmt, makeRowField,
  stepsFor,
} from "./ui-fields.js";
// v8 §D.2 shared context-band helper.
import { formatContextBand } from "./context-band.js";

// --- Worker handle for Manual J ---
//
// The Manual J calculators run inside a Web Worker so the UI stays
// responsive on multi-zone inputs. The worker module is loaded with type
// "module" from the same origin. The compute functions also run in-thread
// so unit tests can verify them without a browser.

let manualJWorker = null;
function ensureWorker() {
  if (manualJWorker) return manualJWorker;
  if (typeof Worker === "undefined") return null;
  try {
    manualJWorker = new Worker("./manual-j-worker.js", { type: "module" });
  } catch {
    manualJWorker = null;
  }
  return manualJWorker;
}

function runInWorker(payload, fallbackFn) {
  return new Promise((resolve) => {
    const w = ensureWorker();
    if (!w) { resolve(fallbackFn(payload.inputs)); return; }
    const id = Math.random().toString(36).slice(2);
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      w.removeEventListener("message", onMessage);
      w.removeEventListener("error", onError);
      resolve(value);
    };
    const onMessage = (e) => { if (e.data && e.data.id === id) done(e.data.result); };
    // A module worker that fails to load (unsupported, CSP-blocked, network) or
    // crashes never posts a reply, so without this the promise -- and the tile's
    // output -- would hang forever. Fall back to the main-thread compute, the
    // same path taken when Worker is unavailable.
    const onError = () => done(fallbackFn(payload.inputs));
    w.addEventListener("message", onMessage);
    w.addEventListener("error", onError);
    w.postMessage({ id, ...payload });
  });
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderManualJCooling(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Simplified screening estimate from envelope conductance, infiltration, internal gains, solar, and latent loads. Code-compliant load calc requires ACCA Manual J (8th ed.). Licensed HVAC designer and AHJ govern. Free at codes.iccsafe.org for IMC references.";
  // v10 §B.3 wiring: render the simplified-screening limitation banner
  // above the inputs. Canonical copy lives in limitation-banner.js so
  // a future language tweak is one-file.
  renderLimitationBanner(inputRegion, getLimitationCopy("manual-j-cooling"));
  const fa = makeNumber("Floor area (ft²)", "mjc-fa", { step: "any", min: "0" });
  const wa = makeNumber("Above-grade wall area (ft²)", "mjc-wa", { step: "any", min: "0" });
  const win = makeNumber("Window area (ft²)", "mjc-win", { step: "any", min: "0" });
  const ca = makeNumber("Ceiling area (ft²)", "mjc-ca", { step: "any", min: "0" });
  const ins = makeSelect("Insulation level", "mjc-ins", [
    { value: "poor", label: "Poor" }, { value: "average", label: "Average", selected: true }, { value: "good", label: "Good" },
  ]);
  const wt = makeSelect("Window type", "mjc-wt", [
    { value: "single", label: "Single pane" }, { value: "double", label: "Double pane", selected: true }, { value: "triple", label: "Triple pane" },
  ]);
  const occ = makeNumber("Occupants", "mjc-occ", { step: "1", min: "0", value: "2" });
  occ.input.value = "2";
  const od = makeNumber("Outdoor design temp (°F)", "mjc-od", { step: "any" });
  const id = makeNumber("Indoor design temp (°F)", "mjc-id", { step: "any", value: "75" });
  id.input.value = "75";
  const orh = makeNumber("Outdoor RH (percent)", "mjc-orh", { step: "any", min: "0", max: "100", value: "50" });
  orh.input.value = "50";
  const ach = makeNumber("Air changes per hour (0.35 tight, 0.5 average, 1+ leaky)", "mjc-ach", { step: "any", min: "0", max: "5", value: "0.5" });
  ach.input.value = "0.5";
  const ch = makeNumber("Average ceiling height (ft)", "mjc-ch", { step: "any", min: "0", max: "50", value: "8" });
  ch.input.value = "8";
  const sf = makeNumber("Solar gain through glass (BTU/hr per ft² of window; 30 typical)", "mjc-sf", { step: "any", min: "0", max: "300", value: "30" });
  sf.input.value = "30";
  for (const f of [fa, wa, win, ca, ins, wt, occ, od, id, orh, ach, ch, sf]) inputRegion.appendChild(f.wrap);

  attachExampleButton(inputRegion, () => {
    fa.input.value = "1500"; wa.input.value = "1200"; win.input.value = "200"; ca.input.value = "1500";
    ins.select.value = "average"; wt.select.value = "double"; occ.input.value = "4";
    od.input.value = "95"; id.input.value = "75"; orh.input.value = "50"; ach.input.value = "0.5"; ch.input.value = "8"; sf.input.value = "30"; update();
  });

  const oTotal = makeOutputLine(outputRegion, "Total cooling load", "mjc-out-total");
  const oTons = makeOutputLine(outputRegion, "Tons", "mjc-out-tons");
  const oSens = makeOutputLine(outputRegion, "Sensible", "mjc-out-sens");
  const oLat = makeOutputLine(outputRegion, "Latent", "mjc-out-lat");
  // v8 §D.2 context band: typical residential cooling load 15-30 BTU/hr per
  // sq ft of conditioned floor area. Below 15 = under-loaded house; above
  // 30 = leaky / large-glass / hot climate (or wrong inputs).
  const oBand = makeOutputLine(outputRegion, "BTU/hr per sq ft (typical 15-30)", "mjc-out-band");

  const update = debounce(async () => {
    const floor_ft2 = Number(fa.input.value) || 0;
    const inputs = {
      floor_area_ft2: floor_ft2,
      wall_area_ft2: Number(wa.input.value) || 0,
      window_area_ft2: Number(win.input.value) || 0,
      ceiling_area_ft2: Number(ca.input.value) || 0,
      insulation_level: ins.select.value,
      window_type: wt.select.value,
      occupants: Number(occ.input.value) || 0,
      outdoor_design_F: od.input.value === "" ? null : Number(od.input.value),
      indoor_design_F: id.input.value === "" ? undefined : Number(id.input.value),
      // A typed 0% (desert design air) ran as 50% until 2026-11-15.
      outdoor_RH_percent: orh.input.value === "" ? 50 : Number(orh.input.value),
      ach: ach.input.value === "" ? undefined : Number(ach.input.value),
      ceiling_height_ft: ch.input.value === "" ? undefined : Number(ch.input.value),
      solar_factor: sf.input.value === "" ? undefined : Number(sf.input.value),
    };
    const r = await runInWorker({ kind: "cooling", inputs }, manualJCooling);
    if (r.error) { oTotal.textContent = r.error; oTons.textContent = "-"; oSens.textContent = "-"; oLat.textContent = "-"; oBand.textContent = "-"; return; }
    oTotal.textContent = fmt(r.total_BTU_hr, 0) + " BTU/hr";
    oTons.textContent = fmt(r.tons, 2);
    oSens.textContent = fmt(r.sensible_BTU_hr, 0) + " BTU/hr";
    oLat.textContent = fmt(r.latent_BTU_hr, 0) + " BTU/hr";
    if (floor_ft2 > 0 && r.total_BTU_hr > 0) {
      const band = formatContextBand(r.total_BTU_hr / floor_ft2, 15, 30, "BTU/hr/ft^2");
      oBand.textContent = band.error ? "-" : band.text;
    } else {
      oBand.textContent = "-";
    }
  }, DEBOUNCE_MS);

  for (const el of [fa.input, wa.input, win.input, ca.input, ins.select, wt.select, occ.input, od.input, id.input, orh.input, ach.input, ch.input, sf.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderManualJHeating(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Simplified screening estimate from envelope conductance and infiltration. Code-compliant load calc requires ACCA Manual J (8th ed.). Licensed HVAC designer and AHJ govern. Free at codes.iccsafe.org for IMC references.";
  // v10 §B.3 wiring: render the simplified-screening limitation banner.
  renderLimitationBanner(inputRegion, getLimitationCopy("manual-j-heating"));
  const fa = makeNumber("Floor area (ft²)", "mjh-fa", { step: "any", min: "0" });
  const wa = makeNumber("Above-grade wall area (ft²)", "mjh-wa", { step: "any", min: "0" });
  const win = makeNumber("Window area (ft²)", "mjh-win", { step: "any", min: "0" });
  const ca = makeNumber("Ceiling area (ft²)", "mjh-ca", { step: "any", min: "0" });
  const ins = makeSelect("Insulation level", "mjh-ins", [
    { value: "poor", label: "Poor" }, { value: "average", label: "Average", selected: true }, { value: "good", label: "Good" },
  ]);
  const wt = makeSelect("Window type", "mjh-wt", [
    { value: "single", label: "Single pane" }, { value: "double", label: "Double pane", selected: true }, { value: "triple", label: "Triple pane" },
  ]);
  const od = makeNumber("Outdoor design temp (°F)", "mjh-od", { step: "any" });
  const id = makeNumber("Indoor design temp (°F)", "mjh-id", { step: "any", value: "70" });
  id.input.value = "70";
  const ach = makeNumber("Air changes per hour (0.35 tight, 0.5 average, 1+ leaky)", "mjh-ach", { step: "any", min: "0", max: "5", value: "0.5" });
  ach.input.value = "0.5";
  const ch = makeNumber("Average ceiling height (ft)", "mjh-ch", { step: "any", min: "0", max: "50", value: "8" });
  ch.input.value = "8";
  for (const f of [fa, wa, win, ca, ins, wt, od, id, ach, ch]) inputRegion.appendChild(f.wrap);

  attachExampleButton(inputRegion, () => {
    fa.input.value = "1500"; wa.input.value = "1200"; win.input.value = "200"; ca.input.value = "1500";
    ins.select.value = "average"; wt.select.value = "double"; od.input.value = "10"; id.input.value = "70"; ach.input.value = "0.5"; ch.input.value = "8"; update();
  });

  const oTotal = makeOutputLine(outputRegion, "Total heating load", "mjh-out-total");
  // v8 §C.3: tons parity with manual-j-cooling. Heat pumps read in tons.
  const oTons = makeOutputLine(outputRegion, "Tons", "mjh-out-tons");
  const oCond = makeOutputLine(outputRegion, "Conductive", "mjh-out-cond");
  const oInf = makeOutputLine(outputRegion, "Infiltration", "mjh-out-inf");
  // v8 §D.2 context band: typical residential heating load 25-50 BTU/hr per
  // sq ft. Cold climates push higher; well-insulated mild climates lower.
  const oBand = makeOutputLine(outputRegion, "BTU/hr per sq ft (typical 25-50)", "mjh-out-band");

  const update = debounce(async () => {
    const floor_ft2 = Number(fa.input.value) || 0;
    const inputs = {
      floor_area_ft2: floor_ft2,
      wall_area_ft2: Number(wa.input.value) || 0,
      window_area_ft2: Number(win.input.value) || 0,
      ceiling_area_ft2: Number(ca.input.value) || 0,
      insulation_level: ins.select.value,
      window_type: wt.select.value,
      outdoor_design_F: od.input.value === "" ? null : Number(od.input.value),
      indoor_design_F: id.input.value === "" ? undefined : Number(id.input.value),
      ach: ach.input.value === "" ? undefined : Number(ach.input.value),
      ceiling_height_ft: ch.input.value === "" ? undefined : Number(ch.input.value),
    };
    const r = await runInWorker({ kind: "heating", inputs }, manualJHeating);
    if (r.error) { oTotal.textContent = r.error; oTons.textContent = "-"; oCond.textContent = "-"; oInf.textContent = "-"; oBand.textContent = "-"; return; }
    oTotal.textContent = fmt(r.total_BTU_hr, 0) + " BTU/hr";
    oTons.textContent = fmt(r.tons, 2) + " tons (1 ton = 12 000 BTU/hr)";
    oCond.textContent = fmt(r.conductive_BTU_hr, 0) + " BTU/hr";
    oInf.textContent = fmt(r.infiltration_BTU_hr, 0) + " BTU/hr";
    if (floor_ft2 > 0 && r.total_BTU_hr > 0) {
      const band = formatContextBand(r.total_BTU_hr / floor_ft2, 25, 50, "BTU/hr/ft^2");
      oBand.textContent = band.error ? "-" : band.text;
    } else {
      oBand.textContent = "-";
    }
  }, DEBOUNCE_MS);

  for (const el of [fa.input, wa.input, win.input, ca.input, ins.select, wt.select, od.input, id.input, ach.input, ch.input]) el.addEventListener("input", update);
}

// v8 §C.3 / accessibility.md preset-chip pattern: typical outdoor-air
// temperatures the field tech runs charging charts against. One tap fills
// the OAT field on refrigerant-pt.
// v8 §C.3 / accessibility.md preset-chip pattern: friction-rate canonical
// values per ACCA Manual D bands. Tap one chip to set the rate.
export const DUCT_FRICTION_PRESETS = [
  { id: "low",      label: "Low 0.06",      friction: 0.06, description: "Quiet / low-velocity duct (ACCA Manual D low band)" },
  { id: "typical",  label: "Typical 0.08",  friction: 0.08, description: "ACCA Manual D residential default" },
  { id: "high",     label: "High 0.10",     friction: 0.10, description: "Tight space / commercial high band" },
];

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderDuctSizing(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: per IMC §603 (duct construction, by name; no IMC value enters the sizing) and Darcy-Weisbach with Colebrook-White friction factor on standard galvanized-steel duct. Equivalent rectangular diameter per Huebscher. AHJ governs. Free at codes.iccsafe.org.";
  const cfm = makeNumber("CFM", "ds-cfm", { step: "any", min: "0" });
  const fr = makeNumber("Friction rate (in w.c. / 100 ft)", "ds-fr", { step: "any", min: "0", value: "0.08" });
  fr.input.value = "0.08";
  // v8 §C.3 + accessibility.md preset-chip pattern.
  const chipRow = document.createElement("div");
  chipRow.className = "preset-chip-row";
  chipRow.setAttribute("role", "group");
  chipRow.setAttribute("aria-label", "Friction-rate presets");
  for (const p of DUCT_FRICTION_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-chip";
    btn.dataset.presetId = p.id;
    btn.textContent = p.label;
    btn.title = p.description;
    btn.addEventListener("click", () => { fr.input.value = String(p.friction); update(); });
    chipRow.appendChild(btn);
  }
  const mat = makeSelect("Duct material", "ds-mat", [
    { value: "galv_smooth", label: "Galvanized steel, smooth", selected: true },
    { value: "galv_general", label: "Galvanized steel, typical joints" },
    { value: "fiberboard", label: "Duct board (fibrous glass)" },
    { value: "flex_extended", label: "Flex duct, fully extended" },
    { value: "flex_compressed", label: "Flex duct, partly compressed" },
    { value: "flex_metal", label: "Flexible metal" },
  ]);
  inputRegion.appendChild(cfm.wrap);
  inputRegion.appendChild(fr.wrap);
  inputRegion.appendChild(chipRow);
  inputRegion.appendChild(mat.wrap);
  attachExampleButton(inputRegion, () => { cfm.input.value = "400"; fr.input.value = "0.08"; mat.select.value = "galv_smooth"; update(); });

  const oR = makeOutputLine(outputRegion, "Round diameter", "ds-out-r");
  const oS = makeOutputLine(outputRegion, "Equivalent square", "ds-out-s");
  const oV = makeOutputLine(outputRegion, "Velocity", "ds-out-v");
  // v8 §C.3: green / yellow / red friction-rate badge against ACCA Manual D bands.
  const oF = makeOutputLine(outputRegion, "Friction rate band", "ds-out-f");
  // spec-v27 EN: trunk/branch velocity ceiling verdict.
  const oVc = makeOutputLine(outputRegion, "Velocity ceiling", "ds-out-vc");

  const update = debounce(async () => {
    const inputs = { cfm: Number(cfm.input.value) || 0, friction_in_wc_per_100ft: Number(fr.input.value) || 0, material: mat.select.value };
    const r = await runInWorker({ kind: "duct", inputs }, computeDuctSize);
    if (r.error) { oR.textContent = r.error; oS.textContent = "-"; oV.textContent = "-"; oF.textContent = "-"; oVc.textContent = "-"; return; }
    oR.textContent = fmt(r.round_diameter_in, 2) + " in";
    oS.textContent = fmt(r.equivalent_square_in, 2) + " in (square)";
    oV.textContent = fmt(r.velocity_fpm, 0) + " fpm";
    oF.textContent = r.friction_color.toUpperCase() + " - " + r.friction_label;
    oVc.textContent = r.velocity_label;
  }, DEBOUNCE_MS);
  for (const el of [cfm.input, fr.input]) el.addEventListener("input", update);
  mat.select.addEventListener("change", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderStaticPressureHvac(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Total external static pressure equals the sum of the pressure drops of each element in the airpath.";
  const elements = [
    { id: "filter", label: "Filter" },
    { id: "coil", label: "Coil" },
    { id: "supply", label: "Supply duct" },
    { id: "return", label: "Return duct" },
    { id: "registers", label: "Registers" },
  ];
  const inputs = {};
  for (const el of elements) {
    const f = makeNumber(el.label + " (in w.c.)", "sp-" + el.id, { step: "any", min: "0", value: "0" });
    f.input.value = "0";
    inputs[el.id] = f.input;
    inputRegion.appendChild(f.wrap);
  }
  attachExampleButton(inputRegion, () => {
    inputs.filter.value = "0.10"; inputs.coil.value = "0.30"; inputs.supply.value = "0.20";
    inputs.return.value = "0.10"; inputs.registers.value = "0.00"; update();
  });
  const oT = makeOutputLine(outputRegion, "Total external static pressure", "sp-out-t");
  const update = debounce(() => {
    const list = elements.map((e) => ({ name: e.label, dp_in_wc: Number(inputs[e.id].value) || 0 }));
    const r = computeStaticPressureHvac({ elements: list }); stepsFor(outputRegion, inputRegion, ["elements"], r);
    if (r.error) { oT.textContent = r.error;  return; }
    oT.textContent = fmt(r.total_in_wc, 3) + " in w.c.";
  }, DEBOUNCE_MS);
  for (const el of Object.values(inputs)) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderSeerEer(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: SEER and EER are rated under different conditions. EER = -0.02 SEER^2 + 1.12 SEER (NREL House Simulation Protocols) is an engineering approximation; actual values depend on the rating method.";
  const value = makeNumber("Value", "se-v", { step: "any", min: "0" });
  const from = makeSelect("From", "se-f", [{ value: "EER", label: "EER" }, { value: "SEER", label: "SEER" }, { value: "SEER2", label: "SEER2" }, { value: "EER2", label: "EER2" }]);
  // v23 EN.1: optional annual-kWh / $ cross-check.
  const load = makeNumber("Cooling load (BTU/hr, optional)", "se-load", { step: "any", min: "0" });
  const hrs = makeNumber("Annual cooling hours (optional)", "se-hrs", { step: "any", min: "0" });
  const rate = makeNumber("Electricity rate ($/kWh, optional)", "se-rate", { step: "any", min: "0" });
  for (const f of [value, from, load, hrs, rate]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { value.input.value = "12"; from.select.value = "EER"; load.input.value = "36000"; hrs.input.value = "1000"; rate.input.value = "0.15"; update(); });
  const oOut = makeOutputLine(outputRegion, "Result", "se-out");
  const oAnnual = makeOutputLine(outputRegion, "Annual energy (if load + hours)", "se-out-annual");
  const update = debounce(() => {
    const r = computeSeerEer({ value: Number(value.input.value) || 0, from: from.select.value, cooling_load_btu_hr: Number(load.input.value) || 0, annual_hours: Number(hrs.input.value) || 0, electricity_rate: Number(rate.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["value", "from", "cooling_load_btu_hr", "annual_hours", "electricity_rate"], r);
    if (r.error) { oOut.textContent = r.error; oAnnual.textContent = "-"; return; }
    oOut.textContent = Object.entries(r).filter(([k]) => k !== "annual_kwh" && k !== "annual_cost_usd").map(([k, v]) => k + " " + fmt(v, 2)).join(", ");
    oAnnual.textContent = r.annual_kwh == null ? "(enter cooling load + annual hours)" : (fmt(r.annual_kwh, 0) + " kWh/yr" + (r.annual_cost_usd == null ? "" : " (~$" + fmt(r.annual_cost_usd, 0) + "/yr)"));
  }, DEBOUNCE_MS);
  for (const el of [value.input, from.select, load.input, hrs.input, rate.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderBalancePoint(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Linear capacity and load model. Balance point is the outdoor temperature at which heat-pump heating capacity equals building heat loss.";
  const cap = makeNumber("Heating capacity at design (BTU/hr)", "bp-c", { step: "any", min: "0" });
  const dT = makeNumber("Design outdoor temperature (°F)", "bp-d", { step: "any" });
  const load = makeNumber("Building heat loss (BTU/hr)", "bp-l", { step: "any", min: "0" });
  const indoor = makeNumber("Indoor design temperature (°F)", "bp-i", { step: "any", value: "65" });
  indoor.input.value = "65";
  for (const f of [cap, dT, load, indoor]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cap.input.value = "30000"; dT.input.value = "17"; load.input.value = "50000"; indoor.input.value = "65"; update(); });
  const oBP = makeOutputLine(outputRegion, "Balance point", "bp-out");
  const oAux = makeOutputLine(outputRegion, "Supplemental heat at design", "bp-out-aux");
  const update = debounce(() => {
    const r = computeBalancePoint({
      heating_capacity_btu_hr_at_design: cap.input.value === "" ? null : Number(cap.input.value),
      design_outdoor_F: dT.input.value === "" ? null : Number(dT.input.value),
      building_heat_loss_btu_hr: load.input.value === "" ? null : Number(load.input.value),
      indoor_F: indoor.input.value === "" ? undefined : Number(indoor.input.value),
    }); stepsFor(outputRegion, inputRegion, ["heating_capacity_btu_hr_at_design", "design_outdoor_F", "building_heat_loss_btu_hr", "indoor_F"], r);
    if (r.error) { oBP.textContent = r.error; oAux.textContent = "-"; return; }
    oBP.textContent = fmt(r.balance_point_F, 1) + " F";
    oAux.textContent = r.aux_heat_btu_hr == null ? "-" : fmt(r.aux_heat_btu_hr, 0) + " BTU/hr (" + fmt(r.aux_strip_kw, 2) + " kW strip)";
  }, DEBOUNCE_MS);
  for (const el of [cap.input, dT.input, load.input, indoor.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderSHR(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Sensible heat ratio = sensible cooling load / total cooling load.";
  const sens = makeNumber("Sensible cooling load (BTU/hr)", "shr-s", { step: "any", min: "0" });
  const total = makeNumber("Total cooling load (BTU/hr)", "shr-t", { step: "any", min: "0" });
  for (const f of [sens, total]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { sens.input.value = "24000"; total.input.value = "30000"; update(); });
  const oS = makeOutputLine(outputRegion, "SHR", "shr-out");
  const update = debounce(() => {
    const r = computeSHR({ sensible_btu_hr: Number(sens.input.value) || 0, total_btu_hr: Number(total.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["sensible_btu_hr", "total_btu_hr"], r);
    oS.textContent = r.error ? r.error : fmt(r.SHR, 3);
  }, DEBOUNCE_MS);
  for (const el of [sens.input, total.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderCfmPerTon(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Standard 400 CFM per ton with 350 for humid climates and 450 for dry climates.";
  const tons = makeNumber("Tons", "cpt-t", { step: "any", min: "0" });
  const climate = makeSelect("Climate", "cpt-c", [
    { value: "standard", label: "Standard (400 CFM/ton)", selected: true },
    { value: "humid", label: "Humid (350 CFM/ton)" }, { value: "dry", label: "Dry (450 CFM/ton)" },
  ]);
  for (const f of [tons, climate]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { tons.input.value = "3"; climate.select.value = "standard"; update(); });
  const oC = makeOutputLine(outputRegion, "CFM per ton", "cpt-out-c");
  const oT = makeOutputLine(outputRegion, "Total CFM", "cpt-out-t");
  // v8 §C.3: surface the climate label + one-line latent-removal hint.
  const oH = makeOutputLine(outputRegion, "Climate hint", "cpt-out-h");
  const update = debounce(() => {
    const r = computeCfmPerTon({ tons: Number(tons.input.value) || 0, climate: climate.select.value }); stepsFor(outputRegion, inputRegion, ["tons", "climate"], r);
    if (r.error) { oC.textContent = r.error; oT.textContent = "-"; oH.textContent = "-"; return; }
    oC.textContent = String(r.cfm_per_ton);
    oT.textContent = fmt(r.total_cfm, 0);
    oH.textContent = r.climate_label + " - " + r.climate_hint;
  }, DEBOUNCE_MS);
  for (const el of [tons.input, climate.select]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderCombustionAir(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: per IFGC 2027 §304.5 (unchanged from 2021; indoor, 50 ft^3 per 1000 BTU/hr) and §304.6 (outdoor openings) -- IMC 2027 702.3 [701.1 in IMC 2021] defers gas-appliance combustion air to the IFGC. 50 ft^3 per 1000 BTU/hr by volume; outdoor opening 1 in^2 per 4000 BTU/hr or the larger indoor opening 1 in^2 per 1000 BTU/hr. This is the FREE AREA; each opening's smallest dimension must also be at least 3 in (IFGC 304.6 -- a long narrow opening is blocked by leaves and lint), which a free-area figure cannot enforce. AHJ governs. Free at codes.iccsafe.org.";
  const btu = makeNumber("Appliance BTU input", "ca-b", { step: "any", min: "0" });
  const vol = makeNumber("Room volume (ft³)", "ca-v", { step: "any", min: "0" });
  for (const f of [btu, vol]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { btu.input.value = "100000"; vol.input.value = "4000"; update(); });
  const oReq = makeOutputLine(outputRegion, "Required volume", "ca-out-req");
  const oAd = makeOutputLine(outputRegion, "Adequate by volume", "ca-out-ad");
  const oOut = makeOutputLine(outputRegion, "Outdoor opening", "ca-out-out");
  const oIn = makeOutputLine(outputRegion, "Indoor opening", "ca-out-in");
  const update = debounce(() => {
    const r = computeCombustionAir({ btu_input: Number(btu.input.value) || 0, room_volume_ft3: Number(vol.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["btu_input", "room_volume_ft3"], r);
    if (r.error) { oReq.textContent = r.error; oAd.textContent = "-"; oOut.textContent = "-"; oIn.textContent = "-"; return; }
    oReq.textContent = fmt(r.required_volume_ft3, 0) + " ft^3";
    oAd.textContent = r.adequate_by_volume ? "Yes" : "No (combustion air opening required)";
    oOut.textContent = fmt(r.opening_outdoor_in2, 1) + " in^2";
    oIn.textContent = fmt(r.opening_indoor_in2, 1) + " in^2";
  }, DEBOUNCE_MS);
  for (const el of [btu.input, vol.input]) el.addEventListener("input", update);
}

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderCombustionAirMaxInput(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: per IFGC 2027 §304.5 (unchanged from 2021; indoor, 50 ft^3 per 1000 BTU/hr) and §304.6 (outdoor openings) -- IMC 2027 702.3 [701.1 in IMC 2021] defers gas-appliance combustion air to the IFGC, the standard volume method solved for input. A space is adequate by volume at 50 ft^3 per 1000 BTU/hr, so the max appliance input is (room volume / 50) * 1000; above it, combustion-air openings are required. AHJ governs. Free at codes.iccsafe.org.";
  const vol = makeNumber("Room volume (ft³)", "cam-v", { step: "any", min: "0" });
  inputRegion.appendChild(vol.wrap);
  attachExampleButton(inputRegion, () => { vol.input.value = "4000"; update(); });
  const oMax = makeOutputLine(outputRegion, "Max appliance input (by volume)", "cam-out-max");
  const oNote = makeOutputLine(outputRegion, "Note", "cam-out-note");
  const update = debounce(() => {
    const r = computeCombustionAirMaxInput({ room_volume_ft3: Number(vol.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["room_volume_ft3"], r);
    if (r.error) { oMax.textContent = r.error; oNote.textContent = ""; return; }
    oMax.textContent = fmt(r.max_btu_input, 0) + " BTU/hr (" + fmt(r.max_kbtu_input, 1) + " kBTU/hr)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  vol.input.addEventListener("input", update);
}

// =====================================================================
// v3 utilities (139 through 144). See spec-v3.md section 2.3.
// =====================================================================

// --- Utility 139: Fan Affinity Laws ---
//
// Q ~ N, P ~ N^2, kW ~ N^3 with N = RPM.

// dims: in { baseline_RPM: T^-1, baseline_CFM: L^3 T^-1, baseline_SP_in_wc: M L^-1 T^-2, baseline_kW: M L^2 T^-3, target_kind: dimensionless, target_RPM: T^-1, target_CFM: L^3 T^-1, target_SP_in_wc: M L^-1 T^-2, target_kW: M L^2 T^-3 } out: { ratio: dimensionless, RPM: T^-1, CFM: L^3 T^-1, SP_in_wc: M L^-1 T^-2, kW: M L^2 T^-3 }
// One typed target per kind; target_kind picks which one is read. Until 2026-10-19 a single
// target_value was an rpm, a CFM, a static pressure or a kW depending on target_kind.
export function computeAffinityLaws({
  baseline_RPM = 0, baseline_CFM = 0, baseline_SP_in_wc = 0, baseline_kW = 0,
  target_kind = "RPM", target_RPM = 0, target_CFM = 0, target_SP_in_wc = 0, target_kW = 0,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A negative entry was accepted and changed the answer until 2026-11-15.
  if (["baseline_CFM", "baseline_SP_in_wc", "baseline_kW", "baseline_RPM"].some((k) => Number(arguments[0]?.[k]) < 0)) return { error: "Baseline values cannot be negative." };
  const targets = { RPM: target_RPM, CFM: target_CFM, SP: target_SP_in_wc, kW: target_kW };
  if (!Object.hasOwn(targets, target_kind)) return { error: "Unknown target kind." };
  const target_value = targets[target_kind];
  if (!(baseline_RPM > 0)) return { error: "Baseline RPM must be positive." };
  if (!(target_value > 0)) return { error: "Target " + target_kind + " must be positive." };
  let ratio;
  switch (target_kind) {
    case "RPM": ratio = target_value / baseline_RPM; break;
    case "CFM":
      if (!(baseline_CFM > 0)) return { error: "Baseline CFM required." };
      ratio = target_value / baseline_CFM; break;
    case "SP":
      if (!(baseline_SP_in_wc > 0)) return { error: "Baseline SP required." };
      ratio = Math.sqrt(target_value / baseline_SP_in_wc); break;
    case "kW":
      if (!(baseline_kW > 0)) return { error: "Baseline kW required." };
      ratio = Math.cbrt(target_value / baseline_kW); break;
  }
  return {
    ratio,
    RPM: baseline_RPM * ratio,
    CFM: baseline_CFM * ratio,
    SP_in_wc: baseline_SP_in_wc * ratio * ratio,
    kW: baseline_kW * ratio * ratio * ratio,
  };
}

export const affinityLawsExample = {
  inputs: { baseline_RPM: 1750, baseline_CFM: 5000, baseline_SP_in_wc: 1.0, baseline_kW: 5.0, target_kind: "RPM", target_RPM: 1500 },
};

// --- Utility 140: Belt Length and Pulley Speed ---
//
// L = 2C + (pi/2)(D + d) + ((D - d)^2)/(4C)
// driven_RPM = motor_RPM * (D_drive / D_driven)
// belt_speed_fpm = pi * D_drive_in / 12 * motor_RPM

// dims: in { drive_dia_in: L, driven_dia_in: L, center_distance_in: L, motor_rpm: T^-1 } out: { driven_rpm: T^-1, belt_length_in: L, belt_speed_fpm: L T^-1 }
export function computeBeltAndPulley({ drive_dia_in = 0, driven_dia_in = 0, center_distance_in = 0, motor_rpm = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(center_distance_in) > 0 && Number(center_distance_in) < (Number(drive_dia_in) + Number(driven_dia_in)) / 2) return { error: "The sheaves overlap at this center distance; it must be at least half the sum of the two diameters." };
  if (!(drive_dia_in > 0 && driven_dia_in > 0)) return { error: "Pulley diameters must be positive." };
  if (!(center_distance_in > 0)) return { error: "Center distance must be positive." };
  const D = Math.max(drive_dia_in, driven_dia_in);
  const d = Math.min(drive_dia_in, driven_dia_in);
  const C = center_distance_in;
  const L = 2 * C + (Math.PI / 2) * (D + d) + Math.pow(D - d, 2) / (4 * C);
  const driven_rpm = motor_rpm > 0 ? motor_rpm * (drive_dia_in / driven_dia_in) : null;
  const belt_speed_fpm = motor_rpm > 0 ? (Math.PI * drive_dia_in / 12) * motor_rpm : null;
  return { belt_length_in: L, driven_rpm, belt_speed_fpm };
}

export const beltAndPulleyExample = {
  inputs: { drive_dia_in: 4, driven_dia_in: 8, center_distance_in: 18, motor_rpm: 1750 },
};

// --- Utility 141: Compressed Air Receiver and Tool Budget ---
//
// V_gal = (t_min * (C_demand_scfm - C_pump_scfm) * P_atm_psi) / (P1 - P2)
// converted to gallons via 7.4805 gal per ft^3.

// dims: in { tools: dimensionless, pump_scfm: L^3 T^-1, p_high_psi: M L^-1 T^-2, p_low_psi: M L^-1 T^-2, drawdown_minutes: T, p_atm_psi: M L^-1 T^-2 } out: { receiver_gal: L^3, receiver_ft3: L^3, concurrent: dimensionless, deficit_scfm: L^3 T^-1, demand_scfm: L^3 T^-1 }
export function computeAirReceiver({
  tools = [], pump_scfm = 0, p_high_psi = 0, p_low_psi = 0,
  drawdown_minutes = 1, p_atm_psi = 14.7,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A negative entry was accepted and changed the answer until 2026-11-15.
  if (["pump_scfm", "p_low_psi"].some((k) => Number(arguments[0]?.[k]) < 0)) return { error: "Pump SCFM and pressures cannot be negative." };
  if (!Array.isArray(tools)) return { error: "Tools must be a list." };
  if (!(p_high_psi > p_low_psi)) return { error: "P1 must exceed P2." };
  if (!(drawdown_minutes > 0)) return { error: "Drawdown minutes must be positive." };
  if (!(Number(p_atm_psi) > 0)) return { error: "Atmospheric pressure must be above 0 psia (14.7 at sea level)." };
  let demand = 0;
  for (const t of tools) {
    const cfm = Number(t.cfm) || 0;
    const dc = Number(t.duty_cycle) || 0;
    if (cfm < 0 || dc < 0 || dc > 1) return { error: "Tool inputs must be non-negative; duty cycle 0..1." };
    demand += cfm * dc;
  }
  const deficit = demand - pump_scfm;
  let receiver_ft3 = 0;
  if (deficit > 0) {
    receiver_ft3 = (drawdown_minutes * deficit * p_atm_psi) / (p_high_psi - p_low_psi);
  }
  const receiver_gal = receiver_ft3 * (1728 / 231);
  // Concurrent tools count: how many tools (in given order) total cfm <= pump+deficit-supply
  // Simpler: how many full tools the pump alone can sustain at duty cycle.
  let concurrent = 0;
  let acc = 0;
  for (const t of tools) {
    acc += (Number(t.cfm) || 0) * (Number(t.duty_cycle) || 0);
    if (acc <= pump_scfm) concurrent++;
    else break;
  }
  return { demand_scfm: demand, deficit_scfm: deficit, receiver_ft3, receiver_gal, concurrent };
}

export const airReceiverExample = {
  inputs: {
    tools: [{ cfm: 4, duty_cycle: 0.5 }, { cfm: 3, duty_cycle: 0.4 }, { cfm: 8, duty_cycle: 0.3 }],
    pump_scfm: 5, p_high_psi: 175, p_low_psi: 125, drawdown_minutes: 1,
  },
};

// --- Utility 142: Geothermal Loop Length ---
//
// length_ft = design_BTU / btu_per_linear_foot[soil][loop_type]
// DOE technical-report style benchmarks (public domain).

export const GEO_LOOP_BTU_PER_FT = {
  vertical: { sand: 30, clay: 40, rock: 55 },
  horizontal: { sand: 18, clay: 25, rock: 0 }, // rock not typical for horizontal
};

// dims: in { heating_btu: M L^2 T^-3, cooling_btu: M L^2 T^-3, soil: dimensionless, loop_type: dimensionless } out: { btu_per_ft: M L T^-3, design_btu: M L^2 T^-2, length_ft: L }
export function computeGeothermalLoop({ heating_btu = 0, cooling_btu = 0, soil = "clay", loop_type = "vertical" }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const map = GEO_LOOP_BTU_PER_FT[loop_type];
  if (!map) return { error: "Unknown loop type." };
  const btuPerFt = map[soil];
  if (!Number.isFinite(btuPerFt) || btuPerFt <= 0) return { error: "Soil class not supported for this loop type." };
  if (!(heating_btu >= 0 && cooling_btu >= 0)) return { error: "BTU values must be non-negative." };
  if (heating_btu === 0 && cooling_btu === 0) return { error: "Provide a heating or cooling design load." };
  const design = Math.max(heating_btu, cooling_btu);
  const length_ft = design / btuPerFt;
  return { btu_per_ft: btuPerFt, design_btu: design, length_ft };
}

export const geothermalLoopExample = {
  inputs: { heating_btu: 60000, cooling_btu: 48000, soil: "clay", loop_type: "vertical" },
};

// --- Utility 143: Hydronic Baseboard Output ---
//
// Manufacturer-attributed BTU-per-foot tables interpolated by water temp.

export const BASEBOARD_OUTPUT = {
  // Slant/Fin Fine/Line 30 ratings chart, element 30-75, BTU/hr per foot at
  // 65 F entering air. Until 2026-09-24 this curve was shifted: its 140 and
  // 160 F values were the chart's 150 and 170 F ratings (380 and ~510), so at
  // the low water temperatures of reset and condensing systems it overstated
  // output by 13-19% and a room got too little baseboard.
  slant_fin_baseline: {
    attribution: "Slant/Fin Fine/Line 30 hot water ratings chart (element 30-75, 65 F entering air)",
    points: [
      { water_F: 110, btu_per_ft: 160 }, { water_F: 120, btu_per_ft: 210 }, { water_F: 130, btu_per_ft: 260 }, { water_F: 140, btu_per_ft: 320 },
      { water_F: 150, btu_per_ft: 380 }, { water_F: 160, btu_per_ft: 450 }, { water_F: 170, btu_per_ft: 510 }, { water_F: 180, btu_per_ft: 580 },
      { water_F: 190, btu_per_ft: 640 }, { water_F: 200, btu_per_ft: 710 }, { water_F: 210, btu_per_ft: 770 }, { water_F: 215, btu_per_ft: 810 },
      { water_F: 220, btu_per_ft: 840 },
    ],
    // The chart's 4 gpm row, which it says to use "only when flow is known to
    // be equal to or greater than 4 gpm; otherwise, 1 gpm ratings must be used".
    points_4gpm: [
      { water_F: 110, btu_per_ft: 160 }, { water_F: 120, btu_per_ft: 220 }, { water_F: 130, btu_per_ft: 270 }, { water_F: 140, btu_per_ft: 340 },
      { water_F: 150, btu_per_ft: 400 }, { water_F: 160, btu_per_ft: 480 }, { water_F: 170, btu_per_ft: 540 }, { water_F: 180, btu_per_ft: 610 },
      { water_F: 190, btu_per_ft: 680 }, { water_F: 200, btu_per_ft: 750 }, { water_F: 210, btu_per_ft: 810 }, { water_F: 215, btu_per_ft: 860 },
      { water_F: 220, btu_per_ft: 890 },
    ],
  },
  high_capacity: {
    attribution: "Generic high-output baseboard (typical 4 gpm)",
    points: [
      { water_F: 140, btu_per_ft: 480 }, { water_F: 160, btu_per_ft: 640 },
      { water_F: 180, btu_per_ft: 760 }, { water_F: 200, btu_per_ft: 870 },
      { water_F: 220, btu_per_ft: 970 },
    ],
  },
};

// dims: in { water_temp_F: T, flow_gpm: L^3 T^-1, length_ft: L, model: dimensionless } out: { btu_per_ft: M L T^-3, btu_total: M L^2 T^-3, flow_factor: dimensionless }
export function computeBaseboardOutput({ water_temp_F = 0, flow_gpm = 1, length_ft = 0, model = "slant_fin_baseline" }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const m = BASEBOARD_OUTPUT[model];
  if (!m) return { error: "Unknown baseboard model." };
  if (!(water_temp_F > 0)) return { error: "Water temperature must be positive." };
  if (!(length_ft >= 0)) return { error: "Length must be non-negative." };
  // A typed 0 was quietly replaced by the default until 2026-11-15.
  if (flow_gpm != null && flow_gpm !== "" && !(Number(flow_gpm) > 0)) return { error: "Flow must be above 0 gpm (1 gpm is the rating basis)." };
  const at4 = Number(flow_gpm) >= 4;
  const pts = at4 && m.points_4gpm ? m.points_4gpm : m.points;
  // Below the lowest rated temperature, holding the first row would overstate
  // the output; the chart does not go lower.
  if (water_temp_F < pts[0].water_F) return { error: "Average water temperature is below the lowest rated temperature (" + pts[0].water_F + " F) on the " + (m.points_4gpm ? "Slant/Fin chart" : "bundled curve") + "; use the manufacturer's low-temperature data." };
  let btuPerFt;
  if (water_temp_F <= pts[0].water_F) btuPerFt = pts[0].btu_per_ft;
  else if (water_temp_F >= pts[pts.length - 1].water_F) btuPerFt = pts[pts.length - 1].btu_per_ft;
  else {
    for (let i = 0; i < pts.length - 1; i++) {
      if (water_temp_F >= pts[i].water_F && water_temp_F <= pts[i + 1].water_F) {
        const t = (water_temp_F - pts[i].water_F) / (pts[i + 1].water_F - pts[i].water_F);
        btuPerFt = pts[i].btu_per_ft + t * (pts[i + 1].btu_per_ft - pts[i].btu_per_ft);
        break;
      }
    }
  }
  // Flow: a rating chart gives a 1 gpm row and a 4 gpm row, and the higher
  // one applies only at 4 gpm or more (the Slant/Fin chart says so in as many
  // words). Until 2026-09-24 a bonus ramped in from 1 gpm, up to 5% before the
  // flow that earns it. The Slant/Fin model reads its 4 gpm row directly; the
  // generic curve keeps its 5% step.
  const flowFactor = at4 && !m.points_4gpm ? 1.05 : 1;
  const btu_total = btuPerFt * length_ft * flowFactor;
  return { btu_per_ft: btuPerFt, btu_total, attribution: m.attribution, flow_factor: flowFactor };
}

export const baseboardOutputExample = {
  inputs: { water_temp_F: 180, flow_gpm: 1, length_ft: 8, model: "slant_fin_baseline" },
};

// dims: in { target_btuhr: M L^2 T^-3, water_temp_F: T, flow_gpm: L^3 T^-1, model: dimensionless } out: { length_ft: L, btu_per_ft: M L T^-3, flow_factor: dimensionless }
export function computeBaseboardLengthForLoad({ target_btuhr = 0, water_temp_F = 0, flow_gpm = 1, model = "slant_fin_baseline" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const target = Number(target_btuhr) || 0;
  if (!(target > 0)) return { error: "Target heat load must be positive (BTU/hr)." };
  // Reuse the forward tile's temperature interpolation and flow correction (length 1 ft).
  const per = computeBaseboardOutput({ water_temp_F, flow_gpm, length_ft: 1, model });
  if (per.error) return per;
  const btu_per_ft = per.btu_per_ft, flow_factor = per.flow_factor;
  if (!(btu_per_ft > 0)) return { error: "Baseboard output per foot must be positive." };
  // Inverse of btu_total = btu_per_ft x length x flow_factor: length = target / (btu_per_ft x flow_factor).
  const length_ft = target / (btu_per_ft * flow_factor);
  if (!Number.isFinite(length_ft) || !(length_ft > 0)) return { error: "Length math is not a finite positive value." };
  return {
    length_ft, btu_per_ft, flow_factor, attribution: per.attribution,
    note: "The active length of hydronic baseboard a room's heat load needs, the inverse of the baseboard-output tile: length = target_load / (btu_per_ft x flow_factor), where btu_per_ft is the manufacturer table value interpolated at the average water temperature. Hotter water raises the output per foot, so a higher supply temperature shortens the run - the main lever when a wall is too short for the load. This is the fin-tube ACTIVE length; add for the inactive ends, and remember the water cools along a long run so the far end puts out less (split into multiple loops or upsize the loop for a big load). A sizing aid; the manufacturer's rating at the design water temperature and the room heat loss govern."
  };
}
export const baseboardLengthForLoadExample = { inputs: { target_btuhr: 4800, water_temp_F: 180, flow_gpm: 1, model: "slant_fin_baseline" } };

// --- Utility 144: Pump NPSH Available ---
//
// NPSHa = H_atm - H_vapor +/- H_static - H_friction (feet)
// H_atm and H_vapor are in feet of water at the system temperature.

const H_ATM_AT_ELEVATION_FT = (elevation_ft) => {
  // Standard-atmosphere pressure at elevation, the relation behind the Goulds /
  // Xylem altitude table (5,000 ft 28.2 ft, 10,000 ft 23.4, 15,000 ft 19.2 ft of
  // water). Until 2026-09-25 this was "1 in Hg per 1000 ft", which agrees near
  // 5,000 ft but reads 22.6 ft at 10,000 and 16.9 at 15,000.
  // Convert: 1 in Hg ~= 1.133 ft H2O.
  const inHg = 29.92 * Math.pow(Math.max(0, 1 - 6.8754e-6 * elevation_ft), 5.2559);
  return Math.max(0, inHg * 1.133);
};

// Vapor pressure of water in psi by temperature (engineering reference).
const VAPOR_PRESSURE_F_PSI = [
  // Saturation pressures below 60 F (steam tables). Until 2026-09-25 the table
  // started at 60 F, so 50 F water was charged 0.59 ft of vapor head, not 0.41.
  { F: 32, psi: 0.0887 }, { F: 40, psi: 0.1217 }, { F: 50, psi: 0.1781 },
  { F: 60, psi: 0.256 }, { F: 80, psi: 0.507 }, { F: 100, psi: 0.949 }, { F: 120, psi: 1.692 },
  { F: 140, psi: 2.889 }, { F: 160, psi: 4.741 }, { F: 180, psi: 7.510 }, { F: 200, psi: 11.526 }, { F: 212, psi: 14.696 },
  // Steam-table saturation pressures above the atmospheric boiling point.
  // Until 2026-09-19 the table stopped at 212 F and held 14.696 psia, so a
  // 230 F suction was credited 14 ft of NPSHa it does not have.
  { F: 230, psi: 20.78 }, { F: 250, psi: 29.82 }, { F: 280, psi: 49.20 }, { F: 300, psi: 67.01 },
];

function vaporPressureFt(F) {
  const t = VAPOR_PRESSURE_F_PSI;
  let psi;
  if (F <= t[0].F) psi = t[0].psi;
  else if (F >= t[t.length - 1].F) psi = t[t.length - 1].psi;
  else {
    for (let i = 0; i < t.length - 1; i++) {
      if (F >= t[i].F && F <= t[i + 1].F) {
        const r = (F - t[i].F) / (t[i + 1].F - t[i].F);
        psi = t[i].psi + r * (t[i + 1].psi - t[i].psi); break;
      }
    }
  }
  // 1 psi = 2.31 ft H2O.
  return psi * 2.31;
}

// dims: in { elevation_ft: L, water_temp_F: T, source_elevation_relative_ft: L, npsh_required_ft: L, target_margin_ft: L } out: { H_atm_ft: L, H_vapor_ft: L, H_static_ft: L, H_friction_ft: L, NPSHa_ft: L, npsh_margin_ft: L, max_friction_ft: L, static_for_target_margin_ft: L, target_margin_ft: L }
export function computeNPSHa({
  elevation_ft = 0, water_temp_F = 60,
  source_elevation_relative_ft = 0, // positive if source above pump
  friction_loss_ft = 0,
  npsh_required_ft = null,
  target_margin_ft = 3, // spec-v1568: the margin a hot-condensate pump is set up for
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if ([npsh_required_ft].some((x) => Number(x) < 0)) return { error: "NPSH required cannot be negative." };
  source_elevation_relative_ft = Number(source_elevation_relative_ft); friction_loss_ft = Number(friction_loss_ft);
  if (!(water_temp_F >= 32)) return { error: "Water temperature must be at or above 32 F." };
  if (water_temp_F > 300) return { error: "Water temperature above 300 F is past the bundled vapor-pressure table." };
  if (friction_loss_ft < 0) return { error: "Friction loss cannot be negative." };
  const H_atm = H_ATM_AT_ELEVATION_FT(elevation_ft);
  const H_vapor = vaporPressureFt(water_temp_F);
  const H_static = source_elevation_relative_ft;
  const npsha = H_atm - H_vapor + H_static - friction_loss_ft;
  let cavitation = null;
  // NPSHr is where head has already fallen 3%, so NPSHa equal to it is cavitating, not ok.
  if (npsh_required_ft !== null) cavitation = npsha <= npsh_required_ft;
  // spec-v1568 (CUT, its material landed here): the margin itself, the
  // friction the arrangement tolerates before the margin is gone, and the
  // static height a target margin needs. On SATURATED liquid -- hot condensate
  // in a vented receiver -- H_atm and H_vapor cancel exactly, so the available
  // head is nothing but static minus friction and there is no atmospheric
  // cushion to absorb a fouling strainer. Additive: every output above is
  // unchanged, and these are null when no NPSHr is supplied.
  const at_saturation = Math.abs(H_atm - H_vapor) < 0.5;
  let npsh_margin_ft = null, max_friction_ft = null, static_for_target_margin_ft = null;
  if (npsh_required_ft !== null) {
    npsh_margin_ft = npsha - npsh_required_ft;
    max_friction_ft = H_atm - H_vapor + H_static - npsh_required_ft;
    static_for_target_margin_ft = target_margin_ft + npsh_required_ft + friction_loss_ft - (H_atm - H_vapor);
  }
  return {
    H_atm_ft: H_atm, H_vapor_ft: H_vapor, H_static_ft: H_static,
    H_friction_ft: friction_loss_ft, NPSHa_ft: npsha, cavitation_risk: cavitation,
    npsh_margin_ft, max_friction_ft, static_for_target_margin_ft,
    target_margin_ft, at_saturation,
  };
}

export const npshaExample = {
  inputs: { elevation_ft: 0, water_temp_F: 60, source_elevation_relative_ft: 5, friction_loss_ft: 2, npsh_required_ft: 8 },
};

// --- v3 renderers ---

function renderAffinityLaws(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Fan affinity laws Q ~ N, P ~ N^2, kW ~ N^3. Public engineering.";
  attachExampleButton(inputRegion, () => fillExample(affinityLawsExample.inputs));
  const r = makeNumber("Baseline RPM", "af-r", { step: "any", min: "0" });
  const c = makeNumber("Baseline CFM", "af-c", { step: "any", min: "0" });
  const s = makeNumber("Baseline SP (in wc)", "af-s", { step: "any", min: "0" });
  const k = makeNumber("Baseline kW", "af-k", { step: "any", min: "0" });
  const tk = makeSelect("Target", "af-tk", [{ value: "RPM", label: "RPM", selected: true }, { value: "CFM", label: "CFM" }, { value: "SP", label: "SP" }, { value: "kW", label: "kW" }]);
  const tr = makeNumber("Target RPM", "af-tr", { step: "any", min: "0" });
  const tc = makeNumber("Target CFM", "af-tc", { step: "any", min: "0" });
  const ts = makeNumber("Target SP (in wc)", "af-ts", { step: "any", min: "0" });
  const tw = makeNumber("Target kW", "af-tw", { step: "any", min: "0" });
  for (const f of [r, c, s, k, tk, tr, tc, ts, tw]) inputRegion.appendChild(f.wrap);
  function sync() { const m = tk.select.value; tr.wrap.style.display = m === "RPM" ? "" : "none"; tc.wrap.style.display = m === "CFM" ? "" : "none"; ts.wrap.style.display = m === "SP" ? "" : "none"; tw.wrap.style.display = m === "kW" ? "" : "none"; }
  const oR = makeOutputLine(outputRegion, "RPM", "af-out-r");
  const oC = makeOutputLine(outputRegion, "CFM", "af-out-c");
  const oS = makeOutputLine(outputRegion, "SP", "af-out-s");
  const oK = makeOutputLine(outputRegion, "kW", "af-out-k");
  function fillExample(v) { r.input.value = v.baseline_RPM; c.input.value = v.baseline_CFM; s.input.value = v.baseline_SP_in_wc; k.input.value = v.baseline_kW; tk.select.value = v.target_kind; tr.input.value = v.target_RPM ?? ""; tc.input.value = v.target_CFM ?? ""; ts.input.value = v.target_SP_in_wc ?? ""; tw.input.value = v.target_kW ?? ""; sync(); update(); }
  const update = debounce(() => {
    const x = computeAffinityLaws({
      baseline_RPM: Number(r.input.value) || 0, baseline_CFM: Number(c.input.value) || 0,
      baseline_SP_in_wc: Number(s.input.value) || 0, baseline_kW: Number(k.input.value) || 0,
      target_kind: tk.select.value, target_RPM: Number(tr.input.value) || 0, target_CFM: Number(tc.input.value) || 0,
      target_SP_in_wc: Number(ts.input.value) || 0, target_kW: Number(tw.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["baseline_RPM", "baseline_CFM", "baseline_SP_in_wc", "baseline_kW", "target_kind", "target_RPM", "target_CFM", "target_SP_in_wc", "target_kW"], x);
    if (x.error) { oR.textContent = x.error; oC.textContent = "-"; oS.textContent = "-"; oK.textContent = "-"; return; }
    oR.textContent = fmt(x.RPM, 0);
    oC.textContent = fmt(x.CFM, 0);
    oS.textContent = fmt(x.SP_in_wc, 3) + " in wc";
    oK.textContent = fmt(x.kW, 3) + " kW";
  }, DEBOUNCE_MS);
  tk.select.addEventListener("change", sync); sync();
  for (const el of [r.input, c.input, s.input, k.input, tk.select, tr.input, tc.input, ts.input, tw.input]) el.addEventListener("input", update);
}

function renderBeltAndPulley(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Public V-belt length L = 2C + (pi/2)(D + d) + (D - d)^2 / (4C). Driven RPM via diameter ratio. Belt speed = pi * D_drive / 12 * motor RPM.";
  attachExampleButton(inputRegion, () => fillExample(beltAndPulleyExample.inputs));
  const dr = makeNumber("Drive pulley diameter (in)", "bp-dr", { step: "any", min: "0" });
  const dn = makeNumber("Driven pulley diameter (in)", "bp-dn", { step: "any", min: "0" });
  const c = makeNumber("Center distance (in)", "bp-c", { step: "any", min: "0" });
  const m = makeNumber("Motor RPM (optional; blank gives the belt length only)", "bp-m", { step: "any", min: "0" });
  for (const f of [dr, dn, c, m]) inputRegion.appendChild(f.wrap);
  const oL = makeOutputLine(outputRegion, "Belt length", "bp-out-l");
  const oR = makeOutputLine(outputRegion, "Driven RPM", "bp-out-r");
  const oS = makeOutputLine(outputRegion, "Belt speed", "bp-out-s");
  function fillExample(v) { dr.input.value = v.drive_dia_in; dn.input.value = v.driven_dia_in; c.input.value = v.center_distance_in; m.input.value = v.motor_rpm; update(); }
  const update = debounce(() => {
    const r = computeBeltAndPulley({
      drive_dia_in: Number(dr.input.value) || 0, driven_dia_in: Number(dn.input.value) || 0,
      center_distance_in: Number(c.input.value) || 0, motor_rpm: Number(m.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["drive_dia_in", "driven_dia_in", "center_distance_in", "motor_rpm"], r);
    if (r.error) { oL.textContent = r.error; oR.textContent = "-"; oS.textContent = "-"; return; }
    oL.textContent = fmt(r.belt_length_in, 2) + " in";
    oR.textContent = r.driven_rpm !== null ? fmt(r.driven_rpm, 0) + " rpm" : "-";
    oS.textContent = r.belt_speed_fpm !== null ? fmt(r.belt_speed_fpm, 0) + " fpm" : "-";
  }, DEBOUNCE_MS);
  for (const el of [dr.input, dn.input, c.input, m.input]) el.addEventListener("input", update);
}

function renderAirReceiver(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Public receiver formula V = (t * (C_demand - C_pump) * P_atm) / (P1 - P2). 1 ft^3 = 7.4805 gal.";
  attachExampleButton(inputRegion, () => fillExample(airReceiverExample.inputs));
  const list = document.createElement("div"); inputRegion.appendChild(list);
  const rows = [];
  for (let i = 0; i < 3; i++) {
    const wrap = document.createElement("div"); wrap.className = "field";
    const cfF = makeRowField("Tool " + (i + 1) + " CFM", "ar-t" + i + "-cfm", { step: "any", min: "0" });
    const dcF = makeRowField("Tool " + (i + 1) + " duty cycle (0 to 1)", "ar-t" + i + "-duty", { step: "any", min: "0", max: "1" });
    const cf = cfF.input, dc = dcF.input;
    wrap.appendChild(cfF.wrap); wrap.appendChild(dcF.wrap); list.appendChild(wrap);
    cf.addEventListener("input", update); dc.addEventListener("input", update);
    rows.push({ cf, dc });
  }
  const ps = makeNumber("Pump SCFM", "ar-ps", { step: "any", min: "0" });
  const ph = makeNumber("Pressure high (psi)", "ar-ph", { step: "any", min: "0" });
  const pl = makeNumber("Pressure low (psi)", "ar-pl", { step: "any", min: "0" });
  const dr = makeNumber("Drawdown minutes (min)", "ar-dr", { step: "any", min: "0", value: "1" }); dr.input.value = "1";
  // The compute took atmospheric pressure; the page assumed sea level until 2026-11-15
  // (at 5,000 ft it is about 12.2 psia, and the receiver needed is 17% smaller).
  const pa = makeNumber("Atmospheric pressure (psia; 14.7 sea level, about 12.2 at 5,000 ft)", "ar-pa", { step: "any", min: "0", value: "14.7" }); pa.input.value = "14.7";
  for (const f of [ps, ph, pl, dr, pa]) inputRegion.appendChild(f.wrap);
  const oD = makeOutputLine(outputRegion, "Demand SCFM", "ar-out-d");
  const oG = makeOutputLine(outputRegion, "Required receiver", "ar-out-g");
  const oC = makeOutputLine(outputRegion, "Concurrent tools (pump alone)", "ar-out-c");
  function fillExample(v) {
    for (let i = 0; i < rows.length; i++) {
      if (v.tools[i]) { rows[i].cf.value = v.tools[i].cfm; rows[i].dc.value = v.tools[i].duty_cycle; }
    }
    ps.input.value = v.pump_scfm; ph.input.value = v.p_high_psi; pl.input.value = v.p_low_psi; dr.input.value = v.drawdown_minutes;
    update();
  }
  function update() {
    const tools = rows.map((r) => ({ cfm: Number(r.cf.value) || 0, duty_cycle: Number(r.dc.value) || 0 })).filter((t) => t.cfm > 0);
    const r = computeAirReceiver({
      tools, pump_scfm: Number(ps.input.value) || 0, p_high_psi: Number(ph.input.value) || 0,
      p_low_psi: Number(pl.input.value) || 0, drawdown_minutes: dr.input.value === "" ? 1 : Number(dr.input.value),
      p_atm_psi: pa.input.value === "" ? undefined : Number(pa.input.value),
    }); stepsFor(outputRegion, inputRegion, ["tools", "pump_scfm", "p_high_psi", "p_low_psi", "drawdown_minutes", "p_atm_psi"], r);
    if (r.error) { oD.textContent = r.error; oG.textContent = "-"; oC.textContent = "-"; return; }
    oD.textContent = fmt(r.demand_scfm, 2) + " scfm";
    oG.textContent = fmt(r.receiver_gal, 1) + " gal";
    oC.textContent = String(r.concurrent);
  }
  // Until 2026-10-08 only the tool rows were listened to; pump, pressures, and drawdown were not.
  for (const el of [ps.input, ph.input, pl.input, dr.input, pa.input]) el.addEventListener("input", update);
}

function renderGeothermalLoop(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: Simplified estimate. A code-compliant ground-loop design requires a full IGSHPA procedure. Citation: BTU per linear foot benchmarks from public DOE technical reports.";
  attachExampleButton(inputRegion, () => fillExample(geothermalLoopExample.inputs));
  const h = makeNumber("Heating design (BTU/hr)", "gl-h", { step: "any", min: "0" });
  const cl = makeNumber("Cooling design (BTU/hr)", "gl-c", { step: "any", min: "0" });
  const s = makeSelect("Soil class", "gl-s", [{ value: "sand", label: "Sand" }, { value: "clay", label: "Clay" }, { value: "rock", label: "Rock" }]);
  const lt = makeSelect("Loop type", "gl-lt", [{ value: "vertical", label: "Vertical" }, { value: "horizontal", label: "Horizontal" }]);
  for (const f of [h, cl, s, lt]) inputRegion.appendChild(f.wrap);
  const oF = makeOutputLine(outputRegion, "BTU per linear foot", "gl-out-f");
  const oL = makeOutputLine(outputRegion, "Estimated loop length", "gl-out-l");
  function fillExample(v) { h.input.value = v.heating_btu; cl.input.value = v.cooling_btu; s.select.value = v.soil; lt.select.value = v.loop_type; update(); }
  const update = debounce(() => {
    const r = computeGeothermalLoop({
      heating_btu: Number(h.input.value) || 0, cooling_btu: Number(cl.input.value) || 0,
      soil: s.select.value, loop_type: lt.select.value,
    }); stepsFor(outputRegion, inputRegion, ["heating_btu", "cooling_btu", "soil", "loop_type"], r);
    if (r.error) { oF.textContent = r.error; oL.textContent = "-"; return; }
    oF.textContent = fmt(r.btu_per_ft, 0) + " BTU/ft";
    oL.textContent = fmt(r.length_ft, 0) + " ft";
  }, DEBOUNCE_MS);
  for (const el of [h.input, cl.input, s.select, lt.select]) el.addEventListener("input", update);
}

function renderBaseboardOutput(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Manufacturer-attributed BTU-per-foot baseboard tables interpolated by water temperature. Attribution included with output.";
  attachExampleButton(inputRegion, () => fillExample(baseboardOutputExample.inputs));
  const t = makeNumber("Avg water temp (°F)", "bo-t", { step: "any", min: "0" });
  const fw = makeNumber("Flow (gpm)", "bo-f", { step: "any", min: "0", value: "1" }); fw.input.value = "1";
  const l = makeNumber("Length (ft)", "bo-l", { step: "any", min: "0" });
  const m = makeSelect("Model", "bo-m", Object.keys(BASEBOARD_OUTPUT).map((k) => ({ value: k, label: k.replace(/_/g, " ") })));
  for (const f of [t, fw, l, m]) inputRegion.appendChild(f.wrap);
  const oP = makeOutputLine(outputRegion, "BTU/ft at this temp", "bo-out-p");
  const oT = makeOutputLine(outputRegion, "Total BTU/hr", "bo-out-t");
  const oA = makeOutputLine(outputRegion, "Source", "bo-out-a");
  function fillExample(v) { t.input.value = v.water_temp_F; fw.input.value = v.flow_gpm; l.input.value = v.length_ft; m.select.value = v.model; update(); }
  const update = debounce(() => {
    const r = computeBaseboardOutput({
      water_temp_F: Number(t.input.value) || 0, flow_gpm: fw.input.value === "" ? 1 : Number(fw.input.value),
      length_ft: Number(l.input.value) || 0, model: m.select.value,
    }); stepsFor(outputRegion, inputRegion, ["water_temp_F", "flow_gpm", "length_ft", "model"], r);
    if (r.error) { oP.textContent = r.error; oT.textContent = "-"; oA.textContent = "-"; return; }
    oP.textContent = fmt(r.btu_per_ft, 0);
    oT.textContent = fmt(r.btu_total, 0) + " BTU/hr";
    oA.textContent = r.attribution;
  }, DEBOUNCE_MS);
  for (const el of [t.input, fw.input, l.input, m.select]) el.addEventListener("input", update);
}

function renderBaseboardLengthForLoad(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: manufacturer-attributed BTU-per-foot baseboard tables interpolated by water temperature, solved for length: length = target_load / (btu_per_ft x flow_factor). Attribution included with output. A sizing aid; the manufacturer rating and the room heat loss govern.";
  attachExampleButton(inputRegion, () => { q.input.value = "4800"; t.input.value = "180"; fw.input.value = "1"; m.select.value = "slant_fin_baseline"; update(); });
  const q = makeNumber("Target room load (BTU/hr)", "bll-q", { step: "any", min: "0" });
  const t = makeNumber("Avg water temp (°F)", "bll-t", { step: "any", min: "0" });
  const fw = makeNumber("Flow (gpm)", "bll-f", { step: "any", min: "0", value: "1" }); fw.input.value = "1";
  const m = makeSelect("Model", "bll-m", Object.keys(BASEBOARD_OUTPUT).map((k) => ({ value: k, label: k.replace(/_/g, " ") })));
  for (const f of [q, t, fw, m]) inputRegion.appendChild(f.wrap);
  const oL = makeOutputLine(outputRegion, "Active baseboard length", "bll-out-l");
  const oP = makeOutputLine(outputRegion, "BTU/ft at this temp", "bll-out-p");
  const oNote = makeOutputLine(outputRegion, "Note", "bll-out-n");
  const update = debounce(() => {
    const r = computeBaseboardLengthForLoad({ target_btuhr: Number(q.input.value) || 0, water_temp_F: Number(t.input.value) || 0, flow_gpm: fw.input.value === "" ? 1 : Number(fw.input.value), model: m.select.value }); stepsFor(outputRegion, inputRegion, ["target_btuhr", "water_temp_F", "flow_gpm", "model"], r);
    if (r.error) { oL.textContent = r.error; oP.textContent = "-"; oNote.textContent = ""; return; }
    oL.textContent = fmt(r.length_ft, 1) + " ft";
    oP.textContent = fmt(r.btu_per_ft, 0) + " BTU/ft";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const el of [q.input, t.input, fw.input, m.select]) el.addEventListener("input", update);
}

function renderNPSHa(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NPSHa = H_atm - H_vapor +/- H_static - H_friction (feet). Atmospheric head from elevation lapse; vapor pressure from public engineering table.";
  attachExampleButton(inputRegion, () => fillExample(npshaExample.inputs));
  const e = makeNumber("Site elevation (ft)", "np-e", { step: "any", value: "0" });
  const w = makeNumber("Water temperature (°F)", "np-w", { step: "any", value: "60" });
  const s = makeNumber("Source elevation vs pump (ft, + above)", "np-s", { step: "any" });
  const f = makeNumber("Suction friction loss (ft)", "np-f", { step: "any", min: "0" });
  const r = makeNumber("NPSH required (ft, optional)", "np-r", { step: "any", min: "0" });
  const tm = makeNumber("Target margin over NPSHr (ft)", "np-tm", { step: "any", min: "0", value: "3" });
  for (const x of [e, w, s, f, r, tm]) inputRegion.appendChild(x.wrap);
  const oA = makeOutputLine(outputRegion, "Atmospheric head", "np-out-a");
  const oV = makeOutputLine(outputRegion, "Vapor pressure head", "np-out-v");
  const oN = makeOutputLine(outputRegion, "NPSH available", "np-out-n");
  const oC = makeOutputLine(outputRegion, "Cavitation risk", "np-out-c");
  const oM = makeOutputLine(outputRegion, "Margin over NPSHr", "np-out-m");
  const oF = makeOutputLine(outputRegion, "Suction friction this arrangement tolerates", "np-out-f");
  const oS = makeOutputLine(outputRegion, "Static height for the target margin", "np-out-s");
  function fillExample(v) {
    e.input.value = v.elevation_ft; w.input.value = v.water_temp_F; s.input.value = v.source_elevation_relative_ft;
    f.input.value = v.friction_loss_ft; r.input.value = v.npsh_required_ft;
    if (v.target_margin_ft !== undefined) tm.input.value = v.target_margin_ft;
    update();
  }
  const update = debounce(() => {
    const npshrVal = r.input.value === "" ? null : Number(r.input.value);
    const x = computeNPSHa({
      elevation_ft: Number(e.input.value) || 0, water_temp_F: w.input.value === "" ? undefined : Number(w.input.value),
      source_elevation_relative_ft: Number(s.input.value) || 0,
      friction_loss_ft: Number(f.input.value) || 0,
      npsh_required_ft: npshrVal,
      target_margin_ft: tm.input.value === "" ? 3 : Number(tm.input.value),
    }); stepsFor(outputRegion, inputRegion, ["elevation_ft", "water_temp_F", "source_elevation_relative_ft", "friction_loss_ft", "npsh_required_ft", "target_margin_ft"], x);
    if (x.error) { oA.textContent = x.error; oV.textContent = "-"; oN.textContent = "-"; oC.textContent = "-"; oM.textContent = "-"; oF.textContent = "-"; oS.textContent = "-"; return; }
    oA.textContent = fmt(x.H_atm_ft, 2) + " ft";
    oV.textContent = fmt(x.H_vapor_ft, 2) + " ft";
    oN.textContent = fmt(x.NPSHa_ft, 2) + " ft";
    oC.textContent = x.cavitation_risk === null ? "(no NPSHr supplied)" : (x.cavitation_risk ? "RISK: NPSHa < NPSHr" : "ok");
    const sat = x.at_saturation ? " -- at saturation the atmospheric and vapor heads cancel, so this is static minus friction and nothing else" : "";
    oM.textContent = x.npsh_margin_ft === null ? "(no NPSHr supplied)" : fmt(x.npsh_margin_ft, 2) + " ft" + sat;
    oF.textContent = x.max_friction_ft === null ? "(no NPSHr supplied)" : fmt(x.max_friction_ft, 2) + " ft before the margin is gone -- a fouling strainer eats this invisibly";
    // Until 2026-11-14 a negative figure printed as "-20.31 ft of liquid above the pump": it is a suction lift.
    oS.textContent = x.static_for_target_margin_ft === null ? "(no NPSHr supplied)" : x.static_for_target_margin_ft >= 0 ? fmt(x.static_for_target_margin_ft, 2) + " ft of liquid above the pump for " + fmt(x.target_margin_ft, 1) + " ft of margin" : "the liquid may sit up to " + fmt(-x.static_for_target_margin_ft, 2) + " ft BELOW the pump (a suction lift) and still give " + fmt(x.target_margin_ft, 1) + " ft of margin";
  }, DEBOUNCE_MS);
  for (const el of [e.input, w.input, s.input, f.input, r.input, tm.input]) el.addEventListener("input", update);
}

export const HVAC_RENDERERS = {
  "manual-j-cooling": renderManualJCooling,
  "manual-j-heating": renderManualJHeating,
  "duct-sizing": renderDuctSizing,
  "static-pressure-hvac": renderStaticPressureHvac,
  "seer-eer": renderSeerEer,
  "balance-point": renderBalancePoint,
  "shr": renderSHR,
  "cfm-per-ton": renderCfmPerTon,
  "combustion-air": renderCombustionAir,
  "combustion-air-max-input": renderCombustionAirMaxInput,
  // v2
  "approach-delta-t": renderApproachDeltaT,
  "outdoor-air-mix": renderOutdoorAirMix,
  "equivalent-length": renderEquivalentLength,
  "wet-bulb-psychrometer": renderWetBulbPsychrometer,
  "insulation-thickness": renderInsulationThickness,
  "evaporative-cooling": renderEvaporativeCooling,
  "evaporative-cooler-effectiveness": renderEvaporativeCoolerEffectiveness,
  "indirect-evaporative-cooling": renderIndirectEvaporativeCooling,
  // v3
  "affinity-laws": renderAffinityLaws,
  "belt-pulley": renderBeltAndPulley,
  "air-receiver": renderAirReceiver,
  "geothermal-loop": renderGeothermalLoop,
  "baseboard-output": renderBaseboardOutput,
  "baseboard-length-for-load": renderBaseboardLengthForLoad,
  "npsh-a": renderNPSHa,
};

// =====================================================================
// v7 Group C extensions (utilities 242 through 245)
// =====================================================================

import {
  DEBOUNCE_MS as _V7H_DEB, debounce as _v7h_debounce, fmt as _v7h_fmt,
  makeNumber as _v7h_makeNumber, makeSelect as _v7h_makeSelect,
  attachExampleButton as _v7h_attachEx, makeOutputLine as _v7h_makeOut,
} from "./ui-fields.js";

// --- 242: Duct Friction Loss and Static Pressure ---

export const DUCT_ROUGHNESS_FT_v7 = {
  galv_smooth:    0.0003,
  galv_general:   0.0005,
  flex_extended:  0.003,
  flex_compressed: 0.0035,
  fiberboard:     0.005,
  flex_metal:     0.012,
};

export const DUCT_FITTINGS_C_O = {
  elbow_90_smooth_radius: 0.22,
  elbow_90_short_radius:  0.40,
  elbow_45_smooth_radius: 0.18,
  tee_thru_branch:        1.30,
  tee_thru_main:          0.30,
  reducer_concentric:     0.10,
  expansion_concentric:   0.30,
  damper_open:            0.20,
  filter_typical:         0.50,
  diffuser_typical:       0.30,
  return_grille:          0.40,
};

const _AIR_RHO = 0.075;       // lb/ft^3 at 70 F sea level
const _WATER_RHO = 62.32;     // lb/ft^3
const _NU_AIR = 1.62e-4;      // ft^2/s
const _G = 32.174;            // ft/s^2

function _frictionFactor(eps_ft, D_h_ft, Re) {
  const denom = Math.log10(eps_ft / (3.7 * D_h_ft) + 5.74 / Math.pow(Re, 0.9));
  return 0.25 / (denom * denom);
}

// dims: in { shape: dimensionless, D_in: L, W_in: L, H_in: L, material: dimensionless, cfm: L^3 T^-1, length_ft: L, fittings: dimensionless } out: { total_static_in_wc: M L^-1 T^-2, velocity_fpm: L T^-1, reynolds: dimensionless, friction_factor: dimensionless, hydraulic_diameter_in: L, equivalent_diameter_in: L, fitting_loss_in_wc: M L^-1 T^-2, friction_loss_per_100ft_in_wc: M L^-1 T^-2, straight_loss_in_wc: M L^-1 T^-2, velocity_pressure_in_wc: M L^-1 T^-2 }
export function computeDuctFrictionStatic({
  shape = "round", D_in = 0, W_in = 0, H_in = 0,
  material = "galv_smooth", cfm = 0, length_ft = 0, fittings = [],
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(cfm > 0)) return { error: "Airflow CFM must be positive." };
  if (!(length_ft >= 0)) return { error: "Run length must be non-negative." };
  const eps_ft = DUCT_ROUGHNESS_FT_v7[material];
  if (eps_ft === undefined) return { error: "Unknown duct material." };

  let area_ft2, D_h_ft, D_eq_ft;
  if (shape === "round") {
    if (!(D_in > 0)) return { error: "Round duct diameter must be positive." };
    const D_ft = D_in / 12;
    area_ft2 = Math.PI * D_ft * D_ft / 4;
    D_h_ft = D_ft;
    D_eq_ft = D_ft;
  } else if (shape === "rectangular") {
    if (!(W_in > 0 && H_in > 0)) return { error: "Rectangular W and H must be positive." };
    const Wft = W_in / 12, Hft = H_in / 12;
    area_ft2 = Wft * Hft;
    D_h_ft = 4 * (Wft * Hft) / (2 * (Wft + Hft));
    D_eq_ft = 1.30 * Math.pow(Wft * Hft, 0.625) / Math.pow(Wft + Hft, 0.250);
  } else {
    return { error: "Shape must be 'round' or 'rectangular'." };
  }

  const V_fpm = cfm / area_ft2;
  const V_fps = V_fpm / 60;
  const VP_in_wc = Math.pow(V_fpm / 4005, 2);
  // Darcy-Weisbach takes the hydraulic diameter with the duct's own mean
  // velocity (ASHRAE Fundamentals, duct design). The Huebscher D_eq is the
  // round duct of equal friction AT EQUAL FLOW, so it pairs with that round
  // duct's velocity, not this one's. Until 2026-09-25 this mixed D_eq with the
  // rectangular velocity and read low: 11% on a 12x12, 30% on a 36x8.
  const Re = (V_fps * D_h_ft) / _NU_AIR;
  const f = _frictionFactor(eps_ft, D_h_ft, Re);
  const dP_per_ft_psf = f * (1 / D_h_ft) * (_AIR_RHO * V_fps * V_fps / (2 * _G));
  const dP_per_100_in_wc = (dP_per_ft_psf * 100 / _WATER_RHO) * 12;
  const straight_loss_in_wc = (dP_per_ft_psf * length_ft / _WATER_RHO) * 12;
  let fitting_loss_in_wc = 0;
  const fitting_breakdown = [];
  for (const fit of fittings || []) {
    let C_o;
    if (fit.C_o !== undefined && fit.C_o !== null && Number.isFinite(Number(fit.C_o))) C_o = Number(fit.C_o);
    else if (fit.kind && DUCT_FITTINGS_C_O[fit.kind] !== undefined) C_o = DUCT_FITTINGS_C_O[fit.kind];
    else return { error: "Each fitting needs a C_o or a known kind." };
    // A blank count is one fitting; a typed 0 is none (it was read as 1 until 2026-11-15).
    const count = fit.count == null || fit.count === "" ? 1 : Number(fit.count);
    if (!(Number.isInteger(count) && count >= 0)) return { error: "Fitting counts must be whole numbers, 0 or more." };
    const loss = C_o * VP_in_wc * count;
    fitting_loss_in_wc += loss;
    fitting_breakdown.push({ kind: fit.kind || "user", C_o, count, loss_in_wc: loss });
  }
  return {
    velocity_fpm: V_fpm, velocity_pressure_in_wc: VP_in_wc,
    reynolds: Re, friction_factor: f,
    friction_loss_per_100ft_in_wc: dP_per_100_in_wc,
    straight_loss_in_wc, fitting_loss_in_wc, fitting_breakdown,
    total_static_in_wc: straight_loss_in_wc + fitting_loss_in_wc,
    hydraulic_diameter_in: D_h_ft * 12, equivalent_diameter_in: D_eq_ft * 12,
  };
}

export const ductFrictionStaticExample = {
  inputs: {
    shape: "round", D_in: 12, material: "galv_smooth",
    cfm: 1200, length_ft: 60,
    fittings: [
      { kind: "elbow_90_smooth_radius", count: 4 },
      { kind: "filter_typical", count: 1 },
      { kind: "diffuser_typical", count: 2 },
    ],
  },
};

// --- 244: Cooling Tower Approach and Range ---

// dims: in { T_in_F: T, T_out_F: T, T_wb_F: T, gpm: L^3 T^-1, fan_kW: M L^2 T^-3 } out: { range_F: T, approach_F: T, efficiency: dimensionless, fan_kW_per_ton: dimensionless, heat_rejection_BTU_hr: M L^2 T^-3 }
export function computeCoolingTower({ T_in_F, T_out_F, T_wb_F, gpm = 0, fan_kW = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A blank wet-bulb read as 0 F reported an 85 F approach on a normal tower.
  if (![T_in_F, T_out_F, T_wb_F].every((x) => x !== null && x !== undefined && x !== "")) return { error: "Enter the entering, leaving and wet-bulb temperatures (F)." };
  if (!(T_in_F > T_out_F)) return { error: "Entering temp must exceed leaving temp." };
  if (!(T_out_F > T_wb_F)) return { error: "Leaving temp must exceed wet-bulb." };
  if (!(gpm > 0)) return { error: "Flow gpm must be positive." };
  const range_F = T_in_F - T_out_F;
  const approach_F = T_out_F - T_wb_F;
  const heat_rejection_BTU_hr = gpm * 500 * range_F;
  const approach_flag = approach_F < 5 ? "tight" : approach_F > 10 ? "wide" : "in-range (5-10 °F)";
  const range_flag = range_F < 8 ? "low" : range_F > 12 ? "high" : "in-range (8-12 °F)";
  const fan_kW_per_ton = fan_kW > 0 && heat_rejection_BTU_hr > 0
    ? (fan_kW * 12000) / heat_rejection_BTU_hr : null;
  // spec-v16 C.4: thermal efficiency = range / (range + approach), where
  // range + approach = T_in - T_wb (the total driving temperature toward
  // the wet-bulb limit). A higher ratio means the tower cools closer to
  // the thermodynamic wet-bulb floor (CTI ATC-105). A tight approach
  // (5-10 °F) drives the ratio toward a well-sized tower.
  const efficiency = (range_F + approach_F) > 0 ? range_F / (range_F + approach_F) : null;
  return { range_F, approach_F, efficiency, heat_rejection_BTU_hr, approach_flag, range_flag, fan_kW_per_ton };
}

export const coolingTowerExample = {
  inputs: { T_in_F: 95, T_out_F: 85, T_wb_F: 75, gpm: 300, fan_kW: 15 },
};

// --- 245: Pipe / Duct Insulation Bare vs. Insulated Heat Loss ---

export const INSULATION_K_VALUES_v7 = {
  fiberglass:       { k: 0.025, description: "Mineral fiberglass pipe insulation (manufacturer typical)" },
  mineral_wool:     { k: 0.026, description: "Mineral wool pipe insulation (manufacturer typical)" },
  calcium_silicate: { k: 0.040, description: "Calcium silicate (high-temp service)" },
  elastomeric:      { k: 0.026, description: "Elastomeric foam (Armaflex / Aeroflex typical)" },
  polyiso:          { k: 0.018, description: "Polyisocyanurate rigid (manufacturer typical)" },
  pheno_foam:       { k: 0.014, description: "Phenolic foam (manufacturer typical)" },
};

// Outside film on a horizontal cylinder of diameter D_ft, Btu/hr-ft^2-F.
// FALLBACK ONLY since 2026-10-09 (see the top of _filmCoeff); kept for the cases the exact model declines.
// Natural: ASHRAE Fundamentals simplified free convection in air, laminar
// 0.27 (dT/D)^0.25, turbulent 0.18 dT^(1/3), the larger governing. Forced:
// Hilpert's cross-flow correlation Nu = C Re^m Pr^(1/3) with standard-air
// properties (nu 1.69e-4 ft^2/s, k 0.0150 Btu/hr-ft-F, Pr 0.71). Mixed flow
// takes the cube-root sum. Until 2026-09-18 convection was a flat
// 0.225 + 0.000625 V: 5-6x low in still air (1.37 for 2 in pipe at dT 130),
// which put a bare 2 in line at 124 Btu/hr-ft where ASHRAE's tables give ~200.
const _HILPERT = [[4, 0.989, 0.330], [40, 0.911, 0.385], [4000, 0.683, 0.466], [40000, 0.193, 0.618], [Infinity, 0.027, 0.805]];
function _filmCoeff(V_fpm, eps_jacket, T_surface_F, T_ambient_F, D_ft) {
  // Since 2026-10-09 the film is the bare-pipe-heat-loss model (Churchill-Chu natural convection with
  // film-temperature air properties, Churchill-Bernstein for wind, gray-body radiation), so this tile and that
  // one give the same loss for the same bare pipe. The simplified ASHRAE form below read 5 to 17% higher in
  // convection on small pipe and stays only as the fallback where that model declines (equal temperatures,
  // an emissivity of 0).
  const exact = computeBarePipeHeatLoss({ od_in: D_ft * 12, surface_f: T_surface_F, amb_f: T_ambient_F, emissivity: eps_jacket, wind_mph: Math.max(0, V_fpm) / 88 });
  if (!exact.error) return exact.conv_coefficient + exact.rad_coefficient;
  const dT = Math.abs(T_surface_F - T_ambient_F);
  const h_nat = Math.max(0.27 * Math.pow(dT / D_ft, 0.25), 0.18 * Math.cbrt(dT));
  const V_fps = Math.max(0, V_fpm) / 60;
  let h_forced = 0;
  if (V_fps > 0) {
    const Re = V_fps * D_ft / 1.69e-4;
    const [, C, m] = _HILPERT.find(([hi]) => Re < hi);
    h_forced = C * Math.pow(Re, m) * Math.cbrt(0.71) * 0.0150 / D_ft;
  }
  const h_conv = Math.cbrt(h_nat ** 3 + h_forced ** 3);
  const T_s_R = T_surface_F + 459.67;
  const T_a_R = T_ambient_F + 459.67;
  const h_rad = eps_jacket * 0.1714e-8 * ((T_s_R * T_s_R + T_a_R * T_a_R) * (T_s_R + T_a_R));
  return h_conv + h_rad;
}

// dims: in { pipe_OD_in: L, surface_T_F: T, ambient_T_F: T, air_velocity_fpm: L T^-1, insulation: dimensionless, thickness_in: L, jacket_emissivity: dimensionless } out: { surface_T_F: T, effectiveness_pct: dimensionless, k_value: dimensionless, Q_bare_BTU_hr_ft: M L T^-3, Q_insulated_BTU_hr_ft: M L T^-3, outer_surface_T_F: T }
export function computeInsulationHeatLoss({
  pipe_OD_in = 0, surface_T_F, ambient_T_F,
  air_velocity_fpm = 0, insulation = "fiberglass",
  thickness_in = 1.0, jacket_emissivity = 0.9,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Out-of-range values passed silently until 2026-11-15 (the page box already bounds them).
  { const x = arguments[0]?.jacket_emissivity; if (x != null && x !== "" && (Number(x) < 0 || Number(x) > 1)) return { error: "Jacket emissivity must be from 0 to 1." }; }
  if (!(pipe_OD_in > 0)) return { error: "Pipe OD must be positive." };
  if (!(thickness_in >= 0)) return { error: "Thickness must be non-negative." };
  // Number(null) is 0, so a blank temperature has to be caught before the finite check.
  if (surface_T_F === null || surface_T_F === "" || !Number.isFinite(Number(surface_T_F))) return { error: "Provide a numeric surface temperature." };
  if (ambient_T_F === null || ambient_T_F === "" || !Number.isFinite(Number(ambient_T_F))) return { error: "Provide a numeric ambient temperature." };
  const m = INSULATION_K_VALUES_v7[insulation];
  if (!m) return { error: "Unknown insulation type." };
  const r1 = (pipe_OD_in / 2) / 12;
  const r2 = r1 + thickness_in / 12;
  const dT = surface_T_F - ambient_T_F;
  const h_bare = _filmCoeff(air_velocity_fpm, jacket_emissivity, surface_T_F, ambient_T_F, 2 * r1);
  const Q_bare_per_ft = h_bare * (2 * Math.PI * r1) * dT;
  let T_s2 = surface_T_F - 0.7 * dT;
  let R_cond = 0, R_out = 0, Q_ins = 0;
  for (let i = 0; i < 12; i++) {
    R_cond = Math.log(r2 / r1) / (2 * Math.PI * m.k);
    const h_out = _filmCoeff(air_velocity_fpm, jacket_emissivity, T_s2, ambient_T_F, 2 * r2);
    R_out = 1 / (h_out * 2 * Math.PI * r2);
    Q_ins = dT / (R_cond + R_out);
    T_s2 = surface_T_F - Q_ins * R_cond;
  }
  // A chilled line gains heat (negative Q); the ratio is the same either way.
  const effectiveness_pct = Q_bare_per_ft !== 0 ? (1 - Q_ins / Q_bare_per_ft) * 100 : 0;
  return {
    Q_bare_BTU_hr_ft: Q_bare_per_ft,
    Q_insulated_BTU_hr_ft: Q_ins,
    outer_surface_T_F: T_s2,
    effectiveness_pct,
    insulation_label: m.description, k_value: m.k,
  };
}

export const insulationHeatLossExample = {
  inputs: {
    pipe_OD_in: 2.375, surface_T_F: 200, ambient_T_F: 70, air_velocity_fpm: 0,
    insulation: "fiberglass", thickness_in: 1.5, jacket_emissivity: 0.9,
  },
};

// --- v7 renderers ---

function _v7h_renderDuctFrictionStatic(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Darcy-Weisbach with Swamee-Jain Colebrook approximation. ASHRAE Fundamentals duct-design chapter by name. Roughness from data/hvac/duct-roughness.json; fitting C_o from data/hvac/duct-fittings.json.";
  _v7h_attachEx(inputRegion, () => fillExample(ductFrictionStaticExample.inputs));
  const shape = _v7h_makeSelect("Duct shape", "df-shape", [{ value: "round", label: "Round" }, { value: "rectangular", label: "Rectangular" }]);
  const D = _v7h_makeNumber("Round D (in)", "df-d", { step: "any", min: "0" });
  const W = _v7h_makeNumber("Rect W (in)", "df-w", { step: "any", min: "0" });
  const H = _v7h_makeNumber("Rect H (in)", "df-h", { step: "any", min: "0" });
  const mat = _v7h_makeSelect("Material", "df-mat", Object.keys(DUCT_ROUGHNESS_FT_v7).map((k) => ({ value: k, label: k.replace(/_/g, " ") })));
  const cfm = _v7h_makeNumber("Airflow (CFM)", "df-cfm", { step: "any", min: "0" });
  const len = _v7h_makeNumber("Run length (ft)", "df-len", { step: "any", min: "0" });
  // Three fitting slots: the worked example has three kinds (elbows, a filter, two
  // diffusers), and one slot dropped two of them from the page's total until 2026-11-15.
  const FIT_OPTS = [{ value: "", label: "(none / done)" }].concat(Object.keys(DUCT_FITTINGS_C_O).map((k) => ({ value: k, label: k.replace(/_/g, " ") + " (Co=" + DUCT_FITTINGS_C_O[k] + ")" })));
  const fits = [["", ""], ["2", " 2"], ["3", " 3"]].map(([sfx, n]) => {
    const k = _v7h_makeSelect("Fitting kind" + n, "df-fit-k" + sfx, FIT_OPTS);
    const c = _v7h_makeNumber("Fitting count" + n, "df-fit-c" + sfx, { step: "1", min: "0" });
    c.input.value = "1";
    return [k, c];
  });
  for (const f of [shape, D, W, H, mat, cfm, len, ...fits.flat()]) inputRegion.appendChild(f.wrap);
  const oV = _v7h_makeOut(outputRegion, "Velocity", "df-out-v");
  const oVP = _v7h_makeOut(outputRegion, "Velocity pressure", "df-out-vp");
  const oF = _v7h_makeOut(outputRegion, "Friction factor", "df-out-f");
  const oFr = _v7h_makeOut(outputRegion, "Friction per 100 ft", "df-out-fr");
  const oS = _v7h_makeOut(outputRegion, "Straight-duct static", "df-out-s");
  const oFi = _v7h_makeOut(outputRegion, "Fitting losses", "df-out-fi");
  const oT = _v7h_makeOut(outputRegion, "Total static", "df-out-t");
  function fillExample(x) {
    shape.select.value = x.shape; D.input.value = x.D_in || ""; W.input.value = x.W_in || ""; H.input.value = x.H_in || "";
    mat.select.value = x.material; cfm.input.value = x.cfm; len.input.value = x.length_ft;
    fits.forEach(([k, c], i) => { const f = (x.fittings || [])[i]; k.select.value = f ? f.kind : ""; c.input.value = f ? f.count : "1"; });
    update();
  }
  const update = _v7h_debounce(() => {
    const fittings = [];
    for (const [k, c] of fits) if (k.select.value) fittings.push({ kind: k.select.value, count: c.input.value === "" ? 1 : Number(c.input.value) });
    const r = computeDuctFrictionStatic({
      shape: shape.select.value,
      D_in: Number(D.input.value) || 0,
      W_in: Number(W.input.value) || 0, H_in: Number(H.input.value) || 0,
      material: mat.select.value,
      cfm: Number(cfm.input.value) || 0,
      length_ft: Number(len.input.value) || 0,
      fittings,
    }); stepsFor(outputRegion, inputRegion, ["shape", "D_in", "W_in", "H_in", "material", "cfm", "length_ft", "fittings"], r);
    if (r.error) { oV.textContent = r.error; oVP.textContent = "-"; oF.textContent = "-"; oFr.textContent = "-"; oS.textContent = "-"; oFi.textContent = "-"; oT.textContent = "-"; return; }
    oV.textContent = _v7h_fmt(r.velocity_fpm, 0) + " fpm";
    oVP.textContent = _v7h_fmt(r.velocity_pressure_in_wc, 4) + " in WC";
    oF.textContent = _v7h_fmt(r.friction_factor, 5);
    oFr.textContent = _v7h_fmt(r.friction_loss_per_100ft_in_wc, 4) + " in WC / 100 ft";
    oS.textContent = _v7h_fmt(r.straight_loss_in_wc, 4) + " in WC";
    oFi.textContent = _v7h_fmt(r.fitting_loss_in_wc, 4) + " in WC";
    oT.textContent = _v7h_fmt(r.total_static_in_wc, 4) + " in WC";
  }, _V7H_DEB);
  for (const f of [shape.select, D.input, W.input, H.input, mat.select, cfm.input, len.input, ...fits.flatMap(([k, c]) => [k.select, c.input])]) f.addEventListener("input", update);
}

function _v7h_renderCoolingTower(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Range = T_in - T_out; approach = T_out - T_wb; efficiency = range / (range + approach); heat rejection = gpm × 500 × range BTU/hr. Cooling Technology Institute (CTI) ATC-105 standard practice by name; the wet-bulb is the thermodynamic floor.";
  _v7h_attachEx(inputRegion, () => fillExample(coolingTowerExample.inputs));
  const tin = _v7h_makeNumber("Entering water T (°F)", "ct-in", { step: "any" });
  const tout = _v7h_makeNumber("Leaving water T (°F)", "ct-out", { step: "any" });
  const twb = _v7h_makeNumber("Ambient wet-bulb (°F)", "ct-wb", { step: "any" });
  const gpm = _v7h_makeNumber("Design flow (gpm)", "ct-gpm", { step: "any", min: "0" });
  const fan = _v7h_makeNumber("Fan kW (optional)", "ct-fan", { step: "any", min: "0" });
  for (const f of [tin, tout, twb, gpm, fan]) inputRegion.appendChild(f.wrap);
  const oR = _v7h_makeOut(outputRegion, "Range", "ct-out-r");
  const oA = _v7h_makeOut(outputRegion, "Approach", "ct-out-a");
  const oEff = _v7h_makeOut(outputRegion, "Efficiency", "ct-out-eff");
  const oH = _v7h_makeOut(outputRegion, "Heat rejection", "ct-out-h");
  const oF = _v7h_makeOut(outputRegion, "Fan kW per ton", "ct-out-f");
  function fillExample(x) { tin.input.value = x.T_in_F; tout.input.value = x.T_out_F; twb.input.value = x.T_wb_F; gpm.input.value = x.gpm; fan.input.value = x.fan_kW; update(); }
  const update = _v7h_debounce(() => {
    const r = computeCoolingTower({
      T_in_F: tin.input.value === "" ? null : Number(tin.input.value), T_out_F: tout.input.value === "" ? null : Number(tout.input.value),
      T_wb_F: twb.input.value === "" ? null : Number(twb.input.value), gpm: Number(gpm.input.value) || 0,
      fan_kW: Number(fan.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["T_in_F", "T_out_F", "T_wb_F", "gpm", "fan_kW"], r);
    if (r.error) { oR.textContent = r.error; oA.textContent = "-"; oEff.textContent = "-"; oH.textContent = "-"; oF.textContent = "-"; return; }
    oR.textContent = _v7h_fmt(r.range_F, 1) + " °F (" + r.range_flag + ")";
    oA.textContent = _v7h_fmt(r.approach_F, 1) + " °F (" + r.approach_flag + ")";
    oEff.textContent = r.efficiency === null ? "-" : _v7h_fmt(r.efficiency * 100, 1) + "% (range / (range + approach))";
    oH.textContent = _v7h_fmt(r.heat_rejection_BTU_hr, 0) + " BTU/hr (" + _v7h_fmt(r.heat_rejection_BTU_hr / 12000, 2) + " tons)";
    oF.textContent = r.fan_kW_per_ton === null ? "-" : _v7h_fmt(r.fan_kW_per_ton, 3) + " kW/ton";
  }, _V7H_DEB);
  for (const f of [tin.input, tout.input, twb.input, gpm.input, fan.input]) f.addEventListener("input", update);
}

function _v7h_renderInsulationHeatLoss(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Cylindrical conduction Q = (T_s - T_a) / (R_cond + R_outside) where R_cond = ln(r2/r1)/(2π k). Outside film coefficient h = h_conv(V) + h_rad(eps, T). k values from data/hvac/insulation-k-values.json (manufacturer-attributed).";
  _v7h_attachEx(inputRegion, () => fillExample(insulationHeatLossExample.inputs));
  const od = _v7h_makeNumber("Pipe OD (in)", "ih-od", { step: "any", min: "0" });
  const ts = _v7h_makeNumber("Pipe surface T (°F)", "ih-ts", { step: "any" });
  const ta = _v7h_makeNumber("Ambient T (°F)", "ih-ta", { step: "any" });
  const v = _v7h_makeNumber("Air velocity (fpm)", "ih-v", { step: "any", min: "0" });
  const ins = _v7h_makeSelect("Insulation type", "ih-ins", Object.keys(INSULATION_K_VALUES_v7).map((k) => ({ value: k, label: INSULATION_K_VALUES_v7[k].description })));
  const t = _v7h_makeNumber("Thickness (in)", "ih-t", { step: "any", min: "0" });
  const eps = _v7h_makeNumber("Jacket emissivity (0-1)", "ih-eps", { step: "any", min: "0", max: "1" });
  eps.input.value = "0.9";
  for (const f of [od, ts, ta, v, ins, t, eps]) inputRegion.appendChild(f.wrap);
  const oB = _v7h_makeOut(outputRegion, "Q bare", "ih-out-b");
  const oI = _v7h_makeOut(outputRegion, "Q insulated", "ih-out-i");
  const oS = _v7h_makeOut(outputRegion, "Outer surface T", "ih-out-s");
  const oE = _v7h_makeOut(outputRegion, "Effectiveness", "ih-out-e");
  function fillExample(x) {
    od.input.value = x.pipe_OD_in; ts.input.value = x.surface_T_F; ta.input.value = x.ambient_T_F;
    v.input.value = x.air_velocity_fpm; ins.select.value = x.insulation; t.input.value = x.thickness_in;
    eps.input.value = x.jacket_emissivity; update();
  }
  const update = _v7h_debounce(() => {
    const r = computeInsulationHeatLoss({
      pipe_OD_in: Number(od.input.value) || 0,
      surface_T_F: ts.input.value === "" ? null : Number(ts.input.value), ambient_T_F: ta.input.value === "" ? null : Number(ta.input.value),
      air_velocity_fpm: Number(v.input.value) || 0,
      insulation: ins.select.value, thickness_in: Number(t.input.value) || 0,
      jacket_emissivity: eps.input.value === "" ? 0.9 : Number(eps.input.value),
    }); stepsFor(outputRegion, inputRegion, ["pipe_OD_in", "surface_T_F", "ambient_T_F", "air_velocity_fpm", "insulation", "thickness_in", "jacket_emissivity"], r);
    if (r.error) { oB.textContent = r.error; oI.textContent = "-"; oS.textContent = "-"; oE.textContent = "-"; return; }
    oB.textContent = _v7h_fmt(r.Q_bare_BTU_hr_ft, 1) + " BTU/hr·ft";
    oI.textContent = _v7h_fmt(r.Q_insulated_BTU_hr_ft, 1) + " BTU/hr·ft";
    oS.textContent = _v7h_fmt(r.outer_surface_T_F, 1) + " °F";
    oE.textContent = _v7h_fmt(r.effectiveness_pct, 1) + " %";
  }, _V7H_DEB);
  for (const f of [od.input, ts.input, ta.input, v.input, ins.select, t.input, eps.input]) f.addEventListener("input", update);
}

// Add v7 ids to the renderer registry.
HVAC_RENDERERS["duct-friction-static"] = _v7h_renderDuctFrictionStatic;
HVAC_RENDERERS["cooling-tower"] = _v7h_renderCoolingTower;
HVAC_RENDERERS["insulation-heat-loss"] = _v7h_renderInsulationHeatLoss;

// =====================================================================
// v8 Phase E.3 (utility 255): Duct Leakage Test-and-Balance
// =====================================================================

// SMACNA leakage classes (cfm per 100 ft^2 of duct surface at 1 in WC); the
// class number is the allowance, lower = tighter. The 2012 HVAC Air Duct
// Leakage Test Manual (2nd ed.) moved rectangular duct from 24/12/6 to 16/8/4
// and round/flat-oval from 12/6/3 to 8/4/2, and ASHRAE 90.1 requires CL 4 for
// all duct. Until 2026-09-25 only the 1985 set (3/6/12/24/48) was offered, so
// the 90.1 limit could not be tested against.
export const SMACNA_LEAKAGE_CLASSES = {
  2:  { cfm_per_100ft2_at_1inwc: 2,  description: "Class 2 - SMACNA 2012 round / flat-oval" },
  3:  { cfm_per_100ft2_at_1inwc: 3,  description: "Class 3 - SMACNA 1985 round" },
  4:  { cfm_per_100ft2_at_1inwc: 4,  description: "Class 4 - ASHRAE 90.1 limit (all duct)" },
  6:  { cfm_per_100ft2_at_1inwc: 6,  description: "Class 6 - SMACNA 1985 rectangular" },
  8:  { cfm_per_100ft2_at_1inwc: 8,  description: "Class 8 - SMACNA 2012" },
  12: { cfm_per_100ft2_at_1inwc: 12, description: "Class 12 - SMACNA 1985" },
  16: { cfm_per_100ft2_at_1inwc: 16, description: "Class 16 - SMACNA 2012 rectangular" },
  24: { cfm_per_100ft2_at_1inwc: 24, description: "Class 24 - SMACNA 1985 rectangular" },
  48: { cfm_per_100ft2_at_1inwc: 48, description: "Class 48 - SMACNA 1985 unsealed rectangular" },
};

// dims: in { design_cfm: L^3 T^-1, measured_cfm: L^3 T^-1, duct_surface_ft2: L^2, test_pressure_inwc: M L^-1 T^-2, design_class: dimensionless } out: { leakage_cfm: L^3 T^-1, leakage_pct: dimensionless, effective_class: dimensionless, leak_at_1inwc: L^3 T^-1, leak_per_100ft2: L T^-1, target_class: dimensionless }
export function computeDuctLeakage({
  design_cfm = 0, measured_cfm = 0,
  duct_surface_ft2 = 0, test_pressure_inwc = 1.0,
  design_class = 4,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(design_cfm > 0)) return { error: "Design CFM must be positive." };
  if (!(measured_cfm >= 0)) return { error: "Measured CFM must be non-negative." };
  if (!(duct_surface_ft2 > 0)) return { error: "Duct surface area must be positive." };
  if (!(test_pressure_inwc > 0)) return { error: "Test pressure must be positive." };
  const target = SMACNA_LEAKAGE_CLASSES[design_class];
  if (!target) return { error: "Unknown SMACNA leakage class. Valid: 2, 3, 4, 6, 8, 12, 16, 24, 48." };
  const leakage_cfm = Math.max(0, design_cfm - measured_cfm);
  const leakage_pct = (leakage_cfm / design_cfm) * 100;
  // Normalize to the SMACNA reference at 1 in WC. The SMACNA leakage-class
  // line is F = C_L * (dP)^0.65, so back out the 1-in-WC-equivalent leak by
  // dividing by P^0.65 (the SMACNA flow exponent, not the orifice 0.5).
  const leak_at_1inwc = leakage_cfm / Math.pow(test_pressure_inwc, 0.65);
  const leak_per_100ft2 = (leak_at_1inwc / duct_surface_ft2) * 100;
  // Determine effective class (the smallest class number whose limit
  // exceeds the measured leak).
  const sortedClasses = Object.keys(SMACNA_LEAKAGE_CLASSES).map(Number).sort((a, b) => a - b);
  let effective_class = sortedClasses[sortedClasses.length - 1];
  let exceeds_all_classes = true;
  for (const c of sortedClasses) {
    const lim = SMACNA_LEAKAGE_CLASSES[c].cfm_per_100ft2_at_1inwc;
    if (leak_per_100ft2 <= lim + 1e-9 * Math.abs(lim)) { effective_class = c; exceeds_all_classes = false; break; }
  }
  // Until 2026-10-03 a leak past every class printed as Class 48, the loosest class.
  const pass = leak_per_100ft2 <= target.cfm_per_100ft2_at_1inwc + 1e-9 * Math.abs(target.cfm_per_100ft2_at_1inwc);
  return {
    leakage_cfm, leakage_pct,
    leak_at_1inwc, leak_per_100ft2,
    effective_class,
    exceeds_all_classes,
    target_class: design_class, target_label: target.description,
    pass,
  };
}

export const ductLeakageExample = {
  inputs: { design_cfm: 1000, measured_cfm: 990, duct_surface_ft2: 300, test_pressure_inwc: 1, design_class: 4 },
};

function _v8h_renderDuctLeakage(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: SMACNA HVAC Air Duct Leakage Test Manual (2nd ed., 2012) by name; its classes replaced the 1985 set (rectangular 24/12/6 became 16/8/4, round 12/6/3 became 8/4/2). ASHRAE 90.1-2022 §6.4.4.2.2 limits tested duct to leakage class 4. Leakage scales with P^0.65 (the SMACNA leakage-class flow exponent).";
  _v7h_attachEx(inputRegion, () => fillExample(ductLeakageExample.inputs));
  const dc = _v7h_makeNumber("Design CFM", "dl-dc", { step: "any", min: "0" });
  const mc = _v7h_makeNumber("Measured CFM at registers", "dl-mc", { step: "any", min: "0" });
  const sf = _v7h_makeNumber("Duct surface area (ft²)", "dl-sf", { step: "any", min: "0" });
  const tp = _v7h_makeNumber("Test pressure (in WC)", "dl-tp", { step: "any", min: "0" });
  tp.input.value = "1.0";
  const cl = _v7h_makeSelect("Design class", "dl-cl", Object.keys(SMACNA_LEAKAGE_CLASSES).map((k) => ({ value: k, label: SMACNA_LEAKAGE_CLASSES[k].description })));
  cl.select.value = "4";
  for (const f of [dc, mc, sf, tp, cl]) inputRegion.appendChild(f.wrap);
  const oL = _v7h_makeOut(outputRegion, "Leakage", "dl-out-l");
  const oP = _v7h_makeOut(outputRegion, "Leakage % of design", "dl-out-p");
  const oC = _v7h_makeOut(outputRegion, "Effective leakage class", "dl-out-c");
  const oF = _v7h_makeOut(outputRegion, "Pass/fail", "dl-out-f");
  function fillExample(x) { dc.input.value = x.design_cfm; mc.input.value = x.measured_cfm; sf.input.value = x.duct_surface_ft2; tp.input.value = x.test_pressure_inwc; cl.select.value = String(x.design_class); update(); }
  const update = _v7h_debounce(() => {
    const r = computeDuctLeakage({
      design_cfm: Number(dc.input.value) || 0, measured_cfm: Number(mc.input.value) || 0,
      duct_surface_ft2: Number(sf.input.value) || 0, test_pressure_inwc: Number(tp.input.value) || 0,
      design_class: Number(cl.select.value),
    }); stepsFor(outputRegion, inputRegion, ["design_cfm", "measured_cfm", "duct_surface_ft2", "test_pressure_inwc", "design_class"], r);
    if (r.error) { oL.textContent = r.error; oP.textContent = "-"; oC.textContent = "-"; oF.textContent = "-"; return; }
    oL.textContent = _v7h_fmt(r.leakage_cfm, 1) + " CFM (" + _v7h_fmt(r.leak_per_100ft2, 1) + " CFM per 100 ft² at 1 in WC)";
    oP.textContent = _v7h_fmt(r.leakage_pct, 2) + " %";
    oC.textContent = r.exceeds_all_classes ? "worse than Class " + r.effective_class + " (past every SMACNA class)" : "Class " + r.effective_class;
    oF.textContent = r.pass ? "PASS (≤ Class " + r.target_class + ")" : "FAIL (exceeds Class " + r.target_class + ")";
  }, _V7H_DEB);
  for (const f of [dc.input, mc.input, sf.input, tp.input, cl.select]) f.addEventListener("input", update);
}

HVAC_RENDERERS["duct-leakage"] = _v8h_renderDuctLeakage;

// =====================================================================
// v9 §B.2: ASHRAE 62.1 outdoor-air ventilation requirement
// =====================================================================
//
// Public formula from ASHRAE 62.1 §6.2.2.1 single-zone breathing-zone
// procedure:
//
//   Vbz = Rp * Pz + Ra * Az
//   Voz = Vbz / E_z
//
// Where:
//   Rp = outdoor air rate per person (cfm/person)
//   Pz = zone population (people)
//   Ra = outdoor air rate per floor area (cfm/ft^2)
//   Az = zone floor area (ft^2)
//   E_z = zone air-distribution effectiveness (Table 6-2; default 1.0)
//
// Per spec-v9 §B.2 the Rp / Ra values from ASHRAE 62.1 Table 6-1 are
// NOT bundled. The user enters them. Small placeholder presets for
// office / classroom / retail are provided as starting points; the
// tile prominently states that the user must confirm against the
// AHJ-adopted edition.

// Placeholder defaults. These are commonly cited values for ASHRAE
// 62.1-2022 Table 6-1 but the user MUST confirm against the AHJ-
// adopted edition before relying on them.
export const OA_OCCUPANCY_PRESETS = {
  custom:    { Rp: 0,   Ra: 0,    label: "Custom (enter Rp and Ra from your edition)" },
  office:    { Rp: 5,   Ra: 0.06, label: "Office space (ASHRAE 62.1-2022 placeholder)" },
  classroom: { Rp: 10,  Ra: 0.12, label: "Classroom 9+ (ASHRAE 62.1-2022 placeholder)" },
  retail:    { Rp: 7.5, Ra: 0.12, label: "Retail sales floor (ASHRAE 62.1-2022 placeholder)" },
};

// dims: in { people: dimensionless, floor_area_ft2: L^2 } out: { Vbz_cfm: L^3 T^-1, Voz_cfm: L^3 T^-1, cfm_per_ft2: L T^-1, Ez: dimensionless, Ra_cfm_per_ft2: L T^-1, Rp_cfm_per_person: L^3 T^-1, cfm_per_person: L^3 T^-1 }
export function computeOutdoorAirVentilation({
  Rp_cfm_per_person = 0,
  Ra_cfm_per_ft2 = 0,
  people = 0,
  floor_area_ft2 = 0,
  Ez = 1.0,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Blank rates used to answer "0 cfm required".
  if (!(Number(Rp_cfm_per_person) > 0) && !(Number(Ra_cfm_per_ft2) > 0)) return { error: "Enter the people rate Rp and the area rate Ra from ASHRAE 62.1 Table 6-1 (pick a space type, or type them)." };
  const Rp = Number(Rp_cfm_per_person) || 0;
  const Ra = Number(Ra_cfm_per_ft2) || 0;
  const Pz = Number(people) || 0;
  const Az = Number(floor_area_ft2) || 0;
  // Use the provided value verbatim so explicit zero is caught below.
  const E_z = Number(Ez);
  if (!(Pz > 0)) return { error: "People count must be positive." };
  if (!(Az > 0)) return { error: "Floor area must be positive (ft^2)." };
  if (!(Rp >= 0)) return { error: "Rp must be non-negative." };
  if (!(Ra >= 0)) return { error: "Ra must be non-negative." };
  if (!Number.isFinite(E_z) || !(E_z > 0)) return { error: "Air-distribution effectiveness must be positive." };

  const Vbz_cfm = Rp * Pz + Ra * Az;
  const Voz_cfm = Vbz_cfm / E_z;
  const cfm_per_person = Pz > 0 ? Voz_cfm / Pz : null;
  const cfm_per_ft2 = Az > 0 ? Voz_cfm / Az : null;

  const warnings = [];
  if (E_z < 0.5 || E_z > 1.2) {
    warnings.push("Zone air-distribution effectiveness " + E_z.toFixed(2) + " is outside the ASHRAE 62.1 Table 6-2 typical range of 0.5 to 1.2; verify against the adopted edition.");
  }
  warnings.push("Rp and Ra are user-supplied. ASHRAE 62.1 Table 6-1 governs the per-occupancy values for the AHJ-adopted edition. The tile does not bundle the table.");

  return {
    Vbz_cfm,
    Voz_cfm,
    cfm_per_person,
    cfm_per_ft2,
    Rp_cfm_per_person: Rp,
    Ra_cfm_per_ft2: Ra,
    Ez: E_z,
    warnings,
  };
}

export const outdoorAirVentilationExample = {
  // 25-person open office, 2500 ft^2, Rp=5, Ra=0.06, ceiling supply -> E_z=1.0.
  // Vbz = 5*25 + 0.06*2500 = 125 + 150 = 275 cfm.
  inputs: { Rp_cfm_per_person: 5, Ra_cfm_per_ft2: 0.06, people: 25, floor_area_ft2: 2500, Ez: 1.0 },
};

import { renderLimitationBanner as _v9oa_banner, getLimitationCopy as _v9oa_copy } from "./limitation-banner.js";

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderOutdoorAirVentilation(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per ASHRAE 62.1-2022 §6.2.2.1 (single-zone breathing-zone procedure). Rp and Ra values per Table 6-1 of the AHJ-adopted edition; the tile does not bundle the table. AHJ governs adopted edition. Free at ashrae.org for TOC.";
  _v9oa_banner(inputRegion, _v9oa_copy("outdoor-air-ventilation"));

  const preset = makeSelect("Occupancy preset (placeholders only; confirm against edition)", "oav-preset",
    Object.keys(OA_OCCUPANCY_PRESETS).map((k) => ({ value: k, label: OA_OCCUPANCY_PRESETS[k].label })),
  );
  const rp = makeNumber("Rp (cfm per person)", "oav-rp", { step: "any", min: "0" });
  const ra = makeNumber("Ra (cfm per ft²)", "oav-ra", { step: "any", min: "0" });
  const ppl = makeNumber("People (Pz)", "oav-people", { step: "1", min: "0" });
  const area = makeNumber("Floor area (ft²; Az)", "oav-area", { step: "any", min: "0" });
  const ez = makeNumber("Air-distribution effectiveness (E_z; default 1.0)", "oav-ez", { step: "any", min: "0", value: "1.0" });
  ez.input.value = "1.0";
  for (const f of [preset, rp, ra, ppl, area, ez]) inputRegion.appendChild(f.wrap);

  // Picking a preset fills Rp/Ra. User can override afterward.
  preset.select.addEventListener("change", () => {
    const p = OA_OCCUPANCY_PRESETS[preset.select.value];
    if (p && preset.select.value !== "custom") {
      rp.input.value = String(p.Rp);
      ra.input.value = String(p.Ra);
      update();
    }
  });

  attachExampleButton(inputRegion, () => {
    preset.select.value = "office"; rp.input.value = "5"; ra.input.value = "0.06";
    ppl.input.value = "25"; area.input.value = "2500"; ez.input.value = "1.0"; update();
  });

  const oVbz = makeOutputLine(outputRegion, "Vbz breathing-zone outdoor air (cfm)", "oav-out-vbz");
  const oVoz = makeOutputLine(outputRegion, "Voz zone outdoor airflow (cfm)", "oav-out-voz");
  const oPP = makeOutputLine(outputRegion, "Per-person (cfm/person)", "oav-out-pp");
  const oPF = makeOutputLine(outputRegion, "Per area (cfm/ft²)", "oav-out-pf");
  const oW = makeOutputLine(outputRegion, "Notes", "oav-out-w");

  function readNum(input) {
    if (input.value === "") return null;
    const n = Number(input.value);
    return Number.isFinite(n) ? n : null;
  }
  const update = debounce(() => {
    const r = computeOutdoorAirVentilation({
      Rp_cfm_per_person: readNum(rp.input),
      Ra_cfm_per_ft2: readNum(ra.input),
      people: readNum(ppl.input),
      floor_area_ft2: readNum(area.input),
      Ez: ez.input.value === "" ? undefined : Number(ez.input.value),
    }); stepsFor(outputRegion, inputRegion, ["Rp_cfm_per_person", "Ra_cfm_per_ft2", "people", "floor_area_ft2", "Ez"], r);
    if (r.error) {
      oVbz.textContent = r.error; oVoz.textContent = ""; oPP.textContent = ""; oPF.textContent = ""; oW.textContent = "";
      return;
    }
    oVbz.textContent = fmt(r.Vbz_cfm, 1) + " cfm";
    oVoz.textContent = fmt(r.Voz_cfm, 1) + " cfm";
    oPP.textContent = fmt(r.cfm_per_person, 2) + " cfm/person";
    oPF.textContent = fmt(r.cfm_per_ft2, 3) + " cfm/ft^2";
    oW.textContent = r.warnings.join(" ");
  }, DEBOUNCE_MS);
  for (const f of [rp.input, ra.input, ppl.input, area.input, ez.input]) f.addEventListener("input", update);
}

HVAC_RENDERERS["outdoor-air-ventilation"] = renderOutdoorAirVentilation;

// v9 §B.3 commercial kitchen hood exhaust (Type I and Type II).
// IMC 2027 §507.2.10.1-507.2.10.3 (Type I) and §507.3.4.1-507.3.4.2 (Type II), which were
// §507.5.1-507.5.5 in IMC 2021 with the same rates: cfm-per-linear-foot multipliers by hood
// type and cooking-appliance duty. The numeric multipliers are formula
// coefficients per v9 §B.3 discipline; cited by name, not as a code-
// table reproduction. AHJ governs final equipment selection.
export const HOOD_DUTY_MULTIPLIERS_CFM_PER_FT = {
  // Type I (grease) hood-type x duty table. null = duty not allowed
  // for that hood type per IMC 507.5.1-507.5.4 (operator must reselect duty
  // or hood type).
  "wall-canopy":      { light: 200, medium: 300, heavy: 400, "extra-heavy": 550 },
  "single-island":    { light: 400, medium: 500, heavy: 600, "extra-heavy": 700 },
  "double-island":    { light: 250, medium: 300, heavy: 400, "extra-heavy": 550 },
  "backshelf":        { light: 250, medium: 300, heavy: 400, "extra-heavy": null },
  "proximity":        { light: 250, medium: 300, heavy: 400, "extra-heavy": null },
  "pass-over":        { light: 250, medium: 300, heavy: 400, "extra-heavy": null },
  // IMC 507.5.2-507.5.4 Eyebrow row: 250 cfm/ft for light and medium duty, not allowed for heavy and
  // extra-heavy. ("proximity" is not an IMC row; it carries the backshelf/pass-over values.)
  "eyebrow":          { light: 250, medium: 250, heavy: null, "extra-heavy": null },
};

// IMC 2027 507.3.4.2 (507.5.5 in 2021) sets 100 cfm per linear foot for Type II hoods over
// dishwashing appliances. A Type II hood over light-duty cooking appliances or food service
// preparation takes the light-duty row by hood type (IMC 2027 507.3.4.1; 507.5.4 in 2021, which
// applied to any hood over light-duty appliances). Until 2026-10-17 the tile said the code set
// no rate for those hoods and gave 100 cfm/ft, half the 200 cfm/ft a wall canopy needs.
export const TYPE_II_HOOD_CFM_PER_FT = 100;

// dims: in { hood_type: dimensionless, hood_class: dimensionless, duty: dimensionless, type_ii_use: dimensionless, length_ft: L, width_ft: L, duct_velocity_fpm: L T^-1 } out: { Q_exhaust_cfm: L^3 T^-1, makeup_cfm: L^3 T^-1, duct_area_in2: L^2, cfm_per_ft: L^2 T^-1, grease_duct_slope_in_per_ft: dimensionless }
export function computeHoodExhaust({
  hood_type = "wall-canopy",
  hood_class = "I",
  duty = "medium",
  type_ii_use = "dishwashing",
  length_ft = 0,
  width_ft = 0,
  duct_velocity_fpm = 1500,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const L = Number(length_ft) || 0;
  const W = Number(width_ft) || 0;
  // A typed 0 was quietly read as the default until 2026-11-15.
  if (duct_velocity_fpm != null && duct_velocity_fpm !== "" && !(Number(duct_velocity_fpm) > 0)) return { error: "Duct velocity must be above 0 fpm (1,500 default)." };
  const Vd = Number(duct_velocity_fpm) || 1500;
  if (L <= 0) return { error: "Hood length must be positive (ft)." };
  if (hood_class !== "I" && hood_class !== "II") return { error: "Hood class must be 'I' (grease) or 'II' (vapor)." };

  const warnings = [];
  if (L < 4) warnings.push("Hood length below 4 ft is unusual; verify against the appliance footprint and IMC 2027 507.2.10 / 507.3.4.");
  if (L > 16) warnings.push("Hood length above 16 ft is unusual; long hoods often split into multiple sections - verify the duty selection.");

  let Q_cfm = 0;
  let cfm_per_ft = 0;
  if (hood_class === "II" && type_ii_use !== "dishwashing" && type_ii_use !== "light-duty") return { error: "Type II use must be 'dishwashing' or 'light-duty'." };
  if (hood_class === "II" && type_ii_use === "dishwashing") {
    // Type II over dishwashers is 100 cfm per foot of length (507.3.4.2); width does not enter.
    cfm_per_ft = TYPE_II_HOOD_CFM_PER_FT;
    Q_cfm = cfm_per_ft * L;
    warnings.push("Type II over dishwashing appliances: 100 cfm/ft (IMC 2027 507.3.4.2, 507.5.5 in 2021). A Type II hood over light-duty cooking (ovens, steamers, kettles) or food preparation takes the light-duty rate by hood type instead. Greasy effluent requires a Type I hood.");
  } else if (hood_class === "II") {
    const row = HOOD_DUTY_MULTIPLIERS_CFM_PER_FT[hood_type];
    if (!row) return { error: "Unknown hood type '" + hood_type + "'." };
    const sides = hood_type === "double-island" ? 2 : 1;
    cfm_per_ft = row.light * sides;
    Q_cfm = cfm_per_ft * L;
    warnings.push("Type II over light-duty cooking or food preparation: the light-duty rate for the hood type (IMC 2027 507.3.4.1, 507.5.4 in 2021). Greasy effluent requires a Type I hood.");
  } else {
    const row = HOOD_DUTY_MULTIPLIERS_CFM_PER_FT[hood_type];
    if (!row) return { error: "Unknown Type I hood type '" + hood_type + "'." };
    const m = row[duty];
    if (m == null) return { error: "Duty '" + duty + "' is not permitted with hood type '" + hood_type + "' per IMC 2027 507.2.10 (507.5 in 2021)." };
    // IMC 507.2.10 (507.5 in 2021) lists the double island canopy rate PER SIDE: both long faces are open, so the
    // hood exhausts twice the tabulated cfm/ft. Until 2026-10-10 it read the same as a wall canopy.
    const sides = hood_type === "double-island" ? 2 : 1;
    cfm_per_ft = m * sides;
    Q_cfm = m * sides * L;
  }

  // Makeup air per IMC 508: typically 80 percent of exhaust as a
  // balance-check rule of thumb; AHJ governs final balance.
  const makeup_cfm = 0.80 * Q_cfm;

  // Duct sizing: duct area (in^2) = Q_cfm / duct_velocity_fpm * 144.
  // Recommended Type I velocity range per IMC 506 / NFPA 96: 500 - 2000 fpm.
  const duct_area_in2 = Vd > 0 ? (Q_cfm / Vd) * 144 : 0;
  if (hood_class === "I" && (Vd < 500 || Vd > 2000)) {
    warnings.push("Type I duct velocity outside 500-2000 fpm range; NFPA 96 §8.2.1.1 governs minimum velocity to keep grease suspended.");
  }

  return {
    Q_exhaust_cfm: Q_cfm,
    cfm_per_ft,
    makeup_cfm,
    duct_area_in2,
    grease_duct_slope_in_per_ft: hood_class === "I" ? 0.25 : 0,
    warnings,
  };
}

export const hoodExhaustExample = {
  // Spec-v9 §B.3 worked example: 8 ft wall-canopy heavy-duty hood ->
  // 400 cfm/ft * 8 = 3200 cfm exhaust, 2560 cfm makeup.
  inputs: { hood_type: "wall-canopy", hood_class: "I", duty: "heavy", length_ft: 8, duct_velocity_fpm: 1500 },
};

function renderHoodExhaust(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per IMC 2027 §507.2.10.1-507.2.10.3 (Type I grease hoods; medium, heavy and extra-heavy duty) and §507.3.4.1-507.3.4.2 (Type II hoods: light-duty cooking and food preparation by hood type, dishwashing 100 cfm/ft) [§507.5.1-507.5.5 in IMC 2021; rates unchanged]. Duty multipliers (200 / 300 / 400 / 550 cfm/ft for wall-canopy) are formula coefficients per the published IMC. NFPA 96-2024 governs grease-handling exhaust system design. Makeup air per IMC 508. AHJ governs final equipment selection. Free at codes.iccsafe.org for IMC TOC and at nfpa.org/freeaccess for NFPA 96 TOC.";

  const cls = makeSelect("Hood class", "he-class", [
    { value: "I", label: "Type I (grease, hot)" },
    { value: "II", label: "Type II (vapor only)" },
  ]);
  const use2 = makeSelect("Type II hood serves (Type II only)", "he-use2", [
    { value: "dishwashing", label: "Dishwashing appliances (100 cfm/ft)" },
    { value: "light-duty", label: "Light-duty cooking or food preparation (light-duty rate by hood type)" },
  ]);
  const ht = makeSelect("Hood type (Type I; Type II light-duty)", "he-ht", [
    { value: "wall-canopy", label: "Wall-canopy" },
    { value: "single-island", label: "Single-island canopy" },
    { value: "double-island", label: "Double-island canopy" },
    { value: "backshelf", label: "Backshelf" },
    { value: "proximity", label: "Proximity (backshelf/pass-over values)" },
    { value: "pass-over", label: "Pass-over" },
    { value: "eyebrow", label: "Eyebrow (light / medium duty only)" },
  ]);
  const duty = makeSelect("Cooking-appliance duty", "he-duty", [
    { value: "light", label: "Light (steam, oven)" },
    { value: "medium", label: "Medium (range, fryer)" },
    { value: "heavy", label: "Heavy (charbroiler, wok)" },
    { value: "extra-heavy", label: "Extra-heavy (solid-fuel, mesquite)" },
  ]);
  const len = makeNumber("Hood length (ft)", "he-len", { step: "any", min: "0" });
  const wid = makeNumber("Hood width (ft; for the record only: both hood types size by length)", "he-wid", { step: "any", min: "0" });
  const vel = makeNumber("Duct velocity (fpm; default 1500)", "he-vel", { step: "any", min: "0", value: "1500" });
  vel.input.value = "1500";
  for (const f of [cls, use2, ht, duty, len, wid, vel]) inputRegion.appendChild(f.wrap);

  attachExampleButton(inputRegion, () => {
    cls.select.value = "I"; use2.select.value = "dishwashing"; ht.select.value = "wall-canopy"; duty.select.value = "heavy";
    len.input.value = "8"; vel.input.value = "1500"; wid.input.value = ""; update();
  });

  const oQ = makeOutputLine(outputRegion, "Exhaust airflow Q (cfm)", "he-out-q");
  const oC = makeOutputLine(outputRegion, "Multiplier (cfm/ft of length)", "he-out-c");
  const oM = makeOutputLine(outputRegion, "Makeup air (cfm; 80%)", "he-out-m");
  const oA = makeOutputLine(outputRegion, "Duct area (in²; at chosen velocity)", "he-out-a");
  const oS = makeOutputLine(outputRegion, "Grease-duct slope reminder", "he-out-s");
  const oW = makeOutputLine(outputRegion, "Notes", "he-out-w");

  function readNum(input) {
    if (input.value === "") return null;
    const n = Number(input.value);
    return Number.isFinite(n) ? n : null;
  }
  const update = debounce(() => {
    const r = computeHoodExhaust({
      hood_class: cls.select.value,
      hood_type: ht.select.value,
      duty: duty.select.value,
      type_ii_use: use2.select.value,
      length_ft: readNum(len.input),
      width_ft: readNum(wid.input),
      duct_velocity_fpm: readNum(vel.input),
    }); stepsFor(outputRegion, inputRegion, ["hood_class", "type_ii_use", "hood_type", "duty", "length_ft", "width_ft", "duct_velocity_fpm"], r);
    if (r.error) {
      oQ.textContent = r.error; oC.textContent = ""; oM.textContent = ""; oA.textContent = ""; oS.textContent = ""; oW.textContent = "";
      return;
    }
    oQ.textContent = fmt(r.Q_exhaust_cfm, 0) + " cfm";
    oC.textContent = fmt(r.cfm_per_ft, 0) + " cfm/ft";
    oM.textContent = fmt(r.makeup_cfm, 0) + " cfm";
    oA.textContent = fmt(r.duct_area_in2, 1) + " in^2";
    oS.textContent = r.grease_duct_slope_in_per_ft > 0 ? (fmt(r.grease_duct_slope_in_per_ft, 2) + " in/ft (per IMC 506.3.7)") : "N/A (Type II)";
    oW.textContent = r.warnings.join(" ");
  }, DEBOUNCE_MS);
  for (const el of [cls.select, use2.select, ht.select, duty.select, len.input, wid.input, vel.input]) el.addEventListener("input", update);
  for (const el of [cls.select, use2.select, ht.select, duty.select]) el.addEventListener("change", update);
}

HVAC_RENDERERS["hood-exhaust"] = renderHoodExhaust;

// v9 §B.1 sensible heat ratio and latent load split.
// Field-measurement tile: given the total cooling capacity (or measured
// total Q), return-air dry-bulb / wet-bulb, supply-air dry-bulb, and
// register CFM, compute the sensible / latent split, SHR, and supply
// humidity ratio. Altitude correction applied via the standard
// atmosphere density ratio. ASHRAE Fundamentals 2021 Ch. 1 / Ch. 18.

// Saturation vapor pressure at temperature T (C), in kPa. ASHRAE
// Fundamentals 2021 Ch. 1 equation 6 (Hyland-Wexler simplified;
// Magnus-Tetens form is adequate for the SHR tile's 32-120 F range).
function _v9_satPressure_kPa(T_C) {
  // Magnus form: e_s = 0.61094 * exp(17.625 * T / (T + 243.04)).
  return 0.61094 * Math.exp((17.625 * T_C) / (T_C + 243.04));
}

// Humidity ratio (lb water / lb dry air) from dry-bulb and wet-bulb (F)
// at total pressure P (kPa). ASHRAE Fundamentals 2021 Ch. 1 §35-37.
function _v9_humidityRatio({ T_db_F, T_wb_F, P_kPa }) {
  const T_db_C = (T_db_F - 32) * 5 / 9;
  const T_wb_C = (T_wb_F - 32) * 5 / 9;
  if (T_wb_F > T_db_F + 1e-9) return null;
  const e_s_wb = _v9_satPressure_kPa(T_wb_C);
  const W_s_wb = 0.621945 * e_s_wb / (P_kPa - e_s_wb);
  // ASHRAE Fund Ch. 1 eq. 35: W = ((2501 - 2.326*T_wb_C)*W_s_wb - 1.006*(T_db_C - T_wb_C))
  //                               / (2501 + 1.86*T_db_C - 4.186*T_wb_C)
  const num = (2501 - 2.326 * T_wb_C) * W_s_wb - 1.006 * (T_db_C - T_wb_C);
  const den = 2501 + 1.86 * T_db_C - 4.186 * T_wb_C;
  return num / den;
}

// Standard-atmosphere pressure (kPa) at altitude z (ft). ASHRAE Fund
// Ch. 1 eq. 3. Sea-level P0 = 101.325 kPa.
function _v9_pressureAtAltitude_kPa(z_ft) {
  const z_m = z_ft * 0.3048;
  return 101.325 * Math.pow(1 - 2.25577e-5 * z_m, 5.2559);
}

// dims: in { total_capacity_btu_hr: M L^2 T^-3, return_db_F: T, return_wb_F: T, supply_db_F: T, cfm: L^3 T^-1, altitude_ft: L } out: { Q_sensible_btu_hr: M L^2 T^-3, Q_latent_btu_hr: M L^2 T^-3, SHR: dimensionless, W_ra_gpp: dimensionless, W_sa_gpp: dimensionless, rho_ratio: dimensionless }
export function computeSHRLatent({
  total_capacity_btu_hr = 0,
  return_db_F = 75,
  return_wb_F = 63,
  supply_db_F = 55,
  cfm = 0,
  altitude_ft = 0,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank field as null, and Number(null) is 0 F.
  if ([return_db_F, return_wb_F, supply_db_F].some((x) => x === null || x === "")) return { error: "Enter the return dry-bulb, return wet-bulb and supply dry-bulb (F)." };
  const Q_tot = Number(total_capacity_btu_hr) || 0;
  const T_ra = Number(return_db_F);
  const T_wb_ra = Number(return_wb_F);
  const T_sa = Number(supply_db_F);
  const CFM = Number(cfm) || 0;
  const z = Number(altitude_ft) || 0;
  if (Q_tot <= 0) return { error: "Total cooling capacity must be positive (Btu/hr)." };
  if (CFM <= 0) return { error: "Register CFM must be positive." };
  if (!Number.isFinite(T_ra) || !Number.isFinite(T_wb_ra) || !Number.isFinite(T_sa)) return { error: "Temperatures must be numeric (F)." };
  if (T_wb_ra > T_ra + 1e-9) return { error: "Wet-bulb cannot exceed dry-bulb at the same point." };
  if (T_sa >= T_ra) return { error: "Supply dry-bulb must be below return dry-bulb for a cooling tile." };

  const warnings = [];
  if (z < 0 || z > 12000) warnings.push("Altitude " + z + " ft is outside the standard-atmosphere correction's typical range (0 - 12,000 ft); verify against an ASHRAE psychrometric chart at the operating altitude.");

  const P_kPa = _v9_pressureAtAltitude_kPa(z);
  const P_sea_kPa = 101.325;
  const rho_ratio = P_kPa / P_sea_kPa; // dry-air density ratio at constant T.

  const Q_s = 1.08 * CFM * (T_ra - T_sa) * rho_ratio;
  if (Q_s > Q_tot) warnings.push("Computed sensible (" + Q_s.toFixed(0) + " Btu/hr) exceeds reported total (" + Q_tot.toFixed(0) + " Btu/hr); the measurement or capacity value is inconsistent. Verify CFM, supply temperature, or rated capacity.");
  const Q_l = Math.max(0, Q_tot - Q_s);
  const SHR = Q_s / Q_tot;

  // Return-air humidity ratio from T_db_ra / T_wb_ra at altitude P.
  const W_ra = _v9_humidityRatio({ T_db_F: T_ra, T_wb_F: T_wb_ra, P_kPa });
  // Latent removed in lb/lb = Q_l / (1076 Btu/lb water * CFM * rho_air_sea * 60 min/hr * rho_ratio).
  // Equivalent shorthand: Q_l = 4840 * CFM * dW * rho_ratio  =>  dW = Q_l / (4840 * CFM * rho_ratio).
  const dW_lb_lb = Q_l / (4840 * CFM * rho_ratio);
  const W_sa_lb_lb = Math.max(0, W_ra - dW_lb_lb);
  const W_ra_gpp = W_ra * 7000;
  const W_sa_gpp = W_sa_lb_lb * 7000;

  let band = "typical residential cooling (0.65 - 0.80)";
  if (SHR < 0.55) band = "very high latent (SHR < 0.55) - dehumidification-dominant";
  else if (SHR < 0.65) band = "high-latent climate or humid-day operation (0.55 - 0.65)";
  else if (SHR > 0.80) band = "low-latent / dry-climate operation (SHR > 0.80)";

  return {
    Q_sensible_btu_hr: Q_s,
    Q_latent_btu_hr: Q_l,
    SHR,
    W_ra_gpp,
    W_sa_gpp,
    rho_ratio,
    band,
    warnings,
  };
}

export const shrLatentExample = {
  // ASHRAE Fundamentals Ch. 18 worked-example pattern: residential
  // 36,000 Btu/hr cooling, 75 F / 63 F return air, 55 F supply, 1200
  // CFM, sea level. Q_s = 1.08 * 1200 * (75-55) * 1.0 = 25,920 Btu/hr.
  // Q_l = 36,000 - 25,920 = 10,080 Btu/hr. SHR = 0.72.
  inputs: { total_capacity_btu_hr: 36000, return_db_F: 75, return_wb_F: 63, supply_db_F: 55, cfm: 1200, altitude_ft: 0 },
};

function renderSHRLatent(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per ASHRAE Fundamentals 2021 Chapter 1 (psychrometrics) and Chapter 18 (nonresidential cooling and heating load calculations). Sea-level coefficients (1.08 sensible, 4840 latent) per ASHRAE Handbook; altitude correction via the standard atmosphere density ratio. Field measurement is the verdict; the rated total capacity is one input among several. Free at ashrae.org for TOC; full handbook is licensed.";

  const qt = makeNumber("Total cooling capacity (Btu/hr; nameplate or measured)", "shr-qt", { step: "any", min: "0" });
  const tra = makeNumber("Return-air dry-bulb (°F)", "shr-tra", { step: "any", value: "75" });
  tra.input.value = "75";
  const twb = makeNumber("Return-air wet-bulb (°F)", "shr-twb", { step: "any", value: "63" });
  twb.input.value = "63";
  const tsa = makeNumber("Supply-air dry-bulb (°F)", "shr-tsa", { step: "any", value: "55" });
  tsa.input.value = "55";
  const cfm = makeNumber("Register CFM", "shr-cfm", { step: "any", min: "0" });
  const alt = makeNumber("Altitude (ft; default 0)", "shr-alt", { step: "any", value: "0" });
  alt.input.value = "0";
  for (const f of [qt, tra, twb, tsa, cfm, alt]) inputRegion.appendChild(f.wrap);

  attachExampleButton(inputRegion, () => {
    qt.input.value = "36000"; tra.input.value = "75"; twb.input.value = "63";
    tsa.input.value = "55"; cfm.input.value = "1200"; alt.input.value = "0"; update();
  });

  const oQs = makeOutputLine(outputRegion, "Sensible cooling (Btu/hr)", "shr-out-qs");
  const oQl = makeOutputLine(outputRegion, "Latent cooling (Btu/hr)", "shr-out-ql");
  const oSHR = makeOutputLine(outputRegion, "Sensible heat ratio (SHR)", "shr-out-shr");
  const oWra = makeOutputLine(outputRegion, "Return-air humidity ratio (grains/lb)", "shr-out-wra");
  const oWsa = makeOutputLine(outputRegion, "Supply-air humidity ratio (grains/lb)", "shr-out-wsa");
  const oRho = makeOutputLine(outputRegion, "Altitude density ratio (rho / rho_sea)", "shr-out-rho");
  const oB = makeOutputLine(outputRegion, "Band", "shr-out-b");
  const oW = makeOutputLine(outputRegion, "Notes", "shr-out-w");

  function readNum(input) {
    if (input.value === "") return null;
    const n = Number(input.value);
    return Number.isFinite(n) ? n : null;
  }
  const update = debounce(() => {
    const r = computeSHRLatent({
      total_capacity_btu_hr: readNum(qt.input),
      return_db_F: readNum(tra.input),
      return_wb_F: readNum(twb.input),
      supply_db_F: readNum(tsa.input),
      cfm: readNum(cfm.input),
      altitude_ft: readNum(alt.input),
    }); stepsFor(outputRegion, inputRegion, ["total_capacity_btu_hr", "return_db_F", "return_wb_F", "supply_db_F", "cfm", "altitude_ft"], r);
    if (r.error) {
      oQs.textContent = r.error;
      oQl.textContent = ""; oSHR.textContent = ""; oWra.textContent = ""; oWsa.textContent = "";
      oRho.textContent = ""; oB.textContent = ""; oW.textContent = "";
      return;
    }
    oQs.textContent = fmt(r.Q_sensible_btu_hr, 0) + " Btu/hr";
    oQl.textContent = fmt(r.Q_latent_btu_hr, 0) + " Btu/hr";
    oSHR.textContent = fmt(r.SHR, 3);
    oWra.textContent = fmt(r.W_ra_gpp, 1) + " gr/lb";
    oWsa.textContent = fmt(r.W_sa_gpp, 1) + " gr/lb";
    oRho.textContent = fmt(r.rho_ratio, 3);
    oB.textContent = r.band;
    oW.textContent = r.warnings.join(" ");
  }, DEBOUNCE_MS);
  for (const el of [qt.input, tra.input, twb.input, tsa.input, cfm.input, alt.input]) el.addEventListener("input", update);
}

HVAC_RENDERERS["shr-latent"] = renderSHRLatent;

// ===========================================================================
// spec-v20 Phase C - three new HVAC tiles (v18/v21 tile contract).
// ===========================================================================

// --- v20 C.1: Air-side economizer free-cooling hours (`economizer-savings-hours`) ---
// Q_sens = 1.08 * CFM * dT; ton-hours = Q_sens * hours / 12,000.
// dims: in { cfm: L^3*T^-1, delta_t_f: T, hours: T } out: { q_sens_btuh: M*L^2*T^-3, ton_hours: dimensionless, tons: M L^2 T^-3 }
export function computeEconomizerSavingsHours({ cfm = 0, delta_t_f = 0, hours = 0 } = {}) {
  const CFM = Number(cfm) || 0;
  const dT = Number(delta_t_f) || 0;
  const hrs = Number(hours) || 0;
  if (!(CFM > 0 && Number.isFinite(CFM))) return { error: "Supply airflow must be positive (CFM)." };
  if (!Number.isFinite(dT)) return { error: "Mix-to-supply delta-T must be finite (F)." };
  if (!Number.isFinite(hrs) || hrs < 0) return { error: "Economizer-eligible hours must be non-negative." };
  if (hrs > 8760) return { error: "Hours cannot exceed 8760 (one year)." };
  if (dT <= 0) {
    return { q_sens_btuh: 0, ton_hours: 0, no_cooling: true, note: "Mix-to-supply delta-T is not positive - no free cooling available." };
  }
  const qSens = 1.08 * CFM * dT;
  const tonHours = qSens * hrs / 12000;
  return {
    q_sens_btuh: Number.isFinite(qSens) ? qSens : null,
    tons: Number.isFinite(qSens) ? qSens / 12000 : null,
    ton_hours: Number.isFinite(tonHours) ? tonHours : null,
    no_cooling: false,
    note: "Sensible free-cooling capacity at the mix-to-supply delta-T. The 1.08 factor is sea-level standard air (air-density-correction gives the corrected factor at altitude). ASHRAE 90.1 economizer changeover governs eligibility.",
  };
}
export const economizerSavingsHoursExample = { inputs: { cfm: 4000, delta_t_f: 20, hours: 1500 } };

function renderEconomizerSavingsHours(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: ASHRAE sensible-heat relation Q = 1.08 * CFM * dT (public); air-side economizer changeover per ASHRAE Standard 90.1, by name. Estimate; design conditions govern. The 1.08 factor is sea-level standard air. ASHRAE 90.1 free read-only at ashrae.org.";
  const cfm = makeNumber("Supply airflow (CFM)", "esh-cfm", { step: "any", min: "0" });
  const dt = makeNumber("Mix-to-supply delta-T (°F)", "esh-dt", { step: "any" });
  const hrs = makeNumber("Economizer-eligible hours (hr)", "esh-hrs", { step: "any", min: "0", max: "8760" });
  for (const f of [cfm, dt, hrs]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cfm.input.value = "4000"; dt.input.value = "20"; hrs.input.value = "1500"; update(); });
  const oQ = makeOutputLine(outputRegion, "Sensible free-cooling capacity", "esh-out-q");
  const oTH = makeOutputLine(outputRegion, "Ton-hours offset (annual)", "esh-out-th");
  const oNote = makeOutputLine(outputRegion, "Note", "esh-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeEconomizerSavingsHours({ cfm: readNum(cfm.input), delta_t_f: readNum(dt.input), hours: readNum(hrs.input) }); stepsFor(outputRegion, inputRegion, ["cfm", "delta_t_f", "hours"], r);
    if (r.error) { oQ.textContent = r.error; oTH.textContent = ""; oNote.textContent = ""; return; }
    oQ.textContent = fmt(r.q_sens_btuh, 0) + " BTU/hr (" + fmt(r.tons, 2) + " tons)";
    oTH.textContent = fmt(r.ton_hours, 0) + " ton-hours";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [cfm.input, dt.input, hrs.input]) f.addEventListener("input", update);
}
HVAC_RENDERERS["economizer-savings-hours"] = renderEconomizerSavingsHours;

// --- v20 C.2: Insulated pipe heat loss, radial (`pipe-heat-loss-radial`) ---
// Q/L = 2*pi*k'*(T_hot - T_amb) / ln(r2/r1), k' = k_inF/12 in BTU/(hr.ft.F). Optional outer film added
// 2026-10-09 (the note said the film was ignored): with h > 0 the resistances add,
// Q/L = (T_hot - T_amb) / (ln(r2/r1)/(2 pi k') + 1/(2 pi r2 h)), and the jacket runs at T_amb + (Q/L)/(2 pi r2 h).
// Computed film added 2026-10-09: film_mode "computed" takes h from bare-pipe-heat-loss (natural convection,
// radiation at the jacket emissivity, optional wind) at the jacket OD, iterated with the jacket temperature it sets.
// dims: in { od_in: L, thickness_in: L, k_value: dimensionless, hot_f: T, amb_f: T, length_ft: L, film_coeff_btu_hr_ft2_f: M T^-3, film_mode: dimensionless, jacket_emissivity: dimensionless, wind_mph: L T^-1 } out: { q_per_ft_btuh: M*L*T^-3, q_total_btuh: M*L^2*T^-3, surface_temp_f: T, film_used_btu_hr_ft2_f: M T^-3 }
export function computePipeHeatLossRadial({ od_in = 0, thickness_in = 0, k_value = 0, hot_f = 0, amb_f = 0, length_ft = 1, film_coeff_btu_hr_ft2_f = 0, film_mode = "entered", jacket_emissivity = 0.9, wind_mph = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const od = Number(od_in) || 0;
  const th = Number(thickness_in) || 0;
  const k = Number(k_value) || 0;
  const hot = Number(hot_f), amb = Number(amb_f);
  const L = Number(length_ft) || 0;
  if (!(od > 0 && Number.isFinite(od))) return { error: "Pipe outer diameter must be positive (in)." };
  if (!(th > 0 && Number.isFinite(th))) return { error: "Insulation thickness must be positive (in); the flat-wall form understates a small pipe." };
  if (!(k > 0 && Number.isFinite(k))) return { error: "Insulation k-value must be positive (BTU-in/hr-ft2-F)." };
  if (!Number.isFinite(hot) || !Number.isFinite(amb)) return { error: "Temperatures must be finite (F)." };
  if (!(L > 0 && Number.isFinite(L))) return { error: "Pipe length must be positive (ft)." };
  let h = Number(film_coeff_btu_hr_ft2_f) || 0;
  if (h < 0) return { error: "Outer film coefficient cannot be negative (BTU/hr-sq ft-F; blank for conduction only)." };
  if (!Number.isFinite(h)) return { error: "Outer film coefficient must be a finite number (BTU/hr-sq ft-F)." };
  if (film_mode !== "entered" && film_mode !== "computed") return { error: "The film coefficient must be entered or computed." };
  const computedFilm = film_mode === "computed";
  const eps = Number(jacket_emissivity), wind = Number(wind_mph) || 0;
  if (computedFilm && !(eps > 0 && eps <= 1)) return { error: "Jacket emissivity must be above 0 and at most 1 (0.9 painted or PVC, 0.1 bright aluminum)." };
  if (wind < 0) return { error: "Wind speed cannot be negative (mph)." };
  if (amb >= hot) {
    return { q_per_ft_btuh: 0, q_total_btuh: 0, note: "Ambient is at or above the surface temperature - no outward heat loss." };
  }
  const r1 = od / 2; // inches
  const r2 = r1 + th;
  const kFt = k / 12; // BTU/(hr.ft.F)
  const rIns = Math.log(r2 / r1) / (2 * Math.PI * kFt); // hr-ft-F/BTU per ft of pipe
  if (computedFilm) {
    // h depends on the jacket temperature it sets: start near ambient and repeat (damped) until it settles.
    let ts = amb + 0.1 * (hot - amb);
    for (let i = 0; i < 200; i++) {
      const bp = computeBarePipeHeatLoss({ od_in: 2 * r2, surface_f: ts, amb_f: amb, emissivity: eps, wind_mph: wind });
      if (bp.error) return { error: "Computed film: " + bp.error };
      h = bp.conv_coefficient + bp.rad_coefficient;
      const rF = 1 / (2 * Math.PI * (r2 / 12) * h);
      const next = amb + (hot - amb) * rF / (rIns + rF);
      const settled = Math.abs(next - ts) < 1e-9;
      ts = 0.5 * ts + 0.5 * next;
      if (settled) break;
    }
  }
  const rFilm = h > 0 ? 1 / (2 * Math.PI * (r2 / 12) * h) : 0;
  const qPerFt = (hot - amb) / (rIns + rFilm);
  const qTotal = qPerFt * L;
  const surfaceTemp = h > 0 ? amb + qPerFt * rFilm : hot - qPerFt * rIns; // with no film the jacket is taken at ambient
  return {
    q_per_ft_btuh: Number.isFinite(qPerFt) ? qPerFt : null,
    q_total_btuh: Number.isFinite(qTotal) ? qTotal : null,
    surface_temp_f: Number.isFinite(surfaceTemp) ? surfaceTemp : null, has_film: h > 0, film_used_btu_hr_ft2_f: h, film_computed: computedFilm,
    note: "Radial (cylindrical) conduction, log-mean form; distinct from the flat-wall insulation tiles. k rises with temperature - the value is at the mean insulation temperature. With no film coefficient the jacket is taken at ambient (conservative: it overstates the loss); enter the outer film coefficient (about 1.5-2.5 BTU/hr-sq ft-F for a painted or canvas jacket in still air, roughly 1.2 for bright aluminum; bare-pipe-heat-loss reports convection plus radiation for a surface) and the film resistance adds in series and the jacket surface temperature is reported; or choose computed and the coefficient comes from that bare-pipe model at the jacket diameter, emissivity and any wind, iterated with the jacket temperature it sets.",
  };
}
export const pipeHeatLossRadialExample = { inputs: { od_in: 2, thickness_in: 1, k_value: 0.25, hot_f: 200, amb_f: 70, length_ft: 1 } };

function renderPipeHeatLossRadial(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Fourier conduction through a cylindrical shell (public heat-transfer formula); insulation k-values per ASHRAE Fundamentals / ASTM C335, by name (user-supplied). Distinct from the flat-wall insulation tiles - this is the radial log-mean form. k is at the mean insulation temperature.";
  const od = makeNumber("Pipe outer diameter (in)", "phlr-od", { step: "any", min: "0" });
  const th = makeNumber("Insulation thickness (in)", "phlr-th", { step: "any", min: "0" });
  const k = makeNumber("Insulation k-value (BTU-in/hr-ft2-F)", "phlr-k", { step: "any", min: "0" });
  const hot = makeNumber("Fluid / surface temperature (°F)", "phlr-hot", { step: "any" });
  const amb = makeNumber("Ambient temperature (°F)", "phlr-amb", { step: "any" });
  const len = makeNumber("Pipe length (ft)", "phlr-len", { step: "any", min: "0" });
  const fm = makeSelect("Outer film coefficient", "phlr-fm", [
    { value: "entered", label: "Entered below (blank for conduction only)" },
    { value: "computed", label: "Computed: natural convection + radiation (+ wind) at the jacket" },
  ]);
  const film = makeNumber("Outer film coefficient (BTU/hr-sq ft-F, blank for conduction only)", "phlr-h", { step: "any", min: "0" });
  const je = makeNumber("Jacket emissivity (computed film; 0.9 painted or PVC, 0.1 aluminum)", "phlr-je", { step: "any", min: "0", max: "1", value: "0.9" });
  je.input.value = "0.9";
  const wind = makeNumber("Wind speed (mph, computed film; 0 for still air)", "phlr-wind", { step: "any", min: "0", value: "0" });
  wind.input.value = "0";
  for (const f of [od, th, k, hot, amb, len, fm, film, je, wind]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { od.input.value = "2"; th.input.value = "1"; k.input.value = "0.25"; hot.input.value = "200"; amb.input.value = "70"; len.input.value = "1"; fm.select.value = "entered"; je.input.value = "0.9"; wind.input.value = "0"; update(); });
  const oPF = makeOutputLine(outputRegion, "Heat loss per linear foot", "phlr-out-pf");
  const oT = makeOutputLine(outputRegion, "Total heat loss", "phlr-out-t");
  const oS = makeOutputLine(outputRegion, "Jacket surface temperature", "phlr-out-s");
  const oNote = makeOutputLine(outputRegion, "Note", "phlr-out-note");
  function readNum(i) { if (i.value === "") return NaN; const n = Number(i.value); return Number.isFinite(n) ? n : NaN; }
  function readUnless(i, blankOk) { return blankOk && i.value === "" ? undefined : readNum(i); }
  // A blank film box means conduction only (its label says so), and the computed-film boxes are unread
  // in entered mode. Until 2026-11-15 each blank was sent as NaN, which the finite guard refuses, so
  // the example and every blank-film entry printed an error.
  const update = debounce(() => {
    const r = computePipeHeatLossRadial({ od_in: readNum(od.input), thickness_in: readNum(th.input), k_value: readNum(k.input), hot_f: readNum(hot.input), amb_f: readNum(amb.input), length_ft: readNum(len.input), film_coeff_btu_hr_ft2_f: readUnless(film.input, true), film_mode: fm.select.value, jacket_emissivity: readUnless(je.input, fm.select.value !== "computed"), wind_mph: readUnless(wind.input, fm.select.value !== "computed") }); stepsFor(outputRegion, inputRegion, ["od_in", "thickness_in", "k_value", "hot_f", "amb_f", "length_ft", "film_coeff_btu_hr_ft2_f", "film_mode", "jacket_emissivity", "wind_mph"], r);
    if (r.error) { oPF.textContent = r.error; oT.textContent = ""; oS.textContent = ""; oNote.textContent = ""; return; }
    oPF.textContent = fmt(r.q_per_ft_btuh, 1) + " BTU/hr-ft";
    oT.textContent = fmt(r.q_total_btuh, 1) + " BTU/hr";
    oS.textContent = r.has_film ? fmt(r.surface_temp_f, 1) + " °F" + (r.film_computed ? " (computed film " + fmt(r.film_used_btu_hr_ft2_f, 2) + " BTU/hr-sq ft-F)" : "") : "enter a film coefficient (taken at ambient without one)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [od.input, th.input, k.input, hot.input, amb.input, len.input, film.input, je.input, wind.input]) f.addEventListener("input", update);
  fm.select.addEventListener("change", update);
}
HVAC_RENDERERS["pipe-heat-loss-radial"] = renderPipeHeatLossRadial;

// --- spec-v1940 C: heat loss from a bare horizontal pipe to still air (convection + radiation) ---
// pipe-heat-loss-radial covers conduction through insulation only. A bare (or jacketed) pipe loses heat
// from its surface by natural convection, Churchill-Chu for a horizontal cylinder,
// Nu = {0.60 + 0.387 Ra^(1/6) / [1 + (0.559/Pr)^(9/16)]^(8/27)}^2, with air properties at the film
// temperature (Sutherland viscosity and conductivity, 1 atm), plus radiation eps sigma (Ts^4 - Ta^4).
// Wind added 2026-10-09: forced convection in cross flow by Churchill-Bernstein (1977),
// Nu = 0.3 + 0.62 Re^(1/2) Pr^(1/3) / [1 + (0.4/Pr)^(2/3)]^(1/4) x [1 + (Re/282000)^(5/8)]^(4/5),
// combined with the natural-convection Nu as (Nu_F^3 + Nu_N^3)^(1/3) (Churchill; Incropera 9.9).
// dims: in { od_in: L, surface_f: T, amb_f: T, emissivity: dimensionless, length_ft: L, wind_mph: L T^-1 } out: { conv_coefficient: M T^-3, rad_coefficient: M T^-3, q_per_ft_btuh: M*L*T^-3, q_total_btuh: M*L^2*T^-3, conv_share: dimensionless, reynolds: dimensionless, forced_nusselt: dimensionless, natural_nusselt: dimensionless, prandtl: dimensionless, rayleigh: dimensionless }
export function computeBarePipeHeatLoss({ od_in = 0, surface_f = null, amb_f = 70, emissivity = 0.8, length_ft = 1, wind_mph = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (surface_f === null || surface_f === undefined || surface_f === "") return { error: "Enter the pipe surface temperature (F)." };
  if (amb_f === null || amb_f === "") return { error: "Enter the surrounding air temperature (F)." };
  const od = Number(od_in) || 0, Ts = Number(surface_f), Ta = Number(amb_f), eps = Number(emissivity), L = Number(length_ft) || 0;
  if (!(od > 0)) return { error: "Pipe outside diameter must be positive (in)." };
  if (!(eps > 0 && eps <= 1)) return { error: "Surface emissivity must be above 0 and at most 1 (0.8 for oxidized steel)." };
  if (!(L > 0)) return { error: "Pipe length must be positive (ft)." };
  const wind = Number(wind_mph) || 0;
  if (wind < 0) return { error: "Wind speed cannot be negative (mph)." };
  const TsK = (Ts - 32) * 5 / 9 + 273.15, TaK = (Ta - 32) * 5 / 9 + 273.15;
  if (!(TsK > 0 && TaK > 0)) return { error: "Temperatures must be above absolute zero (F)." };
  if (Ts === Ta) return { error: "The surface and the air are at the same temperature; there is no heat flow." };
  // Air at the film temperature, 1 atm: Sutherland viscosity and conductivity, ideal-gas density, cp 1,006 J/kg K.
  const Tf = (TsK + TaK) / 2;
  const mu = 1.716e-5 * Math.pow(Tf / 273.15, 1.5) * (273.15 + 110.4) / (Tf + 110.4);
  const kAir = 0.0241 * Math.pow(Tf / 273.15, 1.5) * (273.15 + 194) / (Tf + 194);
  const nu = mu / (101325 / (287.05 * Tf));
  const Pr = 1006 * mu / kAir;
  const Dm = od * 0.0254;
  const Ra = 9.80665 / Tf * Math.abs(TsK - TaK) * Dm ** 3 / (nu * nu / Pr);
  if (!(Ra <= 1e12)) return { error: "Rayleigh number above 1e12 is outside the Churchill-Chu correlation; the pipe is too large or too hot for this screen." };
  const NuN = Math.pow(0.6 + 0.387 * Math.pow(Ra, 1 / 6) / Math.pow(1 + Math.pow(0.559 / Pr, 9 / 16), 8 / 27), 2);
  const reynolds = wind * 0.44704 * Dm / nu;
  const forced_nusselt = wind > 0
    ? 0.3 + 0.62 * Math.sqrt(reynolds) * Math.cbrt(Pr) / Math.pow(1 + Math.pow(0.4 / Pr, 2 / 3), 0.25) * Math.pow(1 + Math.pow(reynolds / 282000, 5 / 8), 0.8)
    : 0;
  const Nu = wind > 0 ? Math.cbrt(forced_nusselt ** 3 + NuN ** 3) : NuN;
  const conv_coefficient = Nu * kAir / Dm * 0.17611; // W/m2K -> BTU/hr ft2 F
  const sigma = 0.1714e-8; // BTU/hr ft2 R4
  const TsR = Ts + 459.67, TaR = Ta + 459.67;
  const rad_coefficient = eps * sigma * (TsR ** 4 - TaR ** 4) / (TsR - TaR);
  const area_per_ft = Math.PI * od / 12;
  const q_per_ft_btuh = area_per_ft * (conv_coefficient + rad_coefficient) * (Ts - Ta);
  const q_total_btuh = q_per_ft_btuh * L;
  const conv_share = conv_coefficient / (conv_coefficient + rad_coefficient);
  if (![conv_coefficient, rad_coefficient, q_per_ft_btuh, q_total_btuh].every(Number.isFinite)) return { error: "Heat-loss math is not a finite value; check the inputs." };
  return {
    conv_coefficient, rad_coefficient, q_per_ft_btuh, q_total_btuh, conv_share, rayleigh: Ra, gain: Ts < Ta,
    reynolds, forced_nusselt, natural_nusselt: NuN, prandtl: Pr, windy: wind > 0,
    note: "Heat lost from the outside of a bare horizontal pipe to still room air: natural convection by the Churchill-Chu correlation for a horizontal cylinder, with air properties at the film temperature, plus radiation to surroundings at the air temperature, q = eps sigma (Ts^4 - Ta^4). Radiation is often HALF the loss on a bare steel pipe, which is why a painted or oxidized surface (emissivity about 0.8) loses far more than bright aluminum jacketing (about 0.1). The surface temperature is taken as the fluid temperature, which is close for a thin steel wall with steam or hot water inside. Enter a wind speed and forced convection across the pipe is added by the Churchill-Bernstein correlation, combined with natural convection as (Nu_F^3 + Nu_N^3)^(1/3): a 10 mph wind raises the convection several times, so an outdoor bare line loses far more than the still-air figure. With emissivity 0.8 this reproduces the published bare-steel-pipe table to 80 F still air within about 1.5%. A negative result is a heat GAIN on a pipe colder than the air. A screen; ASTM C680 and the engineer govern.",
  };
}
export const barePipeHeatLossExample = { inputs: { od_in: 2.375, surface_f: 280, amb_f: 80, emissivity: 0.8, length_ft: 1 } };

function renderBarePipeHeatLoss(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: natural convection from a horizontal cylinder (Churchill and Chu, 1975), Nu = {0.60 + 0.387 Ra^(1/6)/[1 + (0.559/Pr)^(9/16)]^(8/27)}^2, air properties at the film temperature, plus gray-body radiation q = eps sigma (Ts^4 - Ta^4), sigma = 0.1714e-8 BTU/hr ft2 R4 (standard heat transfer, as in Incropera and ASHRAE Fundamentals), by name. Still air. A screen; ASTM C680 and the engineer govern.";
  const od = makeNumber("Pipe outside diameter (in; 2-in pipe is 2.375)", "bphl-od", { step: "any", min: "0" });
  const ts = makeNumber("Pipe surface temperature (°F)", "bphl-ts", { step: "any" });
  const ta = makeNumber("Air temperature (°F)", "bphl-ta", { step: "any", value: "70" });
  const eps = makeNumber("Surface emissivity (0.8 oxidized steel, 0.1 aluminum jacket)", "bphl-eps", { step: "any", min: "0", max: "1", value: "0.8" });
  const len = makeNumber("Pipe length (ft)", "bphl-len", { step: "any", min: "0", value: "1" });
  const wind = makeNumber("Wind speed across the pipe (mph, 0 for still air)", "bphl-wind", { step: "any", min: "0", value: "0" });
  for (const f of [od, ts, ta, eps, len, wind]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { od.input.value = "2.375"; ts.input.value = "280"; ta.input.value = "80"; eps.input.value = "0.8"; len.input.value = "1"; wind.input.value = "0"; update(); });
  const oPF = makeOutputLine(outputRegion, "Heat loss per linear foot", "bphl-out-pf");
  const oT = makeOutputLine(outputRegion, "Total heat loss", "bphl-out-t");
  const oH = makeOutputLine(outputRegion, "Surface coefficients", "bphl-out-h");
  const oNote = makeOutputLine(outputRegion, "Note", "bphl-out-note");
  function readNum(i, d) { if (i.value === "") return d; const n = Number(i.value); return Number.isFinite(n) ? n : NaN; }
  const update = debounce(() => {
    const r = computeBarePipeHeatLoss({ od_in: readNum(od.input, 0), surface_f: readNum(ts.input, NaN), amb_f: readNum(ta.input, 70), emissivity: readNum(eps.input, 0.8), length_ft: readNum(len.input, 1), wind_mph: readNum(wind.input, 0) }); stepsFor(outputRegion, inputRegion, ["od_in", "surface_f", "amb_f", "emissivity", "length_ft", "wind_mph"], r);
    if (r.error) { oPF.textContent = r.error; oT.textContent = "-"; oH.textContent = "-"; oNote.textContent = ""; return; }
    oPF.textContent = fmt(r.q_per_ft_btuh, 1) + " BTU/hr-ft" + (r.gain ? " (negative: a heat GAIN)" : "");
    oT.textContent = fmt(r.q_total_btuh, 0) + " BTU/hr";
    oH.textContent = "convection " + fmt(r.conv_coefficient, 2) + " + radiation " + fmt(r.rad_coefficient, 2) + " BTU/hr-ft2-F (" + fmt(r.conv_share * 100, 0) + "% convection" + (r.windy ? ", wind Re " + fmt(r.reynolds, 0) : "") + ")";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [od.input, ts.input, ta.input, eps.input, len.input, wind.input]) f.addEventListener("input", update);
}
HVAC_RENDERERS["bare-pipe-heat-loss"] = renderBarePipeHeatLoss;

// --- v746 C: insulation thickness for a target radial heat-loss rate (inverse of pipe-heat-loss-radial) ---
// The forward tile gives the heat loss from the insulation thickness; the inverse recovers the insulation thickness that
// caps the radial heat loss at a target rate per foot, so a designer sizes insulation to a heat-loss (energy-code /
// process) budget rather than a surface temperature (the separate insulation-thickness tile does that). From
// q = 2*pi*(k/12)*(hot - amb) / ln(r2/r1) with r1 = od/2, ln(r2/r1) = 2*pi*(k/12)*(hot - amb)/q, so
// r2 = r1*exp(...) and thickness = r2 - r1.
// dims: in { od_in: L, k_value: dimensionless, hot_f: T, amb_f: T, target_q_per_ft_btuh: M*L*T^-3 } out: { thickness_in: L, r2_in: L }
export function computeInsulationThicknessForHeatLoss({ od_in = 0, k_value = 0, hot_f = 0, amb_f = 0, target_q_per_ft_btuh = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A blank temperature read as 0 F sized insulation for a pipe in a 0 F room.
  if ([hot_f, amb_f].some((x) => x === null || x === "")) return { error: "Enter the hot surface and ambient temperatures (F)." };
  const od = Number(od_in) || 0;
  const k = Number(k_value) || 0;
  const hot = Number(hot_f), amb = Number(amb_f);
  const q = Number(target_q_per_ft_btuh) || 0;
  if (!(od > 0 && Number.isFinite(od))) return { error: "Pipe outer diameter must be positive (in)." };
  if (!(k > 0 && Number.isFinite(k))) return { error: "Insulation k-value must be positive (BTU-in/hr-ft2-F)." };
  if (!Number.isFinite(hot) || !Number.isFinite(amb)) return { error: "Temperatures must be finite (F)." };
  if (!(hot > amb)) return { error: "Hot surface must be above ambient (no outward heat loss to cap otherwise)." };
  if (!(q > 0)) return { error: "Target heat-loss rate must be positive (BTU/hr per ft)." };
  const r1 = od / 2;
  const kFt = k / 12;
  const r2_in = r1 * Math.exp(2 * Math.PI * kFt * (hot - amb) / q);
  const thickness_in = r2_in - r1;
  if (![r2_in, thickness_in].every(Number.isFinite)) return { error: "Insulation-thickness math is not a finite value." };
  return {
    thickness_in, r2_in,
    note: "Insulation thickness to cap radial heat loss at a target rate: thickness = (od/2) x (exp(2*pi*(k/12)*(hot - amb) / q) - 1), the inverse of the log-mean cylindrical conduction q = 2*pi*(k/12)*(hot - amb)/ln(r2/r1). This targets a HEAT-LOSS budget (energy code, process, freeze protection), not a surface temperature (the separate insulation-thickness tile does that). Round UP to a stocked wall thickness and re-check. The k-value rises with temperature - use k at the mean insulation temperature - and this is conduction only, ignoring the outer-surface air film (which reduces the loss a little, so this is conservative). A design aid; ASHRAE Fundamentals / ASTM C335 and the insulation manufacturer govern.",
  };
}
export const insulationThicknessForHeatLossExample = { inputs: { od_in: 2, k_value: 0.25, hot_f: 200, amb_f: 70, target_q_per_ft_btuh: 40 } };
function renderInsulationThicknessForHeatLoss(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Fourier conduction through a cylindrical shell (public heat-transfer formula) solved for the thickness: thickness = (od/2) x (exp(2*pi*(k/12)*(hot - amb)/q) - 1); insulation k-values per ASHRAE Fundamentals / ASTM C335, by name (user-supplied). Targets a heat-loss budget, not a surface temperature. k is at the mean insulation temperature; conduction only (ignores the outer air film, so conservative).";
  const od = makeNumber("Pipe outer diameter (in)", "itl-od", { step: "any", min: "0" });
  const k = makeNumber("Insulation k (BTU-in/hr-ft2-F)", "itl-k", { step: "any", min: "0" });
  const hot = makeNumber("Hot surface temp (°F)", "itl-hot", { step: "any" });
  const amb = makeNumber("Ambient temp (°F)", "itl-amb", { step: "any" });
  const q = makeNumber("Target heat loss (BTU/hr per ft)", "itl-q", { step: "any", min: "0" });
  for (const f of [od, k, hot, amb, q]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { od.input.value = "2"; k.input.value = "0.25"; hot.input.value = "200"; amb.input.value = "70"; q.input.value = "40"; update(); });
  const oTh = makeOutputLine(outputRegion, "Required insulation thickness", "itl-out-th");
  const oR = makeOutputLine(outputRegion, "Outer radius over insulation", "itl-out-r");
  const oNote = makeOutputLine(outputRegion, "Note", "itl-out-n");
  const update = debounce(() => {
    const r = computeInsulationThicknessForHeatLoss({ od_in: Number(od.input.value) || 0, k_value: Number(k.input.value) || 0, hot_f: hot.input.value === "" ? null : Number(hot.input.value), amb_f: amb.input.value === "" ? null : Number(amb.input.value), target_q_per_ft_btuh: Number(q.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["od_in", "k_value", "hot_f", "amb_f", "target_q_per_ft_btuh"], r);
    if (r.error) { oTh.textContent = r.error; oR.textContent = "-"; oNote.textContent = ""; return; }
    oTh.textContent = fmt(r.thickness_in, 3) + " in";
    oR.textContent = fmt(r.r2_in, 3) + " in (" + fmt(r.r2_in * 2, 3) + " in OD over insulation)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [od, k, hot, amb, q]) f.input.addEventListener("input", update);
}
HVAC_RENDERERS["insulation-thickness-for-heat-loss"] = renderInsulationThicknessForHeatLoss;

// --- v20 C.3: Fan brake horsepower (`fan-motor-bhp`) ---
// AHP = CFM * TSP / 6356; BHP = AHP / eta_fan; motor HP = BHP / eta_drive,
// rounded up to the next standard NEMA size.
const NEMA_HP_SIZES = [0.25, 0.33, 0.5, 0.75, 1, 1.5, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300];
// dims: in { cfm: L^3*T^-1, tsp_inwc: M*L^-1*T^-2, eta_fan: dimensionless, eta_drive: dimensionless } out: { ahp: dimensionless, bhp: M L^2 T^-3, next_nema_hp: M L^2 T^-3, motor_hp_required: M L^2 T^-3 }
export function computeFanMotorBhp({ cfm = 0, tsp_inwc = 0, eta_fan = 0.65, eta_drive = 1 } = {}) {
  const CFM = Number(cfm) || 0;
  const TSP = Number(tsp_inwc) || 0;
  const ef = Number(eta_fan) || 0;
  const ed = Number(eta_drive) || 0;
  if (!(CFM > 0 && Number.isFinite(CFM))) return { error: "Airflow must be positive (CFM)." };
  if (!(TSP > 0 && Number.isFinite(TSP))) return { error: "Total static pressure must be positive (in. w.c.)." };
  if (!(ef > 0 && ef <= 1)) return { error: "Fan static efficiency must be in (0, 1]." };
  if (!(ed > 0 && ed <= 1)) return { error: "Drive/belt efficiency must be in (0, 1]." };
  const ahp = CFM * TSP / 6356;
  const bhp = ahp / ef;
  const motorHp = bhp / ed;
  let nextHp = NEMA_HP_SIZES.find((s) => s >= motorHp - 1e-9 * Math.abs(motorHp));
  // Above the largest listed size there is no standard size to round to; report none rather than 300 hp.
  if (nextHp === undefined) nextHp = null;
  return {
    ahp: Number.isFinite(ahp) ? ahp : null,
    bhp: Number.isFinite(bhp) ? bhp : null,
    motor_hp_required: Number.isFinite(motorHp) ? motorHp : null,
    next_nema_hp: nextHp,
    note: "TSP must be the total (external + internal) static pressure, and efficiency at the duty point, not peak. Standard NEMA MG 1 motor sizes. Fan curve and motor data govern.",
  };
}
export const fanMotorBhpExample = { inputs: { cfm: 4000, tsp_inwc: 2.0, eta_fan: 0.65, eta_drive: 1 } };

function renderFanMotorBhp(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: AMCA / ASHRAE fan-power relation BHP = (CFM * SP) / (6356 * eta) (public); standard motor HP sizes per NEMA MG 1, by name. Estimate; fan curve and motor data govern. TSP must be total (external + internal). Free principles in published HVAC texts.";
  const cfm = makeNumber("Airflow (CFM)", "fmb-cfm", { step: "any", min: "0" });
  const tsp = makeNumber("Total static pressure (in. w.c.)", "fmb-tsp", { step: "any", min: "0" });
  const ef = makeNumber("Fan static efficiency (0-1)", "fmb-ef", { step: "any", min: "0", max: "1" });
  const ed = makeNumber("Drive/belt efficiency (0-1)", "fmb-ed", { step: "any", min: "0", max: "1" });
  for (const f of [cfm, tsp, ef, ed]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cfm.input.value = "4000"; tsp.input.value = "2.0"; ef.input.value = "0.65"; ed.input.value = "1"; update(); });
  const oA = makeOutputLine(outputRegion, "Air horsepower", "fmb-out-a");
  const oB = makeOutputLine(outputRegion, "Brake horsepower (BHP)", "fmb-out-b");
  const oN = makeOutputLine(outputRegion, "Next standard motor HP", "fmb-out-n");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeFanMotorBhp({ cfm: readNum(cfm.input), tsp_inwc: readNum(tsp.input), eta_fan: readNum(ef.input), eta_drive: readNum(ed.input) }); stepsFor(outputRegion, inputRegion, ["cfm", "tsp_inwc", "eta_fan", "eta_drive"], r);
    if (r.error) { oA.textContent = r.error; oB.textContent = ""; oN.textContent = ""; return; }
    oA.textContent = fmt(r.ahp, 3) + " HP";
    oB.textContent = fmt(r.bhp, 3) + " BHP";
    oN.textContent = r.next_nema_hp === null ? "over 300 hp: no standard size listed" : r.next_nema_hp + " HP (NEMA MG 1)";
  }, DEBOUNCE_MS);
  for (const f of [cfm.input, tsp.input, ef.input, ed.input]) f.addEventListener("input", update);
}
HVAC_RENDERERS["fan-motor-bhp"] = renderFanMotorBhp;

// dims: in { power_hp: M L^2 T^-3, power_basis: dimensionless, tsp_inwc: M*L^-1*T^-2, eta_fan: dimensionless, eta_drive: dimensionless } out: { max_cfm: L^3*T^-1, bhp: M L^2 T^-3 }
export function computeFanMotorMaxAirflow({ power_hp = 0, power_basis = "motor", tsp_inwc = 0, eta_fan = 0.65, eta_drive = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const power = Number(power_hp) || 0;
  const basis = String(power_basis);
  const TSP = Number(tsp_inwc) || 0;
  const ef = Number(eta_fan) || 0;
  const ed = Number(eta_drive) || 0;
  if (!(power > 0)) return { error: "Power must be positive (hp)." };
  if (basis !== "brake" && basis !== "motor") return { error: "Power basis must be brake or motor." };
  if (!(TSP > 0)) return { error: "Total static pressure must be positive (in. w.c.)." };
  if (!(ef > 0 && ef <= 1)) return { error: "Fan static efficiency must be in (0, 1]." };
  if (!(ed > 0 && ed <= 1)) return { error: "Drive/belt efficiency must be in (0, 1]." };
  // Inverse of bhp = (CFM x TSP / 6356) / eta_fan and motor_hp = bhp / eta_drive:
  // brake hp -> bhp = power; motor (nameplate) hp -> bhp = power x eta_drive.
  const bhp = basis === "motor" ? power * ed : power;
  const max_cfm = 6356 * bhp * ef / TSP;
  if (!Number.isFinite(max_cfm) || !(max_cfm > 0)) return { error: "Airflow math is not a finite positive value." };
  return {
    max_cfm, bhp,
    note: "The most airflow a fan motor can move against a total static pressure, the inverse of the fan-motor-bhp tile: from BHP = (CFM x TSP) / (6356 x fan efficiency), CFM_max = 6356 x BHP x fan efficiency / TSP. A nameplate (motor) HP converts to brake HP first with the drive efficiency (BHP = motor_hp x drive efficiency), because the belt loses a few percent. Airflow falls as the static rises, which is why a dirty filter or a throttled damper cuts the CFM at a fixed motor. This is the power ceiling; the actual airflow is set by where the system curve crosses the fan curve, so use it as the maximum a motor can support, not a guaranteed delivery. TSP is the total (external + internal) static at the duty point. A screening estimate; the fan curve and motor data govern."
  };
}
export const fanMotorMaxAirflowExample = { inputs: { power_hp: 1.936, power_basis: "brake", tsp_inwc: 2.0, eta_fan: 0.65, eta_drive: 1 } };

function renderFanMotorMaxAirflow(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: AMCA / ASHRAE fan-power relation solved for airflow: CFM_max = 6356 x BHP x fan efficiency / TSP, from BHP = (CFM x SP) / (6356 x eta) (public). A motor (nameplate) HP converts to brake HP with the drive efficiency. Estimate; the fan curve and motor data govern. TSP must be total (external + internal).";
  const power = makeNumber("Motor / brake power (hp)", "fma-p", { step: "any", min: "0" });
  const basis = makeSelect("Power basis", "fma-basis", [{ value: "motor", label: "Motor (nameplate) HP", selected: true }, { value: "brake", label: "Brake HP" }]);
  const tsp = makeNumber("Total static pressure (in. w.c.)", "fma-tsp", { step: "any", min: "0" });
  const ef = makeNumber("Fan static efficiency (0-1)", "fma-ef", { step: "any", min: "0", max: "1" });
  const ed = makeNumber("Drive/belt efficiency (0-1)", "fma-ed", { step: "any", min: "0", max: "1" });
  for (const f of [power, basis, tsp, ef, ed]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { power.input.value = "1.936"; basis.select.value = "brake"; tsp.input.value = "2.0"; ef.input.value = "0.65"; ed.input.value = "1"; update(); });
  const oCfm = makeOutputLine(outputRegion, "Max airflow", "fma-out-cfm");
  const oNote = makeOutputLine(outputRegion, "Note", "fma-out-n");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeFanMotorMaxAirflow({ power_hp: readNum(power.input), power_basis: basis.select.value, tsp_inwc: readNum(tsp.input), eta_fan: readNum(ef.input), eta_drive: readNum(ed.input) }); stepsFor(outputRegion, inputRegion, ["power_hp", "power_basis", "tsp_inwc", "eta_fan", "eta_drive"], r);
    if (r.error) { oCfm.textContent = r.error; oNote.textContent = ""; return; }
    oCfm.textContent = fmt(r.max_cfm, 0) + " CFM (" + fmt(r.bhp, 2) + " BHP)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [power.input, tsp.input, ef.input, ed.input]) f.addEventListener("input", update);
  basis.select.addEventListener("change", update);
}
HVAC_RENDERERS["fan-motor-max-airflow"] = renderFanMotorMaxAirflow;

// =====================================================================
// spec-v27 Part II - Group C: round-to-rectangular duct equivalent
// ASHRAE equal-friction circular equivalent D_e = 1.30*(a*b)^0.625/(a+b)^0.250.
// =====================================================================
import {
  makeNumber as _v27hMakeNumber, makeSelect as _v27hMakeSelect,
  makeOutputLine as _v27hMakeOut, attachExampleButton as _v27hAttachEx,
  debounce as _v27hDebounce, DEBOUNCE_MS as _V27H_DEB, fmt as _v27hFmt,
} from "./ui-fields.js";

function _v27Deq(a, b) { return 1.30 * Math.pow(a * b, 0.625) / Math.pow(a + b, 0.250); }

// dims: in { round_diameter_in: L, side_a_in: L, side_b_in: L, known_side_in: L } out: { equivalent_diameter_in: L, other_side_in: L, aspect_ratio: dimensionless, side_a_in: L, side_b_in: L }
export function computeRoundToRectDuct({ mode = "rect-to-round", round_diameter_in = 0, side_a_in = 0, side_b_in = 0, known_side_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;

  if (mode === "rect-to-round") {
    const a = Number(side_a_in), b = Number(side_b_in);
    if (!(a > 0) || !(b > 0)) return { error: "Both rectangular sides must be positive (in)." };
    const De = _v27Deq(a, b);
    const aspect = Math.max(a, b) / Math.min(a, b);
    const notes = ["Equal-friction equivalence (not equal-velocity). The fabrication drawing governs."];
    if (aspect > 4) notes.push("Aspect ratio " + _v27hFmt(aspect, 2) + ":1 exceeds the 4:1 sheet-metal practical limit.");
    return { mode, equivalent_diameter_in: De, side_a_in: a, side_b_in: b, aspect_ratio: aspect, notes };
  }

  // round-to-rect: solve the other side for the target equivalent diameter at a chosen known side.
  const D = Number(round_diameter_in);
  const known = Number(known_side_in);
  if (!(D > 0)) return { error: "Round diameter must be positive (in)." };
  if (!(known > 0)) return { error: "Chosen (known) side must be positive (in)." };
  // Bisection solve for the unknown side w such that D_eq(known, w) = D.
  let lo = 0.01, hi = 1000;
  if (_v27Deq(known, hi) < D) return { error: "No rectangular width reaches that equivalent diameter at the chosen side; pick a smaller side." };
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (_v27Deq(known, mid) < D) lo = mid; else hi = mid;
  }
  const w = (lo + hi) / 2;
  if (!(w > 0)) return { error: "Chosen side makes the other side non-positive." };
  const aspect = Math.max(known, w) / Math.min(known, w);
  const notes = ["Equal-friction equivalence (not equal-velocity). The fabrication drawing governs."];
  if (aspect > 4) notes.push("Aspect ratio " + _v27hFmt(aspect, 2) + ":1 exceeds the 4:1 sheet-metal practical limit.");
  return { mode, round_diameter_in: D, known_side_in: known, other_side_in: w, equivalent_diameter_in: _v27Deq(known, w), aspect_ratio: aspect, notes };
}

export const roundToRectDuctExample = { inputs: { mode: "rect-to-round", side_a_in: 14, side_b_in: 8 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function _v27renderRoundToRectDuct(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: The ASHRAE equal-friction circular equivalent of a rectangular duct, D_e = 1.30*(a*b)^0.625/(a+b)^0.250, per ASHRAE Fundamentals (duct design) and SMACNA, by name; first-principles. An equal-friction equivalence, not an equal-velocity one. The fabrication drawing governs.";
  const mode = _v27hMakeSelect("Mode", "r2r-mode", [
    { value: "rect-to-round", label: "Rectangular to round", selected: true },
    { value: "round-to-rect", label: "Round to rectangular" },
  ]);
  const a = _v27hMakeNumber("Rect side a (in)", "r2r-a", { step: "any", min: "0" });
  const b = _v27hMakeNumber("Rect side b (in)", "r2r-b", { step: "any", min: "0" });
  const d = _v27hMakeNumber("Round diameter (in)", "r2r-d", { step: "any", min: "0" });
  const known = _v27hMakeNumber("Chosen side (in, round-to-rect)", "r2r-known", { step: "any", min: "0" });
  for (const f of [mode, a, b, d, known]) inputRegion.appendChild(f.wrap);
  _v27hAttachEx(inputRegion, () => { mode.select.value = "rect-to-round"; a.input.value = "14"; b.input.value = "8"; d.input.value = ""; known.input.value = ""; update(); });

  const oDe = _v27hMakeOut(outputRegion, "Equivalent diameter / other side", "r2r-out-de");
  const oAspect = _v27hMakeOut(outputRegion, "Aspect ratio", "r2r-out-aspect");
  const oNote = _v27hMakeOut(outputRegion, "Notes", "r2r-out-note");

  const update = _v27hDebounce(() => {
    const r = computeRoundToRectDuct({
      mode: mode.select.value,
      round_diameter_in: Number(d.input.value) || 0,
      side_a_in: Number(a.input.value) || 0,
      side_b_in: Number(b.input.value) || 0,
      known_side_in: Number(known.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["mode", "round_diameter_in", "side_a_in", "side_b_in", "known_side_in"], r);
    if (r.error) { oDe.textContent = r.error; oAspect.textContent = "-"; oNote.textContent = ""; return; }
    if (r.mode === "rect-to-round") oDe.textContent = "D_e " + _v27hFmt(r.equivalent_diameter_in, 2) + " in";
    else oDe.textContent = "other side " + _v27hFmt(r.other_side_in, 2) + " in (D_e " + _v27hFmt(r.equivalent_diameter_in, 2) + " in)";
    oAspect.textContent = _v27hFmt(r.aspect_ratio, 2) + ":1";
    oNote.textContent = r.notes.join(" ");
  }, _V27H_DEB);
  for (const f of [a.input, b.input, d.input, known.input]) f.addEventListener("input", update);
  mode.select.addEventListener("change", update);
}
HVAC_RENDERERS["round-to-rect-duct"] = _v27renderRoundToRectDuct;

// spec-v1254: flat-oval duct equivalent round diameter. The round-to-rect tile covers rectangular;
// this is the flat-oval companion for tight plenum/ceiling runs. ASHRAE equal-friction:
// A = (pi/4) b^2 + b (a - b); P = pi b + 2 (a - b); De = 1.55 A^0.625 / P^0.25 (a = major, b = minor).
// dims: in { major_axis_in: L, minor_axis_in: L } out: { equivalent_diameter_in: L, area_in2: L^2, perimeter_in: L, aspect_ratio: dimensionless }
export function computeFlatOvalDuct({ major_axis_in = 0, minor_axis_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const a = Number(major_axis_in), b = Number(minor_axis_in);
  if (!(a > 0)) return { error: "Major axis must be positive (in)." };
  if (!(b > 0)) return { error: "Minor axis must be positive (in)." };
  if (a < b) return { error: "The major axis must be at least the minor axis (a flat oval is a rectangle capped by semicircles; set major >= minor)." };
  const area_in2 = (Math.PI / 4) * b * b + b * (a - b);
  const perimeter_in = Math.PI * b + 2 * (a - b);
  const equivalent_diameter_in = 1.55 * Math.pow(area_in2, 0.625) / Math.pow(perimeter_in, 0.25);
  if (![area_in2, perimeter_in, equivalent_diameter_in].every(Number.isFinite)) return { error: "Flat-oval-duct math is not a finite value." };
  return {
    equivalent_diameter_in, area_in2, perimeter_in, aspect_ratio: a / b,
    notes: [
      "Equal-friction equivalence (not equal-velocity); enter the equivalent round into the friction-loss or velocity tiles. The fabrication drawing governs.",
      "A flat oval is a rectangle of width (a - b) capped by two semicircles of diameter b; at a = b it becomes a round of diameter b.",
    ],
    note: "The equal-friction equivalent round diameter of a flat-oval duct, the flat-oval companion to the round-to-rectangular tile. Flat-oval duct (a rectangle of the minor-axis height capped by two semicircular ends) is the standard shape where a round won't fit the plenum or ceiling depth and rectangular would leak or drum, so a tech needs its equal-friction round size to enter into the friction-loss, velocity, or fan tiles. From the ASHRAE duct-design relation, the cross-section area A = (pi/4) b^2 + b (a - b) and the perimeter P = pi b + 2 (a - b) for a major axis a and minor axis b, and the equivalent round diameter De = 1.55 A^0.625 / P^0.25. A 20 x 10 in flat oval (178.5 in^2, 51.4 in perimeter) carries air like a 14.8 in round - a little smaller than the 15.1 in equal-AREA round, because the flatter shape has more rubbing surface per unit area. As the minor axis approaches the major the shape becomes round and De approaches that diameter. This is the same equal-friction basis as the rectangular equivalent, not an equal-velocity match; size the round for friction and the flat-oval for the space. A design aid; the duct-design method and the fabrication drawing govern.",
  };
}
export const flatOvalDuctExample = { inputs: { major_axis_in: 20, minor_axis_in: 10 } };
function _renderFlatOvalDuct(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: ASHRAE equal-friction equivalent round diameter of a flat-oval duct, De = 1.55 A^0.625 / P^0.25 with A = (pi/4) b^2 + b (a - b) and P = pi b + 2 (a - b) (a = major axis, b = minor axis), per ASHRAE Fundamentals (duct design) and SMACNA, by name; first-principles. An equal-friction equivalence, not equal-velocity. The fabrication drawing governs.";
  const a = _v27hMakeNumber("Major axis a (in)", "fov-a", { step: "any", min: "0" });
  const b = _v27hMakeNumber("Minor axis b (in)", "fov-b", { step: "any", min: "0" });
  for (const f of [a, b]) inputRegion.appendChild(f.wrap);
  _v27hAttachEx(inputRegion, () => { a.input.value = "20"; b.input.value = "10"; update(); });
  const oDe = _v27hMakeOut(outputRegion, "Equivalent round diameter", "fov-out-de");
  const oAP = _v27hMakeOut(outputRegion, "Area / perimeter", "fov-out-ap");
  const oNote = _v27hMakeOut(outputRegion, "Notes", "fov-out-note");
  const update = _v27hDebounce(() => {
    const r = computeFlatOvalDuct({ major_axis_in: Number(a.input.value) || 0, minor_axis_in: Number(b.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["major_axis_in", "minor_axis_in"], r);
    if (r.error) { oDe.textContent = r.error; oAP.textContent = "-"; oNote.textContent = ""; return; }
    oDe.textContent = "D_e " + _v27hFmt(r.equivalent_diameter_in, 2) + " in";
    oAP.textContent = _v27hFmt(r.area_in2, 1) + " in^2 / " + _v27hFmt(r.perimeter_in, 1) + " in";
    oNote.textContent = r.notes.join(" ");
  }, _V27H_DEB);
  for (const f of [a.input, b.input]) f.addEventListener("input", update);
}
HVAC_RENDERERS["flat-oval-duct"] = _renderFlatOvalDuct;

// spec-v1255: fixed-orifice (piston / cap-tube) target superheat for charging. Every superheat tile
// MEASURES superheat; this computes the TARGET a fixed-orifice system should be charged to for the
// conditions. Standard field regression of the manufacturer charging charts (EPA 608 practice):
// Target SH = (3 x IDWB - 80 - ODT) / 2, IDWB = indoor return wet-bulb (F), ODT = outdoor dry-bulb (F).
// dims: in { indoor_wetbulb_f: dimensionless, outdoor_drybulb_f: dimensionless } out: { target_superheat_f: dimensionless }
export function computeFixedOrificeTargetSuperheat({ indoor_wetbulb_f = 0, outdoor_drybulb_f = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const idwb = Number(indoor_wetbulb_f);
  const odt = Number(outdoor_drybulb_f);
  if (!Number.isFinite(idwb)) return { error: "Indoor return-air wet-bulb temperature must be a number (F)." };
  if (!Number.isFinite(odt)) return { error: "Outdoor dry-bulb temperature must be a number (F)." };
  const target_superheat_f = (3 * idwb - 80 - odt) / 2;
  const low_ambient = odt < 55;
  const out_of_range = target_superheat_f <= 1e-9;
  if (!Number.isFinite(target_superheat_f)) return { error: "Target-superheat math is not a finite value." };
  return {
    target_superheat_f, low_ambient, out_of_range,
    note: "The TARGET superheat a fixed-orifice (piston or cap-tube) air conditioner should be charged to for the current indoor and outdoor conditions - the number a tech charges AGAINST, as opposed to the superheat the gauges MEASURE. A fixed metering device does not hold a set superheat the way a TXV does, so the correct charge shifts with the load: Target SH = (3 x IDWB - 80 - ODT) / 2, where IDWB is the indoor return-air wet-bulb (a wet-bulb, not dry-bulb - it captures the latent load) and ODT is the outdoor dry-bulb, both in F. On a hot day (indoor 63 F WB, outdoor 95 F) the target is only about 7 F; on a mild day (outdoor 75 F) it climbs to about 17 F, so the same system wants very different superheat as the weather changes. Charge until the measured superheat (the superheat-subcool or refrigerant-charging tile) reaches this target: below target means overcharged, above means undercharged. This is the standard EPA 608 / manufacturer-chart charging method, an empirical regression of the charging charts (not a first-principles derivation), valid roughly for outdoor temperatures at or above 55 F and away from extreme low indoor loads - below about 55 F outdoors, or when the target comes out at or below zero, do not charge by superheat (use weigh-in or subcooling on a TXV system). A field aid; the equipment's own charging chart and the manufacturer govern.",
  };
}
export const fixedOrificeTargetSuperheatExample = { inputs: { indoor_wetbulb_f: 63, outdoor_drybulb_f: 95 } };
function _renderFixedOrificeTargetSuperheat(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: fixed-orifice target-superheat charging method, Target SH = (3 x IDWB - 80 - ODT)/2 (IDWB = indoor return wet-bulb F, ODT = outdoor dry-bulb F), the standard EPA 608 / manufacturer charging-chart field regression (AC Service Tech and equivalent field references), by name; empirical, not first-principles. Valid roughly for outdoor >= 55 F; below that or at/below a zero target, do not charge by superheat. A field aid; the equipment charging chart and the manufacturer govern.";
  const idwb = _v27hMakeNumber("Indoor return-air WET-bulb (F)", "tsh-idwb", { step: "any", min: "-459.67" });
  const odt = _v27hMakeNumber("Outdoor dry-bulb (F)", "tsh-odt", { step: "any", min: "-459.67" });
  for (const f of [idwb, odt]) inputRegion.appendChild(f.wrap);
  _v27hAttachEx(inputRegion, () => { idwb.input.value = "63"; odt.input.value = "95"; update(); });
  const oT = _v27hMakeOut(outputRegion, "Target superheat", "tsh-out-t");
  const oNote = _v27hMakeOut(outputRegion, "Note", "tsh-out-note");
  const update = _v27hDebounce(() => {
    const r = computeFixedOrificeTargetSuperheat({ indoor_wetbulb_f: Number(idwb.input.value) || 0, outdoor_drybulb_f: Number(odt.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["indoor_wetbulb_f", "outdoor_drybulb_f"], r);
    if (r.error) { oT.textContent = r.error; oNote.textContent = ""; return; }
    oT.textContent = _v27hFmt(r.target_superheat_f, 1) + " F" + (r.out_of_range ? " (at/below zero -- do not charge by superheat)" : r.low_ambient ? " (outdoor < 55 F -- do not charge by superheat)" : "");
    oNote.textContent = r.note;
  }, _V27H_DEB);
  for (const f of [idwb, odt]) f.input.addEventListener("input", update);
}
HVAC_RENDERERS["fixed-orifice-target-superheat"] = _renderFixedOrificeTargetSuperheat;

// =====================================================================
// spec-v99 C - building-envelope insulation: assembly-r-value,
// blown-insulation-coverage. The opaque-envelope numbers the pipe-radial
// insulation tiles (insulation-thickness, insulation-heat-loss) do not
// touch. GOVERNANCE.general (building science). ASHRAE Fundamentals
// parallel-path (isothermal-planes) method; softwood framing ~1.25
// R/inch; DOE framing factors; manufacturer blown-insulation charts.
// =====================================================================

const _finiteGuardEnv = (o) => {
  if (o && typeof o === "object" && !Array.isArray(o)) {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "number" && !Number.isFinite(v)) return { error: "All numeric inputs must be finite numbers." };
      // A temperature below absolute zero is a typo, not a reading (until 2026-11-15 it was answered).
      if (typeof v === "number" && v < -459.67 && /(?:_f|_degf|temp_?f)$/i.test(k) && !/delta|_dt_|_dt$|rise|drop|diff|offset|range|toleran|margin|per_|gradient|change|cltd|_td_|_td$|swing|span/i.test(k)) return { error: "A temperature cannot be below absolute zero (-459.67 F): " + k + "." };
      if (typeof v === "number" && v < -273.15 && /(?:temp|temperature|ambient|amb|bulb|dew_point|record_low|record_high|rating|preheat)_c$|_degc$/i.test(k)) return { error: "A temperature cannot be below absolute zero (-273.15 C): " + k + "." };
    }
  }
  return null;
};
function _rEnv(spec) {
  const _rlRender = function (inputRegion, outputRegion, citationEl) {
    citationEl.textContent = spec.citation;
    attachExampleButton(inputRegion, () => fillExample(spec.example));
    const fields = {};
    for (const f of spec.fields) {
      const field = makeNumber(f.label, f.id || f.key, f.attrs || { step: "any" });
      fields[f.key] = field;
      if (f.default !== undefined) field.input.value = String(f.default);
      inputRegion.appendChild(field.wrap);
    }
    const outs = {};
    for (const o of spec.outputs) outs[o.key] = makeOutputLine(outputRegion, o.label, o.id);
    function fillExample(v) { for (const f of spec.fields) { if (v[f.key] === undefined) continue; fields[f.key].input.value = v[f.key]; } update(); }
    const update = debounce(() => {
      const params = {};
      // A field marked `required` passes null when blank, so the compute can
      // tell a cleared temperature from a typed 0.
      for (const f of spec.fields) params[f.key] = f.required && fields[f.key].input.value === "" ? null : fields[f.key].input.value === "" ? undefined : Number(fields[f.key].input.value);
      const r = spec.compute(params); stepsFor(outputRegion, inputRegion, spec.fields, r, params);
      if (r.error) { for (const k of Object.keys(outs)) outs[k].textContent = "-"; outs[spec.outputs[0].key].textContent = r.error; return; }
      for (const o of spec.outputs) outs[o.key].textContent = o.value(r);
    }, DEBOUNCE_MS);
    for (const f of spec.fields) fields[f.key].input.addEventListener("input", update);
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

// dims: in { cavity_r: dimensionless, continuous_r: dimensionless, stud_depth_in: L, framing_factor: dimensionless, air_films_r: dimensionless, finish_layers_r: dimensionless } out: { r_assembly: dimensionless, r_center: dimensionless, area_weighted_overstatement_pct: dimensionless, bridging_pct: dimensionless, continuous_gain: dimensionless, framing_gain: dimensionless, r_alt_continuous: dimensionless, r_alt_framing: dimensionless, r_area_weighted: dimensionless, r_cavity_path: dimensionless, r_framing_path: dimensionless, u_assembly: dimensionless }
// (R-value carries hr-sq-ft-degF/Btu; treated dimensionless per spec-v14 for the U=1/R reciprocal and area-weighting core.)
export function computeAssemblyRValue({ cavity_r = 0, continuous_r = 0, stud_depth_in = 0, framing_factor = 0.25, air_films_r = 0.85, finish_layers_r = 1.05, alt_framing_factor = 0, alt_continuous_r = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  cavity_r = Number(cavity_r); continuous_r = Number(continuous_r); air_films_r = Number(air_films_r); finish_layers_r = Number(finish_layers_r);
  if (cavity_r < 0 || continuous_r < 0 || air_films_r < 0 || finish_layers_r < 0) return { error: "R-values must be non-negative." };
  if (!(stud_depth_in > 0)) return { error: "Stud depth must be positive." };
  if (!(framing_factor >= 0 && framing_factor < 1)) return { error: "Framing factor must be at least 0 and less than 1." };
  const common_r = air_films_r + finish_layers_r + continuous_r;
  const r_framing_path = common_r + stud_depth_in * 1.25;
  const r_cavity_path = common_r + cavity_r;
  // A path with no resistance at all conducts infinitely: guard it rather than
  // letting 1/0 reach the U-average.
  if (!(r_cavity_path > 0)) return { error: "The cavity path has no resistance -- enter a cavity R, continuous R, air films, or finish layers." };
  if (!(r_framing_path > 0)) return { error: "The framing path has no resistance -- check the stud depth." };
  const u_framing = 1 / r_framing_path;
  const u_cavity = 1 / r_cavity_path;
  const u_assembly = framing_factor * u_framing + (1 - framing_factor) * u_cavity;
  const r_assembly = 1 / u_assembly;
  const r_center = r_cavity_path;
  // spec-v1505 (cut into this tile): the AREA-WEIGHTED R average -- the wrong
  // method -- computed beside the right one, and a second framing factor so the
  // two fixes compare in one answer. Both additive; the figures above are unchanged.
  if (!(alt_framing_factor >= 0 && alt_framing_factor < 1)) return { error: "The alternative framing factor must be at least 0 and less than 1." };
  if (!(alt_continuous_r >= 0)) return { error: "The alternative continuous R cannot be negative." };
  // Averaging the R-VALUES instead of the U-values is the error this catches.
  const r_area_weighted = framing_factor * r_framing_path + (1 - framing_factor) * r_cavity_path;
  const area_weighted_overstatement_pct = (r_area_weighted / r_assembly - 1) * 100;
  const wrong_method_verdict = "averaging the R-VALUES gives " + fmt(r_area_weighted, 2)
    + " against the correct " + fmt(r_assembly, 2) + " -- overstating the wall by "
    + fmt(area_weighted_overstatement_pct, 0)
    + "%. Average the U-values weighted by the framing fraction, never the R-values: the studs are a parallel path, not a share of the insulation";
  // The two fixes, side by side. Advanced framing moves the fraction; continuous
  // insulation covers BOTH paths, so it delivers its nominal R in full.
  const solveR = (ff, ci) => {
    const common = air_films_r + finish_layers_r + ci;
    const uf = 1 / (common + stud_depth_in * 1.25);
    const uc = 1 / (common + cavity_r);
    return 1 / (ff * uf + (1 - ff) * uc);
  };
  const has_alt_framing = alt_framing_factor > 0;
  const r_alt_framing = has_alt_framing ? solveR(alt_framing_factor, continuous_r) : 0;
  const has_alt_continuous = alt_continuous_r > 0;
  const r_alt_continuous = has_alt_continuous ? solveR(framing_factor, continuous_r + alt_continuous_r) : 0;
  const framing_gain = has_alt_framing ? r_alt_framing - r_assembly : 0;
  const continuous_gain = has_alt_continuous ? r_alt_continuous - r_assembly : 0;
  const fixes_verdict = !has_alt_framing && !has_alt_continuous
    ? "(no alternative framing factor or added continuous insulation entered)"
    : (has_alt_framing ? "advanced framing at a fraction of " + fmt(alt_framing_factor, 2) + " gives "
        + fmt(r_alt_framing, 2) + ", a gain of " + fmt(framing_gain, 2) : "")
      + (has_alt_framing && has_alt_continuous ? "; " : "")
      + (has_alt_continuous ? "adding R-" + fmt(alt_continuous_r, 1) + " of continuous insulation gives "
        + fmt(r_alt_continuous, 2) + ", a gain of " + fmt(continuous_gain, 2) : "")
      + (has_alt_framing && has_alt_continuous
        ? (continuous_gain > framing_gain
          ? ". The continuous layer wins because it covers the STUDS too, and it lifts that weak path proportionally the most -- which is why its delivered gain here ("
            + fmt(continuous_gain, 2) + ") exceeds its nominal R-" + fmt(alt_continuous_r, 1)
            + ", while moving the framing fraction only shrinks a penalty"
          : ". Moving the framing fraction wins here, which happens when the framing path is already a large share of the wall")
        : "");
  return {
    r_framing_path, r_cavity_path, u_assembly, r_assembly, r_center,
    bridging_pct: (1 - r_assembly / r_center) * 100,
    r_area_weighted, area_weighted_overstatement_pct, wrong_method_verdict,
    has_alt_framing, r_alt_framing, framing_gain,
    has_alt_continuous, r_alt_continuous, continuous_gain, fixes_verdict,
    note: "A framed wall has two heat paths - through the studs (about R-1.25 per inch of softwood, so a 2x4 stud is only about R-4.4) and through the insulated cavity - so the wall performs below its center-of-cavity R. Average the U-values weighted by the framing fraction (about a quarter of a 16 in on-center wall is framing), never the R-values, which overstates the wall. Continuous insulation outside the studs counts on both paths, so it buys more than its nominal R -- on an R-21 cavity wall with 2x6 studs at a 0.23 framing fraction, moving to advanced framing at 0.16 buys about 1.5 R while adding R-6 continuous buys about 7.3 (with no air films or finishes; about 7.0 at the defaults) -- MORE than its nominal R, because it covers the studs too and lifts that weak path proportionally the most. A common shortcut is to add continuous R straight onto the assembly total, which understates it. The compute also returns the area-weighted R average beside the correct one precisely because it is the common error: it overstates that wall by about 24% with no films or finishes, about 18% at the default films and finishes. Air films and finishes are editable ASHRAE-table defaults.",
  };
}
export const assemblyRValueExample = { inputs: { cavity_r: 13, continuous_r: 0, stud_depth_in: 3.5, framing_factor: 0.25, air_films_r: 0.85, finish_layers_r: 1.05 } };
HVAC_RENDERERS["assembly-r-value"] = _rEnv({
  citation: "Citation: ASHRAE Handbook of Fundamentals parallel-path (isothermal-planes) method (by name). U_assembly = ff x U_framing + (1-ff) x U_cavity; R = 1/U. Framing ~1.25 R/inch.",
  example: assemblyRValueExample.inputs,
  fields: [
    { key: "cavity_r", label: "Cavity insulation R", kind: "number" , attrs: { min: "0" } },
    { key: "continuous_r", label: "Continuous insulation R", kind: "number" },
    { key: "stud_depth_in", label: "Stud depth (in)", kind: "number" , attrs: { min: "0" } },
    { key: "framing_factor", label: "Framing factor (0-1)", kind: "number", default: 0.25 , attrs: { min: "0" } },
    { key: "air_films_r", label: "Air films R", kind: "number", default: 0.85 , attrs: { min: "0" } },
    { key: "finish_layers_r", label: "Finish layers R", kind: "number", default: 1.05 , attrs: { min: "0" } },
    // spec-v1505 was cut into this compute (the area-weighted-R error, and two fixes side
    // by side), but the page never asked for or showed it until 2026-11-15.
    { key: "alt_framing_factor", label: "Compare: advanced-framing fraction (0-1, optional)", kind: "number" },
    { key: "alt_continuous_r", label: "Compare: added continuous insulation R (optional)", kind: "number" },
  ],
  outputs: [
    { key: "f", id: "arv-out-f", label: "Framing path R", value: (r) => fmt(r.r_framing_path, 2) },
    { key: "c", id: "arv-out-c", label: "Cavity path R", value: (r) => fmt(r.r_cavity_path, 2) },
    { key: "a", id: "arv-out-a", label: "Whole-assembly", value: (r) => "U " + fmt(r.u_assembly, 4) + " / R " + fmt(r.r_assembly, 1) },
    { key: "b", id: "arv-out-b", label: "vs center-of-cavity", value: (r) => "R " + fmt(r.r_center, 1) + " (bridging costs " + fmt(r.bridging_pct, 0) + "%)" },
    { key: "w", id: "arv-out-w", label: "The common error", value: (r) => r.wrong_method_verdict },
    { key: "x", id: "arv-out-x", label: "Two fixes compared", value: (r) => r.fixes_verdict },
    { key: "n", id: "arv-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAssemblyRValue,
 attrs: { min: "0" } });

// dims: in { area_sqft: L^2, bags_per_1000: dimensionless, r_per_inch: dimensionless, target_r: dimensionless } out: { bags: dimensionless, coverage_per_bag: L^2, min_thickness_in: L }
export function computeBlownInsulationCoverage({ area_sqft = 0, bags_per_1000 = 0, r_per_inch = 3.5, target_r = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(area_sqft > 0)) return { error: "Attic area must be positive." };
  if (!(bags_per_1000 > 0)) return { error: "Bags per 1,000 sq ft must be positive." };
  if (!(r_per_inch > 0)) return { error: "R per inch must be positive." };
  if (!(target_r > 0)) return { error: "Target R must be positive." };
  return {
    bags: Math.ceil(area_sqft / 1000 * bags_per_1000 - 1e-9),
    coverage_per_bag: 1000 / bags_per_1000,
    min_thickness_in: target_r / r_per_inch,
    note: "Blown-insulation coverage is brand-specific, so read the bag's own bags per 1,000 sq ft at this R-value and its minimum settled thickness - both must be met, because a machine can hit the thickness while blowing too few bags (under-dense, and it will settle short). Cellulose runs about R-3.5 per inch and blown fiberglass about R-2.5, so a target R sets the depth. Settling is already in the chart's settled-thickness column. Mark the joists to the target depth so the crew blows it even.",
  };
}
export const blownInsulationCoverageExample = { inputs: { area_sqft: 1200, bags_per_1000: 36, r_per_inch: 3.5, target_r: 38 } };
HVAC_RENDERERS["blown-insulation-coverage"] = _rEnv({
  citation: "Citation: Manufacturer blown-insulation coverage charts (bags per 1,000 sq ft and minimum settled thickness at the target R, by name). Cellulose ~R-3.5/in, blown FG ~R-2.5/in.",
  example: blownInsulationCoverageExample.inputs,
  fields: [
    { key: "area_sqft", label: "Attic area (sq ft)", kind: "number" , attrs: { min: "0" } },
    { key: "bags_per_1000", label: "Bags per 1,000 sq ft", kind: "number" , attrs: { min: "0" } },
    { key: "r_per_inch", label: "R per inch", kind: "number", whenBlank: 3.5 , attrs: { min: "0" } },
    { key: "target_r", label: "Target R-value", kind: "number" },
  ],
  outputs: [
    { key: "b", id: "bic-out-b", label: "Bags", value: (r) => String(r.bags) },
    { key: "c", id: "bic-out-c", label: "Coverage per bag", value: (r) => fmt(r.coverage_per_bag, 1) + " sq ft" },
    { key: "t", id: "bic-out-t", label: "Min settled thickness", value: (r) => fmt(r.min_thickness_in, 1) + " in" },
    { key: "n", id: "bic-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeBlownInsulationCoverage,
 attrs: { min: "0" } });

// =====================================================================
// spec-v233..v235: heat-pump heating-mode batch (Group C). Seasonal
// operating cost vs gas and resistance, the economic dual-fuel switchover,
// and the cold-temperature capacity / auxiliary-heat check. Currency and
// rate figures are carried as dimensionless per the v14 economic-tile
// convention. Named unit constants: 1 MMBtu = 293.07 kWh; 3,412 Btu per
// kWh (resistance, COP 1); 100,000 Btu per therm (10 therms per MMBtu).
// =====================================================================
const _MMBTU_TO_KWH = 293.07;
const _BTU_PER_KWH = 3412;
const _THERMS_PER_MMBTU = 10;

// dims: in { seasonal_load_mmbtu: M L^2 T^-2, hspf: dimensionless, rate_kwh: dimensionless, afue: dimensionless, rate_therm: dimensionless } out: { hp_kwh: M L^2 T^-2, hp_cost: dimensionless, resistance_kwh: M L^2 T^-2, resistance_cost: dimensionless, gas_therms: M L^2 T^-2, gas_cost: dimensionless }
export function computeHeatPumpSeasonalEnergy({ seasonal_load_mmbtu = 0, hspf = 0, rate_kwh = 0, afue = 0.95, rate_therm = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(seasonal_load_mmbtu > 0)) return { error: "Seasonal heating load must be positive (MMBtu)." };
  if (!(hspf > 0)) return { error: "HSPF must be positive." };
  if (!(afue > 0 && afue <= 1)) return { error: "AFUE must be over 0 and up to 1." };
  if (rate_kwh < 0 || rate_therm < 0) return { error: "Rates must be non-negative." };
  const hp_kwh = seasonal_load_mmbtu * 1000 / hspf; // HSPF is Btu/Wh = kBtu/kWh, 1 MMBtu = 1000 kBtu
  const hp_cost = rate_kwh > 0 ? hp_kwh * rate_kwh : null;
  const resistance_kwh = seasonal_load_mmbtu * 1e6 / _BTU_PER_KWH;
  const resistance_cost = rate_kwh > 0 ? resistance_kwh * rate_kwh : null;
  const gas_therms = rate_therm > 0 ? seasonal_load_mmbtu * _THERMS_PER_MMBTU / afue : null;
  const gas_cost = rate_therm > 0 ? gas_therms * rate_therm : null;
  return {
    hp_kwh, hp_cost, resistance_kwh, resistance_cost, gas_therms, gas_cost,
    note: "AHRI 210/240 HSPF (season Btu delivered per Wh input) and the standard fuel-cost comparison (gas therms = load / AFUE, resistance at COP 1). The HSPF is the rated regional value (Region IV; a colder region delivers less, and the field seasonal COP depends on the actual climate and controls). The seasonal heating load comes from a Manual J plus degree-days or metered history, and the gas comparison uses the delivered efficiency AFUE, not the steady-state efficiency. An operating-cost estimate, not a metered bill.",
  };
}
export const heatPumpSeasonalEnergyExample = { inputs: { seasonal_load_mmbtu: 60, hspf: 9, rate_kwh: 0.15, afue: 0.95, rate_therm: 1.50 } };
HVAC_RENDERERS["heat-pump-seasonal-energy"] = _rEnv({
  citation: "Citation: AHRI 210/240 HSPF (season Btu delivered per Wh) and the standard fuel-cost comparison gas therms = load / AFUE, resistance at COP 1 (by name). HSPF is the rated regional value; the gas side uses the delivered AFUE. An operating-cost estimate, not a metered bill.",
  example: heatPumpSeasonalEnergyExample.inputs,
  fields: [
    { key: "seasonal_load_mmbtu", label: "Seasonal heating load (MMBtu)", kind: "number" , attrs: { min: "0" } },
    { key: "hspf", label: "Heat-pump HSPF", kind: "number" , attrs: { min: "0" } },
    { key: "rate_kwh", label: "Electric rate ($/kWh, 0 = skip the cost)", kind: "number" , attrs: { min: "0" } },
    { key: "afue", label: "Furnace AFUE (0-1)", kind: "number", whenBlank: 0.95 , attrs: { min: "0" } },
    { key: "rate_therm", label: "Gas rate ($/therm, 0 = skip gas)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "hp", id: "hpse-out-hp", label: "Heat pump", value: (r) => fmt(r.hp_kwh, 0) + " kWh" + (r.hp_cost === null ? " (enter electric rate)" : " = $" + fmt(r.hp_cost, 0) + "/season") },
    { key: "res", id: "hpse-out-res", label: "Resistance heat", value: (r) => fmt(r.resistance_kwh, 0) + " kWh" + (r.resistance_cost === null ? " (enter electric rate)" : " = $" + fmt(r.resistance_cost, 0) + "/season") },
    { key: "gas", id: "hpse-out-gas", label: "Gas furnace", value: (r) => r.gas_cost === null ? "(enter gas rate)" : fmt(r.gas_therms, 0) + " " + (fmt(r.gas_therms, 0) === "1" ? "therm" : "therms") + " = $" + fmt(r.gas_cost, 0) + "/season" },
    { key: "n", id: "hpse-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeHeatPumpSeasonalEnergy,
 attrs: { min: "0" } });

// dims: in { rate_kwh: dimensionless, rate_therm: dimensionless, afue: dimensionless, cop_now: dimensionless } out: { gas_per_mmbtu: dimensionless, hp_per_mmbtu: dimensionless, cop_switch: dimensionless }
export function computeDualFuelBalancePoint({ rate_kwh = 0, rate_therm = 0, afue = 0.95, cop_now = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(rate_kwh > 0)) return { error: "Electric rate must be positive ($/kWh)." };
  if (!(rate_therm > 0)) return { error: "Gas rate must be positive ($/therm)." };
  if (!(afue > 0 && afue <= 1)) return { error: "AFUE must be over 0 and up to 1." };
  if (!(cop_now > 0)) return { error: "Heat-pump COP must be positive." };
  const gas_per_mmbtu = _THERMS_PER_MMBTU / afue * rate_therm;
  const hp_per_mmbtu = _MMBTU_TO_KWH / cop_now * rate_kwh;
  const cop_switch = _MMBTU_TO_KWH * rate_kwh / gas_per_mmbtu;
  const run_hp = hp_per_mmbtu <= gas_per_mmbtu;
  const verdict = run_hp
    ? "Run the heat pump - it is the cheaper source at this COP"
    : "Switch to gas - below the economic switchover COP the furnace is cheaper";
  return {
    gas_per_mmbtu, hp_per_mmbtu, cop_switch, run_hp, verdict,
    note: "Delivered-Btu fuel-cost comparison: heat-pump $/MMBtu = 293.07 / COP x rate_kwh, gas $/MMBtu = 10 / AFUE x rate_therm, switchover COP where the two are equal. The switchover COP maps to an outdoor temperature only through the specific unit's COP-vs-temperature curve (from AHRI ratings or the heat-pump-cold-capacity tile). The comparison is on operating cost only (it ignores equipment wear, defrost, and comfort), and the gas side uses the delivered AFUE. An economic setpoint aid, not a controls-commissioning procedure.",
  };
}
export const dualFuelBalancePointExample = { inputs: { rate_kwh: 0.15, rate_therm: 1.50, afue: 0.95, cop_now: 2.5 } };
HVAC_RENDERERS["dual-fuel-balance-point"] = _rEnv({
  citation: "Citation: delivered-Btu fuel-cost comparison heat-pump $/MMBtu = 293.07 / COP x rate_kwh, gas $/MMBtu = 10 / AFUE x rate_therm, switchover COP where equal (by name). The switchover COP maps to a temperature only through the unit's COP curve. An economic setpoint aid, not a controls procedure.",
  example: dualFuelBalancePointExample.inputs,
  fields: [
    { key: "rate_kwh", label: "Electric rate ($/kWh)", kind: "number" , attrs: { min: "0" } },
    { key: "rate_therm", label: "Gas rate ($/therm)", kind: "number" , attrs: { min: "0" } },
    { key: "afue", label: "Furnace AFUE (0-1)", kind: "number", whenBlank: 0.95 , attrs: { min: "0" } },
    { key: "cop_now", label: "Heat-pump COP at current temp", kind: "number" },
  ],
  outputs: [
    { key: "gas", id: "dfbp-out-gas", label: "Gas delivered cost", value: (r) => "$" + fmt(r.gas_per_mmbtu, 2) + "/MMBtu" },
    { key: "hp", id: "dfbp-out-hp", label: "Heat-pump delivered cost", value: (r) => "$" + fmt(r.hp_per_mmbtu, 2) + "/MMBtu" },
    { key: "cop", id: "dfbp-out-cop", label: "Economic switchover COP", value: (r) => fmt(r.cop_switch, 2) },
    { key: "v", id: "dfbp-out-v", label: "Verdict", value: (r) => r.verdict },
    { key: "n", id: "dfbp-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDualFuelBalancePoint,
 attrs: { min: "0" } });

// dims: in { cap_47_btuh: M L^2 T^-3, cap_17_btuh: M L^2 T^-3, design_temp_f: T, design_load_btuh: M L^2 T^-3 } out: { slope: M L^2 T^-3, cap_design: M L^2 T^-3, shortfall: M L^2 T^-3, aux_kw: M L^2 T^-3 }
export function computeHeatPumpColdCapacity({ cap_47_btuh = 0, cap_17_btuh = 0, design_temp_f = null, design_load_btuh = 0 } = {}) {
  // Swapped rating points gave a unit whose capacity ROSE as it got colder.
  if (Number(cap_17_btuh) > Number(cap_47_btuh)) return { error: "The 17 F capacity cannot exceed the 47 F capacity; check that the two rating points are not swapped." };
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  // 0 F is a real reading, so a blank temperature cannot stand in for it.
  if (design_temp_f === null || design_temp_f === undefined || design_temp_f === "") return { error: "Enter the outdoor design temperature (F)." };
  if (!(cap_47_btuh > 0) || !(cap_17_btuh > 0)) return { error: "Rated capacities must be positive (Btu/h)." };
  if (!(design_load_btuh > 0)) return { error: "Design heating load must be positive (Btu/h)." };
  const slope = (cap_47_btuh - cap_17_btuh) / (47 - 17); // 47 and 17 are the fixed AHRI rating points
  const cap_design = Math.max(0, cap_17_btuh + slope * (design_temp_f - 17));
  const clamped = cap_17_btuh + slope * (design_temp_f - 17) < 0;
  const shortfall = Math.max(0, design_load_btuh - cap_design);
  const aux_kw = shortfall / _BTU_PER_KWH;
  const covers = shortfall === 0;
  return {
    slope, cap_design, shortfall, aux_kw, covers, clamped,
    note: "AHRI 210/240 low-temperature rating points (the 47 F and 17 F integrated heating capacities) with a linear capacity-versus-temperature interpolation. The two rated points come from the manufacturer's expanded performance data - a cold-climate / variable-capacity unit holds capacity far better than a linear extrapolation of a single-speed unit suggests, so prefer a published low-temperature data point over extrapolation when a conversion hinges on it. The design load and design temperature come from a Manual J; defrost and cycling trim the field capacity. A sizing check, not a performance guarantee.",
  };
}
export const heatPumpColdCapacityExample = { inputs: { cap_47_btuh: 36000, cap_17_btuh: 22000, design_temp_f: 5, design_load_btuh: 30000 } };
HVAC_RENDERERS["heat-pump-cold-capacity"] = _rEnv({
  citation: "Citation: AHRI 210/240 low-temperature rating points (47 F and 17 F integrated heating capacities) and a linear capacity-versus-temperature interpolation (by name). Prefer a published low-temperature data point over extrapolation. A sizing check, not a performance guarantee.",
  example: heatPumpColdCapacityExample.inputs,
  fields: [
    { key: "cap_47_btuh", label: "Rated capacity at 47 F (Btu/h)", kind: "number" , attrs: { min: "0" } },
    { key: "cap_17_btuh", label: "Rated capacity at 17 F (Btu/h)", kind: "number" , attrs: { min: "0" } },
    { key: "design_temp_f", label: "Outdoor design temp (°F)", kind: "number", required: true },
    { key: "design_load_btuh", label: "Design heating load (Btu/h)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "cap", id: "hpcc-out-cap", label: "Delivered capacity at design", value: (r) => fmt(r.cap_design, 0) + " Btu/h" + (r.clamped ? " (clamped to 0)" : "") },
    { key: "short", id: "hpcc-out-short", label: "Shortfall vs design load", value: (r) => fmt(r.shortfall, 0) + " Btu/h" },
    { key: "aux", id: "hpcc-out-aux", label: "Auxiliary heat needed", value: (r) => r.covers ? "None (heat pump covers the load)" : fmt(r.aux_kw, 2) + " kW" },
    { key: "n", id: "hpcc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeHeatPumpColdCapacity,
 attrs: { min: "0" } });

// =====================================================================
// spec-v239..v241: compressed-air energy batch (Group C). The three levers
// of a plant's most expensive utility: the cost of its leaks (DOE load/unload
// test), the isentropic power to make the air, and the savings from dropping
// the discharge pressure. Named constants: k = 1.4 (air); 0.004364 =
// 144/33,000 unit constant; 0.746 kW/hp.
// =====================================================================
const _K_AIR = 1.4;
const _HP_UNIT_CONST = 0.004364; // 144 in^2/ft^2 over 33,000 ft-lb/min/hp
const _KW_PER_HP = 0.746;

// dims: in { compressor_cfm: L^3 T^-1, load_min: T, unload_min: T, specific_power: M L^2 T^-3, run_hours: T, rate_kwh: dimensionless } out: { leak_fraction: dimensionless, leak_cfm: L^3 T^-1, leak_kw: M L^2 T^-3, annual_kwh: M L^2 T^-2, annual_cost: dimensionless }
export function computeAirLeakCost({ compressor_cfm = 0, load_min = 0, unload_min = 0, specific_power = 22, run_hours = 8760, rate_kwh = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(compressor_cfm > 0)) return { error: "Compressor capacity must be positive (cfm)." };
  if (!(specific_power > 0)) return { error: "Specific power must be positive (kW/100cfm)." };
  if (!(run_hours > 0)) return { error: "Run hours must be positive." };
  if (load_min < 0 || unload_min < 0) return { error: "Loaded and unloaded times must be non-negative." };
  if (!(load_min + unload_min > 0)) return { error: "Total cycle time must be positive." };
  if (rate_kwh < 0) return { error: "Energy rate must be non-negative." };
  const leak_fraction = load_min / (load_min + unload_min);
  const leak_cfm = compressor_cfm * leak_fraction;
  const leak_kw = leak_cfm * specific_power / 100;
  const annual_kwh = leak_kw * run_hours;
  const annual_cost = rate_kwh > 0 ? annual_kwh * rate_kwh : null;
  return {
    leak_fraction, leak_cfm, leak_kw, annual_kwh, annual_cost,
    note: "US DOE Compressed Air Challenge load/unload leak test: leak fraction = t_load / (t_load + t_unload), leak flow = fraction x compressor cfm, with the compressed-air specific-power convention (about 16-22 kW per 100 cfm at 100 psig (Compressed Air Challenge Sourcebook: 16-19 single-stage lubricant-injected screw, 15-17 two-stage, 17-22 lubricant-free; DOE Tip Sheet 3 uses 18)). The test is run with all production draw off so the only demand is the leaks; the loaded capacity is the compressor's actual delivered cfm at the operating pressure (not the nameplate); the specific power is the whole system's wire-to-air figure at its pressure; the run hours are the hours the compressor is energized. An estimate from a stopwatch test, not a metered audit.",
  };
}
export const airLeakCostExample = { inputs: { compressor_cfm: 500, load_min: 3, unload_min: 12, specific_power: 22, run_hours: 8760, rate_kwh: 0.10 } };
HVAC_RENDERERS["air-leak-cost"] = _rEnv({
  citation: "Citation: US DOE Compressed Air Challenge load/unload leak test (leak fraction = t_load / (t_load + t_unload), leak flow = fraction x cfm) and the ~16-22 kW per 100 cfm specific-power convention (CAC Sourcebook) (by name). Run with production off. An estimate from a stopwatch test, not a metered audit.",
  example: airLeakCostExample.inputs,
  fields: [
    { key: "compressor_cfm", label: "Compressor delivered capacity (cfm)", kind: "number" , attrs: { min: "0" } },
    { key: "load_min", label: "Loaded time over test cycles (min)", kind: "number" , attrs: { min: "0" } },
    { key: "unload_min", label: "Unloaded time over test cycles (min)", kind: "number" , attrs: { min: "0" } },
    { key: "specific_power", label: "Specific power (kW/100cfm)", kind: "number", whenBlank: 22 , attrs: { min: "0" } },
    { key: "run_hours", label: "Run hours/yr (energized)", kind: "number", whenBlank: 8760 , attrs: { min: "0" } },
    { key: "rate_kwh", label: "Energy rate ($/kWh, 0 = skip the cost)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "frac", id: "alc-out-frac", label: "Leak fraction", value: (r) => fmt(r.leak_fraction * 100, 1) + "%" },
    { key: "cfm", id: "alc-out-cfm", label: "Leak flow", value: (r) => fmt(r.leak_cfm, 1) + " cfm = " + fmt(r.leak_kw, 1) + " kW" },
    { key: "kwh", id: "alc-out-kwh", label: "Annual leak energy", value: (r) => fmt(r.annual_kwh, 0) + " kWh/yr" },
    { key: "cost", id: "alc-out-cost", label: "Annual leak cost", value: (r) => r.annual_cost === null ? "(enter energy rate)" : "$" + fmt(r.annual_cost, 0) + "/yr" },
    { key: "n", id: "alc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAirLeakCost,
 attrs: { min: "0" } });

// dims: in { free_air_cfm: L^3 T^-1, inlet_psia: M L^-1 T^-2, discharge_psig: M L^-1 T^-2, overall_eff: dimensionless, run_hours: T, rate_kwh: dimensionless } out: { theo_hp: M L^2 T^-3, input_kw: M L^2 T^-3, annual_kwh: M L^2 T^-2, annual_cost: dimensionless, p2_abs: M L^-1 T^-2 }
export function computeCompressedAirPower({ free_air_cfm = 0, inlet_psia = 14.7, discharge_psig = 0, overall_eff = 0.75, run_hours = 4000, rate_kwh = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(free_air_cfm > 0)) return { error: "Free-air flow must be positive (cfm)." };
  if (!(inlet_psia > 0)) return { error: "Inlet pressure must be positive (psia)." };
  if (!(run_hours > 0)) return { error: "Run hours must be positive." };
  // Gauge pressure is relative to the LOCAL atmosphere, which for a
  // compressor drawing site air is the inlet pressure (12.2 psia at 5,000
  // ft); until 2026-09-19 sea-level 14.7 was added regardless.
  const p2_abs = discharge_psig + inlet_psia;
  if (!(p2_abs > inlet_psia)) return { error: "Discharge pressure must be above the inlet." };
  if (!(overall_eff > 0 && overall_eff <= 1)) return { error: "Overall efficiency must be over 0 and up to 1." };
  if (rate_kwh < 0) return { error: "Energy rate must be non-negative." };
  const theo_hp = _HP_UNIT_CONST * inlet_psia * free_air_cfm * (_K_AIR / (_K_AIR - 1)) * ((p2_abs / inlet_psia) ** ((_K_AIR - 1) / _K_AIR) - 1);
  const input_kw = theo_hp * _KW_PER_HP / overall_eff;
  const annual_kwh = input_kw * run_hours;
  const annual_cost = rate_kwh > 0 ? annual_kwh * rate_kwh : null;
  return {
    p2_abs, theo_hp, input_kw, annual_kwh, annual_cost,
    note: "Single-stage adiabatic (isentropic) compression power: hp = 0.004364 x P1 x Q x (k/(k-1)) x [(P2/P1)^((k-1)/k) - 1], with P in psia, Q in cfm free air, k = 1.4. This is the ideal single-stage isentropic work - a real compressor needs more, so the overall efficiency divides the ideal down to the wire, and multi-staging with intercooling beats single stage above roughly 100 psig. The free-air flow is referenced to intake conditions and the discharge is the absolute pressure at the compressor. A sizing and cost estimate, not a compressor selection.",
  };
}
export const compressedAirPowerExample = { inputs: { free_air_cfm: 100, inlet_psia: 14.7, discharge_psig: 100, overall_eff: 0.75, run_hours: 4000, rate_kwh: 0.10 } };
HVAC_RENDERERS["compressed-air-power"] = _rEnv({
  citation: "Citation: single-stage adiabatic (isentropic) compression power hp = 0.004364 x P1 x Q x (k/(k-1)) x [(P2/P1)^((k-1)/k) - 1], P in psia, Q in cfm free air, k = 1.4 (by name). Ideal work divided by the overall efficiency; multi-stage beats single stage above ~100 psig. A sizing and cost estimate, not a compressor selection.",
  example: compressedAirPowerExample.inputs,
  fields: [
    { key: "free_air_cfm", label: "Free-air flow at intake (cfm)", kind: "number" , attrs: { min: "0" } },
    { key: "inlet_psia", label: "Inlet pressure (psia)", kind: "number", whenBlank: 14.7 , attrs: { min: "0" } },
    { key: "discharge_psig", label: "Discharge pressure (psig)", kind: "number" , attrs: { min: "0" } },
    { key: "overall_eff", label: "Overall wire-to-air efficiency (0-1)", kind: "number", whenBlank: 0.75 , attrs: { min: "0" } },
    { key: "run_hours", label: "Run hours/yr", kind: "number", whenBlank: 4000 , attrs: { min: "0" } },
    { key: "rate_kwh", label: "Energy rate ($/kWh, 0 = skip the cost)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "hp", id: "cap-out-hp", label: "Theoretical power", value: (r) => fmt(r.theo_hp, 1) + " hp" },
    { key: "kw", id: "cap-out-kw", label: "Input power (wire)", value: (r) => fmt(r.input_kw, 1) + " kW" },
    { key: "kwh", id: "cap-out-kwh", label: "Annual energy", value: (r) => fmt(r.annual_kwh, 0) + " kWh/yr" },
    { key: "cost", id: "cap-out-cost", label: "Annual cost", value: (r) => r.annual_cost === null ? "(enter energy rate)" : "$" + fmt(r.annual_cost, 0) + "/yr" },
    { key: "n", id: "cap-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeCompressedAirPower,
 attrs: { min: "0" } });

// dims: in { current_psig: M L^-1 T^-2, reduced_psig: M L^-1 T^-2, inlet_psia: M L^-1 T^-2, input_kw: M L^2 T^-3, run_hours: T, rate_kwh: dimensionless } out: { pct_saved: dimensionless, kw_saved: M L^2 T^-3, annual_kwh: M L^2 T^-2, annual_savings: dimensionless }
export function computeAirPressureSetpointSavings({ current_psig = 0, reduced_psig = 0, inlet_psia = 14.7, input_kw = 0, run_hours = 6000, rate_kwh = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(inlet_psia > 0)) return { error: "Inlet pressure must be positive (psia)." };
  if (!(input_kw > 0)) return { error: "Current input power must be positive (kW)." };
  if (!(run_hours > 0)) return { error: "Run hours must be positive." };
  if (!(reduced_psig > 0)) return { error: "Reduced discharge must be above zero gauge." };
  if (!(reduced_psig < current_psig)) return { error: "Reduced pressure must be below the current pressure." };
  if (rate_kwh < 0) return { error: "Energy rate must be non-negative." };
  const exp = (_K_AIR - 1) / _K_AIR;
  const work_current = ((current_psig + inlet_psia) / inlet_psia) ** exp - 1;
  const work_reduced = ((reduced_psig + inlet_psia) / inlet_psia) ** exp - 1;
  // The saved FRACTION drives the kW; the tile reports a PERCENT, because
  // the key says pct and 268 of the catalog's 278 percent outputs are on a
  // 0-100 scale. Returning 0.0707 under `pct_saved` made the static page
  // print "Percent energy saved 0.0707297" -- read as 0.07%, not 7.07%.
  const saved_fraction = 1 - work_reduced / work_current;
  const pct_saved = saved_fraction * 100;
  const kw_saved = input_kw * saved_fraction;
  const annual_kwh = kw_saved * run_hours;
  const annual_savings = rate_kwh > 0 ? annual_kwh * rate_kwh : null;
  return {
    pct_saved, kw_saved, annual_kwh, annual_savings,
    note: "Isentropic compression-power ratio: percent saved = 1 - [(P_reduced/P1)^((k-1)/k) - 1] / [(P_current/P1)^((k-1)/k) - 1], which reproduces the DOE rule of roughly 0.5 percent of compressor energy per psi of reduction. The reduced setpoint must still hold the minimum pressure the tools need after system pressure drop (the point of a leak and piping fix is to allow the drop). The saving is on the compression energy that actually falls with pressure (an unloaded or modulating compressor may not capture all of it), and the ratio assumes single-stage isentropic behavior. An energy-savings estimate, not a metered result.",
  };
}
export const airPressureSetpointSavingsExample = { inputs: { current_psig: 120, reduced_psig: 105, inlet_psia: 14.7, input_kw: 50, run_hours: 6000, rate_kwh: 0.10 } };
HVAC_RENDERERS["air-pressure-setpoint-savings"] = _rEnv({
  citation: "Citation: isentropic compression-power ratio percent saved = 1 - [(P_reduced/P1)^((k-1)/k) - 1] / [(P_current/P1)^((k-1)/k) - 1], reproducing the DOE ~0.5 percent per psi rule (by name). The reduced setpoint must still hold the minimum tool pressure. An energy-savings estimate, not a metered result.",
  example: airPressureSetpointSavingsExample.inputs,
  fields: [
    { key: "current_psig", label: "Current discharge setpoint (psig)", kind: "number" , attrs: { min: "0" } },
    { key: "reduced_psig", label: "Proposed lower setpoint (psig)", kind: "number" , attrs: { min: "0" } },
    { key: "inlet_psia", label: "Inlet pressure (psia)", kind: "number", whenBlank: 14.7 , attrs: { min: "0" } },
    { key: "input_kw", label: "Current compressor input (kW)", kind: "number" , attrs: { min: "0" } },
    { key: "run_hours", label: "Run hours/yr", kind: "number", whenBlank: 6000 , attrs: { min: "0" } },
    { key: "rate_kwh", label: "Energy rate ($/kWh, 0 = skip the cost)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "pct", id: "apss-out-pct", label: "Percent energy saved", value: (r) => fmt(r.pct_saved, 2) + "%" },
    { key: "kw", id: "apss-out-kw", label: "Power saved", value: (r) => fmt(r.kw_saved, 2) + " kW" },
    { key: "kwh", id: "apss-out-kwh", label: "Annual energy saved", value: (r) => fmt(r.annual_kwh, 0) + " kWh/yr" },
    { key: "save", id: "apss-out-save", label: "Annual savings", value: (r) => r.annual_savings === null ? "(enter energy rate)" : "$" + fmt(r.annual_savings, 0) + "/yr" },
    { key: "n", id: "apss-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAirPressureSetpointSavings,
 attrs: { min: "0" } });

// =====================================================================
// spec-v275..v277: ventilation-and-recovery batch (Group C). The three
// ways the trade meets a ventilation requirement without oversizing the
// equipment behind it: recover (the ERV/HRV pre-tempers incoming outdoor
// air off the leaving exhaust), temper (the makeup-air unit heats the
// outdoor air an exhaust hood pulls in), modulate (the CO2-setpoint
// demand-controlled ventilation rate). Sea-level psychrometric constants:
// 1.08 = 60 x 0.075 x 0.24 (sensible), 0.68 = 60 x 0.075 x (1061/1.0)/7000
// (latent, humidity ratio in gr/lb).
// =====================================================================

// dims: in { cfm: L^3 T^-1, t_oa_F: T, t_ra_F: T, eps_s: dimensionless } out: { dT_F: T, t_leave_F: T, Q_s_btuh: M L^2 T^-3, Q_noerv_btuh: M L^2 T^-3, Q_resid_btuh: M L^2 T^-3 }
export function computeErvSensibleRecovery({ cfm = 0, t_oa_F = null, t_ra_F = null, eps_s = 0.75 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  // 0 F is a real reading, so a blank temperature cannot stand in for it.
  if ([t_oa_F, t_ra_F].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the outdoor and return air temperatures (F)." };
  t_oa_F = Number(t_oa_F);
  if (!(cfm > 0)) return { error: "Ventilation airflow must be positive (cfm)." };
  if (!(eps_s >= 0 && eps_s <= 1)) return { error: "Sensible effectiveness must be between 0 and 1." };
  const dT_F = t_ra_F - t_oa_F;
  const t_leave_F = t_oa_F + eps_s * dT_F;
  const Q_s_btuh = 1.08 * cfm * eps_s * dT_F;
  const Q_noerv_btuh = 1.08 * cfm * dT_F;
  const Q_resid_btuh = Q_noerv_btuh - Q_s_btuh;
  return {
    dT_F, t_leave_F, Q_s_btuh, Q_noerv_btuh, Q_resid_btuh,
    note: "ASHRAE Standard 84 / AHRI 1060 sensible effectiveness: T_leaving = T_oa + eps_s x (T_ra - T_oa); recovered sensible load Q_s = 1.08 x CFM x eps_s x (T_ra - T_oa) with the sea-level constant 1.08 = 60 x 0.075 x 0.24. A positive Q_s is heating recovered in winter, a negative Q_s is sensible cooling relieved in summer; equal outdoor and return temperatures recover nothing (zero, not an error). Assumes balanced (equal supply and exhaust) airflow at the manufacturer's rated effectiveness - no part-load, frosting, or defrost derate, no latent (enthalpy) recovery, and no fan or pressure-drop penalty. A design aid, not the manufacturer's certified performance data.",
  };
}
export const ervSensibleRecoveryExample = { inputs: { cfm: 200, t_oa_F: 10, t_ra_F: 70, eps_s: 0.75 } };
HVAC_RENDERERS["erv-sensible-recovery"] = _rEnv({
  citation: "Citation: ASHRAE Standard 84 / AHRI 1060 sensible-effectiveness definition (eps_s = (T_leaving - T_oa) / (T_ra - T_oa)) and the recovered sensible load Q_s = 1.08 x CFM x eps_s x dT (by name). Balanced flow at the rated effectiveness, sensible only. A design aid, not the manufacturer's certified data.",
  example: ervSensibleRecoveryExample.inputs,
  fields: [
    { key: "cfm", label: "Balanced ventilation airflow (cfm)", kind: "number" },
    { key: "t_oa_F", label: "Outdoor air temperature (°F)", kind: "number", required: true },
    { key: "t_ra_F", label: "Return/exhaust air temperature (°F)", kind: "number", required: true },
    { key: "eps_s", label: "Rated sensible effectiveness (0-1)", kind: "number", default: 0.75 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "dt", id: "esr-out-dt", label: "Available temperature difference", value: (r) => fmt(r.dT_F, 1) + " F" },
    { key: "tl", id: "esr-out-tl", label: "Outdoor air leaving the core", value: (r) => fmt(r.t_leave_F, 1) + " F" },
    { key: "qs", id: "esr-out-qs", label: "Recovered sensible load", value: (r) => fmt(r.Q_s_btuh, 0) + " Btu/h" },
    { key: "qno", id: "esr-out-qno", label: "OA load with no recovery", value: (r) => fmt(r.Q_noerv_btuh, 0) + " Btu/h" },
    { key: "qr", id: "esr-out-qr", label: "Residual OA load for the plant", value: (r) => fmt(r.Q_resid_btuh, 0) + " Btu/h" },
    { key: "n", id: "esr-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeErvSensibleRecovery,
});

// dims: in { cfm: L^3 T^-1, t_oa_F: T, t_target_F: T, eta: dimensionless, w_oa_gr: dimensionless, w_target_gr: dimensionless } out: { dT_F: T, Q_s_btuh: M L^2 T^-3, Q_l_btuh: M L^2 T^-3, Q_t_btuh: M L^2 T^-3, input_btuh: M L^2 T^-3 }
export function computeMuaTemperingLoad({ cfm = 0, t_oa_F = 0, t_target_F = 0, eta = 0.80, w_oa_gr = 0, w_target_gr = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  // A blank temperature read as 0 F tempered air nobody measured.
  if ([t_oa_F, t_target_F].some((x) => x === null || x === "")) return { error: "Enter the outdoor air and target supply temperatures (F)." };
  if (!(cfm > 0)) return { error: "Makeup airflow must be positive (cfm)." };
  if (!(eta > 0 && eta <= 1)) return { error: "Thermal efficiency must be over 0 and up to 1." };
  if (w_oa_gr < 0 || w_target_gr < 0) return { error: "Humidity ratios must be non-negative (gr/lb)." };
  const dT_F = t_target_F - t_oa_F;
  // A target BELOW the outdoor air is a cooling MUA: the sensible and the dehumidifying latent are
  // both heat REMOVED and add. Until 2026-10-02 the signed sensible (negative) cancelled the latent:
  // 2,000 cfm 95 -> 55 F, 120 -> 65 gr/lb read -11,600 Btu/h total instead of 161,200.
  const cooling = dT_F < 0;
  const Q_s_btuh = 1.08 * cfm * Math.abs(dT_F);
  // The latent term is a magnitude that ADDS in both directions: drying on a cooling unit, and
  // humidifying on a heating one (water evaporated is heat added). Until 2026-10-10 the signed
  // latent subtracted: a winter unit humidifying 10 -> 40 gr/lb read 56,400 Btu/h where 138,000 is
  // the load, and a cooling unit with a humid target could read a negative coil.
  if (cooling && w_target_gr > w_oa_gr) return { error: "A cooling coil cannot leave the air wetter than it entered; check the target humidity ratio." };
  const Q_l_btuh = 0.68 * cfm * Math.abs(w_oa_gr - w_target_gr);
  const Q_t_btuh = Q_s_btuh + Q_l_btuh;
  const input_btuh = cooling ? 0 : Q_s_btuh / eta;
  return {
    dT_F, Q_s_btuh, Q_l_btuh, Q_t_btuh, input_btuh,
    mode: cooling ? "cooling: size the coil for the total; there is no burner input" : "heating",
    note: (cooling ? "COOLING MUA: the target is below the outdoor air, so the sensible and latent loads are heat removed and the total is the coil load; the burner input is zero. " : "") + "ASHRAE Fundamentals psychrometric loads at sea level: sensible Q_s = 1.08 x CFM x dT, latent Q_l = 0.68 x CFM x dW (gr/lb), total Q_t = Q_s + Q_l; the gas/heater input is the sensible load over the thermal efficiency. IMC 508 requires makeup air roughly equal to the exhaust. Leave both humidity ratios at zero for a heating-only MUA (latent = 0). Sea-level air density (no altitude derate), makeup CFM equal to the exhaust, delivery at the target temperature; duct and cabinet losses, fan heat, and hood capture efficiency excluded. A design aid, not the mechanical engineer's stamped design.",
  };
}
export const muaTemperingLoadExample = { inputs: { cfm: 2000, t_oa_F: 20, t_target_F: 65, eta: 0.80 } };
HVAC_RENDERERS["mua-tempering-load"] = _rEnv({
  citation: "Citation: ASHRAE Fundamentals sensible Q_s = 1.08 x CFM x dT and latent Q_l = 0.68 x CFM x dW (gr/lb) tempering loads with the IMC 508 makeup-air-equals-exhaust requirement (by name). Sea-level constants, neutral supply target, no duct losses. A design aid, not the engineer's stamped design.",
  example: muaTemperingLoadExample.inputs,
  fields: [
    { key: "cfm", label: "Makeup airflow (cfm, = exhaust)", kind: "number" , attrs: { min: "0" } },
    { key: "t_oa_F", label: "Outdoor air temperature (°F)", kind: "number", required: true },
    { key: "t_target_F", label: "Target supply temperature (°F)", kind: "number", required: true },
    { key: "eta", label: "Heater thermal efficiency (0-1)", kind: "number", whenBlank: 0.8 , attrs: { min: "0" } },
    { key: "w_oa_gr", label: "Outdoor humidity ratio (gr/lb, optional)", kind: "number" },
    { key: "w_target_gr", label: "Target humidity ratio (gr/lb, optional)", kind: "number" },
  ],
  outputs: [
    { key: "dt", id: "mua-out-dt", label: "Temperature rise", value: (r) => fmt(r.dT_F, 1) + " F" },
    { key: "qs", id: "mua-out-qs", label: "Sensible tempering load", value: (r) => fmt(r.Q_s_btuh, 0) + " Btu/h" },
    { key: "ql", id: "mua-out-ql", label: "Latent load", value: (r) => fmt(r.Q_l_btuh, 0) + " Btu/h" },
    { key: "qt", id: "mua-out-qt", label: "Total load", value: (r) => fmt(r.Q_t_btuh, 0) + " Btu/h" },
    { key: "in", id: "mua-out-in", label: "Required heater input", value: (r) => fmt(r.input_btuh, 0) + " Btu/h" },
    { key: "n", id: "mua-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeMuaTemperingLoad,
 attrs: { min: "0" } });

// dims: in { n: dimensionless, co2_set_ppm: dimensionless, co2_oa_ppm: dimensionless, gen_cfm: L^3 T^-1 } out: { Q_person_cfm: L^3 T^-1, Q_total_cfm: L^3 T^-1, co2_check_ppm: dimensionless }
export function computeDcvCo2Ventilation({ n = 0, co2_set_ppm = 0, co2_oa_ppm = 400, gen_cfm = 0.0106 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  co2_oa_ppm = Number(co2_oa_ppm);
  if (!(n > 0)) return { error: "Occupancy must be positive." };
  if (!(gen_cfm > 0)) return { error: "Per-person CO2 generation must be positive (cfm)." };
  if (co2_oa_ppm < 0) return { error: "Outdoor CO2 must be non-negative (ppm)." };
  if (!(co2_set_ppm > co2_oa_ppm)) return { error: "The setpoint must exceed the outdoor CO2 - no finite airflow can hold a setpoint at or below the outdoor concentration." };
  const dC_frac = (co2_set_ppm - co2_oa_ppm) / 1e6;
  const Q_person_cfm = gen_cfm / dC_frac;
  const Q_total_cfm = Q_person_cfm * n;
  const co2_check_ppm = co2_oa_ppm + (gen_cfm / Q_person_cfm) * 1e6;
  return {
    Q_person_cfm, Q_total_cfm, co2_check_ppm,
    note: "Steady-state single-zone CO2 mass balance: C_in = C_oa + N / Q, solved for the per-person outdoor airflow Q = N / (C_set - C_oa) with the concentrations as volume fractions; the sedentary office generation rate is about 0.0106 cfm per person. This is the equilibrium (fully mixed) airflow that eventually holds the setpoint, not the transient buildup or decay time; one zone at one occupancy and a fixed metabolic rate. ASHRAE 62.1 treats CO2 as an indicator of occupant bioeffluents - the Ventilation Rate Procedure and the engineer of record govern the minimum outdoor air. A design and commissioning aid.",
  };
}
export const dcvCo2VentilationExample = { inputs: { n: 20, co2_set_ppm: 1100, co2_oa_ppm: 400, gen_cfm: 0.0106 } };
HVAC_RENDERERS["dcv-co2-ventilation"] = _rEnv({
  citation: "Citation: steady-state single-zone CO2 mass balance C_in = C_oa + N/Q, solved as Q = N / (C_set - C_oa), with the ASHRAE 62.1 CO2-as-indicator note and a sedentary generation of about 0.0106 cfm/person (by name). Equilibrium airflow, one fully mixed zone. The ASHRAE 62.1 rate procedure governs the minimum.",
  example: dcvCo2VentilationExample.inputs,
  fields: [
    { key: "n", label: "Occupancy (people)", kind: "number" , attrs: { min: "0" } },
    { key: "co2_set_ppm", label: "Indoor CO2 setpoint (ppm)", kind: "number" , attrs: { min: "0" } },
    { key: "co2_oa_ppm", label: "Outdoor CO2 (ppm)", kind: "number", default: 400 , attrs: { min: "0" } },
    { key: "gen_cfm", label: "CO2 generation per person (cfm)", kind: "number", whenBlank: 0.0106 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "qp", id: "dcv-out-qp", label: "Outdoor airflow per person", value: (r) => fmt(r.Q_person_cfm, 1) + " cfm/person" },
    { key: "qt", id: "dcv-out-qt", label: "Total outdoor airflow", value: (r) => fmt(r.Q_total_cfm, 0) + " cfm" },
    { key: "chk", id: "dcv-out-chk", label: "Steady-state CO2 back-check", value: (r) => fmt(r.co2_check_ppm, 0) + " ppm" },
    { key: "n", id: "dcv-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDcvCo2Ventilation,
 attrs: { min: "0" } });

// =====================================================================
// spec-v305..v307: pump-and-fluid fundamentals batch (Group C). The
// pieces the friction and pump tiles use internally but never expose:
// the Reynolds number and regime, the hydronic system flow from load and
// delta-T, and the pump specific speed and impeller type.
// =====================================================================

// dims: in { v_fps: L T^-1, d_in: L, nu: L^2 T^-1 } out: { re: dimensionless }
export function computeReynoldsNumberPipe({ v_fps = 0, d_in = 0, nu = 1.21e-5 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(v_fps > 0)) return { error: "Velocity must be positive (ft/s)." };
  if (!(d_in > 0)) return { error: "Diameter must be positive (in)." };
  if (!(nu > 0)) return { error: "Kinematic viscosity must be positive (ft^2/s)." };
  const re = (v_fps * (d_in / 12)) / nu;
  const regime = re < 2300 ? "laminar (Re < 2,300; f = 64/Re, loss linear in velocity)" : (re <= 4000 ? "transitional (2,300-4,000; unstable, avoid designing here)" : "turbulent (Re > 4,000; the regime the Hazen-Williams / Colebrook friction tiles assume)");
  return {
    re, regime,
    note: "Reynolds number Re = V D / nu (= rho V D / mu), the velocity times diameter over kinematic viscosity, sorting full pipe flow into laminar (below ~2,300), transitional (~2,300 to 4,000), and turbulent (above ~4,000). Nearly all trade piping is turbulent, which is why the friction tiles' Hazen-Williams and Colebrook forms apply. A 60 degF water kinematic viscosity is about 1.21e-5 ft^2/s (1.13 centistokes); the value is temperature- and fluid-dependent, so provide it for the fluid and temperature at hand. Circular full pipe; this does not itself compute the friction factor or head loss. An engineering aid; the fluid property data at the operating condition govern.",
  };
}
export const reynoldsNumberPipeExample = { inputs: { v_fps: 6, d_in: 2, nu: 1.21e-5 } };
HVAC_RENDERERS["reynolds-number-pipe"] = _rEnv({
  citation: "Citation: Reynolds number Re = V D / nu, the pipe-flow transition bands (laminar below ~2,300, turbulent above ~4,000), and a 60 degF water kinematic viscosity of about 1.21e-5 ft^2/s, by name. Full circular pipe; the friction factor is colebrook-friction-factor. An engineering aid; the fluid property data govern.",
  example: reynoldsNumberPipeExample.inputs,
  fields: [
    { key: "v_fps", label: "Mean flow velocity (ft/s)", kind: "number" },
    { key: "d_in", label: "Inside diameter (in)", kind: "number" , attrs: { min: "0" } },
    { key: "nu", label: "Kinematic viscosity (ft²/s)", kind: "number", default: 1.21e-5 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "re", id: "rnp-out-re", label: "Reynolds number", value: (r) => fmt(r.re, 0) },
    { key: "rg", id: "rnp-out-rg", label: "Flow regime", value: (r) => r.regime },
    { key: "n", id: "rnp-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeReynoldsNumberPipe,
});

// dims: in { load: M L^2 T^-3, unit_tons: M L^2 T^-3, dt_f: T, factor: dimensionless } out: { q_btuh: M L^2 T^-3, gpm: L^3 T^-1 }
export function computeHydronicGpmDeltat({ load = 0, unit_tons = 0, dt_f = 0, factor = 500 } = {}) {
  if (![0, 1, "0", "1", true, false].includes(unit_tons)) return { error: "The load unit flag is 0 (Btu/h) or 1 (tons)." };
  unit_tons = unit_tons === 1 || unit_tons === "1" || unit_tons === true ? 1 : 0;
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(load > 0)) return { error: "Load must be positive." };
  if (!(dt_f > 0)) return { error: "Design delta-T must be positive (degF)." };
  if (!(factor > 0)) return { error: "The fluid factor must be positive (500 water; about 470 at 30% propylene glycol, from glycol-fluid-factor)." };
  const is_tons = unit_tons === 1;
  const q_btuh = is_tons ? load * 12000 : load;
  const gpm = q_btuh / (factor * dt_f);
  return {
    q_btuh, gpm,
    note: "Water-side heat transport Q = 500 x GPM x dT (500 = 8.33 lb/gal x 60 min/h x 1.0 Btu/lb-degF for water), rearranged to the design flow GPM = Q / (500 dT); for chilled water the shortcut is GPM = 24 tons/dT (12,000/500 = 24). The delta-T is the lever: a wide design delta-T shrinks the flow, pump, and pipe for the same load. Pure water at the sea-level factor (adjust for glycol via the fluid factor, about 470 at 30% propylene glycol and lower at 40 to 50%; glycol-fluid-factor gives it for a concentration and temperature); assumes the full load is carried by the entered delta-T (no bypass or primary/secondary decoupling), and does not size the pump head (pump-tdh does), the pipe, or the coil. A design aid; the mechanical engineer of record's design governs.",
  };
}
export const hydronicGpmDeltatExample = { inputs: { load: 10, unit_tons: 1, dt_f: 10, factor: 500 } };
HVAC_RENDERERS["hydronic-gpm-deltat"] = _rEnv({
  citation: "Citation: hydronic flow GPM = Q / (500 dT) from Q = 500 GPM dT (500 = 8.33 x 60 x 1.0 for water), the chilled-water form GPM = 24 tons/dT, and the glycol-lowered factor, by name. Pure water, full load on the delta-T; the pump head is pump-tdh. A design aid; the mechanical engineer of record governs.",
  example: hydronicGpmDeltatExample.inputs,
  fields: [
    { key: "load", label: "Load (Btu/h, or tons if unit set to 1)", kind: "number" , attrs: { min: "0" } },
    { key: "unit_tons", label: "Load unit (0 = Btu/h, 1 = tons)", kind: "number", default: 0 , attrs: { min: "0" } },
    { key: "dt_f", label: "Design delta-T (degF)", kind: "number" },
    { key: "factor", label: "Fluid factor (500 water, about 470 for 30% PG)", kind: "number", default: 500 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "q", id: "hgd-out-q", label: "Load", value: (r) => fmt(r.q_btuh, 0) + " Btu/h" },
    { key: "gpm", id: "hgd-out-gpm", label: "Design system flow", value: (r) => fmt(r.gpm, 1) + " gpm" },
    { key: "n", id: "hgd-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeHydronicGpmDeltat,
 attrs: { min: "0" } });

// dims: in { n_rpm: T^-1, q_gpm: L^3 T^-1, h_ft: L } out: { ns: dimensionless }
export function computePumpSpecificSpeed({ n_rpm = 0, q_gpm = 0, h_ft = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(n_rpm > 0)) return { error: "Pump speed must be positive (rpm)." };
  if (!(q_gpm > 0)) return { error: "Flow at BEP must be positive (gpm)." };
  if (!(h_ft > 0)) return { error: "Head per stage must be positive (ft)." };
  const ns = (n_rpm * Math.sqrt(q_gpm)) / Math.pow(h_ft, 0.75);
  const impeller = ns < 2000 ? "radial (high head, low flow; the building-service centrifugal norm)" : (ns <= 4500 ? "mixed flow (moderate head and flow)" : "axial (low head, high flow)");
  return {
    ns, impeller,
    note: "US pump specific speed Ns = N sqrt(Q) / H^(3/4) (N rpm, Q gpm at the best-efficiency point, H ft per stage - divide total head by the number of stages), the dimensionless-in-practice index that classifies the impeller geometry a duty calls for: roughly radial below ~2,000, mixed flow ~2,000 to 4,500, axial above ~4,500. The head-to-flow ratio, not the size, sets the wheel type; the H^(3/4) denominator makes a low-head high-flow duty jump families. The customary dimensional US form (not the dimensionless or metric nq); the suction specific speed Nss (a separate NPSH-margin index) is pump-suction-specific-speed, and this does not select a specific pump. An engineering aid; the pump manufacturer's curves govern.",
  };
}
export const pumpSpecificSpeedExample = { inputs: { n_rpm: 1750, q_gpm: 500, h_ft: 100 } };
HVAC_RENDERERS["pump-specific-speed"] = _rEnv({
  citation: "Citation: US pump specific speed Ns = N sqrt(Q) / H^(3/4) (rpm, gpm at BEP, ft/stage) and the impeller-type bands (radial below ~2,000, mixed ~2,000-4,500, axial above ~4,500), Hydraulic Institute convention, by name. US dimensional form; the suction specific speed Nss is separate. An engineering aid; the manufacturer's curves govern.",
  example: pumpSpecificSpeedExample.inputs,
  fields: [
    { key: "n_rpm", label: "Pump speed N (rpm)", kind: "number" , attrs: { min: "0" } },
    { key: "q_gpm", label: "Flow at BEP Q (gpm)", kind: "number" , attrs: { min: "0" } },
    { key: "h_ft", label: "Head per stage H (ft)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "ns", id: "pss-out-ns", label: "Specific speed Ns", value: (r) => fmt(r.ns, 0) },
    { key: "imp", id: "pss-out-imp", label: "Indicative impeller type", value: (r) => r.impeller },
    { key: "n", id: "pss-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computePumpSpecificSpeed,
 attrs: { min: "0" } });

// dims: in { n_rpm: T^-1, q_gpm: L^3 T^-1, npshr_ft: L } out: { nss: dimensionless }
export function computePumpSuctionSpecificSpeed({ n_rpm = 0, q_gpm = 0, npshr_ft = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(n_rpm > 0)) return { error: "Pump speed must be positive (rpm)." };
  if (!(q_gpm > 0)) return { error: "Flow at BEP must be positive (gpm)." };
  if (!(npshr_ft > 0)) return { error: "Required NPSH must be positive (ft)." };
  const nss = (n_rpm * Math.sqrt(q_gpm)) / Math.pow(npshr_ft, 0.75);
  const band = nss < 8500 ? "within the traditional Hydraulic Institute 8,500 design guideline" : (nss < 11000 ? "above 8,500 - manage against suction recirculation and wear" : "above ~11,000 - a documented reliability concern; review the suction design");
  return {
    nss, band,
    note: "US pump suction specific speed Nss = N sqrt(Q) / NPSHr^(3/4) (N rpm, Q gpm at the best-efficiency point - use half the total for a double-suction impeller - NPSHr the required NPSH in ft), the same definitional form as the specific speed Ns but with the required NPSH in place of head: it indexes how hard the pump works its suction. The Hydraulic Institute design guideline caps Nss near 8,500; above it (and especially above ~11,000) a pump shows suction-recirculation damage and shorter life at part-load. The customary dimensional US form; this is a screening index, not an NPSH-margin calculation (NPSHa vs NPSHr) or a pump selection. An engineering aid; the pump manufacturer's curves and a real NPSH-margin check govern.",
  };
}
export const pumpSuctionSpecificSpeedExample = { inputs: { n_rpm: 1750, q_gpm: 2000, npshr_ft: 25 } };
HVAC_RENDERERS["pump-suction-specific-speed"] = _rEnv({
  citation: "Citation: US pump suction specific speed Nss = N sqrt(Q) / NPSHr^(3/4) (rpm, gpm at BEP, ft) and the Hydraulic Institute design guidelines (~8,500 traditional limit, ~11,000 reliability threshold), by name. Q is the BEP flow (half the total for a double-suction impeller); US dimensional form. A screening index, not an NPSH-margin calculation; the manufacturer's curves govern.",
  example: pumpSuctionSpecificSpeedExample.inputs,
  fields: [
    { key: "n_rpm", label: "Pump speed N (rpm)", kind: "number" , attrs: { min: "0" } },
    { key: "q_gpm", label: "Flow at BEP Q (gpm, half total if double-suction)", kind: "number" , attrs: { min: "0" } },
    { key: "npshr_ft", label: "Required NPSH at that flow (ft)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "nss", id: "psss-out-nss", label: "Suction specific speed Nss", value: (r) => fmt(r.nss, 0) },
    { key: "band", id: "psss-out-band", label: "Reliability read", value: (r) => r.band },
    { key: "n", id: "psss-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computePumpSuctionSpecificSpeed,
 attrs: { min: "0" } });

// =====================================================================
// spec-v329..v331: building-energy batch (Group C). The whole-house
// numbers the single-assembly tiles never roll up: the building heat-loss
// coefficient UA, the annual heating energy from UA and degree-days, and
// the through-wall condensation gradient.
// =====================================================================

// dims: in { assemblies: dimensionless, cfm_inf: L^3 T^-1, dt_f: T } out: { cond: M L^2 T^-3, ua_inf: M L^2 T^-3, ua: M L^2 T^-3, design_load: M L^2 T^-3 }
export function computeBuildingUa({ assemblies, cfm_inf = 0, dt_f = 0 } = {}) {
  const _g = _finiteGuardEnv({ cfm_inf, dt_f }); if (_g) return _g;
  if (!Array.isArray(assemblies) || assemblies.length < 1) return { error: "Enter at least one envelope assembly (area, R-value)." };
  if (cfm_inf < 0) return { error: "Infiltration airflow cannot be negative (cfm)." };
  let cond = 0;
  for (const a of assemblies) {
    if (!a || !Number.isFinite(a.area) || !Number.isFinite(a.r)) return { error: "Each assembly needs a finite area and R-value." };
    if (!(a.area > 0)) return { error: "Each assembly area must be positive (ft^2)." };
    if (!(a.r > 0)) return { error: "Each assembly R-value must be positive." };
    cond += a.area / a.r;
  }
  const ua_inf = 1.08 * cfm_inf;
  const ua = cond + ua_inf;
  const design_load = dt_f > 0 ? ua * dt_f : null;
  return {
    cond, ua_inf, ua, design_load,
    note: "Whole-building heat-loss coefficient UA = sum(A_i/R_i) + 1.08 x CFM, in Btu/h per degF, with the infiltration conductance from the sensible-air constant 1.08 = 60 x 0.075 x 0.24 and the design load Q = UA x dT. It sums the entered assemblies and a single infiltration airflow (convert ACH50 to natural infiltration via an LBL/N-factor first, or enter the natural cfm), uses clear-field assembly R-values (thermal bridging is captured only to the extent each R_i already accounts for it), and does not add the latent, ground-coupling, or solar terms. An energy-audit aid, not a stamped Manual J; the ACCA Manual J / RESNET analysis governs.",
  };
}
export const buildingUaExample = { inputs: { assemblies: [{ area: 1200, r: 17 }, { area: 1500, r: 38 }, { area: 200, r: 3 }, { area: 1500, r: 19 }], cfm_inf: 50, dt_f: 70 } };
function _v329renderBuildingUa(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: whole-building heat-loss coefficient UA = sum(A/R) + 1.08 x CFM, the infiltration conductance from 1.08 = 60 x 0.075 x 0.24, and the design load Q = UA x dT, ASHRAE Fundamentals / RESNET basis, by name. Sensible only; enter the natural infiltration cfm. An energy-audit aid, not a stamped Manual J.";
  const asm = makeTextarea("Assemblies, one per line as area_ft2,R-value", "bua-asm", { rows: "4" });
  asm.input.value = "1200,17\n1500,38\n200,3\n1500,19";
  const cfm = makeNumber("Natural infiltration (cfm)", "bua-cfm", { step: "any", min: "0" });
  const dt = makeNumber("Design temperature difference (F, optional)", "bua-dt", { step: "any", min: "0" });
  for (const f of [asm, cfm, dt]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { asm.input.value = "1200,17\n1500,38\n200,3\n1500,19"; cfm.input.value = "50"; dt.input.value = "70"; update(); });
  const oCond = makeOutputLine(outputRegion, "Conduction + infiltration conductance", "bua-out-cond");
  const oUa = makeOutputLine(outputRegion, "Heat-loss coefficient UA", "bua-out-ua");
  const oLoad = makeOutputLine(outputRegion, "Design heating load", "bua-out-load");
  const oNote = makeOutputLine(outputRegion, "Note", "bua-out-note");
  function parse(text) {
    const out = [];
    for (const raw of String(text).split("\n")) {
      const line = raw.trim(); if (!line) continue;
      const p = line.split(",").map((s) => Number(s.trim()));
      // A third field (a thousands comma: "1,200,17") was ignored until 2026-11-15, so the line read as 1 and 200.
      if (p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
      out.push({ area: p[0], r: p[1] });
    }
    return out;
  }
  const update = debounce(() => {
    const list = parse(asm.input.value);
    if (list === null) { oCond.textContent = "Each line must be area_ft2,R-value: two numbers, no thousands commas (1200,17)."; oUa.textContent = "-"; oLoad.textContent = "-"; oNote.textContent = "-"; return; }
    const r = computeBuildingUa({ assemblies: list, cfm_inf: Number(cfm.input.value) || 0, dt_f: Number(dt.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["assemblies", "cfm_inf", "dt_f"], r);
    if (r.error) { oCond.textContent = r.error; oUa.textContent = "-"; oLoad.textContent = "-"; oNote.textContent = "-"; return; }
    oCond.textContent = fmt(r.cond, 1) + " + " + fmt(r.ua_inf, 1) + " Btu/h-F";
    oUa.textContent = fmt(r.ua, 1) + " Btu/h-F";
    oLoad.textContent = r.design_load === null ? "- (enter a design dT)" : fmt(r.design_load, 0) + " Btu/h";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [asm.input, cfm.input, dt.input]) f.addEventListener("input", update);
}
HVAC_RENDERERS["building-ua"] = _v329renderBuildingUa;

// dims: in { ua_btuhf: M L^2 T^-3, hdd: T, eff: dimensionless, fuel: dimensionless, price: dimensionless } out: { q_mmbtu: M L^2 T^-2, fuel_units: dimensionless, cost: dimensionless }
export function computeDegreeDayEnergy({ ua_btuhf = 0, hdd = 0, eff, fuel = "gas", price = 0 } = {}) {
  if (!Object.hasOwn({ gas: 1, oil: 1, electric: 1 }, String(fuel))) return { error: "Fuel must be gas (therm), oil (gal), or electric (kWh)." };
  if (Number(eff) > 10) return { error: "Efficiency is a fraction (AFUE 0.80) or a COP (about 2 to 5), not a percent." };
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  if (!(ua_btuhf > 0)) return { error: "The heat-loss coefficient UA must be positive (Btu/h-F)." };
  if (!(hdd > 0)) return { error: "Heating degree-days must be positive (degF-days)." };
  // With nothing supplied, electric resistance is 1.00 by definition (the 3,412 Btu/kWh
  // constant IS the full-conversion figure); combustion equipment keeps the 0.80 starting
  // point, since AFUE is equipment-specific. An explicitly entered 0 stays an error.
  if (eff === undefined || eff === null) eff = fuel === "electric" ? 1.0 : 0.80;
  if (!(eff > 0)) return { error: "Efficiency (AFUE or COP) must be positive." };
  if (price < 0) return { error: "Fuel price cannot be negative." };
  const per_unit = { gas: 1e5, oil: 138500, electric: 3412 };
  const unit_btu = per_unit[fuel];
  if (!unit_btu) return { error: "Fuel must be gas (therm), oil (gal), or electric (kWh)." };
  const unit_label = { gas: "therms", oil: "gal", electric: "kWh" }[fuel];
  const q_btu = 24 * hdd * ua_btuhf;
  const fuel_btu = q_btu / eff;
  const fuel_units = fuel_btu / unit_btu;
  const cost = fuel_units * price;
  return {
    q_mmbtu: q_btu / 1e6, fuel_units, unit_label, cost,
    note: "Degree-day annual heating energy Q = 24 x HDD x UA (base-65 degF heating degree-days), the fuel = Q/efficiency, and the cost = fuel x unit price, with 1 therm = 100,000 Btu, 1 gal fuel oil ~ 138,500 Btu, and 1 kWh = 3,412 Btu. With no efficiency entered, electric defaults to 1.00 (resistance) and combustion to 0.80; a heat pump is entered as its COP. The energy scales directly with UA, so a 20% envelope improvement is a 20% lower bill. This is the base-65 steady-state degree-day method - a variable-base method with the building's actual balance point (balance-point finds it) is more accurate, and it ignores internal and solar gains that lower the true balance point; it takes UA and local HDD as entered and adds no cooling, latent, or domestic-hot-water energy. An estimate, not a utility-bill-calibrated model; actual consumption depends on occupancy, weather, and gains.",
  };
}
export const degreeDayEnergyExample = { inputs: { ua_btuhf: 500, hdd: 5000, eff: 0.80, fuel: "gas", price: 1.20 } };
function _v330renderDegreeDayEnergy(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: degree-day annual heating energy Q = 24 x HDD x UA (base-65 degF), fuel = Q/efficiency, with 1 therm = 100,000 Btu / 1 gal oil ~ 138,500 Btu / 1 kWh = 3,412 Btu, ASHRAE degree-day / RESNET basis, by name. Steady-state, no gains, heating only. An estimate, not a calibrated model.";
  const ua = makeNumber("Heat-loss coefficient UA (Btu/h-F)", "dde-ua", { step: "any", min: "0" });
  const hdd = makeNumber("Heating degree-days (base 65 F)", "dde-hdd", { step: "any", min: "0" });
  // Blank uses the compute's fuel default (1.00 electric resistance, 0.80 combustion); a
  // prefilled 0.80 ran electric resistance at 80% until 2026-10-03.
  const eff = makeNumber("System efficiency (AFUE or COP; blank = 1.00 electric, 0.80 fuel)", "dde-eff", { step: "any", min: "0" });
  const fuel = makeSelect("Fuel", "dde-fuel", [
    { value: "gas", label: "Gas (therms)" },
    { value: "oil", label: "Fuel oil (gal)" },
    { value: "electric", label: "Electric (kWh)" },
  ]);
  const price = makeNumber("Fuel unit price ($/unit, optional)", "dde-price", { step: "any", min: "0" });
  inputRegion.appendChild(ua.wrap); inputRegion.appendChild(hdd.wrap); inputRegion.appendChild(eff.wrap); inputRegion.appendChild(fuel.wrap); inputRegion.appendChild(price.wrap);
  attachExampleButton(inputRegion, () => { ua.input.value = "500"; hdd.input.value = "5000"; eff.input.value = "0.80"; fuel.select.value = "gas"; price.input.value = "1.20"; update(); });
  const oQ = makeOutputLine(outputRegion, "Delivered heating energy", "dde-out-q");
  const oFuel = makeOutputLine(outputRegion, "Fuel use", "dde-out-fuel");
  const oCost = makeOutputLine(outputRegion, "Annual cost", "dde-out-cost");
  const oNote = makeOutputLine(outputRegion, "Note", "dde-out-note");
  const update = debounce(() => {
    const r = computeDegreeDayEnergy({ ua_btuhf: Number(ua.input.value) || 0, hdd: Number(hdd.input.value) || 0, eff: eff.input.value === "" ? undefined : Number(eff.input.value), fuel: fuel.select.value, price: Number(price.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["ua_btuhf", "hdd", "eff", "fuel", "price"], r);
    if (r.error) { oQ.textContent = r.error; oFuel.textContent = "-"; oCost.textContent = "-"; oNote.textContent = "-"; return; }
    oQ.textContent = fmt(r.q_mmbtu, 1) + " MMBtu/yr";
    oFuel.textContent = fmt(r.fuel_units, 0) + " " + r.unit_label + "/yr";
    oCost.textContent = (Number(price.input.value) || 0) > 0 ? "$" + fmt(r.cost, 0) + "/yr" : "- (enter a price)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [ua.input, hdd.input, eff.input, price.input]) f.addEventListener("input", update);
  fuel.select.addEventListener("change", update);
}
HVAC_RENDERERS["degree-day-energy"] = _v330renderDegreeDayEnergy;

// dims: in { r_inside: dimensionless, r_outside: dimensionless, t_in_f: T, t_out_f: T, rh_in_pct: dimensionless } out: { t_plane_f: T, t_dew_f: T, margin_f: T }
export function computeWallCondensationGradient({ r_inside = 0, r_outside = 0, t_in_f = null, t_out_f = null, rh_in_pct = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  // 0 F is a real reading, so a blank temperature cannot stand in for it.
  if ([t_in_f, t_out_f].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the indoor and outdoor air temperatures (F)." };
  if (!(r_inside > 0)) return { error: "The inside R-value (warm side to the plane) must be positive." };
  if (!(r_outside > 0)) return { error: "The outside R-value (beyond the plane) must be positive." };
  if (!(rh_in_pct > 0 && rh_in_pct <= 100)) return { error: "Indoor relative humidity must be over 0 and up to 100%." };
  const r_total = r_inside + r_outside;
  const t_plane_f = t_in_f - (r_inside / r_total) * (t_in_f - t_out_f);
  // Magnus dew point of the indoor air.
  const t_in_c = (t_in_f - 32) / 1.8;
  const a = 17.625, b = 243.04;
  const gamma = Math.log(rh_in_pct / 100) + (a * t_in_c) / (b + t_in_c);
  const dew_c = (b * gamma) / (a - gamma);
  const t_dew_f = dew_c * 1.8 + 32;
  const margin_f = t_plane_f - t_dew_f;
  const condensing = margin_f <= 1e-9;
  return {
    t_plane_f, t_dew_f, margin_f, condensing,
    note: "One-dimensional steady-state wall condensation screen: temperature drops across an assembly in proportion to R-value, so the interface temperature is T_plane = T_in - (R_inside/R_total)(T_in - T_out), and condensation forms wherever that plane sits at or below the interior air's Magnus dew point. Warming the plane - by adding continuous exterior insulation, which raises R_outside and shifts the ratio - keeps the structural sheathing above the dew point, the whole point of the ratio rule. This is a 1-D steady-state gradient (no thermal bridging, air movement, or vapor-diffusion/transient moisture accumulation, which a Glaser or hygrothermal model adds), uses the interior air's dew point moderated by any vapor retarder, and is a screen. A building-science aid, not a substitute for a hygrothermal (WUFI-type) analysis; the assembly's vapor control governs.",
  };
}
export const wallCondensationGradientExample = { inputs: { r_inside: 13.5, r_outside: 4, t_in_f: 70, t_out_f: 20, rh_in_pct: 40 } };
HVAC_RENDERERS["wall-condensation-gradient"] = _rEnv({
  citation: "Citation: R-proportional interface temperature T_plane = T_in - (R_inside/R_total)(T_in - T_out), the Magnus dew point of the indoor air, and the condensation criterion T_plane <= T_dew, by name. 1-D steady-state screen, no vapor diffusion. A building-science aid, not a hygrothermal analysis.",
  example: wallCondensationGradientExample.inputs,
  fields: [
    { key: "r_inside", label: "R-value warm side to the plane", kind: "number" },
    { key: "r_outside", label: "R-value beyond the plane", kind: "number" },
    { key: "t_in_f", label: "Indoor air temperature (°F)", kind: "number", required: true },
    { key: "t_out_f", label: "Outdoor air temperature (°F)", kind: "number", required: true },
    { key: "rh_in_pct", label: "Indoor relative humidity (%)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "tp", id: "wcg-out-tp", label: "Condensation-plane temperature", value: (r) => fmt(r.t_plane_f, 1) + " F" },
    { key: "td", id: "wcg-out-td", label: "Indoor dew point", value: (r) => fmt(r.t_dew_f, 1) + " F" },
    { key: "m", id: "wcg-out-m", label: "Margin to dew point", value: (r) => fmt(r.margin_f, 1) + " F - " + (r.condensing ? "CONDENSING" : "dry") },
    { key: "n", id: "wcg-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeWallCondensationGradient,
});

// ===================== spec-v441..v443: HVAC energy-recovery / hydronic / economizer trio (Group C) =====================

// dims: in { cfm: L^3 T^-1, effectiveness: dimensionless, h_outdoor: L^2 T^-2, h_return: L^2 T^-2 } out: { q_total_btuh: M L^2 T^-3, h_supply: L^2 T^-2 }
export function computeErvTotalEnthalpyRecovery({ cfm = 0, effectiveness = 0, h_outdoor = 0, h_return = 0 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  const q = Number(cfm) || 0;
  const eff = Number(effectiveness) || 0;
  const hoa = Number(h_outdoor);
  const hra = Number(h_return);
  if (!(q > 0)) return { error: "Ventilation airflow must be positive (cfm)." };
  if (!(eff > 0 && eff <= 1)) return { error: "Effectiveness must be between 0 and 1." };
  if (!Number.isFinite(hoa) || !Number.isFinite(hra)) return { error: "Enter valid enthalpies (Btu/lb)." };
  // Moist-air enthalpy (0 Btu/lb at 0 F dry air) is about -31 for the coldest air ever recorded and about 120 for saturated air at 120 F.
  if ([hoa, hra].some((h) => h < -35 || h > 200)) return { error: "Air enthalpy must be from -35 to 200 Btu/lb (moist air, 0 at 0 F dry air); check the units (kJ/kg is about 2.3 times Btu/lb)." };
  const q_total_btuh = 4.5 * q * eff * (hoa - hra);
  const h_supply = hoa - eff * (hoa - hra);
  return {
    q_total_btuh, h_supply, cooling: q_total_btuh > 0,
    note: "ERV total (enthalpy) recovery: Q = 4.5 x CFM x effectiveness x (h_outdoor - h_return) Btu/hr, and the air leaving the wheel toward the space is h_supply = h_outdoor - effectiveness x (h_outdoor - h_return). In summer the outdoor air is more energetic than the return, so the wheel pre-cools and dries the incoming air (a positive Q, a cooling recovery that offloads the coil); in winter it pre-warms and humidifies it (a negative Q, a heating recovery). The effectiveness is the wheel's total-energy rating at the design airflow. Feed the two enthalpies from moist-air-enthalpy. A design aid; the ERV manufacturer's rated effectiveness governs.",
  };
}
export const ervTotalEnthalpyRecoveryExample = { inputs: { cfm: 1000, effectiveness: 0.75, h_outdoor: 38, h_return: 28 } };
HVAC_RENDERERS["erv-total-enthalpy-recovery"] = _rEnv({
  citation: "Citation: ERV total (enthalpy) recovery (ASHRAE Handbook - Fundamentals / AHRI 1060): Q = 4.5 x CFM x effectiveness x (h_outdoor - h_return) Btu/hr, supply enthalpy = h_outdoor - effectiveness x (h_outdoor - h_return). Positive Q is a summer cooling recovery, negative a winter heating recovery. A design aid; the ERV's rated effectiveness governs.",
  example: ervTotalEnthalpyRecoveryExample.inputs,
  fields: [
    { key: "cfm", label: "Ventilation airflow through the ERV (cfm)", kind: "number" , attrs: { min: "0" } },
    { key: "effectiveness", label: "Enthalpy (total-energy) effectiveness (0-1)", kind: "number" , attrs: { min: "0" } },
    { key: "h_outdoor", label: "Outdoor-air enthalpy (Btu/lb)", kind: "number", attrs: { step: "any", min: "-35", max: "200" } },
    { key: "h_return", label: "Return/exhaust-air enthalpy (Btu/lb)", kind: "number", attrs: { step: "any", min: "-35", max: "200" } },
  ],
  outputs: [
    { key: "q", id: "erv-out-q", label: "Total energy recovered", value: (r) => (r.cooling ? "" : "heating: ") + fmt(Math.abs(r.q_total_btuh), 0) + " Btu/hr" + (r.cooling ? " (cooling recovery)" : "") },
    { key: "h", id: "erv-out-h", label: "Supply-air enthalpy leaving the wheel", value: (r) => fmt(r.h_supply, 2) + " Btu/lb" },
    { key: "n", id: "erv-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeErvTotalEnthalpyRecovery,
 attrs: { min: "0" } });

// EN 1264's basic characteristic for a heated floor, q = 8.92 (dT_K)^1.1 W/m^2,
// converted exactly to Btu/hr-ft^2 with dT in F: 1.4812. Until 2026-09-18 this
// used 2, the US LINEAR rule's coefficient (about 2 Btu/hr-ft^2 per F), under
// EN 1264's 1.1 exponent -- a pairing no source prints, 35% high at 15 F.
const _RADIANT_FLOOR_COEF = 8.92 * (3600 / 1055.05585262 * 0.09290304) / Math.pow(1.8, 1.1);
// dims: in { mode: dimensionless, t_surface_f: T, t_room_f: T, q_target: M T^-3 } out: { q_btuh_ft2: M T^-3, t_surface_out_f: T }
export function computeRadiantFloorOutput({ mode = "surface_to_q", t_surface_f = 0, t_room_f = 70, q_target = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (mode !== "surface_to_q" && mode !== "q_to_surface") return { error: "Mode must be surface_to_q or q_to_surface." };
  if (t_room_f === null || t_room_f === "" || !(Number(t_room_f) >= 40 && Number(t_room_f) <= 95)) return { error: "Enter the room air temperature, 40 to 95 F." };
  const room = Number(t_room_f);
  if (!Number.isFinite(room)) return { error: "Enter a valid room temperature (F)." };
  if (mode === "q_to_surface") {
    const q = Number(q_target) || 0;
    if (!(q > 0)) return { error: "Target output must be positive (Btu/hr-ft^2)." };
    const t_surface_out_f = room + Math.pow(q / _RADIANT_FLOOR_COEF, 1 / 1.1);
    return {
      mode, q_btuh_ft2: q, t_surface_out_f, comfort_ok: t_surface_out_f <= 85,
      note: "Radiant floor heat output (EN 1264: q = 1.481 x (T_surface - T_room)^1.1 Btu/hr-ft^2, 8.92 W/m^2 per K^1.1): here solved inverse for the mean floor surface temperature that delivers the target output. The 85 F comfort limit caps the output at about 29 Btu/hr-ft^2 for a 70 F room (EN 1264 puts the floor limit near 100 W/m^2, 32 Btu/hr-ft^2); a higher load needs supplemental heat or a warmer design condition, not a hotter floor. The output scales with the surface-to-room difference, set by the water temperature, tube spacing, and floor covering resistance (see radiant-loop-sizing for the tubing). A design aid; the panel manufacturer's ratings govern.",
    };
  }
  const surf = Number(t_surface_f);
  if (!Number.isFinite(surf)) return { error: "Enter a valid surface temperature (F)." };
  if (!(surf > room)) return { error: "Surface temperature must be above the room temperature." };
  const q_btuh_ft2 = _RADIANT_FLOOR_COEF * Math.pow(surf - room, 1.1);
  return {
    mode, q_btuh_ft2, t_surface_out_f: surf, comfort_ok: surf <= 85,
    note: "Radiant floor heat output: q = 1.481 x (T_surface - T_room)^1.1 Btu/hr-ft^2 (EN 1264: 8.92 W/m^2 per K^1.1), the combined convective-plus-radiant output of a warm floor. Comfort caps the mean surface temperature at about 85 F (a warmer floor is uncomfortable underfoot), which limits the output to roughly 29 Btu/hr-ft^2 in a 70 F room; a higher load needs more floor area or supplemental heat. The surface temperature follows from the water temperature, tube spacing, and floor covering (see radiant-loop-sizing). A design aid; the panel manufacturer's ratings govern.",
  };
}
export const radiantFloorOutputExample = { inputs: { mode: "surface_to_q", t_surface_f: 85, t_room_f: 70, q_target: 0 } };
function _v442renderRadiantFloorOutput(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Radiant floor heat output q = 1.481 x (T_surface - T_room)^1.1 Btu/hr-ft^2 (EN 1264: 8.92 W/m^2 per K^1.1), with the ~85 F mean-surface comfort limit (~29 Btu/hr-ft^2 in a 70 F room). A design aid; the panel manufacturer's ratings govern.";
  const mode = makeSelect("Solve for", "rfo-mode", [
    { value: "surface_to_q", label: "Output from a surface temperature" },
    { value: "q_to_surface", label: "Surface temperature for a target output" },
  ]);
  inputRegion.appendChild(mode.wrap);
  const surf = makeNumber("Floor mean surface temperature (°F)", "rfo-surf", { step: "any" });
  const room = makeNumber("Room air temperature (°F)", "rfo-room", { step: "any", value: "70" });
  const qt = makeNumber("Target output (Btu/hr-ft²)", "rfo-qt", { step: "any", min: "0" });
  for (const f of [surf, room, qt]) inputRegion.appendChild(f.wrap);
  const oQ = makeOutputLine(outputRegion, "Heat output", "rfo-out-q");
  const oS = makeOutputLine(outputRegion, "Mean surface temperature", "rfo-out-s");
  const oNote = makeOutputLine(outputRegion, "Note", "rfo-out-n");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  function sync() { const inv = mode.select.value === "q_to_surface"; surf.wrap.style.display = inv ? "none" : ""; qt.wrap.style.display = inv ? "" : "none"; }
  const update = debounce(() => {
    const r = computeRadiantFloorOutput({ mode: mode.select.value, t_surface_f: readNum(surf.input), t_room_f: readNum(room.input), q_target: readNum(qt.input) }); stepsFor(outputRegion, inputRegion, ["mode", "t_surface_f", "t_room_f", "q_target"], r);
    if (r.error) { oQ.textContent = r.error; oS.textContent = "-"; oNote.textContent = ""; return; }
    oQ.textContent = fmt(r.q_btuh_ft2, 1) + " Btu/hr-ft^2";
    oS.textContent = fmt(r.t_surface_out_f, 1) + " F" + (r.comfort_ok ? " (within 85 F comfort limit)" : " -- OVER the 85 F comfort limit");
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  attachExampleButton(inputRegion, () => { mode.select.value = "surface_to_q"; surf.input.value = "85"; room.input.value = "70"; qt.input.value = "30"; sync(); update(); });
  mode.select.addEventListener("change", () => { sync(); update(); });
  for (const f of [surf, room, qt]) f.input.addEventListener("input", update);
  sync();
}
HVAC_RENDERERS["radiant-floor-output"] = _v442renderRadiantFloorOutput;

// ----- spec-v478: Hydronic Snowmelt Surface Load and Boiler Sizing (ASHRAE / Chapman) -----

// dims: in { s_inhr: L T^-1, t_air_f: T, wind_mph: L T^-1, rh_pct: dimensionless, ar: dimensionless, area_ft2: L^2, back_loss_pct: dimensionless } out: { p_av_inhg: M L^-1 T^-2, q_s: M T^-3, q_m: M T^-3, q_h: M T^-3, q_e: M T^-3, q_o: M T^-3, boiler_btu_hr: M L^2 T^-3, t_m_f: T, mbh: M L^2 T^-3 }
export function computeSnowmeltLoad({ s_inhr = 0, t_air_f = null, wind_mph = 0, rh_pct = 0, ar = 0.5, area_ft2 = 0, back_loss_pct = 20 } = {}) {
  const _g = _finiteGuardEnv(arguments[0]); if (_g) return _g;
  // 0 F is a real reading, so a blank temperature cannot stand in for it.
  if (t_air_f === null || t_air_f === undefined || t_air_f === "") return { error: "Enter the design air temperature (F)." };
  const TF = 33; // melting film temperature, F (Chapman / ASHRAE)
  if (!(s_inhr > 0)) return { error: "Design snowfall rate must be positive (in/hr water equivalent)." };
  if (!(t_air_f <= TF)) return { error: "Design air temperature must be at or below the 33 F melting film (the correlation is for snowfall conditions)." };
  if (!(rh_pct >= 0 && rh_pct <= 100)) return { error: "Relative humidity must be 0 to 100 percent." };
  if (wind_mph < 0) return { error: "Wind speed cannot be negative (mph)." };
  if (!(ar >= 0 && ar <= 1)) return { error: "Snow-free area ratio must be 0 to 1 (0 Class I, 0.5 Class II, 1 Class III)." };
  if (!(area_ft2 > 0)) return { error: "Heated slab area must be positive (ft^2)." };
  if (!(back_loss_pct >= 0 && back_loss_pct < 100)) return { error: "Back and edge losses must be 0 to 99 percent." };
  // Ambient vapor pressure from the Magnus saturation curve (hPa -> in Hg), times RH.
  const tc = (t_air_f - 32) / 1.8;
  const es_hpa = 6.1094 * Math.exp((17.625 * tc) / (tc + 243.04));
  const p_av_inhg = (rh_pct / 100) * es_hpa * 0.02953;
  const wind_fn = 0.0201 * wind_mph + 0.055;
  // Lund prints q_s = 2.6 s (32 - t_a): the snow is warmed to 32 F; 33 F is the film temperature used in
  // q_h and q_e only (this used 33 here until 2026-09-25, a small conservative overstatement).
  const q_s = 2.6 * s_inhr * Math.max(0, 32 - t_air_f);
  const q_m = 746 * s_inhr;
  const q_h = 11.4 * wind_fn * (TF - t_air_f);
  // h_fg = 1075.5 Btu/lb at the 33 F film (steam table); 0.188 in Hg = saturation at the film.
  const q_e = 1075.5 * wind_fn * Math.max(0, 0.188 - p_av_inhg);
  const q_o = q_s + q_m + ar * (q_h + q_e);
  const boiler_btu_hr = q_o * area_ft2 * (1 + back_loss_pct / 100);
  const t_m_f = 0.5 * q_o + TF;
  return { p_av_inhg, q_s, q_m, q_h, q_e, q_o, boiler_btu_hr, mbh: boiler_btu_hr / 1000, t_m_f };
}
export const snowmeltLoadExample = { inputs: { s_inhr: 0.1, t_air_f: 20, wind_mph: 10, rh_pct: 80, ar: 0.5, area_ft2: 500, back_loss_pct: 20 } };
HVAC_RENDERERS["snowmelt-load"] = _rEnv({
  citation: "Citation: ASHRAE Handbook (HVAC Applications, Snow Melting and Freeze Protection) steady-state surface flux q_o = q_s + q_m + A_r(q_h + q_e), with the Chapman (1956) IP component forms as printed in Lund, Pavement Snow Melting (Geo-Heat Center): q_s = 2.6 s (32 - t_a); q_m = 746 s; q_h = 11.4 (0.0201 V + 0.055)(33 - t_a); q_e = h_fg (0.0201 V + 0.055)(0.188 - p_av) with h_fg = 1075.5 Btu/lb at the 33 F film (steam table) and p_av from the Magnus curve times RH. A_r: 0 Class I residential, 0.5 Class II commercial, 1 Class III critical. Boiler = q_o x area x (1 + back loss), ~20% typical for an insulated slab back. Mean fluid roughly 0.5 q_o + 33 F (Chapman rule of thumb). A steady-state design flux for the chosen storm, not an annual energy; controls, idling, and glycol design follow the manufacturer's manual. A sizing aid, not a stamped hydronic design.",
  example: snowmeltLoadExample.inputs,
  fields: [
    { key: "s_inhr", label: "Snowfall rate, water equiv (in/hr)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "t_air_f", label: "Design air temperature (°F)", kind: "number", required: true, attrs: { step: "any" } },
    { key: "wind_mph", label: "Design wind speed (mph)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "rh_pct", label: "Relative humidity (%)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "ar", label: "Snow-free area ratio A_r (0 / 0.5 / 1)", kind: "number", default: 0.5, attrs: { step: "any", min: "0" } },
    { key: "area_ft2", label: "Heated slab area (ft²)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "back_loss_pct", label: "Back + edge losses (%)", kind: "number", default: 20, attrs: { step: "any", min: "0" } },
  ],
  outputs: [
    { key: "qo", id: "sml-out-qo", label: "Design surface flux q_o", value: (r) => fmt(r.q_o, 1) + " Btu/hr-ft^2" },
    { key: "cp", id: "sml-out-cp", label: "Components qs / qm / qh / qe", value: (r) => fmt(r.q_s, 1) + " / " + fmt(r.q_m, 1) + " / " + fmt(r.q_h, 1) + " / " + fmt(r.q_e, 1) },
    { key: "bl", id: "sml-out-bl", label: "Boiler output (with back loss)", value: (r) => fmt(r.boiler_btu_hr, 0) + " Btu/hr (" + fmt(r.mbh, 1) + " MBH)" },
    { key: "tm", id: "sml-out-tm", label: "Mean fluid temp (rule of thumb)", value: (r) => fmt(r.t_m_f, 0) + " F" },
  ],
  compute: computeSnowmeltLoad,
});

// dims: in { mode: dimensionless, h_outdoor: L^2 T^-2, h_return: L^2 T^-2, t_outdoor_f: T, setpoint_f: T } out: { enable: dimensionless, margin: dimensionless }
export function computeEconomizerEnthalpyChangeover({ mode = "differential_enthalpy", h_outdoor = null, h_return = null, t_outdoor_f = null, setpoint_f = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // An unknown mode used to run as differential enthalpy, and blank enthalpies returned ENABLE.
  if (!["differential_enthalpy", "fixed_drybulb", "differential_enthalpy_drybulb"].includes(mode)) return { error: "Mode must be differential_enthalpy, fixed_drybulb or differential_enthalpy_drybulb." };
  if (mode !== "fixed_drybulb" && [h_outdoor, h_return].some((x) => x === null || x === "")) return { error: "Enter the outdoor and return air enthalpies (Btu/lb)." };
  if (mode === "fixed_drybulb" && !(Number(setpoint_f) > 0)) return { error: "Enter the dry-bulb high-limit setpoint (F)." };
  // A blank outdoor dry-bulb read as 0 F and enabled free cooling.
  if (mode !== "differential_enthalpy" && (t_outdoor_f === null || t_outdoor_f === undefined || t_outdoor_f === "")) return { error: "Enter the outdoor dry-bulb temperature (F)." };
  if (mode === "fixed_drybulb") {
    const toa = Number(t_outdoor_f);
    const sp = Number(setpoint_f);
    if (!Number.isFinite(toa) || !Number.isFinite(sp)) return { error: "Enter valid temperatures (F)." };
    const enable = !(toa > sp); // 90.1 shuts off when TOA > the setpoint
    return {
      mode, enable, margin: sp - toa, unit: "F",
      note: "Fixed-dry-bulb economizer high-limit: enable free cooling when the outdoor dry-bulb is below the setpoint (commonly 65-75 F by climate zone, ASHRAE 90.1 Table 6.5.1.1.3), lock out above it. Simple and reliable but it ignores humidity, so in a humid climate it can bring in muggy air that the coil must then dehumidify. The differential-enthalpy mode is the more accurate high-limit where latent load matters. A control aid; the ASHRAE 90.1 high-limit for the climate zone and the equipment sequence govern.",
    };
  }
  const hoa = Number(h_outdoor);
  const hra = Number(h_return);
  if (!Number.isFinite(hoa) || !Number.isFinite(hra)) return { error: "Enter valid enthalpies (Btu/lb)." };
  // Moist-air enthalpy (0 Btu/lb at 0 F dry air) is about -31 for the coldest air ever recorded and about 120 for saturated air at 120 F.
  if ([hoa, hra].some((h) => h < -35 || h > 200)) return { error: "Air enthalpy must be from -35 to 200 Btu/lb (moist air, 0 at 0 F dry air); check the units (kJ/kg is about 2.3 times Btu/lb)." };
  if (mode === "differential_enthalpy_drybulb") {
    // ASHRAE 90.1-2013+ Table 6.5.1.1.3: "differential enthalpy with fixed dry-bulb" shuts off when
    // hOA > hRA OR TOA > 75 F (all zones). Added 2026-09-26 (Trane EN 44-2, Table 1).
    const toa = Number(t_outdoor_f);
    const sp = Number(setpoint_f);
    if (!Number.isFinite(toa) || !Number.isFinite(sp) || !(sp > 0)) return { error: "Enter the outdoor dry-bulb and the fixed dry-bulb limit (F)." };
    const enth_ok = !(hoa > hra);
    const db_ok = !(toa > sp);
    const enable = enth_ok && db_ok;
    return {
      mode, enable, margin: db_ok ? hra - hoa : sp - toa, unit: db_ok ? "Btu/lb" : "F", margin_btu: hra - hoa, margin_f: sp - toa, enth_ok, db_ok,
      note: "Differential enthalpy with fixed dry-bulb (the ASHRAE 90.1-2013 and later prescriptive control, Table 6.5.1.1.3): free cooling shuts off when the outdoor enthalpy exceeds the return enthalpy OR the outdoor dry-bulb exceeds the fixed limit (75 F in every climate zone for this combined control; the 65 / 70 / 75 F split by zone belongs to the plain fixed-dry-bulb control). Plain differential enthalpy was removed from the prescriptive table in 90.1-2013, because a hot, dry outdoor day can carry less enthalpy than the return yet still add sensible load. The margin shown is to the dry-bulb limit when that limit locks the economizer out, otherwise to the return enthalpy. A control aid; the 90.1 edition the jurisdiction adopted and the equipment sequence govern.",
    };
  }
  const enable = !(hoa > hra); // 90.1 shuts off when hOA > hRA; equality still economizes
  return {
    mode, enable, margin: hra - hoa, unit: "Btu/lb",
    note: "Differential-enthalpy economizer high-limit: enable free cooling when the outdoor-air total heat content (enthalpy) is below the return-air enthalpy, lock out above it. Unlike a dry-bulb changeover this accounts for the latent (moisture) load, so a cool but humid outdoor condition that carries more total energy than the return correctly locks the economizer out - bringing that air in would add a dehumidification load. Feed the enthalpies from moist-air-enthalpy. ASHRAE 90.1-2013 and later no longer list plain differential enthalpy as a prescriptive high-limit: it must be paired with a fixed dry-bulb limit (the combined mode). A control aid; the ASHRAE 90.1 high-limit and the equipment sequence govern.",
  };
}
export const economizerEnthalpyChangeoverExample = { inputs: { mode: "differential_enthalpy", h_outdoor: 24, h_return: 28, t_outdoor_f: 70, setpoint_f: 65 } };
function _v443renderEconomizerEnthalpyChangeover(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Economizer high-limit changeover (ASHRAE 90.1 6.5.1.1.3): differential-enthalpy enables free cooling when outdoor enthalpy < return enthalpy (accounts for latent load); fixed-dry-bulb enables below a dry-bulb setpoint; 90.1-2013 and later require the combined form, shutting off when hOA > hRA OR TOA > the entered fixed dry-bulb limit (75 F in every climate zone). A control aid; the 90.1 high-limit for the climate zone and the equipment sequence govern.";
  const mode = makeSelect("Changeover type", "eco-mode", [
    { value: "differential_enthalpy", label: "Differential enthalpy (accounts for humidity)" },
    { value: "fixed_drybulb", label: "Fixed dry-bulb setpoint" },
    { value: "differential_enthalpy_drybulb", label: "Differential enthalpy + fixed dry-bulb (90.1-2013+)" },
  ]);
  inputRegion.appendChild(mode.wrap);
  const hoa = makeNumber("Outdoor-air enthalpy (Btu/lb)", "eco-hoa", { step: "any", min: "-35", max: "200" });
  const hra = makeNumber("Return-air enthalpy (Btu/lb)", "eco-hra", { step: "any", min: "-35", max: "200" });
  const toa = makeNumber("Outdoor dry-bulb (°F)", "eco-toa", { step: "any", min: "-459.67" });
  const sp = makeNumber("Fixed high-limit setpoint (°F)", "eco-sp", { step: "any", min: "-459.67" });
  for (const f of [hoa, hra, toa, sp]) inputRegion.appendChild(f.wrap);
  const oE = makeOutputLine(outputRegion, "Economizer", "eco-out-e");
  const oM = makeOutputLine(outputRegion, "Margin to changeover", "eco-out-m");
  const oNote = makeOutputLine(outputRegion, "Note", "eco-out-n");
  // Blank reaches the compute as null: a cleared enthalpy or dry-bulb is not 0.
  function readNum(i) { if (i.value === "") return null; const n = Number(i.value); return Number.isFinite(n) ? n : null; }
  function sync() { const m = mode.select.value; const en = m !== "fixed_drybulb"; const db = m !== "differential_enthalpy"; hoa.wrap.style.display = en ? "" : "none"; hra.wrap.style.display = en ? "" : "none"; toa.wrap.style.display = db ? "" : "none"; sp.wrap.style.display = db ? "" : "none"; }
  const update = debounce(() => {
    const r = computeEconomizerEnthalpyChangeover({ mode: mode.select.value, h_outdoor: readNum(hoa.input), h_return: readNum(hra.input), t_outdoor_f: readNum(toa.input), setpoint_f: readNum(sp.input) }); stepsFor(outputRegion, inputRegion, ["mode", "h_outdoor", "h_return", "t_outdoor_f", "setpoint_f"], r);
    if (r.error) { oE.textContent = r.error; oM.textContent = "-"; oNote.textContent = ""; return; }
    oE.textContent = r.enable ? "ENABLE free cooling" : "LOCK OUT (mechanical cooling)";
    // The combined control says which limit locked it out (both can).
    if (!r.enable && r.db_ok !== undefined) oE.textContent += " -- " + [r.enth_ok ? "" : "outdoor enthalpy above the return", r.db_ok ? "" : "outdoor dry-bulb above the fixed limit"].filter(Boolean).join(" and ");
    // Until 2026-11-14 a lockout printed the signed margin before "over": "-5.0 F over the limit".
    oM.textContent = (r.margin >= 0 && r.enable ? "+" : "") + fmt(r.enable ? r.margin : -r.margin, 1) + " " + r.unit + (r.enable ? " below the limit" : " over the limit");
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  attachExampleButton(inputRegion, () => { mode.select.value = "differential_enthalpy"; hoa.input.value = "24"; hra.input.value = "28"; toa.input.value = "70"; sp.input.value = "65"; sync(); update(); });
  mode.select.addEventListener("change", () => { sync(); update(); });
  for (const f of [hoa, hra, toa, sp]) f.input.addEventListener("input", update);
  sync();
}
HVAC_RENDERERS["economizer-enthalpy-changeover"] = _v443renderEconomizerEnthalpyChangeover;

// --- spec-v1024 C: Pipe insulation thickness for condensation control ---
// The COLD-pipe mirror of computeInsulationThickness (which solves the hot-pipe surface-limit
// case to a USER-ENTERED limit): here the limit is COMPUTED - the ambient dew point. At the
// minimum thickness the outer surface sits exactly at the dew point: heat in through the outside
// film, h (2 pi r2/12)(Tamb - Td), equals heat through the insulation, 2 pi (k/12) (Td - Tpipe)/ln(r2/r1).
// LHS grows and RHS shrinks with r2, so the root is unique (critical-radius k/h ~ 0.16 in is far
// below any real pipe). Dew point from the repo's pinned psychrometric functions.
// Computed film added 2026-10-09: film_mode "computed" takes h from bare-pipe-heat-loss (natural convection +
// gray-body radiation, still air) at the jacket OD and the dew-point surface, inside the bisection.
// dims: in { pipe_od_in: L, pipe_temp_F: T, ambient_F: T, ambient_rh_pct: dimensionless, k_btu_in_per_hr_ft2_F: M L^2 T^-3, outside_film_coeff_btu_hr_ft2_F: M T^-3, film_mode: dimensionless, jacket_emissivity: dimensionless } out: { dew_point_F: T, thickness_in: L, r2_in: L, film_used_btu_hr_ft2_F: M T^-3 }
export function computePipeInsulationForCondensation({ pipe_od_in = 0, pipe_temp_F = 40, ambient_F = 75, ambient_rh_pct = 50, k_btu_in_per_hr_ft2_F = 0.27, outside_film_coeff_btu_hr_ft2_F = 1.65, film_mode = "entered", jacket_emissivity = 0.9 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Out-of-range values passed silently until 2026-11-15 (the page box already bounds them).
  { const x = arguments[0]?.jacket_emissivity; if (x != null && x !== "" && (Number(x) < 0 || Number(x) > 1)) return { error: "Jacket emissivity must be from 0 to 1." }; }
  // The page passes a blank field as null, and Number(null) is 0 F.
  if (pipe_temp_F === null || pipe_temp_F === "" || ambient_F === null || ambient_F === "") return { error: "Enter the cold-pipe surface and ambient dry-bulb temperatures (F)." };
  const od = Number(pipe_od_in) || 0;
  const Tp = Number(pipe_temp_F);
  const Tamb = Number(ambient_F);
  const rh = Number(ambient_rh_pct) || 0;
  const k = Number(k_btu_in_per_hr_ft2_F) || 0;
  const h = Number(outside_film_coeff_btu_hr_ft2_F) || 0;
  if (film_mode !== "entered" && film_mode !== "computed") return { error: "The film coefficient must be entered or computed." };
  const computedFilm = film_mode === "computed";
  const eps = Number(jacket_emissivity);
  if (computedFilm && !(eps > 0 && eps <= 1)) return { error: "Jacket emissivity must be above 0 and at most 1 (0.9 painted or PVC, 0.1 bright aluminum)." };
  if (!(od > 0)) return { error: "Pipe OD must be positive (in)." };
  if (![Tp, Tamb].every(Number.isFinite)) return { error: "Enter valid temperatures (F)." };
  if (!(rh > 0 && rh < 100)) return { error: "Ambient RH must be between 0 and 100 percent, exclusive - at saturation no finite thickness keeps the surface dry." };
  if (!(k > 0)) return { error: "Insulation k must be positive (BTU-in/hr-ft^2-F)." };
  if (!computedFilm && !(h > 0)) return { error: "Outside film coefficient must be positive (BTU/hr-ft^2-F)." };
  if (!(Tamb > Tp)) return { error: "Ambient must be warmer than the pipe - a pipe at or above ambient does not sweat." };
  const TambC = F_to_C(Tamb);
  const e = saturationVaporPressure_hPa(TambC) * rh / 100;
  const dew_point_F = C_to_F(dewPointFromVaporPressure_C(e));
  if (dew_point_F <= Tp) {
    return {
      dew_point_F, thickness_in: 0, r2_in: od / 2, no_risk: true,
      note: "NO condensation-control thickness required: the pipe surface (" + Tp + " F) is already at or above the ambient dew point (" + dew_point_F.toFixed(1) + " F), so a bare pipe cannot reach saturation. Insulation may still be wanted for energy - that is the separate heat-loss sizing. Manufacturer condensation tables and the mechanical code govern.",
    };
  }
  const r1 = od / 2;
  // k is entered per inch of thickness; conduction per foot of pipe takes k/12.
  const lhs = (r2) => 2 * Math.PI * (k / 12) * (dew_point_F - Tp) / Math.log(r2 / r1);
  // The outer coefficient at jacket radius r2: entered, or the bare-pipe still-air value at the dew-point surface.
  const filmAt = (r2) => {
    if (!computedFilm) return h;
    const bp = computeBarePipeHeatLoss({ od_in: 2 * r2, surface_f: dew_point_F, amb_f: Tamb, emissivity: eps });
    return bp.error ? NaN : bp.conv_coefficient + bp.rad_coefficient;
  };
  const rhs = (r2) => filmAt(r2) * (2 * Math.PI * r2 / 12) * (Tamb - dew_point_F);
  let lo = r1 + 1e-4, hi = r1 + 60;
  if (!(filmAt(hi) > 0)) return { error: "The computed film coefficient is not a finite value; check the temperatures." };
  if (lhs(hi) > rhs(hi)) return { error: "No practical thickness keeps the surface at the dew point for these inputs - the humidity is too close to saturation for this pipe temperature; consider a vapor-sealed system review." };
  for (let i = 0; i < 120; i++) {
    const mid = (lo + hi) / 2;
    if (lhs(mid) > rhs(mid)) lo = mid; else hi = mid;
  }
  const r2_in = (lo + hi) / 2;
  const thickness_in = r2_in - r1;
  const film_used_btu_hr_ft2_F = filmAt(r2_in);
  if (![dew_point_F, thickness_in, r2_in, film_used_btu_hr_ft2_F].every(Number.isFinite)) return { error: "Condensation-control math did not produce a finite value." };
  return {
    dew_point_F, thickness_in, r2_in, no_risk: false, film_used_btu_hr_ft2_F, film_computed: computedFilm,
    note: "The MINIMUM thickness that holds the outer jacket exactly at the ambient dew point - the industry practice is to round UP to the next stock wall and keep a margin, because a surface at the dew point is on the edge of sweating all day. Design-day humidity, not average, is what condensation cares about: raise the RH input to the worst sustained condition the space sees. Assumes still air (film coefficient 1.65 default; choose computed and it comes from still-air convection and radiation at the jacket emissivity and diameter, which shows that a bright aluminum jacket, radiating little, needs noticeably MORE thickness than a painted or PVC one), a continuous vapor retarder (a torn jacket sweats INSIDE the insulation instead), and a bare-pipe k entered for the actual material (fiberglass ~0.27, elastomeric ~0.25-0.28 BTU-in/hr-ft^2-F, from the data sheet). Energy sizing is the separate insulation-thickness-for-heat-loss tile. Manufacturer condensation tables and the mechanical code govern.",
  };
}
export const pipeInsulationForCondensationExample = { inputs: { pipe_od_in: 1, pipe_temp_F: 40, ambient_F: 75, ambient_rh_pct: 50, k_btu_in_per_hr_ft2_F: 0.27, outside_film_coeff_btu_hr_ft2_F: 1.65 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function renderPipeInsulationForCondensation(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: minimum condensation-control thickness for a cold pipe: the outer-surface energy balance h (2 pi r2/12)(Tamb - Tdp) = 2 pi (k/12) (Tdp - Tpipe)/ln(r2/r1) with k per inch, solved for the radius where the jacket sits exactly at the ambient dew point (dew point from the saturation-vapor-pressure psychrometrics this catalog already pins). The industry practice is to round UP to the next stock wall: a surface at the dew point is on the edge of sweating. Assumes still air and an intact vapor retarder; design-day RH governs, not the average. Manufacturer condensation tables (e.g. the insulation maker's design guide) and the mechanical code govern - a sizing aid, not a substitute for them.";
  const od = makeNumber("Pipe OD (in)", "pifc-od", { min: "0", step: "any" });
  const tp = makeNumber("Cold-pipe surface temp (°F)", "pifc-tp", { step: "any" });
  const ta = makeNumber("Ambient dry-bulb (°F)", "pifc-ta", { step: "any" });
  const rh = makeNumber("Ambient RH (%, design-day)", "pifc-rh", { step: "any", min: "1", max: "99" });
  const k = makeNumber("Insulation k (BTU-in/hr-ft²-F)", "pifc-k", { min: "0", step: "any" });
  const fm = makeSelect("Outside film coefficient", "pifc-fm", [
    { value: "entered", label: "Entered below" },
    { value: "computed", label: "Computed: still-air convection + radiation at the jacket" },
  ]);
  const h = makeNumber("Outside film coeff (BTU/hr-ft²-F)", "pifc-h", { min: "0", step: "any" });
  const je = makeNumber("Jacket emissivity (computed film; 0.9 painted or PVC, 0.1 aluminum)", "pifc-je", { step: "any", min: "0", max: "1", value: "0.9" });
  je.input.value = "0.9";
  for (const f of [od, tp, ta, rh, k, fm, h, je]) inputRegion.appendChild(f.wrap);
  const oD = makeOutputLine(outputRegion, "Ambient dew point", "pifc-out-dew");
  const oT = makeOutputLine(outputRegion, "Minimum thickness (round UP to stock)", "pifc-out-t");
  const oN = makeOutputLine(outputRegion, "Note", "pifc-out-n");
  const sync = () => {
    const r = computePipeInsulationForCondensation({
      pipe_od_in: Number(od.input.value), pipe_temp_F: tp.input.value === "" ? null : Number(tp.input.value), ambient_F: ta.input.value === "" ? null : Number(ta.input.value),
      ambient_rh_pct: Number(rh.input.value), k_btu_in_per_hr_ft2_F: Number(k.input.value),
      outside_film_coeff_btu_hr_ft2_F: Number(h.input.value),
      film_mode: fm.select.value,
      jacket_emissivity: Number(je.input.value),
    }); stepsFor(outputRegion, inputRegion, ["pipe_od_in", "pipe_temp_F", "ambient_F", "ambient_rh_pct", "k_btu_in_per_hr_ft2_F", "outside_film_coeff_btu_hr_ft2_F", "film_mode", "jacket_emissivity"], r);
    if (r.error) { oD.textContent = r.error; oT.textContent = ""; oN.textContent = ""; return; }
    oD.textContent = r.dew_point_F.toFixed(1) + " F";
    oT.textContent = r.no_risk ? "0 in (surface already above the dew point)" : r.thickness_in.toFixed(2) + " in (outer radius " + r.r2_in.toFixed(2) + " in" + (r.film_computed ? ", computed film " + r.film_used_btu_hr_ft2_F.toFixed(2) + " BTU/hr-ft2-F" : "") + ")";
    oN.textContent = r.note;
  };
  for (const f of [od, tp, ta, rh, k, h, je]) f.input.addEventListener("input", sync);
  fm.select.addEventListener("change", sync);
  attachExampleButton(inputRegion, () => { od.input.value = "1"; tp.input.value = "40"; ta.input.value = "75"; rh.input.value = "50"; k.input.value = "0.27"; fm.select.value = "entered"; h.input.value = "1.65"; je.input.value = "0.9"; sync(); });
}
HVAC_RENDERERS["pipe-insulation-for-condensation"] = renderPipeInsulationForCondensation;

// --- spec-v1033 C: Compressed-air pipe pressure drop ---
// Built from first principles on the repo's own verified Colebrook solver rather than an empirical
// compressed-air constant. Air density at LINE conditions from the ideal gas law
// (rho = P_abs x 144 / (R_air x T_rankine), R_air = 53.35 ft-lbf/lb-R); the standard-to-actual volume
// conversion is the same gas law (Q_actual = scfm x (14.7/P_abs) x (T/T_std)); then Darcy-Weisbach
// dP = f (L/D) rho V^2 / (2 gc). Air dynamic viscosity is DERIVED from the SI value 1.81e-5 Pa-s at
// 68 F times the exact 0.67197 lb/(ft-s) per Pa-s conversion, not recalled in imperial units.
const AIR_GAS_CONSTANT_FT_LBF_PER_LB_R = 53.35;
const AIR_VISCOSITY_LB_FT_S = 1.81e-5 * 0.67197; // 1.81e-5 Pa-s at 68 F -> lb/(ft-s)
const STD_PRESSURE_PSIA = 14.7;
const STD_TEMP_RANKINE = 527.67; // 68 F
// dims: in { scfm: L^3 T^-1, pipe_id_in: L, length_ft: L, line_pressure_psig: M L^-1 T^-2, air_temp_f: T, roughness_ft: L } out: { velocity_fps: L T^-1, reynolds: dimensionless, pressure_drop_psi: M L^-1 T^-2, density_lb_ft3: M L^-3, actual_cfm: L^3 T^-1, friction_factor: dimensionless, p_abs_psia: M L^-1 T^-2, drop_per_100ft_psi: M L^-1 T^-2, pct_of_line: dimensionless }
export function computeCompressedAirPressureDrop({ scfm = 0, pipe_id_in = 0, length_ft = 0, line_pressure_psig = 100, air_temp_f = 68, roughness_ft = 0.00015 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (air_temp_f === null || air_temp_f === "") return { error: "Enter the air temperature (F)." };
  const q = Number(scfm) || 0;
  const d = Number(pipe_id_in) || 0;
  const L = Number(length_ft) || 0;
  const pg = Number(line_pressure_psig);
  const tF = Number(air_temp_f);
  const eps = Number(roughness_ft) || 0;
  if (!(q > 0)) return { error: "Airflow must be positive (scfm)." };
  if (!(d > 0)) return { error: "Pipe inside diameter must be positive (in) - use the actual ID, not the nominal size." };
  if (!(L > 0)) return { error: "Run length must be positive (ft) - include fitting equivalent lengths." };
  if (!Number.isFinite(pg) || pg <= 0) return { error: "Line pressure must be positive (psig)." };
  if (!Number.isFinite(tF) || tF <= -459.67) return { error: "Air temperature must be above absolute zero (F)." };
  if (!(eps > 0)) return { error: "Pipe roughness must be positive (ft; about 0.00015 commercial steel, 0.000005 drawn copper or plastic)." };
  const p_abs_psia = pg + STD_PRESSURE_PSIA;
  const t_rankine = tF + 459.67;
  const density_lb_ft3 = p_abs_psia * 144 / (AIR_GAS_CONSTANT_FT_LBF_PER_LB_R * t_rankine);
  const actual_cfm = q * (STD_PRESSURE_PSIA / p_abs_psia) * (t_rankine / STD_TEMP_RANKINE);
  const d_ft = d / 12;
  const area_ft2 = Math.PI / 4 * d_ft * d_ft;
  const velocity_fps = actual_cfm / 60 / area_ft2;
  const reynolds = density_lb_ft3 * velocity_fps * d_ft / AIR_VISCOSITY_LB_FT_S;
  const friction_factor = colebrookFrictionFactor({ Re: reynolds, relativeRoughness: eps / d_ft });
  const pressure_drop_psi = friction_factor * (L / d_ft) * density_lb_ft3 * velocity_fps * velocity_fps / (2 * 32.174) / 144;
  const drop_per_100ft_psi = pressure_drop_psi * 100 / L;
  const pct_of_line = pressure_drop_psi / pg * 100;
  const over_10pct = pct_of_line > 10;
  if (![density_lb_ft3, velocity_fps, reynolds, pressure_drop_psi].every(Number.isFinite)) return { error: "Compressed-air pressure-drop math did not produce a finite value." };
  // A drop at or past the line pressure cannot happen: the far end would sit below atmosphere and the
  // flow chokes first. Until 2026-10-14 a 0.21 in line printed a 10,351 psi drop on a 100 psig system.
  if (pressure_drop_psi >= pg) return { error: "This pipe cannot carry " + q + " scfm: the computed drop (" + fmt(pressure_drop_psi, 0) + " psi) exceeds the " + pg + " psig line pressure, so the flow would choke long before. Use a larger pipe; this friction model holds only for drops under about 10% of line pressure." };
  return {
    p_abs_psia, density_lb_ft3, actual_cfm, velocity_fps, reynolds, friction_factor,
    pressure_drop_psi, drop_per_100ft_psi, pct_of_line, over_10pct,
    note: "Standard cubic feet are a MASS measure; the air actually moving down the pipe occupies far less volume at line pressure, which is why " + q + " scfm at " + pg + " psig flows as only " + actual_cfm.toFixed(1) + " actual cfm and why sizing off scfm directly badly overstates the velocity. Enter the pipe's true INSIDE diameter, and add fitting equivalent lengths to the run - elbows and tees often dominate a shop drop. The common rule of thumb is to hold the loss under about 10% of line pressure (this run is " + pct_of_line.toFixed(1) + "%), and every psi of drop costs roughly half a percent of compressor energy, so an oversize main usually pays back. Isothermal single-phase flow at the entered temperature; a large drop changes the density along the run and this uses the inlet value, which under-predicts a large drop (split a long run into segments). Receiver sizing, leak cost, and compression power are separate tiles.",
  };
}
export const compressedAirPressureDropExample = { inputs: { scfm: 100, pipe_id_in: 1.049, length_ft: 100, line_pressure_psig: 100, air_temp_f: 68, roughness_ft: 0.00015 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function renderCompressedAirPressureDrop(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Darcy-Weisbach pressure drop dP = f (L/D) rho V^2 / (2 gc) with the friction factor from the Colebrook-White relation, air density at line conditions from the ideal gas law rho = P_abs x 144 / (R_air T) with R_air = 53.35 ft-lbf/lb-R, and the standard-to-actual volume conversion Q_actual = scfm x (14.7/P_abs) x (T/528 R) from the same gas law. Air dynamic viscosity is taken as the standard 1.81e-5 Pa-s at 68 F converted to imperial units. No empirical compressed-air constant is used. Isothermal single-phase flow; the inlet density is used throughout, which under-predicts a large drop. Fitting equivalent lengths must be added to the run length by the user.";
  const q = makeNumber("Airflow (scfm)", "capd-q", { min: "0", step: "any" });
  const d = makeNumber("Pipe inside diameter (in, actual ID)", "capd-d", { min: "0", step: "any" });
  const L = makeNumber("Run length incl. fitting equiv. (ft)", "capd-l", { min: "0", step: "any" });
  const p = makeNumber("Line pressure (psig)", "capd-p", { min: "0", step: "any" });
  const t = makeNumber("Air temperature (°F)", "capd-t", { step: "any" });
  const e = makeNumber("Pipe roughness (ft)", "capd-e", { min: "0", step: "any" });
  for (const f of [q, d, L, p, t, e]) inputRegion.appendChild(f.wrap);
  const oDp = makeOutputLine(outputRegion, "Pressure drop", "capd-out-dp");
  const oV = makeOutputLine(outputRegion, "Actual flow / velocity", "capd-out-v");
  const oRe = makeOutputLine(outputRegion, "Reynolds / friction factor", "capd-out-re");
  const oN = makeOutputLine(outputRegion, "Note", "capd-out-n");
  const sync = () => {
    const r = computeCompressedAirPressureDrop({
      scfm: Number(q.input.value), pipe_id_in: Number(d.input.value), length_ft: Number(L.input.value),
      line_pressure_psig: Number(p.input.value), air_temp_f: t.input.value === "" ? null : Number(t.input.value), roughness_ft: Number(e.input.value),
    }); stepsFor(outputRegion, inputRegion, ["scfm", "pipe_id_in", "length_ft", "line_pressure_psig", "air_temp_f", "roughness_ft"], r);
    if (r.error) { oDp.textContent = r.error; oV.textContent = ""; oRe.textContent = ""; oN.textContent = ""; return; }
    oDp.textContent = fmt(r.pressure_drop_psi, 2) + " psi (" + fmt(r.drop_per_100ft_psi, 2) + " psi per 100 ft, " + fmt(r.pct_of_line, 1) + "% of line" + (r.over_10pct ? " - OVER the 10% rule of thumb" : "") + ")";
    oV.textContent = fmt(r.actual_cfm, 1) + " actual cfm at " + fmt(r.density_lb_ft3, 4) + " lb/ft^3 - " + fmt(r.velocity_fps, 1) + " ft/s";
    oRe.textContent = "Re " + fmt(r.reynolds, 0) + " / f " + fmt(r.friction_factor, 5);
    oN.textContent = r.note;
  };
  for (const f of [q, d, L, p, t, e]) f.input.addEventListener("input", sync);
  attachExampleButton(inputRegion, () => { q.input.value = "100"; d.input.value = "1.049"; L.input.value = "100"; p.input.value = "100"; t.input.value = "68"; e.input.value = "0.00015"; sync(); });
}
HVAC_RENDERERS["compressed-air-pressure-drop"] = renderCompressedAirPressureDrop;

// --- spec-v1105 C: Fan sheave change for a target CFM ---
// The inverse fan-affinity-laws cannot do: it needs BOTH speeds. Here the target airflow sets the
// ratio, and on a belt drive fan rpm = motor rpm x (drive sheave / driven sheave), so with the
// driven (fan) sheave fixed the required DRIVE sheave scales with the same ratio. The point of the
// tile is the cube law landing on the motor: +20% air is +73% brake horsepower.
// dims: in { current_cfm: L^3 T^-1, target_cfm: L^3 T^-1, current_fan_rpm: T^-1, motor_rpm: T^-1, drive_sheave_in: L, current_bhp: M L^2 T^-3, motor_hp: M L^2 T^-3, current_sp_inwg: M L^-1 T^-2 } out: { ratio: dimensionless, required_fan_rpm: T^-1, new_drive_sheave_in: L, new_bhp: M L^2 T^-3, bhp_increase_pct: dimensionless, check_fan_rpm: T^-1, driven_sheave_in: L, new_sp_inwg: M L^-1 T^-2 }
export function computeFanSheaveForTargetCfm({ current_cfm = 0, target_cfm = 0, current_fan_rpm = 0, motor_rpm = 1750, drive_sheave_in = 0, current_bhp = 0, motor_hp = 0, current_sp_inwg = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const q1 = Number(current_cfm) || 0;
  const q2 = Number(target_cfm) || 0;
  const n1 = Number(current_fan_rpm) || 0;
  const nm = Number(motor_rpm) || 0;
  const dDrive = Number(drive_sheave_in) || 0;
  const bhp1 = Number(current_bhp) || 0;
  const mhp = Number(motor_hp) || 0;
  const sp1 = Number(current_sp_inwg) || 0;
  if (!(q1 > 0)) return { error: "Current airflow must be positive (cfm) - measure it, do not use the nameplate." };
  if (!(q2 > 0)) return { error: "Target airflow must be positive (cfm)." };
  if (!(n1 > 0)) return { error: "Current fan speed must be positive (rpm)." };
  if (!(nm > 0)) return { error: "Motor speed must be positive (rpm)." };
  if (!(dDrive > 0)) return { error: "Current drive (motor) sheave pitch diameter must be positive (in)." };
  if (bhp1 < 0 || mhp < 0 || sp1 < 0) return { error: "Brake horsepower, motor horsepower, and static pressure cannot be negative." };
  const ratio = q2 / q1;
  const required_fan_rpm = n1 * ratio;
  const new_drive_sheave_in = dDrive * ratio;
  const driven_sheave_in = nm * dDrive / n1;
  const check_fan_rpm = nm * new_drive_sheave_in / driven_sheave_in;
  const new_bhp = bhp1 > 0 ? bhp1 * Math.pow(ratio, 3) : 0;
  const new_sp_inwg = sp1 > 0 ? sp1 * ratio * ratio : 0;
  const bhp_increase_pct = (Math.pow(ratio, 3) - 1) * 100;
  const motor_overloaded = mhp > 0 && new_bhp > mhp + 1e-9 * Math.abs(mhp);
  const over_motor_rpm = required_fan_rpm > nm + 1e-9 * Math.abs(nm);
  if (![ratio, required_fan_rpm, new_drive_sheave_in, driven_sheave_in].every(Number.isFinite)) return { error: "Sheave-change math did not produce a finite value." };
  return {
    ratio, required_fan_rpm, new_drive_sheave_in, driven_sheave_in, check_fan_rpm,
    new_bhp, new_sp_inwg, bhp_increase_pct, motor_overloaded, motor_checked: mhp > 0, over_motor_rpm,
    note: "Airflow follows speed one-for-one, but brake horsepower follows the CUBE: this change is "
      + ((ratio - 1) * 100).toFixed(1) + "% on airflow and " + bhp_increase_pct.toFixed(1) + "% on horsepower. "
      + (motor_overloaded ? "THE MOTOR IS OVERLOADED at " + new_bhp.toFixed(2) + " bhp against " + aFig(mhp) + " hp motor - this sheave change trips the overloads or cooks the motor, and it is the single most common way a well-meant airflow fix fails. " : "")
      + (over_motor_rpm ? "The required fan speed also EXCEEDS the motor speed, which a simple sheave swap cannot deliver. " : "")
      + "Sheaves come in fixed increments and adjustable sheaves have a limited range, so take the next available size and re-measure rather than trusting the computed diameter to the hundredth. Pitch diameter is not outside diameter. A faster fan also raises static pressure with the square, so duct noise and leakage rise faster than the airflow does, and the belt and bearings see more load. This assumes the same fan on the same system curve - if the system changed, the fan curve, not this ratio, governs. Verify airflow after the change; the fan curve and equipment ratings govern.",
  };
}
export const fanSheaveForTargetCfmExample = { inputs: { current_cfm: 8000, target_cfm: 9600, current_fan_rpm: 700, motor_rpm: 1750, drive_sheave_in: 4.0, current_bhp: 3.0, motor_hp: 5, current_sp_inwg: 1.5 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function renderFanSheaveForTargetCfm(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: fan affinity laws (AMCA / ASHRAE Handbook - Fundamentals) solved for the DRIVE sheave rather than for a known speed: Q scales with rpm, so the required fan speed is the current speed times the airflow ratio; on a belt drive fan rpm = motor rpm x (drive sheave / driven sheave), so with the fan sheave fixed the required drive sheave scales with the same ratio. Static pressure follows the square and brake horsepower the CUBE, so the motor check is the point: a 20% airflow increase is a 73% horsepower increase. Pitch diameter, not outside diameter; sheaves come in fixed increments. Same fan on the same system curve. Verify airflow after the change; the fan curve and equipment ratings govern.";
  const q1 = makeNumber("Current airflow (cfm, measured)", "fsc-q1", { min: "0", step: "any" });
  const q2 = makeNumber("Target airflow (cfm)", "fsc-q2", { min: "0", step: "any" });
  const n1 = makeNumber("Current fan speed (rpm)", "fsc-n1", { min: "0", step: "any" });
  const nm = makeNumber("Motor speed (rpm)", "fsc-nm", { min: "0", step: "any" });
  const ds = makeNumber("Current drive (motor) sheave pitch dia (in)", "fsc-ds", { min: "0", step: "any" });
  const bh = makeNumber("Current brake horsepower (0 = skip)", "fsc-bh", { min: "0", step: "any" });
  const mh = makeNumber("Motor nameplate hp (0 = skip)", "fsc-mh", { min: "0", step: "any" });
  const sp = makeNumber("Current static pressure (in w.c., 0 = skip)", "fsc-sp", { min: "0", step: "any" });
  for (const f of [q1, q2, n1, nm, ds, bh, mh, sp]) inputRegion.appendChild(f.wrap);
  const oR = makeOutputLine(outputRegion, "Speed ratio / required fan rpm", "fsc-out-r");
  const oS = makeOutputLine(outputRegion, "New drive sheave (pitch dia)", "fsc-out-s");
  const oP = makeOutputLine(outputRegion, "Power and static pressure", "fsc-out-p");
  const oN = makeOutputLine(outputRegion, "Note", "fsc-out-n");
  const sync = () => {
    const r = computeFanSheaveForTargetCfm({
      current_cfm: Number(q1.input.value), target_cfm: Number(q2.input.value), current_fan_rpm: Number(n1.input.value),
      motor_rpm: Number(nm.input.value), drive_sheave_in: Number(ds.input.value), current_bhp: Number(bh.input.value),
      motor_hp: Number(mh.input.value), current_sp_inwg: Number(sp.input.value),
    }); stepsFor(outputRegion, inputRegion, ["current_cfm", "target_cfm", "current_fan_rpm", "motor_rpm", "drive_sheave_in", "current_bhp", "motor_hp", "current_sp_inwg"], r);
    if (r.error) { oR.textContent = r.error; oS.textContent = ""; oP.textContent = ""; oN.textContent = ""; return; }
    oR.textContent = r.ratio.toFixed(4) + " -- " + r.required_fan_rpm.toFixed(0) + " rpm" + (r.over_motor_rpm ? " (EXCEEDS motor speed)" : "");
    oS.textContent = r.new_drive_sheave_in.toFixed(2) + " in (from " + Number(ds.input.value).toFixed(2) + "; fan sheave stays " + r.driven_sheave_in.toFixed(2) + " in)";
    oP.textContent = (r.new_bhp > 0 ? r.new_bhp.toFixed(2) + " bhp, +" + r.bhp_increase_pct.toFixed(0) + "%" + (r.motor_overloaded ? " -- OVER the motor" : r.motor_checked === false ? " -- motor not checked (no motor hp entered)" : " -- within the motor") : "power not checked")
      + (r.new_sp_inwg > 0 ? "; static " + r.new_sp_inwg.toFixed(2) + " in w.c." : "");
    oN.textContent = r.note;
  };
  for (const f of [q1, q2, n1, nm, ds, bh, mh, sp]) f.input.addEventListener("input", sync);
  attachExampleButton(inputRegion, () => { q1.input.value = "8000"; q2.input.value = "9600"; n1.input.value = "700"; nm.input.value = "1750"; ds.input.value = "4"; bh.input.value = "3"; mh.input.value = "5"; sp.input.value = "1.5"; sync(); });
}
HVAC_RENDERERS["fan-sheave-for-target-cfm"] = renderFanSheaveForTargetCfm;

// --- spec-v1110 C: Economic insulation thickness ---
// The insulation tiles size to a SURFACE TEMPERATURE or a heat-loss budget; neither asks what
// thickness costs least over its life. Total annual cost = energy through the assembly + the
// annualized installed cost of the insulation, and it has a closed-form minimum:
//   annual energy $  = dT/(R0 + t/k) x hours x $/MMBtu / (1e6 x efficiency)
//   annual capital $ = price_per_in_sf x t x CRF,  CRF = i/(1-(1+i)^-n)
//   d/dt = 0  ->  t_opt = k ( sqrt( C / (k x price x CRF) ) - R0 ),  C = dT x hours x $ / (1e6 eff)
// The closed form was checked against a brute-force scan and agrees to four decimals.
// dims: in { delta_t_f: T, bare_r_value: dimensionless, k_btu_in: dimensionless, operating_hours: T, energy_cost_per_mmbtu: dimensionless, system_efficiency: dimensionless, installed_cost_per_in_sf: dimensionless, life_years: T, discount_rate: dimensionless } out: { optimum_thickness_in: L, total_annual_cost: dimensionless, annual_savings: dimensionless, simple_payback_years: T, heat_loss_reduction_pct: dimensionless, annual_capital_cost: dimensionless, annual_energy_cost: dimensionless, bare_annual_cost: dimensionless, crf: dimensionless, first_cost: dimensionless, q_bare: M T^-3, q_optimum: M T^-3, r_at_optimum: dimensionless }
export function computeEconomicInsulationThickness({ delta_t_f = 0, bare_r_value = 0.5, k_btu_in = 0.27, operating_hours = 8000, energy_cost_per_mmbtu = 12, system_efficiency = 0.8, installed_cost_per_in_sf = 3, life_years = 10, discount_rate = 0.08 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const dT = Number(delta_t_f) || 0;
  const R0 = Number(bare_r_value);
  const k = Number(k_btu_in) || 0;
  const hours = Number(operating_hours) || 0;
  const cost = Number(energy_cost_per_mmbtu) || 0;
  const eff = Number(system_efficiency) || 0;
  const price = Number(installed_cost_per_in_sf) || 0;
  const life = Number(life_years) || 0;
  const rate = Number(discount_rate);
  if (!(dT > 0)) return { error: "Temperature difference must be positive (F)." };
  if (!Number.isFinite(R0) || R0 <= 0) return { error: "Bare surface R-value must be positive (the film resistance of the uninsulated surface, about 0.5)." };
  if (!(k > 0)) return { error: "Insulation k must be positive (BTU-in/hr-ft^2-F)." };
  if (!(hours > 0)) return { error: "Operating hours must be positive (h/yr)." };
  if (!(cost > 0)) return { error: "Energy cost must be positive ($/MMBtu)." };
  if (!(eff > 0 && eff <= 1)) return { error: "System efficiency must be over 0 and up to 1." };
  if (!(price > 0)) return { error: "Installed insulation cost must be positive ($ per inch of thickness per ft^2)." };
  if (!(life > 0)) return { error: "Service life must be positive (years)." };
  if (!Number.isFinite(rate) || rate < 0) return { error: "Discount rate cannot be negative (0.08 = 8%); use 0 for simple straight-line." };
  const crf = rate > 0 ? rate / (1 - Math.pow(1 + rate, -life)) : 1 / life;
  const C = dT * hours * cost / (1e6 * eff);
  const optimum_thickness_in = Math.max(0, k * (Math.sqrt(C / (k * price * crf)) - R0));
  const not_justified = optimum_thickness_in <= 0;
  const r_at_optimum = R0 + optimum_thickness_in / k;
  const q_optimum = dT / r_at_optimum;
  const q_bare = dT / R0;
  const annual_energy_cost = C / r_at_optimum;
  const annual_capital_cost = price * optimum_thickness_in * crf;
  const total_annual_cost = annual_energy_cost + annual_capital_cost;
  const bare_annual_cost = C / R0;
  const annual_savings = bare_annual_cost - total_annual_cost;
  const first_cost = price * optimum_thickness_in;
  const energy_saved_annual = bare_annual_cost - annual_energy_cost;
  const simple_payback_years = energy_saved_annual > 1e-9 ? first_cost / energy_saved_annual : null;
  const heat_loss_reduction_pct = (1 - q_optimum / q_bare) * 100;
  if (![optimum_thickness_in, total_annual_cost, annual_savings].every(Number.isFinite)) return { error: "Economic-thickness math did not produce a finite value." };
  return {
    crf, optimum_thickness_in, not_justified, r_at_optimum, q_optimum, q_bare,
    annual_energy_cost, annual_capital_cost, total_annual_cost, bare_annual_cost,
    annual_savings, first_cost, simple_payback_years, heat_loss_reduction_pct,
    note: (not_justified
      ? "NO thickness pays for itself at these numbers - the energy saved by the first inch is worth less than the inch costs. Check the operating hours and the energy price before concluding that; a line that runs seasonally or on cheap fuel genuinely may not justify insulation on economics alone, though freeze protection, personnel protection, and condensation control are separate reasons that do not care about payback. "
      : "The least-cost thickness is where one more inch stops paying for itself: the energy curve falls as 1/R while the insulation cost rises linearly, so the total has a single minimum and it is " + optimum_thickness_in.toFixed(2) + " in here. ")
      + "This is a cost optimum, not a performance requirement - it is deliberately THINNER than what a surface-temperature or condensation-control limit would demand, and those are the separate insulation-thickness and pipe-insulation-for-condensation tiles. Because the curve is flat near the bottom, rounding to the next stock thickness costs almost nothing, which is why a shop should round UP rather than agonize over a decimal. The result is sensitive to the two numbers people guess at: operating HOURS and the energy PRICE - a line that runs 2,000 hours instead of 8,000 wants far less insulation. Flat-surface (plane wall) geometry: a small pipe's curvature makes each added inch cost more insulation and add less resistance, so a pipe optimum runs thinner than this (approaching it as the pipe gets larger). The capital recovery factor annualizes the installed cost over the entered life and discount rate; enter 0 for straight-line. Installed cost, fuel price, and the owner's hurdle rate govern.",
  };
}
export const economicInsulationThicknessExample = { inputs: { delta_t_f: 250, bare_r_value: 0.5, k_btu_in: 0.27, operating_hours: 8000, energy_cost_per_mmbtu: 12, system_efficiency: 0.8, installed_cost_per_in_sf: 3, life_years: 10, discount_rate: 0.08 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function renderEconomicInsulationThickness(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: economic (least-cost) insulation thickness. Total annual cost = energy through the assembly plus the annualized installed cost of the insulation: energy $ = dT/(R0 + t/k) x hours x $/MMBtu / (1e6 x efficiency), capital $ = price per inch per ft^2 x t x CRF, with the capital recovery factor CRF = i/(1-(1+i)^-n). Setting the derivative to zero gives the closed form t_opt = k(sqrt(C/(k x price x CRF)) - R0) where C = dT x hours x $/MMBtu / (1e6 x efficiency); this was verified against a brute-force scan. A COST optimum, not a performance requirement - it is thinner than a surface-temperature or condensation limit would require, and those are separate tiles. Flat-surface geometry; a pipe optimum runs thinner (approaching this as the pipe gets larger), because each added inch on a curve costs more insulation and adds less resistance. Installed cost, fuel price, and the owner's hurdle rate govern.";
  const dt = makeNumber("Temperature difference (°F)", "eit-dt", { step: "any" });
  const r0 = makeNumber("Bare surface R-value (film, ~0.5)", "eit-r0", { step: "any" });
  const kk = makeNumber("Insulation k (BTU-in/hr-ft²-F)", "eit-k", { min: "0", step: "any" });
  const hr = makeNumber("Operating hours (h/yr)", "eit-hr", { min: "0", step: "any" });
  const en = makeNumber("Energy cost ($/MMBtu)", "eit-en", { min: "0", step: "any" });
  const ef = makeNumber("System efficiency (0-1)", "eit-ef", { min: "0", step: "any" });
  const pr = makeNumber("Installed cost ($ per in per ft²)", "eit-pr", { min: "0", step: "any" });
  const lf = makeNumber("Service life (years)", "eit-lf", { min: "0", step: "any" });
  const dr = makeNumber("Discount rate (0.08 = 8%, 0 = straight line)", "eit-dr", { min: "0", step: "any" });
  for (const f of [dt, r0, kk, hr, en, ef, pr, lf, dr]) inputRegion.appendChild(f.wrap);
  const oT = makeOutputLine(outputRegion, "Economic thickness", "eit-out-t");
  const oC = makeOutputLine(outputRegion, "Annual cost at the optimum", "eit-out-c");
  const oS = makeOutputLine(outputRegion, "Versus bare", "eit-out-s");
  const oN = makeOutputLine(outputRegion, "Note", "eit-out-n");
  const sync = () => {
    const r = computeEconomicInsulationThickness({
      delta_t_f: Number(dt.input.value), bare_r_value: Number(r0.input.value), k_btu_in: Number(kk.input.value),
      operating_hours: Number(hr.input.value), energy_cost_per_mmbtu: Number(en.input.value),
      system_efficiency: Number(ef.input.value), installed_cost_per_in_sf: Number(pr.input.value),
      life_years: Number(lf.input.value), discount_rate: Number(dr.input.value),
    }); stepsFor(outputRegion, inputRegion, ["delta_t_f", "bare_r_value", "k_btu_in", "operating_hours", "energy_cost_per_mmbtu", "system_efficiency", "installed_cost_per_in_sf", "life_years", "discount_rate"], r);
    if (r.error) { oT.textContent = r.error; oC.textContent = ""; oS.textContent = ""; oN.textContent = ""; return; }
    oT.textContent = r.optimum_thickness_in.toFixed(2) + " in (R " + r.r_at_optimum.toFixed(2) + ")" + (r.not_justified ? " - not economically justified" : "");
    oC.textContent = "$" + r.total_annual_cost.toFixed(3) + "/ft^2-yr = $" + r.annual_energy_cost.toFixed(3) + " energy + $" + r.annual_capital_cost.toFixed(3) + " capital (CRF " + r.crf.toFixed(4) + ")";
    oS.textContent = "bare costs $" + r.bare_annual_cost.toFixed(3) + "/ft^2-yr; saves $" + r.annual_savings.toFixed(3) + "/ft^2-yr, cuts heat loss " + r.heat_loss_reduction_pct.toFixed(1) + "%"
      + (r.simple_payback_years !== null ? ", simple payback " + r.simple_payback_years.toFixed(2) + " yr" : "");
    oN.textContent = r.note;
  };
  for (const f of [dt, r0, kk, hr, en, ef, pr, lf, dr]) f.input.addEventListener("input", sync);
  attachExampleButton(inputRegion, () => { dt.input.value = "250"; r0.input.value = "0.5"; kk.input.value = "0.27"; hr.input.value = "8000"; en.input.value = "12"; ef.input.value = "0.8"; pr.input.value = "3"; lf.input.value = "10"; dr.input.value = "0.08"; sync(); });
}
HVAC_RENDERERS["economic-insulation-thickness"] = renderEconomicInsulationThickness;
