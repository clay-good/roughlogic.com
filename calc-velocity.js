// Group C (HVAC): duct velocity pressure + refrigerant line velocity (spec-v23).
//
// spec-v74 cap-relief split: the two spec-v23 velocity tiles
// (duct-velocity-pressure, refrigerant-velocity) were extracted verbatim from
// calc-hvac.js (which sat at 95.9% of its size cap -- the tightest remaining
// calc module) into this module. Both tiles KEEP group "C" -- a tile's group
// letter is independent of the module that holds it (the
// v28/v30/v36/v39/v42/v70/v71/v72/v73 precedent). Their ids, citations, worked
// examples, dimensional annotations, and behavior are byte-for-byte unchanged.
// Lazy-loaded on first open of one of its tiles, so it is not in the home-view
// first-paint payload.

import {
  DEBOUNCE_MS as _V23H_DEB, debounce as _v23h_debounce, fmt as _v23h_fmt,
  makeNumber as _v23h_makeNumber, makeSelect as _v23h_makeSelect,
  attachExampleButton as _v23h_attachEx, makeOutputLine as _v23h_makeOut,
  makeTextarea as _v23h_makeTextarea,
  stepsFor,
} from "./ui-fields.js";

export const VELOCITY_RENDERERS = {};

// --- C.1: Duct velocity pressure (V = 4005*sqrt(VP), sea-level std air) ---
// The 4005 constant assumes standard air density (0.075 lb/ft^3 at sea
// level, 70 F). An entered air density scales the constant (added 2026-10-09);
// left at 0.075 the result is the standard-air figure.
//
// Air density added 2026-10-09: V = 4005 sqrt(VP x 0.075/rho). At 0.075 lb/ft^3 this is the standard-air
// constant unchanged; at altitude or in hot air the same velocity pressure is a higher velocity.
const _V23H_STD_AIR_LB_FT3 = 0.075;
// The velocity constant for an air density; null when the density is not usable. Blank (0) means standard air.
const _v23hVelocityK = (air_density_lb_ft3) => {
  const rho = air_density_lb_ft3 === 0 || air_density_lb_ft3 === undefined || air_density_lb_ft3 === "" ? _V23H_STD_AIR_LB_FT3 : Number(air_density_lb_ft3);
  if (!(rho >= 0.02 && rho <= 0.15)) return null;
  return { K: 4005 * Math.sqrt(_V23H_STD_AIR_LB_FT3 / rho), rho };
};
const _V23H_DENSITY_ERROR = "Air density must be between 0.02 and 0.15 lb/ft^3 (0.075 is standard air; leave it there if unsure).";
// dims: in { solve_for: dimensionless, vp_inwc: dimensionless, velocity_fpm: L T^-1, air_density_lb_ft3: M L^-3 } out: { velocity_fpm: L T^-1, vp_inwc: dimensionless, velocity_constant: dimensionless, air_density_lb_ft3: M L^-3 }
export function computeDuctVelocityPressure({ solve_for = "velocity", vp_inwc = 0, velocity_fpm = 0, air_density_lb_ft3 = 0.075 } = {}) {
  const kd = _v23hVelocityK(air_density_lb_ft3);
  if (!kd) return { error: _V23H_DENSITY_ERROR };
  const K = kd.K;
  if (solve_for !== "vp" && solve_for !== "velocity") return { error: "Solve for velocity or vp." };
  if (solve_for === "vp") {
    const v = Number(velocity_fpm) || 0;
    if (!(v > 0 && Number.isFinite(v))) return { error: "Air velocity must be positive (fpm)." };
    const vp = (v / K) ** 2;
    return { solve_for, velocity_fpm: v, vp_inwc: vp, velocity_constant: K, air_density_lb_ft3: kd.rho };
  }
  // solve_for velocity (default)
  const vp = Number(vp_inwc) || 0;
  if (!(vp > 0 && Number.isFinite(vp))) return { error: "Velocity pressure must be positive (in. w.c.)." };
  const v = K * Math.sqrt(vp);
  return { solve_for: "velocity", vp_inwc: vp, velocity_fpm: v, velocity_constant: K, air_density_lb_ft3: kd.rho };
}

export const ductVelocityPressureExample = { inputs: { solve_for: "velocity", vp_inwc: 0.25, velocity_fpm: 0 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderDuctVelocityPressure(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per the ACCA Manual D / ASHRAE Fundamentals velocity-pressure relation V = 4005 x sqrt(VP) for standard air (0.075 lb/ft^3, sea level), scaled by sqrt(0.075/density) when an air density is entered for altitude or temperature. Public duct-design relation.";
  const mode = _v23h_makeSelect("Solve for", "dvp-mode", [
    { value: "velocity", label: "Velocity from VP", selected: true },
    { value: "vp", label: "VP from velocity" },
  ]);
  const vp = _v23h_makeNumber("Velocity pressure (in. w.c.)", "dvp-vp", { step: "any", min: "0" });
  const vel = _v23h_makeNumber("Air velocity (fpm)", "dvp-vel", { step: "any", min: "0" });
  const rho = _v23h_makeNumber("Air density (lb/ft3, 0.075 standard)", "dvp-rho", { step: "any", min: "0" }); rho.input.value = "0.075";
  for (const f of [mode, vp, vel, rho]) inputRegion.appendChild(f.wrap);
  _v23h_attachEx(inputRegion, () => { mode.select.value = "velocity"; vp.input.value = "0.25"; vel.input.value = ""; rho.input.value = "0.075"; update(); });
  const oOut = _v23h_makeOut(outputRegion, "Result", "dvp-out");
  const oNote = _v23h_makeOut(outputRegion, "Note", "dvp-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = _v23h_debounce(() => {
    const r = computeDuctVelocityPressure({ solve_for: mode.select.value, vp_inwc: readNum(vp.input), velocity_fpm: readNum(vel.input), air_density_lb_ft3: readNum(rho.input) }); stepsFor(outputRegion, inputRegion, ["solve_for", "vp_inwc", "velocity_fpm", "air_density_lb_ft3"], r);
    if (r.error) { oOut.textContent = r.error; oNote.textContent = ""; return; }
    oOut.textContent = r.solve_for === "vp" ? _v23h_fmt(r.vp_inwc, 4) + " in. w.c." : _v23h_fmt(r.velocity_fpm, 0) + " fpm";
    oNote.textContent = "Velocity constant " + _v23h_fmt(r.velocity_constant, 0) + " at " + _v23h_fmt(r.air_density_lb_ft3, 4) + " lb/ft3 (4005 for standard air, scaled by sqrt(0.075/density)); air-density-correction gives the density at altitude or temperature.";
  }, _V23H_DEB);
  for (const f of [mode.select, vp.input, vel.input, rho.input]) f.addEventListener("input", update);
}
VELOCITY_RENDERERS["duct-velocity-pressure"] = renderDuctVelocityPressure;

// --- C.2: Refrigerant line velocity / oil return ---
// V_fpm = (mass_flow_lb_hr * specific_volume_ft3_lb) / area_ft2 / 60.
// Oil return needs a minimum velocity (higher in a suction riser); above
// ~4000 fpm the line is noisy. Specific volume is user-supplied at the line
// condition; manufacturer line-sizing tables govern.
//
// dims: in { mass_flow_lb_hr: M T^-1, line_id_in: L, specific_volume_ft3_lb: L^3 M^-1, orientation: dimensionless } out: { velocity_fpm: L T^-1, area_ft2: L^2, oil_return_min_fpm: L T^-1 }
export function computeRefrigerantVelocity({ mass_flow_lb_hr = 0, line_id_in = 0, specific_volume_ft3_lb = 0, orientation = "horizontal" } = {}) {
  const m = Number(mass_flow_lb_hr) || 0;
  const d = Number(line_id_in) || 0;
  const sv = Number(specific_volume_ft3_lb) || 0;
  if (!(m > 0 && Number.isFinite(m))) return { error: "Mass flow must be positive (lb/hr)." };
  if (!(d > 0 && Number.isFinite(d))) return { error: "Line inside diameter must be positive (in)." };
  if (!(sv > 0 && Number.isFinite(sv))) return { error: "Specific volume must be positive (ft^3/lb)." };
  const area_ft2 = (Math.PI / 4) * (d / 12) ** 2;
  const q_ft3_hr = m * sv;
  const velocity_fpm = q_ft3_hr / area_ft2 / 60;
  const riser_min = 1500; // suction-riser oil-return minimum (fpm), advisory
  const horiz_min = 700;  // horizontal minimum (fpm), advisory
  const noise_max = 4000;
  if (orientation !== "riser" && orientation !== "horizontal") return { error: "Orientation must be riser or horizontal." };
  const min = orientation === "riser" ? riser_min : horiz_min;
  let verdict = "within oil-return window";
  if (velocity_fpm < min) verdict = "below oil-return minimum (risk of oil trapping)";
  else if (velocity_fpm > noise_max) verdict = "above ~4000 fpm (noise / erosion risk)";
  return { velocity_fpm, area_ft2, oil_return_min_fpm: min, verdict };
}

export const refrigerantVelocityExample = { inputs: { mass_flow_lb_hr: 600, line_id_in: 0.75, specific_volume_ft3_lb: 0.5, orientation: "riser" } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderRefrigerantVelocity(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per the ASHRAE Refrigeration Handbook line-sizing and oil-return guidance, by name. Refrigerant specific volume at the line condition is user-supplied. Estimate; manufacturer line-sizing tables govern.";
  const mf = _v23h_makeNumber("Mass flow (lb/hr)", "rv-mf", { step: "any", min: "0"});
  const id = _v23h_makeNumber("Line inside diameter (in)", "rv-id", { step: "any", min: "0"});
  const sv = _v23h_makeNumber("Specific volume (ft^3/lb)", "rv-sv", { step: "any", min: "0"});
  const orient = _v23h_makeSelect("Orientation", "rv-or", [
    { value: "horizontal", label: "Horizontal", selected: true },
    { value: "riser", label: "Suction riser (higher minimum)" },
  ]);
  for (const f of [mf, id, sv, orient]) inputRegion.appendChild(f.wrap);
  _v23h_attachEx(inputRegion, () => { mf.input.value = "600"; id.input.value = "0.75"; sv.input.value = "0.5"; orient.select.value = "riser"; update(); });
  const oV = _v23h_makeOut(outputRegion, "Velocity", "rv-out-v");
  const oVerdict = _v23h_makeOut(outputRegion, "Oil-return verdict", "rv-out-verdict");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = _v23h_debounce(() => {
    const r = computeRefrigerantVelocity({ mass_flow_lb_hr: readNum(mf.input), line_id_in: readNum(id.input), specific_volume_ft3_lb: readNum(sv.input), orientation: orient.select.value }); stepsFor(outputRegion, inputRegion, ["mass_flow_lb_hr", "line_id_in", "specific_volume_ft3_lb", "orientation"], r);
    if (r.error) { oV.textContent = r.error; oVerdict.textContent = ""; return; }
    oV.textContent = _v23h_fmt(r.velocity_fpm, 0) + " fpm";
    oVerdict.textContent = r.verdict + " (min ~ " + r.oil_return_min_fpm + " fpm)";
  }, _V23H_DEB);
  for (const f of [mf.input, id.input, sv.input, orient.select]) f.addEventListener("input", update);
}
VELOCITY_RENDERERS["refrigerant-velocity"] = renderRefrigerantVelocity;

// refrigerant-line-size: inverse of refrigerant-velocity. The forward tile
// gives the velocity from a line ID; oil return needs a MINIMUM velocity, so
// the design question is the largest line ID that still meets it. Solving
// V = (m sv) / area / 60 for the diameter: area = m sv / (60 V),
// d = 12 sqrt(4 area / pi).
// dims: in { mass_flow_lb_hr: M T^-1, specific_volume_ft3_lb: L^3 M^-1, target_velocity_fpm: L T^-1 } out: { line_id_in: L, area_ft2: L^2, q_ft3_hr: L^3 T^-1, target_velocity_fpm: L T^-1 }
export function computeRefrigerantLineSize({ mass_flow_lb_hr = 0, specific_volume_ft3_lb = 0, target_velocity_fpm = 1500 } = {}) {
  const m = Number(mass_flow_lb_hr) || 0;
  const sv = Number(specific_volume_ft3_lb) || 0;
  // A typed 0 or negative was quietly read as the default until 2026-11-15.
  if (target_velocity_fpm != null && target_velocity_fpm !== "" && !(Number(target_velocity_fpm) > 0)) return { error: "Target velocity must be above 0 fpm (1,500 default)." };
  const v = Number(target_velocity_fpm) > 0 ? Number(target_velocity_fpm) : 1500;
  if (!(m > 0 && Number.isFinite(m))) return { error: "Mass flow must be positive (lb/hr)." };
  if (!(sv > 0 && Number.isFinite(sv))) return { error: "Specific volume must be positive (ft^3/lb)." };
  if (!(v > 0 && Number.isFinite(v))) return { error: "Target velocity must be positive (fpm)." };
  const q_ft3_hr = m * sv;
  const area_ft2 = q_ft3_hr / v / 60;
  const line_id_in = 12 * Math.sqrt(area_ft2 * 4 / Math.PI);
  return {
    line_id_in, area_ft2, q_ft3_hr, target_velocity_fpm: v,
    note: "The largest line inside diameter that still meets the target velocity: oil return needs a minimum velocity (about 1500 fpm in a suction riser, 700 fpm horizontal), so a line at or below this ID keeps the refrigerant moving fast enough to sweep oil back, while a larger line drops below the minimum and traps oil. A smaller line raises the velocity and the pressure drop. Specific volume is user-supplied at the line condition; the manufacturer's line-sizing tables govern.",
  };
}
export const refrigerantLineSizeExample = { inputs: { mass_flow_lb_hr: 600, specific_volume_ft3_lb: 0.5, target_velocity_fpm: 1500 } };
// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderRefrigerantLineSize(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per the ASHRAE Refrigeration Handbook line-sizing and oil-return guidance, by name (the velocity relation solved for the line ID). Refrigerant specific volume at the line condition is user-supplied. Estimate; manufacturer line-sizing tables govern.";
  const mf = _v23h_makeNumber("Mass flow (lb/hr)", "rls-mf", { step: "any", min: "0"});
  const sv = _v23h_makeNumber("Specific volume (ft^3/lb)", "rls-sv", { step: "any", min: "0"});
  const orient = _v23h_makeSelect("Oil-return minimum", "rls-or", [
    { value: "1500", label: "Suction riser (~1500 fpm)", selected: true },
    { value: "700", label: "Horizontal (~700 fpm)" },
  ]);
  for (const f of [mf, sv, orient]) inputRegion.appendChild(f.wrap);
  _v23h_attachEx(inputRegion, () => { mf.input.value = "600"; sv.input.value = "0.5"; orient.select.value = "1500"; update(); });
  const oD = _v23h_makeOut(outputRegion, "Max line inside diameter", "rls-out-d");
  const oNote = _v23h_makeOut(outputRegion, "Note", "rls-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = _v23h_debounce(() => {
    const r = computeRefrigerantLineSize({ mass_flow_lb_hr: readNum(mf.input), specific_volume_ft3_lb: readNum(sv.input), target_velocity_fpm: Number(orient.select.value) }); stepsFor(outputRegion, inputRegion, ["mass_flow_lb_hr", "specific_volume_ft3_lb", "target_velocity_fpm"], r);
    if (r.error) { oD.textContent = r.error; oNote.textContent = ""; return; }
    oD.textContent = _v23h_fmt(r.line_id_in, 3) + " in (at " + _v23h_fmt(r.target_velocity_fpm, 0) + " fpm)";
    oNote.textContent = r.note;
  }, _V23H_DEB);
  for (const f of [mf.input, sv.input, orient.select]) f.addEventListener("input", update);
}
VELOCITY_RENDERERS["refrigerant-line-size"] = renderRefrigerantLineSize;

// ===================== spec-v385: pitot traverse airflow (HVAC airflow field-methods trio) =====================

// dims: in { vp_avg_inwc: dimensionless, w_in: L, h_in: L, air_density_lb_ft3: M L^-3 } out: { v_fpm: L T^-1, area_ft2: L^2, cfm: L^3 T^-1, velocity_constant: dimensionless }
export function computePitotTraverseCfm({ vp_avg_inwc = 0, w_in = 0, h_in = 0, air_density_lb_ft3 = 0.075 } = {}) {
  const kd = _v23hVelocityK(air_density_lb_ft3);
  if (!kd) return { error: _V23H_DENSITY_ERROR };
  const vp = Number(vp_avg_inwc) || 0;
  const w = Number(w_in) || 0;
  const h = Number(h_in) || 0;
  if (!(vp > 0 && Number.isFinite(vp))) return { error: "Average velocity pressure must be positive (in. w.c.)." };
  if (!(w > 0 && Number.isFinite(w))) return { error: "Duct width must be positive (in)." };
  if (!(h > 0 && Number.isFinite(h))) return { error: "Duct height must be positive (in)." };
  const v_fpm = kd.K * Math.sqrt(vp);
  const area_ft2 = (w * h) / 144;
  const cfm = v_fpm * area_ft2;
  return { v_fpm, area_ft2, cfm, velocity_constant: kd.K };
}

export const pitotTraverseCfmExample = { inputs: { vp_avg_inwc: 0.15, w_in: 24, h_in: 12 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderPitotTraverseCfm(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Pitot-tube traverse airflow (ASHRAE Fundamentals / AABC-NEBB field practice): velocity V = 4005 x sqrt(VP) for standard air (0.075 lb/ft^3, sea level) from a single traverse-average velocity pressure, then CFM = V x duct area. This takes one pre-averaged VP; the more exact method converts each point's VP to a velocity and averages the velocities (the pitot-traverse-average tile), which reads slightly lower because the square root is concave. Enter the air density at altitude or high temperature (air-density-correction gives it). A field measurement, not a substitute for a calibrated flow station.";
  const vp = _v23h_makeNumber("Average velocity pressure (in. w.c.)", "ptc-vp", { step: "any", min: "0" });
  const w = _v23h_makeNumber("Duct width (in)", "ptc-w", { step: "any", min: "0" });
  const h = _v23h_makeNumber("Duct height (in)", "ptc-h", { step: "any", min: "0" });
  const rho = _v23h_makeNumber("Air density (lb/ft3, 0.075 standard)", "ptc-rho", { step: "any", min: "0" }); rho.input.value = "0.075";
  for (const f of [vp, w, h, rho]) inputRegion.appendChild(f.wrap);
  _v23h_attachEx(inputRegion, () => { vp.input.value = "0.15"; w.input.value = "24"; h.input.value = "12"; rho.input.value = "0.075"; update(); });
  const oVel = _v23h_makeOut(outputRegion, "Traverse velocity", "ptc-out-v");
  const oArea = _v23h_makeOut(outputRegion, "Duct area", "ptc-out-a");
  const oCfm = _v23h_makeOut(outputRegion, "Airflow", "ptc-out-cfm");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = _v23h_debounce(() => {
    const r = computePitotTraverseCfm({ vp_avg_inwc: readNum(vp.input), w_in: readNum(w.input), h_in: readNum(h.input), air_density_lb_ft3: readNum(rho.input) }); stepsFor(outputRegion, inputRegion, ["vp_avg_inwc", "w_in", "h_in", "air_density_lb_ft3"], r);
    if (r.error) { oVel.textContent = r.error; oArea.textContent = ""; oCfm.textContent = ""; return; }
    oVel.textContent = _v23h_fmt(r.v_fpm, 0) + " fpm (velocity constant " + _v23h_fmt(r.velocity_constant, 0) + ")";
    oArea.textContent = _v23h_fmt(r.area_ft2, 2) + " ft^2";
    oCfm.textContent = _v23h_fmt(r.cfm, 0) + " CFM";
  }, _V23H_DEB);
  for (const f of [vp.input, w.input, h.input, rho.input]) f.addEventListener("input", update);
}
VELOCITY_RENDERERS["pitot-traverse-cfm"] = renderPitotTraverseCfm;

// ===================== spec-v1199: pitot traverse from raw point readings =====================
// The pitot-traverse-cfm tile takes ONE already-averaged velocity pressure and
// its own note flags the shortcut: averaging the velocity pressures first and
// taking a single square root reads high, because velocity (not velocity
// pressure) is what integrates to flow over the equal-area points. This tile
// takes the raw per-point VP readings, converts EACH to a velocity, and averages
// the velocities -- the method NEBB/AABC/ASHRAE actually require -- and shows how
// much the single-average-VP shortcut over-reads.
// dims: in { vp_readings: dimensionless, w_in: L, h_in: L, air_density_lb_ft3: M L^-3 } out: { v_avg_fpm: L T^-1, area_ft2: L^2, cfm: L^3 T^-1, v_vp_average_fpm: L T^-1, cfm_vp_average: L^3 T^-1, overread_pct: dimensionless, point_count: dimensionless, velocity_constant: dimensionless }
export function computePitotTraverseAverage({ vp_readings, w_in = 0, h_in = 0, air_density_lb_ft3 = 0.075 } = {}) {
  const kd = _v23hVelocityK(air_density_lb_ft3);
  if (!kd) return { error: _V23H_DENSITY_ERROR };
  const w = Number(w_in) || 0;
  const h = Number(h_in) || 0;
  if (!Array.isArray(vp_readings) || vp_readings.length < 1) return { error: "Enter at least one traverse-point velocity pressure (in. w.c.)." };
  // A dead point (0 in. w.c., 0 fpm) stays in the average (MSHA 2009 traverse); dropping it reads the flow high.
  // Until 2026-09-26 a 0 reading was refused, which forced exactly that 5% over-read on MSHA's own grid.
  for (const vp of vp_readings) { if (!Number.isFinite(vp) || vp < 0) return { error: "Every velocity-pressure reading must be zero or positive (in. w.c.)." }; }
  if (!vp_readings.some((vp) => vp > 0)) return { error: "At least one velocity-pressure reading must be positive (in. w.c.)." };
  if (!(w > 0 && Number.isFinite(w))) return { error: "Duct width must be positive (in)." };
  if (!(h > 0 && Number.isFinite(h))) return { error: "Duct height must be positive (in)." };
  const K = kd.K; // 4005 for standard air (0.075 lb/ft^3), scaled by sqrt(0.075/density)
  const velocities = vp_readings.map((vp) => K * Math.sqrt(vp));
  const n = velocities.length;
  const v_avg_fpm = velocities.reduce((a, b) => a + b, 0) / n;
  const vp_mean = vp_readings.reduce((a, b) => a + b, 0) / n;
  const v_vp_average_fpm = K * Math.sqrt(vp_mean);
  const area_ft2 = (w * h) / 144;
  const cfm = v_avg_fpm * area_ft2;
  const cfm_vp_average = v_vp_average_fpm * area_ft2;
  const overread_pct = (v_vp_average_fpm / v_avg_fpm - 1) * 100;
  return {
    v_avg_fpm, area_ft2, cfm, v_vp_average_fpm, cfm_vp_average, overread_pct, point_count: n, velocity_constant: K,
    note: "The correct pitot-traverse average converts each equal-area point's velocity pressure to a velocity (V = 4005 sqrt(VP) for standard air) and averages the VELOCITIES, because velocity is what integrates to flow across the duct; CFM = average velocity x duct area. Averaging the velocity pressures first and taking one square root (the pitot-traverse-cfm tile's single-input shortcut) always reads high, since the square root is concave -- here by " + overread_pct.toFixed(2) + " percent. Space the points on an equal-area or log-Tchebycheff traverse per NEBB/AABC/ASHRAE, use enough points, and enter the air density at altitude or high temperature (air-density-correction gives it). A field measurement, not a substitute for a calibrated flow station.",
  };
}
export const pitotTraverseAverageExample = { inputs: { vp_readings: [0.09, 0.16, 0.25, 0.16], w_in: 24, h_in: 12 } };
// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderPitotTraverseAverage(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Pitot-tube traverse airflow averaged the correct way (ASHRAE Fundamentals / AABC / NEBB field practice, by name): convert each equal-area point's velocity pressure to a velocity V = 4005 x sqrt(VP) for standard air (0.075 lb/ft^3, sea level), average the velocities, then CFM = average velocity x duct area. Averaging the velocity pressures first reads high because the square root is concave. Enter the air density at altitude or high temperature (air-density-correction gives it). A field measurement, not a substitute for a calibrated flow station.";
  const reads = _v23h_makeTextarea("Velocity pressure at each traverse point (in. w.c.), one per line", "pta-reads", { rows: "5" });
  reads.input.value = "0.09\n0.16\n0.25\n0.16";
  const w = _v23h_makeNumber("Duct width (in)", "pta-w", { step: "any", min: "0" });
  const h = _v23h_makeNumber("Duct height (in)", "pta-h", { step: "any", min: "0" });
  const rho = _v23h_makeNumber("Air density (lb/ft3, 0.075 standard)", "pta-rho", { step: "any", min: "0" }); rho.input.value = "0.075";
  for (const f of [reads, w, h, rho]) inputRegion.appendChild(f.wrap);
  _v23h_attachEx(inputRegion, () => { reads.input.value = "0.09\n0.16\n0.25\n0.16"; w.input.value = "24"; h.input.value = "12"; rho.input.value = "0.075"; update(); });
  const oV = _v23h_makeOut(outputRegion, "Average velocity (velocity-averaged)", "pta-out-v");
  const oCfm = _v23h_makeOut(outputRegion, "Airflow", "pta-out-cfm");
  const oShortcut = _v23h_makeOut(outputRegion, "VP-average shortcut (over-reads)", "pta-out-short");
  const oNote = _v23h_makeOut(outputRegion, "Note", "pta-out-note");
  function parseNums(text) {
    const out = [];
    for (const raw of String(text).split("\n")) {
      const line = raw.trim(); if (!line) continue;
      const v = Number(line); if (!Number.isFinite(v)) return null; out.push(v);
    }
    return out;
  }
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = _v23h_debounce(() => {
    const list = parseNums(reads.input.value);
    if (list === null) { oV.textContent = "Each velocity pressure must be a finite number, one per line."; oCfm.textContent = "-"; oShortcut.textContent = "-"; oNote.textContent = ""; return; }
    const r = computePitotTraverseAverage({ vp_readings: list, w_in: readNum(w.input), h_in: readNum(h.input), air_density_lb_ft3: readNum(rho.input) }); stepsFor(outputRegion, inputRegion, ["vp_readings", "w_in", "h_in", "air_density_lb_ft3"], r);
    if (r.error) { oV.textContent = r.error; oCfm.textContent = "-"; oShortcut.textContent = "-"; oNote.textContent = ""; return; }
    oV.textContent = _v23h_fmt(r.v_avg_fpm, 0) + " fpm over " + r.point_count + " " + (r.point_count === 1 ? "point" : "points") + " (" + _v23h_fmt(r.area_ft2, 2) + " ft^2)";
    oCfm.textContent = _v23h_fmt(r.cfm, 0) + " CFM";
    oShortcut.textContent = _v23h_fmt(r.cfm_vp_average, 0) + " CFM (" + _v23h_fmt(r.overread_pct, 2) + " percent high)";
    oNote.textContent = r.note;
  }, _V23H_DEB);
  for (const f of [reads.input, w.input, h.input, rho.input]) f.addEventListener("input", update);
}
VELOCITY_RENDERERS["pitot-traverse-average"] = renderPitotTraverseAverage;

// ===================== spec-v1267: differential-pressure flow meter (orifice / venturi / nozzle) =====================
// The dp-flow-signal-scaling tile linearizes the 4-20 mA loop but says the "primary element's discharge coefficient
// and beta ratio are already baked into the transmitter's calibrated range" -- it does NOT compute the physical flow.
// This adds the primary-element equation itself: Bernoulli across a restriction gives the volumetric flow of an
// (incompressible) liquid, Q = Cd A2 sqrt( 2 dP / (rho (1 - beta^4)) ), with A2 the throat area, beta = d/D the
// diameter ratio (the 1 - beta^4 term is the velocity-of-approach correction). Cd ~ 0.61 square-edge orifice,
// ~0.98 venturi, ~0.97 flow nozzle (editable). Liquid only (an expansion factor Y is separate for gases).
// Computed C added 2026-10-09: cd_mode "flange" / "corner" / "d_d2" takes C for a square-edge orifice from
// orifice-discharge-coefficient (ISO 5167-2 Reader-Harris/Gallagher), iterated with Re = 4Q/(pi D nu) until it settles.
// dims: in { pipe_id_in: L, bore_in: L, dp_psi: M L^-1 T^-2, cd: dimensionless, fluid_density_lb_ft3: M L^-3, cd_mode: dimensionless, viscosity_cst: L^2 T^-1 } out: { flow_gpm: L^3 T^-1, throat_velocity_fps: L T^-1, pipe_velocity_fps: L T^-1, beta_ratio: dimensionless, cd_used: dimensionless, reynolds_number: dimensionless }
export function computeDpFlowMeter({ pipe_id_in = 0, bore_in = 0, dp_psi = 0, cd = 0.61, fluid_density_lb_ft3 = 62.4, cd_mode = "entered", viscosity_cst = 1 } = {}) {
  const D = Number(pipe_id_in), d = Number(bore_in), dp = Number(dp_psi), rhoUS = Number(fluid_density_lb_ft3), nu = Number(viscosity_cst);
  let Cd = Number(cd);
  if (![D, d, dp, Cd, rhoUS, nu].every(Number.isFinite)) return { error: "All inputs must be finite numbers." };
  if (!["entered", "flange", "corner", "d_d2"].includes(cd_mode)) return { error: "Discharge coefficient must be entered or computed for flange, corner, or D and D/2 taps." };
  const computed = cd_mode !== "entered";
  if (computed && !(nu > 0)) return { error: "Kinematic viscosity must be positive (cSt; water at 68 F is about 1.0)." };
  if (!(D > 0)) return { error: "Pipe inside diameter must be positive (in)." };
  if (!(d > 0)) return { error: "Bore / throat diameter must be positive (in)." };
  if (!(d < D)) return { error: "The bore diameter must be smaller than the pipe inside diameter." };
  if (!(dp > 0)) return { error: "Differential pressure must be positive (psi)." };
  if (!computed && (!(Cd > 0) || Cd > 1.2)) return { error: "Discharge coefficient must be between 0 and 1.2 (orifice ~0.61, venturi ~0.98)." };
  if (!(rhoUS > 0)) return { error: "Fluid density must be positive (lb/ft^3)." };
  const D_m = D * 0.0254, d_m = d * 0.0254;
  const A2 = Math.PI / 4 * d_m * d_m; // throat area, m^2
  const Apipe = Math.PI / 4 * D_m * D_m; // pipe area, m^2
  const beta = d / D;
  const dp_pa = dp * 6894.757293168361;
  const rho = rhoUS * (0.45359237 / (0.3048 * 0.3048 * 0.3048)); // kg/m^3
  const q_per_cd = A2 * Math.sqrt(2 * dp_pa / (rho * (1 - Math.pow(beta, 4))));
  let reynolds_number = null;
  if (computed) {
    // C depends on Re, which depends on the flow C gives: start at 0.6 and repeat; C moves a few parts in 10^4.
    Cd = 0.6;
    for (let i = 0; i < 50; i++) {
      const re = 4 * Cd * q_per_cd / (Math.PI * D_m * nu * 1e-6);
      const c = computeOrificeDischargeCoefficient({ pipe_id_in: D, bore_in: d, taps: cd_mode, reynolds_number: re });
      if (c.error) return { error: "Computed discharge coefficient: " + c.error };
      const settled = Math.abs(c.discharge_coefficient - Cd) < 1e-12;
      Cd = c.discharge_coefficient;
      reynolds_number = re;
      if (settled) break;
    }
  }
  // A computed coefficient outside what an orifice can have means the Reader-Harris/Gallagher
  // fit was asked about a flow it does not describe (Re in the tens gave Cd 1.49 and twice the flow).
  if (computed && !(Cd > 0.55 && Cd < 0.75)) return { error: "The computed discharge coefficient (" + Cd.toFixed(3) + " at Re " + Math.round(reynolds_number) + ") is outside the range of a sharp-edged orifice; the Reynolds number or geometry is outside ISO 5167-2. Enter a coefficient from a calibration instead." };
  const q_m3s = Cd * q_per_cd;
  const flow_gpm = q_m3s * 15850.323;
  const throat_velocity_fps = (q_m3s / A2) * 3.2808399;
  const pipe_velocity_fps = (q_m3s / Apipe) * 3.2808399;
  if (![flow_gpm, throat_velocity_fps, pipe_velocity_fps, beta].every(Number.isFinite)) return { error: "DP-flow math is not a finite value." };
  return {
    flow_gpm, throat_velocity_fps, pipe_velocity_fps, beta_ratio: beta, cd_used: Cd, cd_computed: computed, reynolds_number,
    note: "The liquid flow through an orifice plate, venturi, or flow nozzle from the differential pressure across it, the physical primary-element equation the DP-loop scaling tile leaves to the transmitter's calibration: Q = Cd A2 sqrt( 2 dP / (rho (1 - beta^4)) ). The restriction speeds the fluid up and drops its pressure; measuring that drop backs out the flow, which is why flow tracks the SQUARE ROOT of dP (four times the flow reads as sixteen times the dP). beta = bore / pipe ID sets the range and the permanent pressure loss; the 1 - beta^4 term corrects for the velocity the fluid already has approaching the plate. The discharge coefficient Cd accounts for the vena contracta and friction: about 0.61 for a square-edge orifice, 0.98 for a classical venturi, 0.97 for a flow nozzle -- a venturi passes far more flow at the same dP and recovers most of the pressure. For a square-edge orifice, choose the tap position and Cd is computed by the ISO 5167-2 Reader-Harris/Gallagher equation (orifice-discharge-coefficient), iterated with the Reynolds number the flow and the kinematic viscosity give. Enter dP in psi (1 psi = 27.7 in w.c.) and the fluid density (water 62.4 lb/ft^3). This is the incompressible-liquid form; a gas needs a separate expansion factor Y, and a precise Cd comes from ISO 5167 / the meter's calibration. A field/sizing estimate; the calibrated meter governs.",
  };
}
export const dpFlowMeterExample = { inputs: { pipe_id_in: 4, bore_in: 2, dp_psi: 1, cd: 0.61, fluid_density_lb_ft3: 62.4 } };
// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderDpFlowMeter(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: differential-pressure flow meter (orifice / venturi / nozzle), Bernoulli primary-element equation Q = Cd A2 sqrt(2 dP / (rho (1 - beta^4))), beta = d/D, by name (ISO 5167 defines the precise Cd; the equation is public physics). Cd ~ 0.61 orifice, 0.98 venturi, 0.97 nozzle. Incompressible liquid only (a gas needs an expansion factor Y). The calibrated meter governs.";
  const D = _v23h_makeNumber("Pipe inside diameter (in)", "dpf-D", { step: "any", min: "0" });
  const d = _v23h_makeNumber("Bore / throat diameter (in)", "dpf-d", { step: "any", min: "0" });
  const dp = _v23h_makeNumber("Differential pressure (psi)", "dpf-dp", { step: "any", min: "0" });
  const mode = _v23h_makeSelect("Discharge coefficient", "dpf-mode", [
    { value: "entered", label: "Entered below", selected: true },
    { value: "flange", label: "Square-edge orifice, flange taps (ISO 5167-2)" },
    { value: "corner", label: "Square-edge orifice, corner taps (ISO 5167-2)" },
    { value: "d_d2", label: "Square-edge orifice, D and D/2 taps (ISO 5167-2)" },
  ]);
  const cd = _v23h_makeNumber("Discharge coefficient Cd (when entered; orifice 0.61, venturi 0.98)", "dpf-cd", { step: "any", min: "0" }); cd.input.value = "0.61";
  const rho = _v23h_makeNumber("Fluid density (lb/ft3, water 62.4)", "dpf-rho", { step: "any", min: "0" }); rho.input.value = "62.4";
  const nu = _v23h_makeNumber("Kinematic viscosity (cSt, for a computed Cd; water about 1.0)", "dpf-nu", { step: "any", min: "0" }); nu.input.value = "1";
  for (const f of [D, d, dp, mode, cd, rho, nu]) inputRegion.appendChild(f.wrap);
  const oQ = _v23h_makeOut(outputRegion, "Flow rate", "dpf-out-q");
  const oV = _v23h_makeOut(outputRegion, "Throat / pipe velocity", "dpf-out-v");
  const oB = _v23h_makeOut(outputRegion, "Beta ratio (d/D)", "dpf-out-b");
  const oC = _v23h_makeOut(outputRegion, "Discharge coefficient used", "dpf-out-c");
  const oNote = _v23h_makeOut(outputRegion, "Note", "dpf-out-n");
  function readNum(i) { if (i.value === "") return NaN; const n = Number(i.value); return Number.isFinite(n) ? n : NaN; }
  // A box the selected mode does not read may be left blank (sent as NaN, refused, until 2026-11-15).
  function readUnless(i, unused) { return unused && i.value === "" ? undefined : readNum(i); }
  const update = _v23h_debounce(() => {
    const r = computeDpFlowMeter({ pipe_id_in: readNum(D.input), bore_in: readNum(d.input), dp_psi: readNum(dp.input), cd: readUnless(cd.input, mode.select.value !== "entered"), fluid_density_lb_ft3: readNum(rho.input), cd_mode: mode.select.value, viscosity_cst: readUnless(nu.input, mode.select.value === "entered") }); stepsFor(outputRegion, inputRegion, ["pipe_id_in", "bore_in", "dp_psi", "cd", "fluid_density_lb_ft3", "cd_mode", "viscosity_cst"], r);
    if (r.error) { oQ.textContent = r.error; oV.textContent = "-"; oB.textContent = "-"; oC.textContent = "-"; oNote.textContent = ""; return; }
    oC.textContent = _v23h_fmt(r.cd_used, 4) + (r.cd_computed ? " (computed at Re " + _v23h_fmt(r.reynolds_number, 0) + ")" : " (entered)");
    oQ.textContent = _v23h_fmt(r.flow_gpm, 1) + " gpm";
    oV.textContent = _v23h_fmt(r.throat_velocity_fps, 2) + " / " + _v23h_fmt(r.pipe_velocity_fps, 2) + " ft/s";
    oB.textContent = _v23h_fmt(r.beta_ratio, 3);
    oNote.textContent = r.note;
  }, _V23H_DEB);
  _v23h_attachEx(inputRegion, () => { D.input.value = "4"; d.input.value = "2"; dp.input.value = "1"; mode.select.value = "entered"; cd.input.value = "0.61"; rho.input.value = "62.4"; nu.input.value = "1"; update(); });
  for (const f of [D, d, dp, cd, rho, nu]) f.input.addEventListener("input", update);
  mode.select.addEventListener("change", update);
}
VELOCITY_RENDERERS["dp-flow-meter"] = renderDpFlowMeter;

// spec-v1274: gas (compressible) differential-pressure flow meter. The dp-flow-meter tile does the
// incompressible LIQUID case and its own note says "a gas needs a separate expansion factor Y"; this adds it.
// ISO 5167-2 orifice plate: the expansibility (expansion) factor
//   eps = 1 - (0.351 + 0.256 beta^4 + 0.93 beta^8)(1 - (p2/p1)^(1/kappa))
// corrects the incompressible form for the gas density dropping across the restriction, and the mass flow is
//   qm = (Cd / sqrt(1 - beta^4)) eps (pi/4) d^2 sqrt(2 gc dP rho1)
// with rho1 the upstream density from the ideal-gas law rho = p1 MW / (R Tabs). Reported as mass, actual (acfm),
// and standard (scfm) flow. Valid for p2/p1 >= 0.75 (the tile flags below that).
// Computed C added 2026-10-09: cd_mode "flange" / "corner" / "d_d2" takes C from orifice-discharge-coefficient
// (ISO 5167-2 Reader-Harris/Gallagher), iterated with Re = 4 qm/(pi D mu) from the mass flow and the gas viscosity.
// dims: in { pipe_id_in: L, bore_in: L, p1_psia: M L^-1 T^-2, dp_psi: M L^-1 T^-2, temp_f: T, gas_sg: dimensionless, kappa: dimensionless, cd: dimensionless, cd_mode: dimensionless, viscosity_cp: M L^-1 T^-1 } out: { expansion_factor: dimensionless, mass_flow_lb_min: M T^-1, scfm: L^3 T^-1, acfm: L^3 T^-1, beta_ratio: dimensionless, cd_used: dimensionless, reynolds_number: dimensionless, pressure_ratio: dimensionless, upstream_density_lb_ft3: M L^-3 }
export function computeGasDpFlowMeter({ pipe_id_in = 0, bore_in = 0, p1_psia = 0, dp_psi = 0, temp_f = 60, gas_sg = 1.0, kappa = 1.4, cd = 0.61, cd_mode = "entered", viscosity_cp = 0.018 } = {}) {
  const D = Number(pipe_id_in), d = Number(bore_in), p1 = Number(p1_psia), dp = Number(dp_psi), tF = Number(temp_f), sg = Number(gas_sg), k = Number(kappa), mu = Number(viscosity_cp);
  let Cd = Number(cd);
  if (![D, d, p1, dp, tF, sg, k, Cd, mu].every(Number.isFinite)) return { error: "All inputs must be finite numbers." };
  if (!["entered", "flange", "corner", "d_d2"].includes(cd_mode)) return { error: "Discharge coefficient must be entered or computed for flange, corner, or D and D/2 taps." };
  const computed = cd_mode !== "entered";
  if (computed && !(mu > 0)) return { error: "Gas viscosity must be positive (cP; air and natural gas are about 0.011 to 0.018)." };
  if (!(D > 0)) return { error: "Pipe inside diameter must be positive (in)." };
  if (!(d > 0)) return { error: "Bore / throat diameter must be positive (in)." };
  if (!(d < D)) return { error: "The bore diameter must be smaller than the pipe inside diameter." };
  if (!(p1 > 0)) return { error: "Upstream static pressure must be positive (psia, absolute = psig + 14.7)." };
  if (!(dp > 0)) return { error: "Differential pressure must be positive (psi; 1 psi = 27.68 in w.c.)." };
  if (!(dp < p1)) return { error: "The differential pressure must be less than the upstream absolute pressure." };
  if (!(tF > -459.67)) return { error: "Temperature must be above absolute zero (F)." };
  if (!(sg > 0)) return { error: "Gas specific gravity (relative to air) must be positive." };
  if (!(k > 1)) return { error: "Isentropic exponent (ratio of specific heats) must be greater than 1 (air ~1.4, natural gas ~1.3)." };
  if (!computed && (!(Cd > 0) || Cd > 1.2)) return { error: "Discharge coefficient must be between 0 and 1.2 (orifice ~0.61, venturi ~0.98)." };
  const beta = d / D;
  const b4 = Math.pow(beta, 4), b8 = Math.pow(beta, 8);
  const p2 = p1 - dp;
  const tau = p2 / p1;
  const expansion_factor = 1 - (0.351 + 0.256 * b4 + 0.93 * b8) * (1 - Math.pow(tau, 1 / k));
  const MW = 28.9647 * sg;               // molecular weight, lb/lbmol
  const tR = tF + 459.67;                // absolute temperature, deg R
  const R = 10.7316;                     // psia ft^3 / (lbmol deg R)
  const rho1 = p1 * MW / (R * tR);       // upstream density, lb/ft^3
  const rhoStd = 14.696 * MW / (R * 519.67); // standard density at 14.696 psia, 60 F
  const A = Math.PI / 4 * Math.pow(d / 12, 2); // bore area, ft^2
  const gc = 32.174;                     // lbm ft / (lbf s^2)
  const dp_psf = dp * 144;
  const qm_per_cd = (1 / Math.sqrt(1 - b4)) * expansion_factor * A * Math.sqrt(2 * gc * dp_psf * rho1); // lbm/s per unit C
  let reynolds_number = null;
  if (computed) {
    // C depends on Re, which depends on the flow C gives: start at 0.6 and repeat. 1 cP = 0.001 kg/(m s) in lbm/(ft s).
    const mu_lb_ft_s = mu * 0.001 * 0.3048 / 0.45359237;
    Cd = 0.6;
    for (let i = 0; i < 50; i++) {
      const re = 4 * Cd * qm_per_cd / (Math.PI * (D / 12) * mu_lb_ft_s);
      const c = computeOrificeDischargeCoefficient({ pipe_id_in: D, bore_in: d, taps: cd_mode, reynolds_number: re });
      if (c.error) return { error: "Computed discharge coefficient: " + c.error };
      const settled = Math.abs(c.discharge_coefficient - Cd) < 1e-12;
      Cd = c.discharge_coefficient;
      reynolds_number = re;
      if (settled) break;
    }
  }
  // A computed coefficient outside what an orifice can have means the Reader-Harris/Gallagher
  // fit was asked about a flow it does not describe (Re in the tens gave Cd 1.49 and twice the flow).
  if (computed && !(Cd > 0.55 && Cd < 0.75)) return { error: "The computed discharge coefficient (" + Cd.toFixed(3) + " at Re " + Math.round(reynolds_number) + ") is outside the range of a sharp-edged orifice; the Reynolds number or geometry is outside ISO 5167-2. Enter a coefficient from a calibration instead." };
  const qm = Cd * qm_per_cd;
  const mass_flow_lb_min = qm * 60;
  const acfm = qm / rho1 * 60;
  const scfm = qm / rhoStd * 60;
  if (![expansion_factor, mass_flow_lb_min, scfm, acfm, rho1, beta].every(Number.isFinite)) return { error: "Gas DP-flow math is not a finite value." };
  const lowRatio = tau < 0.75;
  return {
    expansion_factor, mass_flow_lb_min, scfm, acfm, upstream_density_lb_ft3: rho1, pressure_ratio: tau, beta_ratio: beta, low_pressure_ratio: lowRatio, cd_used: Cd, cd_computed: computed, reynolds_number,
    note: "The compressible-GAS flow through an orifice plate from the differential pressure across it -- the case the dp-flow-meter tile (liquid only) names as separate. A gas expands and thins as it drops through the restriction, so the incompressible equation is multiplied by the ISO 5167 expansibility factor eps = 1 - (0.351 + 0.256 beta^4 + 0.93 beta^8)(1 - (p2/p1)^(1/kappa)), which falls below 1 as the pressure ratio drops (a bigger dp relative to line pressure = more expansion). The mass flow is qm = (Cd / sqrt(1 - beta^4)) eps (pi/4) d^2 sqrt(2 gc dP rho1), with the upstream density rho1 from the ideal-gas law (rho = p1 MW / (R T), MW = 28.97 x specific gravity). Air (SG 1, kappa 1.4) in a 2 in orifice in a 4 in line at 100 psia and 60 F with 1 psi dP reads eps 0.997 and about 748 scfm; raise the dP to 10 psi and eps falls to 0.973. Enter the UPSTREAM ABSOLUTE pressure (psia = psig + 14.7) and dP in psi (1 psi = 27.68 in w.c.); kappa is about 1.4 for air and diatomic gases, 1.3 for natural gas, 1.13 for propane. Results are the mass flow, the actual (acfm) and standard (scfm, at 14.696 psia and 60 F) volumetric flow. The eps correlation is for orifice plates and holds for p2/p1 >= 0.75 (the tile flags below that); for a square-edge orifice, choose the tap position and Cd is computed by the ISO 5167-2 Reader-Harris/Gallagher equation (orifice-discharge-coefficient), iterated with the Reynolds number 4 qm/(pi D mu) from the mass flow and the gas viscosity; the venturi/nozzle expansion form comes from ISO 5167 and the meter's calibration. A field/sizing estimate; the calibrated meter governs.",
  };
}
export const gasDpFlowMeterExample = { inputs: { pipe_id_in: 4, bore_in: 2, p1_psia: 100, dp_psi: 1, temp_f: 60, gas_sg: 1.0, kappa: 1.4, cd: 0.61 } };
// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderGasDpFlowMeter(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: gas (compressible) differential-pressure flow meter (orifice), ISO 5167-2 expansibility factor eps = 1 - (0.351 + 0.256 beta^4 + 0.93 beta^8)(1 - (p2/p1)^(1/kappa)) and qm = (Cd/sqrt(1-beta^4)) eps A sqrt(2 gc dP rho1), by name; rho1 from the ideal-gas law. Enter upstream ABSOLUTE pressure (psia). Valid for p2/p1 >= 0.75; the calibrated meter governs.";
  const D = _v23h_makeNumber("Pipe inside diameter (in)", "gdpf-D", { step: "any", min: "0" });
  const d = _v23h_makeNumber("Bore / throat diameter (in)", "gdpf-d", { step: "any", min: "0" });
  const p1 = _v23h_makeNumber("Upstream static pressure (psia, absolute = psig + 14.7)", "gdpf-p1", { step: "any", min: "0" });
  const dp = _v23h_makeNumber("Differential pressure (psi; 1 psi = 27.68 in w.c.)", "gdpf-dp", { step: "any", min: "0" });
  const tF = _v23h_makeNumber("Upstream temperature (F)", "gdpf-t", { step: "any" });
  const sg = _v23h_makeNumber("Gas specific gravity (air 1.0, nat gas ~0.6)", "gdpf-sg", { step: "any", min: "0" }); sg.input.value = "1.0";
  const kap = _v23h_makeNumber("Isentropic exponent kappa (air 1.4, nat gas 1.3)", "gdpf-k", { step: "any", min: "0" }); kap.input.value = "1.4";
  const mode = _v23h_makeSelect("Discharge coefficient", "gdpf-mode", [
    { value: "entered", label: "Entered below", selected: true },
    { value: "flange", label: "Square-edge orifice, flange taps (ISO 5167-2)" },
    { value: "corner", label: "Square-edge orifice, corner taps (ISO 5167-2)" },
    { value: "d_d2", label: "Square-edge orifice, D and D/2 taps (ISO 5167-2)" },
  ]);
  const cd = _v23h_makeNumber("Discharge coefficient Cd (when entered; orifice 0.61)", "gdpf-cd", { step: "any", min: "0" }); cd.input.value = "0.61";
  const mu = _v23h_makeNumber("Gas viscosity (cP, for a computed Cd; air about 0.018)", "gdpf-mu", { step: "any", min: "0" }); mu.input.value = "0.018";
  for (const f of [D, d, p1, dp, tF, sg, kap, mode, cd, mu]) inputRegion.appendChild(f.wrap);
  const oE = _v23h_makeOut(outputRegion, "Expansion factor Y (eps)", "gdpf-out-e");
  const oS = _v23h_makeOut(outputRegion, "Standard flow", "gdpf-out-s");
  const oM = _v23h_makeOut(outputRegion, "Mass / actual flow", "gdpf-out-m");
  const oB = _v23h_makeOut(outputRegion, "Beta ratio / pressure ratio", "gdpf-out-b");
  const oC = _v23h_makeOut(outputRegion, "Discharge coefficient used", "gdpf-out-c");
  const oNote = _v23h_makeOut(outputRegion, "Note", "gdpf-out-n");
  function readNum(i) { if (i.value === "") return NaN; const n = Number(i.value); return Number.isFinite(n) ? n : NaN; }
  // A box the selected mode does not read may be left blank (sent as NaN, refused, until 2026-11-15).
  function readUnless(i, unused) { return unused && i.value === "" ? undefined : readNum(i); }
  const update = _v23h_debounce(() => {
    const r = computeGasDpFlowMeter({ pipe_id_in: readNum(D.input), bore_in: readNum(d.input), p1_psia: readNum(p1.input), dp_psi: readNum(dp.input), temp_f: readNum(tF.input), gas_sg: readNum(sg.input), kappa: readNum(kap.input), cd: readUnless(cd.input, mode.select.value !== "entered"), cd_mode: mode.select.value, viscosity_cp: readUnless(mu.input, mode.select.value === "entered") }); stepsFor(outputRegion, inputRegion, ["pipe_id_in", "bore_in", "p1_psia", "dp_psi", "temp_f", "gas_sg", "kappa", "cd", "cd_mode", "viscosity_cp"], r);
    if (r.error) { oE.textContent = r.error; oS.textContent = "-"; oM.textContent = "-"; oB.textContent = "-"; oC.textContent = "-"; oNote.textContent = ""; return; }
    oC.textContent = _v23h_fmt(r.cd_used, 4) + (r.cd_computed ? " (computed at Re " + _v23h_fmt(r.reynolds_number, 0) + ")" : " (entered)");
    oE.textContent = _v23h_fmt(r.expansion_factor, 4);
    oS.textContent = _v23h_fmt(r.scfm, 1) + " scfm";
    oM.textContent = _v23h_fmt(r.mass_flow_lb_min, 2) + " lb/min / " + _v23h_fmt(r.acfm, 1) + " acfm";
    oB.textContent = _v23h_fmt(r.beta_ratio, 3) + " / " + _v23h_fmt(r.pressure_ratio, 3) + (r.low_pressure_ratio ? " (below 0.75: eps out of range)" : "");
    oNote.textContent = r.note;
  }, _V23H_DEB);
  _v23h_attachEx(inputRegion, () => { D.input.value = "4"; d.input.value = "2"; p1.input.value = "100"; dp.input.value = "1"; tF.input.value = "60"; sg.input.value = "1.0"; kap.input.value = "1.4"; mode.select.value = "entered"; cd.input.value = "0.61"; mu.input.value = "0.018"; update(); });
  for (const f of [D, d, p1, dp, tF, sg, kap, cd, mu]) f.input.addEventListener("input", update);
  mode.select.addEventListener("change", update);
}
VELOCITY_RENDERERS["gas-dp-flow-meter"] = renderGasDpFlowMeter;

// ===================== spec-v1280: orifice permanent (unrecovered) pressure loss (ISO 5167) =====================
// The dp-flow-meter tiles compute the FLOW from the differential pressure but not the PERMANENT pressure loss --
// the dp-flow-meter note only remarks that "a venturi ... recovers most of the pressure." The differential dP
// measured across the taps is largely recovered downstream as the jet re-expands; what is NOT recovered is the
// permanent head loss the pump or fan must make up. ISO 5167-1/2 gives the square-edge orifice loss as a fraction
// of the measured dP:  dW/dP = (sqrt(1 - beta^4 (1 - Cd^2)) - Cd beta^2) / (sqrt(1 - beta^4 (1 - Cd^2)) + Cd beta^2).
// A smaller bore (lower beta) meters a wider range but wastes far more pressure. Orifice plates only -- a classical
// venturi recovers most of the dP (its loss is a separate, much smaller diffuser calculation).
// dims: in { pipe_id_in: L, bore_in: L, dp_psi: M L^-1 T^-2, cd: dimensionless } out: { beta_ratio: dimensionless, loss_fraction: dimensionless, permanent_loss_psi: M L^-1 T^-2, permanent_loss_inwc: M L^-1 T^-2, recovered_psi: M L^-1 T^-2, recovered_fraction: dimensionless }
export function computeOrificePressureLoss({ pipe_id_in = 0, bore_in = 0, dp_psi = 0, cd = 0.61 } = {}) {
  const D = Number(pipe_id_in), d = Number(bore_in), dp = Number(dp_psi), Cd = Number(cd);
  if (![D, d, dp, Cd].every(Number.isFinite)) return { error: "All inputs must be finite numbers." };
  if (!(D > 0)) return { error: "Pipe inside diameter must be positive (in)." };
  if (!(d > 0)) return { error: "Bore / orifice diameter must be positive (in)." };
  if (!(d < D)) return { error: "The bore diameter must be smaller than the pipe inside diameter." };
  if (!(dp > 0)) return { error: "Differential pressure must be positive (psi)." };
  if (!(Cd > 0) || Cd > 1.0) return { error: "Orifice discharge coefficient must be between 0 and 1.0 (square-edge orifice ~0.61)." };
  const beta = d / D;
  const b4 = Math.pow(beta, 4);
  const root = Math.sqrt(1 - b4 * (1 - Cd * Cd));
  const cb2 = Cd * beta * beta;
  const loss_fraction = (root - cb2) / (root + cb2);
  const permanent_loss_psi = loss_fraction * dp;
  const permanent_loss_inwc = permanent_loss_psi * 27.68;
  const recovered_psi = dp - permanent_loss_psi;
  if (![loss_fraction, permanent_loss_psi, permanent_loss_inwc, recovered_psi, beta].every(Number.isFinite)) return { error: "Orifice pressure-loss math is not a finite value." };
  return {
    beta_ratio: beta, loss_fraction, permanent_loss_psi, permanent_loss_inwc, recovered_psi, recovered_fraction: 1 - loss_fraction,
    note: "The PERMANENT (unrecovered) pressure loss across a square-edge orifice plate -- the head the pump or fan actually pays, which the dp-flow-meter tiles (flow only) leave out. The differential pressure measured across the taps is mostly recovered downstream as the jet re-expands; only a fraction stays lost. ISO 5167-1/2 gives that fraction as dW/dP = (sqrt(1 - beta^4 (1 - Cd^2)) - Cd beta^2) / (sqrt(1 - beta^4 (1 - Cd^2)) + Cd beta^2), where beta = bore / pipe ID and Cd is the orifice discharge coefficient (about 0.61). A 2 in orifice in a 4 in line (beta 0.5) loses about 73% of the differential; shrink the bore to 1.2 in (beta 0.3) and the loss climbs to 90%, while opening it to 2.8 in (beta 0.7) drops it to 51% -- so a small bore meters a wide flow range but wastes the most pressure, the central trade in sizing an orifice. Square-edge orifice plates only: a classical venturi recovers most of the differential (its permanent loss, roughly 10-20% of dP, comes from the divergent cone and is a separate calculation), and a flow nozzle sits between the two. 1 psi = 27.68 in w.c. A sizing estimate; the manufacturer's or ISO 5167 loss data governs.",
  };
}
export const orificePressureLossExample = { inputs: { pipe_id_in: 4, bore_in: 2, dp_psi: 1, cd: 0.61 } };
// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderOrificePressureLoss(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: ISO 5167-1/2 permanent pressure loss for a square-edge orifice, dW/dP = (sqrt(1 - beta^4 (1 - Cd^2)) - Cd beta^2) / (sqrt(1 - beta^4 (1 - Cd^2)) + Cd beta^2), beta = d/D, by name. Orifice plates only (a venturi recovers most of the dP -- a separate calculation). 1 psi = 27.68 in w.c. The manufacturer's or ISO 5167 loss data governs.";
  const D = _v23h_makeNumber("Pipe inside diameter (in)", "opl-D", { step: "any", min: "0" });
  const d = _v23h_makeNumber("Bore / orifice diameter (in)", "opl-d", { step: "any", min: "0" });
  const dp = _v23h_makeNumber("Differential pressure across taps (psi)", "opl-dp", { step: "any", min: "0" });
  const cd = _v23h_makeNumber("Orifice discharge coefficient Cd (~0.61)", "opl-cd", { step: "any", min: "0" }); cd.input.value = "0.61";
  for (const f of [D, d, dp, cd]) inputRegion.appendChild(f.wrap);
  const oL = _v23h_makeOut(outputRegion, "Permanent pressure loss", "opl-out-l");
  const oF = _v23h_makeOut(outputRegion, "Loss fraction of dP", "opl-out-f");
  const oR = _v23h_makeOut(outputRegion, "Recovered downstream", "opl-out-r");
  const oB = _v23h_makeOut(outputRegion, "Beta ratio (d/D)", "opl-out-b");
  const oNote = _v23h_makeOut(outputRegion, "Note", "opl-out-n");
  function readNum(i) { if (i.value === "") return NaN; const n = Number(i.value); return Number.isFinite(n) ? n : NaN; }
  const update = _v23h_debounce(() => {
    const r = computeOrificePressureLoss({ pipe_id_in: readNum(D.input), bore_in: readNum(d.input), dp_psi: readNum(dp.input), cd: readNum(cd.input) }); stepsFor(outputRegion, inputRegion, ["pipe_id_in", "bore_in", "dp_psi", "cd"], r);
    if (r.error) { oL.textContent = r.error; oF.textContent = "-"; oR.textContent = "-"; oB.textContent = "-"; oNote.textContent = ""; return; }
    oL.textContent = _v23h_fmt(r.permanent_loss_psi, 3) + " psi (" + _v23h_fmt(r.permanent_loss_inwc, 1) + " in w.c.)";
    oF.textContent = _v23h_fmt(r.loss_fraction * 100, 1) + "% lost";
    oR.textContent = _v23h_fmt(r.recovered_psi, 3) + " psi (" + _v23h_fmt(r.recovered_fraction * 100, 1) + "% recovered)";
    oB.textContent = _v23h_fmt(r.beta_ratio, 3);
    oNote.textContent = r.note;
  }, _V23H_DEB);
  _v23h_attachEx(inputRegion, () => { D.input.value = "4"; d.input.value = "2"; dp.input.value = "1"; cd.input.value = "0.61"; update(); });
  for (const f of [D, d, dp, cd]) f.input.addEventListener("input", update);
}
VELOCITY_RENDERERS["orifice-pressure-loss"] = renderOrificePressureLoss;

// ===================== spec-v1949: orifice discharge coefficient (Reader-Harris/Gallagher, ISO 5167-2) =====================
// The dp-flow-meter, gas-dp-flow-meter and orifice-pressure-loss calculators all take the discharge coefficient
// as an ENTERED number (0.61 by default). For a square-edge concentric orifice plate ISO 5167-2:2003 gives it by
// the Reader-Harris/Gallagher equation from beta, the pipe Reynolds number and the tap position:
//   C = 0.5961 + 0.0261 b^2 - 0.216 b^8 + 0.000521 (1e6 b/Re)^0.7 + (0.0188 + 0.0063 A) b^3.5 (1e6/Re)^0.3
//       + (0.043 + 0.080 e^-10L1 - 0.123 e^-7L1)(1 - 0.11 A) b^4/(1 - b^4) - 0.031 (M2 - 0.8 M2^1.1) b^1.3
//   A = (19000 b/Re)^0.8, M2 = 2 L2/(1 - b); corner taps L1 = L2 = 0, D and D/2 taps L1 = 1 and L2 = 0.47,
//   flange taps L1 = L2 = 1 in/D; plus 0.011 (0.75 - b)(2.8 - D in) when D is under 2.8 in.
// dims: in { pipe_id_in: L, bore_in: L, taps: dimensionless, reynolds_mode: dimensionless, reynolds_number: dimensionless, flow_gpm: L^3 T^-1, viscosity_cst: L^2 T^-1 } out: { discharge_coefficient: dimensionless, beta_ratio: dimensionless, flow_coefficient: dimensionless, reynolds_used: dimensionless, c_infinite_re: dimensionless, small_pipe_term: dimensionless }
export function computeOrificeDischargeCoefficient({ pipe_id_in = 0, bore_in = 0, taps = "flange", reynolds_mode = "entered", reynolds_number = 0, flow_gpm = 0, viscosity_cst = 1 } = {}) {
  const D = Number(pipe_id_in), d = Number(bore_in), re = Number(reynolds_number), q = Number(flow_gpm), nu = Number(viscosity_cst);
  if (![D, d, re, q, nu].every(Number.isFinite)) return { error: "All inputs must be finite numbers." };
  if (!(D > 0)) return { error: "Pipe inside diameter must be positive (in)." };
  if (!(d > 0)) return { error: "Bore / orifice diameter must be positive (in)." };
  if (!(d < D)) return { error: "The bore diameter must be smaller than the pipe inside diameter." };
  if (taps !== "flange" && taps !== "corner" && taps !== "d_d2") return { error: "Taps must be flange, corner, or D and D/2." };
  let Re = re;
  if (reynolds_mode === "liquid_flow") {
    if (!(q > 0)) return { error: "Liquid flow must be positive (gpm)." };
    if (!(nu > 0)) return { error: "Kinematic viscosity must be positive (cSt; water at 68 F is about 1.0)." };
    // Re = 4Q/(pi D nu): gpm to in^3/s by 231/60, cSt (1e-6 m^2/s) to in^2/s by 1/0.0254^2.
    Re = 4 * (q * 231 / 60) / (Math.PI * D * nu * 1e-6 / (0.0254 * 0.0254));
  } else if (reynolds_mode !== "entered") {
    return { error: "Reynolds number must be entered or from liquid flow." };
  } else if (!(re > 0)) {
    return { error: "Pipe Reynolds number must be positive." };
  }
  const b = d / D, b4 = Math.pow(b, 4);
  const L1 = taps === "corner" ? 0 : taps === "d_d2" ? 1 : 1 / D;
  const L2 = taps === "corner" ? 0 : taps === "d_d2" ? 0.47 : 1 / D;
  const M2 = 2 * L2 / (1 - b);
  const tap_term = (b4 / (1 - b4)) * (0.043 + 0.080 * Math.exp(-10 * L1) - 0.123 * Math.exp(-7 * L1));
  const downstream_term = -0.031 * (M2 - 0.8 * Math.pow(M2, 1.1)) * Math.pow(b, 1.3);
  const small_pipe_term = D < 2.8 ? 0.011 * (0.75 - b) * (2.8 - D) : 0;
  const base = 0.5961 + 0.0261 * b * b - 0.216 * Math.pow(b, 8);
  const A = Math.pow(19000 * b / Re, 0.8);
  const discharge_coefficient = base + 0.000521 * Math.pow(1e6 * b / Re, 0.7) + (0.0188 + 0.0063 * A) * Math.pow(b, 3.5) * Math.pow(1e6 / Re, 0.3)
    + tap_term * (1 - 0.11 * A) + downstream_term + small_pipe_term;
  const c_infinite_re = base + tap_term + downstream_term + small_pipe_term;
  const flow_coefficient = discharge_coefficient / Math.sqrt(1 - b4);
  if (![discharge_coefficient, c_infinite_re, flow_coefficient, Re].every(Number.isFinite)) return { error: "Discharge-coefficient math is not a finite value." };
  // ISO 5167-2 limits of use: d >= 12.5 mm, 50 mm <= D <= 1000 mm, 0.1 <= beta <= 0.75, and a minimum Re.
  const re_min = taps === "flange" ? Math.max(5000, 170 * b * b * D * 25.4) : b > 0.56 ? 16000 * b * b : 5000;
  const outside = [];
  if (d < 12.5 / 25.4) outside.push("bore under 0.49 in (12.5 mm)");
  if (D < 50 / 25.4 || D > 1000 / 25.4) outside.push("pipe outside 1.97 to 39.4 in (50 to 1,000 mm)");
  if (b < 0.1 || b > 0.75) outside.push("beta outside 0.10 to 0.75");
  if (Re < re_min) outside.push("Reynolds number under " + _v23h_fmt(re_min, 0));
  const in_iso_range = outside.length === 0;
  const range_verdict = in_iso_range
    ? "Inside the ISO 5167-2 limits of use for " + (taps === "flange" ? "flange" : taps === "corner" ? "corner" : "D and D/2") + " taps, where the equation's stated uncertainty is about 0.5% for beta 0.2 to 0.6."
    : "OUTSIDE the ISO 5167-2 limits of use (" + outside.join("; ") + "): the equation still returns a number, but the standard gives it no stated uncertainty there; calibrate the meter.";
  return {
    discharge_coefficient, beta_ratio: b, flow_coefficient, reynolds_used: Re, c_infinite_re, small_pipe_term,
    in_iso_range, range_verdict,
    note: "The discharge coefficient of a square-edge concentric orifice plate by the Reader-Harris/Gallagher equation of ISO 5167-2:2003 (also ASME MFC-3M), the number dp-flow-meter, gas-dp-flow-meter and orifice-pressure-loss take as entered. It depends on the beta ratio, the pipe Reynolds number and where the pressure taps are, which is why 0.61 is only a typical value: a small bore at high Reynolds number is near 0.60, and a large beta in a small line with flange taps runs higher. C falls slowly as the Reynolds number rises toward its infinite-Re value, so a meter sized at one flow reads slightly differently at another; for a gas, compute Re from the mass flow, Re = 4 m/(pi D mu), and iterate once with the flow from gas-dp-flow-meter. The flow coefficient C/sqrt(1 - beta^4) is the factor the flow equation multiplies by the bore area. This is the standard's equation only: it assumes a plate, edge sharpness, roughness and straight runs that meet ISO 5167, it does not cover quadrant-edge, conical-entrance or eccentric plates, venturis or nozzles, and it is not a calibration. Outside the limits of use it is flagged.",
  };
}
export const orificeDischargeCoefficientExample = { inputs: { pipe_id_in: 4.026, bore_in: 2.013, taps: "flange", reynolds_mode: "entered", reynolds_number: 200000, flow_gpm: 0, viscosity_cst: 1 } };
// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderOrificeDischargeCoefficient(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: ISO 5167-2:2003 (ASME MFC-3M) Reader-Harris/Gallagher orifice discharge coefficient, by name: C = 0.5961 + 0.0261 b^2 - 0.216 b^8 + 0.000521 (1e6 b/Re)^0.7 + (0.0188 + 0.0063 A) b^3.5 (1e6/Re)^0.3 + (0.043 + 0.080 e^-10L1 - 0.123 e^-7L1)(1 - 0.11 A) b^4/(1 - b^4) - 0.031 (M2 - 0.8 M2^1.1) b^1.3, A = (19000 b/Re)^0.8, plus 0.011 (0.75 - b)(2.8 - D) under 2.8 in. Square-edge concentric plates only; calibration governs.";
  const D = _v23h_makeNumber("Pipe inside diameter (in)", "odc-D", { step: "any", min: "0" });
  const d = _v23h_makeNumber("Bore / orifice diameter (in)", "odc-d", { step: "any", min: "0" });
  const taps = _v23h_makeSelect("Pressure taps", "odc-taps", [
    { value: "flange", label: "Flange taps (1 in each side)", selected: true },
    { value: "corner", label: "Corner taps" },
    { value: "d_d2", label: "D and D/2 taps" },
  ]);
  const mode = _v23h_makeSelect("Reynolds number", "odc-mode", [
    { value: "entered", label: "Entered below", selected: true },
    { value: "liquid_flow", label: "From a liquid flow and viscosity" },
  ]);
  const re = _v23h_makeNumber("Pipe Reynolds number Re_D (when entered)", "odc-re", { step: "any", min: "0" });
  const q = _v23h_makeNumber("Liquid flow (gpm, for the flow option)", "odc-q", { step: "any", min: "0" });
  const nu = _v23h_makeNumber("Kinematic viscosity (cSt, water about 1.0)", "odc-nu", { step: "any", min: "0" }); nu.input.value = "1";
  for (const f of [D, d, taps, mode, re, q, nu]) inputRegion.appendChild(f.wrap);
  const oC = _v23h_makeOut(outputRegion, "Discharge coefficient C", "odc-out-c");
  const oK = _v23h_makeOut(outputRegion, "Flow coefficient C/sqrt(1 - beta^4)", "odc-out-k");
  const oB = _v23h_makeOut(outputRegion, "Beta ratio / Reynolds number", "odc-out-b");
  const oI = _v23h_makeOut(outputRegion, "C at infinite Reynolds number", "odc-out-i");
  const oR = _v23h_makeOut(outputRegion, "Limits of use", "odc-out-r");
  const oNote = _v23h_makeOut(outputRegion, "Note", "odc-out-n");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : NaN; }
  const update = _v23h_debounce(() => {
    const r = computeOrificeDischargeCoefficient({ pipe_id_in: readNum(D.input), bore_in: readNum(d.input), taps: taps.select.value, reynolds_mode: mode.select.value, reynolds_number: readNum(re.input), flow_gpm: readNum(q.input), viscosity_cst: readNum(nu.input) }); stepsFor(outputRegion, inputRegion, ["pipe_id_in", "bore_in", "taps", "reynolds_mode", "reynolds_number", "flow_gpm", "viscosity_cst"], r);
    if (r.error) { oC.textContent = r.error; oK.textContent = "-"; oB.textContent = "-"; oI.textContent = "-"; oR.textContent = "-"; oNote.textContent = ""; return; }
    oC.textContent = _v23h_fmt(r.discharge_coefficient, 4);
    oK.textContent = _v23h_fmt(r.flow_coefficient, 4);
    oB.textContent = _v23h_fmt(r.beta_ratio, 3) + " / " + _v23h_fmt(r.reynolds_used, 0);
    oI.textContent = _v23h_fmt(r.c_infinite_re, 4);
    oR.textContent = r.range_verdict;
    oNote.textContent = r.note;
  }, _V23H_DEB);
  _v23h_attachEx(inputRegion, () => { D.input.value = "4.026"; d.input.value = "2.013"; taps.select.value = "flange"; mode.select.value = "entered"; re.input.value = "200000"; q.input.value = "0"; nu.input.value = "1"; update(); });
  for (const f of [D, d, re, q, nu]) f.input.addEventListener("input", update);
  for (const f of [taps, mode]) f.select.addEventListener("change", update);
}
VELOCITY_RENDERERS["orifice-discharge-coefficient"] = renderOrificeDischargeCoefficient;

// --- C.10: Round duct airflow and velocity (spec-v2054) ---
// Q = A x V, the first relation a balancer writes down. A 6 in round duct has
// 0.196 ft^2 of free area, so 900 fpm through it is 177 CFM and 100 CFM
// through it is moving 509 fpm. Round only and deliberately: a rectangular
// duct is given as two numbers, and pitot-traverse-cfm already takes a width
// and a height. Solving for the diameter is left to duct-sizing, which sizes
// against a friction rate rather than a velocity alone.
//
// dims: in { solve_for: dimensionless, diameter_in: L, cfm: L^3 T^-1, velocity_fpm: L T^-1 } out: { solve_for: dimensionless, diameter_in: L, area_ft2: L^2, cfm: L^3 T^-1, velocity_fpm: L T^-1 }
export function computeRoundDuctAirflow({ solve_for = "cfm", diameter_in = 0, cfm = 0, velocity_fpm = 0 } = {}) {
  const d = Number(diameter_in) || 0;
  if (solve_for !== "cfm" && solve_for !== "velocity") return { error: "Solve for cfm or velocity." };
  if (!(d > 0 && Number.isFinite(d))) return { error: "Duct inside diameter must be positive (in)." };
  const area_ft2 = (Math.PI / 4) * (d / 12) ** 2;
  let q, v;
  if (solve_for === "cfm") {
    v = Number(velocity_fpm) || 0;
    if (!(v > 0 && Number.isFinite(v))) return { error: "Air velocity must be positive (fpm)." };
    q = area_ft2 * v;
  } else {
    q = Number(cfm) || 0;
    if (!(q > 0 && Number.isFinite(q))) return { error: "Airflow must be positive (CFM)." };
    v = q / area_ft2;
  }
  // Manual D ranges, advisory: a residential branch runs roughly 600-900 fpm
  // and a trunk 700-1200; above about 900 fpm a branch is heard in the room.
  let range = "within the usual range for a branch or trunk";
  if (v < 600) range = "below about 600 fpm, slower than a branch usually runs";
  else if (v > 1200) range = "above about 1200 fpm, faster than a trunk usually runs";
  else if (v > 900) range = "above about 900 fpm, where a branch run starts to be heard";
  return { solve_for, diameter_in: d, area_ft2, cfm: q, velocity_fpm: v, range };
}

export const roundDuctAirflowExample = { inputs: { solve_for: "cfm", diameter_in: 6, velocity_fpm: 900 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
export function renderRoundDuctAirflow(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: The continuity relation Q = A x V for a round duct, with the velocity ranges ACCA Manual D / ASHRAE Fundamentals use for residential branches and trunks, by name. Round duct only; a rectangular duct is given as two sides. A quantity and balancing aid; the system's own design governs.";
  const mode = _v23h_makeSelect("Solve for", "rda-mode", [
    { value: "cfm", label: "CFM from velocity", selected: true },
    { value: "velocity", label: "Velocity from CFM" },
  ]);
  const dia = _v23h_makeNumber("Duct inside diameter (in)", "rda-dia", { step: "any", min: "0" });
  const vel = _v23h_makeNumber("Air velocity (fpm)", "rda-vel", { step: "any", min: "0" });
  const q = _v23h_makeNumber("Airflow (CFM)", "rda-q", { step: "any", min: "0" });
  for (const f of [mode, dia, vel, q]) inputRegion.appendChild(f.wrap);
  _v23h_attachEx(inputRegion, () => { mode.select.value = "cfm"; dia.input.value = "6"; vel.input.value = "900"; q.input.value = ""; update(); });
  const oOut = _v23h_makeOut(outputRegion, "Result", "rda-out");
  const oArea = _v23h_makeOut(outputRegion, "Free area", "rda-out-area");
  const oRange = _v23h_makeOut(outputRegion, "Velocity range", "rda-out-range");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = _v23h_debounce(() => {
    const r = computeRoundDuctAirflow({ solve_for: mode.select.value, diameter_in: readNum(dia.input), cfm: readNum(q.input), velocity_fpm: readNum(vel.input) }); stepsFor(outputRegion, inputRegion, ["solve_for", "diameter_in", "cfm", "velocity_fpm"], r);
    if (r.error) { oOut.textContent = r.error; oArea.textContent = ""; oRange.textContent = ""; return; }
    oOut.textContent = r.solve_for === "cfm" ? _v23h_fmt(r.cfm, 1) + " CFM" : _v23h_fmt(r.velocity_fpm, 0) + " fpm";
    oArea.textContent = _v23h_fmt(r.area_ft2, 4) + " ft2";
    oRange.textContent = _v23h_fmt(r.velocity_fpm, 0) + " fpm: " + r.range + ".";
  }, _V23H_DEB);
  for (const f of [dia.input, vel.input, q.input]) f.addEventListener("input", update);
  mode.select.addEventListener("change", update);
}
VELOCITY_RENDERERS["round-duct-airflow"] = renderRoundDuctAirflow;
