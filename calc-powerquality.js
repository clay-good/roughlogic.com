// Group A: advanced AC power-system analysis bench (spec-v20 §A).
//
// spec-v79 cap-relief split: the cohesive spec-v20 §A electrical trio
// (parallel-conductor-derate, neutral-current-3ph, motor-vd-starting) was
// extracted verbatim from calc-electrical.js (which sat at 95.1% of its size
// cap, the tightest remaining calculator module) into this module. The three
// share a theme distinct from the basic Group A core: how a real three-phase
// feeder behaves under demanding conditions -- paralleled-set ampacity with the
// more-than-three current-carrying-conductor adjustment, the harmonic neutral
// that can exceed the phase current, and the motor-starting voltage dip. Each
// KEEPS group "A" -- a tile's group letter is independent of the module that
// holds it (the v28/v30/v36/v39/v70..v78 precedent). Their ids, citations,
// worked examples, dimensional annotations, and behavior are byte-for-byte
// unchanged. The moved compute functions carry their own inline finite guards,
// so no _finiteGuard copy is needed. Lazy-loaded on first open of one of its
// tiles, so it is not in the home-view first-paint payload.

import {
  DEBOUNCE_MS, debounce, makeNumber, makeSelect,
  makeOutputLine, attachExampleButton, fmt,
  stepsFor,
} from "./ui-fields.js";

export const POWERQUALITY_RENDERERS = {};

// --- v20 A.1: Parallel conductor ampacity (`parallel-conductor-derate`) ---
// I_total = I_single * N * F_ccc * F_ambient; per-set current I_set = I_load/N.
// NEC permits paralleling only at 1/0 AWG and larger. The >3 current-carrying-
// conductor adjustment factor F_ccc is the NEC 310.15(C)(1) table.
const PARALLEL_PERMITTED = new Set([
  "1/0", "2/0", "3/0", "4/0", "250", "300", "350", "400", "500",
  "600", "700", "750", "800", "900", "1000",
]);
const PARALLEL_NOT_PERMITTED = new Set(["14", "12", "10", "8", "6", "4", "3", "2", "1"]);
function cccAdjustmentFactor(n) {
  if (n <= 3) return 1.0;
  if (n <= 6) return 0.8;
  if (n <= 9) return 0.7;
  if (n <= 20) return 0.5;
  if (n <= 30) return 0.45;
  if (n <= 40) return 0.4;
  return 0.35;
}
// dims: in { i_single_A: I, n_sets: dimensionless, total_ccc: dimensionless, ambient_factor: dimensionless, i_load_A: I, conductor_size: dimensionless }
//        out: { i_total_A: I, i_set_A: I, adjustment_factor: dimensionless, ccc_factor: dimensionless, per_set_ampacity_A: I }
export function computeParallelConductorDerate({ i_single_A = 0, n_sets = 1, total_ccc = 0, ambient_factor = 1, i_load_A = 0, conductor_size = "" } = {}) {
  const Is = Number(i_single_A) || 0;
  if (!Number.isInteger(Number(n_sets))) return { error: "Parallel sets is a whole number." };
  const N = Number(n_sets) || 0;
  const amb = Number(ambient_factor);
  const ccc = Math.round(Number(total_ccc) || 0);
  const size = String(conductor_size || "").trim();
  if (!(Is > 0 && Number.isFinite(Is))) return { error: "Single-conductor ampacity must be positive (A)." };
  if (!(N >= 1)) return { error: "Number of parallel sets must be at least 1." };
  if (!(amb > 0 && amb <= 1)) return { error: "Ambient-correction factor must be in (0, 1]." };
  // An unrecognized size used to pass the 1/0 minimum check unexamined.
  if (size && !PARALLEL_NOT_PERMITTED.has(size) && !/^[1-4]\/0$/.test(size) && !(Number(size) >= 250)) return { error: "Conductor size must be an AWG size (such as 1/0 or 4/0) or a kcmil size of 250 or more; leave it blank to skip the 1/0 minimum check." };
  if (size && PARALLEL_NOT_PERMITTED.has(size)) {
    return { error: "Paralleled conductors must be 1/0 AWG or larger (NEC 310.10). " + size + " AWG is not permitted in parallel." };
  }
  const fCcc = ccc > 3 ? cccAdjustmentFactor(ccc) : 1.0;
  const adjustment = fCcc * amb;
  const perSetAmpacity = Is * adjustment;
  const iTotal = perSetAmpacity * N;
  const load = Number(i_load_A) || 0;
  const iSet = load > 0 ? load / N : null;
  let adequacy = null;
  if (iSet != null) adequacy = perSetAmpacity >= iSet ? "Each set carries " + iSet.toFixed(1) + " A; per-set ampacity " + perSetAmpacity.toFixed(0) + " A is adequate." : "Per-set ampacity " + perSetAmpacity.toFixed(0) + " A is below the " + iSet.toFixed(1) + " A per-set load - increase conductor size or add a set.";
  return {
    i_total_A: Number.isFinite(iTotal) ? iTotal : null,
    per_set_ampacity_A: Number.isFinite(perSetAmpacity) ? perSetAmpacity : null,
    i_set_A: iSet != null && Number.isFinite(iSet) ? iSet : null,
    adjustment_factor: Number.isFinite(adjustment) ? adjustment : null,
    ccc_factor: fCcc,
    adequacy,
    permitted: !(size && PARALLEL_NOT_PERMITTED.has(size)),
  };
}
export const parallelConductorDerateExample = { inputs: { i_single_A: 200, n_sets: 3, total_ccc: 0, ambient_factor: 1, i_load_A: 0, conductor_size: "3/0" } };

function renderParallelConductorDerate(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per NEC (NFPA 70) - paralleled conductors (Article 310, parallel-conductor provisions, 1/0 AWG and larger) and the more-than-three current-carrying-conductor adjustment factor (310.15(C)(1)). All parallel sets must be identical length, material, and termination. Conductor ampacities user-supplied from the adopted NEC ampacity table; the AHJ-adopted edition governs. Free read-only at nfpa.org/freeaccess.";
  const sizes = ["1/0", "2/0", "3/0", "4/0", "250", "300", "350", "400", "500", "600", "750"];
  const size = makeSelect("Conductor size (AWG / kcmil, 1/0+)", "pcd-size", sizes.map((s, i) => ({ value: s, label: s, selected: i === 2 })));
  const isingle = makeNumber("Single-conductor ampacity (A)", "pcd-is", { step: "any", min: "0" });
  const nsets = makeNumber("Number of parallel sets", "pcd-n", { step: "1", min: "1" });
  const ccc = makeNumber("Total current-carrying conductors in raceway (>3 for derate)", "pcd-ccc", { step: "1", min: "0" });
  const amb = makeNumber("Ambient-correction factor (0-1)", "pcd-amb", { step: "any", min: "0", max: "1", value: "1" });
  amb.input.value = "1";
  const load = makeNumber("Total load current (A, optional)", "pcd-load", { step: "any", min: "0" });
  for (const f of [size, isingle, nsets, ccc, amb, load]) inputRegion.appendChild(f.wrap);

  attachExampleButton(inputRegion, () => {
    size.select.value = "3/0"; isingle.input.value = "200"; nsets.input.value = "3";
    ccc.input.value = ""; amb.input.value = "1"; load.input.value = ""; update();
  });

  const oTotal = makeOutputLine(outputRegion, "Total parallel ampacity", "pcd-out-total");
  const oFactor = makeOutputLine(outputRegion, "Adjustment factor applied", "pcd-out-factor");
  const oSet = makeOutputLine(outputRegion, "Per-set current", "pcd-out-set");
  const oNote = makeOutputLine(outputRegion, "Adequacy", "pcd-out-note");
  function readNum(input) { if (input.value === "") return 0; const n = Number(input.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeParallelConductorDerate({
      i_single_A: readNum(isingle.input), n_sets: readNum(nsets.input),
      total_ccc: readNum(ccc.input), ambient_factor: amb.input.value === "" ? 1 : readNum(amb.input),
      i_load_A: readNum(load.input), conductor_size: size.select.value,
    }); stepsFor(outputRegion, inputRegion, ["i_single_A", "n_sets", "total_ccc", "ambient_factor", "i_load_A", "conductor_size"], r);
    if (r.error) { oTotal.textContent = r.error; oFactor.textContent = ""; oSet.textContent = ""; oNote.textContent = ""; return; }
    oTotal.textContent = fmt(r.i_total_A, 0) + " A (" + fmt(r.per_set_ampacity_A, 0) + " A per set)";
    oFactor.textContent = fmt(r.adjustment_factor, 3) + " (CCC " + fmt(r.ccc_factor, 2) + " x ambient)";
    oSet.textContent = r.i_set_A != null ? fmt(r.i_set_A, 1) + " A per set" : "Enter a load to size each set.";
    oNote.textContent = r.adequacy || "All sets must be identical length / material / termination.";
  }, DEBOUNCE_MS);
  for (const f of [size.select, isingle.input, nsets.input, ccc.input, amb.input, load.input]) f.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["parallel-conductor-derate"] = renderParallelConductorDerate;

// --- v20 A.2: Three-phase neutral current (`neutral-current-3ph`) ---
// I_N = sqrt(Ia^2 + Ib^2 + Ic^2 - Ia*Ib - Ib*Ic - Ic*Ia), the phasor sum of
// three 120-degree-displaced currents. With dominant triplens the neutral
// approaches 3 * I_triplen_per_phase (triplens add arithmetically).
// dims: in { ia_A: I, ib_A: I, ic_A: I, triplen_pct: dimensionless }
//        out: { neutral_A: I, harmonic_neutral_A: I, max_phase_A: I }
export function computeNeutralCurrent3ph({ ia_A = 0, ib_A = 0, ic_A = 0, triplen_pct = 0 } = {}) {
  const a = Number(ia_A) || 0, b = Number(ib_A) || 0, c = Number(ic_A) || 0;
  const trip = Number(triplen_pct) || 0;
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(trip)) return { error: "Phase currents and triplen content must be finite numbers." };
  if (a < 0 || b < 0 || c < 0) return { error: "Phase currents must be non-negative (A)." };
  if (!(a > 0 || b > 0 || c > 0)) return { error: "Enter at least one phase current (A)." };
  const inside = a * a + b * b + c * c - a * b - b * c - c * a;
  const In = Math.sqrt(Math.max(0, inside));
  const maxPhase = Math.max(a, b, c);
  const avgPhase = (a + b + c) / 3;
  const harmonicNeutral = trip > 0 ? 3 * (avgPhase * trip / 100) : null;
  const dominant = harmonicNeutral != null && harmonicNeutral > maxPhase;
  return {
    neutral_A: Number.isFinite(In) ? In : null,
    harmonic_neutral_A: harmonicNeutral != null && Number.isFinite(harmonicNeutral) ? harmonicNeutral : null,
    max_phase_A: maxPhase,
    neutral_is_ccc: dominant,
    note: dominant
      ? "Triplen-dominated: the neutral current exceeds the largest phase current, so it counts as a current-carrying conductor (NEC 310.15(E)(3), IEEE 519) and must be sized above the phases."
      : (a === b && b === c
        ? (harmonicNeutral == null || Math.abs(harmonicNeutral) <= 1e-9
          ? "Balanced linear load - fundamental neutral current is zero."
          : "Balanced fundamental - fundamental neutral current is zero; the triplen neutral is about " + harmonicNeutral.toFixed(1) + " A.")
        : "Unbalanced fundamental neutral current (RMS magnitude, not direction).")
        // 310.15(E)(3) turns on the share of nonlinear load, not on the neutral exceeding a phase.
        + (trip > 0 ? " NEC 310.15(E)(3) counts this neutral as a current-carrying conductor whenever the major portion of the load is nonlinear, well before it exceeds a phase; this tile flags only the triplen-dominated case, so judge the load mix." : ""),
  };
}
export const neutralCurrent3phExample = { inputs: { ia_A: 100, ib_A: 80, ic_A: 60, triplen_pct: 0 } };

function renderNeutralCurrent3ph(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Phasor sum of three 120-degree-displaced currents (first principles). Neutral-as-current-carrying-conductor and harmonic guidance per NEC Article 310 and IEEE Std 519, by name; the AHJ-adopted edition governs. Result is RMS magnitude, not direction. Free read-only at nfpa.org/freeaccess.";
  const ia = makeNumber("Phase A current (A)", "nc-ia", { step: "any", min: "0" });
  const ib = makeNumber("Phase B current (A)", "nc-ib", { step: "any", min: "0" });
  const ic = makeNumber("Phase C current (A)", "nc-ic", { step: "any", min: "0" });
  const trip = makeNumber("Per-phase triplen (3rd-harmonic) content (%, optional)", "nc-trip", { step: "any", min: "0", max: "100" });
  for (const f of [ia, ib, ic, trip]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { ia.input.value = "100"; ib.input.value = "80"; ic.input.value = "60"; trip.input.value = ""; update(); });
  const oN = makeOutputLine(outputRegion, "Neutral current", "nc-out-n");
  const oH = makeOutputLine(outputRegion, "Harmonic-dominated estimate", "nc-out-h");
  const oNote = makeOutputLine(outputRegion, "Note", "nc-out-note");
  function readNum(input) { if (input.value === "") return 0; const n = Number(input.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeNeutralCurrent3ph({ ia_A: readNum(ia.input), ib_A: readNum(ib.input), ic_A: readNum(ic.input), triplen_pct: readNum(trip.input) }); stepsFor(outputRegion, inputRegion, ["ia_A", "ib_A", "ic_A", "triplen_pct"], r);
    if (r.error) { oN.textContent = r.error; oH.textContent = ""; oNote.textContent = ""; return; }
    oN.textContent = fmt(r.neutral_A, 2) + " A";
    oH.textContent = r.harmonic_neutral_A != null ? fmt(r.harmonic_neutral_A, 1) + " A (~3 x triplen/phase)" : "Enter triplen % to estimate the harmonic neutral.";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [ia.input, ib.input, ic.input, trip.input]) f.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["neutral-current-3ph"] = renderNeutralCurrent3ph;

// --- v20 A.3: Motor starting voltage dip (`motor-vd-starting`) ---
// V_drop = (2 for 1-phase, sqrt(3) for 3-phase) * LRC * L * (R cos phi + X sin phi),
// R = K / cmils per ft, phi the locked-rotor power-factor angle;
// V_terminal = V_source - V_drop; %dip = V_drop / V_source * 100.
// dims: in { source_voltage_V: M*L^2*T^-3*I^-1, length_ft: L, cmils: L^2, lrc_A: I, phase: dimensionless, k_const: dimensionless, dip_limit_pct: dimensionless, starting_pf: dimensionless, reactance_ohm_per_kft: dimensionless }
//        out: { v_drop_V: M*L^2*T^-3*I^-1, v_terminal_V: M*L^2*T^-3*I^-1, dip_pct: dimensionless, dip_limit_pct: dimensionless }
export function computeMotorVdStarting({ source_voltage_V = 0, length_ft = 0, cmils = 0, lrc_A = 0, phase = "three", k_const = 12.9, dip_limit_pct = 15, lrc_estimated = false, starting_pf = 0.35, reactance_ohm_per_kft = 0.05 } = {}) {
  const V = Number(source_voltage_V) || 0;
  const L = Number(length_ft) || 0;
  const cm = Number(cmils) || 0;
  const lrc = Number(lrc_A) || 0;
  const K = Number(k_const) || 0;
  const limit = Number(dip_limit_pct);
  if (!(V > 0 && Number.isFinite(V))) return { error: "Source voltage must be positive (V)." };
  if (!(L > 0 && Number.isFinite(L))) return { error: "Conductor length must be positive (ft)." };
  if (!(cm > 0 && Number.isFinite(cm))) return { error: "Conductor circular mils must be positive." };
  if (!(lrc > 0 && Number.isFinite(lrc))) return { error: "Locked-rotor current must be positive (A)." };
  if (!(K > 0)) return { error: "Conductor constant K must be positive (Cu ~12.9, Al ~21.2)." };
  const pf = Number(starting_pf);
  const X = Number(reactance_ohm_per_kft);
  if (!(pf > 0 && pf <= 1)) return { error: "Starting power factor must be in (0, 1] (locked rotor is typically 0.2-0.4)." };
  if (!(X >= 0)) return { error: "Conductor reactance cannot be negative (ohm per 1,000 ft)." };
  if (phase !== "single" && phase !== "three") return { error: "Phase must be single or three." };
  const factor = phase === "single" ? 2 : Math.sqrt(3);
  // Locked-rotor current is mostly reactive, so the drop is I (R cos phi +
  // X sin phi) at the STARTING power factor, not I R. Until 2026-09-19 the
  // resistance-only form was used: 500 kcmil at 600 ft read an 8% dip that
  // is nearer 18% once the reactance is counted.
  const R_ft = K / cm;
  const sinPhi = Math.sqrt(1 - pf * pf);
  const vDrop = factor * lrc * L * (R_ft * pf + (X / 1000) * sinPhi);
  const vTerminal = V - vDrop;
  if (vDrop >= V) return { error: "The computed drop is the whole source voltage or more: this conductor cannot start this motor, and the constant-current model no longer applies. Check the conductor size and length." };
  const dipPct = vDrop / V * 100;
  const lim = Number.isFinite(limit) && limit > 0 ? limit : 15;
  return {
    v_drop_V: Number.isFinite(vDrop) ? vDrop : null,
    v_terminal_V: Number.isFinite(vTerminal) ? vTerminal : null,
    dip_pct: Number.isFinite(dipPct) ? dipPct : null,
    pass: dipPct <= lim + 1e-9 * Math.abs(lim),
    dip_limit_pct: lim,
    note: (lrc_estimated ? "LRC estimated as 6x FLA (no code letter entered - confirm against the nameplate). " : "")
      + (dipPct > lim + 1e-9 * Math.abs(lim) ? "Starting dip exceeds " + lim + "% - likely contactor dropout / failed start." : "Within the " + lim + "% starting-dip limit.")
      + " This is the starting dip, distinct from the steady-state voltage-drop tile.",
  };
}
export const motorVdStartingExample = { inputs: { source_voltage_V: 480, length_ft: 250, cmils: 250000, lrc_A: 180, phase: "three", k_const: 12.9, dip_limit_pct: 15 } };

function renderMotorVdStarting(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: impedance voltage-drop method V = k I L (R cos phi + X sin phi) at the locked-rotor power factor (IEEE 141 by name); motor locked-rotor current per NEC Article 430 code-letter tables (user-supplied, or 6x FLA estimate); contactor pickup/dropout commonly ~85% nominal per NEMA ICS 2, by name. The AHJ governs. Distinct from the steady-state voltage-drop tile. Free read-only at nfpa.org/freeaccess.";
  const v = makeNumber("Source voltage (V)", "mvds-v", { step: "any", min: "0" });
  const phase = makeSelect("Phase", "mvds-phase", [{ value: "three", label: "3-phase", selected: true }, { value: "single", label: "1-phase" }]);
  const len = makeNumber("One-way conductor length (ft)", "mvds-len", { step: "any", min: "0" });
  const cm = makeNumber("Conductor circular mils (cmils)", "mvds-cm", { step: "any", min: "0" });
  const lrc = makeNumber("Locked-rotor current (A)", "mvds-lrc", { step: "any", min: "0" });
  const k = makeSelect("Conductor material (K)", "mvds-k", [{ value: "12.9", label: "Copper (K=12.9)", selected: true }, { value: "21.2", label: "Aluminum (K=21.2)" }]);
  const limit = makeNumber("Dip limit (%)", "mvds-lim", { step: "any", min: "0" });
  const spf = makeNumber("Locked-rotor power factor (typ. 0.2-0.4)", "mvds-pf", { step: "any", min: "0", max: "1", value: "0.35" });
  const xr = makeNumber("Conductor reactance (ohm per 1,000 ft; ~0.05 in steel conduit)", "mvds-x", { step: "any", min: "0", value: "0.05" });
  for (const f of [v, phase, len, cm, lrc, k, limit, spf, xr]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    v.input.value = "480"; phase.select.value = "three"; len.input.value = "250";
    cm.input.value = "250000"; lrc.input.value = "180"; k.select.value = "12.9"; limit.input.value = "15"; update();
  });
  const oDrop = makeOutputLine(outputRegion, "Voltage drop during start", "mvds-out-drop");
  const oTerm = makeOutputLine(outputRegion, "Terminal voltage during start", "mvds-out-term");
  const oDip = makeOutputLine(outputRegion, "% dip / verdict", "mvds-out-dip");
  const oNote = makeOutputLine(outputRegion, "Note", "mvds-out-note");
  function readNum(input) { if (input.value === "") return 0; const n = Number(input.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeMotorVdStarting({
      source_voltage_V: readNum(v.input), length_ft: readNum(len.input), cmils: readNum(cm.input),
      lrc_A: readNum(lrc.input), phase: phase.select.value, k_const: Number(k.select.value), dip_limit_pct: readNum(limit.input),
      starting_pf: spf.input.value === "" ? 0.35 : Number(spf.input.value), reactance_ohm_per_kft: xr.input.value === "" ? 0.05 : Number(xr.input.value),
    }); stepsFor(outputRegion, inputRegion, ["source_voltage_V", "length_ft", "cmils", "lrc_A", "phase", "k_const", "dip_limit_pct", "starting_pf", "reactance_ohm_per_kft"], r);
    if (r.error) { oDrop.textContent = r.error; oTerm.textContent = ""; oDip.textContent = ""; oNote.textContent = ""; return; }
    oDrop.textContent = fmt(r.v_drop_V, 1) + " V";
    oTerm.textContent = fmt(r.v_terminal_V, 1) + " V";
    oDip.textContent = fmt(r.dip_pct, 2) + "% - " + (r.pass ? "PASS" : "FAIL");
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [v.input, phase.select, len.input, cm.input, lrc.input, k.select, limit.input, spf.input, xr.input]) f.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["motor-vd-starting"] = renderMotorVdStarting;

// =====================================================================
// spec-v172 - Group A: motor derating for voltage unbalance (NEMA MG-1).
// =====================================================================

// NEMA MG-1 derating curve: [unbalance %, derating factor], linearly
// interpolated between the published points. Above 5% the motor should
// not be operated.
const _MG1_DERATE = [[0, 1.00], [1, 0.98], [2, 0.95], [3, 0.88], [4, 0.82], [5, 0.75]];
function _mg1Derate(pct) {
  if (pct <= 0) return 1.0;
  if (pct >= 5) return 0.75;
  for (let i = 1; i < _MG1_DERATE.length; i++) {
    const [x0, y0] = _MG1_DERATE[i - 1];
    const [x1, y1] = _MG1_DERATE[i];
    if (pct <= x1) return y0 + (pct - x0) * (y1 - y0) / (x1 - x0);
  }
  return 0.75;
}

// dims: in { v_ab: M L^2 T^-3 I^-1, v_bc: M L^2 T^-3 I^-1, v_ca: M L^2 T^-3 I^-1 } out: { unbalance_pct: dimensionless, derate_factor: dimensionless, allowable_pct: dimensionless, max_dev: M L^2 T^-3 I^-1, v_avg: M L^2 T^-3 I^-1 }
export function computeMotorUnbalanceDerate({ v_ab = 0, v_bc = 0, v_ca = 0 } = {}) {
  const ab = Number(v_ab) || 0, bc = Number(v_bc) || 0, ca = Number(v_ca) || 0;
  if (!Number.isFinite(ab) || !Number.isFinite(bc) || !Number.isFinite(ca)) return { error: "Line voltages must be finite numbers." };
  if (!(ab > 0) || !(bc > 0) || !(ca > 0)) return { error: "All three line-to-line voltages must be positive (V)." };

  const v_avg = (ab + bc + ca) / 3;
  const max_dev = Math.max(Math.abs(ab - v_avg), Math.abs(bc - v_avg), Math.abs(ca - v_avg));
  const unbalance_pct = v_avg > 0 ? max_dev / v_avg * 100 : null;
  const derate_factor = _mg1Derate(unbalance_pct);
  const do_not_operate = unbalance_pct > 5;
  return {
    v_avg,
    max_dev,
    unbalance_pct: Number.isFinite(unbalance_pct) ? unbalance_pct : null,
    // Above 5% there is no derate to offer: the motor should not run at all.
    derate_factor: Number.isFinite(derate_factor) && !do_not_operate ? derate_factor : null,
    allowable_pct: Number.isFinite(derate_factor) && !do_not_operate ? derate_factor * 100 : null,
    do_not_operate,
    note: do_not_operate
      ? "Over 5% voltage unbalance: NEMA MG-1 says the motor SHOULD NOT BE OPERATED. Correct the unbalance source (loading, connections, the supply) before running."
      : "NEMA MG-1: unbalance = max deviation from the average / the average. The derating factor is read off the MG-1 curve (interpolated). Correct the unbalance source first; the manufacturer and MG-1 govern the final figure.",
  };
}
export const motorUnbalanceDerateExample = { inputs: { v_ab: 460, v_bc: 455, v_ca: 450 } };

function _v172renderMotorUnbalanceDerate(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NEMA MG-1 motor derating for voltage unbalance, by name - unbalance = max deviation from the average voltage divided by the average; the derate factor is read off the MG-1 curve (1% -> ~0.98, 5% -> ~0.75). Above 5% the motor should not be operated. The manufacturer and MG-1 govern.";
  const ab = makeNumber("Line voltage A-B (V)", "mu-ab", { step: "any", min: "0" });
  const bc = makeNumber("Line voltage B-C (V)", "mu-bc", { step: "any", min: "0" });
  const ca = makeNumber("Line voltage C-A (V)", "mu-ca", { step: "any", min: "0" });
  for (const f of [ab, bc, ca]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { ab.input.value = "460"; bc.input.value = "455"; ca.input.value = "450"; update(); });

  const oUb = makeOutputLine(outputRegion, "Voltage unbalance", "mu-out-ub");
  const oDerate = makeOutputLine(outputRegion, "MG-1 derating factor", "mu-out-derate");
  const oFlag = makeOutputLine(outputRegion, "Status", "mu-out-flag");
  const oNote = makeOutputLine(outputRegion, "Note", "mu-out-note");
  const update = debounce(() => {
    const r = computeMotorUnbalanceDerate({ v_ab: Number(ab.input.value) || 0, v_bc: Number(bc.input.value) || 0, v_ca: Number(ca.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["v_ab", "v_bc", "v_ca"], r);
    if (r.error) { oUb.textContent = r.error; oDerate.textContent = "-"; oFlag.textContent = "-"; oNote.textContent = ""; return; }
    oUb.textContent = fmt(r.unbalance_pct, 2) + "% (avg " + fmt(r.v_avg, 1) + " V, max dev " + fmt(r.max_dev, 1) + " V)";
    oDerate.textContent = r.derate_factor === null ? "none -- do not operate above 5% unbalance" : fmt(r.derate_factor, 3) + " (load to ~" + fmt(r.allowable_pct, 0) + "% of nameplate)";
    oFlag.textContent = r.do_not_operate ? "DO NOT OPERATE (over 5% unbalance)" : "Derate and run; correct the unbalance source";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [ab.input, bc.input, ca.input]) f.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["motor-unbalance-derate"] = _v172renderMotorUnbalanceDerate;

// =====================================================================
// spec-v183 - Group A: Electrical (1 tile)
// Transformer K-factor from a harmonic current spectrum (UL 1561 /
// IEEE C57.110), with the standard K-rating round-up.
// =====================================================================

// Standard UL 1561 K-ratings. K-1 is a general-purpose (linear-load)
// transformer; K-4 and up are the K-rated units.
const _K_RATINGS = [1, 4, 9, 13, 20, 30, 40];

// dims: in { i1: dimensionless, i3: dimensionless, i5: dimensionless, i7: dimensionless, i9: dimensionless, i11: dimensionless, i13: dimensionless } out: { k_factor: dimensionless, recommended_k_rating: dimensionless }
export function computeTransformerKFactor({ i1 = 1, i3 = 0, i5 = 0, i7 = 0, i9 = 0, i11 = 0, i13 = 0 } = {}) {
  const harmonics = [[1, i1], [3, i3], [5, i5], [7, i7], [9, i9], [11, i11], [13, i13]];
  for (const [, v] of harmonics) {
    if (!Number.isFinite(Number(v))) return { error: "Harmonic currents must be finite (per-unit of fundamental)." };
    if (Number(v) < 0) return { error: "Harmonic currents must be non-negative (per-unit)." };
  }
  if (!((Number(i1) || 0) > 0)) return { error: "Fundamental current (I1) must be positive (per-unit)." };
  let num = 0, den = 0;
  for (const [h, v] of harmonics) {
    const ih = Number(v) || 0;
    num += ih * ih * h * h;
    den += ih * ih;
  }
  const k_factor = num / den;
  // Past the largest standard rating there is none to recommend; it used to answer K-40 anyway.
  const recommended_k_rating = _K_RATINGS.find((r) => r >= k_factor - 1e-9 * Math.abs(k_factor)) ?? null;
  if (recommended_k_rating === null) return { error: "This spectrum's K-factor is " + k_factor.toFixed(1) + ", above the largest standard K-rated transformer (K-" + _K_RATINGS[_K_RATINGS.length - 1] + "). Filter the harmonics or derate a larger unit per IEEE C57.110." };
  return {
    k_factor,
    recommended_k_rating,
    note: "UL 1561 / IEEE C57.110: K-factor = sum(Ih^2 x h^2) / sum(Ih^2), with the harmonic currents entered as per-unit of the fundamental. Round up to the next standard K-rating (K-1 standard, then K-4 / K-9 / K-13 / K-20 / K-30 / K-40). A near-linear load (K close to 1) needs only the lowest K rating, K-4; only a pure sine (K exactly 1) stays at K-1. The measured spectrum and the manufacturer govern the final selection.",
  };
}
export const transformerKFactorExample = { inputs: { i1: 1.0, i3: 0.33, i5: 0.20, i7: 0.14, i9: 0.09, i11: 0.06, i13: 0.05 } };

function _v183renderTransformerKFactor(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: UL 1561 / IEEE C57.110 K-factor = sum(Ih^2 x h^2) / sum(Ih^2), harmonics in per-unit of the fundamental; round up to the next standard K-rating (K-1/K-4/K-9/K-13/K-20/K-30/K-40). The measured spectrum and the manufacturer govern.";
  const defs = { i1: "1.0", i3: "0.33", i5: "0.20", i7: "0.14", i9: "0.09", i11: "0.06", i13: "0.05" };
  const fields = {};
  for (const h of ["i1", "i3", "i5", "i7", "i9", "i11", "i13"]) {
    const f = makeNumber("Harmonic " + h.slice(1) + " (per-unit of fundamental)", "tkf-" + h, { step: "any", min: "0", value: defs[h] });
    f.input.value = defs[h];
    fields[h] = f;
    inputRegion.appendChild(f.wrap);
  }
  attachExampleButton(inputRegion, () => { for (const h in defs) fields[h].input.value = defs[h]; update(); });

  const oK = makeOutputLine(outputRegion, "K-factor", "tkf-out-k");
  const oRating = makeOutputLine(outputRegion, "Recommended K-rating", "tkf-out-rating");
  const oNote = makeOutputLine(outputRegion, "Note", "tkf-out-note");

  const update = debounce(() => {
    const r = computeTransformerKFactor({
      i1: Number(fields.i1.input.value) || 0, i3: Number(fields.i3.input.value) || 0,
      i5: Number(fields.i5.input.value) || 0, i7: Number(fields.i7.input.value) || 0,
      i9: Number(fields.i9.input.value) || 0, i11: Number(fields.i11.input.value) || 0,
      i13: Number(fields.i13.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["i1", "i3", "i5", "i7", "i9", "i11", "i13"], r);
    if (r.error) { oK.textContent = r.error; oRating.textContent = "-"; oNote.textContent = ""; return; }
    oK.textContent = fmt(r.k_factor, 2);
    oRating.textContent = r.recommended_k_rating === 1 ? "K-1 (standard transformer)" : "K-" + r.recommended_k_rating;
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const h in fields) fields[h].input.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["transformer-k-factor"] = _v183renderTransformerKFactor;
// Loop-built boxes the static schema extractor cannot read; written out here
// to match the makeNumber calls above (each harmonic at least 0).
_v183renderTransformerKFactor.schema = {
  inputs: [
    { key: "i1", label: "Fundamental current", kind: "number", options: null, default: 1, attrs: { step: "any", min: "0" } },
    { key: "i3", label: "3rd harmonic", kind: "number", options: null, default: null, attrs: { step: "any", min: "0" } },
    { key: "i5", label: "5th harmonic", kind: "number", options: null, default: null, attrs: { step: "any", min: "0" } },
    { key: "i7", label: "7th harmonic", kind: "number", options: null, default: null, attrs: { step: "any", min: "0" } },
    { key: "i9", label: "9th harmonic", kind: "number", options: null, default: null, attrs: { step: "any", min: "0" } },
    { key: "i11", label: "11th harmonic", kind: "number", options: null, default: null, attrs: { step: "any", min: "0" } },
    { key: "i13", label: "13th harmonic", kind: "number", options: null, default: null, attrs: { step: "any", min: "0" } },
  ],
  outputs: [
    { key: "k_factor", label: "K-factor", unit: null, format: (r) => fmt(r.k_factor, 2) },
    { key: "recommended_k_rating", label: "Recommended K-rating", unit: null, format: (r) => (r.recommended_k_rating === 1 ? "K-1 (standard transformer)" : "K-" + r.recommended_k_rating) },
    { key: "note", label: "Note", unit: null, format: (r) => r.note },
  ],
  citation: "Citation: UL 1561 / IEEE C57.110 K-factor = sum(Ih^2 x h^2) / sum(Ih^2), harmonics in per-unit of the fundamental; round up to the next standard K-rating (K-1/K-4/K-9/K-13/K-20/K-30/K-40). The measured spectrum and the manufacturer govern.",
};

// =====================================================================
// spec-v184 - Group A: Electrical (1 tile)
// Maximum capacitor kVAR at motor terminals before self-excitation
// (NEMA MG-1 / IEEE 18 magnetizing-kVAR limit).
// =====================================================================

// dims: in { v_ll: M L^2 T^-3 I^-1, i_noload_a: I, safety_factor: dimensionless } out: { magnetizing_kvar: dimensionless, max_capacitor_kvar: dimensionless }
export function computeMotorCapacitorMax({ v_ll = 0, i_noload_a = 0, safety_factor = 0.90 } = {}) {
  const v = Number(v_ll) || 0, i = Number(i_noload_a) || 0, sf = Number(safety_factor);
  if (!Number.isFinite(v) || !Number.isFinite(i) || !Number.isFinite(sf)) return { error: "Voltage, current, and safety factor must be finite numbers." };
  if (!(v > 0)) return { error: "Motor line-to-line voltage must be positive (V)." };
  if (i < 0) return { error: "No-load current must be non-negative (A)." };
  if (!(sf > 0)) return { error: "Safety factor must be positive." };
  if (sf > 1) return { error: "The safety factor is a fraction of the magnetizing kVAR and cannot exceed 1 (0.90, not 90)." };
  const magnetizing_kvar = Math.sqrt(3) * v * i / 1000;
  const max_capacitor_kvar = sf * magnetizing_kvar;
  return {
    magnetizing_kvar,
    max_capacitor_kvar,
    note: "NEMA MG-1 / IEEE 18: a capacitor switched with a motor must not exceed the motor's magnetizing (no-load) kVAR, or the motor can self-excite into a damaging overvoltage when it coasts down. magnetizing_kvar = sqrt(3) x V x I_no-load / 1000; the maximum terminal capacitor is the safety factor (default 0.90) times that. The manufacturer's maximum-kVAR table by HP and speed governs the final selection; pair with pf-correction for the target-PF size and keep the smaller value.",
  };
}
export const motorCapacitorMaxExample = { inputs: { v_ll: 480, i_noload_a: 8, safety_factor: 0.90 } };

function _v184renderMotorCapacitorMax(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NEMA MG-1 / IEEE 18 - a motor-terminal capacitor must stay below the magnetizing (no-load) kVAR = sqrt(3) x V x I_no-load / 1000, with a safety margin (default 0.90), to avoid self-excitation overvoltage. The manufacturer's max-kVAR table governs.";
  const v = makeNumber("Motor line-to-line voltage (V)", "mcm-v", { step: "any", min: "0" });
  const i = makeNumber("No-load (magnetizing) current (A)", "mcm-i", { step: "any", min: "0" });
  const sf = makeNumber("Safety factor (default 0.90)", "mcm-sf", { step: "any", min: "0", value: "0.90" });
  for (const f of [v, i, sf]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { v.input.value = "480"; i.input.value = "8"; sf.input.value = "0.90"; update(); });

  const oMag = makeOutputLine(outputRegion, "Magnetizing kVAR", "mcm-out-mag");
  const oMax = makeOutputLine(outputRegion, "Max terminal capacitor kVAR", "mcm-out-max");
  const oNote = makeOutputLine(outputRegion, "Note", "mcm-out-note");

  const update = debounce(() => {
    const r = computeMotorCapacitorMax({ v_ll: Number(v.input.value) || 0, i_noload_a: Number(i.input.value) || 0, safety_factor: sf.input.value === "" ? undefined : Number(sf.input.value) }); stepsFor(outputRegion, inputRegion, ["v_ll", "i_noload_a", "safety_factor"], r);
    if (r.error) { oMag.textContent = r.error; oMax.textContent = "-"; oNote.textContent = ""; return; }
    oMag.textContent = fmt(r.magnetizing_kvar, 2) + " kVAR";
    oMax.textContent = fmt(r.max_capacitor_kvar, 2) + " kVAR";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [v, i, sf]) f.input.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["motor-capacitor-max"] = _v184renderMotorCapacitorMax;

// ===================== spec-v523: harmonic parallel-resonance order =====================
// dims: in { short_circuit_mva: M L^2 T^-3, cap_bank_mvar: M L^2 T^-3 } out: { h_resonant: dimensionless, near_harmonic: dimensionless }
export function computeHarmonicResonance({ short_circuit_mva = 0, cap_bank_mvar = 0 } = {}) {
  const sc = Number(short_circuit_mva);
  const cap = Number(cap_bank_mvar);
  if (!Number.isFinite(sc) || !Number.isFinite(cap)) return { error: "All numeric inputs must be finite numbers." };
  if (!(sc > 0)) return { error: "Short-circuit MVA must be positive." };
  if (!(cap > 0)) return { error: "Capacitor bank MVAR must be positive." };
  const h_resonant = Math.sqrt(sc / cap);
  let near_harmonic = null, best = 0.5 + 1e-9;
  for (const h of [5, 7, 11, 13]) {
    const d = Math.abs(h_resonant - h);
    if (d <= 0.5 + 1e-9 && d < best) { best = d; near_harmonic = h; }
  }
  if (!Number.isFinite(h_resonant)) return { error: "Resonance math is not a finite value." };
  return {
    h_resonant, near_harmonic,
    note: "Parallel-resonance order of a power-factor capacitor bank: on a bus feeding nonlinear loads, the PF capacitors and the system source inductance form a parallel LC circuit whose resonant order is h = sqrt(MVA_sc / MVAR_cap). If that order lands on a harmonic the loads produce -- the 5th, 7th, 11th, or 13th -- the resonance AMPLIFIES it into damaging overvoltage and current that blow the caps or overheat transformers. The counterintuitive catch: a BIGGER capacitor bank lowers the resonant order toward the strong low-order harmonics, so upsizing for power factor can walk the resonance right onto a dominant harmonic. This estimate uses the bus short-circuit level and the bank rating and ignores load and resistive damping; a detuning reactor (making it a filter) or a harmonic study is the fix. A screening aid, not a harmonic study.",
  };
}
export const harmonicResonanceExample = { inputs: { short_circuit_mva: 200, cap_bank_mvar: 1.2 } };
function _v523renderHarmonicResonance(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: parallel-resonance order of a PF capacitor bank (IEEE 519 / IEEE 1531 harmonic filter and resonance guidance): h_resonant = sqrt(MVA_sc / MVAR_cap); flagged when within 0.5 of the 5th/7th/11th/13th. A bigger bank lowers the order toward the strong low harmonics. A screening aid; a harmonic study governs.";
  const sc = makeNumber("Short-circuit power at the bus (MVA)", "hr-sc", { step: "any", min: "0" });
  const cap = makeNumber("Power-factor capacitor bank (MVAR)", "hr-cap", { step: "any", min: "0" });
  for (const f of [sc, cap]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { sc.input.value = "200"; cap.input.value = "1.2"; update(); });
  const oH = makeOutputLine(outputRegion, "Resonant order", "hr-out-h");
  const oNear = makeOutputLine(outputRegion, "Near a common harmonic?", "hr-out-near");
  const oNote = makeOutputLine(outputRegion, "Note", "hr-out-n");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeHarmonicResonance({ short_circuit_mva: readNum(sc.input), cap_bank_mvar: readNum(cap.input) }); stepsFor(outputRegion, inputRegion, ["short_circuit_mva", "cap_bank_mvar"], r);
    if (r.error) { oH.textContent = r.error; oNear.textContent = "-"; oNote.textContent = ""; return; }
    oH.textContent = fmt(r.h_resonant, 2) + "th order";
    oNear.textContent = r.near_harmonic === null ? "no (not within 0.5 of the 5/7/11/13th)" : "YES -- near the " + r.near_harmonic + "th harmonic, RESONANCE RISK";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [sc, cap]) f.input.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["harmonic-resonance"] = _v523renderHarmonicResonance;

// capacitor-bank-for-resonance-order: inverse of harmonic-resonance. The forward
// tile gives the parallel-resonance order from a bank size; keeping that order at
// or above a target (away from the low harmonics) is the inverse. Since a bigger
// bank LOWERS the order, h = sqrt(MVA_sc / MVAR_cap) solved for the bank gives the
// MAXIMUM bank: MVAR_cap = MVA_sc / h_target^2.
// dims: in { short_circuit_mva: M L^2 T^-3, target_resonant_order: dimensionless } out: { max_cap_bank_mvar: M L^2 T^-3 }
export function computeCapacitorBankForResonanceOrder({ short_circuit_mva = 0, target_resonant_order = 4.7 } = {}) {
  const sc = Number(short_circuit_mva);
  const h = Number(target_resonant_order);
  if (!Number.isFinite(sc) || !Number.isFinite(h)) return { error: "All numeric inputs must be finite numbers." };
  if (!(sc > 0)) return { error: "Short-circuit MVA must be positive." };
  if (!(h > 0)) return { error: "Target resonant order must be positive." };
  const max_cap_bank_mvar = sc / (h * h);
  return {
    max_cap_bank_mvar,
    note: "The harmonic parallel-resonance relation h = sqrt(MVA_sc / MVAR_cap) solved for the bank: the power-factor capacitor bank that puts the resonance exactly AT the target order. A bigger bank lowers the resonant order and a smaller one raises it, so which side is safe depends on the target: to keep the resonance BELOW a harmonic (a target of about 4.7 to sit under the 5th) the bank must be AT LEAST this large, and a smaller bank drifts up onto the 5th; to keep it ABOVE a harmonic (a target of about 5.5 or 7.5) the bank must be NO LARGER than this. Split the correction into smaller banks, add a detuning reactor (making it a filter), or run a harmonic study if power factor needs more than this. This uses the bus short-circuit level and ignores load and resistive damping. A screening aid, not a harmonic study.",
  };
}
export const capacitorBankForResonanceOrderExample = { inputs: { short_circuit_mva: 200, target_resonant_order: 4.7 } };
function _v717renderCapacitorBankForResonanceOrder(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: parallel-resonance order of a PF capacitor bank (IEEE 519 / IEEE 1531) solved for the bank: MVAR_cap = MVA_sc / h_target^2, the bank that puts the resonance at the target order (a bigger bank lowers the order, a smaller one raises it; below a harmonic this is a minimum size, above one a maximum). A screening aid; a harmonic study governs.";
  const sc = makeNumber("Short-circuit power at the capacitor bus, utility + transformer combined (MVA)", "cbr-sc", { step: "any", min: "0" });
  const h = makeNumber("Target resonant order (e.g. 4.7 to sit just below the 5th)", "cbr-h", { step: "any", min: "0" });
  for (const f of [sc, h]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { sc.input.value = "200"; h.input.value = "4.7"; update(); });
  const oM = makeOutputLine(outputRegion, "Capacitor bank that resonates at the target", "cbr-out-m");
  const oNote = makeOutputLine(outputRegion, "Note", "cbr-out-n");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeCapacitorBankForResonanceOrder({ short_circuit_mva: readNum(sc.input), target_resonant_order: readNum(h.input) }); stepsFor(outputRegion, inputRegion, ["short_circuit_mva", "target_resonant_order"], r);
    if (r.error) { oM.textContent = r.error; oNote.textContent = ""; return; }
    oM.textContent = fmt(r.max_cap_bank_mvar, 3) + " MVAR";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [sc, h]) f.input.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["capacitor-bank-for-resonance-order"] = _v717renderCapacitorBankForResonanceOrder;

// ===================== spec-v524: total demand distortion limit check (IEEE 519-2022) =====================
// dims: in { isc_a: I, il_a: I, measured_tdd_pct: dimensionless } out: { ratio: dimensionless, limit_pct: dimensionless, pass: dimensionless }
export function computeTddIeee519({ isc_a = 0, il_a = 0, measured_tdd_pct = null } = {}) {
  const isc = Number(isc_a);
  const il = Number(il_a);
  // No measurement entered is no verdict; a blank used to be 0% and read "compliant".
  const has_measurement = measured_tdd_pct !== null && measured_tdd_pct !== "";
  const tdd = has_measurement ? Number(measured_tdd_pct) : 0;
  if (!Number.isFinite(isc) || !Number.isFinite(il) || !Number.isFinite(tdd)) return { error: "All numeric inputs must be finite numbers." };
  if (!(isc > 0)) return { error: "Short-circuit current must be positive (A)." };
  if (!(il > 0)) return { error: "Maximum demand current must be positive (A)." };
  if (tdd < 0) return { error: "Measured TDD cannot be negative (%)." };
  const ratio = isc / il;
  const limit_pct = ratio < 20 ? 5.0 : ratio < 50 ? 8.0 : ratio < 100 ? 12.0 : ratio <= 1000 ? 15.0 : 20.0;
  const pass = has_measurement ? tdd <= limit_pct + 1e-9 * Math.abs(limit_pct) : null;
  if (![ratio, limit_pct].every(Number.isFinite)) return { error: "TDD-limit math is not a finite value." };
  return {
    ratio, limit_pct, pass,
    note: "IEEE 519-2022 Table 2 current-distortion limits (TDD at the point of common coupling). The limit is on total demand distortion -- harmonic current as a percent of the maximum DEMAND load, not THD (percent of the instantaneous fundamental) and not a flat 5%. The limit LOOSENS as the short-circuit ratio Isc/IL rises, because a stiffer supply absorbs more harmonic current: ratio < 20 -> 5%, 20-50 -> 8%, 50-100 -> 12%, 100-1000 -> 15%, > 1000 -> 20%. Individual-harmonic and even-harmonic sub-limits also apply (under IEEE 519-2022, evens through h = 6 are limited to 50% of the odd limit and evens above 6 take the odd limits; the 2014 edition capped all evens at 25%) and are not checked here. The pass/fail is TDD <= limit. A screening aid, not a compliance report; the utility agreement and a measurement study govern.",
  };
}
export const tddIeee519Example = { inputs: { isc_a: 10000, il_a: 400, measured_tdd_pct: 6 } };
function _v524renderTddIeee519(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IEEE 519-2022 Table 2 current-distortion limits (TDD at the PCC): ratio = Isc/IL; limit = 5% (ratio < 20) / 8% (20-50) / 12% (50-100) / 15% (100-1000) / 20% (> 1000); pass if measured TDD <= limit. The limit is on total demand distortion, not THD, and loosens with a stiffer supply. A screening aid; the utility agreement and a measurement study govern.";
  const isc = makeNumber("Short-circuit current at the PCC (A)", "tdd-isc", { step: "any", min: "0" });
  const il = makeNumber("Maximum demand load current (A)", "tdd-il", { step: "any", min: "0" });
  const tdd = makeNumber("Measured TDD (%)", "tdd-tdd", { step: "any", min: "0" });
  for (const f of [isc, il, tdd]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { isc.input.value = "10000"; il.input.value = "400"; tdd.input.value = "6"; update(); });
  const oRatio = makeOutputLine(outputRegion, "Short-circuit ratio Isc/IL", "tdd-out-ratio");
  const oLimit = makeOutputLine(outputRegion, "Applicable TDD limit", "tdd-out-limit");
  const oPass = makeOutputLine(outputRegion, "Compliant?", "tdd-out-pass");
  const oNote = makeOutputLine(outputRegion, "Note", "tdd-out-n");
  function readNum(x) { if (x.value === "") return 0; const n = Number(x.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeTddIeee519({ isc_a: readNum(isc.input), il_a: readNum(il.input), measured_tdd_pct: tdd.input.value === "" ? null : readNum(tdd.input) }); stepsFor(outputRegion, inputRegion, ["isc_a", "il_a", "measured_tdd_pct"], r);
    if (r.error) { oRatio.textContent = r.error; oLimit.textContent = "-"; oPass.textContent = "-"; oNote.textContent = ""; return; }
    oRatio.textContent = fmt(r.ratio, 0);
    oLimit.textContent = fmt(r.limit_pct, 1) + "%";
    oPass.textContent = r.pass === null ? "enter the measured TDD for a verdict" : r.pass ? "yes (TDD within the limit)" : "NO -- exceeds the IEEE 519 limit at this stiffness";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [isc, il, tdd]) f.input.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["tdd-ieee-519"] = _v524renderTddIeee519;

// --- spec-v955: Series RLC reactance, impedance, and resonant frequency (`rlc-reactance-resonance`) ---
// dims: in { frequency_hz: T^-1, resistance_ohm: M L^2 T^-3 I^-2, inductance_h: M L^2 T^-2 I^-2, capacitance_uf: M^-1 L^-2 T^4 I^2 } out: { inductive_reactance_ohm: M L^2 T^-3 I^-2, capacitive_reactance_ohm: M L^2 T^-3 I^-2, impedance_ohm: M L^2 T^-3 I^-2, resonant_frequency_hz: T^-1, power_factor: dimensionless, net_reactance_ohm: M L^2 T^-3 I^-2 }
export function computeRlcReactanceResonance({ frequency_hz = 60, resistance_ohm = 10, inductance_h = 0.05, capacitance_uf = 50 } = {}) {
  for (const v of [frequency_hz, resistance_ohm, inductance_h, capacitance_uf]) {
    if (typeof v === "number" && !Number.isFinite(v)) return { error: "All numeric inputs must be finite numbers." };
  }
  if (!(frequency_hz > 0)) return { error: "Frequency must be positive (Hz)." };
  if (!(resistance_ohm >= 0)) return { error: "Resistance cannot be negative (ohms)." };
  if (!(inductance_h > 0)) return { error: "Inductance must be positive (H)." };
  if (!(capacitance_uf > 0)) return { error: "Capacitance must be positive (uF)." };
  const w = 2 * Math.PI * frequency_hz;
  const c_farad = capacitance_uf * 1e-6;
  const inductive_reactance_ohm = w * inductance_h;
  const capacitive_reactance_ohm = 1 / (w * c_farad);
  const net_reactance_ohm = inductive_reactance_ohm - capacitive_reactance_ohm;
  const impedance_ohm = Math.sqrt(resistance_ohm * resistance_ohm + net_reactance_ohm * net_reactance_ohm);
  const resonant_frequency_hz = 1 / (2 * Math.PI * Math.sqrt(inductance_h * c_farad));
  const power_factor = impedance_ohm > 0 ? resistance_ohm / impedance_ohm : 1;
  const character = Math.abs(net_reactance_ohm) < 1e-9 ? "resonant (XL = XC)" : (net_reactance_ohm > 1e-9 ? "inductive (lagging)" : "capacitive (leading)");
  if (![inductive_reactance_ohm, capacitive_reactance_ohm, impedance_ohm, resonant_frequency_hz, power_factor].every(Number.isFinite)) {
    return { error: "RLC math is not a finite value." };
  }
  return {
    inductive_reactance_ohm,
    capacitive_reactance_ohm,
    net_reactance_ohm,
    impedance_ohm,
    resonant_frequency_hz,
    power_factor,
    character,
    note: "The reactances, total impedance, and resonant frequency of a series R-L-C branch, the base AC-circuit relations behind filter, coil, and cable-reactance work: inductive reactance XL = 2 pi f L rises with frequency, capacitive reactance XC = 1/(2 pi f C) falls with it, the series impedance is Z = sqrt(R^2 + (XL - XC)^2), and the power factor is R/Z. At 60 Hz a 10 ohm / 0.05 H / 50 uF branch has XL = 18.85 ohm, XC = 53.05 ohm, so the net reactance is capacitive (leading) and Z = 35.6 ohm at a 0.28 power factor. The branch is at RESONANCE where XL = XC, at the resonant frequency f0 = 1/(2 pi sqrt(L C)) -- 100.7 Hz here -- where the reactances cancel, the impedance collapses to just R, and the current peaks; that is the frequency a passive filter is tuned to and the one a cap bank must be kept away from. Single-frequency, linear, lumped-element series R-L-C at steady state; a real cable or coil has distributed and frequency-dependent parameters, and a harmonic or transient analysis governs a power-system resonance study.",
  };
}

export const rlcReactanceResonanceExample = { inputs: { frequency_hz: 60, resistance_ohm: 10, inductance_h: 0.05, capacitance_uf: 50 } };

function _v955renderRlcReactanceResonance(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: series R-L-C reactance / impedance / resonance relations, by name. XL = 2 pi f L; XC = 1/(2 pi f C); Z = sqrt(R^2 + (XL - XC)^2); PF = R/Z; resonant f0 = 1/(2 pi sqrt(L C)). Single-frequency lumped-element steady state; a harmonic/transient study governs a power-system resonance.";
  const fr = makeNumber("Frequency (Hz)", "rlc-fr", { step: "any", min: "0" });
  const rr = makeNumber("Resistance R (ohms)", "rlc-rr", { step: "any", min: "0" });
  const ll = makeNumber("Inductance L (H)", "rlc-ll", { step: "any", min: "0" });
  const cc = makeNumber("Capacitance C (uF)", "rlc-cc", { step: "any", min: "0" });
  for (const f of [fr, rr, ll, cc]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { fr.input.value = "60"; rr.input.value = "10"; ll.input.value = "0.05"; cc.input.value = "50"; update(); });
  const oX = makeOutputLine(outputRegion, "XL / XC", "rlc-out-x");
  const oZ = makeOutputLine(outputRegion, "Impedance Z / PF", "rlc-out-z");
  const oF = makeOutputLine(outputRegion, "Resonant frequency", "rlc-out-f");
  const update = debounce(() => {
    const r = computeRlcReactanceResonance({
      frequency_hz: fr.input.value === "" ? 60 : Number(fr.input.value), resistance_ohm: rr.input.value === "" ? 10 : Number(rr.input.value),
      inductance_h: ll.input.value === "" ? 0.05 : Number(ll.input.value), capacitance_uf: cc.input.value === "" ? 50 : Number(cc.input.value),
    }); stepsFor(outputRegion, inputRegion, ["frequency_hz", "resistance_ohm", "inductance_h", "capacitance_uf"], r);
    if (r.error) { oX.textContent = r.error; oZ.textContent = "-"; oF.textContent = "-"; return; }
    oX.textContent = fmt(r.inductive_reactance_ohm, 2) + " / " + fmt(r.capacitive_reactance_ohm, 2) + " ohm (" + r.character + ")";
    oZ.textContent = fmt(r.impedance_ohm, 2) + " ohm, PF " + fmt(r.power_factor, 3);
    oF.textContent = fmt(r.resonant_frequency_hz, 2) + " Hz";
  }, DEBOUNCE_MS);
  for (const f of [fr, rr, ll, cc]) f.input.addEventListener("input", update);
}
POWERQUALITY_RENDERERS["rlc-reactance-resonance"] = _v955renderRlcReactanceResonance;
