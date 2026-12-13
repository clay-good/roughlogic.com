// =====================================================================
// calc-fab.js - Pipe & conduit fabrication bench (Groups G + A).
//
// Originally split out of calc-cross.js (which had reached its gzip cap)
// per the standing module-size remediation, this module holds the
// fabrication tiles that bend and fit a pipe or conduit run: the spec-v26
// pipefitter's bench (fitting take-out, multi-piece miter, wraparound
// template, flange bolt-up torque) and the spec-v39 conduit-bending suite
// relocated from calc-electrical.js (conduit-offset, conduit-saddle,
// conduit-90-stub). The pipe/flange tiles are Group G; the conduit tiles
// keep group: "A" (electrical) -- a tile's group letter is independent of
// its module (the spec-v28 / v36 / v39 precedent).
//
// spec-v56 split this module: when calc-fab reached 96% of its gzip cap
// after the layout family grew (bolt-circle, sine-bar, thread-pitch,
// circular-arc, circle-from-3-points, polygon-miter, decimal-to-fraction,
// center-of-gravity-2point), those eight layout / shop-geometry tiles
// moved to the new calc-layout.js, the same per-tile-split remediation
// spec-v36 / v39 applied to calc-cross / calc-electrical. Nothing about
// any tile's behavior changed; only the on-disk module layout did.
//
// Pure exported compute functions plus their renderers and the
// FAB_RENDERERS map, mirroring every other calc-*.js module.
// =====================================================================

import { aFig,
  DEBOUNCE_MS, debounce, makeNumber, makeSelect, makeTextarea,
  makeOutputLine, attachExampleButton, fmt,
  makeStepsPanel,
  stepsFor,
} from "./ui-fields.js";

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

export const FAB_RENDERERS = {};

// =====================================================================
// spec-v26 Part III - Group G: the pipefitter's bench (4 tiles)
// Fitting take-out cut length, multi-piece miter, wraparound template
// ordinates, and flange bolt-up torque. Author-original first-principles
// trig; take-out / K-factor / target preload are product-/spec-specific
// and user-supplied. Cross-links rolling-offset, conduit-offset,
// pipe-expansion-loop.
// =====================================================================

// dims: in { reference: dimensionless, dimension_in: L, takeout_a_in: L, takeout_b_in: L, makeup_a_in: L, makeup_b_in: L, weld_gap_a_in: L, weld_gap_b_in: L } out: { cut_length_in: L, dimension_in: L, makeup_total_in: L, takeout_total_in: L, weld_gap_total_in: L }
export function computePipeFittingTakeout({ reference = "center-to-center", dimension_in = 0, takeout_a_in = 0, takeout_b_in = 0, makeup_a_in = 0, makeup_b_in = 0, weld_gap_a_in = 0, weld_gap_b_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const dim = Number(dimension_in);
  const toA = Number(takeout_a_in) || 0, toB = Number(takeout_b_in) || 0;
  const muA = Number(makeup_a_in) || 0, muB = Number(makeup_b_in) || 0;
  const gapA = Number(weld_gap_a_in) || 0, gapB = Number(weld_gap_b_in) || 0;
  if (!(dim > 0)) return { error: "Run dimension must be positive (in)." };
  if (toA < 0 || toB < 0 || muA < 0 || muB < 0 || gapA < 0 || gapB < 0) return { error: "Take-out, make-up and weld gap must be non-negative." };
  const isFaceToFace = String(reference) === "face-to-face";
  // Center-to-center subtracts the fitting take-outs and adds back thread
  // make-up; a butt-weld root gap at each end is subtracted. Face-to-face
  // already lands on the fitting faces, so only make-up and weld gap apply
  // (no take-out subtraction).
  const takeout_total = isFaceToFace ? 0 : (toA + toB);
  const makeup_total = muA + muB;
  const weld_gap_total = gapA + gapB;
  const cut_length_in = dim - takeout_total + makeup_total - weld_gap_total;
  const notes = [];
  if (cut_length_in <= 0) notes.push("Computed cut length is " + fmt(cut_length_in, 3) + " in: the fittings consume the whole run - impractical, verify the dimension and take-outs.");
  if (!isFaceToFace && (muA > toA || muB > toB)) notes.push("Thread make-up exceeds the take-out at an end (over-engagement): verify the fitting and engagement.");
  notes.push("Reference is " + reference + ". Take-out and thread make-up are product-/schedule-specific and user-supplied; confirm against your fittings and the spool drawing.");
  return { reference: String(reference), dimension_in: dim, takeout_total_in: takeout_total, makeup_total_in: makeup_total, weld_gap_total_in: weld_gap_total, cut_length_in, impractical: cut_length_in <= 0, notes };
}

export const pipeFittingTakeoutExample = { inputs: { reference: "center-to-center", dimension_in: 24, takeout_a_in: 1.5, takeout_b_in: 1.5, makeup_a_in: 0.5, makeup_b_in: 0.5 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function _v26renderPipeFittingTakeout(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Fitting take-out / make-up cut-length layout as taught in NCCER Pipefitting and the standard fitter's references, by name; first-principles. Fitting take-out and thread make-up are product- and schedule-specific and user-supplied; confirm against your fittings and the spool drawing. Cross-links rolling-offset and conduit-offset.";
  const ref = makeSelect("Reference dimension", "pft-ref", [
    { value: "center-to-center", label: "Center-to-center", selected: true },
    { value: "face-to-face", label: "Face-to-face" },
  ]);
  const dim = makeNumber("Run dimension (in)", "pft-dim", { step: "any", min: "0" });
  const toA = makeNumber("Take-out end A (in)", "pft-toa", { step: "any", min: "0" });
  const toB = makeNumber("Take-out end B (in)", "pft-tob", { step: "any", min: "0" });
  const muA = makeNumber("Thread make-up end A (in)", "pft-mua", { step: "any", min: "0" });
  const muB = makeNumber("Thread make-up end B (in)", "pft-mub", { step: "any", min: "0" });
  const gapA = makeNumber("Weld root gap end A (in)", "pft-gapa", { step: "any", min: "0" });
  const gapB = makeNumber("Weld root gap end B (in)", "pft-gapb", { step: "any", min: "0" });
  gapA.input.value = "0";
  gapB.input.value = "0";
  for (const f of [ref, dim, toA, toB, muA, muB, gapA, gapB]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { ref.select.value = "center-to-center"; dim.input.value = "24"; toA.input.value = "1.5"; toB.input.value = "1.5"; muA.input.value = "0.5"; muB.input.value = "0.5"; gapA.input.value = "0"; gapB.input.value = "0"; update(); });

  const oCut = makeOutputLine(outputRegion, "Cut length (in)", "pft-out-cut");
  const oTerms = makeOutputLine(outputRegion, "Deductions", "pft-out-terms");
  const oNote = makeOutputLine(outputRegion, "Notes", "pft-out-note");

  const update = debounce(() => {
    const r = computePipeFittingTakeout({
      reference: ref.select.value,
      dimension_in: Number(dim.input.value) || 0,
      takeout_a_in: Number(toA.input.value) || 0,
      takeout_b_in: Number(toB.input.value) || 0,
      makeup_a_in: Number(muA.input.value) || 0,
      makeup_b_in: Number(muB.input.value) || 0,
      weld_gap_a_in: Number(gapA.input.value) || 0,
      weld_gap_b_in: Number(gapB.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["reference", "dimension_in", "takeout_a_in", "takeout_b_in", "makeup_a_in", "makeup_b_in", "weld_gap_a_in", "weld_gap_b_in"], r);
    if (r.error) { oCut.textContent = r.error; oTerms.textContent = "-"; oNote.textContent = ""; return; }
    oCut.textContent = fmt(r.cut_length_in, 3) + " in" + (r.impractical ? " (impractical)" : "");
    oTerms.textContent = "dim " + fmt(r.dimension_in, 2) + " - take-out " + fmt(r.takeout_total_in, 2) + " + make-up " + fmt(r.makeup_total_in, 2) + " - weld gap " + fmt(r.weld_gap_total_in, 3) + " in";
    oNote.textContent = r.notes.join(" ");
  }, DEBOUNCE_MS);
  for (const f of [dim.input, toA.input, toB.input, muA.input, muB.input, gapA.input, gapB.input]) f.addEventListener("input", update);
  ref.select.addEventListener("change", update);
}
FAB_RENDERERS["pipe-fitting-takeout"] = _v26renderPipeFittingTakeout;

// dims: in { total_angle_deg: dimensionless, pieces: dimensionless, outside_diameter_in: L, centerline_radius_in: L } out: { miter_angle_deg: dimensionless, cutback_in: L, gore_centerline_in: L, gore_turn_deg: dimensionless, pieces: dimensionless, total_angle_deg: dimensionless, n_welds: dimensionless }
export function computePipeMiterCut({ total_angle_deg = 90, pieces = 2, outside_diameter_in = 0, centerline_radius_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const A = Number(total_angle_deg);
  const n = Number(pieces);
  const OD = Number(outside_diameter_in);
  if (!Number.isInteger(n) || n < 2) return { error: "Pieces must be an integer of 2 or more." };
  if (!(A > 0) || !(A < 180)) return { error: "Total turn angle must be above 0 and below 180 degrees." };
  if (!(OD > 0)) return { error: "Outside diameter must be positive (in)." };
  const cuts = n - 1;
  const miter_angle_deg = A / (2 * cuts);
  const notes = [];
  if (miter_angle_deg >= 90) { notes.push("Miter angle reaches 90 degrees (degenerate flat cut): cutback is unbounded."); return { total_angle_deg: A, pieces: n, n_welds: cuts, miter_angle_deg, cutback_in: null, degenerate: true, notes }; }
  const cutback_in = OD * Math.tan(miter_angle_deg * Math.PI / 180);
  const R = Number(centerline_radius_in) || 0;
  // Centerline length of a full intermediate gore; end pieces are half this.
  const gore_centerline_in = R > 0 ? 2 * R * Math.tan(A / (2 * cuts) * Math.PI / 180) : null;
  // spec-v1680 gored-elbow-angles was CUT here rather than built: the turn per
  // joint, the cut angle and the end-half-gore rule are all above. What it had
  // that this did not is the THROAT and HEEL -- the short and long sides each
  // gore is actually cut to -- and the developed material for the whole
  // elbow. Leaving the centerline radius at zero leaves the answer unchanged.
  const gore_turn_deg = A / cuts;
  const gore_turn_rad = gore_turn_deg * Math.PI / 180;
  // A gore is a STRAIGHT piece cut at the miter angle on both ends, so its sides are tangent
  // lengths, 2 (R +/- OD/2) tan(theta), not arcs. Until 2026-10-11 these were arc lengths, which
  // are about 5% short at 22.5 deg and do not differ by the 2 OD tan(theta) the two cuts require.
  const _tanT = Math.tan(miter_angle_deg * Math.PI / 180);
  const heel_length_in = R > 0 ? 2 * (R + OD / 2) * _tanT : null;
  const throat_length_in = R > 0 ? Math.max(0, 2 * (R - OD / 2) * _tanT) : null;
  const end_gore_centerline_in = gore_centerline_in === null ? null : gore_centerline_in / 2;
  const end_gore_heel_in = heel_length_in === null ? null : heel_length_in / 2;
  const end_gore_throat_in = throat_length_in === null ? null : throat_length_in / 2;
  // The whole elbow measured along its centerline arc, which is what has to
  // come off the stock.
  const developed_centerline_in = R > 0 ? cuts * gore_centerline_in : null;
  const developed_heel_in = R > 0 ? cuts * heel_length_in : null;
  notes.push(cuts + " cut(s)/weld(s); cut angle " + fmt(miter_angle_deg, 3) + " deg from square; cutback = OD*tan(theta) is the long side minus the short side -- marked from the centerline, each side moves half of it, (OD/2)*tan(theta) = " + fmt(cutback_in / 2, 3) + " in. End pieces are half-gores. The welding procedure, bevel, and engineer of record govern.");
  if (R > 0) notes.push("Each middle gore turns " + fmt(gore_turn_deg, 3) + " deg: heel " + fmt(heel_length_in, 3) + " in, throat " + fmt(throat_length_in, 3) + " in, centerline " + fmt(gore_centerline_in, 3) + " in; end gores are half of each. The elbow develops " + fmt(developed_centerline_in, 3) + " in on the centerline and " + fmt(developed_heel_in, 3) + " in on the heel, before seam and bevel allowance.");
  return {
    total_angle_deg: A, pieces: n, n_welds: cuts, miter_angle_deg, cutback_in,
    gore_centerline_in, gore_turn_deg, heel_length_in, throat_length_in,
    end_gore_centerline_in, end_gore_heel_in, end_gore_throat_in,
    developed_centerline_in, developed_heel_in, degenerate: false, notes,
  };
}

export const pipeMiterCutExample = { inputs: { total_angle_deg: 90, pieces: 3, outside_diameter_in: 12.75, centerline_radius_in: 18 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function _v26renderPipeMiterCut(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Multi-piece (lobster-back) miter-elbow geometry - the per-cut miter angle A/(2*(n-1)) and the OD*tan(theta) cutback - as taught in NCCER Pipefitting and the standard fabrication references, by name; first-principles geometry. The welding procedure, the bevel, and the engineer of record govern the fabricated fitting.";
  const a = makeNumber("Total turn angle (deg)", "pmc-a", { step: "any", min: "0", max: "180" });
  const n = makeNumber("Number of pieces (>= 2)", "pmc-n", { step: "1", min: "2" });
  const od = makeNumber("Pipe outside diameter (in)", "pmc-od", { step: "any", min: "0" });
  const r = makeNumber("Centerline radius (in, optional)", "pmc-r", { step: "any", min: "0" });
  for (const f of [a, n, od, r]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { a.input.value = "90"; n.input.value = "3"; od.input.value = "12.75"; r.input.value = "18"; update(); });

  const oAng = makeOutputLine(outputRegion, "Miter angle per cut (deg)", "pmc-out-ang");
  const oWelds = makeOutputLine(outputRegion, "Welds (cuts)", "pmc-out-w");
  const oCut = makeOutputLine(outputRegion, "Cutback, long side minus short side (in)", "pmc-out-cb");
  const oGore = makeOutputLine(outputRegion, "Gore centerline (in)", "pmc-out-g");
  const oNote = makeOutputLine(outputRegion, "Notes", "pmc-out-note");

  const update = debounce(() => {
    const res = computePipeMiterCut({ total_angle_deg: Number(a.input.value) || 0, pieces: Number(n.input.value) || 0, outside_diameter_in: Number(od.input.value) || 0, centerline_radius_in: Number(r.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["total_angle_deg", "pieces", "outside_diameter_in", "centerline_radius_in"], res);
    if (res.error) { oAng.textContent = res.error; oWelds.textContent = "-"; oCut.textContent = "-"; oGore.textContent = "-"; oNote.textContent = ""; return; }
    oAng.textContent = fmt(res.miter_angle_deg, 3) + " deg";
    oWelds.textContent = String(res.n_welds);
    oCut.textContent = res.cutback_in === null ? "(degenerate)" : fmt(res.cutback_in, 3) + " in";
    oGore.textContent = res.gore_centerline_in === null || res.gore_centerline_in === undefined ? "(enter radius)" : fmt(res.gore_centerline_in, 3) + " in";
    oNote.textContent = res.notes.join(" ");
  }, DEBOUNCE_MS);
  for (const f of [a.input, n.input, od.input, r.input]) f.addEventListener("input", update);
}
FAB_RENDERERS["pipe-miter-cut"] = _v26renderPipeMiterCut;

// dims: in { outside_diameter_in: L, cut_angle_deg: dimensionless, stations: dimensionless } out: { circumference_in: L, max_ordinate_in: L, cut_angle_deg: dimensionless, outside_diameter_in: L, stations: dimensionless }
export function computePipeTemplateWrap({ outside_diameter_in = 0, cut_angle_deg = 0, stations = 8 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const OD = Number(outside_diameter_in);
  const alpha = Number(cut_angle_deg);
  const N = Number(stations);
  if (!(OD > 0)) return { error: "Outside diameter must be positive (in)." };
  if (!Number.isInteger(N) || N < 4) return { error: "Use at least 4 equal stations to scribe a usable template." };
  // Every station is a row in the result; millions of them exhausted memory.
  if (N > 720) return { error: "More than 720 stations is finer than a template can be scribed; use 720 or fewer." };
  if (!(alpha >= 0) || !(alpha < 90)) return { error: "Cut angle must be in [0, 90) degrees from square." };
  const circumference_in = Math.PI * OD;
  const tanA = Math.tan(alpha * Math.PI / 180);
  const max_ordinate_in = OD * tanA;
  const ordinates = [];
  for (let k = 0; k < N; k++) {
    const phi = (2 * Math.PI * k) / N;
    const y = (OD / 2) * tanA * (1 - Math.cos(phi));
    ordinates.push({ station: k, phi_deg: (360 * k) / N, ordinate_in: y });
  }
  const notes = [];
  if (alpha === 0) notes.push("Square cut: all ordinates are zero.");
  notes.push("Wrap a tape with " + N + " equal marks around the circumference (" + fmt(circumference_in, 3) + " in); mark each ordinate back from the reference line. The bevel and fit-up govern the finished joint.");
  return { outside_diameter_in: OD, cut_angle_deg: alpha, stations: N, circumference_in, max_ordinate_in, ordinates, notes };
}

export const pipeTemplateWrapExample = { inputs: { outside_diameter_in: 6.625, cut_angle_deg: 45, stations: 8 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function _v26renderPipeTemplateWrap(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: The pipefitter's wraparound (ordinate) method for marking an angled pipe cut, y = (OD/2)*tan(alpha)*(1 - cos(phi)), as taught in NCCER Pipefitting and the standard layout references, by name; first-principles geometry. A layout aid - the bevel and fit-up govern the finished joint.";
  const od = makeNumber("Pipe outside diameter (in)", "ptw-od", { step: "any", min: "0" });
  const ang = makeNumber("Cut angle from square (deg)", "ptw-ang", { step: "any", min: "0", max: "89.9" });
  const st = makeSelect("Stations around circumference", "ptw-st", [
    { value: "8", label: "8", selected: true }, { value: "12", label: "12" }, { value: "16", label: "16" }, { value: "24", label: "24" },
  ]);
  for (const f of [od, ang, st]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { od.input.value = "6.625"; ang.input.value = "45"; st.select.value = "8"; update(); });

  const oCirc = makeOutputLine(outputRegion, "Circumference (in)", "ptw-out-c");
  const oMax = makeOutputLine(outputRegion, "Max ordinate (in)", "ptw-out-m");
  const oTable = makeOutputLine(outputRegion, "Ordinates (station: in)", "ptw-out-t");
  const oNote = makeOutputLine(outputRegion, "Notes", "ptw-out-note");

  const update = debounce(() => {
    const r = computePipeTemplateWrap({ outside_diameter_in: Number(od.input.value) || 0, cut_angle_deg: Number(ang.input.value) || 0, stations: Number(st.select.value) }); stepsFor(outputRegion, inputRegion, ["outside_diameter_in", "cut_angle_deg", "stations"], r);
    if (r.error) { oCirc.textContent = r.error; oMax.textContent = "-"; oTable.textContent = "-"; oNote.textContent = ""; return; }
    oCirc.textContent = fmt(r.circumference_in, 3) + " in";
    oMax.textContent = fmt(r.max_ordinate_in, 3) + " in";
    oTable.textContent = r.ordinates.map((o) => o.station + ": " + fmt(o.ordinate_in, 3)).join(", ");
    oNote.textContent = r.notes.join(" ");
  }, DEBOUNCE_MS);
  for (const f of [od.input, ang.input]) f.addEventListener("input", update);
  st.select.addEventListener("change", update);
}
FAB_RENDERERS["pipe-template-wrap"] = _v26renderPipeTemplateWrap;

// UNC tensile stress areas (in^2) by nominal bolt diameter (in).
const _V26_UNC_TENSILE_AREA = {
  "0.25": 0.0318, "0.3125": 0.0524, "0.375": 0.0775, "0.4375": 0.1063, "0.5": 0.1419,
  "0.5625": 0.182, "0.625": 0.226, "0.75": 0.334, "0.875": 0.462, "1": 0.606,
  "1.125": 0.763, "1.25": 0.969, "1.375": 1.155, "1.5": 1.405,
};
// 8UN tensile stress areas (in^2) for larger flange bolting.
const _V26_8UN_TENSILE_AREA = {
  "1": 0.606, "1.125": 0.790, "1.25": 1.000, "1.375": 1.233, "1.5": 1.492,
  "1.625": 1.78, "1.75": 2.08, "1.875": 2.41, "2": 2.77,
};
const _V26_CROSS_SEQ = {
  4: [1, 3, 2, 4],
  8: [1, 5, 3, 7, 2, 6, 4, 8],
  12: [1, 7, 4, 10, 2, 8, 5, 11, 3, 9, 6, 12],
  16: [1, 9, 5, 13, 3, 11, 7, 15, 2, 10, 6, 14, 4, 12, 8, 16],
};
function _v26crossSequence(n) {
  if (_V26_CROSS_SEQ[n]) return { seq: _V26_CROSS_SEQ[n], standard: true };
  const seq = []; for (let i = 1; i <= n; i++) seq.push(i);
  return { seq, standard: false };
}

// dims: in { bolt_diameter_in: L, bolt_count: dimensionless, tensile_area_in2: L^2, target_percent_yield: dimensionless, target_stress_ksi: M L^-1 T^-2, yield_ksi: M L^-1 T^-2, nut_factor_k: dimensionless } out: { preload_lb: M L T^-2, torque_ftlb: M L^2 T^-2, torque_nm: M L^2 T^-2, stress_pct_yield: dimensionless, bolt_count: dimensionless, bolt_diameter_in: L, stress_ksi: M L^-1 T^-2, tensile_area_in2: L^2, torque_inlb: M L^2 T^-2, yield_ksi: M L^-1 T^-2, nut_factor_k: dimensionless }
export function computeFlangeBoltTorque({ bolt_diameter_in = 0, thread_series = "UNC", bolt_count = 8, tensile_area_in2 = null, target_percent_yield = 50, target_stress_ksi = null, yield_ksi = 105, nut_factor_k = 0.18 } = {}) {
  const _g = _finiteGuard({ bolt_diameter_in, bolt_count, target_percent_yield, yield_ksi, nut_factor_k }); if (_g) return _g;
  const D = Number(bolt_diameter_in);
  const n = Number(bolt_count);
  const K = Number(nut_factor_k);
  if (!(D > 0)) return { error: "Bolt diameter must be positive (in)." };
  if (!Number.isInteger(n) || n < 2) return { error: "Bolt count must be an integer of 2 or more." };
  if (!(K > 0)) return { error: "Nut factor K must be positive." };
  const Y = Number(yield_ksi);
  if (!(Y > 0)) return { error: "Bolt yield must be positive (ksi)." };

  let A_t = (tensile_area_in2 !== null && tensile_area_in2 !== undefined && tensile_area_in2 !== "") ? Number(tensile_area_in2) : null;
  if (A_t === null) {
    const key = String(D);
    const tbl = String(thread_series) === "8UN" ? _V26_8UN_TENSILE_AREA : _V26_UNC_TENSILE_AREA;
    if (tbl[key] !== undefined) A_t = tbl[key];
  }
  if (!(A_t > 0)) return { error: String(thread_series) === "8UN" ? "The 8UN series is tabulated here from 1 to 2 in; below 1 in use UNC, or enter the tensile stress area directly (in^2)." : "Tensile stress area not found for this diameter/series; enter it directly (in^2)." };

  // Target stress: explicit ksi if given, else percent of yield.
  let stress_ksi;
  if (target_stress_ksi !== null && target_stress_ksi !== undefined && target_stress_ksi !== "") {
    stress_ksi = Number(target_stress_ksi);
  } else {
    stress_ksi = (Number(target_percent_yield) / 100) * Y;
  }
  if (!(stress_ksi > 0)) return { error: "Target stress must be positive." };

  const stress_pct_yield = (stress_ksi / Y) * 100;
  const preload_lb = stress_ksi * 1000 * A_t; // ksi*1000 = psi; *in^2 = lb
  const torque_inlb = K * D * preload_lb;
  const torque_ftlb = torque_inlb / 12;
  const torque_nm = torque_inlb * 0.112984829;

  const { seq, standard } = _v26crossSequence(n);
  const notes = [];
  if (stress_pct_yield > 100) notes.push("Target stress (" + fmt(stress_pct_yield, 0) + "% of yield) exceeds bolt yield: over-tension - verify the target and bolt grade.");
  notes.push("Nut factor K = " + fmt(K, 3) + " (lubricated about 0.16-0.20, dry about 0.20-0.25). K, gasket seating stress, and target preload are joint-/lubricant-specific and user-supplied. Per ASME PCC-1 / B16.5; the assembly procedure and engineer of record govern.");
  if (!standard) notes.push("No legacy cross sequence is tabulated for " + n + " bolts; tighten in a cross/star pattern, stepping to the roughly opposite bolt each pass.");

  return {
    bolt_diameter_in: D, bolt_count: n, tensile_area_in2: A_t,
    stress_ksi, stress_pct_yield, yield_ksi: Y, nut_factor_k: K,
    preload_lb, torque_inlb, torque_ftlb, torque_nm,
    tightening_sequence: seq, sequence_is_standard: standard, notes,
  };
}

export const flangeBoltTorqueExample = { inputs: { bolt_diameter_in: 0.75, thread_series: "UNC", bolt_count: 8, target_percent_yield: 50, yield_ksi: 105, nut_factor_k: 0.18 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function _v26renderFlangeBoltTorque(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Bolt-preload torque by the short-form T = K*D*F and the cross/star tightening sequence, per ASME PCC-1 Guidelines for Pressure Boundary Bolted Flange Joint Assembly and the ASME B16.5 flange classes, by name; the nut factor K, gasket seating stress, and target preload are joint- and lubricant-specific and user-supplied. A computational aid - the assembly procedure, gasket manufacturer, and the engineer of record govern the installed torque.";
  const d = makeNumber("Bolt nominal diameter (in)", "fbt-d", { step: "any", min: "0" });
  const series = makeSelect("Thread series", "fbt-series", [
    { value: "UNC", label: "UNC (coarse)", selected: true }, { value: "8UN", label: "8UN (large flange)" },
  ]);
  const count = makeNumber("Bolt count", "fbt-count", { step: "1", min: "2" });
  const at = makeNumber("Tensile area (in², optional override)", "fbt-at", { step: "any", min: "0" });
  const pct = makeNumber("Target preload (% of yield)", "fbt-pct", { step: "any", min: "0", value: "50" });
  const yld = makeNumber("Bolt yield (ksi, B7 = 105)", "fbt-yld", { step: "any", min: "0", value: "105" });
  const k = makeNumber("Nut factor K", "fbt-k", { step: "any", min: "0", value: "0.18" });
  d.input.value = "0.75"; count.input.value = "8"; pct.input.value = "50"; yld.input.value = "105"; k.input.value = "0.18";
  for (const f of [d, series, count, at, pct, yld, k]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { d.input.value = "0.75"; series.select.value = "UNC"; count.input.value = "8"; at.input.value = ""; pct.input.value = "50"; yld.input.value = "105"; k.input.value = "0.18"; update(); });

  const oPre = makeOutputLine(outputRegion, "Preload per bolt (lb)", "fbt-out-pre");
  const oTq = makeOutputLine(outputRegion, "Torque per bolt", "fbt-out-tq");
  const oStress = makeOutputLine(outputRegion, "Bolt stress (% yield)", "fbt-out-st");
  const oSeq = makeOutputLine(outputRegion, "Tightening sequence", "fbt-out-seq");
  const oNote = makeOutputLine(outputRegion, "Notes", "fbt-out-note");

  const update = debounce(() => {
    const r = computeFlangeBoltTorque({
      bolt_diameter_in: Number(d.input.value) || 0,
      thread_series: series.select.value,
      bolt_count: Number(count.input.value) || 0,
      tensile_area_in2: at.input.value === "" ? null : Number(at.input.value),
      target_percent_yield: Number(pct.input.value) || 0,
      yield_ksi: Number(yld.input.value) || 0,
      nut_factor_k: Number(k.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["bolt_diameter_in", "thread_series", "bolt_count", "tensile_area_in2", "target_percent_yield", "yield_ksi", "nut_factor_k"], r);
    if (r.error) { oPre.textContent = r.error; oTq.textContent = "-"; oStress.textContent = "-"; oSeq.textContent = "-"; oNote.textContent = ""; return; }
    oPre.textContent = fmt(r.preload_lb, 0) + " lb (A_t " + fmt(r.tensile_area_in2, 4) + " in^2)";
    oTq.textContent = fmt(r.torque_ftlb, 1) + " ft-lb (" + fmt(r.torque_nm, 1) + " N-m)";
    oStress.textContent = fmt(r.stress_pct_yield, 1) + " %";
    oSeq.textContent = r.tightening_sequence.join("-") + (r.sequence_is_standard ? "" : " (generic)");
    oNote.textContent = r.notes.join(" ");
  }, DEBOUNCE_MS);
  for (const f of [d.input, count.input, at.input, pct.input, yld.input, k.input]) f.addEventListener("input", update);
  series.select.addEventListener("change", update);
}
FAB_RENDERERS["flange-bolt-torque"] = _v26renderFlangeBoltTorque;

// =====================================================================
// spec-v39 - v24 conduit-bending suite, relocated from calc-electrical.js
// to relieve that module's gzip cap (it had reached 99.3%). These three
// tiles are first-principles bend/layout geometry -- the conduit analog of
// the pipe-miter / pipe-template tiles already in this bench -- so calc-fab
// (the cross-trade Fabrication & Layout bench) is their natural home. They
// keep group: "A" (electrical); a tile's group letter is independent of its
// module (the spec-v28 / spec-v36 precedent). Behavior is byte-for-byte
// unchanged; only the on-disk module and the FAB_RENDERERS wiring move.
// =====================================================================
// --- v24 conduit bending: offset bend (`conduit-offset`) ---
// First-principles trig: mark spacing = offset / sin(angle); shrink = offset * tan(angle/2).
// dims: in { offset_in: L, angle_deg: dimensionless } out: { mark_spacing_in: L, shrink_in: L, multiplier: dimensionless, shrink_per_in: dimensionless }
export function computeConduitOffset({ offset_in = 0, angle_deg = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const offset = Number(offset_in) || 0;
  const angle = Number(angle_deg);
  if (!(offset > 0)) return { error: "Offset depth must be greater than zero (in)." };
  if (!(angle > 0) || !(angle < 90)) return { error: "Bend angle must be between 0 and 90 degrees." };
  const rad = angle * Math.PI / 180;
  const sinA = Math.sin(rad);
  if (!(sinA > 0)) return { error: "Bend angle must be between 0 and 90 degrees." };
  const multiplier = 1 / sinA;
  const shrink_per_in = Math.tan(rad / 2);
  const mark_spacing_in = offset * multiplier;
  const shrink_in = offset * shrink_per_in;
  return {
    mark_spacing_in: Number.isFinite(mark_spacing_in) ? mark_spacing_in : null,
    shrink_in: Number.isFinite(shrink_in) ? shrink_in : null,
    multiplier: Number.isFinite(multiplier) ? multiplier : null,
    shrink_per_in: Number.isFinite(shrink_per_in) ? shrink_per_in : null,
    note: "Mark spacing = offset / sin(angle). Shrink uses the exact tan(angle/2); the field shrink rules (1/4 in per inch at 30 deg, 3/8 at 45, 3/16 at 22.5) are approximate. Confirm bender deduct/shoe figures against your tool.",
  };
}
export const conduitOffsetExample = { inputs: { offset_in: 6, angle_deg: 30 } };

function renderConduitOffset(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Conduit offset bending is first-principles trigonometry taught in the electrical apprenticeship; mark spacing and multipliers follow Ugly's Electrical References and NECA conduit-bending guidance by name. Bender deduct and shoe figures are tool-specific - confirm against your bender. See the cable-bend-radius tile for minimum conductor bend radius. The AHJ governs.";
  const offset = makeNumber("Offset depth (in)", "co-offset", { step: "any", min: "0" });
  const angle = makeSelect("Bend angle", "co-angle", [
    { value: "10", label: "10 deg" },
    { value: "22.5", label: "22.5 deg" },
    { value: "30", label: "30 deg", selected: true },
    { value: "45", label: "45 deg" },
    { value: "60", label: "60 deg" },
  ]);
  for (const f of [offset, angle]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { offset.input.value = "6"; angle.select.value = "30"; update(); });
  const oSpace = makeOutputLine(outputRegion, "Distance between marks", "co-out-space");
  const oShrink = makeOutputLine(outputRegion, "Total shrink", "co-out-shrink");
  const oMult = makeOutputLine(outputRegion, "Multiplier / shrink per inch", "co-out-mult");
  function readNum(input) { if (input.value === "") return 0; const n = Number(input.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeConduitOffset({ offset_in: readNum(offset.input), angle_deg: Number(angle.select.value) }); stepsFor(outputRegion, inputRegion, ["offset_in", "angle_deg"], r);
    if (r.error) { oSpace.textContent = r.error; oShrink.textContent = ""; oMult.textContent = ""; return; }
    oSpace.textContent = fmt(r.mark_spacing_in, 2) + " in";
    oShrink.textContent = fmt(r.shrink_in, 3) + " in";
    oMult.textContent = fmt(r.multiplier, 3) + " x  (" + fmt(r.shrink_per_in, 4) + " in/in)";
  }, DEBOUNCE_MS);
  for (const f of [offset.input, angle.select]) f.addEventListener("input", update);
}
FAB_RENDERERS["conduit-offset"] = renderConduitOffset;

// --- v24 conduit bending: saddle bend (`conduit-saddle`) ---
// Three-point uses field multipliers (2.5x for 45/22.5, 2.0x for 60/30) and the 3/16-in-per-inch shrink rule
// for the 45/22.5 case; four-point is two back-to-back offsets each = depth / sin(theta) separated by width.
// dims: in { mode: dimensionless, depth_in: L, preset: dimensionless, width_in: L }
//        out: { mark_spacing_in: L, shrink_in: L, center_bend_deg: dimensionless, outer_bend_deg: dimensionless, width_in: L, exact_outer_csc: dimensionless }
export function computeConduitSaddle({ mode = "three-point", depth_in = 0, preset = "45/22.5", width_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const depth = Number(depth_in) || 0;
  if (!(depth > 0)) return { error: "Obstruction depth must be greater than zero (in)." };
  let centerBend, outerBend, fieldMultiplier, shrinkPerIn;
  if (preset !== "60/30" && preset !== "45/22.5") return { error: "Bend preset must be 45/22.5 or 60/30." };
  if (mode !== "three-point" && mode !== "four-point") return { error: "Saddle type must be three-point or four-point." };
  if (preset === "60/30") { centerBend = 60; outerBend = 30; fieldMultiplier = 2.0; shrinkPerIn = 0.25; }
  else { centerBend = 45; outerBend = 22.5; fieldMultiplier = 2.5; shrinkPerIn = 3 / 16; }
  const outerRad = outerBend * Math.PI / 180;
  const sinOuter = Math.sin(outerRad);
  const exact_csc = sinOuter > 0 ? 1 / sinOuter : null;
  if (mode === "four-point") {
    const width = Number(width_in) || 0;
    if (!(width > 0)) return { error: "For a four-point saddle the obstruction width must be greater than zero (in)." };
    if (!(exact_csc !== null && Number.isFinite(exact_csc))) return { error: "Invalid outer bend angle." };
    const legSpacing = depth * exact_csc;
    return {
      mode: "four-point",
      mark_spacing_in: Number.isFinite(legSpacing) ? legSpacing : null,
      width_in: width,
      // All four bends of a four-point saddle are at the outer angle (the note and the spacing say so).
      center_bend_deg: outerBend,
      outer_bend_deg: outerBend,
      shrink_in: null,
      note: "Four-point saddle = two back-to-back offsets, each leg spacing = depth / sin(outer angle), separated by the obstruction width. Bend all four at the outer angle. Confirm deduct against your bender.",
    };
  }
  // three-point
  const mark_spacing_in = depth * fieldMultiplier;
  const shrink_in = depth * shrinkPerIn;
  return {
    mode: "three-point",
    mark_spacing_in: Number.isFinite(mark_spacing_in) ? mark_spacing_in : null,
    shrink_in: Number.isFinite(shrink_in) ? shrink_in : null,
    center_bend_deg: centerBend,
    outer_bend_deg: outerBend,
    exact_outer_csc: Number.isFinite(exact_csc) ? exact_csc : null,
    note: "Three-point saddle: dial the center bend at " + centerBend + " deg and each outer bend at " + outerBend + " deg. Outer marks sit mark-spacing each side of the center mark using the field multiplier " + fieldMultiplier + "x; shrink uses the field rule (" + (preset === "60/30" ? "1/4" : "3/16") + " in per inch of depth). The exact cosecant of the outer angle is reported separately. Confirm against your bender.",
  };
}
export const conduitSaddleExample = { inputs: { mode: "three-point", depth_in: 3, preset: "45/22.5" } };

function renderConduitSaddle(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Conduit saddle bending follows the field multipliers and shrink rules taught in the electrical apprenticeship and documented in Ugly's Electrical References and NECA conduit-bending guidance by name. Bender deduct and shoe figures are tool-specific - confirm against your bender. See the cable-bend-radius tile for minimum conductor bend radius. The AHJ governs.";
  const mode = makeSelect("Saddle type", "cs-mode", [
    { value: "three-point", label: "Three-point", selected: true },
    { value: "four-point", label: "Four-point" },
  ]);
  const depth = makeNumber("Obstruction depth (in)", "cs-depth", { step: "any", min: "0" });
  const preset = makeSelect("Bend preset (center/outer)", "cs-preset", [
    { value: "45/22.5", label: "45/22.5 deg", selected: true },
    { value: "60/30", label: "60/30 deg" },
  ]);
  const width = makeNumber("Obstruction width (in, four-point only)", "cs-width", { step: "any", min: "0" });
  for (const f of [mode, depth, preset, width]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { mode.select.value = "three-point"; depth.input.value = "3"; preset.select.value = "45/22.5"; width.input.value = ""; update(); });
  const oSpace = makeOutputLine(outputRegion, "Mark spacing", "cs-out-space");
  const oShrink = makeOutputLine(outputRegion, "Total shrink / width", "cs-out-shrink");
  const oBends = makeOutputLine(outputRegion, "Bend angles to dial", "cs-out-bends");
  const oNote = makeOutputLine(outputRegion, "Note", "cs-out-note");
  function readNum(input) { if (input.value === "") return 0; const n = Number(input.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeConduitSaddle({ mode: mode.select.value, depth_in: readNum(depth.input), preset: preset.select.value, width_in: readNum(width.input) }); stepsFor(outputRegion, inputRegion, ["mode", "depth_in", "preset", "width_in"], r);
    if (r.error) { oSpace.textContent = r.error; oShrink.textContent = ""; oBends.textContent = ""; oNote.textContent = ""; return; }
    if (r.mode === "four-point") {
      oSpace.textContent = fmt(r.mark_spacing_in, 3) + " in per leg from each center";
      oShrink.textContent = "Obstruction width: " + fmt(r.width_in, 2) + " in";
    } else {
      oSpace.textContent = fmt(r.mark_spacing_in, 2) + " in each side of center";
      oShrink.textContent = fmt(r.shrink_in, 4) + " in shrink";
    }
    oBends.textContent = "Center " + fmt(r.center_bend_deg, 1) + " deg, outers " + fmt(r.outer_bend_deg, 1) + " deg";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [mode.select, depth.input, preset.select, width.input]) f.addEventListener("input", update);
}
FAB_RENDERERS["conduit-saddle"] = renderConduitSaddle;

// --- v24 conduit bending: 90-degree stub / back-to-back / segment (`conduit-90-stub`) ---
// stub-up: mark = height - deduct (flag, do not leak negative as valid). back-to-back: second mark = back-to-back dim.
// segment-90: n_shots = ceil(90 / per-shot angle); arc per shot = radius * (per-shot angle in radians).
// dims: in { mode: dimensionless, height_in: L, deduct_in: L, back_to_back_in: L, radius_in: L, per_shot_deg: dimensionless }
//        out: { mark_in: L, second_mark_in: L, n_shots: dimensionless, arc_per_shot_in: L }
export function computeConduit90Stub({ mode = "stub-up", height_in = 0, deduct_in = 0, back_to_back_in = 0, radius_in = 0, per_shot_deg = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (mode === "segment-90") {
    const radius = Number(radius_in) || 0;
    const perShot = Number(per_shot_deg) || 0;
    if (!(radius > 0)) return { error: "Bend radius must be greater than zero (in)." };
    if (!(perShot > 0)) return { error: "Per-shot angle must be greater than zero (deg)." };
    const n_shots = Math.ceil(90 / perShot - 1e-9);
    const arc_per_shot_in = radius * (perShot * Math.PI / 180);
    const residual_deg = 90 - perShot * Math.floor(90 / perShot + 1e-9);
    return {
      mode: "segment-90",
      n_shots: Number.isFinite(n_shots) ? n_shots : null,
      arc_per_shot_in: Number.isFinite(arc_per_shot_in) ? arc_per_shot_in : null,
      residual_deg: Number.isFinite(residual_deg) ? residual_deg : null,
      note: "Segment 90: " + n_shots + " shots of " + perShot + " deg" + (residual_deg > 1e-9 ? " (last shot covers the " + residual_deg + " deg residual since 90 is not divisible by the per-shot angle)" : "") + ". Arc length per shot = radius * angle(rad). Confirm against your bender. For any angle up to 180, the mark positions and a minimum-radius check, use the Conduit Segment Bend Layout calculator.",
    };
  }
  const height = Number(height_in) || 0;
  const deduct = Number(deduct_in) || 0;
  if (!(height > 0)) return { error: "Stub height must be greater than zero (in)." };
  if (!(deduct >= 0)) return { error: "Bender deduct/take-up must be zero or greater (in)." };
  const mark_in = height - deduct;
  const impractical = mark_in < -1e-9;
  if (mode === "back-to-back") {
    const b2b = Number(back_to_back_in) || 0;
    if (!(b2b > 0)) return { error: "Back-to-back dimension must be greater than zero (in)." };
    return {
      mode: "back-to-back",
      mark_in: Number.isFinite(mark_in) ? mark_in : null,
      second_mark_in: Number.isFinite(b2b) ? b2b : null,
      impractical: impractical,
      note: (impractical ? "Stub mark is negative (deduct exceeds height) - impractical, not a valid bend; pick a larger stub or smaller conduit. " : "") + "First mark = height - deduct; second mark at the back-to-back dimension, bent in the opposite direction. Confirm deduct against your bender.",
    };
  }
  return {
    mode: "stub-up",
    mark_in: Number.isFinite(mark_in) ? mark_in : null,
    impractical: impractical,
    note: (impractical ? "Stub mark is negative (deduct exceeds height) - impractical, not a valid bend; pick a larger stub or smaller conduit. " : "") + "Mark = stub height - bender deduct/take-up. Place the bender arrow at the mark. Confirm deduct against your bender.",
  };
}
export const conduit90StubExample = { inputs: { mode: "stub-up", height_in: 8, deduct_in: 6 } };

function renderConduit90Stub(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Conduit 90-degree stub, back-to-back, and segmented bends are first-principles geometry taught in the electrical apprenticeship; deduct/take-up figures (EMT 1/2 in ~5, 3/4 in ~6, 1 in ~8, 1-1/4 in ~11) are tool-specific - confirm against your bender per Ugly's Electrical References and NECA conduit-bending guidance by name. See the cable-bend-radius tile for minimum conductor bend radius. The AHJ governs.";
  const mode = makeSelect("Mode", "c90-mode", [
    { value: "stub-up", label: "Stub-up", selected: true },
    { value: "back-to-back", label: "Back-to-back" },
    { value: "segment-90", label: "Segmented 90" },
  ]);
  const height = makeNumber("Stub height (in)", "c90-height", { step: "any", min: "0" });
  const deduct = makeSelect("Bender deduct/take-up", "c90-deduct", [
    { value: "5", label: "EMT 1/2 in (deduct 5)" },
    { value: "6", label: "EMT 3/4 in (deduct 6)", selected: true },
    { value: "8", label: "EMT 1 in (deduct 8)" },
    { value: "11", label: "EMT 1-1/4 in (deduct 11)" },
  ]);
  const b2b = makeNumber("Back-to-back dim (in, back-to-back only)", "c90-b2b", { step: "any", min: "0" });
  const radius = makeNumber("Bend radius (in, segment only)", "c90-radius", { step: "any", min: "0" });
  const perShot = makeNumber("Per-shot angle (deg, segment only)", "c90-pershot", { step: "any", min: "0" });
  for (const f of [mode, height, deduct, b2b, radius, perShot]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { mode.select.value = "stub-up"; height.input.value = "8"; deduct.select.value = "6"; b2b.input.value = ""; radius.input.value = ""; perShot.input.value = ""; update(); });
  const oMark = makeOutputLine(outputRegion, "Mark / shots", "c90-out-mark");
  const oSecond = makeOutputLine(outputRegion, "Second mark / arc per shot", "c90-out-second");
  const oNote = makeOutputLine(outputRegion, "Note", "c90-out-note");
  function readNum(input) { if (input.value === "") return 0; const n = Number(input.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeConduit90Stub({
      mode: mode.select.value, height_in: readNum(height.input), deduct_in: Number(deduct.select.value),
      back_to_back_in: readNum(b2b.input), radius_in: readNum(radius.input), per_shot_deg: readNum(perShot.input),
    }); stepsFor(outputRegion, inputRegion, ["mode", "height_in", "deduct_in", "back_to_back_in", "radius_in", "per_shot_deg"], r);
    if (r.error) { oMark.textContent = r.error; oSecond.textContent = ""; oNote.textContent = ""; return; }
    if (r.mode === "segment-90") {
      oMark.textContent = r.n_shots + " " + (r.n_shots === 1 ? "shot" : "shots");
      oSecond.textContent = fmt(r.arc_per_shot_in, 3) + " in arc per shot";
    } else if (r.mode === "back-to-back") {
      oMark.textContent = (r.impractical ? "IMPRACTICAL " : "") + fmt(r.mark_in, 2) + " in (first mark)";
      oSecond.textContent = fmt(r.second_mark_in, 2) + " in (second mark)";
    } else {
      oMark.textContent = (r.impractical ? "IMPRACTICAL " : "") + fmt(r.mark_in, 2) + " in";
      oSecond.textContent = "";
    }
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [mode.select, height.input, deduct.select, b2b.input, radius.input, perShot.input]) f.addEventListener("input", update);
}
FAB_RENDERERS["conduit-90-stub"] = renderConduit90Stub;

// --- spec-v85 welding gas / cutting / consumable-cost bench (4 tiles, Group E) ---
// weld-usage (calc-construction) does the deposit metallurgy; carbon-equivalent
// recommends the preheat temperature. These four equip the business side a shop
// estimator runs: how long a gas cylinder lasts, what an oxy-fuel cut consumes,
// what fuel it takes to reach the preheat temperature, and what a foot of weld
// costs. Placed in calc-fab.js to keep the near-cap calc-construction.js from
// growing. Sources named, not reproduced: the torch / regulator maker's tip and
// flow charts, the AWS welding cost and consumable references, the specific heat
// of carbon steel (about 0.11 Btu/lb-degF), and the heating value of propane
// (about 21,600 Btu/lb, 91,500 Btu/gal).

// dims: in { flow_cfh: L^3 T^-1, arc_on_min: T, cylinder_ft3: L^3, gas_cost: dimensionless } out: { gas_used_ft3: L^3, runtime_hr_per_cyl: T, cylinders_needed: dimensionless, job_gas_cost: dimensionless }
export function computeShieldingGasRuntime({ flow_cfh, arc_on_min, cylinder_ft3, gas_cost = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const flow = Number(flow_cfh);
  const arcOn = Number(arc_on_min);
  const cyl = Number(cylinder_ft3);
  const cost = Number(gas_cost) || 0;
  if (!(flow > 0)) return { error: "Gas flow must be positive (cfh)." };
  // A blank arc-on time asks only how long a cylinder lasts (2026-12-13:
  // "how long will an 80 cubic foot argon tank last at 25 cfh").
  const noJob = arc_on_min == null || arc_on_min === "";
  if (!noJob && !(arcOn > 0)) return { error: "Arc-on time must be positive (min)." };
  if (!(cyl > 0)) return { error: "Cylinder volume must be positive (ft3)." };
  const runtimePerCyl = cyl / flow;
  if (noJob) return { runtime_hr_per_cyl: runtimePerCyl, note: "A cylinder lasts its usable volume / the flow setting, in hours of arc-on time (gas flows only while the arc is on, plus pre- and post-flow). Enter the job's arc-on time for the gas used, cylinders needed and cost." };
  const gasUsed = flow * arcOn / 60;
  const cylindersNeeded = Math.ceil(gasUsed / cyl - 1e-9);
  const jobGasCost = cost > 0 ? (gasUsed / cyl) * cost : null;
  return {
    gas_used_ft3: gasUsed,
    runtime_hr_per_cyl: runtimePerCyl,
    cylinders_needed: cylindersNeeded,
    job_gas_cost: jobGasCost,
    note: "weld-usage gives the gas volume from the weld geometry; this turns a flow setting and arc-on time into bottle runtime, count, and cost; set the flow to the gun and the joint, not higher -- excess gas wastes money and causes turbulence and porosity, not better coverage; the cylinder volume is the USABLE gas (a '330' cylinder holds about 251 ft3 of argon mix); and a draft steals coverage, so a windscreen beats cranking the flow.",
  };
}

// dims: in { oxygen_cfh: L^3 T^-1, fuel_cfh: L^3 T^-1, cut_length_in: L, cut_speed_ipm: L T^-1, oxygen_cyl_ft3: L^3, fuel_cyl_ft3: L^3 } out: { cut_time_min: T, oxygen_used_ft3: L^3, fuel_used_ft3: L^3, oxygen_runtime_hr: T, fuel_runtime_hr: T }
export function computeOxyfuelCuttingGas({ oxygen_cfh, fuel_cfh, cut_length_in, cut_speed_ipm, oxygen_cyl_ft3 = 244, fuel_cyl_ft3 = 330 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const oxygen = Number(oxygen_cfh);
  const fuel = Number(fuel_cfh);
  const cutLength = Number(cut_length_in);
  const cutSpeed = Number(cut_speed_ipm);
  const oxyCyl = Number(oxygen_cyl_ft3);
  const fuelCyl = Number(fuel_cyl_ft3);
  if (!(oxygen > 0)) return { error: "Cutting-oxygen flow must be positive (cfh)." };
  if (!(fuel > 0)) return { error: "Fuel-gas flow must be positive (cfh)." };
  if (!(cutLength > 0)) return { error: "Cut length must be positive (in)." };
  if (!(cutSpeed > 0)) return { error: "Cut speed must be positive (ipm)." };
  if (!(oxyCyl > 0)) return { error: "Oxygen cylinder volume must be positive (ft3)." };
  if (!(fuelCyl > 0)) return { error: "Fuel cylinder volume must be positive (ft3)." };
  const cutTime = cutLength / cutSpeed;
  const oxygenUsed = oxygen * cutTime / 60;
  const fuelUsed = fuel * cutTime / 60;
  return {
    cut_time_min: cutTime,
    oxygen_used_ft3: oxygenUsed,
    fuel_used_ft3: fuelUsed,
    oxygen_runtime_hr: oxyCyl / oxygen,
    fuel_runtime_hr: fuelCyl / fuel,
    note: "Oxygen does the cutting by oxidizing the steel, so it dominates consumption and runs out first; acetylene withdrawal is limited to about a seventh of the cylinder volume per hour or the acetone solvent carries over -- run propane or manifold the cylinders for a high draw; the tip chart from the torch maker sets the real flows and speeds; and oxy-fuel cuts carbon steel only, not stainless or aluminum.",
  };
}

// dims: in { steel_lb: M, start_temp_F: T, preheat_temp_F: T, efficiency_pct: dimensionless, c_steel: dimensionless, propane_btu_lb: dimensionless } out: { heat_needed_btu: M L^2 T^-2, fuel_btu: M L^2 T^-2, propane_lb: M, propane_gal: L^3 }
export function computeWeldPreheatFuel({ steel_lb, start_temp_F, preheat_temp_F, efficiency_pct = 25, c_steel = 0.11, propane_btu_lb = 21600 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // An efficiency is a percent; 0 < value < 1 is a fraction typed into a percent field (added 2026-09-26).
  if (["efficiency_pct"].some((k) => { const v = Number(arguments[0]?.[k]); return v > 0 && v < 1; })) return { error: "Enter efficiencies as a percent (85 for 85%), not a fraction." };
  const steel = Number(steel_lb);
  const start = Number(start_temp_F);
  const preheat = Number(preheat_temp_F);
  const eff = Number(efficiency_pct);
  const c = Number(c_steel);
  const propaneBtuLb = Number(propane_btu_lb);
  if (!(steel > 0)) return { error: "Steel mass must be positive (lb)." };
  if (!(eff > 0)) return { error: "Efficiency must be positive (%)." };
  if (eff > 100) return { error: "Efficiency cannot exceed 100%." };
  if (!(c > 0)) return { error: "Specific heat must be positive (Btu/lb-degF)." };
  if (!(propaneBtuLb > 0)) return { error: "Propane heating value must be positive (Btu/lb)." };
  if (!(preheat > start)) return { error: "Preheat temperature must be above the start temperature." };
  const heatNeeded = steel * c * (preheat - start);
  const fuelBtu = heatNeeded / (eff / 100);
  return {
    heat_needed_btu: heatNeeded,
    fuel_btu: fuelBtu,
    propane_lb: fuelBtu / propaneBtuLb,
    propane_gal: fuelBtu / 91500,
    note: "Only the steel near the joint needs to reach temperature, but heat conducts away fast, so the efficiency of an open torch on a plate is low (roughly 15 to 30%) -- an enclosed heat, a heating blanket, or induction is far higher; hold the preheat through the weld and verify the interpass temperature with a crayon or pyrometer; and the preheat TEMPERATURE comes from carbon-equivalent or the WPS, this tile only sizes the FUEL to reach it.",
  };
}

// dims: in { deposit_lb_per_ft: M, deposition_eff_pct: dimensionless, filler_cost_per_lb: dimensionless, deposition_rate_lb_hr: M T^-1, operating_factor_pct: dimensionless, labor_rate_per_hr: dimensionless, gas_cost_per_ft: dimensionless } out: { consumable_lb_per_ft: M, filler_cost_ft: dimensionless, labor_hr_per_ft: T L^-1, labor_cost_ft: dimensionless, total_cost_ft: dimensionless, arc_hr_per_ft: T L^-1 }
export function computeWeldCostPerFoot({ deposit_lb_per_ft, deposition_eff_pct = 95, filler_cost_per_lb = 0, deposition_rate_lb_hr, operating_factor_pct = 30, labor_rate_per_hr = 0, gas_cost_per_ft = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // An efficiency is a percent; 0 < value < 1 is a fraction typed into a percent field (added 2026-09-26).
  if (["deposition_eff_pct", "operating_factor_pct"].some((k) => { const v = Number(arguments[0]?.[k]); return v > 0 && v < 1; })) return { error: "Enter efficiencies as a percent (85 for 85%), not a fraction." };
  // Until 2026-09-26 a negative entry here returned a negative quantity with no error.
  if (["deposit_lb_per_ft", "filler_cost_per_lb", "deposition_rate_lb_hr", "labor_rate_per_hr", "gas_cost_per_ft"].some((k) => Number(arguments[0]?.[k]) < 0)) return { error: "Deposit, costs, and rates cannot be negative." };
  const deposit = Number(deposit_lb_per_ft);
  const eff = Number(deposition_eff_pct);
  const fillerCost = Number(filler_cost_per_lb) || 0;
  const depRate = Number(deposition_rate_lb_hr);
  const opFactor = Number(operating_factor_pct);
  const laborRate = Number(labor_rate_per_hr) || 0;
  const gasPerFt = Number(gas_cost_per_ft) || 0;
  if (!(deposit > 0)) return { error: "Deposit per foot must be positive (lb/ft)." };
  if (!(eff > 0)) return { error: "Deposition efficiency must be positive (%)." };
  if (!(depRate > 0)) return { error: "Deposition rate must be positive (lb/hr)." };
  if (!(opFactor > 0)) return { error: "Operating factor must be positive (%)." };
  if (eff > 100 || opFactor > 100) return { error: "Deposition efficiency and operating factor cannot exceed 100%." };
  const consumablePerFt = deposit / (eff / 100);
  const fillerCostFt = consumablePerFt * fillerCost;
  const arcHrPerFt = deposit / depRate;
  const laborHrPerFt = arcHrPerFt / (opFactor / 100);
  const laborCostFt = laborHrPerFt * laborRate;
  return {
    consumable_lb_per_ft: consumablePerFt,
    filler_cost_ft: fillerCostFt,
    arc_hr_per_ft: arcHrPerFt,
    labor_hr_per_ft: laborHrPerFt,
    labor_cost_ft: laborCostFt,
    total_cost_ft: fillerCostFt + laborCostFt + gasPerFt,
    note: "Labor and the operating factor (arc-on time divided by clock time, typically 20 to 40% for manual welding and higher for mechanized) usually dominate the cost, not the filler; the deposit per foot comes from weld-usage; deposition efficiency is the stub, spatter, and slag loss (SMAW about 60 to 65%, GMAW solid about 90 to 98%, FCAW about 80 to 85%); and a real bid adds shop overhead, grinding, tips, nozzles, and power.",
  };
}

function _v85renderShieldingGasRuntime(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: torch / regulator maker's flow charts and the AWS welding cost / consumable references, by name. Gas used = flow x arc-on / 60; runtime per cylinder = cylinder volume / flow. Compressed-gas and hot-work hazards govern; follow the equipment maker's instructions and your site's hot-work permit.";
  const flow = makeNumber("Gas flow (cfh)", "sgr-flow", { step: "any", min: "0" });
  const arcOn = makeNumber("Arc-on time (min, optional: blank gives the runtime only)", "sgr-arc", { step: "any", min: "0" });
  const cyl = makeNumber("Usable gas per cylinder (ft3)", "sgr-cyl", { step: "any", min: "0", value: "251" });
  cyl.input.value = "251";
  const cost = makeNumber("Cost per cylinder ($, optional)", "sgr-cost", { step: "any", min: "0", value: "0" });
  cost.input.value = "0";
  for (const f of [flow, arcOn, cyl, cost]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { flow.input.value = "35"; arcOn.input.value = "120"; cyl.input.value = "251"; cost.input.value = "60"; update(); });
  const oUsed = makeOutputLine(outputRegion, "Gas used", "sgr-out-used");
  const oRun = makeOutputLine(outputRegion, "Runtime per cylinder", "sgr-out-run");
  const oCyl = makeOutputLine(outputRegion, "Cylinders needed", "sgr-out-cyl");
  const oCost = makeOutputLine(outputRegion, "Gas cost for the job", "sgr-out-cost");
  const update = debounce(() => {
    const r = computeShieldingGasRuntime({
      flow_cfh: Number(flow.input.value) || 0,
      arc_on_min: arcOn.input.value === "" ? null : Number(arcOn.input.value),
      cylinder_ft3: Number(cyl.input.value) || 0,
      gas_cost: cost.input.value === "" ? 0 : Number(cost.input.value),
    }); stepsFor(outputRegion, inputRegion, ["flow_cfh", "arc_on_min", "cylinder_ft3", "gas_cost"], r);
    if (r.error) { oUsed.textContent = r.error; for (const o of [oRun, oCyl, oCost]) o.textContent = "-"; return; }
    oRun.textContent = fmt(r.runtime_hr_per_cyl, 1) + " hr";
    if (r.gas_used_ft3 == null) { oUsed.textContent = "(enter the arc-on time)"; oCyl.textContent = "-"; oCost.textContent = "-"; return; }
    oUsed.textContent = fmt(r.gas_used_ft3, 1) + " ft3";
    oCyl.textContent = r.cylinders_needed + " cylinder(s)";
    oCost.textContent = r.job_gas_cost === null ? "n/a (enter a cylinder cost)" : "$" + fmt(r.job_gas_cost, 2);
  }, DEBOUNCE_MS);
  for (const f of [flow, arcOn, cyl, cost]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["shielding-gas-runtime"] = _v85renderShieldingGasRuntime;

function _v85renderOxyfuelCuttingGas(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: torch maker's tip charts, by name. Cut time = length / speed; gas used = flow x cut time / 60. Oxygen does the cutting and runs out first. Compressed-gas, flashback, and hot-work hazards govern; follow the equipment maker's instructions and your site's hot-work permit.";
  const oxygen = makeNumber("Cutting-oxygen flow (cfh)", "ocg-ox", { step: "any", min: "0" });
  const fuel = makeNumber("Preheat fuel-gas flow (cfh)", "ocg-fuel", { step: "any", min: "0" });
  const cutLength = makeNumber("Total cut length (in)", "ocg-len", { step: "any", min: "0" });
  const cutSpeed = makeNumber("Travel speed (ipm)", "ocg-speed", { step: "any", min: "0" });
  const oxyCyl = makeNumber("Oxygen per cylinder (ft3)", "ocg-oxcyl", { step: "any", min: "0", value: "244" });
  oxyCyl.input.value = "244";
  const fuelCyl = makeNumber("Fuel per cylinder (ft3)", "ocg-fuelcyl", { step: "any", min: "0", value: "330" });
  fuelCyl.input.value = "330";
  for (const f of [oxygen, fuel, cutLength, cutSpeed, oxyCyl, fuelCyl]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { oxygen.input.value = "55"; fuel.input.value = "12"; cutLength.input.value = "240"; cutSpeed.input.value = "16"; oxyCyl.input.value = "244"; fuelCyl.input.value = "330"; update(); });
  const oTime = makeOutputLine(outputRegion, "Cut time", "ocg-out-time");
  const oOx = makeOutputLine(outputRegion, "Oxygen used", "ocg-out-ox");
  const oFuel = makeOutputLine(outputRegion, "Fuel used", "ocg-out-fuel");
  const oOxRun = makeOutputLine(outputRegion, "Oxygen runtime per cylinder", "ocg-out-oxrun");
  const oFuelRun = makeOutputLine(outputRegion, "Fuel runtime per cylinder", "ocg-out-fuelrun");
  const update = debounce(() => {
    const r = computeOxyfuelCuttingGas({
      oxygen_cfh: Number(oxygen.input.value) || 0,
      fuel_cfh: Number(fuel.input.value) || 0,
      cut_length_in: Number(cutLength.input.value) || 0,
      cut_speed_ipm: Number(cutSpeed.input.value) || 0,
      oxygen_cyl_ft3: oxyCyl.input.value === "" ? 244 : Number(oxyCyl.input.value),
      fuel_cyl_ft3: fuelCyl.input.value === "" ? 330 : Number(fuelCyl.input.value),
    }); stepsFor(outputRegion, inputRegion, ["oxygen_cfh", "fuel_cfh", "cut_length_in", "cut_speed_ipm", "oxygen_cyl_ft3", "fuel_cyl_ft3"], r);
    if (r.error) { oTime.textContent = r.error; for (const o of [oOx, oFuel, oOxRun, oFuelRun]) o.textContent = "-"; return; }
    oTime.textContent = fmt(r.cut_time_min, 1) + " min";
    oOx.textContent = fmt(r.oxygen_used_ft3, 1) + " ft3";
    oFuel.textContent = fmt(r.fuel_used_ft3, 1) + " ft3";
    oOxRun.textContent = fmt(r.oxygen_runtime_hr, 1) + " hr";
    oFuelRun.textContent = fmt(r.fuel_runtime_hr, 1) + " hr";
  }, DEBOUNCE_MS);
  for (const f of [oxygen, fuel, cutLength, cutSpeed, oxyCyl, fuelCyl]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["oxyfuel-cutting-gas"] = _v85renderOxyfuelCuttingGas;

function _v85renderWeldPreheatFuel(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: specific heat of carbon steel (about 0.11 Btu/lb-degF) and the heating value of propane (about 21,600 Btu/lb, 91,500 Btu/gal), by name. Heat = mass x specific heat x temperature rise; fuel = heat / efficiency. Hot-work hazards govern; follow the maker's instructions and your site's hot-work permit. Preheat temperature comes from carbon-equivalent or the WPS.";
  const steel = makeNumber("Steel mass to preheat (lb)", "wpf-steel", { step: "any", min: "0" });
  const start = makeNumber("Start temperature (°F)", "wpf-start", { step: "any", value: "70" });
  start.input.value = "70";
  const preheat = makeNumber("Preheat temperature (°F)", "wpf-pre", { step: "any" });
  const eff = makeNumber("Torch-to-part efficiency (%)", "wpf-eff", { step: "any", min: "0", value: "25" });
  eff.input.value = "25";
  for (const f of [steel, start, preheat, eff]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { steel.input.value = "200"; start.input.value = "70"; preheat.input.value = "300"; eff.input.value = "25"; update(); });
  const oHeat = makeOutputLine(outputRegion, "Heat needed in the steel", "wpf-out-heat");
  const oFuel = makeOutputLine(outputRegion, "Fuel energy after efficiency", "wpf-out-fuel");
  const oLb = makeOutputLine(outputRegion, "Propane (lb)", "wpf-out-lb");
  const oGal = makeOutputLine(outputRegion, "Propane (gal)", "wpf-out-gal");
  const update = debounce(() => {
    const r = computeWeldPreheatFuel({
      steel_lb: Number(steel.input.value) || 0,
      start_temp_F: start.input.value === "" ? 70 : Number(start.input.value),
      preheat_temp_F: Number(preheat.input.value) || 0,
      efficiency_pct: eff.input.value === "" ? 25 : Number(eff.input.value),
    }); stepsFor(outputRegion, inputRegion, ["steel_lb", "start_temp_F", "preheat_temp_F", "efficiency_pct"], r);
    if (r.error) { oHeat.textContent = r.error; for (const o of [oFuel, oLb, oGal]) o.textContent = "-"; return; }
    oHeat.textContent = fmt(r.heat_needed_btu, 0) + " Btu";
    oFuel.textContent = fmt(r.fuel_btu, 0) + " Btu";
    oLb.textContent = fmt(r.propane_lb, 2) + " lb";
    oGal.textContent = fmt(r.propane_gal, 2) + " gal";
  }, DEBOUNCE_MS);
  for (const f of [steel, start, preheat, eff]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["weld-preheat-fuel"] = _v85renderWeldPreheatFuel;

function _v85renderWeldCostPerFoot(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: AWS welding cost and consumable references, by name. Consumable per foot = deposit / efficiency; labor hr per foot = (deposit / deposition rate) / operating factor. Labor and the operating factor usually dominate, not the filler. AHJ and the licensed professional govern any bid.";
  const deposit = makeNumber("Deposit per foot (lb/ft)", "wcf-dep", { step: "any", min: "0" });
  const eff = makeNumber("Deposition efficiency (%)", "wcf-eff", { step: "any", min: "0", value: "95" });
  eff.input.value = "95";
  const fillerCost = makeNumber("Filler cost ($/lb)", "wcf-fc", { step: "any", min: "0" });
  const depRate = makeNumber("Deposition rate (lb/hr)", "wcf-dr", { step: "any", min: "0" });
  const opFactor = makeNumber("Operating factor (%)", "wcf-of", { step: "any", min: "0", value: "30" });
  opFactor.input.value = "30";
  const laborRate = makeNumber("Labor rate ($/hr)", "wcf-lr", { step: "any", min: "0" });
  const gas = makeNumber("Shielding-gas cost ($/ft, optional)", "wcf-gas", { step: "any", min: "0", value: "0" });
  gas.input.value = "0";
  for (const f of [deposit, eff, fillerCost, depRate, opFactor, laborRate, gas]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { deposit.input.value = "0.10"; eff.input.value = "95"; fillerCost.input.value = "2.50"; depRate.input.value = "8"; opFactor.input.value = "30"; laborRate.input.value = "65"; gas.input.value = "0.05"; update(); });
  const oCons = makeOutputLine(outputRegion, "Consumable per foot", "wcf-out-cons");
  const oFiller = makeOutputLine(outputRegion, "Filler cost per foot", "wcf-out-filler");
  const oLabor = makeOutputLine(outputRegion, "Labor cost per foot", "wcf-out-labor");
  const oTotal = makeOutputLine(outputRegion, "All-in cost per foot", "wcf-out-total");
  const update = debounce(() => {
    const r = computeWeldCostPerFoot({
      deposit_lb_per_ft: Number(deposit.input.value) || 0,
      deposition_eff_pct: eff.input.value === "" ? 95 : Number(eff.input.value),
      filler_cost_per_lb: Number(fillerCost.input.value) || 0,
      deposition_rate_lb_hr: Number(depRate.input.value) || 0,
      operating_factor_pct: opFactor.input.value === "" ? 30 : Number(opFactor.input.value),
      labor_rate_per_hr: Number(laborRate.input.value) || 0,
      gas_cost_per_ft: gas.input.value === "" ? 0 : Number(gas.input.value),
    }); stepsFor(outputRegion, inputRegion, ["deposit_lb_per_ft", "deposition_eff_pct", "filler_cost_per_lb", "deposition_rate_lb_hr", "operating_factor_pct", "labor_rate_per_hr", "gas_cost_per_ft"], r);
    if (r.error) { oCons.textContent = r.error; for (const o of [oFiller, oLabor, oTotal]) o.textContent = "-"; return; }
    oCons.textContent = fmt(r.consumable_lb_per_ft, 3) + " lb/ft";
    oFiller.textContent = "$" + fmt(r.filler_cost_ft, 2) + "/ft";
    oLabor.textContent = "$" + fmt(r.labor_cost_ft, 2) + "/ft (" + fmt(r.labor_hr_per_ft, 3) + " hr/ft)";
    oTotal.textContent = "$" + fmt(r.total_cost_ft, 2) + "/ft";
  }, DEBOUNCE_MS);
  for (const f of [deposit, eff, fillerCost, depRate, opFactor, laborRate, gas]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["weld-cost-per-foot"] = _v85renderWeldCostPerFoot;

// =====================================================================
// spec-v129..v134 metal-trades batch: weld estimating (deposit volume,
// deposition rate, transverse shrinkage, eccentric weld group), plate
// forming (minimum bend radius), and shop assembly (shrink fit). Group E
// (welding / fabrication / sheet-metal) except shrink-fit, Group G
// (cross-trade fab). First-principles + published-relation tiles; pure
// compute functions, the v18/v21 {error} contract, full v14 dims.
// =====================================================================

// v129 weld-metal-volume (Group E): weld deposit weight, filler consumed, pass count.
// dims: in { joint_type: dimensionless, fillet_leg_in: L, groove_area_in2: L^2, length_in: L, deposition_eff: dimensionless, max_pass_area_in2: L^2 } out: { weld_area_in2: L^2, deposit_in3: L^3, deposit_lb: M, filler_lb: M, passes: dimensionless }
export function computeWeldMetalVolume({ joint_type = "fillet", fillet_leg_in = 0, groove_area_in2 = 0, length_in = 0, deposition_eff = 0.90, max_pass_area_in2 = 0.05 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const leg = Number(fillet_leg_in);
  const grooveArea = Number(groove_area_in2);
  const length = Number(length_in);
  const eff = Number(deposition_eff);
  const maxPass = Number(max_pass_area_in2);
  if (!(length > 0)) return { error: "Weld length must be positive (in)." };
  if (!(eff > 0 && eff <= 1)) return { error: "Deposition efficiency must be in (0, 1]." };
  if (!(maxPass > 0)) return { error: "Max single-pass area must be positive (in2)." };
  if (joint_type !== "groove" && joint_type !== "fillet") return { error: "Joint type must be fillet or groove." };
  if (joint_type === "groove") {
    if (!(grooveArea > 0)) return { error: "Groove area must be positive (in2)." };
  } else if (!(leg > 0)) {
    return { error: "Fillet leg must be positive (in)." };
  }
  const weldArea = joint_type === "groove" ? grooveArea : (leg * leg) / 2;
  const depositIn3 = weldArea * length;
  const depositLb = depositIn3 * 0.2836;
  const fillerLb = depositLb / eff;
  const passes = Math.ceil(weldArea / maxPass - 1e-9);
  return {
    weld_area_in2: weldArea,
    deposit_in3: depositIn3,
    deposit_lb: depositLb,
    filler_lb: fillerLb,
    passes,
    note: "Filler purchased = deposit weight / deposition efficiency -- solid wire runs about 0.90, stick (SMAW) about 0.60 to 0.65, so a stick joint buys far more rod than it deposits; the steel density is 0.2836 lb/in3 (matching metal-weight); pass count is a planning estimate (weld area / max single-pass area, default 0.05 in2). The WPS and the shop's measured deposition efficiency govern the purchase.",
  };
}
export const weldMetalVolumeExample = { inputs: { joint_type: "fillet", fillet_leg_in: 0.3125, length_in: 120, deposition_eff: 0.90, max_pass_area_in2: 0.05 } };

function _v129renderWeldMetalVolume(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: first-principles joint geometry and steel density (0.2836 lb/in3), by name. Deposit volume = weld area x length; equal-leg fillet area = leg2 / 2; filler purchased = deposit / deposition efficiency. The WPS and the fabricator's measured deposition efficiency govern.";
  const joint = makeSelect("Joint type", "wmv-joint", [
    { value: "fillet", label: "Fillet (by leg)", selected: true },
    { value: "groove", label: "Groove (by area)" },
  ]);
  const leg = makeNumber("Fillet leg (in, fillet mode)", "wmv-leg", { step: "any", min: "0" });
  const grooveArea = makeNumber("Weld area (in2, groove mode)", "wmv-area", { step: "any", min: "0" });
  const length = makeNumber("Total weld length (in)", "wmv-len", { step: "any", min: "0" });
  const eff = makeNumber("Deposition efficiency (0-1)", "wmv-eff", { step: "any", min: "0", value: "0.90" });
  eff.input.value = "0.90";
  const maxPass = makeNumber("Max single-pass area (in2)", "wmv-pass", { step: "any", min: "0", value: "0.05" });
  maxPass.input.value = "0.05";
  for (const f of [joint, leg, grooveArea, length, eff, maxPass]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { joint.select.value = "fillet"; leg.input.value = "0.3125"; grooveArea.input.value = ""; length.input.value = "120"; eff.input.value = "0.90"; maxPass.input.value = "0.05"; update(); });
  const oArea = makeOutputLine(outputRegion, "Weld cross-section", "wmv-out-area");
  const oDep = makeOutputLine(outputRegion, "Deposit weight", "wmv-out-dep");
  const oFill = makeOutputLine(outputRegion, "Filler purchased", "wmv-out-fill");
  const oPass = makeOutputLine(outputRegion, "Passes (estimate)", "wmv-out-pass");
  const update = debounce(() => {
    const r = computeWeldMetalVolume({
      joint_type: joint.select.value,
      fillet_leg_in: Number(leg.input.value) || 0,
      groove_area_in2: Number(grooveArea.input.value) || 0,
      length_in: Number(length.input.value) || 0,
      deposition_eff: eff.input.value === "" ? 0.90 : Number(eff.input.value),
      max_pass_area_in2: maxPass.input.value === "" ? 0.05 : Number(maxPass.input.value),
    }); stepsFor(outputRegion, inputRegion, ["joint_type", "fillet_leg_in", "groove_area_in2", "length_in", "deposition_eff", "max_pass_area_in2"], r);
    if (r.error) { oArea.textContent = r.error; for (const o of [oDep, oFill, oPass]) o.textContent = "-"; return; }
    oArea.textContent = fmt(r.weld_area_in2, 4) + " in2";
    oDep.textContent = fmt(r.deposit_lb, 2) + " lb (" + fmt(r.deposit_in3, 2) + " in3)";
    oFill.textContent = fmt(r.filler_lb, 2) + " lb";
    oPass.textContent = r.passes + " pass(es)";
  }, DEBOUNCE_MS);
  for (const f of [leg, grooveArea, length, eff, maxPass]) f.input.addEventListener("input", update);
  for (const f of [joint]) f.select.addEventListener("change", update);
}
FAB_RENDERERS["weld-metal-volume"] = _v129renderWeldMetalVolume;

// v130 wire-feed-deposition (Group E): melt-off and deposition rate from wire feed speed.
// dims: in { wfs_in_min: L T^-1, wire_dia_in: L, deposition_eff: dimensionless } out: { wire_area_in2: L^2, melt_lb_hr: M T^-1, deposit_lb_hr: M T^-1 }
export function computeWireFeedDeposition({ wfs_in_min = 0, wire_dia_in = 0, deposition_eff = 0.92 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const wfs = Number(wfs_in_min);
  const dia = Number(wire_dia_in);
  const eff = Number(deposition_eff);
  if (!(wfs > 0)) return { error: "Wire feed speed must be positive (in/min)." };
  if (!(dia > 0)) return { error: "Wire diameter must be positive (in)." };
  if (!(eff > 0 && eff <= 1)) return { error: "Deposition efficiency must be in (0, 1]." };
  const wireArea = (Math.PI / 4) * dia * dia;
  const meltLbHr = wfs * 60 * wireArea * 0.2836;
  const depositLbHr = meltLbHr * eff;
  return {
    wire_area_in2: wireArea,
    melt_lb_hr: meltLbHr,
    deposit_lb_hr: depositLbHr,
    note: "Melt-off rate = wire feed speed x 60 x wire cross-section x steel density (0.2836 lb/in3); deposition rate after spatter/loss = melt-off x efficiency (solid wire about 0.92, FCAW about 0.85). Pair with weld-metal-volume: deposit weight / deposition rate = arc time. The WPS governs the qualified parameters (process, gas, electrode extension).",
  };
}
export const wireFeedDepositionExample = { inputs: { wfs_in_min: 300, wire_dia_in: 0.035, deposition_eff: 0.92 } };

function _v130renderWireFeedDeposition(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: first-principles wire-volume geometry and steel density (0.2836 lb/in3), by name. Melt-off = WFS x 60 x area x density; deposition = melt-off x efficiency. The WPS and the process (spray vs short-circuit, gas, electrode extension) govern the real efficiency.";
  const wfs = makeNumber("Wire feed speed (in/min)", "wfd-wfs", { step: "any", min: "0" });
  const dia = makeNumber("Wire diameter (in)", "wfd-dia", { step: "any", min: "0" });
  const eff = makeNumber("Deposition efficiency (0-1)", "wfd-eff", { step: "any", min: "0", value: "0.92" });
  eff.input.value = "0.92";
  for (const f of [wfs, dia, eff]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { wfs.input.value = "300"; dia.input.value = "0.035"; eff.input.value = "0.92"; update(); });
  const oArea = makeOutputLine(outputRegion, "Wire cross-section", "wfd-out-area");
  const oMelt = makeOutputLine(outputRegion, "Melt-off rate", "wfd-out-melt");
  const oDep = makeOutputLine(outputRegion, "Deposition rate", "wfd-out-dep");
  const update = debounce(() => {
    const r = computeWireFeedDeposition({
      wfs_in_min: Number(wfs.input.value) || 0,
      wire_dia_in: Number(dia.input.value) || 0,
      deposition_eff: eff.input.value === "" ? 0.92 : Number(eff.input.value),
    }); stepsFor(outputRegion, inputRegion, ["wfs_in_min", "wire_dia_in", "deposition_eff"], r);
    if (r.error) { oArea.textContent = r.error; for (const o of [oMelt, oDep]) o.textContent = "-"; return; }
    oArea.textContent = fmt(r.wire_area_in2, 6) + " in2";
    oMelt.textContent = fmt(r.melt_lb_hr, 2) + " lb/hr";
    oDep.textContent = fmt(r.deposit_lb_hr, 2) + " lb/hr";
  }, DEBOUNCE_MS);
  for (const f of [wfs, dia, eff]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["wire-feed-deposition"] = _v130renderWireFeedDeposition;

// v737 wire-feed-speed-for-deposition (Group E): inverse of wire-feed-deposition. The forward tile gives the deposition
// rate from the wire feed speed; the inverse recovers the wire feed speed a target deposition rate needs, so a welder
// dials in the WFS to hit a production rate. From deposit = WFS x 60 x (pi/4 x dia^2) x 0.2836 x eff,
// WFS = deposit / (60 x (pi/4 x dia^2) x 0.2836 x eff).
// dims: in { target_deposit_lb_hr: M T^-1, wire_dia_in: L, deposition_eff: dimensionless } out: { wfs_in_min: L T^-1, melt_lb_hr: M T^-1, wire_area_in2: L^2 }
export function computeWireFeedSpeedForDeposition({ target_deposit_lb_hr = 0, wire_dia_in = 0, deposition_eff = 0.92 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const dep = Number(target_deposit_lb_hr);
  const dia = Number(wire_dia_in);
  const eff = Number(deposition_eff);
  if (!(dep > 0)) return { error: "Target deposition rate must be positive (lb/hr)." };
  if (!(dia > 0)) return { error: "Wire diameter must be positive (in)." };
  if (!(eff > 0 && eff <= 1)) return { error: "Deposition efficiency must be in (0, 1]." };
  const wireArea = (Math.PI / 4) * dia * dia;
  const wfs_in_min = dep / (60 * wireArea * 0.2836 * eff);
  const melt_lb_hr = dep / eff;
  if (![wireArea, wfs_in_min, melt_lb_hr].every(Number.isFinite)) return { error: "Wire-feed-speed math is not a finite value." };
  return {
    wfs_in_min, melt_lb_hr, wire_area_in2: wireArea,
    note: "Wire feed speed = target deposit / (60 x wire cross-section x steel density (0.2836 lb/in3) x efficiency), the inverse of deposit = WFS x 60 x area x density x efficiency. The melt-off rate is deposit / efficiency (more wire melts than lands, the difference is spatter and slag; solid wire about 0.92, FCAW about 0.85). A smaller-diameter wire needs a much higher feed speed for the same deposit (the rate goes as diameter squared). The WFS must be within the WPS-qualified range and the machine's capability, and the WPS governs the qualified parameters (process, gas, electrode extension).",
  };
}
export const wireFeedSpeedForDepositionExample = { inputs: { target_deposit_lb_hr: 6, wire_dia_in: 0.035, deposition_eff: 0.92 } };

function _v737renderWireFeedSpeedForDeposition(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: first-principles wire-volume geometry and steel density (0.2836 lb/in3), by name, solved for the feed speed: WFS = deposit / (60 x area x density x efficiency). The WPS and the process (spray vs short-circuit, gas, electrode extension) govern the real efficiency and the qualified WFS range.";
  const dep = makeNumber("Target deposition rate (lb/hr)", "wfs-dep", { step: "any", min: "0" });
  const dia = makeNumber("Wire diameter (in)", "wfs-dia", { step: "any", min: "0" });
  const eff = makeNumber("Deposition efficiency (0-1)", "wfs-eff", { step: "any", min: "0", value: "0.92" });
  eff.input.value = "0.92";
  for (const f of [dep, dia, eff]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { dep.input.value = "6"; dia.input.value = "0.035"; eff.input.value = "0.92"; update(); });
  const oWfs = makeOutputLine(outputRegion, "Required wire feed speed", "wfs-out-wfs");
  const oMelt = makeOutputLine(outputRegion, "Melt-off rate", "wfs-out-melt");
  const oNote = makeOutputLine(outputRegion, "Note", "wfs-out-note");
  const update = debounce(() => {
    const r = computeWireFeedSpeedForDeposition({
      target_deposit_lb_hr: Number(dep.input.value) || 0,
      wire_dia_in: Number(dia.input.value) || 0,
      deposition_eff: eff.input.value === "" ? 0.92 : Number(eff.input.value),
    }); stepsFor(outputRegion, inputRegion, ["target_deposit_lb_hr", "wire_dia_in", "deposition_eff"], r);
    if (r.error) { oWfs.textContent = r.error; oMelt.textContent = "-"; oNote.textContent = ""; return; }
    oWfs.textContent = fmt(r.wfs_in_min, 0) + " in/min";
    oMelt.textContent = fmt(r.melt_lb_hr, 2) + " lb/hr";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [dep, dia, eff]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["wire-feed-speed-for-deposition"] = _v737renderWireFeedSpeedForDeposition;

// v131 weld-transverse-shrinkage (Group E): Blodgett transverse shrinkage and pre-set.
// dims: in { weld_area_in2: L^2, thickness_in: L, weld_count: dimensionless, root_opening_in: L } out: { shrink_per_weld_in: L, total_shrink_in: L, recommended_preset_in: L }
export function computeWeldTransverseShrinkage({ weld_area_in2 = 0, thickness_in = 0, weld_count = 1, root_opening_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const root = Number(root_opening_in) || 0;
  if (root < 0) return { error: "Root opening cannot be negative (in)." };
  const area = Number(weld_area_in2);
  const thickness = Number(thickness_in);
  const count = Number(weld_count);
  if (!(area > 0)) return { error: "Weld area must be positive (in2)." };
  if (!(thickness > 0)) return { error: "Plate thickness must be positive (in)." };
  if (!(count >= 1)) return { error: "Weld count must be at least 1." };
  // Blodgett: shrink = 0.2 A_w / t + 0.05 d, d the root opening. Until
  // 2026-09-18 the d term was dropped; it defaults to 0 (a closed root).
  const shrinkPerWeld = 0.2 * area / thickness + 0.05 * root;
  const totalShrink = shrinkPerWeld * count;
  return {
    shrink_per_weld_in: shrinkPerWeld,
    total_shrink_in: totalShrink,
    recommended_preset_in: totalShrink,
    note: "Blodgett transverse-shrinkage screen: shrink = 0.2 x weld area / thickness + 0.05 x root opening (the coefficients are dimensionless; the weld-area-over-thickness ratio and the root opening carry the length). Set the parts apart / pre-bow by the total so the assembly cools to size. Restraint, fixturing, sequence, and a mock-up govern the real movement; longitudinal and angular distortion are NOT estimated here.",
  };
}
export const weldTransverseShrinkageExample = { inputs: { weld_area_in2: 0.10, thickness_in: 0.5, weld_count: 3 } };

function _v131renderWeldTransverseShrinkage(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Blodgett, Design of Welded Structures, transverse-shrinkage relation (shrink = 0.2 x A_w / t + 0.05 d, d the root opening), by name. This is a screen; restraint, sequence, and a mock-up govern the actual movement, and longitudinal and angular distortion are out of scope.";
  const area = makeNumber("Weld cross-section (in2)", "wts-area", { step: "any", min: "0" });
  const thickness = makeNumber("Plate thickness (in)", "wts-thk", { step: "any", min: "0" });
  const count = makeNumber("Parallel welds pulling the dimension", "wts-count", { step: "1", min: "1", value: "1" });
  count.input.value = "1";
  const rootIn = makeNumber("Root opening (in, 0 = closed root)", "wts-root", { step: "any", min: "0", value: "0" });
  rootIn.input.value = "0";
  for (const f of [area, thickness, count, rootIn]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "0.10"; thickness.input.value = "0.5"; count.input.value = "3"; update(); });
  const oPer = makeOutputLine(outputRegion, "Shrinkage per weld", "wts-out-per");
  const oTotal = makeOutputLine(outputRegion, "Total transverse shrinkage", "wts-out-total");
  const oPreset = makeOutputLine(outputRegion, "Recommended pre-set", "wts-out-preset");
  const update = debounce(() => {
    const r = computeWeldTransverseShrinkage({
      weld_area_in2: Number(area.input.value) || 0,
      thickness_in: Number(thickness.input.value) || 0,
      weld_count: count.input.value === "" ? 1 : Number(count.input.value),
      root_opening_in: Number(rootIn.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["weld_area_in2", "thickness_in", "weld_count", "root_opening_in"], r);
    if (r.error) { oPer.textContent = r.error; for (const o of [oTotal, oPreset]) o.textContent = "-"; return; }
    oPer.textContent = fmt(r.shrink_per_weld_in, 3) + " in";
    oTotal.textContent = fmt(r.total_shrink_in, 3) + " in";
    oPreset.textContent = "lay parts " + fmt(r.recommended_preset_in, 3) + " in wide";
  }, DEBOUNCE_MS);
  for (const f of [area, thickness, count, rootIn]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["weld-transverse-shrinkage"] = _v131renderWeldTransverseShrinkage;

// v132 weld-group-eccentric (Group E): eccentrically loaded fillet weld group, elastic method.
// dims: in { load_lb: M L T^-2, ecc_in: L, weld_len_in: L, separation_in: L, allow_per_16: M T^-2 } out: { total_weld_len_in: L, polar_moment_in3: L^3, direct_shear_lb_in: M T^-2, torsion_x_lb_in: M T^-2, torsion_y_lb_in: M T^-2, resultant_lb_in: M T^-2, req_leg_16: dimensionless }
export function computeWeldGroupEccentric({ load_lb = 0, ecc_in = 0, weld_len_in = 0, separation_in = 0, allow_per_16 = 928 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const P = Number(load_lb);
  const ecc = Number(ecc_in);
  const D = Number(weld_len_in);
  const B = Number(separation_in);
  const allow = Number(allow_per_16);
  if (!(P > 0)) return { error: "Load must be positive (lb)." };
  if (!(ecc >= 0)) return { error: "Eccentricity must be zero or positive (in)." };
  if (!(D > 0)) return { error: "Weld length must be positive (in)." };
  if (!(B > 0)) return { error: "Weld separation must be positive (in)." };
  if (!(allow > 0)) return { error: "Allowable per 1/16 in must be positive (lb/in)." };
  const Lw = 2 * D;
  const Ix = (D * D * D) / 6;
  const Iy = (D * B * B) / 2;
  const J = Ix + Iy;
  const fd = P / Lw;
  const T = P * ecc;
  const ftx = T * (D / 2) / J;
  const fty = T * (B / 2) / J;
  const fr = Math.sqrt(ftx * ftx + (fd + fty) * (fd + fty));
  const reqLeg16 = Math.ceil(fr / allow - 1e-9);
  return {
    total_weld_len_in: Lw,
    polar_moment_in3: J,
    direct_shear_lb_in: fd,
    torsion_x_lb_in: ftx,
    torsion_y_lb_in: fty,
    resultant_lb_in: fr,
    req_leg_16: reqLeg16,
    note: "Elastic (vector) method for two vertical fillet welds under in-plane eccentric load: the resultant unit force combines direct shear with the torsional components at the critical corner, and the required leg is the resultant / allowable (E70 ASD about 928 lb/in per 1/16 in). This is the conservative elastic method, not the AISC instantaneous-center tables; then check the AISC minimum fillet for the plate thickness. The engineer of record governs the connection.",
  };
}
export const weldGroupEccentricExample = { inputs: { load_lb: 12000, ecc_in: 6, weld_len_in: 10, separation_in: 4, allow_per_16: 928 } };

function _v132renderWeldGroupEccentric(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: AISC 360 / Steel Construction Manual Part 8 elastic (vector) method for eccentric weld groups, by name. Resultant = sqrt(f_tx2 + (f_d + f_ty)2); required leg = resultant / allowable. This is the conservative elastic method (not instantaneous-center), a screen; the engineer of record governs.";
  const load = makeNumber("In-plane load P (lb)", "wge-load", { step: "any", min: "0" });
  const ecc = makeNumber("Eccentricity from centroid (in)", "wge-ecc", { step: "any", min: "0" });
  const len = makeNumber("Length of each vertical weld (in)", "wge-len", { step: "any", min: "0" });
  const sep = makeNumber("Separation between welds (in)", "wge-sep", { step: "any", min: "0" });
  const allow = makeNumber("Allowable per 1/16 in leg (lb/in)", "wge-allow", { step: "any", min: "0", value: "928" });
  allow.input.value = "928";
  for (const f of [load, ecc, len, sep, allow]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { load.input.value = "12000"; ecc.input.value = "6"; len.input.value = "10"; sep.input.value = "4"; allow.input.value = "928"; update(); });
  const oJ = makeOutputLine(outputRegion, "Line polar moment J", "wge-out-j");
  const oFd = makeOutputLine(outputRegion, "Direct shear", "wge-out-fd");
  const oFr = makeOutputLine(outputRegion, "Resultant at critical corner", "wge-out-fr");
  const oLeg = makeOutputLine(outputRegion, "Required fillet leg", "wge-out-leg");
  const update = debounce(() => {
    const r = computeWeldGroupEccentric({
      load_lb: Number(load.input.value) || 0,
      ecc_in: ecc.input.value === "" ? 0 : Number(ecc.input.value),
      weld_len_in: Number(len.input.value) || 0,
      separation_in: Number(sep.input.value) || 0,
      allow_per_16: allow.input.value === "" ? 928 : Number(allow.input.value),
    }); stepsFor(outputRegion, inputRegion, ["load_lb", "ecc_in", "weld_len_in", "separation_in", "allow_per_16"], r);
    if (r.error) { oJ.textContent = r.error; for (const o of [oFd, oFr, oLeg]) o.textContent = "-"; return; }
    oJ.textContent = fmt(r.polar_moment_in3, 1) + " in3";
    oFd.textContent = fmt(r.direct_shear_lb_in, 0) + " lb/in";
    oFr.textContent = fmt(r.resultant_lb_in, 0) + " lb/in";
    oLeg.textContent = r.req_leg_16 + "/16 in (" + fmt(r.req_leg_16 / 16, 3) + " in)";
  }, DEBOUNCE_MS);
  for (const f of [load, ecc, len, sep, allow]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["weld-group-eccentric"] = _v132renderWeldGroupEccentric;

// v133 min-bend-radius (Group E): minimum inside bend radius from ductility.
// dims: in { thickness_in: L, elongation_pct: dimensionless } out: { r_over_t: dimensionless, r_min_in: L }
export function computeMinBendRadius({ thickness_in = 0, elongation_pct = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const thickness = Number(thickness_in);
  const elong = Number(elongation_pct);
  if (!(thickness > 0)) return { error: "Thickness must be positive (in)." };
  if (!(elong > 0 && elong <= 50)) return { error: "Elongation must be in (0, 50] percent." };
  const rOverT = 50 / elong - 1;
  const rMin = thickness * rOverT;
  return {
    r_over_t: rOverT,
    r_min_in: rMin,
    note: "Published forming-limit screen: minimum inside radius = thickness x (50 / %elongation - 1), with elongation the total percent in 2 in from the mill cert (A36 about 20). A bend across (transverse to) the rolling direction tolerates a tighter radius than one along it. The mill certificate, grain direction, the fabricator's press experience, and a test bend govern.",
  };
}
export const minBendRadiusExample = { inputs: { thickness_in: 0.25, elongation_pct: 20 } };

function _v133renderMinBendRadius(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: published forming-limit relation R_min = T x (50 / %elongation - 1), by name. The mill certificate, the bend orientation relative to the rolling direction, and a test bend govern; this is a screen.";
  const thickness = makeNumber("Plate / sheet thickness (in)", "mbr-thk", { step: "any", min: "0" });
  const elong = makeNumber("Elongation in 2 in (%)", "mbr-elong", { step: "any", min: "0" });
  for (const f of [thickness, elong]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { thickness.input.value = "0.25"; elong.input.value = "20"; update(); });
  const oRt = makeOutputLine(outputRegion, "Radius-to-thickness (R/T)", "mbr-out-rt");
  const oR = makeOutputLine(outputRegion, "Minimum inside radius", "mbr-out-r");
  const update = debounce(() => {
    const r = computeMinBendRadius({
      thickness_in: Number(thickness.input.value) || 0,
      elongation_pct: Number(elong.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["thickness_in", "elongation_pct"], r);
    if (r.error) { oRt.textContent = r.error; oR.textContent = "-"; return; }
    oRt.textContent = fmt(r.r_over_t, 2) + " T";
    oR.textContent = fmt(r.r_min_in, 3) + " in";
  }, DEBOUNCE_MS);
  for (const f of [thickness, elong]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["min-bend-radius"] = _v133renderMinBendRadius;

// v134 shrink-fit (Group G): interference shrink-fit heating / chilling temperature.
// dims: in { nominal_dia_in: L, interference_in: L, clearance_in: L, alpha_per_f: T^-1, ambient_f: T } out: { delta_t_f: T, heat_to_f: T, chill_to_f: T }
export function computeShrinkFit({ nominal_dia_in = 0, interference_in = 0, clearance_in = 0, alpha_per_f = 0.0000065, ambient_f = 70 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const dia = Number(nominal_dia_in);
  const interference = Number(interference_in);
  const clearance = Number(clearance_in);
  const alpha = Number(alpha_per_f);
  const ambient = Number(ambient_f);
  if (!(dia > 0)) return { error: "Nominal diameter must be positive (in)." };
  if (!(alpha > 0)) return { error: "Coefficient of thermal expansion must be positive (per degF)." };
  if (!(interference >= 0)) return { error: "Interference must be zero or positive (in)." };
  if (!(clearance >= 0)) return { error: "Assembly clearance must be zero or positive (in)." };
  if (!Number.isFinite(ambient)) return { error: "Ambient temperature must be a number (degF)." };
  const deltaT = (interference + clearance) / (alpha * dia);
  // Liquid nitrogen boils at -320 degF; a colder target cannot be reached by chilling the shaft.
  const chillOk = ambient - deltaT >= -320;
  return {
    delta_t_f: deltaT,
    heat_to_f: ambient + deltaT,
    chill_to_f: chillOk ? ambient - deltaT : null,
    note: (chillOk ? "" : "CHILLING ALONE CANNOT DO THIS FIT: it would take " + fmt(ambient - deltaT, 0) + " degF, colder than liquid nitrogen (-320 degF). Heat the outer part, or split the difference by heating the bore and chilling the shaft. ") + "Thermal-growth relation delta_dia = alpha x dia x delta_T (steel alpha about 6.5e-6 per degF). Heat the outer/bore part to heat_to, or chill the inner/shaft part to chill_to, to open the fit enough to assemble by hand. A chill below dry ice (-109 degF) needs liquid nitrogen. The alloy's published coefficient governs the number; the interference contact pressure (a separate Lame thick-cylinder check) and the engineer govern the joint's holding capacity -- this tile sizes only the assembly temperature.",
  };
}
export const shrinkFitExample = { inputs: { nominal_dia_in: 4.0, interference_in: 0.004, clearance_in: 0.002, alpha_per_f: 0.0000065, ambient_f: 70 } };

function _v134renderShrinkFit(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: first-principles thermal-expansion relation delta_dia = alpha x dia x delta_T, with steel alpha about 6.5e-6 per degF, by name. The published alloy coefficient and a separate interference-pressure (Lame) check govern; this tile sizes only the assembly temperature.";
  const dia = makeNumber("Nominal fit diameter (in)", "shf-dia", { step: "any", min: "0" });
  const interference = makeNumber("Diametral interference (in)", "shf-int", { step: "any", min: "0" });
  const clearance = makeNumber("Assembly clearance (in)", "shf-clr", { step: "any", min: "0", value: "0.002" });
  clearance.input.value = "0.002";
  const alpha = makeNumber("CTE (per °F)", "shf-alpha", { step: "any", min: "0", value: "0.0000065" });
  alpha.input.value = "0.0000065";
  const ambient = makeNumber("Ambient temperature (°F)", "shf-amb", { step: "any", value: "70" });
  ambient.input.value = "70";
  for (const f of [dia, interference, clearance, alpha, ambient]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { dia.input.value = "4.0"; interference.input.value = "0.004"; clearance.input.value = "0.002"; alpha.input.value = "0.0000065"; ambient.input.value = "70"; update(); });
  const oDt = makeOutputLine(outputRegion, "Required temperature change", "shf-out-dt");
  const oHeat = makeOutputLine(outputRegion, "Heat outer part to", "shf-out-heat");
  const oChill = makeOutputLine(outputRegion, "Or chill inner part to", "shf-out-chill");
  const update = debounce(() => {
    const r = computeShrinkFit({
      nominal_dia_in: Number(dia.input.value) || 0,
      interference_in: Number(interference.input.value) || 0,
      clearance_in: clearance.input.value === "" ? 0 : Number(clearance.input.value),
      alpha_per_f: alpha.input.value === "" ? 0.0000065 : Number(alpha.input.value),
      ambient_f: ambient.input.value === "" ? 70 : Number(ambient.input.value),
    }); stepsFor(outputRegion, inputRegion, ["nominal_dia_in", "interference_in", "clearance_in", "alpha_per_f", "ambient_f"], r);
    if (r.error) { oDt.textContent = r.error; for (const o of [oHeat, oChill]) o.textContent = "-"; return; }
    oDt.textContent = fmt(r.delta_t_f, 0) + " degF";
    oHeat.textContent = fmt(r.heat_to_f, 0) + " degF";
    oChill.textContent = r.chill_to_f === null ? "not reachable (colder than liquid nitrogen); heat the outer part" : fmt(r.chill_to_f, 0) + " degF" + (r.chill_to_f < -109 ? " (needs liquid nitrogen)" : "");
  }, DEBOUNCE_MS);
  for (const f of [dia, interference, clearance, alpha, ambient]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["shrink-fit"] = _v134renderShrinkFit;

// ===================== spec-v356..v358: welding process batch (Group E) =====================
// The process-planning numbers the weld-strength and cost tiles never give:
// the base-metal dilution of a deposit (v356), the passes and arc time to fill
// a groove (v357), and the travel speed for a target heat input (v358).

// dims: in { A_base: L^2, A_filler: L^2 } out: { dilution_pct: dimensionless, filler_share_pct: dimensionless }
export function computeWeldDilution({ A_base = 0, A_filler = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const ab = Number(A_base) || 0;
  const af = Number(A_filler) || 0;
  if (!(ab > 0)) return { error: "Melted base-metal area must be positive (in^2)." };
  if (!(af > 0)) return { error: "Filler (reinforcement) area must be positive (in^2)." };
  const dilution_pct = ab / (ab + af) * 100;
  const filler_share_pct = 100 - dilution_pct;
  return {
    dilution_pct, filler_share_pct,
    note: "Weld dilution = melted base-metal area / total deposit area, the fraction of the weld that is base metal rather than filler. It sets how much the base metal's chemistry shifts the deposit: a structural single-pass weld runs 30-40%, but a hardfacing or corrosion overlay is kept low (weave, buttering, lower current) so the overlay chemistry stays near the filler's. This is the cross-sectional area ratio; it does not itself compute the diluted alloy composition (that needs each metal's chemistry). A process aid; the WPS and the filler-metal data govern.",
  };
}
export const weldDilutionExample = { inputs: { A_base: 0.03, A_filler: 0.05 } };
function _v356renderWeldDilution(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: weld dilution = A_base / (A_base + A_filler), the standard welding-metallurgy definition (by name). Sets how far the base metal shifts the deposit chemistry; overlays are kept low-dilution. The WPS and the filler-metal data govern.";
  const ab = makeNumber("Melted base-metal (penetration) area (in²)", "wd-ab", { step: "any", min: "0" });
  const af = makeNumber("Filler (reinforcement) area (in²)", "wd-af", { step: "any", min: "0" });
  for (const f of [ab, af]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { ab.input.value = "0.03"; af.input.value = "0.05"; update(); });
  const oDil = makeOutputLine(outputRegion, "Dilution (base-metal share)", "wd-out-dil");
  const oFill = makeOutputLine(outputRegion, "Filler share", "wd-out-fill");
  const oNote = makeOutputLine(outputRegion, "Note", "wd-out-note");
  const update = debounce(() => {
    const r = computeWeldDilution({ A_base: Number(ab.input.value) || 0, A_filler: Number(af.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["A_base", "A_filler"], r);
    if (r.error) { oDil.textContent = r.error; oFill.textContent = "-"; oNote.textContent = ""; return; }
    oDil.textContent = fmt(r.dilution_pct, 1) + "%";
    oFill.textContent = fmt(r.filler_share_pct, 1) + "%";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [ab, af]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["weld-dilution"] = _v356renderWeldDilution;

// ===================== spec-v1209: diluted weld-deposit composition =====================
// The weld-dilution tile's own note names this gap: it "does not itself compute the diluted
// alloy composition (that needs each metal's chemistry)." This does. For any one alloy element,
// the as-deposited content is the dilution-weighted blend of the base metal and the filler:
//   deposit% = D * base% + (1 - D) * filler%,   D = dilution fraction (from the weld-dilution tile).
// The classic use is a corrosion or hardfacing overlay: dilution drags the first layer toward the
// base chemistry, which is why overlays use over-alloyed filler (e.g. 309 for a stainless first layer).
// dims: in { dilution_pct: dimensionless, base_pct: dimensionless, filler_pct: dimensionless } out: { deposit_pct: dimensionless, base_contribution_pct: dimensionless, filler_contribution_pct: dimensionless, shift_from_filler_pct: dimensionless }
export function computeWeldDepositComposition({ dilution_pct = 0, base_pct = 0, filler_pct = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const D = Number(dilution_pct) || 0;
  const base = Number(base_pct) || 0;
  const filler = Number(filler_pct) || 0;
  if (!(D >= 0 && D <= 100)) return { error: "Dilution must be between 0 and 100%." };
  if (!(base >= 0 && base <= 100)) return { error: "Base-metal element content must be between 0 and 100%." };
  if (!(filler >= 0 && filler <= 100)) return { error: "Filler element content must be between 0 and 100%." };
  const d = D / 100;
  const base_contribution_pct = d * base;
  const filler_contribution_pct = (1 - d) * filler;
  const deposit_pct = base_contribution_pct + filler_contribution_pct;
  const shift_from_filler_pct = deposit_pct - filler;
  if (![deposit_pct, base_contribution_pct, filler_contribution_pct, shift_from_filler_pct].every(Number.isFinite)) {
    return { error: "Deposit-composition math is not a finite value." };
  }
  return {
    deposit_pct, base_contribution_pct, filler_contribution_pct, shift_from_filler_pct,
    note: "The as-deposited content of one alloy element after dilution, the step the weld-dilution tile stops short of: deposit% = D x base% + (1 - D) x filler%, where D is the dilution fraction (the melted-base share, from the weld-dilution tile), base% is the element's content in the base metal, and filler% its content in the undiluted filler. Dilution drags the deposit toward the base chemistry -- the whole reason a stainless or nickel overlay uses an over-alloyed filler. A 309L filler at 23% Cr welded onto carbon steel (0% Cr) at 30% dilution deposits only 0.70 x 23 = 16.1% Cr, below the ~18% a 304-equivalent surface needs, which is why the first layer is run at low dilution (or a second layer is added) to bring the surface chemistry up. Run it for each critical element (C for cracking, Cr and Ni for corrosion or the ferrite number). One element, one pass, well-mixed pool; it does not predict microstructure, ferrite number, or hardness (a Schaeffler/WRC diagram uses these compositions). A process aid; the WPS, the filler certs, and the base-metal MTR govern.",
  };
}
export const weldDepositCompositionExample = { inputs: { dilution_pct: 30, base_pct: 0, filler_pct: 23 } };
function renderWeldDepositComposition(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: diluted weld-deposit composition, the standard welding-metallurgy mixing rule (by name): deposit% = D x base% + (1 - D) x filler%, with D the dilution fraction from the weld-dilution tile. One element, one pass, well-mixed pool; microstructure and ferrite come from a Schaeffler/WRC diagram, not this. The WPS, the filler certs, and the base-metal MTR govern.";
  const dil = makeNumber("Dilution D (%, from the weld-dilution tile)", "wdc-dil", { step: "any", min: "0", max: "100" });
  const base = makeNumber("Element content in base metal (%)", "wdc-base", { step: "any", min: "0", max: "100" });
  const filler = makeNumber("Element content in filler (%)", "wdc-filler", { step: "any", min: "0", max: "100" });
  for (const f of [dil, base, filler]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { dil.input.value = "30"; base.input.value = "0"; filler.input.value = "23"; update(); });
  const oDep = makeOutputLine(outputRegion, "Deposit content (as-welded)", "wdc-out-dep");
  const oSplit = makeOutputLine(outputRegion, "From base / from filler", "wdc-out-split");
  const oShift = makeOutputLine(outputRegion, "Shift from the filler nominal", "wdc-out-shift");
  const oNote = makeOutputLine(outputRegion, "Note", "wdc-out-note");
  const rd = (i) => (i.value === "" ? 0 : Number(i.value) || 0);
  const update = debounce(() => {
    const r = computeWeldDepositComposition({ dilution_pct: rd(dil.input), base_pct: rd(base.input), filler_pct: rd(filler.input) }); stepsFor(outputRegion, inputRegion, ["dilution_pct", "base_pct", "filler_pct"], r);
    if (r.error) { oDep.textContent = r.error; oSplit.textContent = "-"; oShift.textContent = "-"; oNote.textContent = ""; return; }
    oDep.textContent = fmt(r.deposit_pct, 3) + "%";
    oSplit.textContent = fmt(r.base_contribution_pct, 3) + "% / " + fmt(r.filler_contribution_pct, 3) + "%";
    oShift.textContent = (r.shift_from_filler_pct >= 0 ? "+" : "") + fmt(r.shift_from_filler_pct, 3) + "% vs filler " + fmt(rd(filler.input), 3) + "%";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [dil, base, filler]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["weld-deposit-composition"] = renderWeldDepositComposition;

// dims: in { A_groove: L^2, length_in: L, a_pass: L^2, dep_rate: M T^-1, density: M L^-3, op_factor: dimensionless } out: { passes: dimensionless, weight_lb: M, arc_h: T, total_h: T, total_min: T, arc_min: T }
export function computeWeldPassesArcTime({ A_groove = 0, length_in = 0, a_pass = 0, dep_rate = 0, density = 0.283, op_factor = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const ag = Number(A_groove) || 0;
  const len = Number(length_in) || 0;
  const ap = Number(a_pass) || 0;
  const dr = Number(dep_rate) || 0;
  // Until 2026-09-26 a negative density was silently replaced and an operating factor typed as a percent (40) passed.
  if (Number(density) < 0) return { error: "Metal density cannot be negative (lb/in^3)." };
  if (Number(op_factor) < 0 || Number(op_factor) > 1) return { error: "Operating factor is a fraction from 0 to 1 (enter 0.4, not 40)." };
  // A typed 0 or negative was quietly read as the default until 2026-11-15.
  if (density != null && density !== "" && !(Number(density) > 0)) return { error: "Density must be above 0 lb/in^3 (0.283 for steel)." };
  const dens = Number(density) > 0 ? Number(density) : 0.283;
  const of = Number(op_factor) || 0;
  if (!(ag > 0)) return { error: "Groove cross-sectional area must be positive (in^2)." };
  if (!(len > 0)) return { error: "Weld length must be positive (in)." };
  if (!(ap > 0)) return { error: "Area per pass must be positive (in^2)." };
  if (!(dr > 0)) return { error: "Deposition rate must be positive (lb/h)." };
  const passes = Math.ceil(ag / ap - 1e-9);
  const weight_lb = ag * len * dens;
  const arc_h = weight_lb / dr;
  const total_h = of > 0 ? arc_h / of : null;
  return {
    passes, weight_lb, arc_h, arc_min: arc_h * 60, total_h, total_min: total_h == null ? null : total_h * 60,
    note: "Weld-metal volume drives welding cost. Passes = ceil(groove area / area per pass); deposited weight = groove area x length x density (steel ~0.283 lb/in^3); arc-on time = weight / deposition rate; and with an operator (duty) factor, total shop time = arc time / factor. Doubling the groove doubles the passes and the arc time - the linear scaling behind weld cost. The operator factor (often 20-40% for manual work) captures the fit-up, repositioning, and slag time between arcs. A planning estimate; the WPS and the shop's measured rates govern.",
  };
}
export const weldPassesArcTimeExample = { inputs: { A_groove: 0.15, length_in: 12, a_pass: 0.03, dep_rate: 8, density: 0.283, op_factor: 0.40 } };
function _v357renderWeldPassesArcTime(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: passes = ceil(groove area / area per pass); deposited weight = area x length x density (steel ~0.283 lb/in^3); arc time = weight / deposition rate; total = arc / operator factor. Standard welding-cost estimating (by name). The WPS and the shop's measured rates govern.";
  const ag = makeNumber("Groove cross-sectional area (in²)", "wpa-ag", { step: "any", min: "0" });
  const len = makeNumber("Weld length (in)", "wpa-len", { step: "any", min: "0" });
  const ap = makeNumber("Area deposited per pass (in²)", "wpa-ap", { step: "any", min: "0" });
  const dr = makeNumber("Deposition rate (lb/h)", "wpa-dr", { step: "any", min: "0" });
  const dens = makeNumber("Weld-metal density (lb/in³, default 0.283)", "wpa-dens", { step: "any", min: "0" });
  const of = makeNumber("Operator/duty factor (0-1, optional)", "wpa-of", { step: "any", min: "0", max: "1" });
  for (const f of [ag, len, ap, dr, dens, of]) inputRegion.appendChild(f.wrap);
  dens.input.value = "0.283";
  attachExampleButton(inputRegion, () => { ag.input.value = "0.15"; len.input.value = "12"; ap.input.value = "0.03"; dr.input.value = "8"; dens.input.value = "0.283"; of.input.value = "0.40"; update(); });
  const oPasses = makeOutputLine(outputRegion, "Passes", "wpa-out-p");
  const oWeight = makeOutputLine(outputRegion, "Deposited weight", "wpa-out-w");
  const oArc = makeOutputLine(outputRegion, "Arc-on time", "wpa-out-a");
  const oTotal = makeOutputLine(outputRegion, "Total shop time", "wpa-out-t");
  const oNote = makeOutputLine(outputRegion, "Note", "wpa-out-note");
  const update = debounce(() => {
    const r = computeWeldPassesArcTime({ A_groove: Number(ag.input.value) || 0, length_in: Number(len.input.value) || 0, a_pass: Number(ap.input.value) || 0, dep_rate: Number(dr.input.value) || 0, density: dens.input.value === "" ? undefined : Number(dens.input.value), op_factor: Number(of.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["A_groove", "length_in", "a_pass", "dep_rate", "density", "op_factor"], r);
    if (r.error) { oPasses.textContent = r.error; oWeight.textContent = "-"; oArc.textContent = "-"; oTotal.textContent = "-"; oNote.textContent = ""; return; }
    oPasses.textContent = String(r.passes);
    oWeight.textContent = fmt(r.weight_lb, 3) + " lb";
    oArc.textContent = fmt(r.arc_min, 1) + " min (" + fmt(r.arc_h, 3) + " h)";
    oTotal.textContent = r.total_min == null ? "(enter an operator factor)" : fmt(r.total_min, 1) + " min";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [ag, len, ap, dr, dens, of]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["weld-passes-arc-time"] = _v357renderWeldPassesArcTime;

// dims: in { V_volts: M L^2 T^-3 I^-1, I_amps: I, eta: dimensionless, HI_kjin: M L T^-2 } out: { travel_speed_ipm: L T^-1, hi_check: M L T^-2 }
// AWS D1.1 (Table 4.5 note) and ASME IX QW-409.1(a) compute heat input as 60 E I / V with NO
// arc efficiency, so a WPS heat-input limit is on that basis and eta defaults to 1.0. The EN 1011-1
// thermal-efficiency factors (0.8 GMAW / SMAW, 0.6 GTAW, 1.0 SAW) give an "effective" heat input
// for EN-basis limits only. (Until 2026-09-24 eta defaulted to 0.8, so the travel speed delivered
// 1.25x a code-basis limit.)
export function computeWeldTravelSpeed({ V_volts = 0, I_amps = 0, eta = 1.0, HI_kjin = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const v = Number(V_volts) || 0;
  const i = Number(I_amps) || 0;
  const e = Number(eta) || 0;
  const hi = Number(HI_kjin) || 0;
  if (!(v > 0)) return { error: "Arc voltage must be positive (V)." };
  if (!(i > 0)) return { error: "Welding current must be positive (A)." };
  if (!(e > 0 && e <= 1)) return { error: "Arc efficiency must be in (0, 1]." };
  if (!(hi > 0)) return { error: "Target heat input must be positive (kJ/in)." };
  const travel_speed_ipm = (60 * v * i * e) / (1000 * hi);
  if (!Number.isFinite(travel_speed_ipm) || travel_speed_ipm <= 0) return { error: "Travel speed is not valid." };
  // Back-check: heat input at this travel speed reproduces the target.
  const hi_check = (60 * v * i * e) / (1000 * travel_speed_ipm);
  return {
    travel_speed_ipm, hi_check,
    note: "Travel speed for a target heat input: TS = (60 x V x I x eta) / (1000 x HI). AWS D1.1 and ASME IX compute heat input with NO efficiency term, so against a code-basis WPS limit keep eta = 1; use the EN 1011-1 thermal efficiency (0.8 GMAW and SMAW, 0.6 GTAW, 1.0 SAW) only for an EN-basis limit. Travel at or ABOVE this to hold the heat input at or UNDER the target - a lower heat-input ceiling forces a faster travel, the inverse TS-HI relationship a welder uses to trade travel speed for HAZ control and to meet a WPS's heat-input limit. Slowing down at the same volts and amps raises the heat input. A process aid; the qualified WPS governs the allowable range.",
  };
}
export const weldTravelSpeedExample = { inputs: { V_volts: 24, I_amps: 200, eta: 1.0, HI_kjin: 40 } };
function _v358renderWeldTravelSpeed(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: heat input HI = 60 E I / (1000 TS) per AWS D1.1 and ASME IX QW-409.1(a), which carry no arc efficiency (eta = 1), solved for travel speed; for an EN-basis limit, EN 1011-1 thermal efficiency eta (0.8 GMAW/SMAW, 0.6 GTAW, 1.0 SAW), by name. Travel at or above the result to stay at or under the target HI. The qualified WPS governs the allowable range.";
  const v = makeNumber("Arc voltage (V)", "wts-v", { step: "any", min: "0" });
  const i = makeNumber("Welding current (A)", "wts-i", { step: "any", min: "0" });
  const e = makeNumber("Arc efficiency (1 for AWS/ASME limits; EN 1011-1: 0.8 GMAW, 0.6 GTAW, 1.0 SAW)", "wts-e", { step: "any", min: "0", max: "1" });
  const hi = makeNumber("Target heat input (kJ/in)", "wts-hi", { step: "any", min: "0" });
  for (const f of [v, i, e, hi]) inputRegion.appendChild(f.wrap);
  e.input.value = "1";
  attachExampleButton(inputRegion, () => { v.input.value = "24"; i.input.value = "200"; e.input.value = "1"; hi.input.value = "40"; update(); });
  const oTS = makeOutputLine(outputRegion, "Travel speed (at or above)", "wts-out-ts");
  const oNote = makeOutputLine(outputRegion, "Note", "wts-out-note");
  const update = debounce(() => {
    const r = computeWeldTravelSpeed({ V_volts: Number(v.input.value) || 0, I_amps: Number(i.input.value) || 0, eta: Number(e.input.value) || 0, HI_kjin: Number(hi.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["V_volts", "I_amps", "eta", "HI_kjin"], r);
    if (r.error) { oTS.textContent = r.error; oNote.textContent = ""; return; }
    oTS.textContent = fmt(r.travel_speed_ipm, 2) + " in/min";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [v, i, e, hi]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["weld-travel-speed"] = _v358renderWeldTravelSpeed;

// =====================================================================
// spec-v802 - Group E: coil / roll stock length (sheet-metal, cable, strip)
// The annulus identity L = pi (OD^2 - ID^2) / (4 t); first-principles.
// =====================================================================

// dims: in { outside_diameter_in: L, inside_diameter_in: L, material_thickness_in: L } out: { length_in: L, length_ft: L }
export function computeCoilLength({ outside_diameter_in = 0, inside_diameter_in = 0, material_thickness_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const od = Number(outside_diameter_in) || 0;
  const id = Number(inside_diameter_in) || 0;
  const t = Number(material_thickness_in) || 0;
  if (!(od > 0)) return { error: "Coil outside diameter must be positive (in)." };
  if (!(id >= 0)) return { error: "Core (inside) diameter must be non-negative (in)." };
  if (!(od > id)) return { error: "Coil outside diameter must exceed the core diameter." };
  if (!(t > 0)) return { error: "Material thickness must be positive (in)." };
  const length_in = Math.PI * (od * od - id * id) / (4 * t);
  const length_ft = length_in / 12;
  if (![length_in, length_ft].every(Number.isFinite)) return { error: "Coil-length math is not a finite value." };
  return {
    length_in, length_ft,
    note: "Coil/roll stock length from the annulus identity. The wound material, seen end-on, is an annulus of area pi/4 (OD^2 - ID^2); unwound it is a strip of the same cross-section = length x thickness, so L = pi (OD^2 - ID^2) / (4 t). OD is the full coil outside diameter, ID the core (mandrel) diameter, and t the material thickness -- all in the same units. Halving the thickness doubles the length wound to the same coil OD. Exact for a tightly wound coil with no air gaps or telescoping; the usable length runs slightly short after the last wrap and any core stub. A layout aid; weigh or measure-off to confirm before a critical cut.",
  };
}
export const coilLengthExample = { inputs: { outside_diameter_in: 48, inside_diameter_in: 16, material_thickness_in: 0.024 } };
function _v802renderCoilLength(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Coil / roll stock length from the annulus identity L = pi (OD^2 - ID^2) / (4 t), for coil outside diameter OD, core diameter ID, and material thickness t (same units). First-principles. A layout aid; measure or weigh to confirm before a critical cut.";
  const od = makeNumber("Coil outside diameter OD (in)", "coil-od", { step: "any", min: "0" });
  const id = makeNumber("Core / mandrel diameter ID (in)", "coil-id", { step: "any", min: "0" });
  const t = makeNumber("Material thickness t (in)", "coil-t", { step: "any", min: "0" });
  for (const f of [od, id, t]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { od.input.value = "48"; id.input.value = "16"; t.input.value = "0.024"; update(); });
  const oFt = makeOutputLine(outputRegion, "Coil length", "coil-out-ft");
  const oIn = makeOutputLine(outputRegion, "Coil length (in)", "coil-out-in");
  const oNote = makeOutputLine(outputRegion, "Note", "coil-out-n");
  const update = debounce(() => {
    const r = computeCoilLength({ outside_diameter_in: Number(od.input.value) || 0, inside_diameter_in: Number(id.input.value) || 0, material_thickness_in: Number(t.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["outside_diameter_in", "inside_diameter_in", "material_thickness_in"], r);
    if (r.error) { oFt.textContent = r.error; oIn.textContent = "-"; oNote.textContent = ""; return; }
    oFt.textContent = fmt(r.length_ft, 1) + " ft";
    oIn.textContent = fmt(r.length_in, 0) + " in";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [od, id, t]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["coil-length"] = _v802renderCoilLength;

// ===================== spec-v909: bar / tube stock cut list yield =====================
// dims: in { stock_length_in: L, piece_length_in: L, kerf_in: L, pieces_needed: dimensionless } out: { pieces_per_stick: dimensionless, drop_per_stick_in: L, sticks_needed: dimensionless, total_stock_in: L, yield_pct: dimensionless }
export function computeBarstockCutlist({ stock_length_in = 240, piece_length_in = 14.5, kerf_in = 0.125, pieces_needed = 100 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(stock_length_in > 0)) return { error: "Stock length must be positive (in)." };
  if (!(piece_length_in > 0)) return { error: "Piece length must be positive (in)." };
  if (kerf_in < 0) return { error: "Kerf cannot be negative (in)." };
  if (!(pieces_needed > 0)) return { error: "Pieces needed must be positive." };
  // N pieces from one stick take N-1 internal saw cuts, so N pieces + (N-1) kerfs must fit:
  // N (piece + kerf) - kerf <= stock, i.e. N <= (stock + kerf) / (piece + kerf).
  const pieces_per_stick = Math.floor((stock_length_in + kerf_in) / (piece_length_in + kerf_in) + 1e-9);
  if (pieces_per_stick < 1) return { error: "Piece plus kerf is longer than the stock: no piece fits." };
  const material_per_stick = pieces_per_stick * piece_length_in + (pieces_per_stick - 1) * kerf_in;
  const drop_per_stick_in = stock_length_in - material_per_stick;
  const sticks_needed = Math.ceil(pieces_needed / pieces_per_stick - 1e-9);
  const total_stock_in = sticks_needed * stock_length_in;
  const yield_pct = (pieces_needed * piece_length_in) / total_stock_in * 100;
  if (![pieces_per_stick, drop_per_stick_in, sticks_needed, total_stock_in, yield_pct].every(Number.isFinite)) return { error: "Cut-list math is not a finite value." };
  return {
    pieces_per_stick,
    drop_per_stick_in,
    sticks_needed,
    total_stock_in,
    yield_pct,
    note: "N pieces per stick take N-1 internal saw cuts (one kerf between pieces); the drop is the usable remnant left on each stick. Mixed-length nesting, end trim, and clamping loss are not modeled; the cut list and saw govern. A material-ordering estimate.",
  };
}

export const barstockCutlistExample = { inputs: { stock_length_in: 240, piece_length_in: 14.5, kerf_in: 0.125, pieces_needed: 100 } };

function _v909renderBarstockCutlist(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: cut-list yield identity by name. pieces per stick = floor( (stock + kerf) / (piece + kerf) ); drop = stock - [pieces x piece + (pieces - 1) x kerf]; sticks = ceil(pieces needed / pieces per stick). N pieces take N-1 internal saw cuts.";
  const sl = makeNumber("Stock length (in)", "bcl-sl", { step: "any", min: "0" });
  const pl = makeNumber("Cut piece length (in)", "bcl-pl", { step: "any", min: "0" });
  const kf = makeNumber("Saw kerf (in)", "bcl-kf", { step: "any", min: "0" });
  const pn = makeNumber("Pieces needed", "bcl-pn", { step: "1", min: "0" });
  for (const f of [sl, pl, kf, pn]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { sl.input.value = "240"; pl.input.value = "14.5"; kf.input.value = "0.125"; pn.input.value = "100"; update(); });
  const oPer = makeOutputLine(outputRegion, "Pieces per stick", "bcl-out-per");
  const oSticks = makeOutputLine(outputRegion, "Sticks to buy", "bcl-out-sticks");
  const oDrop = makeOutputLine(outputRegion, "Drop per stick", "bcl-out-drop");
  const oYield = makeOutputLine(outputRegion, "Material yield", "bcl-out-yield");
  const update = debounce(() => {
    const r = computeBarstockCutlist({
      stock_length_in: sl.input.value === "" ? 240 : Number(sl.input.value), piece_length_in: pl.input.value === "" ? 14.5 : Number(pl.input.value),
      kerf_in: kf.input.value === "" ? 0.125 : Number(kf.input.value), pieces_needed: pn.input.value === "" ? 100 : Number(pn.input.value),
    }); stepsFor(outputRegion, inputRegion, ["stock_length_in", "piece_length_in", "kerf_in", "pieces_needed"], r);
    if (r.error) { oPer.textContent = r.error; oSticks.textContent = "-"; oDrop.textContent = "-"; oYield.textContent = "-"; return; }
    oPer.textContent = fmt(r.pieces_per_stick, 0) + " per stick";
    oSticks.textContent = fmt(r.sticks_needed, 0) + " " + (fmt(r.sticks_needed, 0) === "1" ? "stick" : "sticks");
    oDrop.textContent = fmt(r.drop_per_stick_in, 2) + " in";
    oYield.textContent = fmt(r.yield_pct, 1) + "%";
  }, DEBOUNCE_MS);
  for (const f of [sl, pl, kf, pn]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["barstock-cutlist"] = _v909renderBarstockCutlist;

// ===================== spec-v912: dished tank / vessel head volume =====================
// Standard F&D (torispherical, crown radius D, knuckle 0.06 D): 0.08100 D^3 (Perry; Chemical
// Engineering, Sept. 2011, Table 3; confirmed by numerical integration). Was 0.0847 until 2026-09-25.
const _VESSEL_HEAD_COEF = { elliptical: Math.PI / 24, fd: 0.0810, hemispherical: Math.PI / 12 };
// dims: in { inside_diameter_in: L, head_type: dimensionless, straight_flange_in: L } out: { head_volume_in3: L^3, head_volume_gal: L^3, total_volume_gal: L^3, head_depth_in: L }
export function computeVesselHeadVolume({ inside_diameter_in = 48, head_type = "elliptical", straight_flange_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(inside_diameter_in > 0)) return { error: "Inside diameter must be positive (in)." };
  if (straight_flange_in < 0) return { error: "Straight flange cannot be negative (in)." };
  // An unknown head_type was quietly read as the default until 2026-11-15.
  if (head_type != null && head_type !== "" && !Object.hasOwn(_VESSEL_HEAD_COEF, head_type)) return { error: "Head type must be one of: " + Object.keys(_VESSEL_HEAD_COEF).join(", ") + "." };
  const coef = _VESSEL_HEAD_COEF[head_type] || _VESSEL_HEAD_COEF.elliptical;
  const D = inside_diameter_in;
  // Head bulge volume: 2:1 elliptical = pi D^3/24; hemispherical = pi D^3/12; ASME F&D ~ 0.0810 D^3 (standard).
  const head_volume_in3 = coef * D * D * D;
  const straight_flange_in3 = Math.PI / 4 * D * D * straight_flange_in;
  const total_in3 = head_volume_in3 + straight_flange_in3;
  const head_volume_gal = head_volume_in3 / 231;
  const total_volume_gal = total_in3 / 231;
  // Inside head depth (dish depth): D/4 for 2:1 elliptical, D/2 for hemispherical, ~0.169 D for standard F&D.
  const head_depth_in = head_type === "hemispherical" ? D / 2 : head_type === "fd" ? 0.169 * D : D / 4;
  if (![head_volume_in3, head_volume_gal, total_volume_gal, head_depth_in].every(Number.isFinite)) return { error: "Head-volume math is not a finite value." };
  return {
    head_volume_in3,
    head_volume_gal,
    total_volume_gal,
    head_depth_in,
    note: "Volume of one dished head (the bulge past the tangent line), plus any straight-flange (cylindrical skirt) section. 2:1 semi-elliptical = pi D^3/24; hemispherical = pi D^3/12; ASME flanged-and-dished (torispherical) ~ 0.0810 D^3 for the standard crown = D, knuckle = 0.06 D geometry -- the F&D figure is an approximation, the exact volume needs the actual crown and knuckle radii. Two heads make a tank's end allowance; add the straight-shell volume separately. The head manufacturer's stamped dimensions govern.",
  };
}

export const vesselHeadVolumeExample = { inputs: { inside_diameter_in: 48, head_type: "elliptical", straight_flange_in: 0 } };

function _v912renderVesselHeadVolume(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: dished-head volume geometry by name. 2:1 semi-elliptical head = pi D^3/24; hemispherical = pi D^3/12; ASME flanged-and-dished (torispherical) ~ 0.0810 D^3 (standard crown/knuckle, approximate); straight flange = pi/4 D^2 x length. US gallons = in^3 / 231.";
  const dia = makeNumber("Inside diameter (in)", "vhv-dia", { step: "any", min: "0" });
  const ht = makeSelect("Head type", "vhv-ht", [
    { value: "elliptical", label: "2:1 semi-elliptical", selected: true },
    { value: "fd", label: "ASME flanged & dished (approx)" },
    { value: "hemispherical", label: "Hemispherical" },
  ]);
  const sf = makeNumber("Straight flange (in)", "vhv-sf", { step: "any", min: "0" });
  for (const f of [dia, ht, sf]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { dia.input.value = "48"; ht.select.value = "elliptical"; sf.input.value = "0"; update(); });
  const oHead = makeOutputLine(outputRegion, "One head volume", "vhv-out-head");
  const oTotal = makeOutputLine(outputRegion, "Head + straight flange", "vhv-out-total");
  const oDepth = makeOutputLine(outputRegion, "Inside dish depth", "vhv-out-depth");
  const update = debounce(() => {
    const r = computeVesselHeadVolume({
      inside_diameter_in: dia.input.value === "" ? 48 : Number(dia.input.value), head_type: ht.select.value,
      straight_flange_in: sf.input.value === "" ? 0 : Number(sf.input.value),
    }); stepsFor(outputRegion, inputRegion, ["inside_diameter_in", "head_type", "straight_flange_in"], r);
    if (r.error) { oHead.textContent = r.error; oTotal.textContent = "-"; oDepth.textContent = "-"; return; }
    oHead.textContent = fmt(r.head_volume_gal, 2) + " gal (" + fmt(r.head_volume_in3, 0) + " in3)";
    oTotal.textContent = fmt(r.total_volume_gal, 2) + " gal";
    oDepth.textContent = fmt(r.head_depth_in, 2) + " in";
  }, DEBOUNCE_MS);
  for (const f of [dia, sf]) f.input.addEventListener("input", update);
  ht.select.addEventListener("change", update);
}
FAB_RENDERERS["vessel-head-volume"] = _v912renderVesselHeadVolume;

// ===================== spec-v962: sheet-metal bend springback =====================
// dims: in { tool_radius_in: L, thickness_in: L, yield_strength_psi: M L^-1 T^-2, modulus_psi: M L^-1 T^-2 } out: { springback_factor_ks: dimensionless, final_radius_in: L, radius_growth_pct: dimensionless }
export function computeBendSpringback({ tool_radius_in = 1.0, thickness_in = 0.1, yield_strength_psi = 50000, modulus_psi = 29000000 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(tool_radius_in > 0)) return { error: "Tool (inside) bend radius must be positive (in)." };
  if (!(thickness_in > 0)) return { error: "Material thickness must be positive (in)." };
  if (!(yield_strength_psi > 0)) return { error: "Yield strength must be positive (psi)." };
  if (!(modulus_psi > 0)) return { error: "Elastic modulus must be positive (psi)." };
  // Machinery's Handbook springback: Ks = Ri/Rf = 4 x^3 - 3 x + 1, with x = Ri x yield / (E x thickness).
  const x = tool_radius_in * yield_strength_psi / (modulus_psi * thickness_in);
  // 4x^3-3x+1 = (2x-1)^2 (x+1), so it is only monotone (and physical) for x < 0.5; beyond that the springback
  // formula is out of its valid small-elastic-strain range.
  if (!(x < 0.5)) return { error: "Springback relation is out of range (x = Ri x yield / (E x thickness) must be < 0.5; the radius is too large or the material too springy for this thickness)." };
  const springback_factor_ks = 4 * Math.pow(x, 3) - 3 * x + 1;
  if (!(springback_factor_ks > 0)) return { error: "Springback relation is out of range (no positive springback factor)." };
  const final_radius_in = tool_radius_in / springback_factor_ks;
  const radius_growth_pct = 100 * (final_radius_in - tool_radius_in) / tool_radius_in;
  if (![springback_factor_ks, final_radius_in].every(Number.isFinite)) return { error: "Springback math is not a finite value." };
  return {
    springback_factor_ks,
    final_radius_in,
    radius_growth_pct,
    note: "How much a sheet-metal bend springs OPEN when the tooling is released, by the Machinery's Handbook springback relation Ks = Ri/Rf = 4 x^3 - 3 x + 1, where x = Ri x yield strength / (E x thickness), Ri is the tool (inside) radius, and E is the elastic modulus (~29-30e6 psi steel, ~10e6 aluminum). Elastic recovery makes the released radius Rf = Ri / Ks LARGER than the radius held in the die, and the included angle opens the same way, so the brake operator must OVERBEND -- form to a tighter radius and a smaller angle than the target so the part relaxes onto it. A 1 in tool radius in 0.1 in, 50 ksi steel gives Ks 0.948, so the radius springs from 1.0 to 1.05 in (about 5%); a high-yield or aluminum part (higher yield/E) springs back more, a thicker part less. The exact overbend also depends on the tooling (air bend vs bottoming vs coining -- coining sets the radius and nearly eliminates springback), the grain direction, and the press, so the first article is confirmed against a protractor and radius gauge and the setup trimmed. A screen; the material certificate, the tooling method, and a test bend govern the actual overbend.",
  };
}

export const bendSpringbackExample = { inputs: { tool_radius_in: 1.0, thickness_in: 0.1, yield_strength_psi: 50000, modulus_psi: 29000000 } };

function _v962renderBendSpringback(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: sheet-metal bend springback (Machinery's Handbook), by name. Ks = Ri/Rf = 4 x^3 - 3 x + 1, x = Ri x yield / (E x thickness); released radius Rf = Ri/Ks (larger than the tool radius). E ~ 29-30e6 psi steel, ~10e6 aluminum. Air-bend basis; coining nearly eliminates springback. The material cert, tooling method, and a test bend govern the overbend.";
  const rr = makeNumber("Tool (inside) bend radius (in)", "bsb-rr", { step: "any", min: "0" });
  const tt = makeNumber("Material thickness (in)", "bsb-tt", { step: "any", min: "0" });
  const yy = makeNumber("Yield strength (psi)", "bsb-yy", { step: "any", min: "0" });
  const ee = makeNumber("Elastic modulus (psi, ~29e6 steel)", "bsb-ee", { step: "any", min: "0" });
  for (const f of [rr, tt, yy, ee]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { rr.input.value = "1.0"; tt.input.value = "0.1"; yy.input.value = "50000"; ee.input.value = "29000000"; update(); });
  const oK = makeOutputLine(outputRegion, "Springback factor Ks", "bsb-out-k");
  const oR = makeOutputLine(outputRegion, "Released (final) radius", "bsb-out-r");
  const update = debounce(() => {
    const r = computeBendSpringback({
      tool_radius_in: rr.input.value === "" ? 1.0 : Number(rr.input.value), thickness_in: tt.input.value === "" ? 0.1 : Number(tt.input.value),
      yield_strength_psi: yy.input.value === "" ? 50000 : Number(yy.input.value), modulus_psi: ee.input.value === "" ? 29000000 : Number(ee.input.value),
    }); stepsFor(outputRegion, inputRegion, ["tool_radius_in", "thickness_in", "yield_strength_psi", "modulus_psi"], r);
    if (r.error) { oK.textContent = r.error; oR.textContent = "-"; return; }
    oK.textContent = fmt(r.springback_factor_ks, 4) + " (Ri/Rf)";
    oR.textContent = fmt(r.final_radius_in, 4) + " in (from " + fmt(Number(rr.input.value) || 1, 3) + " in tool, +" + fmt(r.radius_growth_pct, 1) + "%)";
  }, DEBOUNCE_MS);
  for (const f of [rr, tt, yy, ee]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["bend-springback"] = _v962renderBendSpringback;

// --- spec-v1127: mixed-length bar nesting (cutting stock) ---
// barstock-cutlist handles ONE piece length and says so: "Mixed-length nesting, end trim,
// and clamping loss are not modeled." A real cut list is several lengths at once, and then
// the question stops being division and becomes packing: which pieces share a stick. The
// classic and near-optimal heuristic is first-fit-decreasing - sort the pieces longest
// first and drop each into the first stick it fits, opening a new stick only when none has
// room. Longest-first matters: the big pieces are the ones with no flexibility, so placing
// them while every stick is still empty leaves the short ones to fill the gaps they leave.
// Kerf is charged per CUT, and a stick that is cut to its very end takes one fewer kerf
// than a stick with drop left over, which is the detail hand estimates usually miss.
// dims: in { cut_list: dimensionless, stock_length_in: L, kerf_in: L, end_trim_in: L } out: { sticks: dimensionless, total_pieces: dimensionless, total_stock_in: L, total_piece_in: L, total_kerf_in: L, total_drop_in: L, yield_pct: dimensionless, longest_drop_in: L, size_count: dimensionless, total_trim_in: L, usable_in: L, theoretical_min_sticks: dimensionless }
export function computeBarNesting({ cut_list = "", stock_length_in = 240, kerf_in = 0.125, end_trim_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const stock = Number(stock_length_in) || 0;
  const kerf = Number(kerf_in) || 0;
  const trim = Number(end_trim_in) || 0;
  if (!(stock > 0)) return { error: "Stock length must be positive (in)." };
  if (kerf < 0) return { error: "Kerf cannot be negative (in)." };
  if (trim < 0) return { error: "End trim cannot be negative (in)." };
  const usable = stock - trim;
  if (!(usable > 0)) return { error: "End trim consumes the whole stick - no usable length left." };

  const lines = String(cut_list || "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { error: "Enter a cut list, one line per size as length,quantity." };
  const pieces = [];
  for (const line of lines) {
    const parts = line.split(/[,\s]+/).filter(Boolean);
    if (parts.length < 2) return { error: "Each line needs a length and a quantity: " + line };
    // "62,4,38,6" on one line used to keep the first pair and drop the rest (an under-order).
    if (parts.length > 2) return { error: "One size per line as length,quantity; put each size on its own line: " + line };
    const len = Number(parts[0]);
    const qty = Number(parts[1]);
    if (!Number.isFinite(len) || !(len > 0)) return { error: "Piece length must be a positive number: " + line };
    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty < 1) return { error: "Quantity must be a whole number of 1 or more: " + line };
    if (len > usable) return { error: aFig(len, true) + " in piece does not fit " + aFig(usable) + " in usable stick." };
    for (let i = 0; i < qty; i++) pieces.push(len);
    if (pieces.length > 5000) return { error: "Cut list is too large for this tool (over 5,000 pieces)." };
  }

  // First-fit-decreasing. A stick holds `used` inches of pieces plus the kerf for each cut
  // already made; adding one more piece to a non-empty stick costs a kerf as well.
  pieces.sort((a, b) => b - a);
  const bins = [];
  for (const len of pieces) {
    let placed = false;
    for (const bin of bins) {
      const cost = len + (bin.parts.length > 0 ? kerf : 0);
      if (bin.used + cost <= usable + 1e-9) { bin.used += cost; bin.parts.push(len); placed = true; break; }
    }
    if (!placed) bins.push({ used: len, parts: [len] });
  }

  const sticks = bins.length;
  const total_pieces = pieces.length;
  const total_piece_in = pieces.reduce((a, b) => a + b, 0);
  const total_kerf_in = bins.reduce((a, b) => a + Math.max(0, b.parts.length - 1) * kerf, 0);
  const total_trim_in = sticks * trim;
  const total_stock_in = sticks * stock;
  const total_drop_in = total_stock_in - total_piece_in - total_kerf_in - total_trim_in;
  const yield_pct = (total_piece_in / total_stock_in) * 100;
  const drops = bins.map((b) => usable - b.used);
  const longest_drop_in = drops.reduce((a, b) => Math.max(a, b), 0);
  const patterns = bins.map((b, i) => ({ stick: i + 1, parts: b.parts.slice(), drop_in: usable - b.used }));
  // Every stick must hold at least the longest piece, so this is a hard floor no packing beats.
  const theoretical_min_sticks = Math.ceil((total_piece_in + Math.max(0, total_pieces - sticks) * kerf) / usable - 1e-9);
  const at_theoretical_min = sticks <= theoretical_min_sticks;

  const patternSummary = patterns.slice(0, 12).map((p) => {
    const counts = new Map();
    for (const v of p.parts) counts.set(v, (counts.get(v) || 0) + 1);
    return "#" + p.stick + ": " + [...counts.entries()].map(([len, n]) => n + " x " + len).join(" + ") + " (drop " + p.drop_in.toFixed(2) + ")";
  }).join("; ");

  const note = total_pieces + " pieces in " + lines.length + " size" + (lines.length === 1 ? "" : "s") + " nest into " + sticks + " stick" + (sticks === 1 ? "" : "s") + " of " + stock + " in"
    + (trim > 0 ? " (" + usable.toFixed(2) + " in usable after " + trim + " in of end trim per stick)" : "") + ", at " + yield_pct.toFixed(1) + "% yield. "
    + "Pattern" + (patterns.length > 12 ? "s (first 12)" : "s") + " - " + patternSummary + ". "
    + "The method is first-fit-decreasing: sort longest first, drop each piece into the first stick it fits, open a new stick only when none has room. Longest-first is what makes it work - the big pieces have the least flexibility, so they get placed while every stick is still empty and the short ones fill the gaps they leave. "
    + "Kerf is charged per CUT, not per piece: " + total_kerf_in.toFixed(2) + " in total, and a stick cut clean to its end takes one fewer kerf than a stick with drop left, which is the detail a hand estimate usually misses. "
    + "Of " + total_stock_in.toFixed(1) + " in bought, " + total_piece_in.toFixed(1) + " in is finished part, " + total_kerf_in.toFixed(2) + " in is sawdust" + (trim > 0 ? ", " + total_trim_in.toFixed(1) + " in is end trim" : "") + ", and " + total_drop_in.toFixed(1) + " in is drop. The longest single drop is " + longest_drop_in.toFixed(2) + " in - worth checking against the cut list before it goes in the rack. "
    + (at_theoretical_min ? "This packing is at the material lower bound, so no rearrangement saves a stick. " : "A lower bound on the material says " + theoretical_min_sticks + " stick" + (theoretical_min_sticks === 1 ? "" : "s") + " might be possible; first-fit-decreasing is a heuristic, not an optimum, and on some lists a hand rearrangement or a true cutting-stock solver does better. ")
    + "Not modeled: clamping and chuck loss, grain or finish direction, mill tolerance on the stock length, reusable drop from a previous job, or nesting across different stock sizes. Verify the pattern against the saw setup before cutting. A material-ordering aid; the cut list and the shop govern.";

  return { sticks, total_pieces, size_count: lines.length, usable_in: usable, total_stock_in, total_piece_in, total_kerf_in, total_trim_in, total_drop_in, yield_pct, longest_drop_in, theoretical_min_sticks, at_theoretical_min, patterns, note };
}

export const barNestingExample = { inputs: { cut_list: "62,4\n38,6\n27,9\n14.5,12", stock_length_in: 240, kerf_in: 0.125, end_trim_in: 1 } };

function _v1127renderBarNesting(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: one-dimensional cutting-stock packed by the first-fit-decreasing heuristic - sort the pieces longest first, place each in the first stick with room, open a new stick only when none fits. Kerf is charged per CUT, so a stick holding n pieces takes n-1 kerfs and a stick cut clean to its end takes one fewer than a stick with drop remaining. End trim is deducted from every stick before packing. First-fit-decreasing is a heuristic and not guaranteed optimal; the tile reports a material lower bound alongside its answer and says plainly when the packing is already at it. Not modeled: clamping and chuck loss, grain or finish direction, mill tolerance on stock length, reusable drop from earlier jobs, or nesting across different stock sizes. A material-ordering aid; the cut list and the shop govern.";
  const list = makeTextarea("Cut list, one line per size as length,quantity", "bn-list", { rows: "5" });
  list.input.value = barNestingExample.inputs.cut_list;
  inputRegion.appendChild(list.wrap);
  const stock = makeNumber("Stock length (in)", "bn-stock", { step: "any", min: "0" });
  const kerf = makeNumber("Saw kerf (in)", "bn-kerf", { step: "any", min: "0" });
  const trim = makeNumber("End trim per stick (in)", "bn-trim", { step: "any", min: "0" });
  for (const f of [stock, kerf, trim]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { list.input.value = barNestingExample.inputs.cut_list; stock.input.value = "240"; kerf.input.value = "0.125"; trim.input.value = "1"; update(); });
  const oSticks = makeOutputLine(outputRegion, "Sticks required", "bn-out-sticks");
  const oYield = makeOutputLine(outputRegion, "Yield", "bn-out-yield");
  const oSplit = makeOutputLine(outputRegion, "Where the material goes", "bn-out-split");
  const oDrop = makeOutputLine(outputRegion, "Longest single drop", "bn-out-drop");
  const oPat = makeOutputLine(outputRegion, "Cutting patterns", "bn-out-pat");
  const oNote = makeOutputLine(outputRegion, "Note", "bn-out-note");
  const update = debounce(() => {
    const r = computeBarNesting({ cut_list: list.input.value, stock_length_in: Number(stock.input.value) || 0, kerf_in: Number(kerf.input.value) || 0, end_trim_in: Number(trim.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["cut_list", "stock_length_in", "kerf_in", "end_trim_in"], r);
    if (r.error) { oSticks.textContent = r.error; oYield.textContent = "-"; oSplit.textContent = "-"; oDrop.textContent = "-"; oPat.textContent = "-"; oNote.textContent = "-"; return; }
    oSticks.textContent = r.sticks + " (" + r.total_pieces + " " + (r.total_pieces === 1 ? "piece" : "pieces") + " in " + r.size_count + " " + (r.size_count === 1 ? "size" : "sizes") + ")" + (r.at_theoretical_min ? " - at the material lower bound" : ", lower bound " + r.theoretical_min_sticks);
    oYield.textContent = fmt(r.yield_pct, 1) + "%";
    oSplit.textContent = fmt(r.total_piece_in, 1) + " in part / " + fmt(r.total_kerf_in, 2) + " in kerf / " + fmt(r.total_trim_in, 1) + " in trim / " + fmt(r.total_drop_in, 1) + " in drop of " + fmt(r.total_stock_in, 1) + " in bought";
    oDrop.textContent = fmt(r.longest_drop_in, 2) + " in";
    oPat.textContent = r.patterns.slice(0, 12).map((p) => "#" + p.stick + ": " + p.parts.join(" + ") + " (drop " + fmt(p.drop_in, 2) + ")").join("  |  ") + (r.patterns.length > 12 ? "  |  ..." : "");
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  list.input.addEventListener("input", update);
  for (const f of [stock, kerf, trim]) f.input.addEventListener("input", update);
}
FAB_RENDERERS["bar-nesting"] = _v1127renderBarNesting;

// =====================================================================
// spec-v1257: sheet-metal / plate gauge -> decimal thickness (sheet-metal-gauge)
// A gauge number means a different thickness by material. Standard (uncoated)
// steel uses the Manufacturers' Standard Gage (MSG, fixed by the U.S. Act of
// Congress of March 3, 1893; thickness = weight_lb_ft2 / 41.82). Galvanized
// steel (GSG) is MSG plus the zinc coating. Aluminum / brass / copper follow
// the Brown & Sharpe geometric formula t = 0.005 x 92^((36 - n)/39) in - the
// same relation the awg-wire-geometry tile uses. Public-domain reference.
// =====================================================================
const _MSG_STEEL_IN = { 3: 0.2391, 4: 0.2242, 5: 0.2092, 6: 0.1943, 7: 0.1793, 8: 0.1644, 9: 0.1495, 10: 0.1345, 11: 0.1196, 12: 0.1046, 13: 0.0897, 14: 0.0747, 15: 0.0673, 16: 0.0598, 17: 0.0538, 18: 0.0478, 19: 0.0418, 20: 0.0359, 21: 0.0329, 22: 0.0299, 23: 0.0269, 24: 0.0239, 25: 0.0209, 26: 0.0179, 27: 0.0164, 28: 0.0149, 29: 0.0135, 30: 0.0120 };
// Galvanized Sheet Gage: MSG plus about 0.0037 in of zinc. Until 2026-09-18
// this table held the 1893 U.S. Standard Gauge FRACTIONS for iron plate
// (16 ga = 1/16 = 0.0625) -- up to 20% thin at the duct gauges (30 ga 0.0125
// where galvanized is 0.0157). Values as the published galvanized gauge charts print.
const _GSG_GALV_IN = { 8: 0.1681, 9: 0.1532, 10: 0.1382, 11: 0.1233, 12: 0.1084, 13: 0.0934, 14: 0.0785, 15: 0.0710, 16: 0.0635, 17: 0.0575, 18: 0.0516, 19: 0.0456, 20: 0.0396, 21: 0.0366, 22: 0.0336, 23: 0.0306, 24: 0.0276, 25: 0.0247, 26: 0.0217, 27: 0.0202, 28: 0.0187, 29: 0.0172, 30: 0.0157 };
// dims: in { gauge: dimensionless, material: dimensionless } out: { thickness_in: L, thickness_mm: L, gauge: dimensionless }
export function computeSheetMetalGauge({ gauge = 0, material = "steel" } = {}) {
  const _g = _finiteGuard({ gauge }); if (_g) return _g;
  const n = Math.round(Number(gauge) || 0);
  // 16.5 used to round to 17 ga, the THINNER sheet, without saying so.
  if (Math.abs(Number(gauge) - n) > 1e-9) return { error: "Gauge is a whole number (16, not 16.5)." };
  const mat = String(material);
  if (mat !== "steel" && mat !== "galvanized" && mat !== "aluminum") return { error: "Material must be steel, galvanized, or aluminum." };
  let thickness_in;
  if (mat === "steel") {
    if (!(n >= 3 && n <= 30)) return { error: "Standard-steel gauge must be a whole number 3 to 30 (Manufacturers' Standard Gage)." };
    thickness_in = _MSG_STEEL_IN[n];
  } else if (mat === "galvanized") {
    if (!(n >= 8 && n <= 30)) return { error: "Galvanized-steel gauge must be a whole number 8 to 30 (thinner than 8 ga is not a standard galvanized sheet gauge)." };
    thickness_in = _GSG_GALV_IN[n];
  } else {
    if (!(n >= 3 && n <= 30)) return { error: "Aluminum (Brown & Sharpe) gauge must be a whole number 3 to 30." };
    thickness_in = 0.005 * Math.pow(92, (36 - n) / 39);
  }
  if (!Number.isFinite(thickness_in)) return { error: "No standard thickness for that gauge and material." };
  const thickness_mm = thickness_in * 25.4;
  return {
    thickness_in, thickness_mm, gauge: n, material: mat,
    note: "The decimal thickness of a sheet-metal or plate gauge, which differs by MATERIAL - the mistake behind a mis-ordered sheet. Standard (uncoated) steel uses the Manufacturers' Standard Gage (MSG), fixed by the U.S. Act of Congress of March 3, 1893, where the thickness is the sheet weight divided by 41.82 lb/ft^2 per inch (16 ga = 0.0598 in, 14 ga = 0.0747 in, 10 ga = 0.1345 in). Galvanized steel (GSG) uses the same gauge number but reads a few thousandths thicker because the published thickness includes the zinc coating (16 ga galvanized = 0.0635 in against 0.0598 in uncoated). Aluminum, brass, and copper follow the Brown & Sharpe (American Wire Gage) geometric formula t = 0.005 x 92^((36 - n)/39) in, so 16 ga aluminum is 0.0508 in - noticeably thinner than 16 ga steel. Higher gauge numbers are always thinner. Stainless sheet is commonly specified by MSG (close to the steel column) but some mills use their own gauge, so confirm against the mill certificate. A reference; the material spec and a caliper govern the delivered sheet.",
  };
}
export const sheetMetalGaugeExample = { inputs: { gauge: 16, material: "steel" } };
function _renderSheetMetalGauge(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: sheet-metal gauge to decimal thickness - standard (uncoated) steel by the Manufacturers' Standard Gage (MSG, U.S. Act of Congress March 3, 1893; thickness = weight/41.82); galvanized (GSG) = MSG plus the zinc coating; aluminum/brass/copper by the Brown & Sharpe geometric formula t = 0.005 x 92^((36 - n)/39) in (the same relation the awg-wire-geometry tile uses), by name; public-domain. Stainless is commonly MSG but some mills differ. A reference; the material spec and a caliper govern the delivered sheet.";
  const g = makeNumber("Gauge number", "smg-g", { min: "0", step: "1" });
  const mat = makeSelect("Material", "smg-mat", [
    { value: "steel", label: "Standard steel (MSG)", selected: true },
    { value: "galvanized", label: "Galvanized steel (GSG)" },
    { value: "aluminum", label: "Aluminum / brass / copper (B&S)" },
  ]);
  for (const f of [g, mat]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { g.input.value = "16"; mat.select.value = "steel"; update(); });
  const oIn = makeOutputLine(outputRegion, "Decimal thickness", "smg-out-in");
  const oNote = makeOutputLine(outputRegion, "Note", "smg-out-note");
  const update = debounce(() => {
    const r = computeSheetMetalGauge({ gauge: Number(g.input.value) || 0, material: mat.select.value }); stepsFor(outputRegion, inputRegion, ["gauge", "material"], r);
    if (r.error) { oIn.textContent = r.error; oNote.textContent = ""; return; }
    oIn.textContent = fmt(r.thickness_in, 4) + " in (" + fmt(r.thickness_mm, 2) + " mm)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  g.input.addEventListener("input", update);
  mat.select.addEventListener("change", update);
}
FAB_RENDERERS["sheet-metal-gauge"] = _renderSheetMetalGauge;

// ===========================================================================
// spec-v1404, v1410, v1412: the fabrication and welding third of the
// 2026-08-26 trade-expansion Group E band. See specs/scope-trade-expansion.md.
// (Drilling, band sawing, and counterboring live in calc-machining.js.)
// ===========================================================================

// Compact renderer factory, copied from the sibling calc-firesprinkler.js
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

// ===================== spec-v1404: tube bend wall thinning =====================
// dims: in { od_in: L, wall_in: L, clr_in: L, bend_angle_deg: dimensionless } out: { bend_ratio: dimensionless, d_over_t: dimensionless, wall_after_in: L, thinning_pct: dimensionless, arc_length_in: L }
export function computeTubeBendWallThinning({ od_in = 0, wall_in = 0, clr_in = 0, bend_angle_deg = 90 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(od_in > 0)) return { error: "Tube outside diameter must be positive." };
  if (!(wall_in > 0)) return { error: "Wall thickness must be positive." };
  if (!(wall_in < od_in / 2)) return { error: "Wall thickness must be less than the tube radius." };
  if (!(clr_in > od_in / 2)) return { error: "Centerline bend radius must exceed the tube radius, or the bend closes on itself." };
  if (!(bend_angle_deg > 0 && bend_angle_deg <= 360)) return { error: "Bend angle must be above 0 and at most 360 degrees." };
  // Thinning depends ONLY on the ratio of bend radius to tube radius -- not on the material
  // and not on the bend angle.
  const bend_ratio = clr_in / od_in;
  const d_over_t = od_in / wall_in;
  const wall_after_in = wall_in * clr_in / (clr_in + od_in / 2);
  const thinning_pct = (1 - clr_in / (clr_in + od_in / 2)) * 100;
  const arc_length_in = clr_in * bend_angle_deg * Math.PI / 180;
  const mandrel_advisory = bend_ratio < 2 && d_over_t > 15
    ? "TIGHT and thin: below about 2D on a high D/t tube a mandrel and a wiper die are needed to keep the tube from collapsing or wrinkling on the inside"
    : bend_ratio < 2
      ? "tight bend: below about 2D, a mandrel is usually required"
      : d_over_t > 30
        ? "thin shell: a D/t above about 30 buckles rather than bends, and wants a mandrel even on an open radius"
        : "inside the range that bends without a mandrel on most tooling";
  if (![bend_ratio, d_over_t, wall_after_in, thinning_pct, arc_length_in].every(Number.isFinite)) return { error: "Tube-bending math is not a finite value." };
  return {
    bend_ratio,
    d_over_t,
    wall_after_in,
    thinning_pct,
    arc_length_in,
    mandrel_advisory,
    note: "How much a tube's outside wall thins in a bend, and the two ratios that decide whether the bend is makeable. Bending stretches the outside of a bend and compresses the inside. Taking the neutral axis at the centerline, the outer fiber is stretched in proportion to how far it sits outside that centerline and the wall thins by the same proportion -- so the thinning depends ONLY on the ratio of the bend radius to the tube radius, not on the material and not on the bend angle. Two ratios do the work. R/D is how tight the bend is: at 3D the thinning is modest, at 1.5D it is severe, and below about 2D on thin wall a mandrel and a wiper die are needed to keep the tube from collapsing or wrinkling on the inside. D/t is how thin the tube is relative to its diameter, and a high D/t tube is a thin shell that buckles rather than bends. Together they are the two axes of every tube-bending capability chart. A 2.0 in OD tube with a 0.120 in wall bent 90 degrees on a 3.0 in centerline radius is a 1.5D bend at D/t 16.7, and the wall goes to 0.090 in -- a quarter of it gone -- over a 4.71 in arc. Open the bend to 6.0 in and the same tube thins only to 0.1029 in, 14.3%, for a bend that takes twice the space, which is the trade on every job and why 3D is the default when the package allows it. The consequence downstream is pressure rating: a pressure calculation done on the nominal wall is wrong for a bent tube, because the thinned outer wall is the governing section. A geometric estimate; the bender's own capability chart, a measured first article, and the applicable piping code govern.",
  };
}

export const tubeBendWallThinningExample = { inputs: { od_in: 2.0, wall_in: 0.120, clr_in: 3.0, bend_angle_deg: 90 } };

FAB_RENDERERS["tube-bend-wall-thinning"] = _simpleRenderer({
  citation: "Citation: tube bend wall thinning from the neutral-axis-at-centerline geometry -- wall after = wall x CLR / (CLR + OD/2), so the thinning depends only on the radius ratio -- by name; public bending geometry, and the R/D and D/t ratios are the two axes of every bender's published capability chart, cited not reproduced. The bender's capability chart, a measured first article, and the applicable piping code govern.",
  example: tubeBendWallThinningExample.inputs,
  fields: [
    { key: "od_in", label: "Tube outside diameter (in)", kind: "number" },
    { key: "wall_in", label: "Wall thickness (in)", kind: "number" },
    { key: "clr_in", label: "Centerline bend radius (in)", kind: "number" },
    { key: "bend_angle_deg", label: "Bend angle (deg)", kind: "number", whenBlank: 90 },
  ],
  outputs: [
    { key: "r", id: "tbwt-out-r", label: "Bend ratio", value: (r) => fmt(r.bend_ratio, 2) + "D" },
    { key: "t", id: "tbwt-out-t", label: "D/t ratio", value: (r) => fmt(r.d_over_t, 1) },
    { key: "w", id: "tbwt-out-w", label: "Wall at the outside of the bend", value: (r) => fmt(r.wall_after_in, 4) + " in (" + fmt(r.thinning_pct, 1) + " % thinner)" },
    { key: "a", id: "tbwt-out-a", label: "Arc length of the bend", value: (r) => fmt(r.arc_length_in, 2) + " in" },
    { key: "m", id: "tbwt-out-m", label: "Mandrel advisory", value: (r) => r.mandrel_advisory },
    { key: "n", id: "tbwt-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeTubeBendWallThinning,
});

// ===================== spec-v1410: weld cooling time t8/5 =====================
// dims: in { heat_input_kj_mm: M L T^-2, preheat_c: T, thickness_mm: L, f2: dimensionless, f3: dimensionless } out: { t85_3d_s: T, t85_2d_s: T, transition_mm: L, governing_s: T }
export function computeWeldCoolingRateT85({ heat_input_kj_mm = 0, preheat_c = 20, thickness_mm = 0, f2 = 1.0, f3 = 1.0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null, and Number(null) is 0 C; 0 C is a real reading, so a blank cannot stand in for it.
  if ([preheat_c].some((x) => x === null || x === "")) return { error: "Enter the preheat / interpass temperature (C)." };
  if (!(heat_input_kj_mm > 0)) return { error: "Heat input must be positive." };
  if (!(thickness_mm > 0)) return { error: "Plate thickness must be positive." };
  if (!(f2 > 0 && f3 > 0)) return { error: "Joint shape factors must be positive." };
  if (!(preheat_c < 500)) return { error: "Preheat must be below 500 C, the bottom of the 800-500 C window this measures." };
  // In a THICK plate heat escapes in three dimensions and thickness stops mattering; in a
  // THIN plate flow is two-dimensional, cooling is SLOWER, and it goes as 1/d^2.
  const a3 = 1 / (500 - preheat_c) - 1 / (800 - preheat_c);
  const a2 = 1 / (500 - preheat_c) ** 2 - 1 / (800 - preheat_c) ** 2;
  const t85_3d_s = (6700 - 5 * preheat_c) * heat_input_kj_mm * a3 * f3;
  const t85_2d_s = (4300 - 4.3 * preheat_c) * 1e5 * heat_input_kj_mm ** 2 / thickness_mm ** 2 * a2 * f2;
  // The two expressions cross at the transition thickness; each governs on its own side,
  // which is equivalently to say the LARGER of the two is the real one.
  const transition_mm = Math.sqrt((4300 - 4.3 * preheat_c) * 1e5 * heat_input_kj_mm ** 2 * a2 * f2 / ((6700 - 5 * preheat_c) * heat_input_kj_mm * a3 * f3));
  const two_dimensional = thickness_mm < transition_mm;
  const governing_s = Math.max(t85_2d_s, t85_3d_s);
  const regime = two_dimensional
    ? "two-dimensional (the plate is THIN for this heat input, below the transition, and cools more slowly than the thick-plate figure)"
    : "three-dimensional (the plate is THICK for this heat input, above the transition, and the thickness no longer matters)";
  if (![t85_3d_s, t85_2d_s, transition_mm, governing_s].every(Number.isFinite)) return { error: "Cooling-time math is not a finite value." };
  return {
    t85_3d_s,
    t85_2d_s,
    transition_mm,
    governing_s,
    two_dimensional,
    regime,
    note: "The cooling time through the 800 to 500 degree Celsius window, which is where austenite transforms and where a weld's final microstructure -- its hardness, its toughness, and its susceptibility to hydrogen cracking -- is decided. Cool too fast and the result is untempered martensite; cool too slowly and grain growth costs toughness. Every lever a welding procedure pulls -- heat input, preheat, interpass temperature -- is pulled to land this number in the right window. The two regimes are the part that is easy to get wrong. In a thick plate the heat escapes into three dimensions and the thickness stops mattering, so the cooling time is independent of it. In a thin plate the heat has nowhere to go through the thickness, the flow is two-dimensional, cooling is SLOWER, and it depends on one over the thickness squared, which is sharp. The two expressions cross at a transition thickness and each governs on its own side, which is the same as saying the larger of the two is the real one. At 1.0 kJ/mm with no preheat the thick-plate figure is 5.29 s, and a 10 mm plate is below the 14.7 mm transition so two-dimensional flow governs at 11.4 s -- more than twice as long. A 20 mm plate is above the transition and the 3D figure of 5.29 s governs instead. Getting the regime backward on that example is a factor of two in either direction. Preheat is the other lever: raising it from 20 to 150 C takes the thick-plate time from 5.29 to 7.85 s, a 48% slower cool from preheat alone, which is exactly what preheat is for. An engineering estimate; the welding procedure specification, the carbon-equivalent screen, and a qualified welding engineer govern.",
  };
}

export const weldCoolingRateT85Example = { inputs: { heat_input_kj_mm: 1.0, preheat_c: 20, thickness_mm: 10, f2: 1.0, f3: 1.0 } };

FAB_RENDERERS["weld-cooling-rate-t85"] = _simpleRenderer({
  citation: "Citation: the t8/5 weld cooling-time model in its two- and three-dimensional heat-flow forms, with the transition thickness where they cross, by name -- the formulation published in EN 1011-2 and the standard welding-metallurgy references, cited and not reproduced. Heat input in kJ/mm, temperatures in degrees Celsius and thickness in millimetres, which is the notation this model is universally written in. The welding procedure specification, the carbon-equivalent screen, and a qualified welding engineer govern.",
  example: weldCoolingRateT85Example.inputs,
  fields: [
    { key: "heat_input_kj_mm", label: "Heat input Q (kJ/mm, after process efficiency)", kind: "number" },
    { key: "preheat_c", label: "Preheat / interpass temperature (deg C)", kind: "number", default: 20, required: true, attrs: { step: "any" } },
    { key: "thickness_mm", label: "Plate thickness (mm, the t8/5 model is metric)", kind: "number" },
    { key: "f2", label: "Two-dimensional joint shape factor F2", kind: "number", whenBlank: 1 },
    { key: "f3", label: "Three-dimensional joint shape factor F3", kind: "number", whenBlank: 1 },
  ],
  outputs: [
    { key: "g", id: "wt85-out-g", label: "Governing cooling time", value: (r) => fmt(r.governing_s, 2) + " s" },
    { key: "r", id: "wt85-out-r", label: "Regime", value: (r) => r.regime },
    { key: "d", id: "wt85-out-d", label: "Three-dimensional value", value: (r) => fmt(r.t85_3d_s, 2) + " s" },
    { key: "w", id: "wt85-out-w", label: "Two-dimensional value", value: (r) => fmt(r.t85_2d_s, 2) + " s" },
    { key: "t", id: "wt85-out-t", label: "Transition thickness", value: (r) => fmt(r.transition_mm, 2) + " mm" },
    { key: "n", id: "wt85-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeWeldCoolingRateT85,
});

// spec-v1946: minimum preheat by the CET method (EN 1011-2 Annex C, Method B; Uwer and Hohne), as
// published by Dillinger: CET = C + (Mn + Mo)/10 + (Cr + Cu)/20 + Ni/40 (wt %), Tp (degC) = 697 CET + 160 tanh(d/35)
// + 62 HD^0.35 + (53 CET - 32) Q - 328, d plate thickness (mm), HD diffusible hydrogen (ml/100 g), Q effective heat
// input (kJ/mm). Valid for CET 0.2-0.5, d 10-90 mm, HD 1-20, Q 0.5-4.0. carbon-equivalent gives only a CE band.
// dims: in { c: dimensionless, mn: dimensionless, mo: dimensionless, cr: dimensionless, cu: dimensionless, ni: dimensionless, thickness_in: L, hydrogen_ml_100g: dimensionless, arc_energy_kj_in: M L T^-2, arc_efficiency: dimensionless } out: { cet: dimensionless, preheat_c: T, preheat_f: T, heat_input_kj_mm: M L T^-2, thickness_mm: L }
export function computeWeldPreheatCet({ c = 0, mn = 0, mo = 0, cr = 0, cu = 0, ni = 0, thickness_in = 0, hydrogen_ml_100g = 5, arc_energy_kj_in = 0, arc_efficiency = 0.8 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const el = [c, mn, mo, cr, cu, ni].map((x) => Number(x) || 0);
  if (el.some((x) => x < 0)) return { error: "Element contents cannot be negative (weight percent)." };
  const [C, Mn, Mo, Cr, Cu, Ni] = el;
  const t = Number(thickness_in) || 0, HD = Number(hydrogen_ml_100g) || 0, E = Number(arc_energy_kj_in) || 0, eta = Number(arc_efficiency) || 0;
  if (!(eta > 0 && eta <= 1)) return { error: "Arc efficiency must be above 0 and at most 1 (EN 1011-1: 0.8 SMAW and GMAW, 0.6 GTAW, 1.0 SAW)." };
  const cet = C + (Mn + Mo) / 10 + (Cr + Cu) / 20 + Ni / 40;
  const d = t * 25.4;
  const Q = (E * eta) / 25.4;
  if (!(cet >= 0.2 && cet <= 0.5)) return { error: "CET " + cet.toFixed(3) + " is outside the 0.20-0.50% range the method covers." };
  if (!(d >= 10 && d <= 90)) return { error: "Thickness must be 10 to 90 mm (0.39 to 3.54 in) for this method." };
  if (!(HD >= 1 && HD <= 20)) return { error: "Diffusible hydrogen must be 1 to 20 ml/100 g (about 5 for low-hydrogen SMAW, 3 for GMAW)." };
  if (!(Q >= 0.5 && Q <= 4.0)) return { error: "Effective heat input " + Q.toFixed(2) + " kJ/mm is outside 0.5-4.0 kJ/mm (12.7-101.6 kJ/in after efficiency)." };
  const preheat_c = 697 * cet + 160 * Math.tanh(d / 35) + 62 * Math.pow(HD, 0.35) + (53 * cet - 32) * Q - 328;
  const preheat_f = preheat_c * 9 / 5 + 32;
  if (![cet, preheat_c, preheat_f].every(Number.isFinite)) return { error: "Preheat math is not a finite value; check the inputs." };
  return {
    cet, preheat_c, preheat_f, heat_input_kj_mm: Q, thickness_mm: d,
    note: "The minimum preheat (and interpass) temperature to avoid hydrogen cracking by the CET method of EN 1011-2 (Annex C, Method B), as Dillinger publishes it: CET = C + (Mn + Mo)/10 + (Cr + Cu)/20 + Ni/40, then Tp = 697 CET + 160 tanh(d/35) + 62 HD^0.35 + (53 CET - 32) Q - 328 degC, with the thickness d in mm, the diffusible hydrogen HD in ml/100 g, and the effective heat input Q = arc energy x efficiency in kJ/mm. Higher heat input LOWERS the required preheat (slower cooling), thicker plate raises it (the effect flattens above about 60 mm), and wetter consumables raise it sharply. A result at or below the shop temperature means no preheat is needed beyond keeping the steel dry and above freezing. The method covers CET 0.20-0.50, 10-90 mm, 1-20 ml/100 g, and 0.5-4.0 kJ/mm and returns an error outside them. This is the European method; an AWS D1.1 job uses its own prequalified preheat table or Annex H. A screen; the WPS and the steel maker govern.",
  };
}
export const weldPreheatCetExample = { inputs: { c: 0.18, mn: 1.4, mo: 0, cr: 0, cu: 0.2, ni: 0.1, thickness_in: 1.25, hydrogen_ml_100g: 5, arc_energy_kj_in: 40, arc_efficiency: 0.8 } };
FAB_RENDERERS["weld-preheat-cet"] = _simpleRenderer({
  citation: "Citation: minimum preheat by the CET method of EN 1011-2 Annex C (Method B), as published by Dillinger: CET = C + (Mn + Mo)/10 + (Cr + Cu)/20 + Ni/40; Tp = 697 CET + 160 tanh(d/35) + 62 HD^0.35 + (53 CET - 32) Q - 328 degC (d mm, HD ml/100 g, Q kJ/mm), valid CET 0.20-0.50, d 10-90 mm, HD 1-20, Q 0.5-4.0. A screen; the WPS governs.",
  example: weldPreheatCetExample.inputs,
  fields: [
    { key: "c", label: "Carbon C (wt %)", kind: "number" },
    { key: "mn", label: "Manganese Mn (wt %)", kind: "number" },
    { key: "mo", label: "Molybdenum Mo (wt %)", kind: "number" },
    { key: "cr", label: "Chromium Cr (wt %)", kind: "number" },
    { key: "cu", label: "Copper Cu (wt %)", kind: "number" },
    { key: "ni", label: "Nickel Ni (wt %)", kind: "number" },
    { key: "thickness_in", label: "Plate thickness (in)", kind: "number" },
    { key: "hydrogen_ml_100g", label: "Diffusible hydrogen (ml/100 g; 5 low-hydrogen SMAW, 3 GMAW)", kind: "number", default: 5, attrs: { min: "0", step: "any", value: "5" } },
    { key: "arc_energy_kj_in", label: "Arc energy (kJ/in)", kind: "number" },
    { key: "arc_efficiency", label: "Arc efficiency (EN 1011-1: 0.8 SMAW/GMAW, 0.6 GTAW, 1.0 SAW)", kind: "number", default: 0.8, attrs: { min: "0", step: "any", value: "0.8" } },
  ],
  outputs: [
    { key: "t", id: "wpc-out-t", label: "Minimum preheat", value: (r) => fmt(r.preheat_f, 0) + " °F (" + fmt(r.preheat_c, 0) + " °C)" },
    { key: "c", id: "wpc-out-c", label: "CET", value: (r) => fmt(r.cet, 3) + "%" },
    { key: "q", id: "wpc-out-q", label: "Effective heat input and thickness", value: (r) => fmt(r.heat_input_kj_mm, 2) + " kJ/mm; " + fmt(r.thickness_mm, 1) + " mm" },
    { key: "n", id: "wpc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeWeldPreheatCet,
});

// ===================== spec-v1412: interpass temperature window =====================
// dims: in { tau_min: T, ambient_f: T, preheat_min_f: T, interpass_max_f: T, current_temp_f: T, restart_temp_f: T, elapsed_min: T } out: { idle_allowance_min: T, required_wait_min: T, temp_at_elapsed_f: T }
export function computeInterpassTemperatureControl({ tau_min = 0, ambient_f = 70, preheat_min_f = 0, interpass_max_f = 0, current_temp_f = 0, restart_temp_f = 0, elapsed_min = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null, and Number(null) is 0 F; 0 F is a real reading, so a blank cannot stand in for it.
  if ([ambient_f].some((x) => x === null || x === "")) return { error: "Enter the ambient temperature (F)." };
  if (!(tau_min > 0)) return { error: "Joint time constant must be positive." };
  if (!Number.isFinite(ambient_f)) return { error: "Ambient temperature must be a finite number." };
  if (!(preheat_min_f > ambient_f)) return { error: "The preheat minimum must be above ambient, or the joint never falls below it." };
  if (!(interpass_max_f > preheat_min_f)) return { error: "The interpass maximum must be above the preheat minimum -- they are the two ends of one window." };
  if (!(current_temp_f > ambient_f)) return { error: "The current joint temperature must be above ambient." };
  if (!(restart_temp_f >= preheat_min_f && restart_temp_f <= interpass_max_f)) return { error: "The restart temperature must sit inside the window, from the preheat minimum up to the interpass maximum -- the procedure forbids welding outside it." };
  if (!(elapsed_min >= 0)) return { error: "Elapsed time cannot be negative." };
  // Newtonian cooling toward ambient. tau is a property of THIS joint -- its mass, its
  // section, its exposure -- and it has to be measured, not assumed.
  const idle_allowance_min = current_temp_f > preheat_min_f
    ? tau_min * Math.log((current_temp_f - ambient_f) / (preheat_min_f - ambient_f))
    : 0;
  // The wait runs from where the joint IS. Until 2026-10-01 it ran from the
  // interpass maximum whatever the joint read, so 800 F and 500 F got the same
  // wait and a joint already inside the window was told to wait.
  const required_wait_min = current_temp_f > restart_temp_f && current_temp_f > interpass_max_f
    ? tau_min * Math.log((current_temp_f - ambient_f) / (restart_temp_f - ambient_f))
    : 0;
  const temp_at_elapsed_f = ambient_f + (current_temp_f - ambient_f) * Math.exp(-elapsed_min / tau_min);
  const inside_window = current_temp_f >= preheat_min_f && current_temp_f <= interpass_max_f;
  const status = inside_window
    ? "inside the window: welding may proceed, with " + fmt(idle_allowance_min, 1) + " min of idle before the joint drops below preheat and has to be reheated"
    : current_temp_f < preheat_min_f
      ? "BELOW the preheat minimum: reheat before welding, or the procedure is violated and hydrogen cracking risk rises"
      : "ABOVE the interpass maximum: wait before the next pass, or the cooling time stretches and grain growth costs toughness";
  if (![idle_allowance_min, required_wait_min, temp_at_elapsed_f].every(Number.isFinite)) return { error: "Interpass-temperature math is not a finite value." };
  return {
    idle_allowance_min,
    required_wait_min,
    temp_at_elapsed_f,
    inside_window,
    status,
    note: "How long a welder can stop before a joint needs reheating, and how long to wait after a pass that ran hot. Preheat and interpass are a window rather than two separate rules, and the welder lives inside it: below the preheat minimum, hydrogen cracking risk rises and the procedure is violated, and above the interpass maximum the cooling time stretches, grain growth costs toughness, and the procedure is violated in the other direction. Both limits come from the welding procedure specification. The two outputs answer the two questions that actually arise on a heavy weldment. The idle allowance is how long a welder can stop -- for a fit-up, for a grind, for a break -- before the joint drops below preheat, and it is usually shorter than people expect. The required wait is the other case: a pass ran hot, the joint is at or over the interpass maximum, and welding cannot resume until it comes down. A joint with a measured time constant of 12 min in a 70 F shop, on a procedure calling for 200 F preheat and a 500 F interpass maximum, gives about 6.8 min of idle after a pass that ended at 300 F, and a pass that ended at 600 F, over the 500 F maximum, waits about 2.5 min to come back to 500 F -- waiting all the way to the 200 F preheat floor would take 16.9 min and then need reheating. Seven minutes is shorter than a lot of fit-up interruptions, which is why heavy weldments get blankets and why a torch stays lit next to the work; and 16.9 minutes of standing still, on a joint with twenty passes, is over five and a half hours of lost production if it happens every time. The time constant is a property of the specific joint -- its mass, its section, its exposure -- and it must be measured rather than assumed: timing one cooling interval with a contact pyrometer gives it, and the whole schedule follows. A scheduling aid; the welding procedure specification and a measured joint temperature govern.",
  };
}

export const interpassTemperatureControlExample = { inputs: { tau_min: 12, ambient_f: 70, preheat_min_f: 200, interpass_max_f: 500, current_temp_f: 300, restart_temp_f: 200, elapsed_min: 10 } };

FAB_RENDERERS["interpass-temperature-control"] = _simpleRenderer({
  citation: "Citation: Newtonian cooling of a weld joint toward ambient, T(t) = ambient + (start - ambient) exp(-t/tau), applied to the preheat-minimum and interpass-maximum window the welding procedure specification sets, by name. The time constant is a property of the specific joint and is MEASURED, not bundled. The WPS and a measured joint temperature govern.",
  example: interpassTemperatureControlExample.inputs,
  fields: [
    { key: "tau_min", label: "Measured joint time constant tau (min)", kind: "number" },
    { key: "ambient_f", label: "Ambient temperature (F)", kind: "number", default: 70, required: true, attrs: { step: "any" } },
    { key: "preheat_min_f", label: "Preheat minimum from the WPS (°F)", kind: "number" },
    { key: "interpass_max_f", label: "Interpass maximum from the WPS (°F)", kind: "number" },
    { key: "current_temp_f", label: "Current or post-pass joint temperature (F)", kind: "number" },
    { key: "restart_temp_f", label: "Restart temperature to wait down to (F, between the preheat minimum and the interpass maximum)", kind: "number" },
    { key: "elapsed_min", label: "Elapsed time to project (min, 0 to skip)", kind: "number" },
  ],
  outputs: [
    { key: "s", id: "iptc-out-s", label: "Current status", value: (r) => r.status },
    { key: "i", id: "iptc-out-i", label: "Idle allowance before reheat", value: (r) => fmt(r.idle_allowance_min, 1) + " min" },
    { key: "w", id: "iptc-out-w", label: "Wait after an over-temperature pass", value: (r) => fmt(r.required_wait_min, 1) + " min" },
    { key: "t", id: "iptc-out-t", label: "Temperature at the elapsed time", value: (r) => fmt(r.temp_at_elapsed_f, 1) + " F" },
    { key: "n", id: "iptc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeInterpassTemperatureControl,
});

// ===================== spec-v1979 / spec-v1980: segment and concentric conduit bends =====================
// A large-radius sweep is bent as n equal shots spaced along the arc's developed
// length R x theta. The marks go DL / n apart starting HALF an interval in, so
// the shots straddle the arc; starting a full interval in leaves the last shot
// half an interval short of the end. conduit-90-stub's segmented-90 mode counts
// shots from a per-shot angle; this lays out any angle from a shot count.
function _segInts(v, lo, hi, what) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) return { error: what + " must be a whole number from " + lo + " to " + hi + "." };
  return { n };
}

// A blank optional length is 0; text is an error, not a silent skip.
function _segOptLen(v, what) {
  if (v === "" || v === null || v === undefined) return { v: 0 };
  const n = Number(v);
  if (!Number.isFinite(n)) return { error: what + " must be a number (in)." };
  if (n < 0) return { error: what + " cannot be negative (in)." };
  return { v: n };
}

// dims: in { radius_in: L, bend_angle_deg: dimensionless, shots: dimensionless, min_radius_in: L } out: { developed_in: L, deg_per_shot: dimensionless, mark_spacing_in: L, first_mark_in: L, effective_radius_in: L, gain_in: L, radius_shortfall_in: L }
export function computeConduitSegmentBend({ radius_in = 0, bend_angle_deg = 90, shots = 9, min_radius_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const R = Number(radius_in), th = Number(bend_angle_deg);
  if (!(R > 0)) return { error: "Centerline radius must be positive (in)." };
  if (R > 1200) return { error: "Centerline radius above 1,200 in (100 ft) is outside a bender layout." };
  if (!(th > 0 && th <= 180)) return { error: "Bend angle must be above 0 and at most 180 degrees." };
  const m = _segOptLen(min_radius_in, "Minimum bending radius"); if (m.error) return { error: m.error };
  const Rmin = m.v;
  const s = _segInts(shots, 2, 60, "Shots"); if (s.error) return { error: s.error };
  const n = s.n;
  const developed_in = R * th * Math.PI / 180;
  const deg_per_shot = th / n;
  const mark_spacing_in = developed_in / n;
  const first_mark_in = mark_spacing_in / 2;
  const marks_in = Array.from({ length: n }, (_, k) => first_mark_in + k * mark_spacing_in);
  // The tube between two shots stays DL / n long, so the bent polygon is tangent
  // to a slightly SMALLER circle than R: r_eff = s / (2 tan(phi / 2)), phi the
  // angle per shot. That is the radius the conduit actually takes.
  const phi = deg_per_shot * Math.PI / 180;
  const effective_radius_in = mark_spacing_in / (2 * Math.tan(phi / 2));
  const radius_shortfall_in = R - effective_radius_in;
  // Length saved against running both tangents to their intersection, for the
  // bend as made; a 180 has no tangent intersection.
  const gain_in = th < 180 ? 2 * effective_radius_in * Math.tan(th * Math.PI / 360) - developed_in : null;
  const has_check = Rmin > 0;
  const radius_ok = has_check ? effective_radius_in >= Rmin * (1 - 1e-9) : null;
  const verdict = !has_check
    ? "(no minimum radius entered: read it from the Other Bends column of NEC Chapter 9 Table 2 for the trade size, or the raceway's listing)"
    : radius_ok
      ? "OK: the " + n + " shots make an effective radius of " + fmt(effective_radius_in, 2) + " in, at or above the " + fmt(Rmin, 2) + " in minimum"
      : "TOO TIGHT: the " + n + " shots make an effective radius of " + fmt(effective_radius_in, 2) + " in, under the " + fmt(Rmin, 2) + " in minimum; " + (R >= Rmin ? "use more, smaller shots" : "open the radius to at least " + fmt(Rmin, 2) + " in");
  if (![developed_in, deg_per_shot, mark_spacing_in, first_mark_in, effective_radius_in, radius_shortfall_in].every(Number.isFinite)) return { error: "Segment-bend math is not a finite value." };
  return {
    developed_in, deg_per_shot, mark_spacing_in, first_mark_in, marks_in, effective_radius_in, radius_shortfall_in, gain_in,
    has_check, radius_ok, verdict,
    note: "Developed length DL = R x angle x pi / 180 on the centerline radius. Mark the start of the arc, then put the first shot mark DL / (2 n) in and every next one DL / n further, bending angle / n at each, so the shots straddle the arc evenly. The tube between two shots stays DL / n long, so the finished bend is a polygon tangent to a circle a little smaller than R: the effective radius s / (2 tan(shot angle / 2)). More, smaller shots bring it toward R (0.09 in short at 10 degree shots on a 36 in radius); a few large shots make visible kinks and a tighter radius, which is what the minimum-radius rule protects, so the check runs on the effective radius. A segment bend takes its minimum from the Other Bends column of NEC Chapter 9 Table 2, not the one-shot and full-shoe column, or from the raceway listing. This is a layout on the centerline; the bender's take-up, shoe radius and springback are not included.",
  };
}
export const conduitSegmentBendExample = { inputs: { radius_in: 36, bend_angle_deg: 90, shots: 9, min_radius_in: 20 } };

FAB_RENDERERS["conduit-segment-bend"] = _simpleRenderer({
  citation: "Citation: circular-arc geometry by name: developed length = R x angle (rad), n equal shots of angle / n with marks DL / n apart starting DL / (2 n) in, effective radius of the shot polygon r = (DL / n) / (2 tan(angle / 2n)), gain 2 r tan(angle / 2) - DL. The minimum bending radius is entered from NFPA 70 (NEC) 2023 Chapter 9 Table 2 (Other Bends) or the raceway's listing (free read-only access at nfpa.org/freeaccess). A layout aid; the bender's take-up and the listing govern.",
  example: conduitSegmentBendExample.inputs,
  fields: [
    { key: "radius_in", label: "Centerline bend radius (in)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "bend_angle_deg", label: "Total bend angle (deg, up to 180)", kind: "number", default: 90, attrs: { step: "any", min: "0" } },
    { key: "shots", label: "Number of shots (2 to 60)", kind: "number", default: 9, attrs: { step: "1", min: "2" } },
    { key: "min_radius_in", label: "Minimum bending radius, Table 2 Other Bends or listing (in, 0 to skip)", kind: "number", attrs: { step: "any", min: "0" } },
  ],
  outputs: [
    { key: "dl", id: "csb-out-dl", label: "Developed length of the arc", value: (r) => fmt(r.developed_in, 2) + " in" },
    { key: "sh", id: "csb-out-sh", label: "Shots", value: (r) => r.marks_in.length + " shots of " + fmt(r.deg_per_shot, 2) + " deg" },
    { key: "mk", id: "csb-out-mk", label: "Mark spacing", value: (r) => fmt(r.mark_spacing_in, 2) + " in apart, first mark " + fmt(r.first_mark_in, 2) + " in from the start of the arc" },
    { key: "ms", id: "csb-out-ms", label: "Marks from the start of the arc", value: (r) => r.marks_in.map((m) => fmt(m, 2)).join(", ") + " in" },
    { key: "re", id: "csb-out-re", label: "Effective radius of the bend as shot", value: (r) => fmt(r.effective_radius_in, 2) + " in (" + fmt(r.radius_shortfall_in, 2) + " in under the layout radius)" },
    { key: "gn", id: "csb-out-gn", label: "Gain against the tangents", value: (r) => (r.gain_in === null ? "- (a 180 has no tangent intersection)" : fmt(r.gain_in, 2) + " in") },
    { key: "v", id: "csb-out-v", label: "Minimum radius check", value: (r) => r.verdict },
    { key: "n", id: "csb-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeConduitSegmentBend,
});

// dims: in { inside_radius_in: L, od_in: L, gap_in: L, bend_angle_deg: dimensionless, conduits: dimensionless, shots: dimensionless } out: { pitch_in: L, rack_width_in: L, max_extra_in: L, shot_clearance_in: L, shot_pitch_in: L, deg_per_shot: dimensionless }
export function computeConduitConcentricBend({ inside_radius_in = 0, od_in = 0, gap_in = 0, bend_angle_deg = 90, conduits = 4, shots = 9 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const R1 = Number(inside_radius_in), OD = Number(od_in), th = Number(bend_angle_deg);
  if (!(R1 > 0)) return { error: "Inside conduit's centerline radius must be positive (in)." };
  if (R1 > 1200) return { error: "Inside radius above 1,200 in (100 ft) is outside a bender layout." };
  if (!(OD > 0 && OD <= 12)) return { error: "Conduit outside diameter must be above 0 and at most 12 in." };
  const gp = _segOptLen(gap_in, "Gap between conduits"); if (gp.error) return { error: gp.error };
  const gap = gp.v;
  if (!(th > 0 && th <= 180)) return { error: "Bend angle must be above 0 and at most 180 degrees." };
  if (!(R1 > OD / 2)) return { error: "The inside centerline radius must exceed half the conduit's outside diameter." };
  const c = _segInts(conduits, 2, 12, "Conduits"); if (c.error) return { error: c.error };
  const s = _segInts(shots, 2, 60, "Shots"); if (s.error) return { error: s.error };
  const pitch_in = OD + gap;
  const rad = th * Math.PI / 180;
  const per_conduit = [];
  for (let i = 0; i < c.n; i++) {
    const radius_in = R1 + i * pitch_in;
    const developed_in = radius_in * rad;
    per_conduit.push({ radius_in, developed_in, mark_spacing_in: developed_in / s.n, extra_in: developed_in - R1 * rad });
  }
  const rack_width_in = (c.n - 1) * pitch_in + OD;
  const max_extra_in = per_conduit[c.n - 1].extra_in;
  // Shot polygons sit on circles k x R (k = (phi/2) / tan(phi/2)), so neighbouring
  // straight runs end up k x pitch apart, not a full pitch.
  const half = th / s.n * Math.PI / 360;
  const shot_pitch_in = pitch_in * half / Math.tan(half);
  const shot_clearance_in = shot_pitch_in - OD;
  const clash = shot_clearance_in < -1e-9;
  if (![pitch_in, rack_width_in, max_extra_in, shot_pitch_in, shot_clearance_in].every(Number.isFinite)) return { error: "Concentric-bend math is not a finite value." };
  return {
    pitch_in, per_conduit, rack_width_in, max_extra_in, deg_per_shot: th / s.n, shot_pitch_in, shot_clearance_in, clash,
    note: "Every conduit in the rack shares one center: each centerline radius is the inside one plus one pitch (outside diameter plus gap) per position, and each developed length is its radius x angle. The tangents into and out of the bend are the same for every conduit, so the outer conduits need exactly the extra arc shown; cut them all to one length and the outer ones come up short. Bend every conduit with the same number of shots of the same angle, spacing each one's marks by its own DL / n, and the shots fall on common radial lines and the rack stays evenly spaced through the sweep (the segment-bend calculator lays out the marks and checks the inside radius against NEC Chapter 9 Table 2). Between shots the straight runs of neighbouring conduits sit a little closer than one pitch, (shot angle / 2) / tan(shot angle / 2) of it, so a rack with almost no gap and a few large shots can clash. Bender take-up and springback are not included; the outside diameter comes from the raceway listing or NEC Chapter 9 Table 4.",
  };
}
export const conduitConcentricBendExample = { inputs: { inside_radius_in: 12, od_in: 1.163, gap_in: 0.5, bend_angle_deg: 90, conduits: 4, shots: 9 } };

FAB_RENDERERS["conduit-concentric-bend"] = _simpleRenderer({
  citation: "Citation: circular-arc geometry by name: pitch = OD + gap, R_i = R_1 + (i - 1) x pitch, DL_i = R_i x angle (rad), extra = DL_i - DL_1, rack width = (n - 1) x pitch + OD. Outside diameter from the raceway listing or NFPA 70 (NEC) 2023 Chapter 9 Table 4 (free read-only access at nfpa.org/freeaccess). A layout aid; the bender's take-up and the listing govern.",
  example: conduitConcentricBendExample.inputs,
  fields: [
    { key: "inside_radius_in", label: "Inside conduit centerline radius (in)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "od_in", label: "Conduit outside diameter (in)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "gap_in", label: "Gap between conduits (in)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "bend_angle_deg", label: "Bend angle (deg, up to 180)", kind: "number", default: 90, attrs: { step: "any", min: "0" } },
    { key: "conduits", label: "Conduits in the rack (2 to 12)", kind: "number", default: 4, attrs: { step: "1", min: "2" } },
    { key: "shots", label: "Shots per conduit (2 to 60)", kind: "number", default: 9, attrs: { step: "1", min: "2" } },
  ],
  outputs: [
    { key: "p", id: "ccb-out-p", label: "Pitch, center to center", value: (r) => fmt(r.pitch_in, 3) + " in; rack " + fmt(r.rack_width_in, 2) + " in wide through the bend" },
    { key: "t", id: "ccb-out-t", label: "Per conduit, inside out", value: (r) => r.per_conduit.map((c, i) => "#" + (i + 1) + " R " + fmt(c.radius_in, 3) + " in, DL " + fmt(c.developed_in, 2) + " in, marks " + fmt(c.mark_spacing_in, 2) + " in apart, extra " + fmt(c.extra_in, 2) + " in").join("; ") },
    { key: "c", id: "ccb-out-c", label: "Clearance between straight runs at the shots", value: (r) => (r.clash ? "CLASH: " : "") + fmt(r.shot_clearance_in, 3) + " in (runs " + fmt(r.shot_pitch_in, 3) + " in apart)" + (r.clash ? "; widen the gap or use more shots" : "") },
    { key: "x", id: "ccb-out-x", label: "Outer conduit's extra stock", value: (r) => fmt(r.max_extra_in, 2) + " in more than the inside conduit (shots of " + fmt(r.deg_per_shot, 2) + " deg)" },
    { key: "n", id: "ccb-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeConduitConcentricBend,
});
