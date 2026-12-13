// Group A (cont.): electrician design/layout bench.
// spec-v101 establishes this new lazy-loaded renderer module for the
// design and layout numbers an electrician sizes off the print before the
// rough-in, relieving the standing calc-electrical.js cap watch instead of
// bumping that module again. Every tile keeps group: "A" (a tile's group
// letter is independent of the module that holds it -- the v28/v70..v100
// split precedent). Tiles:
//   v101 pull-box-sizing, lumen-method
// Both GOVERNANCE.general design arithmetic (the code and the design
// standard govern, and the AHJ is the law). See spec-v101.md.

import {
  DEBOUNCE_MS, debounce, makeNumber, makeSelect, makeTextarea,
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

// Compact renderer factory (same shape as the calc-finish.js _simpleRenderer)
// supporting number and select inputs.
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

export const ELECDESIGN_RENDERERS = {};

// ===================== spec-v101: NEC 314.28 pull/junction box sizing =====================

// dims: in { pull_type: dimensionless, largest_raceway_in: L, other_raceways_in: L } out: { straight_min: L, angle_min: L, between: L, governing: L }
export function computePullBoxSizing({ pull_type = "straight", largest_raceway_in = 0, other_raceways_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  other_raceways_in = Number(other_raceways_in);
  if (!(other_raceways_in >= 0)) return { error: "The same-row other-raceways sum must be a number, zero or more." };
  // "u" and any other spelling used to take the straight-pull 8x rule, which is the shorter box.
  if (pull_type === "u") pull_type = "angle";
  if (pull_type !== "straight" && pull_type !== "angle") return { error: "Pull type must be straight or angle (an angle pull covers a U pull)." };
  if (!(largest_raceway_in > 0)) return { error: "Largest raceway trade size must be positive." };
  const straight_min = 8 * largest_raceway_in;
  const angle_min = 6 * largest_raceway_in + other_raceways_in;
  const between = 6 * largest_raceway_in;
  const governing = pull_type === "angle" ? angle_min : straight_min;
  return {
    pull_type, straight_min, angle_min, between, governing,
    note: "NEC 314.28(A)(1) sets a straight-pull length of at least 8x the largest raceway. 314.28(A)(2) sets the distance from each raceway entry to the opposite wall on an angle or U pull at 6x the largest raceway plus the sum of the other raceways in that same row. The distance between raceway entries enclosing the same conductor must be at least 6x the larger raceway. These are minimums - the box's listed dimensions, conductor bending space, and the AHJ govern.",
  };
}
export const pullBoxSizingExample = { inputs: { pull_type: "straight", largest_raceway_in: 3, other_raceways_in: 0 } };
ELECDESIGN_RENDERERS["pull-box-sizing"] = _simpleRenderer({
  citation: "Citation: NEC (NFPA 70) 314.28(A)(1) straight-pull (8x) and 314.28(A)(2) angle/U-pull (6x + same-row others) minimums, plus the 6x between-entries rule for the same conductor (by name). Minimums only; the listed box and the AHJ govern.",
  example: pullBoxSizingExample.inputs,
  fields: [
    { key: "pull_type", label: "Pull type", kind: "select", options: [
      { value: "straight", label: "Straight pull (8x)" },
      { value: "angle", label: "Angle / U pull (6x + others)" },
    ] },
    { key: "largest_raceway_in", label: "Largest raceway (in, trade size)", kind: "number" },
    { key: "other_raceways_in", label: "Other raceways in row (in, sum)", kind: "number" },
  ],
  outputs: [
    { key: "g", id: "pbs-out-g", label: "Minimum box dimension", value: (r) => fmt(r.governing, 1) + " in (" + (r.pull_type === "angle" ? "angle/U" : "straight") + " pull)" },
    { key: "s", id: "pbs-out-s", label: "Straight-pull minimum (8x)", value: (r) => fmt(r.straight_min, 1) + " in" },
    { key: "a", id: "pbs-out-a", label: "Angle/U-pull minimum (6x + others)", value: (r) => fmt(r.angle_min, 1) + " in" },
    { key: "b", id: "pbs-out-b", label: "Between same-conductor entries (6x)", value: (r) => fmt(r.between, 1) + " in" },
    { key: "n", id: "pbs-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computePullBoxSizing,
});

// ===================== spec-v101: IES lumen-method luminaire count =====================

// dims: in { target_fc: L^-2, area_sqft: L^2, lumens_per_lum: dimensionless, cu: dimensionless, llf: dimensionless } out: { count_raw: dimensionless, count: dimensionless, achieved_fc: L^-2, total_lumens: dimensionless }
export function computeLumenMethod({ target_fc = 0, area_sqft = 0, lumens_per_lum = 0, cu = 0.7, llf = 0.8 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(target_fc > 0)) return { error: "Target footcandle level must be positive." };
  if (!(area_sqft > 0)) return { error: "Room area must be positive." };
  if (!(lumens_per_lum > 0)) return { error: "Lumens per luminaire must be positive." };
  if (!(cu > 0 && cu <= 1.5)) return { error: "Coefficient of utilization must be in (0, 1.5]." };
  if (!(llf > 0 && llf <= 1)) return { error: "Light-loss factor must be in (0, 1]." };
  const count_raw = (target_fc * area_sqft) / (lumens_per_lum * cu * llf);
  const count = Math.ceil(count_raw - 1e-9);
  const achieved_fc = count * lumens_per_lum * cu * llf / area_sqft;
  const total_lumens = count * lumens_per_lum;
  return {
    count_raw, count, achieved_fc, total_lumens,
    note: "The lumen method sizes the AVERAGE maintained level over the work plane, not a point value or uniformity. The coefficient of utilization comes from the fixture's photometric report at the room's cavity ratio and surface reflectances; the light-loss factor is the product of lamp-lumen depreciation and luminaire-dirt depreciation for the maintenance interval. Round up so the design meets the target at end of life. A photometric layout governs spacing and uniformity.",
  };
}
export const lumenMethodExample = { inputs: { target_fc: 50, area_sqft: 1200, lumens_per_lum: 5000, cu: 0.7, llf: 0.8 } };
ELECDESIGN_RENDERERS["lumen-method"] = _simpleRenderer({
  citation: "Citation: IES lumen method (by name) - number of luminaires = target footcandles x area / (lumens x CU x LLF), rounded up; CU from the photometric report, LLF = lamp-lumen x dirt depreciation. Sizes the average maintained level; a photometric layout governs spacing.",
  example: lumenMethodExample.inputs,
  fields: [
    { key: "target_fc", label: "Target maintained (footcandles)", kind: "number" },
    { key: "area_sqft", label: "Room area (sq ft)", kind: "number" },
    { key: "lumens_per_lum", label: "Lumens per luminaire", kind: "number" },
    { key: "cu", label: "Coefficient of utilization (CU)", kind: "number", whenBlank: 0.7 },
    { key: "llf", label: "Light-loss factor (LLF)", kind: "number", whenBlank: 0.8 },
  ],
  outputs: [
    { key: "c", id: "lm-out-c", label: "Luminaires (rounded up)", value: (r) => String(r.count) },
    { key: "r", id: "lm-out-r", label: "Exact count", value: (r) => fmt(r.count_raw, 2) },
    { key: "a", id: "lm-out-a", label: "Achieved maintained", value: (r) => fmt(r.achieved_fc, 1) + " fc" },
    { key: "t", id: "lm-out-t", label: "Total installed lumens", value: (r) => fmt(r.total_lumens, 0) + " lm" },
    { key: "n", id: "lm-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeLumenMethod,
});

// ===================== spec-v175: point-method horizontal illuminance =====================

// dims: in { intensity_cd: J, mount_height_ft: L, angle_deg: dimensionless } out: { distance_ft: L, e_fc: L^-2, e_lux: L^-2 }
export function computePointIlluminance({ intensity_cd = 0, mount_height_ft = 0, angle_deg = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const cd = Number(intensity_cd) || 0;
  const h = Number(mount_height_ft) || 0;
  const ang = Number(angle_deg) || 0;
  if (!(cd > 0)) return { error: "Luminous intensity must be positive (candela)." };
  if (!(h > 0)) return { error: "Mounting height must be positive (ft)." };
  if (ang < 0 || ang >= 90) return { error: "Angle from nadir must be in [0, 90) degrees." };

  const cosA = Math.cos(ang * Math.PI / 180);
  const distance_ft = h / cosA;                        // slant distance source-to-point
  const e_fc = cd * cosA / (distance_ft * distance_ft); // = cd * cos^3 / h^2
  const e_lux = e_fc * (1 / (0.3048 * 0.3048));
  return {
    distance_ft: Number.isFinite(distance_ft) ? distance_ft : null,
    e_fc: Number.isFinite(e_fc) ? e_fc : null,
    e_lux: Number.isFinite(e_lux) ? e_lux : null,
    note: "IES point method (inverse-square + cosine law): E = I x cos(angle) / d^2, with d = mounting height / cos(angle), so E = I x cos^3(angle) / h^2. This is the DIRECT horizontal illuminance from one source, ignoring interreflection; lux = fc x 10.764. A design relies on the manufacturer's photometric file and the IES target level.",
  };
}
export const pointIlluminanceExample = { inputs: { intensity_cd: 1000, mount_height_ft: 10, angle_deg: 0 } };
ELECDESIGN_RENDERERS["point-illuminance"] = _simpleRenderer({
  citation: "Citation: IES point method (by name) - horizontal illuminance at a point from a source of known candlepower by the inverse-square and cosine laws: E_fc = I x cos^3(angle) / height^2. Direct illuminance from one source, ignoring interreflection; lux = fc x 10.764. The photometric file and the IES target govern.",
  example: pointIlluminanceExample.inputs,
  fields: [
    { key: "intensity_cd", label: "Luminous intensity toward point (candela)", kind: "number" },
    { key: "mount_height_ft", label: "Mounting height above work plane (ft)", kind: "number" },
    { key: "angle_deg", label: "Angle from straight-down / nadir (deg)", kind: "number", attrs: { step: "any", min: "0", max: "89.9" } },
  ],
  outputs: [
    { key: "e", id: "pi-out-e", label: "Horizontal illuminance", value: (r) => fmt(r.e_fc, 2) + " fc (" + fmt(r.e_lux, 1) + " lux)" },
    { key: "d", id: "pi-out-d", label: "Slant distance to point", value: (r) => fmt(r.distance_ft, 2) + " ft" },
    { key: "n", id: "pi-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computePointIlluminance,
});

// ===================== spec-v750: luminaire mounting height for a target illuminance (inverse of point-illuminance) =====================
// The forward tile gives the illuminance from the mounting height; the inverse recovers the mounting height that lands a
// target horizontal illuminance at a point, given the candela toward the point and the angle from nadir. From
// E = I x cos^3(angle) / h^2, h = sqrt( I x cos^3(angle) / E ). (This solves for HEIGHT; the separate
// point-method-required-candela tile solves for the candela.)
// dims: in { intensity_cd: J, target_fc: L^-2, angle_deg: dimensionless } out: { mount_height_ft: L, distance_ft: L }
export function computeLuminaireHeightForIlluminance({ intensity_cd = 0, target_fc = 0, angle_deg = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const cd = Number(intensity_cd) || 0;
  const E = Number(target_fc) || 0;
  const ang = Number(angle_deg) || 0;
  if (!(cd > 0)) return { error: "Luminous intensity must be positive (candela)." };
  if (!(E > 0)) return { error: "Target illuminance must be positive (fc)." };
  if (ang < 0 || ang >= 90) return { error: "Angle from nadir must be in [0, 90) degrees." };
  const cosA = Math.cos(ang * Math.PI / 180);
  const mount_height_ft = Math.sqrt(cd * Math.pow(cosA, 3) / E);
  const distance_ft = mount_height_ft / cosA;
  if (![mount_height_ft, distance_ft].every(Number.isFinite)) return { error: "Mounting-height math is not a finite value." };
  return {
    mount_height_ft, distance_ft,
    note: "IES point method solved for the height: from E = I x cos^3(angle) / h^2, h = sqrt( I x cos^3(angle) / E ). This is the mounting height above the work plane that lands the target horizontal illuminance at a point directly at the given angle from nadir; a higher mount spreads the same candela over more area, so it lowers the illuminance (mounting lower raises it). This is the DIRECT illuminance from one source, ignoring interreflection and any other luminaires; the real design sums many sources and applies the light-loss factor. Enter the candela toward the point from the manufacturer's photometric file at the aiming angle, and check the result against the IES target level and the layout. A design aid; the photometric file and the IES target govern.",
  };
}
export const luminaireHeightForIlluminanceExample = { inputs: { intensity_cd: 1000, target_fc: 10, angle_deg: 0 } };
ELECDESIGN_RENDERERS["luminaire-height-for-illuminance"] = _simpleRenderer({
  citation: "Citation: IES point method (by name) solved for the height - from E_fc = I x cos^3(angle) / height^2, height = sqrt( I x cos^3(angle) / E ). Direct illuminance from one source, ignoring interreflection. Enter the candela from the photometric file; the photometric file and the IES target govern.",
  example: luminaireHeightForIlluminanceExample.inputs,
  fields: [
    { key: "intensity_cd", label: "Luminous intensity toward point (candela)", kind: "number" },
    { key: "target_fc", label: "Target horizontal illuminance (fc)", kind: "number" },
    { key: "angle_deg", label: "Angle from straight-down / nadir (deg)", kind: "number", attrs: { step: "any", min: "0", max: "89.9" } },
  ],
  outputs: [
    { key: "h", id: "lhi-out-h", label: "Mounting height above work plane", value: (r) => fmt(r.mount_height_ft, 2) + " ft" },
    { key: "d", id: "lhi-out-d", label: "Slant distance to point", value: (r) => fmt(r.distance_ft, 2) + " ft" },
    { key: "n", id: "lhi-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeLuminaireHeightForIlluminance,
});

// dims: in { target_illuminance: L^-2, illuminance_unit: dimensionless, mount_height_ft: L, angle_deg: dimensionless } out: { required_cd: J, e_fc: L^-2, e_lux: L^-2 }
export function computePointMethodRequiredCandela({ target_illuminance = 0, illuminance_unit = "fc", mount_height_ft = 0, angle_deg = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const target = Number(target_illuminance) || 0;
  const unit = String(illuminance_unit);
  const h = Number(mount_height_ft) || 0;
  const ang = Number(angle_deg) || 0;
  if (!(target > 0)) return { error: "Target illuminance must be positive." };
  if (unit !== "fc" && unit !== "lux") return { error: "Illuminance unit must be fc or lux." };
  if (!(h > 0)) return { error: "Mounting height must be positive (ft)." };
  if (ang < 0 || ang >= 90) return { error: "Angle from nadir must be in [0, 90) degrees." };
  const e_fc = unit === "lux" ? target / (1 / (0.3048 * 0.3048)) : target;
  const cosA = Math.cos(ang * Math.PI / 180);
  // Inverse of E_fc = I x cos^3(angle) / h^2: I = E_fc x h^2 / cos^3(angle).
  const required_cd = e_fc * h * h / (cosA * cosA * cosA);
  if (!Number.isFinite(required_cd) || !(required_cd > 0)) return { error: "Candela math is not a finite positive value." };
  return {
    required_cd, e_fc, e_lux: e_fc * (1 / (0.3048 * 0.3048)),
    note: "The luminous intensity a fixture must aim toward a point to hit a target illuminance, the inverse of the point-illuminance tile: from E = I x cos^3(angle) / height^2 (the IES point method, inverse-square + cosine), I = E x height^2 / cos^3(angle) with E in footcandles (lux / 10.764). The candela climbs steeply off-nadir - the cos^3 in the denominator means a point 30 deg to the side needs about 54% more candlepower than the point straight below for the same footcandles, which is why the aiming angle and the fixture's candela at that angle (from its photometric file) matter as much as its rating. This is the direct component from one source, ignoring interreflection. The photometric file and the IES target level govern."
  };
}
export const pointMethodRequiredCandelaExample = { inputs: { target_illuminance: 10, illuminance_unit: "fc", mount_height_ft: 10, angle_deg: 0 } };
ELECDESIGN_RENDERERS["point-method-required-candela"] = _simpleRenderer({
  citation: "Citation: IES point method solved for intensity: I = E x height^2 / cos^3(angle), from E_fc = I x cos^3(angle) / height^2 (inverse-square + cosine). E in footcandles (lux / 10.764). Direct component from one source, ignoring interreflection. The photometric file and the IES target govern.",
  example: pointMethodRequiredCandelaExample.inputs,
  fields: [
    { key: "target_illuminance", label: "Target illuminance at the point", kind: "number" },
    { key: "illuminance_unit", label: "Unit", kind: "select", options: [{ value: "fc", label: "Footcandles (fc)" }, { value: "lux", label: "Lux" }] },
    { key: "mount_height_ft", label: "Mounting height above work plane (ft)", kind: "number" },
    { key: "angle_deg", label: "Angle from straight-down / nadir (deg)", kind: "number", attrs: { step: "any", min: "0", max: "89.9" } },
  ],
  outputs: [
    { key: "i", id: "pmrc-out-i", label: "Required intensity toward point", value: (r) => fmt(r.required_cd, 0) + " cd" },
    { key: "e", id: "pmrc-out-e", label: "Target", value: (r) => fmt(r.e_fc, 2) + " fc (" + fmt(r.e_lux, 1) + " lux)" },
    { key: "n", id: "pmrc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computePointMethodRequiredCandela,
});

// ===================== spec-v365..v367: lighting light-loss & compliance batch (Group A) =====================
// The maintained-light and code numbers the lumen-method tile assumes: the
// light-loss factor stack that turns initial into maintained lumens (v365), the
// illuminance uniformity ratio a grid of readings gives (v366), and the egress
// lighting compliance check against NFPA 101 / IBC minimums (v367).

// dims: in { LLD: dimensionless, LDD: dimensionless, BF: dimensionless, LBO: dimensionless, RSDD: dimensionless, other: dimensionless, initial_lm: dimensionless } out: { LLF: dimensionless, maintained_lm: dimensionless }
export function computeLightingLightLossFactor({ LLD = 0, LDD = 0, BF = 0, LBO = 0, RSDD = 0, other = 0, initial_lm = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const keys = { LLD, LDD, BF, LBO, RSDD, other };
  let LLF = 1;
  let anyEntered = false;
  for (const [k, v] of Object.entries(keys)) {
    const val = Number(v) || 0;
    if (val === 0) continue;
    // The ballast/driver factor and the temperature/voltage factor can exceed 1 (a high-output ballast runs BF 1.15-1.2).
    // Until 2026-09-26 anything over 1 was refused, which rejected real high-output systems.
    const cap = k === "BF" || k === "other" ? 1.3 : 1;
    if (!(val > 0 && val <= cap)) return { error: "Each light-loss factor must be over 0 and at most " + cap + " (" + k + ")." };
    LLF *= val;
    anyEntered = true;
  }
  if (!anyEntered) return { error: "Enter at least one light-loss factor (0 to 1)." };
  const init = Number(initial_lm) || 0;
  if (init < 0) return { error: "Initial lumens cannot be negative." };
  const maintained_lm = init > 0 ? init * LLF : null;
  return {
    LLF, maintained_lm,
    note: "Light-loss factor LLF = the product of the entered factors: the recoverable depreciations -- lamp lumen depreciation (LLD), luminaire dirt depreciation (LDD), room-surface dirt (RSDD), lamp burnout (LBO) -- and the non-recoverable ballast/driver factor (BF, which can exceed 1 for a high-output ballast) and temperature/voltage/tilt. Maintained lumens = initial x LLF, the output the design must hit at the end of the cleaning/relamp cycle, not day one. A cleaner room and a better lamp raise the LLF, so the same footcandle target needs fewer fixtures - the payoff a lumped 0.8 guess hides. A design aid; the IES recovery-factor tables and the maintenance schedule govern.",
  };
}
export const lightingLightLossFactorExample = { inputs: { LLD: 0.85, LDD: 0.90, BF: 0.95, LBO: 0, RSDD: 0, other: 0, initial_lm: 4000 } };
ELECDESIGN_RENDERERS["lighting-light-loss-factor"] = _simpleRenderer({
  citation: "Citation: light-loss factor LLF = product of the IES recoverable factors (LLD, LDD, LBO, RSDD) and non-recoverable factors (BF, which can exceed 1; temperature/voltage/tilt); maintained lumens = initial x LLF. The IES recovery-factor tables and the maintenance schedule govern.",
  example: lightingLightLossFactorExample.inputs,
  fields: [
    { key: "LLD", label: "Lamp lumen depreciation LLD (0-1)", kind: "number" },
    { key: "LDD", label: "Luminaire dirt depreciation LDD (0-1)", kind: "number" },
    { key: "BF", label: "Ballast/driver factor BF (up to ~1.2 for high output)", kind: "number" },
    { key: "LBO", label: "Lamp burnout LBO (0-1, optional)", kind: "number" },
    { key: "RSDD", label: "Room-surface dirt RSDD (0-1, optional)", kind: "number" },
    { key: "other", label: "Other (temp/voltage/tilt) (can exceed 1, optional)", kind: "number" },
    { key: "initial_lm", label: "Initial lumens (optional, for maintained)", kind: "number" },
  ],
  outputs: [
    { key: "llf", id: "llf-out-llf", label: "Light-loss factor (LLF)", value: (r) => fmt(r.LLF, 3) },
    { key: "m", id: "llf-out-m", label: "Maintained lumens", value: (r) => r.maintained_lm == null ? "(enter initial lumens)" : fmt(r.maintained_lm, 0) + " lm" },
    { key: "n", id: "llf-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeLightingLightLossFactor,
});

// dims: in { readings: dimensionless, target_avgmin: dimensionless, target_maxmin: dimensionless } out: { avg: dimensionless, min: dimensionless, max: dimensionless, avg_min: dimensionless, max_min: dimensionless, U0: dimensionless, n: dimensionless }
export function computeLightingUniformityRatio({ readings = [], target_avgmin = 0, target_maxmin = 0 } = {}) {
  let vals;
  if (Array.isArray(readings)) vals = readings.map(Number);
  else if (typeof readings === "string") vals = readings.split(/[\s,]+/).map((x) => x.trim()).filter((x) => x !== "").map(Number);
  else return { error: "Enter a grid of illuminance readings." };
  if (!vals.length) return { error: "Enter at least one illuminance reading." };
  for (const v of vals) if (!Number.isFinite(v)) return { error: "All readings must be finite numbers." };
  const min = Math.min(...vals);
  if (!(min > 0)) return { error: "The minimum reading must be positive." };
  const max = Math.max(...vals);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const avg_min = avg / min;
  const max_min = max / min;
  const U0 = min / avg;
  if (Number(target_avgmin) < 0 || Number(target_maxmin) < 0) return { error: "Target ratios cannot be negative (0 to skip a target)." };
  const ta = Number(target_avgmin) || 0;
  const tm = Number(target_maxmin) || 0;
  let pass = null;
  if (ta > 0 || tm > 0) {
    // 1e-9: 2.1 / 0.7 fc is 3.0000000000000004, which failed a 3:1 target it meets.
    pass = (ta <= 0 || avg_min <= ta * (1 + 1e-9)) && (tm <= 0 || max_min <= tm * (1 + 1e-9));
  }
  return {
    avg, min, max, avg_min, max_min, U0, pass, n: vals.length,
    note: "Illuminance uniformity from a grid of readings: average-to-minimum (avg/min), maximum-to-minimum (max/min), and the minimum-to-average uniformity U0 = min/avg. Common targets run 3:1 max/min for offices and tighter for tasks. The same rough average can hide a patchy layout - a bright-under, dark-between-fixtures pattern that only the ratio reveals - which is why a uniformity check catches what an average number never does. A design aid; the IES recommended practice for the space type governs the target.",
  };
}
export const lightingUniformityRatioExample = { inputs: { readings: "50, 45, 60, 55, 40", target_maxmin: 3 } };
function _v366renderLightingUniformityRatio(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: illuminance uniformity ratios (avg/min, max/min) and U0 = min/avg from a reading grid, per IES measurement/recommended practice. Common target ~3:1 max/min for offices. The IES RP for the space type governs.";
  const readings = makeTextarea("Illuminance readings (fc or lux, comma or space separated)", "lur-readings", { rows: "3" });
  readings.input.value = "50, 45, 60, 55, 40";
  const ta = makeNumber("Target avg/min (optional)", "lur-ta", { step: "any", min: "0" });
  const tm = makeNumber("Target max/min (optional, e.g. 3)", "lur-tm", { step: "any", min: "0" });
  tm.input.value = "3";
  for (const f of [readings, ta, tm]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { readings.input.value = "50, 45, 60, 55, 40"; ta.input.value = ""; tm.input.value = "3"; update(); });
  const oStats = makeOutputLine(outputRegion, "Avg / min / max", "lur-out-stats");
  const oRatios = makeOutputLine(outputRegion, "avg/min, max/min, U0", "lur-out-ratios");
  const oPass = makeOutputLine(outputRegion, "Against target", "lur-out-pass");
  const update = debounce(() => {
    const r = computeLightingUniformityRatio({ readings: readings.input.value, target_avgmin: Number(ta.input.value) || 0, target_maxmin: Number(tm.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["readings", "target_avgmin", "target_maxmin"], r);
    if (r.error) { oStats.textContent = r.error; oRatios.textContent = "-"; oPass.textContent = "-"; return; }
    oStats.textContent = fmt(r.avg, 1) + " / " + fmt(r.min, 1) + " / " + fmt(r.max, 1) + " (" + r.n + " " + (r.n === 1 ? "reading" : "readings") + ")";
    oRatios.textContent = fmt(r.avg_min, 2) + " avg/min, " + fmt(r.max_min, 2) + " max/min, U0 " + fmt(r.U0, 2);
    oPass.textContent = r.pass == null ? "(enter a target ratio)" : (r.pass ? "PASS" : "FAIL -- exceeds the target ratio");
  }, DEBOUNCE_MS);
  for (const f of [readings, ta, tm]) f.input.addEventListener("input", update);
}
ELECDESIGN_RENDERERS["lighting-uniformity-ratio"] = _v366renderLightingUniformityRatio;

// dims: in { avg_fc: L^-2, min_fc: dimensionless, max_fc: L^-2, mode: dimensionless } out: { max_min: dimensionless, pass: dimensionless }
export function computeEgressLightingCheck({ avg_fc = 0, min_fc = 0, max_fc = 0, mode = "normal" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const avg = Number(avg_fc) || 0;
  const min = Number(min_fc) || 0;
  const max = Number(max_fc) || 0;
  if (!(avg > 0)) return { error: "Average illuminance must be positive (fc)." };
  if (!(min > 0)) return { error: "Minimum illuminance must be positive (fc)." };
  if (!(max >= min)) return { error: "Maximum must be at least the minimum (fc)." };
  // An average outside its own minimum and maximum is not a set of readings.
  if (!(avg >= min && avg <= max)) return { error: "The average must lie between the minimum and the maximum (fc)." };
  if (mode !== "normal" && mode !== "stairway" && mode !== "emergency-initial" && mode !== "emergency-90min-end") return { error: "Mode must be normal, stairway, emergency-initial or emergency-90min-end." };
  // Normal egress lighting (IBC 1008.2.1, NFPA 101 7.8.1.3) is at least
  // 1 fc at EVERY point of the walking surface. The 1.0 average / 0.1
  // minimum pair is the EMERGENCY initial requirement (NFPA 101 7.9.2.1),
  // falling to 0.6 / 0.06 at the end of 90 minutes, with max/min <= 40:1.
  // Until 2026-09-19 "normal" used the emergency-initial pair, passing a
  // path with a 0.1 fc dark spot 10x below the normal minimum.
  // IBC 1008.2.1 also sets a stairway level under normal power: 10 fc along interior exit
  // stairways and their landings when the stairway is in use, an AVERAGE in IBC 2027 (in 2021 a
  // level along exit access and exit stairways). Added 2026-10-17; the tile had only the 1 fc rule.
  const stair = mode === "stairway";
  const emergency = mode === "emergency-90min-end";
  const emergencyInitial = mode === "emergency-initial";
  const avg_thr = stair ? 10 : emergency ? 0.6 : 1.0;
  const min_thr = emergency ? 0.06 : emergencyInitial ? 0.1 : 1.0;
  const max_min = max / min;
  const avg_ok = avg >= avg_thr - 1e-9 * Math.abs(avg_thr);
  const min_ok = min >= min_thr - 1e-9 * Math.abs(min_thr);
  const ratio_ok = (emergency || emergencyInitial) ? max_min <= 40 + 1e-9 * Math.abs(40) : true;
  const pass = avg_ok && min_ok && ratio_ok;
  return {
    max_min, avg_thr, min_thr, avg_ok, min_ok, ratio_ok, pass, emergency: emergency || emergencyInitial, ratio_applies: emergency || emergencyInitial,
    note: (stair ? "Stairway mode: IBC 2027 1008.2.1 asks for an average of at least 10 fc along an interior exit stairway and its landings while the stairway is in use (IBC 2021 1008.2.1 set 10 fc along exit access and exit stairways), and the 1 fc floor still applies at every point. " : "") + "Egress/means-of-egress lighting check per NFPA 101 / IBC: normal lighting puts at least 1 fc on every point of the walking surface; emergency lighting starts at 1.0 fc average with a 0.1 fc minimum and, at the end of the 90-minute emergency (battery/generator) period the floor drops to 0.6 fc average and 0.06 fc minimum, and the maximum-to-minimum ratio must not exceed 40:1 (no over-bright spot beside a dark one). A single dark spot below the minimum fails the path even when the average holds - the reason a spot check, not just an average, is required. A design aid; the adopted NFPA 101 / IBC edition and the AHJ govern.",
  };
}
export const egressLightingCheckExample = { inputs: { avg_fc: 1.2, min_fc: 0.15, max_fc: 3.0, mode: "emergency-initial" } };
ELECDESIGN_RENDERERS["egress-lighting-check"] = _simpleRenderer({
  citation: "Citation: egress lighting minimums per NFPA 101 / IBC: normal at least 1 fc at every point (IBC 2027 1008.2.1, NFPA 101 7.8.1.3), and at least 10 fc average along interior exit stairways and landings in use (IBC 2027 1008.2.1; 2021 applied 10 fc to exit access and exit stairways); emergency initial 1.0 fc avg / 0.1 fc min and 90-min end 0.6 fc avg / 0.06 fc min, max/min <= 40:1 (NFPA 101 7.9.2.1). The adopted NFPA 101 / IBC edition and the AHJ govern.",
  example: egressLightingCheckExample.inputs,
  fields: [
    { key: "avg_fc", label: "Average illuminance (fc)", kind: "number" },
    { key: "min_fc", label: "Minimum illuminance (fc)", kind: "number" },
    { key: "max_fc", label: "Maximum illuminance (fc)", kind: "number" },
    { key: "mode", label: "Mode", kind: "select", options: [
      { value: "normal", label: "Normal (at least 1 fc at every point)" },
      { value: "stairway", label: "Interior exit stairway in use (10 fc average, 1 fc every point)" },
      { value: "emergency-initial", label: "Emergency, initial (1.0 fc avg / 0.1 fc min)" },
      { value: "emergency-90min-end", label: "Emergency, 90-min end (0.6 / 0.06)" },
    ] },
  ],
  outputs: [
    { key: "res", id: "elc-out-res", label: "Result", value: (r) => r.pass ? "COMPLIANT" : "NON-COMPLIANT" },
    { key: "det", id: "elc-out-det", label: "Checks", value: (r) => "avg " + (r.avg_ok ? "OK" : "FAIL") + " (>=" + r.avg_thr + "), min " + (r.min_ok ? "OK" : "FAIL") + " (>=" + r.min_thr + "), max/min " + fmt(r.max_min, 0) + (r.ratio_applies ? " (" + (r.ratio_ok ? "OK" : "FAIL") + ", <=40)" : " (the 40:1 limit applies to emergency lighting only)") },
    { key: "n", id: "elc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeEgressLightingCheck,
});

// ===================== spec-v525: neutral grounding resistor sizing (IEEE 142) =====================
// dims: in { system_voltage_ll_v: M L^2 T^-3 I^-1, target_fault_a: I, duty: dimensionless } out: { v_ln_v: M L^2 T^-3 I^-1, r_ohm: M L^2 T^-3 I^-2, p_watt: M L^2 T^-3 }
export function computeNeutralGroundingResistor({ system_voltage_ll_v = 0, target_fault_a = 0, duty = "hrg" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const vll = Number(system_voltage_ll_v) || 0;
  const i = Number(target_fault_a) || 0;
  if (String(duty) !== "lrg" && String(duty) !== "hrg") return { error: "Duty must be hrg (high-resistance, continuous) or lrg (low-resistance, short-time)." };
  const d = String(duty);
  if (!(vll > 0)) return { error: "System line-to-line voltage must be positive (V)." };
  if (!(i > 0)) return { error: "Target fault current must be positive (A)." };
  const v_ln_v = vll / Math.sqrt(3);
  const r_ohm = v_ln_v / i;
  const p_watt = i * i * r_ohm;
  if (![v_ln_v, r_ohm, p_watt].every(Number.isFinite)) return { error: "NGR-sizing math is not a finite value." };
  return {
    v_ln_v, r_ohm, p_watt, duty: d,
    note: "Neutral grounding resistor sizing (IEEE 142). The resistor sees the LINE-TO-NEUTRAL voltage, V_LN = V_LL / sqrt(3), not the line-to-line -- sizing off V_LL makes the resistor sqrt(3) too large and the fault current too small to detect. R = V_LN / I_ground, and P = I_ground^2 x R (which equals V_LN x I_ground). A high-resistance ground (HRG) limits the fault to a few amps and lets the plant run through the first fault, and its resistor is rated for CONTINUOUS dissipation; a low-resistance ground (LRG) limits it to 100 to 400 A for fast coordinated tripping, and its resistor is rated only for the SHORT trip time. For an HRG the resistor current must exceed the system's total charging current to control transient overvoltage. A design aid, not the engineer of record; IEEE 142 and the protection scheme govern.",
  };
}
export const neutralGroundingResistorExample = { inputs: { system_voltage_ll_v: 480, target_fault_a: 5, duty: "hrg" } };

ELECDESIGN_RENDERERS["neutral-grounding-resistor"] = _simpleRenderer({
  citation: "Citation: neutral grounding resistor sizing (IEEE 142 grounding practice): V_LN = V_LL / sqrt(3); R = V_LN / I_ground; P = I_ground^2 x R = V_LN x I_ground. The resistor sees line-to-neutral, not line-to-line. HRG limits to a few amps (continuous rating); LRG to 100-400 A (short-time rating). A design aid; IEEE 142 and the protection scheme govern.",
  example: neutralGroundingResistorExample.inputs,
  fields: [
    { key: "system_voltage_ll_v", label: "System line-to-line voltage (V)", kind: "number" },
    { key: "target_fault_a", label: "Target ground-fault current (A)", kind: "number" },
    { key: "duty", label: "Grounding duty", kind: "select", default: "hrg", options: [
      { value: "hrg", label: "High-resistance (HRG) - continuous rating" },
      { value: "lrg", label: "Low-resistance (LRG) - short-time rating" },
    ] },
  ],
  outputs: [
    { key: "vln", id: "ngr-out-vln", label: "Voltage across the resistor (line-to-neutral)", value: (r) => fmt(r.v_ln_v, 1) + " V" },
    { key: "r", id: "ngr-out-r", label: "Resistor value", value: (r) => fmt(r.r_ohm, 2) + " ohm" },
    { key: "p", id: "ngr-out-p", label: "Power dissipation", value: (r) => fmt(r.p_watt, 0) + " W (" + (r.duty === "hrg" ? "continuous" : "short-time trip rating") + ")" },
  ],
  compute: computeNeutralGroundingResistor,
});

// ===================== spec-v558: tolerable step and touch voltage (IEEE Std 80) =====================

// dims: in { clearing_time_s: T, surface_resistivity: dimensionless, native_resistivity: dimensionless, layer_thickness_m: L, body_weight: dimensionless } out: { cs: dimensionless, e_step_v: M L^2 T^-3 I^-1, e_touch_v: M L^2 T^-3 I^-1 }
export function computeStepTouchVoltage({ clearing_time_s = 0, surface_resistivity = 0, native_resistivity = 0, layer_thickness_m = 0, body_weight = "50" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const ts = Number(clearing_time_s) || 0;
  const rhos = Number(surface_resistivity) || 0;
  const rho = Number(native_resistivity) || 0;
  const hs = Number(layer_thickness_m) || 0;
  const bw = Number(body_weight) || 0;
  if (!(rhos > 0)) return { error: "Surface resistivity must be positive (ohm-m)." };
  if (!(rho > 0)) return { error: "Native resistivity must be positive (ohm-m)." };
  if (!(hs > 0)) return { error: "Surface layer thickness must be positive (m)." };
  if (!(ts > 0)) return { error: "Clearing time must be positive (s)." };
  // Dalziel's body-current relation, the basis of these limits, was fitted for shocks of 0.03 to
  // 3 s (IEEE 80). Shorter than that it promises tolerable voltages in the tens of kilovolts.
  if (ts < 0.03 || ts > 3) return { error: "Clearing time must be between 0.03 and 3 s, the range the IEEE 80 body-current relation covers." };
  if (bw !== 50 && bw !== 70) return { error: "Body weight must be 50 or 70 (kg)." };
  const cs = 1 - 0.09 * (1 - rho / rhos) / (2 * hs + 0.09);
  const k = bw === 70 ? 0.157 : 0.116;
  const e_step_v = (1000 + 6 * cs * rhos) * k / Math.sqrt(ts);
  const e_touch_v = (1000 + 1.5 * cs * rhos) * k / Math.sqrt(ts);
  return {
    cs, e_step_v, e_touch_v, k,
    note: "Meeting a grid resistance target does not make the yard safe - the step and touch potentials must stay below these tolerable limits. A high-resistivity surface layer (crushed rock) over native soil raises the tolerable voltage through Cs (installers who omit the rock layer under-state it). The limits scale inversely with the square root of the fault clearing time, so a faster relay allows more. Touch is far more restrictive than step. IEEE 80 and a full grid analysis govern.",
  };
}

export const stepTouchVoltageExample = { inputs: { clearing_time_s: 0.5, surface_resistivity: 3000, native_resistivity: 100, layer_thickness_m: 0.1, body_weight: "50" } };

ELECDESIGN_RENDERERS["step-touch-voltage"] = _simpleRenderer({
  citation: "Citation: IEEE Std 80 tolerable step and touch voltage: Cs = 1 - 0.09 (1 - rho/rho_s)/(2 hs + 0.09); E_step = (1000 + 6 Cs rho_s) k/sqrt(ts); E_touch = (1000 + 1.5 Cs rho_s) k/sqrt(ts) (k = 0.116 for 50 kg, 0.157 for 70 kg). Meeting a grid resistance target does not make the yard safe; the crushed-rock surface layer raises the tolerable voltage via Cs; the limits scale inversely with the square root of the clearing time. IEEE 80 and a full grid analysis govern.",
  example: stepTouchVoltageExample.inputs,
  fields: [
    { key: "clearing_time_s", label: "Fault clearing time ts (s)", kind: "number" },
    { key: "surface_resistivity", label: "Surface (crushed-rock) resistivity rho_s (ohm-m)", kind: "number" },
    { key: "native_resistivity", label: "Native soil resistivity rho (ohm-m)", kind: "number" },
    { key: "layer_thickness_m", label: "Surface layer thickness hs (m)", kind: "number" },
    { key: "body_weight", label: "Body weight", kind: "select", default: "50", options: [{ value: "50", label: "50 kg (k = 0.116)" }, { value: "70", label: "70 kg (k = 0.157)" }] },
  ],
  outputs: [
    { key: "cs", id: "stv-out-cs", label: "Surface derating factor Cs", value: (r) => fmt(r.cs, 3) },
    { key: "es", id: "stv-out-es", label: "Tolerable step voltage", value: (r) => fmt(r.e_step_v, 0) + " V" },
    { key: "et", id: "stv-out-et", label: "Tolerable touch voltage (governs)", value: (r) => fmt(r.e_touch_v, 0) + " V" },
    { key: "n", id: "stv-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeStepTouchVoltage,
});

// ===================== spec-v610: ground potential rise screen (IEEE Std 80) =====================
// GPR = grid_current * grid_resistance. safe_by_gpr = tolerable_touch > 0 && GPR <= tolerable_touch.
// dims: in { grid_current_a: I, grid_resistance_ohm: M L^2 T^-3 I^-2, tolerable_touch_v: M L^2 T^-3 I^-1 } out: { gpr_v: M L^2 T^-3 I^-1, safe_by_gpr: dimensionless, margin_v: M L^2 T^-3 I^-1, ratio: dimensionless }
export function computeGroundPotentialRise({ grid_current_a = 0, grid_resistance_ohm = 0, tolerable_touch_v = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const ig = Number(grid_current_a) || 0;
  const rg = Number(grid_resistance_ohm) || 0;
  const et = Number(tolerable_touch_v) || 0;
  if (!(ig > 0)) return { error: "Grid current must be positive (A)." };
  if (!(rg > 0)) return { error: "Grid resistance must be positive (ohm)." };
  if (et < 0) return { error: "Tolerable touch voltage cannot be negative (V)." };
  const gpr_v = ig * rg;
  const has_limit = et > 0;
  const safe_by_gpr = has_limit && gpr_v <= et + 1e-9 * Math.abs(et);
  const margin_v = has_limit ? et - gpr_v : null;
  const ratio = has_limit ? gpr_v / et : null;
  return {
    gpr_v, has_limit, safe_by_gpr, margin_v, ratio,
    note: "The GPR is the whole grid's rise (grid current times grid resistance). The IEEE 80 shortcut: a GPR at or below the tolerable touch voltage means no yard point can exceed it, so no mesh or step analysis is needed. A GPR above the limit says nothing about any single footstep - the full mesh and step study is then required. The grid current is the portion of fault current returning through the grid to remote earth, not the total fault. IEEE Std 80 and a qualified grounding study govern - a screen, not a grounding design.",
  };
}
export const groundPotentialRiseExample = { inputs: { grid_current_a: 200, grid_resistance_ohm: 0.5, tolerable_touch_v: 200 } };
ELECDESIGN_RENDERERS["ground-potential-rise"] = _simpleRenderer({
  citation: "Citation: IEEE Std 80 ground potential rise: GPR = grid_current x grid_resistance; safe_by_gpr = GPR <= tolerable_touch. The GPR is the whole grid's rise; a GPR at or below the tolerable touch voltage means no yard point can exceed it (no mesh/step analysis needed), while a GPR above it requires the full mesh and step study. The grid current is the portion of fault current returning through the grid to remote earth, not the total fault. IEEE Std 80 and a qualified grounding study govern.",
  example: groundPotentialRiseExample.inputs,
  fields: [
    { key: "grid_current_a", label: "Grid current I_G (A)", kind: "number" },
    { key: "grid_resistance_ohm", label: "Grounding-grid resistance R_g (ohm)", kind: "number" },
    { key: "tolerable_touch_v", label: "Tolerable touch voltage (V, from step-touch-voltage; 0 to skip)", kind: "number" },
  ],
  outputs: [
    { key: "gpr", id: "gpr-out-gpr", label: "Ground potential rise", value: (r) => fmt(r.gpr_v, 0) + " V" },
    { key: "screen", id: "gpr-out-screen", label: "IEEE 80 screen", value: (r) => !r.has_limit ? "(enter a tolerable touch voltage to screen)" : r.safe_by_gpr ? "SAFE - GPR at or below tolerable touch (" + fmt(r.margin_v, 0) + " V margin); no mesh/step analysis needed" : "FAILS - GPR is " + fmt(r.ratio, 1) + "x the tolerable touch; full mesh/step study required" },
    { key: "n", id: "gpr-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeGroundPotentialRise,
});

// max-grid-resistance-for-touch: inverse of ground-potential-rise. The forward
// tile checks whether GPR = I_G x R_g clears the tolerable touch voltage; sizing
// the grid resistance target to pass that screen is the inverse:
// max_R_g = tolerable_touch_v / grid_current_a.
// dims: in { tolerable_touch_v: M L^2 T^-3 I^-1, grid_current_a: I } out: { max_grid_resistance_ohm: M L^2 T^-3 I^-2 }
export function computeMaxGridResistanceForTouch({ tolerable_touch_v = 0, grid_current_a = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const et = Number(tolerable_touch_v) || 0;
  const ig = Number(grid_current_a) || 0;
  if (!(et > 0)) return { error: "Tolerable touch voltage must be positive (V)." };
  if (!(ig > 0)) return { error: "Grid current must be positive (A)." };
  const max_grid_resistance_ohm = et / ig;
  return {
    max_grid_resistance_ohm,
    note: "The IEEE 80 GPR screen solved for the grid resistance: since GPR = grid current x grid resistance and the screen passes when GPR is at or below the tolerable touch voltage, the grid resistance must be at or below tolerable_touch / grid_current for the whole yard to clear without a mesh/step study. The grid current is the portion of fault current returning through the grid to remote earth, not the total fault; a lower grid resistance (more rods, a larger mesh, or better soil) or a lower grid current is needed if the target is impractical. IEEE Std 80 and a qualified grounding study govern - a screen, not a grounding design.",
  };
}
export const maxGridResistanceForTouchExample = { inputs: { tolerable_touch_v: 200, grid_current_a: 200 } };
ELECDESIGN_RENDERERS["max-grid-resistance-for-touch"] = _simpleRenderer({
  citation: "Citation: IEEE Std 80 ground potential rise GPR = grid_current x grid_resistance solved for the resistance: max_R_g = tolerable_touch / grid_current, the grid resistance target that keeps GPR at or below the tolerable touch voltage (no mesh/step analysis needed). The grid current is the portion of fault current returning through the grid, not the total fault. IEEE Std 80 and a qualified grounding study govern.",
  example: maxGridResistanceForTouchExample.inputs,
  fields: [
    { key: "tolerable_touch_v", label: "Tolerable touch voltage (V, from step-touch-voltage)", kind: "number" },
    { key: "grid_current_a", label: "Grid current I_G (A)", kind: "number" },
  ],
  outputs: [
    { key: "rg", id: "mgr-out-rg", label: "Max grid resistance to pass the screen", value: (r) => fmt(r.max_grid_resistance_ohm, 3) + " ohm" },
    { key: "n", id: "mgr-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeMaxGridResistanceForTouch,
});

// ===================== spec-v560: industrial control panel SCCR (UL 508A SB) =====================

// dims: in { component_sccrs_ka: dimensionless, feeder_ir_ka: I, available_fault_ka: I } out: { panel_sccr_ka: I, compliant: dimensionless, n: dimensionless }
export function computeSccrCombination({ component_sccrs_ka = [], feeder_ir_ka = 0, available_fault_ka = 0 } = {}) {
  let vals;
  if (Array.isArray(component_sccrs_ka)) vals = component_sccrs_ka.map(Number);
  else if (typeof component_sccrs_ka === "string") vals = component_sccrs_ka.split(/[\s,]+/).map((x) => x.trim()).filter((x) => x !== "").map(Number);
  else return { error: "Enter the component SCCRs (kA), comma or space separated." };
  if (!vals.length) return { error: "Enter at least one component SCCR (kA)." };
  for (const v of vals) if (!Number.isFinite(v)) return { error: "All component SCCRs must be finite numbers (kA)." };
  for (const v of vals) if (!(v > 0)) return { error: "Each component SCCR must be positive (kA)." };
  const feeder = Number(feeder_ir_ka) || 0;
  const fault = Number(available_fault_ka) || 0;
  if (!Number.isFinite(feeder) || feeder < 0) return { error: "Feeder interrupting rating must be non-negative (kA)." };
  if (!Number.isFinite(fault) || fault < 0) return { error: "Available fault current must be non-negative (kA)." };
  const candidates = feeder > 0 ? vals.concat([feeder]) : vals;
  const panel_sccr_ka = Math.min(...candidates);
  const governing_is_feeder = feeder > 0 && feeder === panel_sccr_ka && feeder < Math.min(...vals);
  // No fault current entered is no verdict; it used to read PASS against 0 kA.
  const compliant = fault > 0 ? panel_sccr_ka >= fault - 1e-9 * Math.abs(fault) : null;
  return {
    panel_sccr_ka, compliant, governing_is_feeder, n: vals.length,
    note: "The panel SCCR is the lowest-rated power-circuit component (one 5 kA contactor caps the panel), not the main device; the feeder overcurrent device's interrupting rating also bounds it. A current-limiting fuse or breaker ahead of a weak component can raise the combination rating through its let-through energy (a listed combination) - re-enter that component at its qualified rating. NEC 409.110 requires the SCCR to be marked and to meet or exceed the available fault. UL 508A and the AHJ govern.",
  };
}
export const sccrCombinationExample = { inputs: { component_sccrs_ka: "65, 5, 5, 10", feeder_ir_ka: 0, available_fault_ka: 22 } };
function renderSccrCombination(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: UL 508A Supplement SB industrial-control-panel SCCR (weakest-link method); NEC 409.110 / 110.10. The panel SCCR = min(component SCCRs, feeder OCPD interrupting rating), and it must meet or exceed the available fault current. One low-rated component caps the whole panel; a current-limiting fuse ahead of a weak component can raise the combination through its let-through. UL 508A and the AHJ govern.";
  const comps = makeTextarea("Component SCCRs (kA, comma or space separated)", "sccr-comps", { rows: "2" });
  comps.input.value = "65, 5, 5, 10";
  const feeder = makeNumber("Feeder OCPD interrupting rating (kA, 0 to omit)", "sccr-feeder", { step: "any", min: "0" });
  const fault = makeNumber("Available fault current (kA)", "sccr-fault", { step: "any", min: "0" });
  for (const f of [comps, feeder, fault]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { comps.input.value = "65, 5, 5, 10"; feeder.input.value = "0"; fault.input.value = "22"; update(); });
  const oSccr = makeOutputLine(outputRegion, "Panel SCCR (weakest link)", "sccr-out-sccr");
  const oComp = makeOutputLine(outputRegion, "Compliant with available fault?", "sccr-out-comp");
  const oNote = makeOutputLine(outputRegion, "Note", "sccr-out-note");
  const update = debounce(() => {
    const r = computeSccrCombination({ component_sccrs_ka: comps.input.value, feeder_ir_ka: Number(feeder.input.value) || 0, available_fault_ka: Number(fault.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["component_sccrs_ka", "feeder_ir_ka", "available_fault_ka"], r);
    if (r.error) { oSccr.textContent = r.error; oComp.textContent = "-"; oNote.textContent = ""; return; }
    oSccr.textContent = fmt(r.panel_sccr_ka, 1) + " kA (" + r.n + " " + (r.n === 1 ? "component" : "components") + (r.governing_is_feeder ? ", feeder IR governs" : "") + ")";
    oComp.textContent = r.compliant === null ? "Enter the available fault current for a verdict" : r.compliant ? "PASS (>= " + fmt(Number(fault.input.value) || 0, 1) + " kA fault)" : "FAIL - below the " + fmt(Number(fault.input.value) || 0, 1) + " kA fault; raise the weakest component";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [comps, feeder, fault]) f.input.addEventListener("input", update);
}
ELECDESIGN_RENDERERS["sccr-combination"] = renderSccrCombination;

// ===================== spec-v788: lightning rolling-sphere zone of protection =====================
// NFPA 780 rolling-sphere method: a strike terminates where a sphere of radius R (150 ft
// standard) touches. A single mast of height h shields a ground-level circle of radius
// d = sqrt(2 R h - h^2) for h <= R; for h >= R the ground-protected radius is capped at R
// (upper mast portions may need separate side-flash protection).
// dims: in { mast_height_ft: L, sphere_radius_ft: L } out: { protected_radius_ft: L, protected_area_ft2: L^2, sphere_radius_ft: L }
export function computeRollingSphereProtection({ mast_height_ft = 0, sphere_radius_ft = 150 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const h = Number(mast_height_ft) || 0;
  const R = Number(sphere_radius_ft) || 0;
  if (!(h > 0)) return { error: "Mast (air-terminal) height must be positive (ft)." };
  if (!(R > 0)) return { error: "Rolling-sphere radius must be positive (ft)." };
  const capped = h >= R;
  const protected_radius_ft = capped ? R : Math.sqrt(2 * R * h - h * h);
  const protected_area_ft2 = Math.PI * protected_radius_ft * protected_radius_ft;
  if (![protected_radius_ft, protected_area_ft2].every(Number.isFinite)) return { error: "Rolling-sphere math is not a finite value." };
  return {
    protected_radius_ft, protected_area_ft2, sphere_radius_ft: R, capped,
    note: "NFPA 780 rolling-sphere method: imagine a sphere of radius R (150 ft for the standard protection level; smaller radii apply for higher protection -- 100 ft for explosives under NFPA 780, down to 20 m for IEC 62305 LPL I) rolled over the structure -- lightning strikes wherever the sphere touches, and a mast or air terminal shields the ground circle the sphere cannot reach. For a mast of height h no taller than R, the protected ground radius is d = sqrt(2 R h - h^2); this is a single-mast estimate, and two or more masts protect the overlapping zone between them, which reaches higher than either alone. "
      + (capped ? "Because the mast is at least as tall as the sphere radius, the ground-protected radius is capped at R, and mast sections above height R can still take side flashes that need their own air terminals. " : "")
      + "The method sizes the zone, not the down-conductor, bonding, or grounding that a complete system also requires. A design aid; NFPA 780 and a lightning-protection engineer govern.",
  };
}
export const rollingSphereProtectionExample = { inputs: { mast_height_ft: 30, sphere_radius_ft: 150 } };
ELECDESIGN_RENDERERS["rolling-sphere-protection"] = _simpleRenderer({
  citation: "Citation: NFPA 780 rolling-sphere method: a strike terminates where a sphere of radius R (150 ft standard) touches; a single mast of height h <= R shields a ground circle of radius d = sqrt(2 R h - h^2). For h >= R the ground radius is capped at R and upper mast portions may need side-flash protection. A single-mast estimate; multiple masts protect the overlapping zone. Sizes the zone only, not the down-conductor / bonding / grounding. NFPA 780 and a lightning-protection engineer govern.",
  example: rollingSphereProtectionExample.inputs,
  fields: [
    { key: "mast_height_ft", label: "Mast / air-terminal height (ft)", kind: "number" },
    { key: "sphere_radius_ft", label: "Rolling-sphere radius (ft, 150 standard)", kind: "number", default: 150 },
  ],
  outputs: [
    { key: "r", id: "rsp-out-r", label: "Protected ground radius", value: (r) => fmt(r.protected_radius_ft, 1) + " ft" + (r.capped ? " (capped at R; see note)" : "") },
    { key: "a", id: "rsp-out-a", label: "Protected ground area", value: (r) => fmt(r.protected_area_ft2, 0) + " ft^2" },
    { key: "n", id: "rsp-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeRollingSphereProtection,
});

// ===================== spec-v979: room cavity ratio (RCR) for CU lookup =====================
// dims: in { room_length_ft: L, room_width_ft: L, cavity_height_ft: L } out: { room_cavity_ratio: dimensionless }
export function computeRoomCavityRatio({ room_length_ft = 40, room_width_ft = 30, cavity_height_ft = 8 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(room_length_ft > 0)) return { error: "Room length must be positive (ft)." };
  if (!(room_width_ft > 0)) return { error: "Room width must be positive (ft)." };
  if (!(cavity_height_ft > 0)) return { error: "Cavity height must be positive (ft)." };
  // IES zonal-cavity: RCR = 5 x cavity height x (L + W) / (L x W).
  const room_cavity_ratio = 5 * cavity_height_ft * (room_length_ft + room_width_ft) / (room_length_ft * room_width_ft);
  if (!Number.isFinite(room_cavity_ratio)) return { error: "Room-cavity-ratio math is not a finite value." };
  return {
    room_cavity_ratio,
    note: "The room cavity ratio (RCR), the shape number a lighting designer needs to read the coefficient of utilization (CU) off a luminaire's photometric report before running the lumen method. By the IES zonal-cavity method RCR = 5 x cavity height x (length + width) / (length x width), where the cavity height is the vertical distance from the luminaire plane down to the WORK PLANE (usually ~2.5 ft above the floor for a desk) -- NOT the full floor-to-ceiling height. A 40 x 30 ft room with an 8 ft luminaire-to-workplane cavity has an RCR of 5 x 8 x 70 / 1200 = 2.33. A tall, narrow room (a big cavity height relative to its floor area) has a HIGH RCR, meaning more of the light bounces off the walls and less reaches the work plane, so the CU is lower; a low, wide room has a low RCR and a higher CU. The designer enters this RCR (with the ceiling, wall, and floor reflectances) into the manufacturer's CU table to pick the CU, then that CU goes into the lumen-method fixture count (lumen-method). The same formula gives the ceiling and floor cavity ratios using their cavity heights when the reflectances must be corrected to the work-plane cavity. A design input; the fixture's photometric (IES) file and the actual surface reflectances govern the CU that follows.",
  };
}

export const roomCavityRatioExample = { inputs: { room_length_ft: 40, room_width_ft: 30, cavity_height_ft: 8 } };

ELECDESIGN_RENDERERS["room-cavity-ratio"] = _simpleRenderer({
  citation: "Citation: room cavity ratio, IES zonal-cavity method, by name. RCR = 5 x cavity height x (L + W) / (L x W); cavity height = luminaire plane to the WORK plane (not floor to ceiling). The RCR (with the surface reflectances) reads the CU off the fixture's photometric report, which feeds the lumen method. The IES photometric file and the actual reflectances govern the CU.",
  example: roomCavityRatioExample.inputs,
  fields: [
    { key: "room_length_ft", label: "Room length (ft)", kind: "number" },
    { key: "room_width_ft", label: "Room width (ft)", kind: "number" },
    { key: "cavity_height_ft", label: "Cavity height: luminaire to work plane (ft)", kind: "number" },
  ],
  outputs: [
    { key: "r", id: "rcr-out-r", label: "Room cavity ratio (RCR)", value: (r) => fmt(r.room_cavity_ratio, 2) },
    { key: "n", id: "rcr-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeRoomCavityRatio,
});

// ===================== spec-v982: luminaire spacing-to-mounting-height ratio =====================
// dims: in { smh_ratio: dimensionless, mounting_height_ft: L, actual_spacing_ft: L } out: { max_spacing_ft: L }
export function computeLuminaireSpacingMh({ smh_ratio = 1.3, mounting_height_ft = 8, actual_spacing_ft = 9 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(smh_ratio > 0)) return { error: "Spacing-to-mounting-height ratio must be positive." };
  if (!(mounting_height_ft > 0)) return { error: "Mounting height above the work plane must be positive (ft)." };
  if (!(actual_spacing_ft > 0)) return { error: "Actual spacing must be positive (ft)." };
  // IES spacing criterion: max center-to-center spacing = SMH x mounting height above the work plane.
  const max_spacing_ft = smh_ratio * mounting_height_ft;
  if (!Number.isFinite(max_spacing_ft)) return { error: "Spacing math is not a finite value." };
  // Relative 1e-9: 1.2 x 6 is 7.199999999999999, and a 7.2 ft layout read TOO WIDE (fixed 2026-10-01).
  const ok = actual_spacing_ft <= max_spacing_ft * (1 + 1e-9);
  const verdict = ok
    ? "OK: the proposed spacing is at or below the maximum, so the illuminance stays reasonably uniform."
    : "TOO WIDE: the proposed spacing exceeds the maximum -- expect scalloping / dark spots between fixtures. Tighten the layout or add a row.";
  return {
    max_spacing_ft,
    verdict,
    note: "The maximum center-to-center spacing between luminaires for reasonably uniform light, from the fixture's spacing criterion (SC), historically the spacing-to-mounting-height ratio (S/MH or SMH). Every photometric report publishes this ratio; the maximum spacing is simply SMH x the mounting height MEASURED ABOVE THE WORK PLANE (luminaire plane down to the ~2.5 ft desk height, not floor-to-ceiling). A fixture with an SMH of 1.3 mounted 8 ft above the work plane may be spaced up to 1.3 x 8 = 10.4 ft apart; a proposed 9 ft layout is fine, but a 12 ft layout would leave dark scallops between fixtures. Narrow-beam or high-bay optics have a lower SMH (nearer 0.5-1.0) and must be spaced tighter; wide-distribution troffers run higher (1.2-1.5). The perimeter row is usually set at about half this spacing off the wall. A layout screen; the fixture's actual photometric distribution, the room's reflectances, and the uniformity ratio the designer targets govern the final spacing.",
  };
}

export const luminaireSpacingMhExample = { inputs: { smh_ratio: 1.3, mounting_height_ft: 8, actual_spacing_ft: 9 } };

ELECDESIGN_RENDERERS["luminaire-spacing-mh-ratio"] = _simpleRenderer({
  citation: "Citation: luminaire spacing criterion (SC), historically the spacing-to-mounting-height ratio (S/MH), IES, by name. Max center-to-center spacing = SMH x mounting height above the WORK plane. The fixture's photometric distribution, the room reflectances, and the target uniformity govern the final layout.",
  example: luminaireSpacingMhExample.inputs,
  fields: [
    { key: "smh_ratio", label: "Spacing-to-mounting-height ratio (from the photometric report)", kind: "number", whenBlank: 1.3 },
    { key: "mounting_height_ft", label: "Mounting height above the work plane (ft)", kind: "number", whenBlank: 8 },
    { key: "actual_spacing_ft", label: "Proposed center-to-center spacing (ft)", kind: "number", whenBlank: 9 },
  ],
  outputs: [
    { key: "s", id: "smh-out-s", label: "Max spacing (ft)", value: (r) => fmt(r.max_spacing_ft, 2) },
    { key: "v", id: "smh-out-v", label: "Verdict", value: (r) => r.verdict },
    { key: "n", id: "smh-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeLuminaireSpacingMh,
});

// ===========================================================================
// spec-v1420, v1421, v1422: the electrical power-system band of the
// 2026-08-26 trade expansion. See specs/scope-trade-expansion.md.
//
// spec-v1423 (infinite-bus transformer secondary fault) and spec-v1424
// (nonlinear neutral current) were CUT as duplicates -- the catalog's
// point-to-point short-circuit tile already returns the infinite-bus
// secondary fault current, and its three-phase neutral tile already returns
// the triplen neutral current and the neutral-as-CCC determination.
// ===========================================================================

// ===================== spec-v1420: ground grid conductor sizing (IEEE 80) =====================
// IEEE 80 Kf constants: the temperature limit is set by the JOINT, not the conductor,
// which is why the same copper gets a different constant depending on how it is joined.
// Kf values are IEEE 80 Table 2 rows. Until 2026-09-24 the bolted-copper
// constant was 11.5, in no row (the 250 C hard-drawn row is 11.78), so 4/0
// passed an 18 kA / 1 s fault it is 0.4 kcmil short for; steel was 15.9 for
// 15.95; and copper-clad steel was one value where the table has three.
export const IEEE80_KF = {
  copper_brazed: { kf: 7.00, label: "Soft-drawn copper, to its fusing temperature (exothermic joints)" },
  copper_hard_brazed: { kf: 7.06, label: "Hard-drawn copper, to its fusing temperature" },
  copper_bolted: { kf: 11.78, label: "Hard-drawn copper limited to 250 C (bolted or pressure connections)" },
  copper_clad_steel: { kf: 14.64, label: "Copper-clad steel rod (20% conductivity)" },
  copper_clad_steel_wire_40: { kf: 10.45, label: "Copper-clad steel wire (40% conductivity)" },
  copper_clad_steel_wire_30: { kf: 12.06, label: "Copper-clad steel wire (30% conductivity)" },
  steel: { kf: 15.95, label: "Steel 1020" },
};

// dims: in { fault_current_ka: I, clearing_time_s: T, material: dimensionless, installed_kcmil: L^2 } out: { area_kcmil: L^2, area_cmil: L^2 }
export function computeGroundingGridConductor({ fault_current_ka = 0, clearing_time_s = 0, material = "copper_brazed", installed_kcmil = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const m = IEEE80_KF[material];
  if (!m) return { error: "Material and joint type must be one of the listed IEEE 80 combinations." };
  if (!(fault_current_ka > 0)) return { error: "Symmetrical fault current must be positive (kA)." };
  if (!(clearing_time_s > 0)) return { error: "Fault duration must be positive (s)." };
  installed_kcmil = Number(installed_kcmil);
  if (!(installed_kcmil >= 0)) return { error: "Installed conductor size cannot be negative." };
  // Scales with the SQUARE ROOT of time and LINEARLY with current: faster protection is a
  // real substitute for copper, and high available fault current costs conductor everywhere.
  const area_kcmil = fault_current_ka * m.kf * Math.sqrt(clearing_time_s);
  const area_cmil = area_kcmil * 1000;
  const adequate = installed_kcmil > 0 ? installed_kcmil >= area_kcmil - 1e-9 * Math.abs(area_kcmil) : null;
  const verdict = installed_kcmil === 0
    ? "no installed size entered"
    : adequate
      ? "the installed " + fmt(installed_kcmil, 1) + " kcmil clears the thermal minimum with " + fmt(installed_kcmil - area_kcmil, 1) + " kcmil to spare"
      : "the installed " + fmt(installed_kcmil, 1) + " kcmil is " + fmt(area_kcmil - installed_kcmil, 1) + " kcmil SHORT of the thermal minimum";
  if (![area_kcmil, area_cmil].every(Number.isFinite)) return { error: "Grid-conductor math is not a finite value." };
  return {
    area_kcmil,
    area_cmil,
    kf: m.kf,
    adequate,
    verdict,
    note: "The smallest grounding-grid conductor that survives a fault long enough for protection to clear it, by the IEEE 80 sizing relation. The conductor has to carry the fault without reaching a temperature that damages it or, worse, its joints -- and the constant encodes the material's thermal capacity and its temperature limit, where the limit is set by the JOINT rather than by the conductor. A bolted or pressure connection has to be held far below the conductor's fusing point while an exothermic or brazed connection can go much higher, which is why the same copper gets a different constant depending on how it is joined. Two properties of the relation matter in practice. It scales with the SQUARE ROOT of time, so a fault that clears in a quarter of the time needs only half the conductor, which makes protection speed a real substitute for copper. And it scales LINEARLY with current, so a system with high available fault current needs proportionally more conductor everywhere in the grid. A conductor carrying 12 kA for 0.5 s needs 59.4 kcmil of copper at its fusing limit or 135.3 kcmil of steel 1020 -- copper needs less than half the area for the same duty, which is most of the reason grids are copper. But the thermal number is a FLOOR and not a specification: a buried grid conductor is handled, tamped over, and expected to last forty years in soil, so 4/0 copper is the common practical minimum regardless of what the thermal calculation allows. This is the bare-grid counterpart to the insulated-conductor thermal withstand calculation, which works from the ICEA adiabatic relation and an insulation temperature limit instead. A screen, never a stamp; IEEE 80 in full, the soil and corrosion conditions, and the engineer of record govern.",
  };
}

export const groundingGridConductorExample = { inputs: { fault_current_ka: 12, clearing_time_s: 0.5, material: "copper_brazed", installed_kcmil: 211.6 } };

ELECDESIGN_RENDERERS["grounding-grid-conductor"] = _simpleRenderer({
  citation: "Citation: IEEE Std 80 ground-grid conductor sizing, A in kcmil = I in kA x Kf x sqrt(tc), cited by name and not reproduced; the Kf constants for copper, copper-clad steel, and steel encode the material's thermal capacity and the temperature limit its JOINT type allows. The thermal answer is a floor -- mechanical and corrosion requirements usually set a larger practical minimum. A screen, never a stamp; IEEE 80 in full and the engineer of record govern.",
  example: groundingGridConductorExample.inputs,
  fields: [
    { key: "fault_current_ka", label: "Symmetrical fault current through the conductor (kA)", kind: "number" },
    { key: "clearing_time_s", label: "Fault duration (s)", kind: "number" },
    { key: "material", label: "Material and joint type", kind: "select", options: Object.keys(IEEE80_KF).map((k) => ({ value: k, label: IEEE80_KF[k].label })) },
    { key: "installed_kcmil", label: "Installed conductor size (kcmil, 0 to skip)", kind: "number" },
  ],
  outputs: [
    { key: "a", id: "ggc-out-a", label: "Thermal minimum area", value: (r) => fmt(r.area_kcmil, 1) + " kcmil (" + fmt(r.area_cmil, 0) + " circular mils)" },
    { key: "k", id: "ggc-out-k", label: "Kf for this material and joint", value: (r) => fmt(r.kf, 2) },
    { key: "v", id: "ggc-out-v", label: "Against the installed conductor", value: (r) => r.verdict },
    { key: "n", id: "ggc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeGroundingGridConductor,
});

// ===================== spec-v1421: overcurrent selective coordination screen =====================
// dims: in { device_type: dimensionless, upstream_rating_a: I, downstream_rating_a: I, published_ratio: dimensionless, instantaneous_multiplier: dimensionless, available_fault_a: I, pickup_tolerance_pct: dimensionless } out: { ratio: dimensionless, pickup_a: I, pickup_low_a: I, coordinated_to_a: I, published_ratio: dimensionless }
export function computeSelectiveCoordinationScreen({ device_type = "fuse", upstream_rating_a = 0, downstream_rating_a = 0, published_ratio = 2, instantaneous_multiplier = 10, available_fault_a = 0, pickup_tolerance_pct = 25 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (device_type !== "fuse" && device_type !== "breaker") return { error: "Device type must be fuse or breaker." };
  if (!(upstream_rating_a > 0)) return { error: "Upstream device rating must be positive." };
  if (!(downstream_rating_a > 0)) return { error: "Downstream device rating must be positive." };
  if (!(upstream_rating_a >= downstream_rating_a)) return { error: "The upstream device should not be smaller than the downstream one." };
  // Two breakers of one rating share a time-current curve: either can open first.
  if (device_type === "breaker" && !(upstream_rating_a > downstream_rating_a)) return { error: "Two breakers of the same rating cannot coordinate; the upstream device must be larger." };
  if (!(available_fault_a > 0)) return { error: "Available fault current at the downstream device must be positive." };
  const ratio = upstream_rating_a / downstream_rating_a;
  if (device_type === "fuse") {
    if (!(published_ratio >= 1)) return { error: "A published fuse selectivity ratio is 1 or more (typically 1.5 to 8)." };
    // Within a family, meeting the PUBLISHED ratio coordinates all the way to the
    // interrupting rating -- the ratio table is the whole answer.
    const coordinated = ratio >= published_ratio * (1 - 1e-9);
    return {
      ratio,
      published_ratio,
      pickup_a: null,
      pickup_low_a: null,
      // null = to the interrupting rating (a non-finite field would breach the tile contract).
      coordinated_to_a: coordinated ? null : 0,
      coordinated,
      verdict: coordinated
        ? "COORDINATED: " + fmt(ratio, 2) + ":1 meets the family's published " + fmt(published_ratio, 2) + ":1, so selectivity holds at any fault current up to the interrupting rating"
        : "NOT coordinated: " + fmt(ratio, 2) + ":1 is below the family's published " + fmt(published_ratio, 2) + ":1 -- the upstream fuse may open before the downstream one clears",
      note: "Whether two overcurrent devices in series will let the downstream one clear a fault alone, screened the way each device type actually behaves. Fuses coordinate on a RATIO, and the ratio is a published test result for a specific fuse family rather than a general rule. Within a family, an upstream fuse at or above the published ratio will not open before a downstream one clears, at any fault current up to the interrupting rating -- which is why fuses coordinate all the way down and why the ratio table is the whole answer. Circuit breakers fail differently and that is the part worth understanding. A thermal-magnetic breaker's instantaneous element trips essentially without delay, so once the fault current exceeds the upstream breaker's instantaneous pickup, BOTH devices open and selectivity is lost no matter how far apart the ratings are: a 400 A upstream against a 100 A downstream looks like a comfortable four-to-one and coordinates not at all above the pickup. Coordination therefore holds only up to that pickup current -- and the pickup is a tolerance band, commonly plus or minus 10 to 25 percent, so it holds only to the LOW edge of the band (Bussmann's 400 A breaker at 5x can trip at 1,500 A, not 2,000); enter the manufacturer's band, or 0 for a nominal-only screen. Whether that is acceptable depends entirely on the available fault current at the downstream device. The breaker case has three fixes and they are all real work: raise the instantaneous setting if the breaker allows it and the downstream equipment survives the longer clearing time, move to a breaker with a short-time delay and no instantaneous -- which raises incident energy, so the arc-flash and coordination requirements genuinely conflict -- or use fuses. A screen, never a study: the manufacturer's published ratio tables and time-current curves, a full coordination study, and the engineer of record govern.",
    };
  }
  if (!(instantaneous_multiplier > 0)) return { error: "The instantaneous pickup multiplier must be positive." };
  // Above the upstream instantaneous pickup BOTH devices open, no matter the ratio.
  // The pickup is a band, not a line. Bussmann (Selective Coordination, 2008)
  // puts a 400 A breaker at 5x "as low as 2000A times 0.75 = 1500A (+/- 25%
  // band)"; until 2026-10-01 the screen used the nominal pickup and called
  // 1,800 and 2,000 A coordinated. Coordination holds to the LOW edge.
  if (!(pickup_tolerance_pct >= 0 && pickup_tolerance_pct < 100)) return { error: "The pickup tolerance must be 0 to under 100 percent." };
  const pickup_a = upstream_rating_a * instantaneous_multiplier;
  const pickup_low_a = pickup_a * (1 - pickup_tolerance_pct / 100);
  const coordinated = available_fault_a <= pickup_low_a * (1 + 1e-9);
  if (![ratio, pickup_a].every(Number.isFinite)) return { error: "Coordination-screen math is not a finite value." };
  return {
    ratio,
    published_ratio: null,
    pickup_a,
    pickup_low_a,
    coordinated_to_a: pickup_low_a,
    coordinated,
    verdict: coordinated
      ? "COORDINATED up to " + fmt(pickup_low_a, 0) + " A, the low edge of the " + fmt(pickup_a, 0) + " A instantaneous pickup band, and the " + fmt(available_fault_a, 0) + " A available sits at or below it"
      : "NOT selectively coordinated: coordination holds only to " + fmt(pickup_low_a, 0) + " A, the low edge of the " + fmt(pickup_a, 0) + " A instantaneous pickup band, and " + fmt(available_fault_a, 0) + " A is available, so both devices can open. The ratio of " + fmt(ratio, 2) + ":1 is irrelevant above the pickup",
    note: "Whether two overcurrent devices in series will let the downstream one clear a fault alone, screened the way each device type actually behaves. Fuses coordinate on a RATIO, and the ratio is a published test result for a specific fuse family rather than a general rule. Within a family, an upstream fuse at or above the published ratio will not open before a downstream one clears, at any fault current up to the interrupting rating -- which is why fuses coordinate all the way down and why the ratio table is the whole answer. Circuit breakers fail differently and that is the part worth understanding. A thermal-magnetic breaker's instantaneous element trips essentially without delay, so once the fault current exceeds the upstream breaker's instantaneous pickup, BOTH devices open and selectivity is lost no matter how far apart the ratings are: a 400 A upstream against a 100 A downstream looks like a comfortable four-to-one and coordinates not at all above the pickup. Coordination therefore holds only up to that pickup current -- and the pickup is a tolerance band, commonly plus or minus 10 to 25 percent, so it holds only to the LOW edge of the band (Bussmann's 400 A breaker at 5x can trip at 1,500 A, not 2,000); enter the manufacturer's band, or 0 for a nominal-only screen. Whether that is acceptable depends entirely on the available fault current at the downstream device. The breaker case has three fixes and they are all real work: raise the instantaneous setting if the breaker allows it and the downstream equipment survives the longer clearing time, move to a breaker with a short-time delay and no instantaneous -- which raises incident energy, so the arc-flash and coordination requirements genuinely conflict -- or use fuses. A screen, never a study: the manufacturer's published ratio tables and time-current curves, a full coordination study, and the engineer of record govern.",
  };
}

export const selectiveCoordinationScreenExample = { inputs: { device_type: "breaker", upstream_rating_a: 400, downstream_rating_a: 100, published_ratio: 2, instantaneous_multiplier: 10, available_fault_a: 12000 } };

ELECDESIGN_RENDERERS["selective-coordination-screen"] = _simpleRenderer({
  citation: "Citation: selective coordination screened by device type -- fuses against the manufacturer's published minimum ratio for the family (commonly 2:1), which holds to the interrupting rating, and breakers only up to the low edge of the upstream instantaneous pickup band, above which both devices open. Cited by name; the ratio and the instantaneous setting are the manufacturer's published values and are entered rather than bundled. A screen, never a study: the published time-current curves, a full coordination study, and the engineer of record govern.",
  example: selectiveCoordinationScreenExample.inputs,
  fields: [
    { key: "device_type", label: "Device type", kind: "select", options: [{ value: "fuse", label: "Fuses (ratio method)" }, { value: "breaker", label: "Circuit breakers (instantaneous pickup)" }] },
    { key: "upstream_rating_a", label: "Upstream device rating (A)", kind: "number" },
    { key: "downstream_rating_a", label: "Downstream device rating (A)", kind: "number" },
    { key: "published_ratio", label: "Published fuse ratio for the family (fuses only)", kind: "number", whenBlank: 2 },
    { key: "instantaneous_multiplier", label: "Upstream instantaneous pickup, x rating (breakers only)", kind: "number", whenBlank: 10 },
    { key: "pickup_tolerance_pct", label: "Instantaneous pickup tolerance, +/- % (breakers only; Bussmann's example uses 25)", kind: "number", default: 25 },
    { key: "available_fault_a", label: "Available fault current at the downstream device (A)", kind: "number" },
  ],
  outputs: [
    { key: "r", id: "selc-out-r", label: "Rating ratio", value: (r) => fmt(r.ratio, 2) + " : 1" },
    { key: "p", id: "selc-out-p", label: "Instantaneous pickup", value: (r) => r.pickup_a === null ? "not applicable to fuses" : fmt(r.pickup_a, 0) + " A" },
    { key: "c", id: "selc-out-c", label: "Coordination holds to", value: (r) => (r.coordinated_to_a === null ? "the interrupting rating" : r.coordinated_to_a === 0 ? "no fault current -- the ratio is not met" : fmt(r.coordinated_to_a, 0) + " A") },
    { key: "v", id: "selc-out-v", label: "Against the available fault current", value: (r) => r.verdict },
    { key: "n", id: "selc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeSelectiveCoordinationScreen,
});

// ===================== spec-v1422: current-limiting let-through and downstream withstand =====================
// dims: in { conductor_cmil: L^2, initial_temp_c: T, damage_temp_c: T, duration_s: T, let_through_i2t: I^2 T, let_through_peak_a: I, equipment_peak_withstand_a: I } out: { withstand_a: I, withstand_i2t: I^2 T, margin: dimensionless }
export function computeFuseLetThrough({ conductor_cmil = 0, initial_temp_c = 75, damage_temp_c = 250, duration_s = 0.01, let_through_i2t = 0, let_through_peak_a = 0, equipment_peak_withstand_a = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page's cleared box is not 0 C; an omitted key keeps the 75 C default.
  if (initial_temp_c === null || initial_temp_c === "") return { error: "Enter the initial conductor temperature (C)." };
  if (!(conductor_cmil > 0)) return { error: "Conductor area must be positive (circular mils)." };
  if (!(damage_temp_c > initial_temp_c)) return { error: "The insulation damage temperature must exceed the initial temperature." };
  if (!(duration_s > 0)) return { error: "Fault duration must be positive." };
  if (!(let_through_i2t > 0)) return { error: "Device let-through I-squared-t must be positive (read it off the manufacturer's curve)." };
  if (!(let_through_peak_a >= 0)) return { error: "Device peak let-through cannot be negative." };
  if (!(equipment_peak_withstand_a >= 0)) return { error: "Equipment peak withstand cannot be negative." };
  // The copper ICEA/Onderdonk relation: (I / A)^2 t = 0.0297 log10((T2 + 234) / (T1 + 234)),
  // I in amps and A in circular mils, so I = A sqrt(0.0297 log / t). Until
  // 2026-09-19 the 0.0297 sat OUTSIDE the root, 5.8x low on current and 34x on
  // I^2t (conservative, but the withstand was not the ICEA figure).
  const withstand_a = conductor_cmil * Math.sqrt(0.0297 * Math.log10((damage_temp_c + 234) / (initial_temp_c + 234)) / duration_s);
  const withstand_i2t = withstand_a * withstand_a * duration_s;
  const margin = withstand_i2t / let_through_i2t;
  const thermal_ok = margin >= 1 - 1e-9 * Math.abs(1);
  const peak_ok = (let_through_peak_a > 0 && equipment_peak_withstand_a > 0) ? let_through_peak_a <= equipment_peak_withstand_a + 1e-9 * Math.abs(equipment_peak_withstand_a) : null;
  const peak_verdict = peak_ok === null
    ? "no peak comparison entered"
    : peak_ok
      ? "the device's " + fmt(let_through_peak_a, 0) + " A peak let-through is inside the equipment's " + fmt(equipment_peak_withstand_a, 0) + " A peak withstand"
      : "the device's " + fmt(let_through_peak_a, 0) + " A peak let-through EXCEEDS the equipment's " + fmt(equipment_peak_withstand_a, 0) + " A peak withstand -- this is the magnetic force that bends busbars and rips apart terminations";
  if (![withstand_a, withstand_i2t, margin].every(Number.isFinite)) return { error: "Let-through math is not a finite value." };
  return {
    withstand_a,
    withstand_i2t,
    margin,
    thermal_ok,
    peak_ok,
    peak_verdict,
    series_rating_rule: "A let-through curve does NOT permit a downstream device to be applied above its own interrupting rating. That is a SERIES RATING, and a series rating exists only as a tested combination published by the manufacturer and marked on the equipment: it cannot be calculated, it cannot be inferred from a let-through curve, and the code requires the specific combination be listed.",
    note: "Whether a current-limiting device's let-through protects the conductor and equipment behind it. A current-limiting fuse or breaker opens inside the first quarter cycle, before the fault current reaches its prospective peak, and what it lets through is characterized two ways on the manufacturer's curve: PEAK let-through current, which drives the magnetic forces that bend busbars and rip apart terminations, and let-through I-squared-t, which drives the heating that damages insulation. Downstream conductors and equipment have to survive both, so both are compared. The margin is usually enormous, and that is the point -- a current-limiting device converts an unprotectable conductor into a protected one, and the arithmetic shows by how much. A 4 AWG copper conductor at 41,740 circular mils, 75 C initial and a 250 C insulation damage limit, withstands about 10,080,000 A2s -- 31,760 A for 0.01 s -- against a device letting through 25,000 A2s, a margin of about 400 to one. The adiabatic withstand is a fixed I2t, so time is what decides: an unrestricted 25 kA fault cleared in 0.01 s is 6,250,000 A2s, inside the withstand, but the same fault left for three cycles (0.05 s) is 31,250,000 A2s, three times it, and the insulation is destroyed whether or not the breaker eventually opens. That is what a current-limiting device buys. What a let-through curve does NOT do is let a downstream device be applied above its own interrupting rating. That is a series rating, it exists only as a tested combination published by the manufacturer and marked on the equipment, and it cannot be calculated or inferred from a curve. This is the device-curve counterpart to the conductor short-circuit withstand calculation, which works from the raw available fault current instead. A screen; the manufacturer's published let-through curves, the equipment's marked ratings, and the engineer of record govern.",
  };
}

export const fuseLetThroughExample = { inputs: { conductor_cmil: 41740, initial_temp_c: 75, damage_temp_c: 250, duration_s: 0.01, let_through_i2t: 25000, let_through_peak_a: 12000, equipment_peak_withstand_a: 25000 } };

ELECDESIGN_RENDERERS["fuse-let-through"] = _simpleRenderer({
  citation: "Citation: conductor thermal withstand by the public-domain ICEA / Onderdonk adiabatic relation (copper constants 0.0297 and 234), compared against the current-limiting device's published let-through I-squared-t and peak current, by name. The let-through values are read off the manufacturer's curve and entered. A series rating is a TESTED, listed, marked combination per NEC 240.86 and cannot be calculated from a let-through curve. The manufacturer's curves, the equipment's marked ratings, and the engineer of record govern.",
  example: fuseLetThroughExample.inputs,
  fields: [
    { key: "conductor_cmil", label: "Conductor area (circular mils)", kind: "number" },
    { key: "initial_temp_c", label: "Initial conductor temperature (deg C)", kind: "number", default: 75, attrs: { step: "any" }, required: true },
    { key: "damage_temp_c", label: "Insulation damage temperature (deg C)", kind: "number", whenBlank: 250 },
    { key: "duration_s", label: "Fault duration basis (s)", kind: "number", whenBlank: 0.01 },
    { key: "let_through_i2t", label: "Device let-through I-squared-t (A2s, from the curve)", kind: "number" },
    { key: "let_through_peak_a", label: "Device peak let-through current (A, 0 to skip)", kind: "number" },
    { key: "equipment_peak_withstand_a", label: "Equipment peak withstand (A, 0 to skip)", kind: "number" },
  ],
  outputs: [
    { key: "w", id: "flt-out-w", label: "Conductor withstand current", value: (r) => fmt(r.withstand_a, 0) + " A for that duration" },
    { key: "i", id: "flt-out-i", label: "Conductor withstand I-squared-t", value: (r) => fmt(r.withstand_i2t, 0) + " A2s" },
    { key: "m", id: "flt-out-m", label: "Thermal margin over the let-through", value: (r) => fmt(r.margin, 1) + " x -- " + (r.thermal_ok ? "the conductor is protected" : "the conductor is NOT protected") },
    { key: "p", id: "flt-out-p", label: "Peak stress", value: (r) => r.peak_verdict },
    { key: "s", id: "flt-out-s", label: "Series rating", value: (r) => r.series_rating_rule },
    { key: "n", id: "flt-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeFuseLetThrough,
});

// ===================== spec-v2010: branch-circuit capacity in watts =====================
// What a circuit can carry, the inverse of breaker sizing: watts = amps x volts.
// A continuous load (3 hours or more) is held to 80% of the rating, because the
// overcurrent device must be rated at least 125% of it (NEC 210.20(A)). On a 15 or
// 20 A circuit, one cord-and-plug appliance may not exceed 80% of the rating
// (210.23(A)(1)), and fastened-in-place equipment may not exceed 50% where lights
// or cord-and-plug equipment share the circuit (210.23(A)(2)).
// dims: in { breaker_a: I, volts: M L^2 T^-3 I^-1, device_w: M L^2 T^-3 } out: { max_w: M L^2 T^-3, continuous_w: M L^2 T^-3, fixed_equipment_w: M L^2 T^-3, continuous_a: I, devices_continuous: dimensionless, devices_max: dimensionless, receptacles_180va: dimensionless }
export function computeCircuitCapacityWatts({ breaker_a = 15, volts = 120, device_w = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(breaker_a > 0)) return { error: "Breaker rating must be positive (A)." };
  if (breaker_a > 200) return { error: "A breaker above 200 A is a feeder or service, not a branch circuit." };
  if (!(volts > 0)) return { error: "Circuit voltage must be positive (V)." };
  if (volts > 600) return { error: "A circuit above 600 V is outside this calculator." };
  if (!(device_w >= 0)) return { error: "Watts per device must be 0 (skip the count) or positive." };
  const max_w = breaker_a * volts;
  const continuous_a = breaker_a * 0.8;
  const continuous_w = max_w * 0.8;
  const fixed_equipment_w = max_w * 0.5;
  const devices_continuous = device_w > 0 ? Math.floor(continuous_w / device_w + 1e-9) : null;
  const devices_max = device_w > 0 ? Math.floor(max_w / device_w + 1e-9) : null;
  // NEC 220.14(I): outside dwellings each receptacle yoke is counted at 180 VA.
  const receptacles_180va = Math.floor(max_w / 180 + 1e-9);
  if (![max_w, continuous_w, fixed_equipment_w, continuous_a].every(Number.isFinite)) return { error: "Circuit math is not a finite value." };
  const small = breaker_a <= 20 + 1e-9;
  return {
    max_w, continuous_w, fixed_equipment_w, continuous_a, devices_continuous, devices_max, receptacles_180va,
    note: "Watts = amps x volts, so this circuit carries up to " + fmt(max_w, 0) + " W. A continuous load (on 3 hours or more, as most lighting is) is held to 80%, " + fmt(continuous_w, 0) + " W or " + fmt(continuous_a, 1) + " A, because the breaker must be rated at least 125% of a continuous load (NEC 210.20(A)). "
      + (small ? "On a 15 or 20 A circuit, one cord-and-plug appliance may not exceed 80% of the rating (NEC 210.23(A)(1)), and fastened-in-place equipment may not exceed 50%, " + fmt(fixed_equipment_w, 0) + " W, where lights or plug-in loads share the circuit (210.23(A)(2)). " : "")
      + "Outside a dwelling, NEC 220.14(I) counts each single or duplex receptacle yoke at 180 VA, so " + fmt(max_w, 0) + " / 180 allows " + fmt(receptacles_180va, 0) + (receptacles_180va === 1 ? " receptacle" : " receptacles") + " on this circuit; in a dwelling, general-purpose receptacles are part of the 3 VA per square foot general lighting load (220.14(J)) and the NEC sets no per-circuit count. "
      + "The wire must be sized for the breaker, and a long run may need a larger wire for voltage drop. The NEC as adopted and the AHJ govern.",
  };
}
export const circuitCapacityWattsExample = { inputs: { breaker_a: 15, volts: 120, device_w: 60 } };
ELECDESIGN_RENDERERS["circuit-capacity-watts"] = _simpleRenderer({
  citation: "Citation: watts = amps x volts; NEC 2023 210.20(A) (overcurrent device at least 125% of the continuous load, so a continuous load is at most 80% of the rating), 210.23(A)(1) (one cord-and-plug appliance at most 80% of a 15 or 20 A circuit) and 210.23(A)(2) (fastened-in-place equipment at most 50% where lights or cord-and-plug equipment share the circuit), and 220.14(I) (outside dwellings, 180 VA per receptacle yoke), by name. The NEC as adopted and the AHJ govern.",
  example: circuitCapacityWattsExample.inputs,
  fields: [
    { key: "breaker_a", label: "Breaker rating (A: 15, 20, 30...)", kind: "number", default: 15, attrs: { step: "any", min: "0", max: "200" } },
    { key: "volts", label: "Circuit voltage (V: 120 or 240)", kind: "number", default: 120, attrs: { step: "any", min: "0", max: "600" } },
    { key: "device_w", label: "Watts per light or device (0 to skip the count)", kind: "number", default: 0, attrs: { step: "any", min: "0" } },
  ],
  outputs: [
    { key: "m", id: "ccw-out-m", label: "Circuit maximum", value: (r) => fmt(r.max_w, 0) + " W" },
    { key: "c", id: "ccw-out-c", label: "Continuous load limit (80%)", value: (r) => fmt(r.continuous_w, 0) + " W (" + fmt(r.continuous_a, 1) + " A)" },
    { key: "f", id: "ccw-out-f", label: "Fastened-in-place equipment (50%)", value: (r) => fmt(r.fixed_equipment_w, 0) + " W" },
    { key: "d", id: "ccw-out-d", label: "Count at that wattage", value: (r) => (r.devices_continuous === null ? "- (enter watts per device)" : fmt(r.devices_continuous, 0) + (fmt(r.devices_continuous, 0) === "1" ? " device" : " devices") + " on a continuous load, " + fmt(r.devices_max, 0) + " at the circuit maximum") },
    { key: "r", id: "ccw-out-r", label: "Receptacles at 180 VA (non-dwelling)", value: (r) => fmt(r.receptacles_180va, 0) + (r.receptacles_180va === 1 ? " receptacle" : " receptacles") },
    { key: "n", id: "ccw-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeCircuitCapacityWatts,
});

// ===================== spec-v2052: solar panels to recharge a battery =====================
// The panels a battery needs to be refilled from the sun in a given number of
// days, by the stand-alone PV sizing method of IEEE 1562 (by name): energy to
// replace = Ah x V x depth of discharge / charge efficiency, and one panel
// delivers rating x peak-sun-hours x performance ratio a day.
// dims: in { amp_hours: I T, battery_v: M L^2 T^-3 I^-1, dod_percent: dimensionless, charge_efficiency: dimensionless, module_w: M L^2 T^-3, psh: T, perf_ratio: dimensionless, recharge_days: T } out: { energy_wh: M L^2 T^-2, array_w: M L^2 T^-3, panels: dimensionless, installed_w: M L^2 T^-3, controller_a: I }
export function computeSolarPanelsForBattery({ amp_hours, battery_v = 12, dod_percent = 50, charge_efficiency = 0.85, module_w = 100, psh = 4, perf_ratio = 0.77, recharge_days = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (amp_hours == null || amp_hours === "") return { error: "Enter the battery's capacity (Ah)." };
  if (!(amp_hours > 0)) return { error: "Battery capacity must be positive (Ah)." };
  if (!(battery_v > 0 && battery_v <= 1000)) return { error: "Battery voltage must be over 0 and up to 1,000 V." };
  if (!(dod_percent > 0 && dod_percent <= 100)) return { error: "Depth of discharge must be over 0 and up to 100%." };
  if (!(charge_efficiency > 0 && charge_efficiency <= 1)) return { error: "Charge efficiency must be over 0 and up to 1." };
  if (!(module_w > 0 && module_w <= 1000)) return { error: "Panel rating must be over 0 and up to 1,000 W." };
  if (!(psh > 0 && psh <= 12)) return { error: "Peak-sun-hours must be over 0 and up to 12." };
  if (!(perf_ratio > 0 && perf_ratio <= 1)) return { error: "Performance ratio must be over 0 and up to 1." };
  if (!(recharge_days > 0)) return { error: "Days to recharge must be positive." };
  const energy_wh = amp_hours * battery_v * (dod_percent / 100) / charge_efficiency;
  const array_w = energy_wh / (recharge_days * psh * perf_ratio);
  const panels = Math.ceil(array_w / module_w - 1e-9);
  const installed_w = panels * module_w;
  const controller_a = installed_w / battery_v;
  if (![energy_wh, array_w, controller_a].every(Number.isFinite)) return { error: "Solar sizing math is not a finite value." };
  return {
    energy_wh, array_w, panels, installed_w, controller_a,
    note: "Energy to put back = Ah x V x depth of discharge / charge efficiency = " + fmt(energy_wh, 0) + " Wh. One panel makes its rating x peak-sun-hours x performance ratio a day, so the array needs " + fmt(array_w, 0) + " W to refill it in " + fmt(recharge_days, 1) + (recharge_days === 1 ? " day" : " days") + ". Peak-sun-hours are the site's daily sun in kWh/m2 for the worst month you will use it (NREL maps; 4 is a conservative US figure, winter can be 2 to 3). The performance ratio covers heat, dirt, wiring and the charge controller. Charge controller output is about " + fmt(controller_a, 1) + " A (array watts / battery volts); the panel and controller data sheets govern.",
  };
}
export const solarPanelsForBatteryExample = { inputs: { amp_hours: 100, battery_v: 12, dod_percent: 50, charge_efficiency: 0.85, module_w: 100, psh: 4, perf_ratio: 0.77, recharge_days: 1 } };
ELECDESIGN_RENDERERS["solar-panels-for-battery"] = _simpleRenderer({
  citation: "Citation: stand-alone PV array sizing after IEEE 1562 (Guide for Array and Battery Sizing in Stand-Alone Photovoltaic Systems), by name: energy = Ah x V x DoD / charge efficiency; array W = energy / (days x peak-sun-hours x performance ratio). Peak-sun-hours from NREL solar resource data for the site; panel and charge-controller data sheets govern.",
  example: solarPanelsForBatteryExample.inputs,
  fields: [
    { key: "amp_hours", label: "Battery capacity (Ah)", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "battery_v", label: "Battery voltage (V: 12, 24, 48)", kind: "number", default: 12, attrs: { step: "any", min: "0" } },
    { key: "dod_percent", label: "Depth of discharge to refill (%: 50 lead-acid, 80 lithium)", kind: "number", default: 50, attrs: { step: "any", min: "0", max: "100" } },
    { key: "charge_efficiency", label: "Charge efficiency (0-1: 0.85 lead-acid, 0.95 lithium)", kind: "number", default: 0.85, attrs: { step: "any", min: "0", max: "1" } },
    { key: "module_w", label: "Panel rating (W)", kind: "number", default: 100, attrs: { step: "any", min: "0", max: "1000" } },
    { key: "psh", label: "Peak-sun-hours (full-sun hours a day)", kind: "number", default: 4, attrs: { step: "any", min: "0", max: "12" } },
    { key: "perf_ratio", label: "Performance ratio (0-1)", kind: "number", default: 0.77, attrs: { step: "any", min: "0", max: "1" } },
    { key: "recharge_days", label: "Days to recharge", kind: "number", default: 1, attrs: { step: "any", min: "0" } },
  ],
  outputs: [
    { key: "p", id: "spb-out-p", label: "Panels", value: (r) => fmt(r.panels, 0) + (r.panels === 1 ? " panel" : " panels") + " (" + fmt(r.installed_w, 0) + " W installed)" },
    { key: "a", id: "spb-out-a", label: "Array needed", value: (r) => fmt(r.array_w, 0) + " W" },
    { key: "e", id: "spb-out-e", label: "Energy to put back", value: (r) => fmt(r.energy_wh, 0) + " Wh" },
    { key: "c", id: "spb-out-c", label: "Charge controller output", value: (r) => "about " + fmt(r.controller_a, 1) + " A" },
    { key: "n", id: "spb-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeSolarPanelsForBattery,
});

// spec-v2017 conductor-size-for-amps: the smallest copper or aluminum
// conductor whose NEC Table 310.16 allowable ampacity (30 C ambient, not more
// than three current-carrying conductors) covers a required ampacity, read in
// the termination's temperature column per 110.14(C), and held to the 240.4(D)
// small-conductor overcurrent limits. Rows: [size, 60 C, 75 C, 90 C].
const _T310_16 = {
  copper: [
    ["14 AWG", 15, 20, 25], ["12 AWG", 20, 25, 30], ["10 AWG", 30, 35, 40], ["8 AWG", 40, 50, 55],
    ["6 AWG", 55, 65, 75], ["4 AWG", 70, 85, 95], ["3 AWG", 85, 100, 115], ["2 AWG", 95, 115, 130],
    ["1 AWG", 110, 130, 145], ["1/0 AWG", 125, 150, 170], ["2/0 AWG", 145, 175, 195], ["3/0 AWG", 165, 200, 225],
    ["4/0 AWG", 195, 230, 260], ["250 kcmil", 215, 255, 290], ["300 kcmil", 240, 285, 320], ["350 kcmil", 260, 310, 350],
    ["400 kcmil", 280, 335, 380], ["500 kcmil", 320, 380, 430],
  ],
  aluminum: [
    ["12 AWG", 15, 20, 25], ["10 AWG", 25, 30, 35], ["8 AWG", 35, 40, 45], ["6 AWG", 40, 50, 55],
    ["4 AWG", 55, 65, 75], ["3 AWG", 65, 75, 85], ["2 AWG", 75, 90, 100], ["1 AWG", 85, 100, 115],
    ["1/0 AWG", 100, 120, 135], ["2/0 AWG", 115, 135, 150], ["3/0 AWG", 130, 155, 175], ["4/0 AWG", 150, 180, 205],
    ["250 kcmil", 170, 205, 230], ["300 kcmil", 195, 230, 260], ["350 kcmil", 210, 250, 280], ["400 kcmil", 225, 270, 305],
    ["500 kcmil", 260, 310, 350],
  ],
};
// NEC 240.4(D): the largest overcurrent device on the small conductors.
const _OCPD_240_4_D = { copper: { "14 AWG": 15, "12 AWG": 20, "10 AWG": 30 }, aluminum: { "12 AWG": 15, "10 AWG": 25 } };
// dims: in { load_a: I, material: dimensionless, termination_c: dimensionless } out: { size: dimensionless, table_ampacity_a: I, column_c: dimensionless, ocpd_max_a: I }
export function computeConductorSizeForAmps({ load_a = 40, material = "copper", termination_c = "auto" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const rows = _T310_16[material];
  if (!rows) return { error: "Material must be copper or aluminum." };
  if (!(load_a > 0)) return { error: "Required ampacity must be positive (A)." };
  const tc = String(termination_c);
  if (!["auto", "60", "75"].includes(tc)) return { error: "Termination rating must be auto, 60, or 75 (C)." };
  // 110.14(C)(1): at 100 A or less (or 14-1 AWG) the 60 C column unless listed
  // for 75 C; above 100 A the 75 C column.
  const column_c = tc === "auto" ? (load_a <= 100 + 1e-9 ? 60 : 75) : Number(tc);
  const col = column_c === 60 ? 1 : 2;
  const caps = _OCPD_240_4_D[material];
  const fits = (row, c) => row[c] >= load_a - 1e-9 && !(row[0] in caps && caps[row[0]] < load_a - 1e-9);
  const row = rows.find((r) => fits(r, col));
  if (!row) return { error: "Above the 500 kcmil row of Table 310.16 (" + fmt(rows[rows.length - 1][col], 0) + " A in this column); run conductors in parallel (310.10(G)) or size from the full table." };
  const ocpd_max_a = row[0] in caps ? caps[row[0]] : null;
  const name = material === "copper" ? "copper" : "aluminum";
  return {
    size: row[0], table_ampacity_a: row[col], column_c, ocpd_max_a,
    note: fmt(load_a, 0) + " A needs " + row[0] + " " + name + ", " + fmt(row[col], 0) + " A in the " + column_c + " C column of NEC Table 310.16. "
      + (tc === "auto" ? (column_c === 60 ? "At 100 A or less the 60 C column applies unless every termination and the conductor are listed for 75 C (110.14(C)(1)(a)); most modern breakers and lugs are, so pick 75 to read that column. " : "Above 100 A the 75 C column applies (110.14(C)(1)(b)). ") : "")
      + (ocpd_max_a !== null ? "240.4(D) limits " + row[0] + " " + name + " to a " + fmt(ocpd_max_a, 0) + " A breaker. " : "")
      + "Enter the breaker rating or 125% of a continuous load, before any ambient or bundling derating (which starts from the 90 C column and must still land at or above the load). Voltage drop on a long run can call for a larger size. The NEC as adopted and the AHJ govern.",
  };
}
export const conductorSizeForAmpsExample = { inputs: { load_a: 40, material: "copper", termination_c: "auto" } };
ELECDESIGN_RENDERERS["conductor-size-for-amps"] = _simpleRenderer({
  citation: "Citation: NEC 2023 Table 310.16 (allowable ampacities, not more than three current-carrying conductors, 30 C ambient), read in the termination's column per 110.14(C)(1), with the 240.4(D) small-conductor overcurrent limits (14 AWG Cu 15 A, 12 AWG Cu 20 A, 10 AWG Cu 30 A; 12 AWG Al 15 A, 10 AWG Al 25 A).",
  example: conductorSizeForAmpsExample.inputs,
  fields: [
    { key: "load_a", label: "Required ampacity (A: breaker, or 125% of a continuous load)", kind: "number", default: 40, attrs: { step: "any", min: "0" } },
    { key: "material", label: "Conductor", kind: "select", options: [{ value: "copper", label: "Copper" }, { value: "aluminum", label: "Aluminum" }], default: "copper" },
    { key: "termination_c", label: "Termination rating", kind: "select", options: [{ value: "auto", label: "Auto (60 C to 100 A, 75 C above)" }, { value: "75", label: "75 C (listed lugs and breakers)" }, { value: "60", label: "60 C" }], default: "auto" },
  ],
  outputs: [
    { key: "s", id: "csa-out-s", label: "Minimum conductor", value: (r) => r.size },
    { key: "a", id: "csa-out-a", label: "Table ampacity", value: (r) => fmt(r.table_ampacity_a, 0) + " A (" + r.column_c + " C column)" },
    { key: "o", id: "csa-out-o", label: "Small-conductor breaker limit", value: (r) => (r.ocpd_max_a === null ? "none (above 10 AWG)" : fmt(r.ocpd_max_a, 0) + " A max (240.4(D))") },
    { key: "n", id: "csa-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeConductorSizeForAmps,
});

// spec-v2018 amps-watts-kva: amps, watts, and kVA from any one of them, the
// voltage, the power factor, and the phase. Apparent power S = k x V x I with
// k = 1 single-phase and sqrt(3) three-phase (V line-to-line); real power
// P = S x pf; reactive Q = S x sqrt(1 - pf^2).
// dims: in { phase: dimensionless, volts: M L^2 T^-3 I^-1, power_factor: dimensionless, amps: I, watts: M L^2 T^-3, kva: M L^2 T^-3 } out: { amps: I, watts: M L^2 T^-3, kva: M L^2 T^-3, kvar: M L^2 T^-3 }
export function computeAmpsWattsKva({ phase = "single", volts = 240, power_factor = 1, amps = 0, watts = 5000, kva = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The 5,000 W default is the worked example, for a call that gives none of
  // the three. A call that gives amps or kVA and leaves watts out wants watts
  // solved: "12 amps at 120 volts" was refused as two given (2026-12-08).
  const _a = arguments[0] || {};
  const W = (_a.watts === undefined || _a.watts === null) && (amps > 0 || kva > 0) ? 0 : watts;
  if (phase !== "single" && phase !== "three") return { error: "Phase must be single or three." };
  if (!(volts > 0) || volts > 50000) return { error: "Voltage must be above 0 and at most 50,000 V." };
  if (!(power_factor > 0) || power_factor > 1) return { error: "Power factor must be above 0 and at most 1." };
  if ([amps, W, kva].some((v) => v < 0)) return { error: "Amps, watts, and kVA cannot be negative." };
  const given = [amps, W, kva].filter((v) => v > 0).length;
  if (given !== 1) return { error: "Enter exactly one of amps, watts, or kVA (leave the other two at 0)." };
  const k = phase === "three" ? Math.sqrt(3) : 1;
  const va = amps > 0 ? k * volts * amps : W > 0 ? W / power_factor : kva * 1000;
  const out_amps = va / (k * volts);
  const out_watts = va * power_factor;
  const out_kva = va / 1000;
  const kvar = out_kva * Math.sqrt(Math.max(0, 1 - power_factor * power_factor));
  if (![out_amps, out_watts, out_kva, kvar].every(Number.isFinite)) return { error: "Power math is not a finite value." };
  return {
    amps: out_amps, watts: out_watts, kva: out_kva, kvar,
    note: (phase === "three" ? "Three-phase: VA = 1.732 x " + fmt(volts, 0) + " V (line to line) x amps" : "Single-phase: VA = " + fmt(volts, 0) + " V x amps")
      + ", and watts = VA x power factor " + fmt(power_factor, 2) + ". "
      + "A resistive load (heater, incandescent) runs at a power factor of 1; motors and drives run lower, so they draw more amps for the same watts. "
      + "This is the running current; size the circuit from the nameplate or the NEC article for the equipment, at 125% for a continuous load.",
  };
}
export const ampsWattsKvaExample = { inputs: { phase: "single", volts: 240, power_factor: 1, amps: 0, watts: 5000, kva: 0 } };
ELECDESIGN_RENDERERS["amps-watts-kva"] = _simpleRenderer({
  citation: "Citation: apparent power S = V x I (single-phase) or sqrt(3) x V(line-to-line) x I (three-phase); real power P = S x power factor; reactive Q = S x sqrt(1 - pf^2) (the power triangle, as in IEEE Std 1459 definitions, by name).",
  example: ampsWattsKvaExample.inputs,
  fields: [
    { key: "phase", label: "Phase", kind: "select", options: [{ value: "single", label: "Single-phase" }, { value: "three", label: "Three-phase" }], default: "single" },
    { key: "volts", label: "Voltage (V; line to line for three-phase)", kind: "number", default: 240, attrs: { step: "any", min: "0", max: "50000" } },
    { key: "power_factor", label: "Power factor (1 for resistive loads)", kind: "number", default: 1, attrs: { step: "any", min: "0", max: "1" } },
    { key: "amps", label: "Amps (A; 0 if unknown)", kind: "number", default: 0, attrs: { step: "any", min: "0" } },
    { key: "watts", label: "Watts (W; 0 if unknown)", kind: "number", default: 5000, attrs: { step: "any", min: "0" } },
    { key: "kva", label: "Apparent power (kVA; 0 if unknown)", kind: "number", default: 0, attrs: { step: "any", min: "0" } },
  ],
  outputs: [
    { key: "amps", id: "awk-out-a", label: "Current", value: (r) => fmt(r.amps, 2) + " A" },
    { key: "watts", id: "awk-out-w", label: "Real power", value: (r) => fmt(r.watts, 0) + " W (" + fmt(r.watts / 1000, 2) + " kW)" },
    { key: "kva", id: "awk-out-s", label: "Apparent power", value: (r) => fmt(r.kva, 2) + " kVA (" + fmt(r.kvar, 2) + " kVAR reactive)" },
    { key: "note", id: "awk-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAmpsWattsKva,
});

// ===================== spec-v2024: bare conductor weight =====================
// Weight = cross-section x length x density. NBS Handbook 100 "Copper Wire Tables"
// (International Annealed Copper Standard): copper 8.89 g/cm^3 at 20 C, so solid
// 10 AWG (10,380 cmil) is 31.43 lb per 1,000 ft (Table 5); its Table 17 puts Class B
// concentric-lay stranding about 2% heavier (1/0: 326 against 319.5 solid). ASTM
// B231/B400: aluminum 1350 is 2,705 kg/m^3 (0.0975 lb/in^3) at 20 C.
const _WW_CMIL = { "18": 1620, "16": 2580, "14": 4110, "12": 6530, "10": 10380, "8": 16510, "6": 26240, "4": 41740, "3": 52620, "2": 66360, "1": 83690, "1/0": 105600, "2/0": 133100, "3/0": 167800, "4/0": 211600, "250": 250000, "300": 300000, "350": 350000, "400": 400000, "500": 500000, "600": 600000, "750": 750000, "1000": 1000000 };
const _WW_DENS = { copper: 8.89, aluminum: 2.705 };
// dims: in { size: dimensionless, material: dimensionless, construction: dimensionless, length_ft: L, conductors: dimensionless } out: { area_cmil: L^2, lb_per_1000ft: dimensionless, weight_lb: M }
export function computeWireWeight({ size = "10", material = "copper", construction = "solid", length_ft = 1000, conductors = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const cm = _WW_CMIL[String(size)];
  if (cm === undefined) return { error: "Size must be a standard AWG (18 to 4/0) or kcmil (250 to 1000) conductor." };
  const rho = _WW_DENS[String(material)];
  if (rho === undefined) return { error: "Material must be copper or aluminum." };
  if (construction !== "solid" && construction !== "stranded") return { error: "Construction must be solid or stranded." };
  const L = Number(length_ft), n = Number(conductors);
  if (!(L > 0) || L > 1000000) return { error: "Length must be above 0 and at most 1,000,000 ft." };
  if (!Number.isInteger(n) || n < 1 || n > 100) return { error: "Conductors must be a whole number from 1 to 100." };
  // cmil -> in^2 is pi/4 x 1e-6; 1,000 ft is 12,000 in; g/cm^3 -> lb/in^3 is x 0.0361273.
  const solid = cm * Math.PI / 4 * 1e-6 * 12000 * rho * 0.0361273;
  const lb_per_1000ft = construction === "stranded" ? solid * 1.02 : solid;
  const weight_lb = lb_per_1000ft * L / 1000 * n;
  if (![lb_per_1000ft, weight_lb].every(Number.isFinite)) return { error: "Wire weight math is not a finite value." };
  return {
    area_cmil: cm, lb_per_1000ft, weight_lb,
    note: "Bare metal only: weight = area x length x density. Copper is 8.89 g/cm^3 (NBS Handbook 100, International Annealed Copper Standard), so solid 10 AWG is 31.43 lb per 1,000 ft; aluminum 1350 is 2,705 kg/m^3 (ASTM B231/B400). Class B stranding is about 2% heavier than solid of the same area (NBS Table 17; its note gives 2 to 5% across constructions). Insulation and jacket add weight by product; for building wire or cable, the manufacturer's spec sheet gives the finished weight.",
  };
}
export const wireWeightExample = { inputs: { size: "10", material: "copper", construction: "solid", length_ft: 1000, conductors: 1 } };

ELECDESIGN_RENDERERS["wire-weight"] = _simpleRenderer({
  citation: "Citation: NBS Handbook 100, \"Copper Wire Tables\" (1966), Table 5 (standard annealed copper, 8.89 g/cm^3 at 20 C: 10 AWG 10,380 cmil, 31.43 lb per 1,000 ft) and Table 17 (Class B concentric-lay stranding about 2% heavier); free at nvlpubs.nist.gov. Aluminum 1350 density 2,705 kg/m^3 per ASTM B231/B400. Bare conductor; insulation by product.",
  example: wireWeightExample.inputs,
  fields: [
    { key: "size", label: "Conductor (wire) size (AWG or kcmil)", kind: "select", default: "10", options: Object.keys(_WW_CMIL).map((k) => ({ value: k, label: Number(k) >= 250 ? k + " kcmil" : k + " AWG" })) },
    { key: "material", label: "Metal", kind: "select", default: "copper", options: [{ value: "copper", label: "Copper" }, { value: "aluminum", label: "Aluminum (1350)" }] },
    { key: "construction", label: "Construction", kind: "select", default: "solid", options: [{ value: "solid", label: "Solid" }, { value: "stranded", label: "Stranded (Class B)" }] },
    { key: "length_ft", label: "Length (ft)", kind: "number", default: 1000, attrs: { step: "any", min: "0", max: "1000000" } },
    { key: "conductors", label: "Conductors", kind: "number", default: 1, attrs: { step: "1", min: "1", max: "100" } },
  ],
  outputs: [
    { key: "w", id: "ww-out-w", label: "Bare metal weight", value: (r) => fmt(r.weight_lb, 1) + " lb" },
    { key: "r", id: "ww-out-r", label: "Per 1,000 ft", value: (r) => fmt(r.lb_per_1000ft, 2) + " lb per 1,000 ft (" + fmt(r.area_cmil, 0) + " cmil)" },
    { key: "n", id: "ww-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeWireWeight,
});
