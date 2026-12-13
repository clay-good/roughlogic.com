// Group C (cont.): HVAC field-service bench.
// spec-v102 establishes this new lazy-loaded renderer module for the
// field-service and startup/recovery numbers a tech needs at the unit,
// relieving the standing calc-hvac.js cap watch instead of bumping that
// module again. Every tile keeps group: "C" (a tile's group letter is
// independent of the module that holds it -- the v28/v70..v100 split
// precedent). Tiles:
//   v102 condensate-drain, recovery-cylinder
//   v104 hvac-equipment-circuit, run-capacitor-microfarad
//   v105 vacuum-decay-test, nitrogen-pressure-test
//   v110 gas-meter-clock, furnace-temp-rise (gas-heat start-up)
// The v102 pair is GOVERNANCE.general field-service arithmetic (the code
// and the equipment data govern). The v104 pair is the electrical side of
// the same service call: hvac-equipment-circuit is the NEC 440 nameplate
// MCA/MOCP math (GOVERNANCE.electrical) and run-capacitor-microfarad is the
// first-principles capacitive-reactance bench check a tech runs at the unit
// (GOVERNANCE.general). See spec-v102.md and spec-v104.md.

import { aFig,
  DEBOUNCE_MS, debounce, makeNumber, makeSelect,
  makeOutputLine, attachExampleButton, fmt,
  makeStepsPanel,
  stepsFor,
} from "./ui-fields.js";

// v18 §7 contract guard: reject a non-finite numeric input (copied
// verbatim from the sibling calc-* modules; non-exported, no corpus row).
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

// Compact renderer factory (number inputs only here; same shape as the
// calc-finish.js _simpleRenderer).
function _simpleRenderer(spec) {
  const _rlRender = function (inputRegion, outputRegion, citationEl) {
    citationEl.textContent = spec.citation;
    attachExampleButton(inputRegion, () => fillExample(spec.example));
    const fields = {};
    // Until 2026-10-08 every field was built as a number box, so the four
    // tiles here with a select (ashrae-622-ventilation, damper-authority,
    // condensate-trap-depth, condensate-overflow-pan) showed their own
    // "must be X or Y" error after the example and offered no way to choose.
    for (const f of spec.fields) {
      const field = f.kind === "select"
        ? makeSelect(f.label, f.id || f.key, f.options)
        : makeNumber(f.label, f.id || f.key, f.attrs || { step: "any", min: "0" });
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
        // A field marked `required` passes null when blank, so the compute can
        // tell a cleared temperature from a typed 0.
        params[f.key] = f.kind === "select" ? fields[f.key].select.value : f.required && fields[f.key].input.value === "" ? null : fields[f.key].input.value === "" ? undefined : Number(fields[f.key].input.value);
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

export const HVACSERVICE_RENDERERS = {};

// ===================== spec-v102: condensate rate, drain size, slope =====================

const _PINTS_PER_GAL = 8;
function _condensateDrainSize(tons) {
  if (tons <= 20) return 0.75;
  if (tons <= 40) return 1.0;
  if (tons <= 90) return 1.25;
  if (tons <= 125) return 1.5;
  if (tons <= 250) return 2.0;
  return null; // IMC Table 307.2.2 stops at 250 tons
}
// dims: in { tons: M L^2 T^-3, pints_per_ton_hr: M^-1 L T^2, run_ft: L, slope_in_per_ft: dimensionless } out: { rate_pints_hr: L^3 T^-1, rate_gph: L^3 T^-1, min_size_in: L, fall_in: L }
export function computeCondensateDrain({ tons = 0, pints_per_ton_hr = 3, run_ft = 0, slope_in_per_ft = 0.125 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (run_ft < 0 || slope_in_per_ft < 0) return { error: "Run and slope must be non-negative." };
  if (!(tons > 0)) return { error: "Cooling capacity must be positive (tons)." };
  if (!(pints_per_ton_hr > 0)) return { error: "Condensate rate must be positive (pints per ton-hour)." };
  const rate_pints_hr = tons * pints_per_ton_hr;
  const rate_gph = rate_pints_hr / _PINTS_PER_GAL;
  const min_size_in = _condensateDrainSize(tons);
  if (min_size_in === null) return { error: "IMC Table 307.2.2 stops at 250 tons (2 in); size a larger combined drain by engineering design." };
  const fall_in = run_ft * slope_in_per_ft;
  return {
    rate_pints_hr, rate_gph, min_size_in, fall_in,
    note: "Condensate production tracks the LATENT load and indoor humidity - the per-ton rate here is a field estimate (about 2 to 4 pints per ton-hour is common in humid cooling), not a code value. The drain-size steps are IMC Table 307.2.2 by equipment capacity, which applies where the drains of more than one unit are manifolded together (a single unit's drain is not less than 3/4 in and does not reduce); the line slopes not less than 1/8 in per foot toward the discharge (IMC 307.2.1). A draw-through coil needs a proper trap to break the negative pressure. The AHJ and the equipment manual govern.",
  };
}
export const condensateDrainExample = { inputs: { tons: 3, pints_per_ton_hr: 3, run_ft: 20, slope_in_per_ft: 0.125 } };
HVACSERVICE_RENDERERS["condensate-drain"] = _simpleRenderer({
  citation: "Citation: IMC 2027 Table 307.2.2 (identical to 2021) condensate drain size by capacity (manifolded drains, up to 250 tons; 3/4 in minimum for any drain) and the 307.2.1 not-less-than-1/8-in-per-foot slope (by name); 8 pints per gallon. The per-ton condensate rate is an editable field estimate, not a code value.",
  example: condensateDrainExample.inputs,
  fields: [
    { key: "tons", label: "Cooling capacity (tons)", kind: "number" },
    { key: "pints_per_ton_hr", label: "Condensate rate (pints/ton-hr)", kind: "number", default: 3 },
    { key: "run_ft", label: "Horizontal run (ft)", kind: "number", default: 0 },
    { key: "slope_in_per_ft", label: "Slope (in/ft)", kind: "number", default: 0.125 },
  ],
  outputs: [
    { key: "p", id: "cd-out-p", label: "Condensate rate", value: (r) => fmt(r.rate_pints_hr, 1) + " pints/hr" },
    { key: "g", id: "cd-out-g", label: "Condensate rate", value: (r) => fmt(r.rate_gph, 3) + " gph" },
    { key: "s", id: "cd-out-s", label: "Minimum drain size", value: (r) => fmt(r.min_size_in, 2) + " in" },
    { key: "f", id: "cd-out-f", label: "Fall over run", value: (r) => fmt(r.fall_in, 2) + " in" },
    { key: "n", id: "cd-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeCondensateDrain,
});

// ===================== spec-v102: recovery-cylinder 80% fill =====================

const _WATER_LB_PER_GAL = 8.34;
// dims: in { water_capacity_lb: M, refrig_density_lb_gal: dimensionless, current_net_lb: M, fill_fraction: dimensionless } out: { specific_gravity: dimensionless, max_net_lb: M, remaining_lb: M, pct_full: dimensionless }
export function computeRecoveryCylinder({ water_capacity_lb = 0, refrig_density_lb_gal = 0, current_net_lb = 0, fill_fraction = 0.8 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (current_net_lb < 0) return { error: "Current charge must be non-negative." };
  if (!(water_capacity_lb > 0)) return { error: "Cylinder water capacity (WC) must be positive (lb)." };
  if (!(refrig_density_lb_gal > 0)) return { error: "Refrigerant liquid density must be positive (lb/gal)." };
  // The 80% rule is the maximum: a larger fraction used to be accepted under the citation that forbids it.
  if (!(fill_fraction > 0 && fill_fraction <= 0.8)) return { error: "Fill fraction must be over 0 and at most 0.8, the maximum safe fill of a recovery cylinder." };
  const specific_gravity = refrig_density_lb_gal / _WATER_LB_PER_GAL;
  const max_net_lb = fill_fraction * water_capacity_lb * specific_gravity;
  const remaining_lb = Math.max(0, max_net_lb - current_net_lb);
  const pct_full = current_net_lb / max_net_lb * 100;
  const action = current_net_lb >= max_net_lb ? "do not fill" : "ok to fill";
  return {
    specific_gravity, max_net_lb, remaining_lb, pct_full, action,
    note: "The 80% rule leaves room for liquid expansion with temperature - never fill past it. Water capacity (WC) and tare are stamped on the cylinder, and the NET refrigerant is the gross on the scale minus the tare. Liquid density varies with refrigerant and temperature, so read it from the property sheet. Never mix refrigerants in a recovery cylinder, and use only a cylinder rated and in-date for recovery. EPA Section 608 governs handling.",
  };
}
export const recoveryCylinderExample = { inputs: { water_capacity_lb: 50, refrig_density_lb_gal: 9.0, current_net_lb: 30, fill_fraction: 0.8 } };
HVACSERVICE_RENDERERS["recovery-cylinder"] = _simpleRenderer({
  citation: "Citation: DOT / AHRI 700 / EPA Section 608 recovery-cylinder practice (by name) - the 80% maximum fill, the stamped water-capacity (WC) and tare basis, and the never-mix-refrigerants rule; 8.34 lb per gallon water basis for specific gravity.",
  example: recoveryCylinderExample.inputs,
  fields: [
    { key: "water_capacity_lb", label: "Cylinder water capacity WC (lb)", kind: "number" },
    { key: "refrig_density_lb_gal", label: "Refrigerant liquid density (lb/gal)", kind: "number" },
    { key: "current_net_lb", label: "Refrigerant already in (net lb)", kind: "number", default: 0 },
    { key: "fill_fraction", label: "Max fill fraction", kind: "number", default: 0.8 },
  ],
  outputs: [
    { key: "m", id: "rc-out-m", label: "Max net at fill limit", value: (r) => fmt(r.max_net_lb, 1) + " lb" },
    { key: "r", id: "rc-out-r", label: "Remaining capacity", value: (r) => fmt(r.remaining_lb, 1) + " lb" },
    { key: "p", id: "rc-out-p", label: "Percent full", value: (r) => fmt(r.pct_full, 1) + "%" },
    { key: "a", id: "rc-out-a", label: "Action", value: (r) => r.action },
    { key: "n", id: "rc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeRecoveryCylinder,
});

// ===================== spec-v104: HVAC equipment circuit (NEC 440 MCA/MOCP) =====================

// NEC 240.6(A) standard overcurrent-device ampere ratings. The branch-circuit
// MOCP is the largest standard size that does not EXCEED the calculated
// maximum (NEC 440.22 is a ceiling, so round DOWN, never up).
const _STD_OCPD_A = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200];
function _ocpdRoundDown(a) {
  let pick = _STD_OCPD_A[0];
  // NEC 440.22(A) "not exceeding 175 percent": a size landing exactly on 175% is allowed.
  for (const s of _STD_OCPD_A) { if (s <= a + 1e-9 * a) pick = s; else break; }
  return pick;
}
// dims: in { compressor_rla_A: I, fan_fla_A: I, other_load_A: I, installed_breaker_A: I } out: { mca_A: I, mocp_A: I, mocp_max_A: I, min_conductor_A: I, disconnect_min_A: I, disconnect_size_A: I }
export function computeHvacEquipmentCircuit({ compressor_rla_A = 0, fan_fla_A = 0, other_load_A = 0, installed_breaker_A = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(compressor_rla_A > 0)) return { error: "Compressor rated-load amps (RLA) must be positive." };
  if (fan_fla_A < 0 || other_load_A < 0 || installed_breaker_A < 0) return { error: "Fan, other-load, and breaker amps must be non-negative." };
  const sum_all = compressor_rla_A + fan_fla_A + other_load_A;
  const largest = Math.max(compressor_rla_A, fan_fla_A, other_load_A);
  const others = sum_all - largest;
  const mca_A = 1.25 * largest + others;
  const mocp_A = _ocpdRoundDown(1.75 * largest + others);
  const mocp_max_A = _ocpdRoundDown(2.25 * largest + others);
  const min_conductor_A = mca_A;
  // spec-v2057, NEC 440.12(A)(1)/(B)(2): the disconnect is rated at least 115% of the
  // rated-load current, summed over every load it serves.
  const disconnect_min_A = 1.15 * sum_all;
  const disconnect_size_A = [30, 60, 100, 200, 400, 600, 800, 1200].find((a) => a >= disconnect_min_A - 1e-9) || null;
  let verdict;
  if (!(installed_breaker_A > 0)) verdict = "Enter the installed breaker size to check it against the maximum.";
  else if (installed_breaker_A <= mocp_A) verdict = "within the nameplate maximum (" + mocp_A + " A) - ok";
  else if (installed_breaker_A <= mocp_max_A) verdict = "above the 175% size, allowed only if needed to start (up to the 225% ceiling of " + mocp_max_A + " A)";
  else verdict = "exceeds the 225% ceiling of " + mocp_max_A + " A - too large";
  return {
    mca_A, mocp_A, mocp_max_A, min_conductor_A, disconnect_min_A, disconnect_size_A, verdict,
    note: "NEC 440.33: the minimum circuit ampacity (MCA) is 125% of the largest motor's RLA plus the sum of the other loads - size the conductor to carry at least the MCA. NEC 440.22(A): the maximum overcurrent device (MOCP) is 175% of the largest RLA plus the others, taken to the next standard size DOWN; only if that size will not let the equipment start may it go to 225%. NEC 440.12(A)(1) and (B)(2): the disconnect's ampere rating is at least 115% of the summed rated-load currents; the size shown is the next common switch rating (30, 60, 100, 200 A and up), and its horsepower rating must also cover the locked-rotor current (440.12(A)(2)). RLA is the nameplate rated-load amps (not LRA). The equipment nameplate's stamped MCA/MOCP and the AHJ govern.",
  };
}
export const hvacEquipmentCircuitExample = { inputs: { compressor_rla_A: 20, fan_fla_A: 1.5, other_load_A: 0, installed_breaker_A: 35 } };
HVACSERVICE_RENDERERS["hvac-equipment-circuit"] = _simpleRenderer({
  citation: "Citation: NEC 2023 (NFPA 70) 440.33 minimum circuit ampacity (125% of the largest motor + others) and 440.22(A) maximum overcurrent protection (175% to the next standard size down, 225% to start), and 440.12(A)(1)/(B)(2) disconnect rating (115% of the summed rated-load currents), with NEC 240.6(A) standard device sizes (by name). The nameplate MCA/MOCP and the AHJ govern. Free read-only at nfpa.org/freeaccess.",
  example: hvacEquipmentCircuitExample.inputs,
  fields: [
    { key: "compressor_rla_A", label: "Compressor RLA (A)", kind: "number" },
    { key: "fan_fla_A", label: "Condenser-fan FLA (A)", kind: "number", default: 0 },
    { key: "other_load_A", label: "Other loads (A)", kind: "number" },
    { key: "installed_breaker_A", label: "Installed breaker (A, optional)", kind: "number", default: 0 },
  ],
  outputs: [
    { key: "m", id: "hec-out-m", label: "Minimum circuit ampacity (MCA)", value: (r) => fmt(r.mca_A, 1) + " A" },
    { key: "o", id: "hec-out-o", label: "Max overcurrent (MOCP, 175%)", value: (r) => fmt(r.mocp_A, 0) + " A" },
    { key: "x", id: "hec-out-x", label: "Hard-start ceiling (225%)", value: (r) => fmt(r.mocp_max_A, 0) + " A" },
    { key: "d", id: "hec-out-d", label: "Disconnect (115%, NEC 440.12)", value: (r) => fmt(r.disconnect_min_A, 1) + " A minimum" + (r.disconnect_size_A ? ", a " + fmt(r.disconnect_size_A, 0) + " A switch" : ", above a 1,200 A switch") },
    { key: "v", id: "hec-out-v", label: "Installed breaker", value: (r) => r.verdict },
    { key: "n", id: "hec-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeHvacEquipmentCircuit,
});

// ===================== spec-v104: run-capacitor microfarad check =====================

// The in-circuit capacitance test: a run capacitor's reactance is
// Xc = 1 / (2 x pi x f x C), so the current it passes is I = V / Xc =
// V x 2 x pi x f x C, and C = I / (2 x pi x f x V). At 60 Hz that is
// C[microfarad] = 1e6 x I / (2 x pi x 60 x V) ~= 2652 x I / V.
const _CAP_K_60HZ = 1e6 / (2 * Math.PI * 60);
// dims: in { rated_uf: M^-1 L^-2 T^4 I^2, measured_volts_V: M L^2 T^-3 I^-1, measured_amps_A: I, tolerance_pct: dimensionless } out: { measured_uf: M^-1 L^-2 T^4 I^2, pct_of_rated: dimensionless, low_uf: M^-1 L^-2 T^4 I^2, high_uf: M^-1 L^-2 T^4 I^2 }
export function computeRunCapacitorMicrofarad({ rated_uf = 0, measured_volts_V = 0, measured_amps_A = 0, tolerance_pct = 6 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(rated_uf > 0)) return { error: "Nameplate capacitor rating must be positive (microfarad)." };
  if (!(measured_volts_V > 0)) return { error: "Measured voltage across the capacitor must be positive (V)." };
  if (!(measured_amps_A > 0)) return { error: "Measured current through the capacitor must be positive (A)." };
  if (!(tolerance_pct >= 0 && tolerance_pct < 100)) return { error: "Tolerance must be in [0, 100) percent." };
  const measured_uf = _CAP_K_60HZ * measured_amps_A / measured_volts_V;
  const low_uf = rated_uf * (1 - tolerance_pct / 100);
  const high_uf = rated_uf * (1 + tolerance_pct / 100);
  const pct_of_rated = measured_uf / rated_uf * 100;
  let verdict;
  if (measured_uf < low_uf) verdict = "below tolerance - weak capacitor, replace";
  else if (measured_uf > high_uf) verdict = "above tolerance - replace the capacitor";
  else verdict = "within tolerance - capacitor is good";
  return {
    measured_uf, pct_of_rated, low_uf, high_uf, verdict,
    note: "The measured value is the in-circuit capacitance from C = I / (2 x pi x f x V) at 60 Hz (the ~2652 x amps / volts field rule). Read the amps with a clamp on the capacitor lead and the volts across its terminals with the unit running. Run capacitors are commonly held to about +/-6% (the editable tolerance), start capacitors to a wider band. A reading well below rating is a weak cap that runs the motor hot; replace with the same microfarad and an equal-or-higher voltage rating. Discharge the capacitor before touching the terminals.",
  };
}
const runCapacitorExample = { inputs: { rated_uf: 45, measured_volts_V: 370, measured_amps_A: 6.2, tolerance_pct: 6 } };
HVACSERVICE_RENDERERS["run-capacitor-microfarad"] = _simpleRenderer({
  citation: "Citation: first-principles capacitive reactance Xc = 1/(2 x pi x f x C), so C[microfarad] = 1e6 x I / (2 x pi x 60 x V) ~= 2652 x amps / volts at 60 Hz (public); the +/-6% run-capacitor tolerance is the common motor-capacitor convention (editable). Discharge before handling; the licensed tech governs.",
  example: runCapacitorExample.inputs,
  fields: [
    { key: "rated_uf", label: "Nameplate rating (uF)", kind: "number" },
    { key: "measured_volts_V", label: "Measured voltage across cap (V)", kind: "number" },
    { key: "measured_amps_A", label: "Measured current through cap (A)", kind: "number" },
    { key: "tolerance_pct", label: "Tolerance (%)", kind: "number", default: 6 },
  ],
  outputs: [
    { key: "u", id: "rcm-out-u", label: "Measured capacitance", value: (r) => fmt(r.measured_uf, 1) + " uF" },
    { key: "p", id: "rcm-out-p", label: "Percent of rating", value: (r) => fmt(r.pct_of_rated, 0) + "%" },
    { key: "b", id: "rcm-out-b", label: "Tolerance band", value: (r) => fmt(r.low_uf, 1) + " to " + fmt(r.high_uf, 1) + " uF" },
    { key: "v", id: "rcm-out-v", label: "Verdict", value: (r) => r.verdict },
    { key: "n", id: "rcm-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeRunCapacitorMicrofarad,
});

// ===================== spec-v105: evacuation standing-decay (blank-off) test =====================

// The micron decay test: evacuate to a target (commonly 500 microns), valve
// off the pump, and watch the gauge over a timed window. The rise is rise =
// end - start and the rate is rise / hold. A vacuum that holds at or below
// the pass ceiling is tight and dry; one that climbs past it is either
// residual moisture/outgassing (the rise plateaus) or a leak (it climbs
// steadily). Pure rise/time arithmetic plus a threshold verdict.
// dims: in { start_micron: M L^-1 T^-2, end_micron: M L^-1 T^-2, hold_min: T, pass_ceiling_micron: M L^-1 T^-2 } out: { rise_micron: M L^-1 T^-2, rate_micron_per_min: M L^-1 T^-3 }
export function computeVacuumDecayTest({ start_micron = 0, end_micron = 0, hold_min = 0, pass_ceiling_micron = 500 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(end_micron) < Number(start_micron)) return { error: "The end reading is lower than the start: a vacuum cannot deepen with the pump valved off. Check the two readings." };
  if (!(start_micron > 0)) return { error: "Starting vacuum level must be positive (microns)." };
  if (!(end_micron > 0)) return { error: "Ending vacuum level must be positive (microns)." };
  if (!(hold_min > 0)) return { error: "Hold time must be positive (minutes)." };
  if (!(pass_ceiling_micron > 0)) return { error: "Pass ceiling must be positive (microns)." };
  const rise_micron = end_micron - start_micron;
  const rate_micron_per_min = rise_micron / hold_min;
  let verdict;
  if (end_micron <= pass_ceiling_micron) {
    verdict = "holds at or below the " + fmt(pass_ceiling_micron, 0) + "-micron ceiling - the system is tight and dry, ok to charge";
  } else {
    verdict = "rose to " + fmt(end_micron, 0) + " " + (fmt(end_micron, 0) === "1" ? "micron" : "microns") + ", above the " + fmt(pass_ceiling_micron, 0) + "-micron ceiling - not ready: a rise that plateaus is residual moisture or outgassing (keep evacuating), a rise that climbs steadily is a leak (pressure-test to find it)";
  }
  return {
    rise_micron, rate_micron_per_min, verdict,
    note: "The standing decay (blank-off) test isolates the pump and watches the gauge: evacuate to the target, close the valve to the pump, and time the rise. The 500-micron pass ceiling is the common HVAC field convention (ANSI/ACCA 5 QI-2015 (evacuate and hold at or below 500 microns) / AHRI / the equipment manual) and is editable - some manufacturers call for a deeper hold. Use an electronic micron (vacuum) gauge, not the compound gauge on the manifold. A rise that levels off below ~1000-1500 microns is usually moisture still boiling off; a steady climb that does not plateau is a leak. The equipment manufacturer and the licensed tech govern.",
  };
}
const vacuumDecayExample = { inputs: { start_micron: 300, end_micron: 450, hold_min: 15, pass_ceiling_micron: 500 } };
HVACSERVICE_RENDERERS["vacuum-decay-test"] = _simpleRenderer({
  citation: "Citation: first-principles standing-decay arithmetic (rise = end - start; rate = rise / hold). The 500-micron evacuation target and the valve-off blank-off (decay) test are the common HVAC field convention (ANSI/ACCA 5 QI-2015 (evacuate and hold at or below 500 microns) / AHRI / equipment manual, by name); the pass ceiling is an editable field value.",
  example: vacuumDecayExample.inputs,
  fields: [
    { key: "start_micron", label: "Vacuum at valve-off (microns)", kind: "number" },
    { key: "end_micron", label: "Vacuum after hold (microns)", kind: "number" },
    { key: "hold_min", label: "Hold time (min)", kind: "number" },
    { key: "pass_ceiling_micron", label: "Pass ceiling (microns)", kind: "number", default: 500 },
  ],
  outputs: [
    { key: "r", id: "vdt-out-r", label: "Total rise", value: (r) => fmt(r.rise_micron, 0) + " " + (fmt(r.rise_micron, 0) === "1" ? "micron" : "microns") },
    { key: "t", id: "vdt-out-t", label: "Rise rate", value: (r) => fmt(r.rate_micron_per_min, 1) + " microns/min" },
    { key: "v", id: "vdt-out-v", label: "Verdict", value: (r) => r.verdict },
    { key: "n", id: "vdt-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeVacuumDecayTest,
});

// ===================== spec-v105: nitrogen standing-pressure test (Gay-Lussac correction) =====================

const _F_TO_R = 459.67;
// A standing nitrogen pressure test held over hours sees the gauge move with
// ambient temperature alone (Gay-Lussac's law at constant volume: P/T is
// constant in ABSOLUTE units). This separates the thermal swing from a real
// leak: expected_P2_abs = P1_abs x T2/T1, and any pressure lost below that
// expected value is the leak.
// dims: in { start_psig: M L^-1 T^-2, start_temp_F: T, end_temp_F: T, end_psig: M L^-1 T^-2, atm_psi: M L^-1 T^-2, tolerance_psi: M L^-1 T^-2 } out: { expected_psig: M L^-1 T^-2, leak_drop_psi: M L^-1 T^-2, gauge_change_psi: M L^-1 T^-2 }
export function computeNitrogenPressureTest({ start_psig = 0, start_temp_F = null, end_temp_F = null, end_psig = 0, atm_psi = 14.7, tolerance_psi = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null; 0 F is a real reading, so a blank cannot stand in for it.
  if ([start_temp_F, end_temp_F].some((x) => x === null || x === "")) return { error: "Enter the start and end temperatures (F)." };
  // A blank temperature used to be 0 F, which "explained" a real pressure loss as a cold night.
  if (start_temp_F === null || start_temp_F === "" || end_temp_F === null || end_temp_F === "") return { error: "Enter the line temperature at the start and at the end of the test (F)." };
  if (!(start_psig > 0)) return { error: "Starting test pressure must be positive (psig)." };
  if (end_psig < 0) return { error: "Ending pressure must be non-negative (psig)." };
  if (!(atm_psi > 0)) return { error: "Atmospheric pressure must be positive (psi)." };
  if (tolerance_psi < 0) return { error: "Tolerance must be non-negative (psi)." };
  const t1_R = start_temp_F + _F_TO_R;
  const t2_R = end_temp_F + _F_TO_R;
  if (!(t1_R > 0) || !(t2_R > 0)) return { error: "Temperatures must be above absolute zero (-459.67 F)." };
  const p1_abs = start_psig + atm_psi;
  const expected_abs = p1_abs * (t2_R / t1_R);
  const expected_psig = expected_abs - atm_psi;
  const leak_drop_psi = expected_psig - end_psig;
  const gauge_change_psi = end_psig - start_psig;
  let verdict;
  if (Math.abs(leak_drop_psi) <= tolerance_psi * (1 + 1e-9) + 1e-12) { // 500 -> 499 at 1 psi read 1.0000000000000568
    verdict = "holds - the " + fmt(gauge_change_psi, 1) + " psi gauge change is explained by the temperature swing (tight, within +/-" + fmt(tolerance_psi, 1) + " psi)";
  } else if (leak_drop_psi > tolerance_psi) {
    verdict = "lost " + fmt(leak_drop_psi, 1) + " psi below the temperature-corrected " + fmt(expected_psig, 1) + " psig - a leak; soap-test the joints";
  } else {
    verdict = "reads " + fmt(-leak_drop_psi, 1) + " psi above the temperature-corrected " + fmt(expected_psig, 1) + " psig - re-check the gauge and the two temperature readings";
  }
  return {
    expected_psig, leak_drop_psi, gauge_change_psi, verdict,
    note: "Gay-Lussac's law: at a fixed volume P/T is constant in ABSOLUTE units, so the gauge reads P1_abs x T2/T1 after the temperature moves with no leak (pressures in psia = psig + atmospheric, temperatures in Rankine = F + 459.67). The leak figure is what the system lost BELOW that temperature-corrected value. Use dry nitrogen (never oxygen or acetylene), a regulated test pressure within the equipment and component ratings, and read both temperatures at the same place on the system. The equipment ratings and the AHJ govern.",
  };
}
const nitrogenPressureExample = { inputs: { start_psig: 150, start_temp_F: 70, end_temp_F: 50, end_psig: 144, atm_psi: 14.7, tolerance_psi: 1 } };
HVACSERVICE_RENDERERS["nitrogen-pressure-test"] = _simpleRenderer({
  citation: "Citation: first-principles Gay-Lussac's law - at constant volume P/T is constant in absolute units, so expected_psig = (start_psig + atm) x (end_R / start_R) - atm with R = F + 459.67 (public physics). The standing nitrogen pressure test with temperature correction is standard refrigeration leak-check practice; the equipment ratings and the AHJ govern.",
  example: nitrogenPressureExample.inputs,
  fields: [
    { key: "start_psig", label: "Test pressure at start (psig)", kind: "number" },
    { key: "start_temp_F", required: true, label: "Temperature at start (°F)", kind: "number", attrs: { step: "any" } },
    { key: "end_temp_F", required: true, label: "Temperature at end (°F)", kind: "number", attrs: { step: "any" } },
    { key: "end_psig", label: "Gauge pressure at end (psig)", kind: "number" },
    { key: "atm_psi", label: "Atmospheric pressure (psi)", kind: "number", default: 14.7 },
    { key: "tolerance_psi", label: "Leak tolerance (psi)", kind: "number", default: 1 },
  ],
  outputs: [
    { key: "e", id: "npt-out-e", label: "Temperature-corrected expected", value: (r) => fmt(r.expected_psig, 1) + " psig" },
    { key: "l", id: "npt-out-l", label: "Pressure lost to leak", value: (r) => fmt(r.leak_drop_psi, 1) + " psi" },
    { key: "g", id: "npt-out-g", label: "Raw gauge change", value: (r) => fmt(r.gauge_change_psi, 1) + " psi" },
    { key: "v", id: "npt-out-v", label: "Verdict", value: (r) => r.verdict },
    { key: "n", id: "npt-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeNitrogenPressureTest,
});

// ===================== spec-v110: gas-meter clocking (actual firing rate) =====================

const _SEC_PER_HR = 3600;
// Clock the meter: with every other gas appliance off, time one revolution of
// a known test dial. The flow is cfh = (3600 / sec_per_rev) x dial_size_cf and
// the firing rate is cfh x the fuel heating value. Compare to the nameplate.
// dims: in { sec_per_rev: T, dial_size_cf: L^3, heating_value_btu_cf: M L^-1 T^-2, nameplate_input_btuh: M L^2 T^-3 } out: { cfh: L^3 T^-1, actual_input_btuh: M L^2 T^-3 }
export function computeGasMeterClock({ sec_per_rev = 0, dial_size_cf = 0, heating_value_btu_cf = 1030, nameplate_input_btuh = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(sec_per_rev > 0)) return { error: "Seconds per revolution must be positive." };
  if (!(dial_size_cf > 0)) return { error: "Test-dial size must be positive (cubic feet per revolution)." };
  if (!(heating_value_btu_cf > 0)) return { error: "Heating value must be positive (BTU per cubic foot)." };
  if (nameplate_input_btuh < 0) return { error: "Nameplate input must be non-negative (BTU/hr)." };
  const cfh = (_SEC_PER_HR / sec_per_rev) * dial_size_cf;
  const actual_input_btuh = cfh * heating_value_btu_cf;
  let verdict;
  if (!(nameplate_input_btuh > 0)) {
    verdict = "Enter the nameplate input to compare the clocked rate against it.";
  } else {
    const pct = (actual_input_btuh / nameplate_input_btuh - 1) * 100;
    // 1e-9: 105,000 against 100,000 is 5.000000000000004% and read "overfired" at the band edge.
    if (Math.abs(pct) <= 5 + 1e-9) verdict = "firing on rate - within 5% of the " + fmt(nameplate_input_btuh, 0) + " BTU/hr nameplate";
    else if (pct > 5) verdict = "overfired - " + fmt(pct, 0) + "% above the nameplate; reduce manifold pressure or check the orifice";
    else verdict = "underfired - " + fmt(-pct, 0) + "% below the nameplate; check gas pressure, the orifice, or the meter";
  }
  return {
    cfh, actual_input_btuh, verdict,
    note: "Clock the meter with EVERY other gas appliance off (pilots included): time one full revolution of a known test dial, then cfh = (3600 / seconds-per-rev) x dial size, and the firing rate is cfh x the fuel heating value. The default 1030 BTU/cf is a typical natural-gas value - the gas utility's actual heating value governs (it varies by supply); for LP set it to about 2500 BTU/cf. Compare the clocked rate to the rating-plate input and adjust manifold pressure only within the manufacturer's stamped range. The equipment manual and the licensed tech govern.",
  };
}
export const gasMeterClockExample = { inputs: { sec_per_rev: 37, dial_size_cf: 1, heating_value_btu_cf: 1030, nameplate_input_btuh: 100000 } };
HVACSERVICE_RENDERERS["gas-meter-clock"] = _simpleRenderer({
  citation: "Citation: first-principles meter-clocking arithmetic - cfh = (3600 / seconds-per-rev) x dial size; firing rate = cfh x heating value (public). The default 1030 BTU/cf natural-gas (about 2500 for LP) heating value is an editable field; the gas utility's actual heating value and the equipment rating plate govern.",
  example: gasMeterClockExample.inputs,
  fields: [
    { key: "sec_per_rev", label: "Time per revolution (s)", kind: "number" },
    { key: "dial_size_cf", label: "Test-dial size (ft³; cubic feet per revolution)", kind: "number" },
    { key: "heating_value_btu_cf", label: "Heating value (BTU/cf)", kind: "number", default: 1030 },
    { key: "nameplate_input_btuh", label: "Nameplate input (BTU/hr, optional)", kind: "number", default: 0 },
  ],
  outputs: [
    { key: "c", id: "gmc-out-c", label: "Gas flow", value: (r) => fmt(r.cfh, 1) + " cfh" },
    { key: "i", id: "gmc-out-i", label: "Actual firing rate", value: (r) => fmt(r.actual_input_btuh, 0) + " BTU/hr" },
    { key: "v", id: "gmc-out-v", label: "Verdict", value: (r) => r.verdict },
    { key: "n", id: "gmc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeGasMeterClock,
});

// ===================== spec-v652: gas-meter clock target (inverse of the meter clock) =====================
// The on-rate stopwatch reading: given the target/nameplate firing rate, what
// seconds-per-revolution a known dial SHOULD take. sec = 3600 x dial x HV / rate.
// dims: in { target_input_btuh: M L^2 T^-3, dial_size_cf: L^3, heating_value_btu_cf: M L^-1 T^-2 } out: { sec_per_rev: T, cfh_target: L^3 T^-1, sec_per_rev_fast: T, sec_per_rev_slow: T }
export function computeGasMeterClockTarget({ target_input_btuh = 0, dial_size_cf = 0, heating_value_btu_cf = 1030 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(target_input_btuh > 0)) return { error: "Target firing rate must be positive (BTU/hr)." };
  if (!(dial_size_cf > 0)) return { error: "Test-dial size must be positive (cubic feet per revolution)." };
  if (!(heating_value_btu_cf > 0)) return { error: "Heating value must be positive (BTU per cubic foot)." };
  const cfh_target = target_input_btuh / heating_value_btu_cf;
  const sec_per_rev = _SEC_PER_HR * dial_size_cf / cfh_target;
  const sec_per_rev_fast = sec_per_rev / 1.05; // 5% overfired -> a faster revolution
  const sec_per_rev_slow = sec_per_rev / 0.95; // 5% underfired -> a slower revolution
  return {
    sec_per_rev, cfh_target, sec_per_rev_fast, sec_per_rev_slow,
    note: "The inverse of the meter-clocking tile: the seconds-per-revolution a known test dial SHOULD take if the appliance is firing at its target/nameplate rate, so you know the stopwatch reading to expect before you clock the meter. From cfh = (3600 / seconds-per-rev) x dial and rate = cfh x heating value, the on-rate time is sec = 3600 x dial x heating value / target rate. A faster revolution than this means overfired, a slower one underfired; the reported window is the +/-5% on-rate band. Clock with EVERY other gas appliance off (pilots included). The default 1030 BTU/cf is a typical natural-gas value; for LP set it to about 2500. The gas utility's actual heating value and the equipment rating plate govern; the licensed tech adjusts manifold pressure only within the stamped range.",
  };
}
export const gasMeterClockTargetExample = { inputs: { target_input_btuh: 100000, dial_size_cf: 1, heating_value_btu_cf: 1030 } };
HVACSERVICE_RENDERERS["gas-meter-clock-target"] = _simpleRenderer({
  citation: "Citation: first-principles meter-clocking arithmetic solved for the on-rate time - seconds-per-rev = 3600 x dial size x heating value / target firing rate (public), the inverse of the meter-clock tile. The default 1030 BTU/cf natural-gas (about 2500 for LP) heating value is editable; the gas utility's actual heating value and the equipment rating plate govern.",
  example: gasMeterClockTargetExample.inputs,
  fields: [
    { key: "target_input_btuh", label: "Target / nameplate firing rate (BTU/hr)", kind: "number" },
    { key: "dial_size_cf", label: "Test-dial size (ft³; cubic feet per revolution)", kind: "number" },
    { key: "heating_value_btu_cf", label: "Heating value (BTU/cf)", kind: "number", whenBlank: 1030 },
  ],
  outputs: [
    { key: "s", id: "gmct-out-s", label: "On-rate seconds per revolution", value: (r) => fmt(r.sec_per_rev, 1) + " s" },
    { key: "w", id: "gmct-out-w", label: "On-rate window (+/-5%)", value: (r) => fmt(r.sec_per_rev_fast, 1) + " to " + fmt(r.sec_per_rev_slow, 1) + " s (faster = overfired, slower = underfired)" },
    { key: "c", id: "gmct-out-c", label: "Target gas flow", value: (r) => fmt(r.cfh_target, 1) + " cfh" },
    { key: "n", id: "gmct-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeGasMeterClockTarget,
});

// ===================== spec-v110: furnace temperature rise and derived airflow =====================

const _SENSIBLE_HEAT_FACTOR = 1.08; // BTU/hr per CFM per F, sea level.
// Read supply and return air temperatures and check the rise against the
// rating-plate range; derive airflow from the heat output via the sensible-heat
// relation Qs = 1.08 x CFM x delta-T, solved for CFM.
// dims: in { return_air_F: T, supply_air_F: T, input_btuh: M L^2 T^-3, efficiency_pct: dimensionless, rise_min_F: T, rise_max_F: T } out: { delta_T_F: T, output_btuh: M L^2 T^-3, cfm: L^3 T^-1 }
export function computeFurnaceTempRise({ return_air_F = null, supply_air_F = 0, input_btuh = 0, efficiency_pct = 80, rise_min_F = 40, rise_max_F = 70 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // 0 F is a real reading, so a blank temperature cannot stand in for it.
  if ([return_air_F].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the return-air temperature (F)." };
  if (!(Number(rise_max_F) > 0) || Number(rise_min_F) > Number(rise_max_F)) return { error: "Enter the nameplate temperature-rise range (minimum and maximum, F), minimum below maximum." };
  // An efficiency is a percent; 0 < value < 1 is a fraction typed into a percent field (added 2026-09-26).
  if (["efficiency_pct"].some((k) => { const v = Number(arguments[0]?.[k]); return v > 0 && v < 1; })) return { error: "Enter efficiencies as a percent (85 for 85%), not a fraction." };
  if (!(input_btuh > 0)) return { error: "Furnace input must be positive (BTU/hr)." };
  if (!(efficiency_pct > 0)) return { error: "Efficiency must be positive (percent)." };
  if (efficiency_pct > 100) return { error: "Efficiency cannot exceed 100 percent." };
  if (rise_min_F < 0 || rise_max_F < 0) return { error: "Rating-plate rise limits must be non-negative." };
  // An inverted pair (min 84, max 70) was accepted until 2026-11-15.
  if (Number(rise_min_F) > Number(rise_max_F)) return { error: "The rating-plate minimum rise must not exceed the maximum (e.g. 40-70 F)." };
  const delta_T_F = supply_air_F - return_air_F;
  if (!(delta_T_F > 0)) return { error: "Supply air must be warmer than return air (positive temperature rise)." };
  const output_btuh = input_btuh * efficiency_pct / 100;
  const cfm = output_btuh / (_SENSIBLE_HEAT_FACTOR * delta_T_F);
  let verdict;
  if (delta_T_F < rise_min_F - 1e-9 * Math.abs(rise_min_F)) verdict = "rise low (" + fmt(delta_T_F, 0) + " F, below the " + fmt(rise_min_F, 0) + " F minimum) - airflow too high, or the burner is underfired";
  else if (delta_T_F > rise_max_F + 1e-9 * Math.abs(rise_max_F)) verdict = "rise high (" + fmt(delta_T_F, 0) + " F, above the " + fmt(rise_max_F, 0) + " F maximum) - airflow too low; check the filter, ductwork, and blower speed";
  else verdict = "rise in range (" + fmt(delta_T_F, 0) + " F, within " + fmt(rise_min_F, 0) + " to " + fmt(rise_max_F, 0) + " F)";
  return {
    delta_T_F, output_btuh, cfm, verdict,
    note: "The temperature rise is supply-air minus return-air dry-bulb, read in the plenums clear of radiant view of the heat exchanger. The rating plate stamps the allowed rise range (commonly 40 to 70 F) - it is the governing limit; the derived CFM comes from the sensible-heat relation Qs = 1.08 x CFM x delta-T solved for airflow, with output = input x efficiency (default 80%, an editable nameplate value). The 1.08 factor is sea-level standard air; at altitude or with high humidity it falls (air-density-correction gives the corrected factor), and the rating-plate range still governs. The equipment manufacturer and the licensed tech govern.",
  };
}
export const furnaceTempRiseExample = { inputs: { return_air_F: 70, supply_air_F: 120, input_btuh: 100000, efficiency_pct: 80, rise_min_F: 40, rise_max_F: 70 } };
HVACSERVICE_RENDERERS["furnace-temp-rise"] = _simpleRenderer({
  citation: "Citation: first-principles sensible-heat relation Qs = 1.08 x CFM x delta-T solved for airflow, with output = input x efficiency (public); the 1.08 sea-level air factor is fixed; the efficiency (default 80%) is editable. The rating-plate temperature-rise range and the equipment manufacturer govern.",
  example: furnaceTempRiseExample.inputs,
  fields: [
    { key: "return_air_F", required: true, label: "Return-air temp (°F)", kind: "number", attrs: { step: "any" } },
    { key: "supply_air_F", label: "Supply-air temp (°F)", kind: "number" },
    { key: "input_btuh", label: "Furnace input (BTU/hr)", kind: "number" },
    { key: "efficiency_pct", label: "Efficiency (%)", kind: "number", default: 80 },
    { key: "rise_min_F", label: "Plate min rise (°F)", kind: "number", default: 40 },
    { key: "rise_max_F", label: "Plate max rise (°F)", kind: "number", default: 70 },
  ],
  outputs: [
    { key: "d", id: "ftr-out-d", label: "Temperature rise", value: (r) => fmt(r.delta_T_F, 1) + " F" },
    { key: "o", id: "ftr-out-o", label: "Heat output", value: (r) => fmt(r.output_btuh, 0) + " BTU/hr" },
    { key: "c", id: "ftr-out-c", label: "Derived airflow", value: (r) => fmt(r.cfm, 0) + " CFM" },
    { key: "v", id: "ftr-out-v", label: "Verdict", value: (r) => r.verdict },
    { key: "n", id: "ftr-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeFurnaceTempRise,
});

// ===================== spec-v655: furnace airflow to rise (inverse of temp-rise) =====================
// Pick a blower airflow, predict the temperature rise it produces: from the
// sensible-heat relation, rise = output / (1.08 x CFM), output = input x eff.
// dims: in { input_btuh: M L^2 T^-3, efficiency_pct: dimensionless, cfm: L^3 T^-1, return_air_F: T, rise_min_F: T, rise_max_F: T } out: { output_btuh: M L^2 T^-3, delta_T_F: T, supply_air_F: T }
export function computeFurnaceAirflowToRise({ input_btuh = 0, efficiency_pct = 80, cfm = 0, return_air_F = 70, rise_min_F = 40, rise_max_F = 70 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null; 0 F is a real reading, so a blank cannot stand in for it.
  if ([return_air_F].some((x) => x === null || x === "")) return { error: "Enter the return-air temperature (F)." };
  // An efficiency is a percent; 0 < value < 1 is a fraction typed into a percent field (added 2026-09-26).
  if (["efficiency_pct"].some((k) => { const v = Number(arguments[0]?.[k]); return v > 0 && v < 1; })) return { error: "Enter efficiencies as a percent (85 for 85%), not a fraction." };
  return_air_F = Number(return_air_F);
  if (!(input_btuh > 0)) return { error: "Furnace input must be positive (BTU/hr)." };
  if (!(efficiency_pct > 0)) return { error: "Efficiency must be positive (percent)." };
  if (efficiency_pct > 100) return { error: "Efficiency cannot exceed 100 percent." };
  if (!(cfm > 0)) return { error: "Blower airflow must be positive (CFM)." };
  if (rise_min_F < 0 || rise_max_F < 0) return { error: "Rating-plate rise limits must be non-negative." };
  // An inverted pair (min 84, max 70) was accepted until 2026-11-15.
  if (Number(rise_min_F) > Number(rise_max_F)) return { error: "The rating-plate minimum rise must not exceed the maximum (e.g. 40-70 F)." };
  const output_btuh = input_btuh * efficiency_pct / 100;
  const delta_T_F = output_btuh / (_SENSIBLE_HEAT_FACTOR * cfm);
  const supply_air_F = return_air_F + delta_T_F;
  let verdict;
  if (delta_T_F < rise_min_F - 1e-9 * Math.abs(rise_min_F)) verdict = "rise low (" + fmt(delta_T_F, 0) + " F, below the " + fmt(rise_min_F, 0) + " F minimum) - this airflow is too high for the firing rate; drop to a lower blower tap";
  else if (delta_T_F > rise_max_F + 1e-9 * Math.abs(rise_max_F)) verdict = "rise high (" + fmt(delta_T_F, 0) + " F, above the " + fmt(rise_max_F, 0) + " F maximum) - this airflow is too low; raise the blower tap or clear the filter and ductwork";
  else verdict = "rise in range (" + fmt(delta_T_F, 0) + " F, within " + fmt(rise_min_F, 0) + " to " + fmt(rise_max_F, 0) + " F)";
  return {
    output_btuh, delta_T_F, supply_air_F, verdict,
    note: "The inverse of the temperature-rise tile: pick a blower airflow (a tap or a target CFM) and predict the temperature rise it produces, so the blower can be set before measuring. From the sensible-heat relation Qs = 1.08 x CFM x delta-T, the rise = output / (1.08 x CFM) with output = input x efficiency, and the supply-air temperature = return + rise. A lower airflow raises the rise (risking overheat and high-limit trips); a higher airflow lowers it (risking cold, clammy supply air and heat-exchanger condensation). The rating-plate rise range (commonly 40 to 70 F) is the governing limit. The 1.08 factor is sea-level standard air; at altitude or high humidity it falls (air-density-correction gives the corrected factor). The equipment manufacturer and the licensed tech govern.",
  };
}
export const furnaceAirflowToRiseExample = { inputs: { input_btuh: 100000, efficiency_pct: 80, cfm: 1200, return_air_F: 70, rise_min_F: 40, rise_max_F: 70 } };
HVACSERVICE_RENDERERS["furnace-airflow-to-rise"] = _simpleRenderer({
  citation: "Citation: first-principles sensible-heat relation Qs = 1.08 x CFM x delta-T solved for the rise, with output = input x efficiency (public), the inverse of the furnace temperature-rise tile; the default 80% efficiency is editable; the 1.08 sea-level air factor is fixed. The rating-plate temperature-rise range and the equipment manufacturer govern.",
  example: furnaceAirflowToRiseExample.inputs,
  fields: [
    { key: "input_btuh", label: "Furnace input (BTU/hr)", kind: "number" },
    { key: "efficiency_pct", label: "Efficiency (%)", kind: "number", whenBlank: 80 },
    { key: "cfm", label: "Blower airflow (CFM)", kind: "number" },
    { key: "return_air_F", required: true, label: "Return-air temp (°F)", kind: "number", default: 70, attrs: { step: "any" } },
    { key: "rise_min_F", label: "Plate min rise (°F)", kind: "number", default: 40 },
    { key: "rise_max_F", label: "Plate max rise (°F)", kind: "number", default: 70 },
  ],
  outputs: [
    { key: "d", id: "far-out-d", label: "Predicted temperature rise", value: (r) => fmt(r.delta_T_F, 1) + " F" },
    { key: "s", id: "far-out-s", label: "Supply-air temperature", value: (r) => fmt(r.supply_air_F, 1) + " F" },
    { key: "o", id: "far-out-o", label: "Heat output", value: (r) => fmt(r.output_btuh, 0) + " BTU/hr" },
    { key: "v", id: "far-out-v", label: "Verdict", value: (r) => r.verdict },
    { key: "n", id: "far-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeFurnaceAirflowToRise,
});

// ===================== spec-v218: blower-door air-tightness (ACH50) =====================

// dims: in { cfm50: L^3 T^-1, volume_ft3: L^3, n_factor: dimensionless, target_ach50: dimensionless, n_factor_low: dimensionless, n_factor_high: dimensionless, heating_degree_days: dimensionless } out: { ach50: T^-1, ach_nat: T^-1, cfm_nat: L^3 T^-1, cfm_nat_low_n: L^3 T^-1, cfm_nat_high_n: L^3 T^-1, spread_ratio: dimensionless, infiltration_btu_per_year: M L^2 T^-3, infiltration_btu_high_n: M L^2 T^-3, infiltration_btu_low_n: M L^2 T^-3 }
export function computeBlowerDoorAch50({ cfm50 = 0, volume_ft3 = 0, n_factor = 17, target_ach50 = 3, n_factor_low = 0, n_factor_high = 0, heating_degree_days = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(cfm50 > 0)) return { error: "Measured CFM50 must be positive (cfm)." };
  if (!(volume_ft3 > 0)) return { error: "Conditioned volume must be positive (ft^3)." };
  if (!(n_factor > 0)) return { error: "N-factor must be positive." };
  if (!(target_ach50 > 0)) return { error: "Target ACH50 must be positive." };
  const ach50 = cfm50 * 60 / volume_ft3;
  const pass = ach50 <= target_ach50 + 1e-9 * Math.abs(target_ach50);
  const verdict = pass
    ? "PASS - meets the " + fmt(target_ach50, 1) + " ACH50 target"
    : "FAIL - exceeds the " + fmt(target_ach50, 1) + " ACH50 target; air-seal and retest";
  const ach_nat = ach50 / n_factor;
  const cfm_nat = ach_nat * volume_ft3 / 60;
  // spec-v1501 (CUT to here): the N-factor SPREAD, which is what makes a single
  // natural-infiltration figure close to meaningless when N is not stated.
  if (n_factor_low < 0 || n_factor_high < 0) return { error: "The N-factor range must not be negative." };
  const has_range = n_factor_low > 0 && n_factor_high > 0;
  if (has_range && n_factor_low > n_factor_high) return { error: "The low N-factor must not exceed the high one." };
  const cfm_nat_low_n = has_range ? cfm50 / n_factor_low : 0;
  const cfm_nat_high_n = has_range ? cfm50 / n_factor_high : 0;
  const spread_ratio = has_range ? n_factor_high / n_factor_low : 0;
  const range_verdict = !has_range
    ? "(no N-factor range entered)"
    : "the same house, the same test: at N " + fmt(n_factor_low, 0) + " (cold, windy, exposed, taller) it leaks " + fmt(cfm_nat_low_n, 0) + " cfm, and at N " + fmt(n_factor_high, 0) + " (mild, sheltered, single-storey) it leaks " + fmt(cfm_nat_high_n, 0) + " cfm -- " + aFig(fmt(spread_ratio, 1)) + "x spread purely from where the building stands, which is why quoting natural infiltration without stating N is close to meaningless";
  if (heating_degree_days < 0) return { error: "Heating degree days must not be negative." };
  const has_hdd = heating_degree_days > 0;
  const infiltration_btu_per_year = has_hdd ? 1.08 * cfm_nat * 24 * heating_degree_days : 0;
  const infiltration_btu_low_n = has_hdd && has_range ? 1.08 * cfm_nat_low_n * 24 * heating_degree_days : 0;
  const infiltration_btu_high_n = has_hdd && has_range ? 1.08 * cfm_nat_high_n * 24 * heating_degree_days : 0;
  const energy_verdict = !has_hdd
    ? "(no heating degree days entered)"
    : "the seasonal heating energy attributable to infiltration is about " + fmt(infiltration_btu_per_year / 1e6, 1) + " million BTU at " + fmt(heating_degree_days, 0) + " degree days"
      + (has_range ? ", or " + fmt(infiltration_btu_high_n / 1e6, 1) + " to " + fmt(infiltration_btu_low_n / 1e6, 1) + " million across the N range -- the uncertainty in the N-factor carries straight into the energy claim" : " -- an energy term, and the only use of this figure that current practice endorses");
  const seasonal_verdict = "this is a SEASONAL AVERAGE and is wrong on any given day by a wide margin: a still mild day gives almost nothing and a windy cold night gives multiples of it. Using it to claim a house is adequately ventilated is the error building-tightness-limit exists to police, and current practice is to ventilate mechanically and treat infiltration purely as an energy term";
  if (![cfm_nat_low_n, cfm_nat_high_n, spread_ratio, infiltration_btu_per_year].every(Number.isFinite)) return { error: "Infiltration range math is not a finite value." };
  return {
    ach50, pass, verdict, ach_nat, cfm_nat,
    has_range, cfm_nat_low_n, cfm_nat_high_n, spread_ratio, range_verdict,
    has_hdd, infiltration_btu_per_year, infiltration_btu_low_n, infiltration_btu_high_n,
    energy_verdict, seasonal_verdict,
    note: "ACH50 = CFM50 x 60 / conditioned volume normalizes the blower-door reading to air changes per hour at 50 Pa; the IECC 2024 R402.5.1.3 [R402.4.1.3 in IECC 2021] sets the prescriptive limit at 4.0 ACH50 in climate zones 0-2, 3.0 in zones 3-5 and 2.5 in zones 6-8 (2021: 5.0 in zones 0-2, 3.0 in 3-8), and the performance paths at 4.0 ACH50 or 0.22 cfm/ft^2 of envelope (2021 R402.4.1.2: 5.0 or 0.28) -- the editable target. The natural air change divides ACH50 by the LBL N-factor (default 17), which depends on climate zone, building height, and wind shielding. Entering a plausible LOW and HIGH N shows the spread that single figure hides: N runs from roughly 10 in a cold, windy, exposed, taller situation to over 30 in a mild, sheltered, single-storey one, so the SAME measured CFM50 can mean a threefold range of real infiltration depending purely on where the building stands, and a natural-infiltration figure quoted without its N is close to meaningless. That range is the reason for the caution attached to the figure. Natural infiltration estimated this way is a seasonal average, wrong on any given day by a wide margin -- a still mild day gives almost nothing, a windy cold night gives multiples of the average -- so it must not be read as an hourly or design-condition rate. Entering heating degree days converts it to the seasonal energy the leakage costs, which is the use of the figure current practice endorses; using it instead to claim a house is adequately ventilated is the error the tightness limit exists to police. The model does not distinguish WHERE the leakage sits in the envelope, which matters because leakage concentrated at the top and bottom drives far more stack flow than the same leakage spread evenly, and it does not account for mechanical system operation, duct leakage to outdoors, or exhaust fan use. Volume is the conditioned volume, not the floor area. A field normalization, not a rater's signed test report. ASTM E779 / E1827 are the test methods; ASHRAE Fundamentals, RESNET or BPI protocols, and the adopted energy code govern.",
  };
}
export const blowerDoorAch50Example = { inputs: { cfm50: 960, volume_ft3: 12800, n_factor: 17, target_ach50: 3, n_factor_low: 11, n_factor_high: 25, heating_degree_days: 5400 } };
HVACSERVICE_RENDERERS["blower-door-ach50"] = _simpleRenderer({
  citation: "Citation: ACH50 = CFM50 x 60 / conditioned volume (the blower-door normalization) and the LBL natural-infiltration divide-by-N rule (by name); IECC 2024 R402.5.1.3 [R402.4.1.3 in IECC 2021] sets the prescriptive limit at 4.0 ACH50 in climate zones 0-2, 3.0 in zones 3-5 and 2.5 in zones 6-8 (2021: 5.0 in zones 0-2, 3.0 in 3-8), and the performance paths at 4.0 ACH50 or 0.22 cfm/ft^2 of envelope (2021 R402.4.1.2: 5.0 or 0.28); ASTM E779 / E1827 are the test methods. The N-factor varies with climate zone, building height, and wind shielding -- roughly 10 in a cold, windy, exposed, taller situation to over 30 in a mild, sheltered, single-storey one -- so entering a low and high N shows the threefold spread a single figure hides. Natural infiltration on this model is a SEASONAL AVERAGE, not an hourly or design-condition rate; the seasonal energy uses the standard 1.08 x cfm x 24 x heating degree days. A field normalization, not a rater's signed report.",
  example: blowerDoorAch50Example.inputs,
  fields: [
    { key: "cfm50", label: "Blower-door reading CFM50 (cfm)", kind: "number" },
    { key: "volume_ft3", label: "Conditioned volume (ft³)", kind: "number" },
    { key: "n_factor", label: "LBL N-factor (ACH50 -> natural)", kind: "number", whenBlank: 17 },
    { key: "target_ach50", label: "Target ACH50 (IECC limit)", kind: "number", whenBlank: 3 },
    { key: "n_factor_low", label: "Low N-factor for the range (0 to skip)", kind: "number", attrs: { step: "any" } },
    { key: "n_factor_high", label: "High N-factor for the range (0 to skip)", kind: "number", attrs: { step: "any" } },
    { key: "heating_degree_days", label: "Heating degree days (0 to skip the energy)", kind: "number", attrs: { step: "any" } },
  ],
  outputs: [
    { key: "a", id: "bda-out-a", label: "ACH50", value: (r) => fmt(r.ach50, 2) + " ACH50" },
    { key: "v", id: "bda-out-v", label: "Code check", value: (r) => r.verdict },
    { key: "n", id: "bda-out-n", label: "Natural air change", value: (r) => fmt(r.ach_nat, 3) + " ACH" },
    { key: "c", id: "bda-out-c", label: "Natural infiltration", value: (r) => fmt(r.cfm_nat, 1) + " cfm" },
    { key: "r", id: "bda-out-r", label: "What the N-factor hides", value: (r) => r.range_verdict },
    { key: "e", id: "bda-out-e", label: "What the leakage costs", value: (r) => r.energy_verdict },
    { key: "s", id: "bda-out-s", label: "Read it as an average", value: (r) => r.seasonal_verdict },
    { key: "z", id: "bda-out-z", label: "Note", value: (r) => r.note },
  ],
  compute: computeBlowerDoorAch50,
});

// ===================== spec-v219: ASHRAE 62.2 whole-house ventilation =====================

// dims: in { floor_area_ft2: L^2, bedrooms: dimensionless, infil_credit_cfm: L^3 T^-1, system_type: dimensionless, a_ext: dimensionless } out: { q_tot: L^3 T^-1, q_fan: L^3 T^-1 }
export function computeAshrae622Ventilation({ floor_area_ft2 = 0, bedrooms = 0, infil_credit_cfm = 0, system_type = "unbalanced", a_ext = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(floor_area_ft2 > 0)) return { error: "Conditioned floor area must be positive (ft^2)." };
  if (bedrooms < 0) return { error: "Bedroom count cannot be negative." };
  if (infil_credit_cfm < 0) return { error: "Infiltration credit cannot be negative (cfm)." };
  const q_tot = 0.03 * floor_area_ft2 + 7.5 * (bedrooms + 1);
  // 62.2 Eq. 4.2: Qfan = Qtot - Phi (Qinf x Aext). Phi = 1 for a balanced
  // system and Qinf / Qtot for an unbalanced (exhaust- or supply-only) one;
  // Aext = 1 for a detached house, the exterior share of the envelope for an
  // attached unit. Until 2026-09-19 the full credit came off every system,
  // under-ventilating an exhaust-only house (50 vs 72 cfm at a 40 cfm credit).
  const Aext = Number(a_ext);
  if (!(Aext > 0 && Aext <= 1)) return { error: "Aext must be in (0, 1] (1 for a detached house)." };
  if (system_type !== "balanced" && system_type !== "unbalanced") return { error: "System type must be balanced or unbalanced." };
  const phi = system_type === "balanced" ? 1 : Math.min(1, infil_credit_cfm / q_tot);
  const q_fan = Math.max(0, q_tot - phi * infil_credit_cfm * Aext);
  const verdict = q_fan > 0
    ? "Continuous whole-house fan required: " + fmt(q_fan, 0) + " cfm"
    : "Infiltration credit meets Qtot - no continuous fan required by 62.2";
  return {
    q_tot, q_fan, verdict,
    note: "ASHRAE 62.2-2019 Eq. 4.1a: Qtot = 0.03 x CFA + 7.5 x (Nbr + 1) sets the total required ventilation from floor area and bedrooms only (occupants assumed Nbr + 1); the fan flow is Qtot minus Phi x Qinf x Aext (Eq. 4.2): the full credit only for a balanced system, a Qinf / Qtot share of it for an exhaust- or supply-only one. The conservative default is zero credit - size the fan to the full Qtot. The credit comes from the measured air-tightness (the blower-door natural infiltration) per the 62.2 infiltration method. Local kitchen and bath exhaust is a separate requirement (the bathroom and kitchen exhaust fan calculator). A sizing aid, not a 62.2 compliance certificate.",
  };
}
export const ashrae622VentilationExample = { inputs: { floor_area_ft2: 2000, bedrooms: 3, infil_credit_cfm: 0 } };
HVACSERVICE_RENDERERS["ashrae-622-ventilation"] = _simpleRenderer({
  citation: "Citation: ASHRAE 62.2-2019 §4.1 whole-house ventilation Qtot = 0.03 x Afloor + 7.5 x (Nbr + 1), and the fan flow Qfan = Qtot - Phi (Qinf x Aext), Phi = 1 balanced or Qinf / Qtot unbalanced (Eq. 4.2) (by name). The infiltration credit comes from the measured air-tightness; the conservative default is zero credit. Local kitchen/bath exhaust is a separate 62.2 requirement. A sizing aid, not a compliance certificate.",
  example: ashrae622VentilationExample.inputs,
  fields: [
    { key: "floor_area_ft2", label: "Conditioned floor area (ft²)", kind: "number" },
    { key: "bedrooms", label: "Bedrooms (Nbr)", kind: "number" },
    { key: "infil_credit_cfm", label: "Infiltration credit Qinf (cfm)", kind: "number" },
    { key: "system_type", label: "Ventilation system", kind: "select", options: [{ value: "unbalanced", label: "Unbalanced (exhaust-only or supply-only)" }, { value: "balanced", label: "Balanced (ERV / HRV)" }] },
    { key: "a_ext", label: "Aext, exterior share of the envelope (1 = detached)", kind: "number", default: 1 },
  ],
  outputs: [
    { key: "t", id: "a62-out-t", label: "Total required Qtot", value: (r) => fmt(r.q_tot, 1) + " cfm" },
    { key: "f", id: "a62-out-f", label: "Continuous fan Qfan", value: (r) => fmt(r.q_fan, 1) + " cfm" },
    { key: "v", id: "a62-out-v", label: "Verdict", value: (r) => r.verdict },
    { key: "n", id: "a62-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAshrae622Ventilation,
});

// ===================== spec-v220: infiltration heating / cooling load =====================

// dims: in { cfm: L^3 T^-1, delta_t_f: T, delta_gr: dimensionless } out: { q_sensible: M L^2 T^-3, q_latent: M L^2 T^-3, q_total: M L^2 T^-3 }
export function computeInfiltrationLoad({ cfm = 0, delta_t_f = 0, delta_gr = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The temperature difference is a magnitude: a cooling-day 75 - 95 = -20 used to SUBTRACT the sensible load from the latent.
  delta_t_f = Math.abs(Number(delta_t_f));
  if (!(cfm > 0)) return { error: "Infiltration airflow must be positive (cfm)." };
  if (delta_gr < 0) return { error: "Humidity-ratio difference cannot be negative (grains/lb)." };
  const q_sensible = 1.08 * cfm * delta_t_f;
  const q_latent = 0.68 * cfm * delta_gr;
  const q_total = q_sensible + q_latent;
  return {
    q_sensible, q_latent, q_total,
    note: "ASHRAE air-side equations: sensible Qs = 1.08 x CFM x delta-T and latent Ql = 0.68 x CFM x delta-grains. The 1.08 and 0.68 are sea-level standard-air constants (an altitude correction is a separate adjustment). The airflow is the natural infiltration from a blower-door test or a design estimate; enter the design dry-bulb difference and, for cooling, the indoor-outdoor humidity-ratio difference in grains/lb (zero for a heating load, so the latent term drops out). This is the infiltration component only - envelope conduction (envelope-conduction-load), solar, and internal gains are separate Manual J line items. A design-load aid, not a stamped Manual J.",
  };
}
export const infiltrationLoadExample = { inputs: { cfm: 56.5, delta_t_f: 70, delta_gr: 0 } };
HVACSERVICE_RENDERERS["infiltration-load"] = _simpleRenderer({
  citation: "Citation: ASHRAE Handbook of Fundamentals air-side sensible Qs = 1.08 x CFM x delta-T and latent Ql = 0.68 x CFM x delta-grains (by name). The 1.08 and 0.68 are sea-level standard-air constants. The airflow is the natural infiltration from a blower-door test or a design estimate. The infiltration component of the load only, not a stamped Manual J.",
  example: infiltrationLoadExample.inputs,
  fields: [
    { key: "cfm", label: "Infiltration airflow (cfm)", kind: "number" },
    { key: "delta_t_f", label: "Design indoor-outdoor delta-T (°F)", kind: "number", attrs: { step: "any" } },
    { key: "delta_gr", label: "Humidity-ratio diff (grains/lb)", kind: "number" },
  ],
  outputs: [
    { key: "s", id: "ifl-out-s", label: "Sensible load", value: (r) => fmt(r.q_sensible, 0) + " Btu/h" },
    { key: "l", id: "ifl-out-l", label: "Latent load", value: (r) => fmt(r.q_latent, 0) + " Btu/h" },
    { key: "t", id: "ifl-out-t", label: "Total infiltration load", value: (r) => fmt(r.q_total, 0) + " Btu/h" },
    { key: "n", id: "ifl-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeInfiltrationLoad,
});

// ===================== spec-v386: measured outside-air percent from mixed-air temperatures =====================

// dims: in { t_ra_f: T, t_ma_f: T, t_oa_f: T } out: { pct_oa: dimensionless }
export function computeOutsideAirPercentTemps({ t_ra_f = 0, t_ma_f = 0, t_oa_f = null } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // 0 F is a real reading, so a blank temperature cannot stand in for it.
  if ([t_oa_f].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the outdoor-air temperature (F)." };
  const ra = Number(t_ra_f), ma = Number(t_ma_f), oa = Number(t_oa_f);
  if (ra === oa) return { error: "Return and outdoor temperatures must differ (zero denominator)." };
  const lo = Math.min(ra, oa), hi = Math.max(ra, oa);
  if (ma < lo || ma > hi) return { error: "Mixed-air temperature is outside the return/outdoor band -- check the sensor or the reading." };
  const pct_oa = 100 * (ra - ma) / (ra - oa);
  const low_spread = Math.abs(ra - oa) < 10;
  return {
    pct_oa, low_spread,
    note: "Measured outside-air fraction from a mixed-air temperature balance: %OA = 100 (T_ra - T_ma) / (T_ra - T_oa). The mixed-air temperature is the flow-weighted blend of return and outside air, so its position between the two reads the damper's actual outside-air fraction - the field check against the design minimum ventilation. Use well-mixed, shielded dry-bulb readings; a return-to-outdoor spread under about 10 F makes the result sensitive to sensor error. A field aid; a direct airflow measurement is more reliable.",
  };
}
export const outsideAirPercentTempsExample = { inputs: { t_ra_f: 75, t_ma_f: 68, t_oa_f: 40 } };
HVACSERVICE_RENDERERS["outside-air-percent-temps"] = _simpleRenderer({
  citation: "Citation: The mixed-air temperature balance %OA = 100 (T_ra - T_ma) / (T_ra - T_oa) (ASHRAE / AABC-NEBB field practice), the standard field check of the outside-air damper fraction against the design minimum. Needs well-mixed, shielded dry-bulb readings; a small return-to-outdoor spread (under ~10 F) makes it sensitive to sensor error. A field aid, not a substitute for a direct airflow measurement.",
  example: outsideAirPercentTempsExample.inputs,
  fields: [
    { key: "t_ra_f", label: "Return-air temperature T_ra (°F)", kind: "number" },
    { key: "t_ma_f", label: "Mixed-air temperature T_ma (°F)", kind: "number", attrs: { step: "any" } },
    { key: "t_oa_f", required: true, label: "Outdoor-air temperature T_oa (°F)", kind: "number", attrs: { step: "any" } },
  ],
  outputs: [
    { key: "pct", id: "oapt-out-pct", label: "Outside-air fraction", value: (r) => fmt(r.pct_oa, 1) + "% OA" },
    { key: "rel", id: "oapt-out-rel", label: "Reliability", value: (r) => r.low_spread ? "LOW SPREAD (< 10 F return-to-outdoor; sensitive to sensor error)" : "adequate temperature spread" },
    { key: "n", id: "oapt-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeOutsideAirPercentTemps,
});

// ===================== spec-v461: residential duct leakage CFM25 (IECC R403.3.7 / R403.3.8) =====================
// IECC 2024 Table R403.3.8 (read 2026-10-17): per 100 ft^2 over 1,000 ft^2 of conditioned floor
// area, by configuration and by fewer than 3 / 3 or more ducted returns; an absolute cfm cap at
// 1,000 ft^2 or less. IECC 2021 R403.3.6 had one per-area limit per configuration (3 / 4 / 8).
// Until 2026-10-17 the tile took only a typed limit and cited the 2021 numbers.
export const DUCT_LEAKAGE_LIMITS_2024 = {
  "rough-in": { lt3: 3, ge3: 4, small_cfm: 30 },
  installed: { lt3: 4, ge3: 6, small_cfm: 40 },
  "rough-in-inside": { lt3: 6, ge3: 8, small_cfm: 60 },
  "installed-inside": { lt3: 8, ge3: 12, small_cfm: 80 },
};
export const DUCT_LEAKAGE_LIMITS_2021 = { "rough-in": 3, installed: 4, "rough-in-inside": 8, "installed-inside": 8 };
// dims: in { leakage_cfm25: L^3 T^-1, cfa_ft2: L^2, limit: dimensionless, configuration: dimensionless, ducted_returns: dimensionless, code_edition: dimensionless } out: { normalized: dimensionless, limit: dimensionless }
export function computeDuctLeakageCfm25({ leakage_cfm25 = 0, cfa_ft2 = 0, limit = 4, configuration, ducted_returns = "fewer-than-3", code_edition = "2024" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const leak = Number(leakage_cfm25) || 0;
  const cfa = Number(cfa_ft2) || 0;
  // A caller that types a limit and names no configuration keeps that limit, as before.
  const cfg = configuration || (arguments[0] && Object.hasOwn(arguments[0], "limit") ? "custom" : "installed");
  const ed = String(code_edition);
  if (!(leak >= 0)) return { error: "Measured leakage must be non-negative (CFM25)." };
  if (!(cfa > 0)) return { error: "Conditioned floor area must be positive (ft^2)." };
  if (cfg !== "custom" && !Object.hasOwn(DUCT_LEAKAGE_LIMITS_2024, cfg)) return { error: "Configuration must be rough-in, installed, rough-in-inside, installed-inside or custom." };
  if (ed !== "2024" && ed !== "2021") return { error: "IECC edition must be 2024 or 2021." };
  if (ducted_returns !== "fewer-than-3" && ducted_returns !== "3-or-more") return { error: "Ducted returns must be fewer-than-3 or 3-or-more." };
  const normalized = leak / cfa * 100;
  let lim;
  let limit_cfm = null;
  if (cfg === "custom") lim = Number(limit) || 0;
  else if (ed === "2021") lim = DUCT_LEAKAGE_LIMITS_2021[cfg];
  else {
    const row = DUCT_LEAKAGE_LIMITS_2024[cfg];
    lim = row[ducted_returns === "3-or-more" ? "ge3" : "lt3"];
    if (cfa <= 1000) limit_cfm = row.small_cfm;
  }
  if (!(lim > 0)) return { error: "Leakage limit must be positive (CFM25 per 100 ft^2)." };
  // 1e-9: 64.2 CFM25 on 2,140 ft^2 is 3.0000000000000004, which failed a limit of 3 it meets.
  const passes = limit_cfm != null ? leak <= limit_cfm * (1 + 1e-9) : normalized <= lim * (1 + 1e-9);
  const basis = cfg === "custom" ? "the entered limit"
    : limit_cfm != null ? "IECC 2024 Table R403.3.8, " + limit_cfm + " CFM25 total for a duct system serving 1,000 ft^2 or less"
    : ed === "2021" ? "IECC 2021 R403.3.6"
    : "IECC 2024 Table R403.3.8 (" + (ducted_returns === "3-or-more" ? "3 or more" : "fewer than 3") + " ducted returns)";
  return {
    normalized, passes, limit: lim, limit_cfm, configuration: cfg, code_edition: ed, basis,
    note: "Residential duct leakage: a blower (duct blaster) pressurizes the duct system to 25 Pa and the total leakage is normalized to the conditioned floor area, CFM25 per 100 ft^2 = leakage / area x 100. IECC 2024 Table R403.3.8 [R403.3.6 in IECC 2021] sets the limit by configuration: equipment not yet installed 3 (4 with 3 or more ducted returns), all components installed 4 (6), rough-in with the ductwork entirely in conditioned space 6 (8), installed and entirely in conditioned space 8 (12); a system serving 1,000 ft^2 or less is held to a total of 30 / 40 / 60 / 80 CFM25 instead. IECC 2021 used 3 / 4 / 8 per 100 ft^2 with no return or small-system rule. R403.3.7 [R403.3.5 in 2021] is the test method. A tighter system wastes less conditioned air into attics and crawlspaces. A field aid; the adopted energy code, the required test type, and the rater govern.",
  };
}
export const ductLeakageCfm25Example = { inputs: { leakage_cfm25: 80, cfa_ft2: 2000, limit: 4 } };
HVACSERVICE_RENDERERS["duct-leakage-cfm25"] = _simpleRenderer({
  citation: "Citation: Residential duct leakage (IECC 2024 R403.3.7 test, Table R403.3.8 limits [R403.3.5 / R403.3.6 in IECC 2021]): normalized = leakage CFM25 / conditioned floor area x 100, compared to the table limit for the configuration and the number of ducted returns (4 CFM25 per 100 ft^2 with all components installed and fewer than 3 returns), or to a total of 30 to 80 CFM25 for a system serving 1,000 ft^2 or less. IECC 2021 used 3 / 4 / 8 per 100 ft^2. A field aid; the adopted energy code, the required test type, and the rater govern.",
  example: ductLeakageCfm25Example.inputs,
  fields: [
    { key: "leakage_cfm25", label: "Measured total leakage at 25 Pa (CFM25)", kind: "number" },
    { key: "cfa_ft2", label: "Conditioned floor area (ft²)", kind: "number" },
    { key: "configuration", label: "Test configuration", kind: "select", options: [{ value: "installed", label: "All components installed", selected: true }, { value: "custom", label: "Custom limit (enter below)" }, { value: "rough-in", label: "Rough-in, equipment not installed" }, { value: "installed-inside", label: "Installed, ducts entirely in conditioned space" }, { value: "rough-in-inside", label: "Rough-in, ducts entirely in conditioned space" }] },
    { key: "ducted_returns", label: "Ducted returns", kind: "select", options: [{ value: "fewer-than-3", label: "Fewer than 3", selected: true }, { value: "3-or-more", label: "3 or more" }] },
    { key: "code_edition", label: "IECC edition", kind: "select", options: [{ value: "2024", label: "IECC 2024", selected: true }, { value: "2021", label: "IECC 2021" }] },
    { key: "limit", label: "Custom limit (CFM25 per 100 ft², Custom configuration only)", kind: "number", whenBlank: 4 },
  ],
  outputs: [
    { key: "norm", id: "dlc-out-norm", label: "Normalized leakage", value: (r) => fmt(r.normalized, 2) + " CFM25 / 100 ft^2" },
    { key: "pass", id: "dlc-out-pass", label: "Result", value: (r) => (r.passes ? "PASS" : "FAIL") + (r.limit_cfm != null ? " (" + (r.passes ? "<= " : "> ") + fmt(r.limit_cfm, 0) + " CFM25 total)" : " (" + (r.passes ? "<= " : "> ") + fmt(r.limit, 1) + " per 100 ft^2)") + " -- " + r.basis },
    { key: "n", id: "dlc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDuctLeakageCfm25,
});

// ===================== spec-v583 C: excess air from flue-gas O2 =====================
// EA = CO2>0 ? (CO2max/CO2 - 1)*100 : O2/(20.9-O2)*100.
// dims: in { measured_o2_pct: dimensionless, measured_co2_pct: dimensionless, co2max_pct: dimensionless } out: { excess_air_pct: dimensionless }
export function computeExcessAirO2({ measured_o2_pct = 0, measured_co2_pct = 0, co2max_pct = 11.7 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const o2 = Number(measured_o2_pct) || 0;
  const co2 = Number(measured_co2_pct) || 0;
  const co2max = Number(co2max_pct) || 0;
  const useCo2 = co2 > 0;
  if (useCo2) {
    if (!(co2max > 0)) return { error: "Ultimate CO2max must be positive (%)." };
    if (co2 > co2max) return { error: "Measured CO2 cannot exceed the fuel's ultimate CO2max." };
  } else {
    if (!(o2 < 20.9)) return { error: "Oxygen at or above 20.9% means no combustion." };
    if (o2 < 0) return { error: "Oxygen cannot be negative (%)." };
  }
  const excess_air_pct = useCo2 ? (co2max / co2 - 1) * 100 : o2 / (20.9 - o2) * 100;
  const in_band = excess_air_pct >= 15 && excess_air_pct <= 25;
  return {
    excess_air_pct, method: useCo2 ? "CO2" : "O2", in_band,
    note: "The oxygen form assumes complete combustion, so measurable CO understates the excess air (some oxygen went to CO, not to dilution) - confirm CO is low and sample dry, air-free oxygen in the flue. A gas appliance targets about 3 to 4% oxygen (about 15 to 25% excess air): too little makes CO, too much wastes heat up the flue. The analyzer, the appliance, and the manufacturer instructions govern - a tuning aid, not a certified combustion test.",
  };
}
export const excessAirO2Example = { inputs: { measured_o2_pct: 4, measured_co2_pct: 0, co2max_pct: 11.7 } };
function _v583renderExcessAirO2(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: A tuning aid, not a certified combustion test; the analyzer, the appliance, and the manufacturer instructions govern. Citation: ASME PTC 4.1 / combustion analysis practice excess air from flue-gas oxygen, by name. EA = O2 / (20.9 - O2) x 100, or from carbon dioxide EA = (CO2max / CO2 - 1) x 100 (CO2max ~ 11.7% natural gas, 13.7% propane, 15.3% #2 oil). The oxygen form assumes complete combustion, so measurable CO understates the excess air; a gas appliance targets about 3 to 4% oxygen (15 to 25% excess air).";
  const o2 = makeNumber("Flue-gas O2 (%, dry air-free)", "eao-o2", { step: "any", min: "0", max: "20.9" });
  const co2 = makeNumber("Flue-gas CO2 (%, 0 to use the O2 form)", "eao-co2", { step: "any", min: "0" });
  const co2max = makeNumber("Fuel CO2max (%: 11.7 gas / 13.7 propane / 15.3 oil)", "eao-co2max", { step: "any", min: "0" });
  for (const f of [o2, co2, co2max]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { o2.input.value = "4"; co2.input.value = "0"; co2max.input.value = "11.7"; update(); });
  const oEA = makeOutputLine(outputRegion, "Excess air", "eao-out-ea");
  const oBand = makeOutputLine(outputRegion, "Within the 15-25% target band?", "eao-out-band");
  const oNote = makeOutputLine(outputRegion, "Note", "eao-out-note");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeExcessAirO2({ measured_o2_pct: readNum(o2.input), measured_co2_pct: readNum(co2.input), co2max_pct: co2max.input.value === "" ? 11.7 : readNum(co2max.input) }); stepsFor(outputRegion, inputRegion, ["measured_o2_pct", "measured_co2_pct", "co2max_pct"], r);
    if (r.error) { oEA.textContent = r.error; oBand.textContent = "-"; oNote.textContent = ""; return; }
    oEA.textContent = fmt(r.excess_air_pct, 1) + "% (" + r.method + " method)";
    oBand.textContent = r.in_band ? "YES - well-tuned" : "NO - " + (r.excess_air_pct < 15 ? "too little air, risks CO" : "too much air, wastes flue heat");
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [o2, co2, co2max]) f.input.addEventListener("input", update);
}
HVACSERVICE_RENDERERS["excess-air-o2"] = _v583renderExcessAirO2;

// ===================== spec-v584 C: air-free CO correction =====================
// CO_air_free = CO_measured * 20.9 / (20.9 - O2).
// dims: in { measured_co_ppm: dimensionless, measured_o2_pct: dimensionless } out: { co_air_free_ppm: dimensionless }
export function computeCoAirFree({ measured_co_ppm = 0, measured_o2_pct = null } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A blank O2 used to be 0%, which applies no correction and labels the raw reading "air-free".
  if (measured_o2_pct === null || measured_o2_pct === "") return { error: "Enter the flue O2 reading (%); without it the CO cannot be corrected to air-free." };
  const co = Number(measured_co_ppm) || 0;
  const o2 = Number(measured_o2_pct) || 0;
  if (co < 0) return { error: "Measured CO cannot be negative (ppm)." };
  if (!(o2 < 20.9)) return { error: "Oxygen at or above 20.9% means no combustion product to correct." };
  if (o2 < 0) return { error: "Oxygen cannot be negative (%)." };
  const co_air_free_ppm = co * 20.9 / (20.9 - o2);
  const over_ansi = co_air_free_ppm > 400 + 1e-9 * Math.abs(400);
  const over_field = co_air_free_ppm > 100 + 1e-9 * Math.abs(100);
  return {
    co_air_free_ppm, over_ansi, over_field,
    note: "As-measured CO is diluted by excess and dilution air and reads deceptively low, so a dangerous appliance can look acceptable. The sample must be taken in the flue, before the draft hood or dilution air, or the correction over-inflates. The correction scales the reading to a no-dilution basis for comparison to the air-free limit (400 ppm ANSI Z21, under 100 ppm field target). The analyzer and the manufacturer instructions govern - a safety-screening aid, not a certified combustion test.",
  };
}
export const coAirFreeExample = { inputs: { measured_co_ppm: 60, measured_o2_pct: 8 } };
function _v584renderCoAirFree(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: A safety-screening aid, not a certified combustion test; the analyzer and the manufacturer instructions govern. Citation: ANSI Z21 400 ppm air-free limit / BPI field practice air-free CO correction, by name. CO_air_free = CO_measured x 20.9 / (20.9 - measured_O2). As-measured CO is diluted by excess and dilution air and reads deceptively low; sample in the flue before the draft hood or dilution air. Limits: 400 ppm air-free (ANSI), under 100 ppm field target.";
  const co = makeNumber("Measured CO (ppm)", "caf-co", { step: "any", min: "0" });
  const o2 = makeNumber("Flue-gas O2 at the same point (%)", "caf-o2", { step: "any", min: "0", max: "20.9" });
  for (const f of [co, o2]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { co.input.value = "60"; o2.input.value = "8"; update(); });
  const oCO = makeOutputLine(outputRegion, "Air-free CO", "caf-out-co");
  const oFlag = makeOutputLine(outputRegion, "Against the limits", "caf-out-flag");
  const oNote = makeOutputLine(outputRegion, "Note", "caf-out-note");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeCoAirFree({ measured_co_ppm: readNum(co.input), measured_o2_pct: readNum(o2.input) }); stepsFor(outputRegion, inputRegion, ["measured_co_ppm", "measured_o2_pct"], r);
    if (r.error) { oCO.textContent = r.error; oFlag.textContent = "-"; oNote.textContent = ""; return; }
    oCO.textContent = fmt(r.co_air_free_ppm, 0) + " ppm (air-free)";
    oFlag.textContent = r.over_ansi ? "OVER the 400 ppm ANSI limit - shut down / red-tag per policy" : (r.over_field ? "Over the 100 ppm field target - investigate" : "Under the 100 ppm field target - acceptable, worth watching");
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [co, o2]) f.input.addEventListener("input", update);
}
HVACSERVICE_RENDERERS["co-air-free"] = _v584renderCoAirFree;

// --- spec-v622 C: Draft-hood dilution ratio from two O2 readings ---
// dilution_ratio = (20.9 - O2_appliance)/(20.9 - O2_diluted); dilution_air_fraction = (O2_diluted - O2_appliance)/(20.9 - O2_appliance).
// dims: in { appliance_o2_pct: dimensionless, diluted_o2_pct: dimensionless } out: { dilution_ratio: dimensionless, dilution_air_fraction_pct: dimensionless, co_read_fraction_pct: dimensionless }
export function computeDraftHoodDilution({ appliance_o2_pct = 0, diluted_o2_pct = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const oa = Number(appliance_o2_pct);
  const od = Number(diluted_o2_pct);
  if (!Number.isFinite(oa) || oa < 0 || oa >= 20.9) return { error: "Appliance O2 must be in [0, 20.9) percent." };
  if (!Number.isFinite(od) || od < 0 || od >= 20.9) return { error: "Diluted O2 must be in [0, 20.9) percent." };
  if (!(od > oa)) return { error: "Diluted O2 must be greater than the appliance O2 - dilution only raises the O2 (check the sample points are not swapped)." };
  const dilution_ratio = (20.9 - oa) / (20.9 - od);
  const dilution_air_fraction_pct = (od - oa) / (20.9 - oa) * 100;
  const co_read_fraction_pct = 1 / dilution_ratio * 100;
  return {
    dilution_ratio, dilution_air_fraction_pct, co_read_fraction_pct,
    note: "The appliance O2 is measured at the appliance flue outlet, before the draft hood; the diluted O2 in the vent connector, after it. Dilution with room air (20.9% O2) raises the O2, and a CO or efficiency reading taken in the diluted stream understates the real flue value by this same ratio - so the air-free CO sample (co-air-free) must be taken before the draft hood. The analyzer and the manufacturer instructions govern - a diagnostic aid, not a certified combustion test.",
  };
}
export const draftHoodDilutionExample = { inputs: { appliance_o2_pct: 5, diluted_o2_pct: 12 } };
function _v622renderDraftHoodDilution(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: A diagnostic aid, not a certified combustion test; the analyzer and the manufacturer instructions govern. Citation: combustion-analysis practice, ambient-oxygen (20.9%) dilution mass balance, by name. dilution_ratio = (20.9 - O2_appliance) / (20.9 - O2_diluted); dilution_air_fraction = (O2_diluted - O2_appliance) / (20.9 - O2_appliance). The appliance O2 is sampled at the flue outlet before the draft hood, the diluted O2 in the vent connector after it. A CO reading in the diluted stream understates the real flue value by this ratio - sample the air-free CO before the draft hood.";
  const oa = makeNumber("Appliance O2, before the draft hood (%)", "dhd-oa", { step: "any", min: "0", max: "20.9" });
  const od = makeNumber("Diluted O2, after the draft hood (%)", "dhd-od", { step: "any", min: "0", max: "20.9" });
  for (const f of [oa, od]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { oa.input.value = "5"; od.input.value = "12"; update(); });
  const oR = makeOutputLine(outputRegion, "Dilution ratio", "dhd-out-r");
  const oF = makeOutputLine(outputRegion, "Dilution air / CO under-read", "dhd-out-f");
  const oNote = makeOutputLine(outputRegion, "Note", "dhd-out-note");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeDraftHoodDilution({ appliance_o2_pct: readNum(oa.input), diluted_o2_pct: readNum(od.input) }); stepsFor(outputRegion, inputRegion, ["appliance_o2_pct", "diluted_o2_pct"], r);
    if (r.error) { oR.textContent = r.error; oF.textContent = "-"; oNote.textContent = ""; return; }
    oR.textContent = fmt(r.dilution_ratio, 2) + "x (total flue to combustion products)";
    oF.textContent = fmt(r.dilution_air_fraction_pct, 1) + "% room air - a CO reading here shows " + fmt(r.co_read_fraction_pct, 0) + "% of the true flue value";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [oa, od]) f.input.addEventListener("input", update);
}
HVACSERVICE_RENDERERS["draft-hood-dilution"] = _v622renderDraftHoodDilution;

// ===================== spec-v585 C: theoretical chimney draft =====================
// D_t = 0.52*B*H*(1/T_o_R - 1/T_m_R), Rankine. D_net = factor*D_t.
// dims: in { stack_height_ft: L, ambient_temp_f: T, mean_flue_temp_f: T, baro_psia: M L^-1 T^-2, net_factor: dimensionless } out: { draft_theoretical_inwc: M L^-1 T^-2, draft_net_inwc: M L^-1 T^-2 }
export function computeChimneyDraft({ stack_height_ft = 0, ambient_temp_f = null, mean_flue_temp_f = null, baro_psia = 14.7, net_factor = 0.6 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A blank ambient read as 0 F, a cold-day draft the chimney does not get most of the year.
  if ([ambient_temp_f, mean_flue_temp_f].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the ambient and mean flue-gas temperatures (F)." };
  if (Number(net_factor) > 1) return { error: "The net factor is the share of theoretical draft left after flow losses and cannot exceed 1." };
  const H = Number(stack_height_ft) || 0;
  const to_f = Number(ambient_temp_f);
  const tm_f = Number(mean_flue_temp_f);
  const B = Number(baro_psia) || 0;
  const factor = Number(net_factor) || 0;
  if (!(H > 0)) return { error: "Stack height must be positive (ft)." };
  if (!(B > 0)) return { error: "Barometric pressure must be positive (psia)." };
  const To_R = to_f + 460;
  const Tm_R = tm_f + 460;
  if (!(To_R > 0) || !(Tm_R > 0)) return { error: "Temperatures must be above absolute zero." };
  if (!(tm_f > to_f)) return { error: "Mean flue temperature must be above ambient (no draft otherwise)." };
  if (!(factor > 0)) return { error: "Net-available factor must be positive." };
  const draft_theoretical_inwc = 0.52 * B * H * (1 / To_R - 1 / Tm_R);
  const draft_net_inwc = factor * draft_theoretical_inwc;
  return {
    draft_theoretical_inwc, draft_net_inwc,
    note: "This is the theoretical no-flow draft, so the net available after flow and fitting losses is far lower (apply about 0.5 to 0.8). The barometric pressure must be altitude-corrected because thinner air at elevation cuts the draft. The temperatures must be absolute (Rankine), and T_m is the mean flue temperature, not the outlet. The venting standard (NFPA 211) and the appliance instructions govern - a design aid, not a venting sign-off.",
  };
}
export const chimneyDraftExample = { inputs: { stack_height_ft: 30, ambient_temp_f: 60, mean_flue_temp_f: 400, baro_psia: 14.7, net_factor: 0.6 } };
function _v585renderChimneyDraft(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: A design aid, not a venting sign-off; the venting standard (NFPA 211) and the appliance instructions govern. Citation: ASHRAE Handbook HVAC Systems (chimney/vent) / NFPA 211 theoretical chimney draft, by name. D_t = 0.52 x B x H x (1/T_o - 1/T_m) with temperatures in Rankine and D_t in inches of water column; D_net = factor x D_t (factor 0.5 to 0.8). The barometric pressure must be altitude-corrected (thinner air at elevation cuts the draft), and T_m is the mean flue temperature, not the outlet.";
  const H = makeNumber("Stack height (ft)", "chd-h", { step: "any", min: "0" });
  const to = makeNumber("Ambient temperature (°F)", "chd-to", { step: "any" });
  const tm = makeNumber("Mean flue-gas temperature (°F)", "chd-tm", { step: "any" });
  const B = makeNumber("Barometric pressure (psia, altitude-corrected)", "chd-b", { step: "any", min: "0" });
  const factor = makeNumber("Net-available factor (0.5-0.8)", "chd-f", { step: "any", min: "0" });
  for (const f of [H, to, tm, B, factor]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { H.input.value = "30"; to.input.value = "60"; tm.input.value = "400"; B.input.value = "14.7"; factor.input.value = "0.6"; update(); });
  const oDt = makeOutputLine(outputRegion, "Theoretical draft", "chd-out-dt");
  const oDnet = makeOutputLine(outputRegion, "Net-available draft (estimate)", "chd-out-dnet");
  const oNote = makeOutputLine(outputRegion, "Note", "chd-out-note");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeChimneyDraft({ stack_height_ft: readNum(H.input), ambient_temp_f: to.input.value === "" ? null : readNum(to.input), mean_flue_temp_f: tm.input.value === "" ? null : readNum(tm.input), baro_psia: B.input.value === "" ? 14.7 : readNum(B.input), net_factor: factor.input.value === "" ? 0.6 : readNum(factor.input) }); stepsFor(outputRegion, inputRegion, ["stack_height_ft", "ambient_temp_f", "mean_flue_temp_f", "baro_psia", "net_factor"], r);
    if (r.error) { oDt.textContent = r.error; oDnet.textContent = "-"; oNote.textContent = ""; return; }
    oDt.textContent = fmt(r.draft_theoretical_inwc, 3) + " in wc";
    oDnet.textContent = fmt(r.draft_net_inwc, 3) + " in wc";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [H, to, tm, B, factor]) f.input.addEventListener("input", update);
}
HVACSERVICE_RENDERERS["chimney-draft"] = _v585renderChimneyDraft;

// ===================== spec-v669 C: chimney height for a target draft (inverse of chimney-draft) =====================
// H = D_net_target / (factor * 0.52 * B * (1/T_o_R - 1/T_m_R)), Rankine.
// dims: in { target_draft_net_inwc: M L^-1 T^-2, ambient_temp_f: T, mean_flue_temp_f: T, baro_psia: M L^-1 T^-2, net_factor: dimensionless } out: { required_height_ft: L }
export function computeChimneyHeightForDraft({ target_draft_net_inwc = 0, ambient_temp_f = null, mean_flue_temp_f = null, baro_psia = 14.7, net_factor = 0.6 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A blank ambient read as 0 F, a cold-day draft the chimney does not get most of the year.
  if ([ambient_temp_f, mean_flue_temp_f].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the ambient and mean flue-gas temperatures (F)." };
  if (Number(net_factor) > 1) return { error: "The net factor is the share of theoretical draft left after flow losses and cannot exceed 1." };
  const target = Number(target_draft_net_inwc) || 0;
  const to_f = Number(ambient_temp_f);
  const tm_f = Number(mean_flue_temp_f);
  const B = Number(baro_psia) || 0;
  const factor = Number(net_factor) || 0;
  if (!(target > 0)) return { error: "Target net draft must be positive (in wc)." };
  if (!(B > 0)) return { error: "Barometric pressure must be positive (psia)." };
  const To_R = to_f + 460;
  const Tm_R = tm_f + 460;
  if (!(To_R > 0) || !(Tm_R > 0)) return { error: "Temperatures must be above absolute zero." };
  if (!(tm_f > to_f)) return { error: "Mean flue temperature must be above ambient (no draft otherwise)." };
  if (!(factor > 0)) return { error: "Net-available factor must be positive." };
  // Inverse of D_net = factor * 0.52 * B * H * (1/T_o - 1/T_m): H = D_net_target / (factor * 0.52 * B * (1/T_o - 1/T_m)).
  const draft_per_ft = factor * 0.52 * B * (1 / To_R - 1 / Tm_R);
  const required_height_ft = target / draft_per_ft;
  if (!Number.isFinite(required_height_ft) || !(required_height_ft > 0)) return { error: "Chimney-height math is not a finite positive value." };
  return {
    required_height_ft,
    note: "The stack height needed to produce a target NET draft, the inverse of the chimney-draft tile: H = D_net_target / (net_factor x 0.52 x B x (1/T_o - 1/T_m)) with temperatures absolute (Rankine). Enter the net draft the appliance actually needs (the net_factor of 0.5-0.8 already accounts for flow and fitting losses off the theoretical no-flow draft). The barometric pressure must be altitude-corrected because thinner air at elevation cuts the draft, so a taller stack is needed higher up, and T_m is the mean flue temperature, not the outlet. The venting standard (NFPA 211) and the appliance instructions govern - a design aid, not a venting sign-off.",
  };
}
export const chimneyHeightForDraftExample = { inputs: { target_draft_net_inwc: 0.1046, ambient_temp_f: 60, mean_flue_temp_f: 400, baro_psia: 14.7, net_factor: 0.6 } };
function renderChimneyHeightForDraft(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: A design aid, not a venting sign-off; the venting standard (NFPA 211) and the appliance instructions govern. Citation: ASHRAE Handbook HVAC Systems (chimney/vent) / NFPA 211 theoretical chimney draft solved for the height: H = D_net_target / (net_factor x 0.52 x B x (1/T_o - 1/T_m)), temperatures in Rankine, D in inches of water column. Enter the NET draft the appliance needs (net_factor 0.5 to 0.8 accounts for flow and fitting losses). The barometric pressure must be altitude-corrected (thinner air at elevation cuts the draft), and T_m is the mean flue temperature, not the outlet.";
  const dt = makeNumber("Target net draft (in wc)", "chhd-dt", { step: "any", min: "0" });
  const to = makeNumber("Ambient temperature (°F)", "chhd-to", { step: "any" });
  const tm = makeNumber("Mean flue-gas temperature (°F)", "chhd-tm", { step: "any" });
  const B = makeNumber("Barometric pressure (psia, altitude-corrected)", "chhd-b", { step: "any", min: "0" });
  const factor = makeNumber("Net-available factor (0.5-0.8)", "chhd-f", { step: "any", min: "0" });
  for (const f of [dt, to, tm, B, factor]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { dt.input.value = "0.1046"; to.input.value = "60"; tm.input.value = "400"; B.input.value = "14.7"; factor.input.value = "0.6"; update(); });
  const oH = makeOutputLine(outputRegion, "Required stack height", "chhd-out-h");
  const oNote = makeOutputLine(outputRegion, "Note", "chhd-out-note");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeChimneyHeightForDraft({ target_draft_net_inwc: readNum(dt.input), ambient_temp_f: to.input.value === "" ? null : readNum(to.input), mean_flue_temp_f: tm.input.value === "" ? null : readNum(tm.input), baro_psia: B.input.value === "" ? 14.7 : readNum(B.input), net_factor: factor.input.value === "" ? 0.6 : readNum(factor.input) }); stepsFor(outputRegion, inputRegion, ["target_draft_net_inwc", "ambient_temp_f", "mean_flue_temp_f", "baro_psia", "net_factor"], r);
    if (r.error) { oH.textContent = r.error; oNote.textContent = ""; return; }
    oH.textContent = fmt(r.required_height_ft, 1) + " ft";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [dt, to, tm, B, factor]) f.input.addEventListener("input", update);
}
HVACSERVICE_RENDERERS["chimney-height-for-draft"] = renderChimneyHeightForDraft;

// ===================== spec-v594 C: flue-gas combustion efficiency (stack loss) =====================
// CO2 = CO2max x (1 - O2/20.9); qA = dT_C x (A1/CO2 + B); eff_net = 100 - qA; eff_gross ~ eff_net x LHV/HHV.
const _V594_FUELS = {
  natural_gas: { co2max: 11.7, a1: 0.37, b: 0.009, lhv_hhv: 0.902 },
  propane: { co2max: 13.7, a1: 0.475, b: 0.000, lhv_hhv: 0.920 },
  oil2: { co2max: 15.4, a1: 0.50, b: 0.007, lhv_hhv: 0.939 },
};
// dims: in { flue_o2_pct: dimensionless, stack_temp_f: T, air_temp_f: T } out: { co2_pct: dimensionless, stack_loss_pct: dimensionless, eff_net_pct: dimensionless, eff_gross_pct: dimensionless }
export function computeFlueGasCombustionEff({ fuel = "natural_gas", flue_o2_pct = 0, stack_temp_f = 0, air_temp_f = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(flue_o2_pct) >= 18) return { error: "Flue O2 of 18% or more is nearly ambient air; the stack-loss relation does not hold there. Check the probe position." };
  const f = _V594_FUELS[fuel];
  if (!f) return { error: "Fuel must be natural gas, propane, or #2 fuel oil." };
  const o2 = Number(flue_o2_pct) || 0;
  const ts = Number(stack_temp_f) || 0;
  const ta = Number(air_temp_f) || 0;
  if (o2 < 0) return { error: "Oxygen cannot be negative (%)." };
  if (!(o2 < 20.9)) return { error: "Oxygen at or above 20.9% means no combustion." };
  if (!(ts > ta)) return { error: "Stack temperature must exceed the combustion-air temperature." };
  const co2_pct = f.co2max * (1 - o2 / 20.9);
  const dt_c = (ts - ta) * 5 / 9;
  const stack_loss_pct = dt_c * (f.a1 / co2_pct + f.b);
  // A stack loss of 100% or more is outside the relation, not a negative
  // efficiency ("-10.4%" at a 4,000 F stack until 2026-11-15).
  if (!(stack_loss_pct < 100)) return { error: "The stack loss works out to " + fmt(stack_loss_pct, 0) + "% at this stack temperature and O2, which no burning appliance can have. Check the stack-temperature reading (°F) and the probe position." };
  const eff_net_pct = 100 - stack_loss_pct;
  const eff_gross_pct = eff_net_pct * f.lhv_hhv;
  return {
    co2_pct, stack_loss_pct, eff_net_pct, eff_gross_pct,
    note: "The net (LHV) figure is the European analyzer convention; US analyzers display the gross (HHV) basis, which counts the latent heat of the fuel's water vapor as lost - the gross conversion here is approximate (within about a point of the analyzer tables). Sample dry in the undiluted flue, before the draft hood or dilution air. A condensing appliance recovers latent heat, so judge it by its measured efficiency, not this stack loss; measurable CO adds an incomplete-combustion loss this tile ignores. The analyzer, the appliance, and the manufacturer instructions govern - a tuning aid, not a certified combustion test or an AFUE rating.",
  };
}
export const flueGasCombustionEffExample = { inputs: { fuel: "natural_gas", flue_o2_pct: 5, stack_temp_f: 400, air_temp_f: 70 } };
function _v594renderFlueGasCombustionEff(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: A tuning aid, not a certified combustion test or an AFUE rating; the analyzer, the appliance, and the manufacturer instructions govern. Citation: Siegert stack-loss method (DIN combustion-analysis practice as implemented by flue-gas analyzers), by name. CO2 = CO2max x (1 - O2 / 20.9); qA_pct = dT_C x (A1 / CO2 + B) with dT_C = (T_stack_F - T_air_F) x 5/9; eff_net = 100 - qA; eff_gross ~ eff_net x LHV/HHV. Constants (A1 / B / CO2max / LHV-HHV): natural gas 0.37 / 0.009 / 11.7% / 0.902, propane 0.475 / 0.000 / 13.7% / 0.920, #2 oil 0.50 / 0.007 / 15.4% / 0.939. The net figure is the European convention; US analyzers display the gross (HHV) basis, and the conversion here is approximate. Sample dry in the undiluted flue before the draft hood; a condensing appliance recovers latent heat this stack loss counts as lost.";
  const fuel = makeSelect("Fuel", "fgce-fuel", [
    { value: "natural_gas", label: "Natural gas", selected: true },
    { value: "propane", label: "Propane (LPG)" },
    { value: "oil2", label: "#2 fuel oil" },
  ]);
  const o2 = makeNumber("Flue-gas O2 (%, dry, undiluted)", "fgce-o2", { step: "any", min: "0", max: "20.9" });
  const ts = makeNumber("Stack temperature (°F)", "fgce-ts", { step: "any" });
  const ta = makeNumber("Combustion-air temperature (°F)", "fgce-ta", { step: "any" });
  inputRegion.appendChild(fuel.wrap);
  for (const f of [o2, ts, ta]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { fuel.select.value = "natural_gas"; o2.input.value = "5"; ts.input.value = "400"; ta.input.value = "70"; update(); });
  const oCo2 = makeOutputLine(outputRegion, "Calculated flue CO2", "fgce-out-co2");
  const oQa = makeOutputLine(outputRegion, "Dry stack loss (Siegert)", "fgce-out-qa");
  const oNet = makeOutputLine(outputRegion, "Combustion efficiency, net (LHV)", "fgce-out-net");
  const oGross = makeOutputLine(outputRegion, "Approx. gross (HHV, US analyzer basis)", "fgce-out-gross");
  const oNote = makeOutputLine(outputRegion, "Note", "fgce-out-note");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeFlueGasCombustionEff({ fuel: fuel.select.value, flue_o2_pct: readNum(o2.input), stack_temp_f: readNum(ts.input), air_temp_f: ta.input.value === "" ? 70 : readNum(ta.input) }); stepsFor(outputRegion, inputRegion, ["fuel", "flue_o2_pct", "stack_temp_f", "air_temp_f"], r);
    if (r.error) { oCo2.textContent = r.error; oQa.textContent = "-"; oNet.textContent = "-"; oGross.textContent = "-"; oNote.textContent = ""; return; }
    oCo2.textContent = fmt(r.co2_pct, 2) + "%";
    oQa.textContent = fmt(r.stack_loss_pct, 2) + "%";
    oNet.textContent = fmt(r.eff_net_pct, 1) + "%";
    oGross.textContent = fmt(r.eff_gross_pct, 1) + "%";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [o2, ts, ta]) f.input.addEventListener("input", update);
  fuel.select.addEventListener("change", update);
}
HVACSERVICE_RENDERERS["flue-gas-combustion-eff"] = _v594renderFlueGasCombustionEff;

// ===================== spec-v609 C: combustion lambda and air-fuel ratio =====================
// lambda = 20.9/(20.9-O2). EA = (lambda-1)*100. AFR = lambda * AFR_stoich(fuel).
const _V609_AFR = { natural_gas: 17.2, propane: 15.5, oil2: 14.5 };
// dims: in { fuel: dimensionless, flue_o2_pct: dimensionless } out: { lambda: dimensionless, excess_air_pct: dimensionless, afr_actual: dimensionless, afr_stoich: dimensionless }
export function computeCombustionLambda({ fuel = "natural_gas", flue_o2_pct = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const afr_stoich = _V609_AFR[fuel];
  if (afr_stoich === undefined) return { error: "Fuel must be natural gas, propane, or #2 fuel oil." };
  const o2 = Number(flue_o2_pct) || 0;
  if (o2 < 0) return { error: "Oxygen cannot be negative (%)." };
  if (!(o2 < 20.9)) return { error: "Oxygen at or above 20.9% means no combustion." };
  const lambda = 20.9 / (20.9 - o2);
  const excess_air_pct = (lambda - 1) * 100;
  const afr_actual = lambda * afr_stoich;
  return {
    lambda, excess_air_pct, afr_actual, afr_stoich,
    note: "Lambda is the same physics as excess air (lambda = 1 + excess_air/100), shown the way the instrument displays it. The air-fuel ratio is by mass; the stoichiometric ratio is a fuel property (17.2 natural gas, 15.5 propane, 14.5 #2 oil). The oxygen form assumes complete combustion, so measurable CO understates it; sample dry, air-free oxygen in the flue. The analyzer, the appliance, and the manufacturer instructions govern - a tuning aid, not a certified combustion test.",
  };
}
export const combustionLambdaExample = { inputs: { fuel: "natural_gas", flue_o2_pct: 3 } };
function _v609renderCombustionLambda(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: A tuning aid, not a certified combustion test; the analyzer, the appliance, and the manufacturer instructions govern. Citation: combustion-analysis practice lambda and air-fuel ratio, by name. lambda = 20.9 / (20.9 - O2); excess_air = (lambda - 1) x 100; AFR_actual = lambda x AFR_stoich (17.2 natural gas, 15.5 propane, 14.5 #2 oil, by mass). Lambda is the same physics as excess air (lambda = 1 + excess_air/100), shown the way the instrument displays it. The oxygen form assumes complete combustion; sample dry, air-free oxygen in the flue.";
  const fuel = makeSelect("Fuel", "clam-fuel", [
    { value: "natural_gas", label: "Natural gas (AFR 17.2)", selected: true },
    { value: "propane", label: "Propane (AFR 15.5)" },
    { value: "oil2", label: "#2 fuel oil (AFR 14.5)" },
  ]);
  const o2 = makeNumber("Flue-gas O2 (%, dry, air-free)", "clam-o2", { step: "any", min: "0", max: "20.9" });
  inputRegion.appendChild(fuel.wrap);
  inputRegion.appendChild(o2.wrap);
  attachExampleButton(inputRegion, () => { fuel.select.value = "natural_gas"; o2.input.value = "3"; update(); });
  const oLambda = makeOutputLine(outputRegion, "Lambda", "clam-out-lambda");
  const oEA = makeOutputLine(outputRegion, "Excess air", "clam-out-ea");
  const oAfr = makeOutputLine(outputRegion, "Actual air-fuel ratio (by mass)", "clam-out-afr");
  const oNote = makeOutputLine(outputRegion, "Note", "clam-out-note");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeCombustionLambda({ fuel: fuel.select.value, flue_o2_pct: readNum(o2.input) }); stepsFor(outputRegion, inputRegion, ["fuel", "flue_o2_pct"], r);
    if (r.error) { oLambda.textContent = r.error; oEA.textContent = "-"; oAfr.textContent = "-"; oNote.textContent = ""; return; }
    oLambda.textContent = fmt(r.lambda, 3);
    oEA.textContent = fmt(r.excess_air_pct, 1) + "%";
    oAfr.textContent = fmt(r.afr_actual, 1) + ":1 (stoichiometric " + fmt(r.afr_stoich, 1) + ":1)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  fuel.select.addEventListener("change", update);
  o2.input.addEventListener("input", update);
}
HVACSERVICE_RENDERERS["combustion-lambda"] = _v609renderCombustionLambda;

// ===================== spec-v997: oil burner nozzle firing rate (GPH) =====================
// dims: in { output_btu_hr: M L^2 T^-3, steady_state_efficiency_pct: dimensionless, heating_value_btu_gal: M L^-1 T^-2 } out: { input_btu_hr: M L^2 T^-3, firing_rate_gph: L^3 T^-1 }
export function computeOilBurnerFiringRate({ output_btu_hr = 88000, steady_state_efficiency_pct = 85, heating_value_btu_gal = 138500 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // An efficiency is a percent; 0 < value < 1 is a fraction typed into a percent field (added 2026-09-26).
  if (["steady_state_efficiency_pct"].some((k) => { const v = Number(arguments[0]?.[k]); return v > 0 && v < 1; })) return { error: "Enter efficiencies as a percent (85 for 85%), not a fraction." };
  if (!(output_btu_hr > 0)) return { error: "Design output must be positive (BTU/hr)." };
  if (!(steady_state_efficiency_pct > 0 && steady_state_efficiency_pct <= 100)) return { error: "Steady-state efficiency must be between 0 and 100 percent." };
  if (!(heating_value_btu_gal > 0)) return { error: "Heating value must be positive (BTU/gal)." };
  // Fuel input from the output and efficiency, then gallons/hr from the oil's heating value.
  const input_btu_hr = output_btu_hr / (steady_state_efficiency_pct / 100);
  const firing_rate_gph = input_btu_hr / heating_value_btu_gal;
  if (![input_btu_hr, firing_rate_gph].every(Number.isFinite)) return { error: "Firing-rate math is not a finite value." };
  return {
    input_btu_hr,
    firing_rate_gph,
    note: "The oil burner nozzle firing rate in gallons per hour to hit a target heat OUTPUT, the number a tech sets when swapping a nozzle or matching a boiler/furnace to a heat loss. The fuel INPUT is the output divided by the steady-state (combustion) efficiency, and the firing rate is that input divided by the oil's heating value. No. 2 fuel oil carries about 138,500 BTU per gallon (the figure varies ~138,000-140,000, so it is an editable input). To make 88,000 BTU/hr of output at 85% steady-state efficiency, the input is 88,000 / 0.85 = 103,529 BTU/hr, and the firing rate is 103,529 / 138,500 = 0.75 GPH -- so a 0.75 GPH nozzle. Going the other way, a 1.00 GPH nozzle fires 138,500 BTU/hr of input and, at 84% efficiency, makes about 116,300 BTU/hr of output. Nozzles come in fixed GPH steps and spray angles/patterns, so round to the nearest available size, and the ACTUAL delivered rate shifts with the pump pressure (a nozzle is rated at 100 psi; raising the pressure raises the flow roughly with the square root of the pressure ratio). A sizing aid; the appliance's rating plate and firing-rate range, the nozzle chart, the pump pressure, and a combustion analysis with the manufacturer's instructions govern the final setup.",
  };
}

export const oilBurnerFiringRateExample = { inputs: { output_btu_hr: 88000, steady_state_efficiency_pct: 85, heating_value_btu_gal: 138500 } };

HVACSERVICE_RENDERERS["oil-burner-firing-rate"] = _simpleRenderer({
  citation: "Citation: oil burner nozzle firing rate (GPH), by name. input = output / (steady-state efficiency); GPH = input / heating value. No. 2 fuel oil ~138,500 BTU/gal (editable). Nozzles come in fixed GPH steps; actual flow shifts with pump pressure (rated at 100 psi, flow ~ sqrt of pressure ratio). The rating plate, nozzle chart, pump pressure, and a combustion analysis govern.",
  example: oilBurnerFiringRateExample.inputs,
  fields: [
    { key: "output_btu_hr", label: "Design heat output (BTU/hr)", kind: "number", whenBlank: 88000 },
    { key: "steady_state_efficiency_pct", label: "Steady-state efficiency (%)", kind: "number", whenBlank: 85 },
    { key: "heating_value_btu_gal", label: "Oil heating value (BTU/gal, #2 ~138,500)", kind: "number", default: 138500 },
  ],
  outputs: [
    { key: "i", id: "obf-out-i", label: "Fuel input", value: (r) => fmt(r.input_btu_hr, 0) + " BTU/hr" },
    { key: "g", id: "obf-out-g", label: "Nozzle firing rate", value: (r) => fmt(r.firing_rate_gph, 2) + " GPH" },
  ],
  compute: computeOilBurnerFiringRate,
});

// ===================== spec-v1004: natural-gas flue-gas water dew point =====================
// dims: in { excess_air_pct: dimensionless, dew_point_f: T, chimney: dimensionless } out: { water_vapor_pct: dimensionless, dew_point_f: T }
export function computeFlueGasDewPoint({ excess_air_pct = 15 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(excess_air_pct >= 0)) return { error: "Excess air cannot be negative (percent)." };
  // Past a few hundred percent the dew point falls below the Antoine fit's range (it returned -72 F at 1,000,000%).
  if (excess_air_pct > 400) return { error: "Excess air above 400% is outside this dew-point model (check that you entered excess air, not ppm)." };
  // Methane combustion: CH4 + 2(O2+3.76 N2) -> CO2 + 2 H2O + 7.52 N2. Wet moles = 1 + 9.52*lambda; H2O = 2.
  const lambda = 1 + excess_air_pct / 100;
  const water_fraction = 2 / (1 + 9.52 * lambda);
  const p_h2o_mmhg = water_fraction * 760; // partial pressure at 1 atm
  // Antoine (water, NIST, 1-100 C): log10(P_mmHg) = 8.07131 - 1730.63/(233.426 + T_C).
  const dew_point_c = 1730.63 / (8.07131 - Math.log10(p_h2o_mmhg)) - 233.426;
  const dew_point_f = dew_point_c * 9 / 5 + 32;
  if (![water_fraction, dew_point_f].every(Number.isFinite)) return { error: "Dew-point math is not a finite value." };
  return {
    water_vapor_pct: water_fraction * 100,
    dew_point_f,
    note: "The WATER dew point of natural-gas (methane) combustion products -- the flue temperature at which water vapor starts to condense in a vent, chimney, or heat exchanger. Burning methane makes two molecules of water for each of fuel (CH4 + 2 O2 -> CO2 + 2 H2O), so the wet flue gas is about 19% water vapor at stoichiometric, falling as excess air dilutes it: with 15% excess air the water fraction is 2 / (1 + 9.52 x 1.15) = 16.7%. That fraction sets the water's partial pressure (16.7% of atmospheric, ~127 mmHg), and the Antoine saturation relation gives the dew point -- about 134 F at 15% excess air, 139 F near stoichiometric, and lower with more excess air. This is why a standard (non-condensing) furnace or water heater must keep its flue gas ABOVE ~135 F all the way out: let a masonry chimney or a single-wall vent run colder and the flue gas condenses into a mildly acidic water that corrodes steel and spalls masonry, the classic reason for a chimney liner or a Category-I vent-sizing table. A condensing appliance deliberately drops below this to harvest the latent heat and drains the condensate. This is the natural-gas water dew point (a SULFURIC-acid dew point is far higher and applies to oil/high-sulfur fuel); the real value shifts with fuel composition, humidity in the combustion air, and altitude. A screen; the appliance listing, the vent-sizing tables (NFPA 54 / the manufacturer), and the AHJ govern.",
  };
}

export const flueGasDewPointExample = { inputs: { excess_air_pct: 15 } };

HVACSERVICE_RENDERERS["flue-gas-dew-point"] = _simpleRenderer({
  citation: "Citation: natural-gas flue-gas water dew point, by name. Methane stoichiometry (CH4 -> 2 H2O; wet moles 1 + 9.52*lambda) gives the water fraction; its partial pressure into the Antoine saturation relation (water, NIST) gives the dew point (~134 F at 15% excess air). Non-condensing appliances must keep flue gas above it or the vent corrodes. The appliance listing, the vent-sizing tables (NFPA 54), and the AHJ govern.",
  example: flueGasDewPointExample.inputs,
  fields: [
    { key: "excess_air_pct", label: "Excess air (%, not flue O2: 5% O2 is about 28% excess air)", kind: "number", default: 15 },
  ],
  outputs: [
    { key: "w", id: "fgd-out-w", label: "Flue-gas water vapor", value: (r) => fmt(r.water_vapor_pct, 1) + " %" },
    { key: "d", id: "fgd-out-d", label: "Water dew point", value: (r) => fmt(r.dew_point_f, 0) + " F" },
  ],
  compute: computeFlueGasDewPoint,
});

// ===================== spec-v1005: condensing appliance flue condensate rate =====================
// dims: in { input_btu_hr: M L^2 T^-3, water_lb_per_therm: L^-2 T^2, condensing_fraction: dimensionless } out: { water_produced_lb_hr: M T^-1, condensate_gph: L^3 T^-1 }
export function computeCondensingFlueCondensate({ input_btu_hr = 100000, water_lb_per_therm = 9.4, condensing_fraction = 0.85 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(input_btu_hr > 0)) return { error: "Fuel input must be positive (BTU/hr)." };
  if (!(water_lb_per_therm > 0)) return { error: "Water produced per therm must be positive (lb)." };
  if (!(condensing_fraction > 0 && condensing_fraction <= 1)) return { error: "Condensing fraction must be between 0 and 1." };
  // Water made by combustion (per therm x therms/hr), times the fraction actually condensed, into gallons.
  const therms_per_hr = input_btu_hr / 100000;
  const water_produced_lb_hr = therms_per_hr * water_lb_per_therm;
  const condensate_lb_hr = water_produced_lb_hr * condensing_fraction;
  const condensate_gph = condensate_lb_hr / 8.34;
  if (![water_produced_lb_hr, condensate_gph].every(Number.isFinite)) return { error: "Condensate math is not a finite value." };
  return {
    water_produced_lb_hr,
    condensate_gph,
    note: "The condensate a high-efficiency condensing furnace, boiler, or water heater drains -- the number that sizes the drain, the condensate pump, and the neutralizer. Burning natural gas MAKES water (CH4 + 2 O2 -> CO2 + 2 H2O), about 9.4 lb of water per therm (100,000 BTU) of gas: a 100,000 BTU/hr appliance produces roughly 9.4 lb of water vapor an hour. A condensing appliance cools the flue gas below its dew point (see flue-gas-dew-point) to recover the water's latent heat, condensing a fraction of that vapor that depends strongly on the return-water temperature -- high (roughly 0.8-0.9) only at low return temperatures, and much less at a 120-140 F return (Hamilton Engineering prints about 1.1 gph per 100,000 Btu at full condensing). So the drained condensate is the water produced times the condensing fraction, converted to gallons at 8.34 lb/gal: 9.4 x 0.85 / 8.34 is about 0.96 gph, so a 100,000 BTU/hr unit drains roughly a gallon an hour, and a 150,000 BTU/hr boiler about 1.5 gph. The condensate is mildly acidic (carbonic acid, pH ~3-5), so codes increasingly require a limestone/marble neutralizer before it enters cast-iron or copper drains or a septic system, and the drain must be trapped, pitched, and freeze-protected. The 9.4 lb/therm depends on the actual gas composition, and the condensing fraction on the return-water temperature (lower return = more condensate). A sizing aid; the appliance's rated condensate output, the local plumbing code (drain, trap, neutralizer), and the manufacturer's instructions govern.",
  };
}

export const condensingFlueCondensateExample = { inputs: { input_btu_hr: 100000, water_lb_per_therm: 9.4, condensing_fraction: 0.85 } };

HVACSERVICE_RENDERERS["condensing-flue-condensate"] = _simpleRenderer({
  citation: "Citation: condensing appliance flue condensate rate, by name. Natural gas makes ~9.4 lb water per therm; condensate = (input/100,000) x water/therm x condensing fraction / 8.34 lb/gal. ~0.96 gph per 100,000 BTU/hr at an 0.85 fraction. The condensate is mildly acidic (pH ~3-5) -- codes may require a neutralizer. The rated condensate output, the plumbing code (drain/trap/neutralizer), and the manufacturer govern.",
  example: condensingFlueCondensateExample.inputs,
  fields: [
    { key: "input_btu_hr", label: "Fuel input (BTU/hr)", kind: "number", whenBlank: 100000 },
    { key: "water_lb_per_therm", label: "Water produced per therm (lb, ~9.4 nat gas)", kind: "number", default: 9.4 },
    { key: "condensing_fraction", label: "Condensing fraction (0-1, ~0.85)", kind: "number", default: 0.85 },
  ],
  outputs: [
    { key: "w", id: "cfc-out-w", label: "Water produced", value: (r) => fmt(r.water_produced_lb_hr, 1) + " lb/hr" },
    { key: "c", id: "cfc-out-c", label: "Condensate drained", value: (r) => fmt(r.condensate_gph, 2) + " gph" },
  ],
  compute: computeCondensingFlueCondensate,
});

// --- spec-v1034 C: Condensate drain trap geometry from fan static ---
// Manufacturer engineering geometry (Trane condensate-trapping bulletin), named dimensions:
//   DRAW-THROUGH (negative pressure at the pan): H = (1 in per 1 in of maximum negative static) + 1 in;
//     J = half of H; L = H + J + pipe diameter + insulation.
//   BLOW-THROUGH (positive pressure): H = 0.5 in plus the maximum total static; K = 0.5 in minimum.
// Worst-case static (dirty filter) is what H must be sized on, not the clean-filter number.
// dims: in { configuration: dimensionless, static_pressure_in_wc: M L^-1 T^-2, pipe_diameter_in: L, insulation_in: L } out: { h_in: L, j_in: L, l_in: L, k_in: L }
export function computeCondensateTrapDepth({ configuration = "draw-through", static_pressure_in_wc = 0, pipe_diameter_in = 1.0, insulation_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const sp = Number(static_pressure_in_wc) || 0;
  const dia = Number(pipe_diameter_in) || 0;
  const ins = Number(insulation_in);
  if (configuration !== "draw-through" && configuration !== "blow-through") return { error: "Configuration must be draw-through or blow-through." };
  if (!(sp > 0)) return { error: "Static pressure must be positive (in w.c.) - enter the magnitude, and use the WORST case (dirty filter), not the clean-filter number." };
  if (!(dia > 0)) return { error: "Drain pipe diameter must be positive (in)." };
  if (!Number.isFinite(ins) || ins < 0) return { error: "Insulation thickness cannot be negative (in)." };
  const draw = configuration === "draw-through";
  const h_in = draw ? sp + 1 : sp + 0.5;
  const j_in = draw ? h_in / 2 : null;
  const k_in = draw ? null : 0.5;
  const l_in = draw ? h_in + j_in + dia + ins : null;
  const vals = draw ? [h_in, j_in, l_in] : [h_in];
  if (!vals.every(Number.isFinite)) return { error: "Trap-geometry math did not produce a finite value." };
  return {
    configuration, h_in, j_in, k_in, l_in, draw,
    note: (draw
      ? "DRAW-THROUGH (fan pulls through the coil, so the pan sits at NEGATIVE pressure): H = 1 in of trap for every 1 in of maximum negative static, plus 1 in; the outlet leg J is half of H; and the total height L from the pan connection down must clear H + J + the pipe diameter + insulation, or the trap will not fit under the unit and the installer will improvise. Both errors have consequences: a trap too SHORT loses its seal at start-up and the unit pulls air, spray, and drain-line odors back through the pan, while a trap too TALL will not drain against the negative pressure and backs water up into the unit. "
      : "BLOW-THROUGH (fan pushes through the coil, so the pan sits at POSITIVE pressure): H is the maximum total static plus 1/2 in, and the outlet dimension K is 1/2 in minimum. A positive-pressure trap failure blows air out the drain line rather than pulling contaminated air in, so the consequences are milder than the draw-through case - but the water still will not stay in a trap that is too shallow. ")
      + "Size H on the WORST-CASE static (a dirty filter), not the clean-filter number. Trap each drain pan SEPARATELY: pans ganged onto one trap let the unit at the greater negative pressure pull air through the other unit's drain line, bypassing both seals. Keep the line pitched, support it so it cannot sag into an air lock, and do not leave the clean-out open. Fill the trap at start-up - an empty trap is no trap. The equipment manufacturer's trapping instructions govern.",
  };
}
export const condensateTrapDepthExample = { inputs: { configuration: "draw-through", static_pressure_in_wc: 2.0, pipe_diameter_in: 1.0, insulation_in: 0.5 } };
HVACSERVICE_RENDERERS["condensate-trap-depth"] = _simpleRenderer({
  citation: "Citation: manufacturer condensate-trapping engineering guidance (Trane condensate-trapping bulletin), by name. Draw-through (negative pressure at the pan): H = (1 in for each 1 in of maximum negative static pressure) + 1 in, J = half of H, L = H + J + pipe diameter + insulation. Blow-through (positive pressure): H = 1/2 in plus the maximum total static pressure, K = 1/2 in minimum. Size on the worst-case static (dirty filter). Each drain pan must be trapped separately. The equipment manufacturer's trapping instructions govern - this is a field sizing aid, not a substitute for them.",
  example: condensateTrapDepthExample.inputs,
  fields: [
    { key: "configuration", label: "Unit configuration", kind: "select", options: [{ value: "draw-through", label: "Draw-through (negative at pan)", selected: true }, { value: "blow-through", label: "Blow-through (positive at pan)" }] },
    { key: "static_pressure_in_wc", label: "Max static pressure, worst case (in w.c.)", kind: "number" },
    { key: "pipe_diameter_in", label: "Drain pipe diameter (in)", kind: "number", whenBlank: 1 },
    { key: "insulation_in", label: "Insulation thickness (in)", kind: "number", default: 0 },
  ],
  outputs: [
    { key: "h", id: "ctd-out-h", label: "H (trap depth)", value: (r) => fmt(r.h_in, 2) + " in" },
    { key: "j", id: "ctd-out-j", label: "J (outlet leg) / K (outlet min)", value: (r) => (r.draw ? fmt(r.j_in, 2) + " in (half of H)" : fmt(r.k_in, 2) + " in minimum (K)") },
    { key: "l", id: "ctd-out-l", label: "L (clearance needed under the pan)", value: (r) => (r.draw ? fmt(r.l_in, 2) + " in = H + J + pipe + insulation" : "not dimensioned for blow-through") },
    { key: "n", id: "ctd-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeCondensateTrapDepth,
});

// --- spec-v1144: auxiliary condensate drain pan (IRC M1411.3.1) ---
// condensate-drain sizes the primary line. This is the overflow protection that has to sit
// behind it, and it turns on one sentence people misread: the auxiliary pan shall be not
// less than 3 in larger than the unit or coil dimensions in WIDTH AND LENGTH. That is 3 in
// on the overall dimension, not 3 in of clearance on each side - so a 21 in wide air
// handler wants a 24 in pan, not a 27 in one. Getting it wrong the generous way wastes
// money and attic room; getting it wrong the other way fails inspection. Plus a 1.5 in
// minimum depth, and a choice among the four methods the section allows.
// dims: in { unit_width_in: L, unit_length_in: L, pan_width_in: L, pan_length_in: L, pan_depth_in: L, method: dimensionless } out: { required_width_in: L, required_length_in: L, width_deficit_in: L, length_deficit_in: L, depth_deficit_in: L, pan_area_sf: L^2, misread_length_in: L, misread_width_in: L }
export function computeCondensateOverflowPan({ unit_width_in = 0, unit_length_in = 0, pan_width_in = 0, pan_length_in = 0, pan_depth_in = 0, method = "pan-with-drain" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const uw = Number(unit_width_in) || 0;
  const ul = Number(unit_length_in) || 0;
  const pw = Number(pan_width_in) || 0;
  const pl = Number(pan_length_in) || 0;
  const pd = Number(pan_depth_in) || 0;
  const METHODS = {
    "pan-with-drain": "an auxiliary drain pan with a SEPARATE drain, discharging to a conspicuous point of disposal",
    "overflow-line": "a separate OVERFLOW DRAIN LINE connected to the equipment drain pan above the primary connection, discharging to a conspicuous point of disposal",
    "pan-with-device": "an auxiliary drain pan WITHOUT a separate drain, with a water-level detection device that shuts the equipment off",
    "device-only": "a water-level detection device conforming to UL 508 that shuts the equipment off, in the primary line, the overflow line, or the equipment pan",
  };
  const method_text = METHODS[method];
  if (!method_text) return { error: "Method must be pan-with-drain, overflow-line, pan-with-device, or device-only." };
  const needs_pan = method === "pan-with-drain" || method === "pan-with-device";
  if (needs_pan) {
    if (!(uw > 0) || !(ul > 0)) return { error: "Unit or coil width and length must be positive (in) for a pan method." };
    if (!(pw > 0) || !(pl > 0)) return { error: "Pan width and length must be positive (in) for a pan method." };
    if (!(pd > 0)) return { error: "Pan depth must be positive (in) for a pan method." };
  }

  const MARGIN = 3, MIN_DEPTH = 1.5;
  const required_width_in = needs_pan ? uw + MARGIN : null;
  const required_length_in = needs_pan ? ul + MARGIN : null;
  const width_ok = needs_pan ? pw >= required_width_in - 1e-9 * Math.abs(required_width_in) : null;
  const length_ok = needs_pan ? pl >= required_length_in - 1e-9 * Math.abs(required_length_in) : null;
  const depth_ok = needs_pan ? pd >= MIN_DEPTH - 1e-9 * Math.abs(MIN_DEPTH) : null;
  const width_deficit_in = needs_pan ? Math.max(0, required_width_in - pw) : 0;
  const length_deficit_in = needs_pan ? Math.max(0, required_length_in - pl) : 0;
  const depth_deficit_in = needs_pan ? Math.max(0, MIN_DEPTH - pd) : 0;
  const pan_area_sf = needs_pan ? (pw * pl) / 144 : null;
  // What the common misreading would have you buy.
  const misread_width_in = needs_pan ? uw + 2 * MARGIN : null;
  const misread_length_in = needs_pan ? ul + 2 * MARGIN : null;
  const oversized = needs_pan ? pw >= misread_width_in && pl >= misread_length_in : false;
  const passes = needs_pan ? (width_ok && length_ok && depth_ok) : true;

  const note = "METHOD: " + method_text + ". IRC M1411.3.1 allows four, and only two of them involve an auxiliary pan at all - the other two rely on an overflow line or a shutoff device, which is often the practical answer in a tight attic. "
    + (needs_pan
      ? "PAN SIZE, and the sentence people misread: not less than 3 in larger than the unit or coil dimensions in WIDTH AND LENGTH. That is 3 in on the overall dimension, NOT 3 in of clearance per side. " + aFig(uw, true) + " in unit wants " + aFig(required_width_in) + " in pan, not " + misread_width_in + ". "
        + "This pan is " + pw + " x " + pl + " in against " + required_width_in + " x " + required_length_in + " required: width " + (width_ok ? "OK" : "SHORT by " + width_deficit_in.toFixed(1) + " in") + ", length " + (length_ok ? "OK" : "SHORT by " + length_deficit_in.toFixed(1) + " in") + ". "
        + "Depth " + pd + " in against the 1.5 in minimum: " + (depth_ok ? "OK. " : "SHORT by " + depth_deficit_in.toFixed(1) + " in. ")
        + (oversized ? "Note that this pan is at least as big as the per-side misreading would demand - fine for compliance, but if it was sized that way it is bigger and pricier than the code asks, and in an attic that space is not free. " : "")
        + (method === "pan-with-drain" ? "With a separate drain, that drain must discharge to a CONSPICUOUS point of disposal - the point is that a homeowner sees water somewhere odd and calls before the ceiling comes down. A secondary drain routed quietly into the same place as the primary defeats the entire method. " : "With no separate pan drain, the water-level detection device is what makes this method work, and it has to actually shut the equipment off rather than merely alarm. ")
      : "This method uses no auxiliary pan, so the pan dimensions are not checked. "
        + (method === "overflow-line" ? "The overflow line connects to the equipment drain pan at a HIGHER level than the primary connection - connect it level with or below the primary and it drains continuously instead of signalling a blockage - and it too must discharge to a conspicuous point of disposal. " : "A device-only method puts a UL 508 water-level detection device in the primary line, the overflow line, or the equipment pan, above the primary connection and below the pan's overflow rim. Position is the whole design: too low and it trips on normal operation, too high and the pan overflows before it acts. "))
    + "WHEN ANY OF THIS IS REQUIRED is the prior question this tile does not answer: the section applies where damage may occur from condensate overflow, which in practice means equipment above a finished space - an attic air handler over a bedroom ceiling is the classic case, and a unit in a slab-on-grade garage generally is not. "
    + (passes ? "The dimensions entered PASS. " : "The dimensions entered DO NOT pass. ")
    + "Not checked: the primary drain size and slope, which the condensate-drain tile covers; the material and support of either line; trap requirements and the trap depth, which has its own tile; where the discharge may legally terminate; the pan's own material and corrosion resistance; whether the pan needs to catch a leaking humidifier or water heater rather than a coil; or the UL 508 listing of a specific device. A screen; the adopted code, the equipment listing, and the AHJ govern.";

  return { method_text, needs_pan, required_width_in, required_length_in, width_ok, length_ok, depth_ok, width_deficit_in, length_deficit_in, depth_deficit_in, pan_area_sf, misread_width_in, misread_length_in, oversized, passes, note };
}

export const condensateOverflowPanExample = { inputs: { unit_width_in: 21, unit_length_in: 45, pan_width_in: 24, pan_length_in: 48, pan_depth_in: 1.5, method: "pan-with-drain" } };

HVACSERVICE_RENDERERS["condensate-overflow-pan"] = _simpleRenderer({
  citation: "Citation: IRC M1411.3.1 auxiliary and secondary drain systems - where damage may occur from condensate overflow, one of four methods is required: an auxiliary drain pan with a separate drain discharging to a conspicuous point of disposal; a separate overflow drain line connected to the equipment drain pan at a higher level than the primary connection and discharging to a conspicuous point of disposal; an auxiliary drain pan without a separate drain served by a water-level detection device that shuts off the equipment; or a water-level detection device conforming to UL 508 installed in the primary drain line, the overflow drain line, or the equipment-supplied drain pan, above the primary connection and below the overflow rim. An auxiliary pan shall have a minimum depth of 1.5 in and be not less than 3 in larger than the unit or coil dimensions in width and length - 3 in on the overall dimension, not per side. Whether the section applies at all, the primary drain size and slope, trap requirements, discharge termination, pan material, and device listings are not checked. A screen; the adopted code, the equipment listing, and the AHJ govern.",
  example: condensateOverflowPanExample.inputs,
  fields: [
    { key: "method", label: "Method (M1411.3.1)", kind: "select", options: [{ value: "pan-with-drain", label: "Auxiliary pan with a separate drain", selected: true }, { value: "overflow-line", label: "Separate overflow line off the equipment pan" }, { value: "pan-with-device", label: "Auxiliary pan, no drain, with a shutoff device" }, { value: "device-only", label: "Water-level detection device only" }] },
    { key: "unit_width_in", label: "Unit or coil width (in)", kind: "number" },
    { key: "unit_length_in", label: "Unit or coil length (in)", kind: "number" },
    { key: "pan_width_in", label: "Pan width (in)", kind: "number" },
    { key: "pan_length_in", label: "Pan length (in)", kind: "number" },
    { key: "pan_depth_in", label: "Pan depth (in)", kind: "number" },
  ],
  outputs: [
    { key: "m", id: "cop-out-m", label: "Method", value: (r) => r.needs_pan ? "uses an auxiliary pan" : "no auxiliary pan - dimensions not checked" },
    { key: "r", id: "cop-out-r", label: "Required pan size", value: (r) => r.needs_pan ? fmt(r.required_width_in, 1) + " x " + fmt(r.required_length_in, 1) + " in (3 in on the OVERALL dimension, not per side)" : "-" },
    { key: "v", id: "cop-out-v", label: "Verdict", value: (r) => !r.needs_pan ? "no pan dimensions to check" : r.passes ? "PASSES" : "FAILS: " + [!r.width_ok ? "width short " + fmt(r.width_deficit_in, 1) : null, !r.length_ok ? "length short " + fmt(r.length_deficit_in, 1) : null, !r.depth_ok ? "depth short " + fmt(r.depth_deficit_in, 1) : null].filter(Boolean).join(", ") + " in" },
    { key: "o", id: "cop-out-o", label: "The per-side misreading would demand", value: (r) => r.needs_pan ? fmt(r.misread_width_in, 1) + " x " + fmt(r.misread_length_in, 1) + " in" + (r.oversized ? " - this pan is that big or bigger" : "") : "-" },
    { key: "n", id: "cop-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeCondensateOverflowPan,
});


// ===========================================================================
// spec-v1415, v1416: the air- and water-side control half of the 2026-08-26
// trade-expansion Group C band. See specs/scope-trade-expansion.md.
// (The five refrigeration-service tiles live in calc-refrigerant.js.)
// ===========================================================================

// ===================== spec-v1415: control damper authority and leakage =====================
// dims: in { damper_dp_inwg: M L^-1 T^-2, branch_dp_inwg: M L^-1 T^-2, face_area_sqft: L^2, leakage_class_cfm_sqft: L T^-1, closed_dp_inwg: M L^-1 T^-2, design_cfm: L^3 T^-1, blade_type: dimensionless } out: { authority: dimensionless, leakage_1in_cfm: L^3 T^-1, leakage_actual_cfm: L^3 T^-1, leakage_pct: dimensionless, dp_for_target: M L^-1 T^-2 }
export function computeDamperAuthority({ damper_dp_inwg = 0, branch_dp_inwg = 0, face_area_sqft = 0, leakage_class_cfm_sqft = 0, closed_dp_inwg = 0, design_cfm = 0, blade_type = "parallel" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (blade_type !== "parallel" && blade_type !== "opposed") return { error: "Blade type must be parallel or opposed." };
  if (!(damper_dp_inwg > 0)) return { error: "Damper pressure drop wide open must be positive." };
  if (!(branch_dp_inwg > 0)) return { error: "Total branch pressure drop must be positive." };
  if (!(damper_dp_inwg <= branch_dp_inwg)) return { error: "The damper's own drop cannot exceed the branch total it is part of." };
  if (!(face_area_sqft > 0)) return { error: "Damper face area must be positive." };
  if (!(leakage_class_cfm_sqft >= 0)) return { error: "Leakage class rate cannot be negative." };
  if (!(closed_dp_inwg > 0)) return { error: "Pressure across the closed damper must be positive." };
  if (!(design_cfm > 0)) return { error: "Design airflow must be positive." };
  // Authority is the fraction of the branch's resistance that belongs to the damper. Low
  // authority makes the installed characteristic effectively on/off, and no amount of
  // controller tuning fixes it, because the problem is hydraulic.
  const authority = damper_dp_inwg / branch_dp_inwg;
  // JCI Damper & Actuator Manual 268.1 p. 6 (temperature and mixed-air
  // control): parallel blades 20-25% of the system drop, opposed 8-10%.
  // Until 2026-10-01 one 0.3-0.5 band (a valve-authority figure) applied to
  // both, and its remedy -- opposed blades to RAISE authority -- was backwards.
  const band_low = blade_type === "opposed" ? 0.08 : 0.20;
  const band_high = blade_type === "opposed" ? 0.10 : 0.25;
  const in_band = authority >= band_low * (1 - 1e-9) && authority <= band_high * (1 + 1e-9);
  // Leakage scales as the square root of pressure, like any other orifice.
  const leakage_1in_cfm = leakage_class_cfm_sqft * face_area_sqft;
  const leakage_actual_cfm = leakage_1in_cfm * Math.sqrt(closed_dp_inwg / 1.0);
  const leakage_pct = leakage_actual_cfm / design_cfm * 100;
  const dp_for_target = (band_low + band_high) / 2 * branch_dp_inwg;
  const verdict = in_band
    ? "authority " + fmt(authority, 2) + " is inside the " + fmt(band_low, 2) + " to " + fmt(band_high, 2) + " band JCI recommends for " + blade_type + " blades"
    : authority < band_low
      ? "authority " + fmt(authority, 2) + " is BELOW the " + fmt(band_low, 2) + " JCI recommends for " + blade_type + " blades: closing the damper barely changes the branch total until it is nearly shut, and then the flow falls off a cliff. Raise the damper's own resistance -- a smaller damper at higher face velocity -- toward about " + fmt(dp_for_target, 2) + " in w.g., which is usually the answer, because a damper sized to the duct is oversized for control" + (blade_type === "parallel" ? "; or use opposed blades, which control well at 8 to 10%" : "")
      : "authority " + fmt(authority, 2) + " is ABOVE the " + fmt(band_high, 2) + " JCI recommends for " + blade_type + " blades: the damper carries more of the branch resistance than control needs, which costs fan energy";
  if (![authority, leakage_1in_cfm, leakage_actual_cfm, leakage_pct].every(Number.isFinite)) return { error: "Damper-authority math is not a finite value." };
  return {
    authority,
    in_band,
    leakage_1in_cfm,
    leakage_actual_cfm,
    leakage_pct,
    dp_for_target,
    verdict,
    note: "Whether a control damper has enough authority to modulate, and how much a closed one leaks. Authority is the fraction of the branch's resistance that belongs to the damper itself. When it is high, closing the damper changes the branch's total resistance a lot, so flow tracks position and control is smooth; when it is low -- a small damper drop in a branch full of coil, filter, and duct resistance -- closing the damper barely changes the total until it is nearly shut, and then the flow falls off a cliff. The installed characteristic becomes effectively on/off, and no amount of controller tuning fixes it, because the problem is hydraulic and not a control-loop setting. The target depends on the blade: the Johnson Controls Damper and Actuator Manual (268.1) recommends the damper take 20 to 25% of the system drop for a parallel-blade damper and only 8 to 10% for an opposed-blade one in temperature and mixed-air control, because opposed blades have the more linear inherent characteristic. The leakage half matters for a different reason entirely: a closed damper that leaks is a closed damper that does not close. On an outside-air damper in a cold climate that is a freeze-stat trip and a burst coil; on a smoke damper it is a life-safety failure; on a VAV box minimum it is a comfort complaint and an energy penalty that runs all year. Leakage is classified as cubic feet per minute per square foot at 1 in w.g., and it scales as the square root of pressure like any other orifice. A damper with 0.15 in w.g. of drop in a 0.60 in w.g. branch has an authority of 0.25 -- on target for a parallel-blade damper, and more than an opposed-blade one needs -- while leaking only 11.3 cfm of 2,000 at half an inch, which is excellent. Fixing the authority means raising the damper's own resistance or reducing the rest of the branch, and the first is almost always the answer because a damper sized to the duct is usually oversized for control. This is the air-side companion to the hydronic control valve authority question. A design screen; the damper manufacturer's published leakage class and pressure-drop data, and AMCA's classifications in full, govern.",
  };
}

export const damperAuthorityExample = { inputs: { damper_dp_inwg: 0.15, branch_dp_inwg: 0.60, face_area_sqft: 4, leakage_class_cfm_sqft: 4, closed_dp_inwg: 0.5, design_cfm: 2000, blade_type: "parallel" } };

HVACSERVICE_RENDERERS["damper-authority"] = _simpleRenderer({
  citation: "Citation: control damper authority as the damper's wide-open pressure drop over the total variable-branch drop, with the JCI 268.1 target band by blade type (parallel 20 to 25%, opposed 8 to 10% of the system drop), and AMCA-classified leakage in cfm per square foot at 1 in w.g. scaled as the square root of the actual pressure, by name. The leakage class rate is entered rather than bundled. The damper manufacturer's published leakage class and pressure-drop data, and AMCA's classifications in full, govern.",
  example: damperAuthorityExample.inputs,
  fields: [
    { key: "damper_dp_inwg", label: "Damper pressure drop wide open (in w.g.)", kind: "number" },
    { key: "branch_dp_inwg", label: "Total branch pressure drop (in w.g.)", kind: "number" },
    { key: "face_area_sqft", label: "Damper face area (sq ft)", kind: "number" },
    { key: "leakage_class_cfm_sqft", label: "Leakage class rate (cfm per sq ft at 1 in w.g.)", kind: "number" },
    { key: "closed_dp_inwg", label: "Pressure across the closed damper (in w.g.)", kind: "number" },
    { key: "design_cfm", label: "Design airflow (cfm)", kind: "number" },
    { key: "blade_type", label: "Blade type", kind: "select", default: "parallel", options: [{ value: "parallel", label: "Parallel blade" }, { value: "opposed", label: "Opposed blade" }] },
  ],
  outputs: [
    { key: "a", id: "dmpa-out-a", label: "Authority", value: (r) => fmt(r.authority, 3) },
    { key: "v", id: "dmpa-out-v", label: "Against the target band", value: (r) => r.verdict },
    { key: "l", id: "dmpa-out-l", label: "Leakage at 1 in w.g.", value: (r) => fmt(r.leakage_1in_cfm, 1) + " cfm" },
    { key: "c", id: "dmpa-out-c", label: "Leakage at the actual pressure", value: (r) => fmt(r.leakage_actual_cfm, 1) + " cfm (" + fmt(r.leakage_pct, 2) + " % of design)" },
    { key: "n", id: "dmpa-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDamperAuthority,
});

// ===================== spec-v1416: chilled-water low delta-T screen =====================
// dims: in { load_btuh: M L^2 T^-3, actual_gpm: L^3 T^-1, design_delta_t_f: T } out: { actual_delta_t_f: T, design_flow_gpm: L^3 T^-1, excess_flow_gpm: L^3 T^-1, pump_penalty: dimensionless, excess_pct: dimensionless, tons: M L^2 T^-3 }
export function computeChilledWaterDeltaT({ load_btuh = 0, actual_gpm = 0, design_delta_t_f = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(load_btuh > 0)) return { error: "Measured load must be positive." };
  if (!(actual_gpm > 0)) return { error: "Measured flow must be positive." };
  if (!(design_delta_t_f > 0)) return { error: "Design delta-T must be positive." };
  // 500 is 8.34 lb/gal x 60 min/hr x water's specific heat of 1.0. Pump power follows the
  // CUBE of flow, so the penalty line is usually the largest number in the conversation.
  const actual_delta_t_f = load_btuh / (500 * actual_gpm);
  const design_flow_gpm = load_btuh / (500 * design_delta_t_f);
  const excess_flow_gpm = actual_gpm - design_flow_gpm;
  const excess_pct = excess_flow_gpm / design_flow_gpm * 100;
  const pump_penalty = (actual_gpm / design_flow_gpm) ** 3;
  const tons = load_btuh / 12000;
  const verdict = excess_flow_gpm > 1e-9
    ? "LOW delta-T: the plant is moving " + fmt(excess_flow_gpm, 0) + " gpm more than the load needs, " + fmt(excess_pct, 0) + "% over, and the pumps are drawing " + fmt(pump_penalty, 2) + " times design power to do it"
    : excess_flow_gpm < 0
      ? "running ABOVE the design delta-T on " + fmt(-excess_flow_gpm, 0) + " gpm less than design flow"
      : "at the design delta-T exactly";
  if (![actual_delta_t_f, design_flow_gpm, excess_flow_gpm, pump_penalty, tons].every(Number.isFinite)) return { error: "Chilled-water delta-T math is not a finite value." };
  return {
    actual_delta_t_f,
    design_flow_gpm,
    excess_flow_gpm,
    excess_pct,
    pump_penalty,
    tons,
    verdict,
    note: "Whether a chilled-water plant is achieving its design delta-T, and what the excess flow is costing in pumping power. Five hundred is 8.34 lb per gallon times 60 minutes per hour times water's specific heat of one, so a circuit's delta-T is fixed once the load and the flow are known -- a plant designed for a 12 degree delta-T and running 9 is moving a third more water than it needs to, and the water is doing the same job either way. The consequences compound. By the pump affinity laws power follows the CUBE of flow, so 25% excess flow is nearly double the pumping energy -- an upper bound, since real systems with static head and fixed control setpoints save less (Taylor, ASHRAE Transactions 2002) -- and that line is usually the largest number in the whole conversation. Beyond the pumping cost, a low delta-T means the chillers see a warmer return than they were selected for, so the plant has to run more machines at part load to serve the same tons and each one runs less efficiently: a plant with a chronic low delta-T is short of capacity long before it is short of chillers. A 240 ton plant at a measured 600 gpm against a 12 degree design is running 9.6 degrees, 120 gpm over the 480 it needs, with the pumps drawing 1.95 times design power -- roughly 20 hp of continuous waste on a 40 hp pump, spent to move water that is not picking up heat. The causes are all downstream: three-way valves left in place, coil control valves that never fully close, coils fouled or selected for a low delta-T, and a bypass that was supposed to be temporary. This does not find them, but it quantifies why finding them is worth doing. A diagnostic screen; the plant's own instrumentation, a calibrated flow measurement, and the chiller selection govern.",
  };
}

export const chilledWaterDeltaTExample = { inputs: { load_btuh: 2880000, actual_gpm: 600, design_delta_t_f: 12 } };

HVACSERVICE_RENDERERS["chilled-water-delta-t"] = _simpleRenderer({
  citation: "Citation: the chilled-water sensible relation Q = 500 x gpm x delta-T (500 being 8.34 lb/gal x 60 min/hr x water's specific heat), with the pump-affinity cube law applied to the excess flow, by name. Public hydronics. The plant's own instrumentation, a calibrated flow measurement, and the chiller selection govern.",
  example: chilledWaterDeltaTExample.inputs,
  fields: [
    { key: "load_btuh", label: "Measured load (BTU/hr)", kind: "number" },
    { key: "actual_gpm", label: "Measured flow (gpm)", kind: "number" },
    { key: "design_delta_t_f", label: "Design delta-T (F)", kind: "number" },
  ],
  outputs: [
    { key: "d", id: "cwdt-out-d", label: "Actual delta-T", value: (r) => fmt(r.actual_delta_t_f, 2) + " F on " + fmt(r.tons, 0) + " " + (fmt(r.tons, 0) === "1" ? "ton" : "tons") },
    { key: "f", id: "cwdt-out-f", label: "Flow the load needs at design delta-T", value: (r) => fmt(r.design_flow_gpm, 0) + " gpm" },
    { key: "e", id: "cwdt-out-e", label: "Excess flow", value: (r) => fmt(r.excess_flow_gpm, 0) + " gpm (" + fmt(r.excess_pct, 1) + " %)" },
    { key: "p", id: "cwdt-out-p", label: "Pump power against design", value: (r) => fmt(r.pump_penalty, 2) + " x" },
    { key: "v", id: "cwdt-out-v", label: "Reading", value: (r) => r.verdict },
    { key: "n", id: "cwdt-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeChilledWaterDeltaT,
});

// ===================== spec-v1981: bathroom and kitchen exhaust fan sizing =====================
// IRC 2024 Table M1505.5 (M1505.4.4 in 2021) sets the floor; the Home
// Ventilating Institute's practice sets the size: 1 cfm per sq ft for a bathroom
// of 100 sq ft or less (7.5 air changes an hour at an 8 ft ceiling; the 8 ACH
// volume rule is the common alternative and runs a little higher), or 50 cfm
// per toilet, shower or tub and 100 per jetted tub for one over 100 sq ft. Fans are sold
// in 10 cfm steps and rated at 0.25 in wc (M1505.5 via M1505.3).
const _BEF_MIN = { bathroom: { intermittent: 50, continuous: 20 }, kitchen: { intermittent: 100, continuous: 25 } };

// dims: in { room_type: dimensionless, length_ft: L, width_ft: L, ceiling_ft: L, operation: dimensionless, rule: dimensionless, toilets: dimensionless, showers: dimensionless, tubs: dimensionless, jetted_tubs: dimensionless } out: { area_sqft: L^2, volume_cuft: L^3, code_min_cfm: L^3 T^-1, rule_cfm: L^3 T^-1, intermittent_size_cfm: L^3 T^-1, recommended_cfm: L^3 T^-1, ach_at_recommended: T^-1, continuous_min_cfm: L^3 T^-1 }
export function computeBathExhaustFanSizing({
  room_type = "bathroom", length_ft = 0, width_ft = 0, ceiling_ft = 8, operation = "intermittent", rule = "ach8",
  toilets = 0, showers = 0, tubs = 0, jetted_tubs = 0,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const mins = _BEF_MIN[String(room_type)];
  if (!mins) return { error: "Room type must be bathroom or kitchen." };
  const op = String(operation);
  if (op !== "intermittent" && op !== "continuous") return { error: "Operation must be intermittent or continuous." };
  const ru = String(rule);
  if (ru !== "ach8" && ru !== "sqft" && ru !== "fixtures") return { error: "Sizing rule must be ach8, sqft or fixtures." };
  const L = Number(length_ft), W = Number(width_ft), H = ceiling_ft === null || ceiling_ft === "" ? NaN : Number(ceiling_ft);
  if (!(L > 0) || !(W > 0)) return { error: "Room length and width must be positive (ft)." };
  if (L > 100 || W > 100) return { error: "Room length and width above 100 ft are outside a residential exhaust fan." };
  if (!(H >= 6 && H <= 20)) return { error: "Ceiling height must be from 6 to 20 ft." };
  const counts = [toilets, showers, tubs, jetted_tubs].map(Number);
  if (counts.some((c) => !Number.isInteger(c) || c < 0 || c > 10)) return { error: "Fixture counts must be whole numbers from 0 to 10." };
  const area_sqft = L * W;
  const volume_cuft = area_sqft * H;
  const code_min_cfm = mins[op];
  let rule_cfm = null;
  if (room_type === "bathroom") {
    if (ru === "ach8") rule_cfm = volume_cuft * 8 / 60;
    // HVI's 1 cfm per sq ft is written for an 8 ft ceiling; scale it for a taller room.
    else if (ru === "sqft") rule_cfm = area_sqft * H / 8;
    else {
      rule_cfm = 50 * (counts[0] + counts[1] + counts[2]) + 100 * counts[3];
      if (rule_cfm === 0) return { error: "The fixture rule needs at least one toilet, shower, tub or jetted tub." };
    }
  }
  // The intermittent size a fan is bought at: the larger of the floor and the rule, up to the next 10 cfm.
  const intermittent_size_cfm = Math.ceil(Math.max(mins.intermittent, rule_cfm || 0) / 10 - 1e-9) * 10;
  const recommended_cfm = op === "continuous" ? mins.continuous : intermittent_size_cfm;
  const ach_at_recommended = recommended_cfm * 60 / volume_cuft;
  const code_governs = rule_cfm === null ? null : rule_cfm <= mins.intermittent + 1e-9;
  if (![area_sqft, volume_cuft, intermittent_size_cfm, ach_at_recommended].every(Number.isFinite)) return { error: "Exhaust-fan math is not a finite value." };
  const boost = op === "continuous" ? "A continuous fan meets the code at " + mins.continuous + " cfm; for the room's rule of thumb, boost it to " + intermittent_size_cfm + " cfm when the room is in use." : "";
  const advice = room_type === "kitchen"
    ? "A kitchen's floor is 100 cfm intermittent or 25 cfm continuous; size a residential range hood by the range and its manufacturer's guidance. An exhaust system over 400 cfm needs makeup air where an atmospherically vented fuel-burning appliance is inside the air barrier (IRC 2024 M1503.6; the kitchen exhaust makeup air calculator)."
    : ru !== "fixtures" && area_sqft > 100 + 1e-9
      ? (boost ? boost + " " : "") + "This bathroom is over 100 sq ft, where HVI sizes by fixtures instead (50 cfm per toilet, shower or tub, 100 per jetted tub); compare that rule."
      : ru === "fixtures" && area_sqft <= 100 + 1e-9
        ? (boost ? boost + " " : "") + "This bathroom is 100 sq ft or less, where HVI sizes by 1 cfm per sq ft; compare that rule."
        : op === "continuous" ? "A continuous fan meets the code at " + mins.continuous + " cfm; for the room's rule of thumb, boost it to " + intermittent_size_cfm + " cfm when the room is in use."
        : code_governs ? "The code floor governs: the rule of thumb asks for no more than the 50 cfm code minimum." : "The rule of thumb governs: a fan at the code floor would be undersized for this room.";
  return {
    area_sqft, volume_cuft, code_min_cfm, continuous_min_cfm: mins.continuous, rule_cfm, intermittent_size_cfm, recommended_cfm, ach_at_recommended, code_governs,
    advice,
    note: "IRC 2024 M1505.5 and Table M1505.5 (M1505.4.4 in IRC 2021): bathrooms and toilet rooms 50 cfm intermittent or 20 cfm continuous, kitchens 100 cfm intermittent or 25 cfm continuous. The listed rate of a bathroom fan must be met at 0.25 in wc static pressure, so pick the fan by its rating at 0.25 in wc, not its free-air number; a long or flex duct run can hold a fan well under its rating, so check the duct against the static pressure the fan is listed at. The 1 cfm per sq ft and the fixture counts are the Home Ventilating Institute's sizing practice, and 8 air changes an hour a common volume rule that runs a little higher; all are rules of thumb above the code floor. A continuous fan with a boost speed meets the code at the continuous rate and should boost to the intermittent size. Duct size and length, makeup air and the whole-house rate are separate calculators.",
  };
}
export const bathExhaustFanSizingExample = { inputs: { room_type: "bathroom", length_ft: 8, width_ft: 10, ceiling_ft: 8, operation: "intermittent", rule: "ach8", toilets: 0, showers: 0, tubs: 0, jetted_tubs: 0 } };

HVACSERVICE_RENDERERS["bath-exhaust-fan-sizing"] = _simpleRenderer({
  citation: "Citation: IRC 2024 M1505.5 and Table M1505.5 (M1505.4.4 in IRC 2021), by name; free at codes.iccsafe.org. Bathroom 50 cfm intermittent or 20 cfm continuous, kitchen 100 cfm intermittent or 25 cfm continuous, a bathroom fan's listed rate met at 0.25 in wc. Home Ventilating Institute sizing practice by name: 1 cfm per sq ft (or the 8 air changes an hour volume rule), or for a bathroom over 100 sq ft 50 cfm per toilet, shower or tub and 100 per jetted tub. The adopted code and the AHJ govern.",
  example: bathExhaustFanSizingExample.inputs,
  fields: [
    { key: "room_type", label: "Room", kind: "select", default: "bathroom", options: [{ value: "bathroom", label: "Bathroom or toilet room" }, { value: "kitchen", label: "Kitchen" }] },
    { key: "length_ft", label: "Room length (ft)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "width_ft", label: "Room width (ft)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "ceiling_ft", label: "Ceiling height (ft, 6 to 20)", kind: "number", default: 8, required: true, attrs: { step: "any", min: "6", max: "20" } },
    { key: "operation", label: "Operation", kind: "select", default: "intermittent", options: [{ value: "intermittent", label: "Intermittent (switched)" }, { value: "continuous", label: "Continuous" }] },
    { key: "rule", label: "Bathroom sizing rule", kind: "select", default: "ach8", options: [{ value: "ach8", label: "8 air changes an hour (volume)" }, { value: "sqft", label: "HVI 1 cfm per sq ft, scaled for the ceiling (100 sq ft or less)" }, { value: "fixtures", label: "HVI by fixtures (over 100 sq ft)" }] },
    { key: "toilets", label: "Toilets (fixture rule)", kind: "number", attrs: { step: "1", min: "0" } },
    { key: "showers", label: "Showers (fixture rule)", kind: "number", attrs: { step: "1", min: "0" } },
    { key: "tubs", label: "Bathtubs (fixture rule)", kind: "number", attrs: { step: "1", min: "0" } },
    { key: "jetted_tubs", label: "Jetted tubs (fixture rule)", kind: "number", attrs: { step: "1", min: "0" } },
  ],
  outputs: [
    { key: "r", id: "bef-out-r", label: "Recommended fan rating (a bath fan's at 0.25 in wc)", value: (r) => r.recommended_cfm + " cfm " + (r.recommended_cfm === r.continuous_min_cfm && r.recommended_cfm !== r.intermittent_size_cfm ? "continuous (boost to " + r.intermittent_size_cfm + " cfm)" : "intermittent") },
    { key: "c", id: "bef-out-c", label: "Code minimum", value: (r) => r.code_min_cfm + " cfm (" + (r.code_min_cfm === r.continuous_min_cfm ? "continuous" : "intermittent") + "; the other branch is " + (r.code_min_cfm === r.continuous_min_cfm ? r.intermittent_size_cfm + " cfm sized intermittent" : r.continuous_min_cfm + " cfm continuous") + ")" },
    { key: "u", id: "bef-out-u", label: "Rule of thumb", value: (r) => (r.rule_cfm === null ? "- (kitchens: size the hood by the range)" : fmt(r.rule_cfm, 1) + " cfm") },
    { key: "v", id: "bef-out-v", label: "Room and air changes", value: (r) => fmt(r.area_sqft, 1) + " sq ft, " + fmt(r.volume_cuft, 0) + " cu ft; " + fmt(r.ach_at_recommended, 1) + " air changes an hour at the recommended rate" },
    { key: "a", id: "bef-out-a", label: "Which number governs", value: (r) => r.advice },
    { key: "n", id: "bef-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeBathExhaustFanSizing,
});

// ===================== spec-v2007: residential range hood airflow =====================
// The Home Ventilating Institute's published range-hood guidance: recommended
// 100 cfm per linear foot of range against a wall and 150 in an island (its
// minimum column is 40 and 50). A gas cooktop is also checked by the common
// industry rule of 1 cfm per 100 Btu/h of total burner input (not an HVI
// figure). IRC 2024 Table M1505.5 sets the kitchen floor at 100 cfm
// intermittent, and M1503.6 asks for makeup air over 400 cfm where an
// atmospherically vented fuel-burning appliance is inside the air barrier.
const _RH_PER_FT = { wall: { rec: 100, min: 40 }, island: { rec: 150, min: 50 } };
// dims: in { cooktop_width_in: L, mount: dimensionless, burner_btuh: M L^2 T^-3 } out: { width_cfm: L^3 T^-1, hvi_min_cfm: L^3 T^-1, btu_cfm: L^3 T^-1, code_min_cfm: L^3 T^-1, recommended_cfm: L^3 T^-1, makeup_air_flag: dimensionless }
export function computeRangeHoodCfm({ cooktop_width_in = 30, mount = "wall", burner_btuh = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const k = _RH_PER_FT[String(mount)];
  if (!k) return { error: "Mounting must be wall or island." };
  if (!(cooktop_width_in > 0)) return { error: "Cooktop width must be positive (in)." };
  if (cooktop_width_in > 120) return { error: "A cooktop wider than 120 in is outside a residential range hood." };
  if (!(burner_btuh >= 0)) return { error: "Total burner input must be 0 (electric) or positive (Btu/h)." };
  if (burner_btuh > 300000) return { error: "Total burner input above 300,000 Btu/h is a commercial line, sized by IMC 507 (the commercial hood exhaust calculator)." };
  const width_ft = cooktop_width_in / 12;
  const width_cfm = width_ft * k.rec;
  const hvi_min_cfm = width_ft * k.min;
  const btu_cfm = burner_btuh / 100;
  const code_min_cfm = 100;
  const recommended_cfm = Math.ceil(Math.max(width_cfm, btu_cfm, code_min_cfm) / 10 - 1e-9) * 10;
  const makeup_air_flag = recommended_cfm > 400 + 1e-9 * 400;
  if (![width_cfm, hvi_min_cfm, btu_cfm, recommended_cfm].every(Number.isFinite)) return { error: "Range-hood math is not a finite value." };
  const governs = btu_cfm > width_cfm + 1e-9 && btu_cfm > code_min_cfm ? "the gas burner rule governs" : width_cfm > code_min_cfm + 1e-9 ? "the HVI width rule governs" : "the code floor of 100 cfm governs";
  return {
    width_cfm, hvi_min_cfm, btu_cfm, code_min_cfm, recommended_cfm, makeup_air_flag,
    advice: "Pick a hood rated at least " + recommended_cfm + " cfm; " + governs + ". "
      + (makeup_air_flag ? "Over 400 cfm, IRC 2024 M1503.6 requires makeup air where an atmospherically vented fuel-burning appliance (a gas water heater or furnace) is inside the air barrier; check the kitchen makeup air calculator and the AHJ." : "At 400 cfm or less, the IRC M1503.6 makeup-air trigger does not apply."),
    note: "Home Ventilating Institute range-hood guidance: 100 cfm per linear foot of range against a wall and 150 in an island (its stated minimums are 40 and 50). For gas, the common industry rule is 1 cfm per 100 Btu/h of total burner input (100 cfm per 10,000 Btu/h); it is a rule of thumb, not an HVI or code figure, and the larger of the two rules is the safer pick. IRC 2024 Table M1505.5: a kitchen needs 100 cfm intermittent or 25 cfm continuous. A hood wider than the cooktop (3 in each side is common) captures better, and duct size, length, and elbows cut delivered airflow below the rating. The range and hood manufacturers' instructions govern.",
  };
}
export const rangeHoodCfmExample = { inputs: { cooktop_width_in: 30, mount: "wall", burner_btuh: 0 } };
HVACSERVICE_RENDERERS["range-hood-cfm"] = _simpleRenderer({
  citation: "Citation: Home Ventilating Institute range-hood guidance by name: 100 cfm per linear foot of range against a wall, 150 in an island (minimums 40 and 50). Gas: the common industry rule of 1 cfm per 100 Btu/h of burner input, a rule of thumb. IRC 2024 Table M1505.5 kitchen floor 100 cfm intermittent; IRC 2024 M1503.6 makeup air over 400 cfm where an atmospherically vented fuel-burning appliance is inside the air barrier; free at codes.iccsafe.org. The manufacturers' instructions, the adopted code, and the AHJ govern.",
  example: rangeHoodCfmExample.inputs,
  fields: [
    { key: "cooktop_width_in", label: "Cooktop or range width (in: 30 or 36 common)", kind: "number", default: 30, attrs: { step: "any", min: "0", max: "120" } },
    { key: "mount", label: "Hood mounting", kind: "select", default: "wall", options: [{ value: "wall", label: "Against a wall" }, { value: "island", label: "Island or peninsula" }] },
    { key: "burner_btuh", label: "Total gas burner input (Btu/h; 0 for electric or induction)", kind: "number", default: 0, attrs: { step: "any", min: "0", max: "300000" } },
  ],
  outputs: [
    { key: "r", id: "rhc-out-r", label: "Recommended hood rating", value: (r) => fmt(r.recommended_cfm, 0) + " cfm" },
    { key: "w", id: "rhc-out-w", label: "HVI width rule", value: (r) => fmt(r.width_cfm, 0) + " cfm (HVI minimum " + fmt(r.hvi_min_cfm, 0) + " cfm)" },
    { key: "b", id: "rhc-out-b", label: "Gas burner rule", value: (r) => (r.btu_cfm > 0 ? fmt(r.btu_cfm, 0) + " cfm" : "- (electric or induction)") },
    { key: "a", id: "rhc-out-a", label: "Which number governs", value: (r) => r.advice },
    { key: "n", id: "rhc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeRangeHoodCfm,
});

// ===================== spec-v2022: portable air cleaner (air purifier) CADR =====================
// EPA "Guide to Air Cleaners in the Home" (2nd ed.), table "Portable Air Cleaner
// Sizing for Particle Removal": minimum CADR 65 cfm for 100 sq ft up to 390 cfm
// for 600 sq ft -- 0.65 cfm per sq ft, "calculated based on an 8-foot ceiling",
// with a higher CADR for higher ceilings. Scaling by ceiling / 8 holds the same
// air changes per hour (0.65 x 60 / 8 = 4.875 ACH) in the taller room.
// dims: in { area_ft2: L^2, ceiling_ft: L, unit_cadr_cfm: L^3 T^-1 } out: { min_cadr_cfm: L^3 T^-1, volume_ft3: L^3, target_ach: T^-1, unit_ach: T^-1, units_needed: dimensionless, unit_max_area_ft2: L^2 }
export function computeAirPurifierCadr({ area_ft2 = 300, ceiling_ft = 8, unit_cadr_cfm = null } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const A = Number(area_ft2), H = Number(ceiling_ft);
  const hasUnit = !(unit_cadr_cfm === null || unit_cadr_cfm === undefined || unit_cadr_cfm === "");
  const U = hasUnit ? Number(unit_cadr_cfm) : NaN;
  if (!(A > 0)) return { error: "Room area must be positive (sq ft)." };
  if (A > 5000) return { error: "A room over 5,000 sq ft is outside portable air cleaner sizing; size a central filter or ventilation system instead." };
  if (!(H >= 6 && H <= 30)) return { error: "Ceiling height must be from 6 to 30 ft." };
  if (hasUnit && !(U > 0 && U <= 2000)) return { error: "The unit's CADR must be above 0 and at most 2,000 cfm (leave it blank to size only)." };
  const volume_ft3 = A * H;
  const min_cadr_cfm = 0.65 * A * H / 8;
  const target_ach = min_cadr_cfm * 60 / volume_ft3;
  const unit_ach = hasUnit ? U * 60 / volume_ft3 : null;
  const units_needed = hasUnit ? Math.ceil(min_cadr_cfm / U - 1e-9) : null;
  const unit_max_area_ft2 = hasUnit ? U / 0.65 * 8 / H : null;
  if (![volume_ft3, min_cadr_cfm, target_ach].every(Number.isFinite)) return { error: "Air cleaner math is not a finite value." };
  return {
    min_cadr_cfm, volume_ft3, target_ach, unit_ach, units_needed, unit_max_area_ft2,
    note: "EPA's Guide to Air Cleaners in the Home sizes a portable air cleaner for particle removal at a minimum CADR of 65 cfm per 100 sq ft (390 cfm for 600 sq ft), based on an 8 ft ceiling, and advises a higher CADR for higher ceilings; here it is scaled by ceiling / 8, which keeps the same 4.9 air changes an hour. CADR is the clean air delivery rate on the AHAM label, in cfm. EPA marks the chart for estimation only; a higher CADR than the minimum cleans the room faster.",
  };
}
export const airPurifierCadrExample = { inputs: { area_ft2: 300, ceiling_ft: 8, unit_cadr_cfm: null } };

HVACSERVICE_RENDERERS["air-purifier-cadr"] = _simpleRenderer({
  citation: "Citation: U.S. EPA, \"Guide to Air Cleaners in the Home\", 2nd edition (Portable Air Cleaners, Furnace and HVAC Filters), table \"Portable Air Cleaner Sizing for Particle Removal\": 100 sq ft 65 cfm, 200 130, 300 195, 400 260, 500 325, 600 390, calculated for an 8 ft ceiling; free at epa.gov. Scaled by ceiling / 8 for other heights.",
  example: airPurifierCadrExample.inputs,
  fields: [
    { key: "area_ft2", label: "Room area (sq ft)", kind: "number", default: 300, attrs: { step: "any", min: "0", max: "5000" } },
    { key: "ceiling_ft", label: "Ceiling height (ft)", kind: "number", default: 8, attrs: { step: "any", min: "6", max: "30" } },
    { key: "unit_cadr_cfm", label: "A unit's CADR to check (cfm, optional)", kind: "number", attrs: { step: "any", min: "0", max: "2000" } },
  ],
  outputs: [
    { key: "m", id: "apc-out-m", label: "Minimum CADR", value: (r) => fmt(r.min_cadr_cfm, 0) + " cfm (" + fmt(r.target_ach, 1) + " air changes an hour in " + fmt(r.volume_ft3, 0) + " cu ft)" },
    { key: "u", id: "apc-out-u", label: "The unit entered", value: (r) => (r.unit_ach === null ? "- (enter a CADR to check a unit)" : fmt(r.unit_ach, 1) + " air changes an hour; covers up to " + fmt(r.unit_max_area_ft2, 0) + " sq ft at this ceiling; units needed: " + r.units_needed) },
    { key: "n", id: "apc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAirPurifierCadr,
});

// ===================== spec-v2026: attic insulation to add (ENERGY STAR / 2021 IECC) =====================
// ENERGY STAR "Recommended Home Insulation R-Values", the retrofit table for existing
// wood-framed homes, "based on the 2021 International Energy Conservation Code (IECC)
// Residential Provisions Chapter 4 Table R402.1.3": attic R to add if uninsulated / if
// 3-4 inches are already there, and the floor R, by climate zone.
const _AIR_ZONE = { "1": [30, 25, 13], "2": [49, 38, 13], "3": [49, 38, 19], "4AB": [60, 49, 19], "4C56": [60, 49, 30], "78": [60, 49, 38] };
// dims: in { zone: dimensionless, existing: dimensionless, r_per_inch: dimensionless, area_ft2: L^2 } out: { add_r: dimensionless, floor_r: dimensionless, uninsulated_r: dimensionless, topup_r: dimensionless, inches_to_add: L, settled_volume_ft3: L^3 }
export function computeAtticInsulationRValue({ zone = "4AB", existing = "none", r_per_inch = null, area_ft2 = null } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const row = _AIR_ZONE[String(zone)];
  if (!row) return { error: "Climate zone must be 1, 2, 3, 4A/4B, 4C/5/6, or 7/8." };
  if (existing !== "none" && existing !== "3to4in") return { error: "Existing insulation must be none or 3 to 4 inches." };
  const blank = (v) => v === null || v === undefined || v === "";
  const rpi = blank(r_per_inch) ? null : Number(r_per_inch);
  if (rpi !== null && !(rpi > 0 && rpi <= 8)) return { error: "R per inch must be above 0 and at most 8 (loose fill runs about 2 to 4; the bag label governs)." };
  const A = blank(area_ft2) ? null : Number(area_ft2);
  if (A !== null && !(A > 0 && A <= 100000)) return { error: "Attic area must be above 0 and at most 100,000 sq ft." };
  const add_r = existing === "none" ? row[0] : row[1];
  const inches_to_add = rpi === null ? null : add_r / rpi;
  const settled_volume_ft3 = inches_to_add === null || A === null ? null : A * inches_to_add / 12;
  return {
    add_r, floor_r: row[2], uninsulated_r: row[0], topup_r: row[1], inches_to_add, settled_volume_ft3,
    note: "ENERGY STAR's retrofit levels for existing wood-framed homes, based on the 2021 IECC Table R402.1.3: add R" + row[0] + " to an uninsulated attic in this zone, or R" + row[1] + " over 3 to 4 inches already there; insulate a floor over unheated space to R" + row[2] + ". Depth = R / the product's R per inch, from the bag label at its settled thickness. New construction follows the adopted energy code, which can differ by state.",
  };
}
export const atticInsulationRValueExample = { inputs: { zone: "4AB", existing: "none", r_per_inch: null, area_ft2: null } };

HVACSERVICE_RENDERERS["attic-insulation-r-value"] = _simpleRenderer({
  citation: "Citation: ENERGY STAR, \"Recommended Home Insulation R-Values\" (retrofit levels for existing wood-framed buildings, based on the 2021 IECC Residential Chapter 4 Table R402.1.3): attic if uninsulated / over 3-4 in / floor -- zone 1 R30/R25/R13, 2 R49/R38/R13, 3 R49/R38/R19, 4A-4B R60/R49/R19, 4C-5-6 R60/R49/R30, 7-8 R60/R49/R38; free at energystar.gov.",
  example: atticInsulationRValueExample.inputs,
  fields: [
    { key: "zone", label: "IECC climate zone", kind: "select", default: "4AB", options: [{ value: "1", label: "1" }, { value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4AB", label: "4A or 4B" }, { value: "4C56", label: "4C, 5 or 6" }, { value: "78", label: "7 or 8" }] },
    { key: "existing", label: "Attic insulation now", kind: "select", default: "none", options: [{ value: "none", label: "None (uninsulated)" }, { value: "3to4in", label: "3 to 4 inches" }] },
    { key: "r_per_inch", label: "Product R per inch (bag label, optional)", kind: "number", attrs: { step: "any", min: "0", max: "8" } },
    { key: "area_ft2", label: "Attic floor area (sq ft, optional)", kind: "number", attrs: { step: "any", min: "0", max: "100000" } },
  ],
  outputs: [
    { key: "add_r", id: "air-out-r", label: "Insulation to add", value: (r) => "R" + r.add_r + " in the attic" + (r.inches_to_add === null ? "" : ", about " + fmt(r.inches_to_add, 1) + " in at the product's R per inch") + (r.settled_volume_ft3 === null ? "" : " (" + fmt(r.settled_volume_ft3, 0) + " cu ft settled)") },
    { key: "f", id: "air-out-f", label: "Floor over unheated space", value: (r) => "R" + r.floor_r },
    { key: "n", id: "air-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAtticInsulationRValue,
});

// ===================== spec-v2053: air conditioner energy use =====================
// The electricity a central air conditioner uses: SEER2 is the seasonal cooling
// delivered per watt-hour (Btu/Wh), so average input kW = tons x 12,000 / (SEER2 x
// 1,000), and kWh a day = that x the hours the compressor runs. Federal minimum
// for a split system made since 2023: 13.4 SEER2, 14.3 SEER2 in the Southeast and
// Southwest (10 CFR 430.32(c)).
// dims: in { tons: M L^2 T^-3, seer2: dimensionless, hours_per_day: T, rate_cents_per_kwh: dimensionless, voltage_v: M L^2 T^-3 I^-1 } out: { kw: M L^2 T^-3, kwh_per_day: M L^2 T^-2, kwh_per_month: M L^2 T^-2, cost_per_day: dimensionless, cost_per_month: dimensionless, running_amps: I }
export function computeAcEnergyUse({ tons, seer2 = 13.4, hours_per_day = 8, rate_cents_per_kwh = 0, voltage_v = 240 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (tons == null || tons === "") return { error: "Enter the air conditioner's size (tons)." };
  if (!(tons > 0 && tons <= 25)) return { error: "Air conditioner size must be over 0 and up to 25 tons." };
  if (!(seer2 >= 5 && seer2 <= 40)) return { error: "SEER2 must be between 5 and 40." };
  if (!(hours_per_day > 0 && hours_per_day <= 24)) return { error: "Run hours must be over 0 and up to 24 a day." };
  if (!(rate_cents_per_kwh >= 0)) return { error: "Electricity rate must be 0 (skip the cost) or positive." };
  if (!(voltage_v > 0 && voltage_v <= 600)) return { error: "Voltage must be over 0 and up to 600 V (a home condenser runs on 240 or 208)." };
  const kw = tons * 12000 / (seer2 * 1000);
  // spec-v2067: "how many amps does a 3 ton AC draw" -- the average running
  // draw over the voltage, at unity power factor.
  const running_amps = kw * 1000 / voltage_v;
  const kwh_per_day = kw * hours_per_day;
  const kwh_per_month = kwh_per_day * 30;
  const cost_per_day = rate_cents_per_kwh > 0 ? kwh_per_day * rate_cents_per_kwh / 100 : null;
  const cost_per_month = rate_cents_per_kwh > 0 ? kwh_per_month * rate_cents_per_kwh / 100 : null;
  return {
    kw, kwh_per_day, kwh_per_month, cost_per_day, cost_per_month, running_amps,
    note: "A ton of cooling is 12,000 Btu/hr and SEER2 is the seasonal Btu of cooling per watt-hour, so this unit draws about " + fmt(kw, 2) + " kW while running (about " + fmt(running_amps, 1) + " A at " + fmt(voltage_v, 0) + " V; the nameplate RLA runs higher, and the nameplate MCA, not this, sizes the wire and breaker) and uses " + fmt(kwh_per_day, 1) + " kWh over " + fmt(hours_per_day, 1) + " hours of compressor run. The run time is the big unknown: a mild day may be 3 to 4 hours, a hot one 12 or more, and a thermostat or utility interval log gives the real figure. SEER2 is a seasonal average, so the draw on the hottest afternoon runs higher. The federal minimum for a split system made since 2023 is 13.4 SEER2, 14.3 in the Southeast and Southwest (10 CFR 430.32(c)).",
  };
}
export const acEnergyUseExample = { inputs: { tons: 3, seer2: 13.4, hours_per_day: 8, rate_cents_per_kwh: 17 } };
HVACSERVICE_RENDERERS["ac-energy-use"] = _simpleRenderer({
  citation: "Citation: average input = capacity / SEER2, with 1 ton = 12,000 Btu/hr and SEER2 in Btu/Wh as defined in the DOE test procedure (10 CFR 430 Subpart B, Appendix M1), by name; federal minimums 13.4 SEER2 and 14.3 SEER2 (Southeast and Southwest) for split systems made since January 1, 2023, 10 CFR 430.32(c). The unit's AHRI rating and the meter govern.",
  example: acEnergyUseExample.inputs,
  fields: [
    { key: "tons", label: "Air conditioner size (tons)", kind: "number", attrs: { step: "any", min: "0", max: "25" } },
    { key: "seer2", label: "SEER2 rating (13.4 federal minimum)", kind: "number", default: 13.4, attrs: { step: "any", min: "5", max: "40" } },
    { key: "hours_per_day", label: "Hours the compressor runs a day (hr)", kind: "number", default: 8, attrs: { step: "any", min: "0", max: "24" } },
    { key: "rate_cents_per_kwh", label: "Electricity rate (cents per kWh, 0 to skip the cost)", kind: "number", default: 0, attrs: { step: "any", min: "0" } },
    { key: "voltage_v", label: "Supply voltage (V)", kind: "number", default: 240, attrs: { step: "any", min: "0", max: "600" } },
  ],
  outputs: [
    { key: "d", id: "ace-out-d", label: "Energy a day", value: (r) => fmt(r.kwh_per_day, 1) + " kWh" + (r.cost_per_day === null ? "" : " ($" + fmt(r.cost_per_day, 2) + ")") },
    { key: "m", id: "ace-out-m", label: "Energy over 30 days", value: (r) => fmt(r.kwh_per_month, 0) + " kWh" + (r.cost_per_month === null ? "" : " ($" + fmt(r.cost_per_month, 2) + ")") },
    { key: "k", id: "ace-out-k", label: "Average draw while running", value: (r) => fmt(r.kw, 2) + " kW" },
    { key: "a", id: "ace-out-a", label: "Average running current", value: (r) => fmt(r.running_amps, 1) + " A" },
    { key: "n", id: "ace-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAcEnergyUse,
});
