// Group B: post-rough-in plumbing service bench (appliance hookup, relief,
// support, and treatment).
// spec-v78 cap-relief split: the cohesive spec-v63 + spec-v64 service bench
// (gas-appliance-demand, tpr-discharge, pipe-support-spacing, softener-sizing)
// relocated verbatim out of calc-plumbing.js (which had reached 95.2% of cap --
// the tightest remaining calc module). All four are decisions a plumber makes
// at appliance hookup and final tie-in rather than at supply/DWV rough-in: the
// fuel-gas connected-load demand, the water-heater T&P relief and discharge
// check, the hanger spacing/count for a run, and the water-softener grain
// budget. Each keeps group: "B" (group letter independent of module, the
// v42/v70..v77 precedent). See spec-v63 and spec-v64.

import {
  DEBOUNCE_MS, debounce, makeNumber, makeTextarea, makeSelect,
  makeOutputLine, attachExampleButton, fmt,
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

export const SERVICE_RENDERERS = {};

// =====================================================================
// spec-v63: Gas appliance demand and relief discharge (Group B).
// =====================================================================

// --- gas-appliance-demand: Connected Load to CFH ---
//
// total_btuh = sum(appliance input ratings); cfh = total_btuh / heating_value.
// Fuel-gas piping is sized for the full connected load (no diversity) unless the
// AHJ accepts a demand factor (IFGC 402.2). Default heating values: natural gas
// ~1,000 BTU/ft^3, propane ~2,516 BTU/ft^3 (both editable).
const GAS_HEATING_VALUE = { natural_gas: 1000, propane: 2516 };
// dims: in { appliances: M L^2 T^-3, fuel: dimensionless, heating_value: M L^-1 T^-2 } out: { total_btuh: M L^2 T^-3, cfh: L^3 T^-1, appliance_count: dimensionless, heating_value: M L^-1 T^-2 }
// (Each appliance input rating is an energy rate M L^2 T^-3 (BTU/hr); the
//  heating value is an energy density M L^-1 T^-2 (BTU/ft^3), so the connected
//  load divided by it gives the volumetric demand L^3 T^-1 (CFH).)
export function computeGasApplianceDemand({ appliances = [], fuel = "natural_gas", heating_value = null } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!Array.isArray(appliances) || appliances.length === 0) return { error: "Add at least one appliance input rating (BTU/hr)." };
  const hv = heating_value != null ? Number(heating_value) : (GAS_HEATING_VALUE[fuel] || GAS_HEATING_VALUE.natural_gas);
  if (!Number.isFinite(hv) || hv <= 0) return { error: "Heating value must be a positive finite number (BTU/ft^3)." };
  let total = 0;
  // Until 2026-10-14 a blank (null or "") entry was read as a 0 BTU/hr appliance and counted.
  const entered = appliances.filter((a) => a !== null && a !== undefined && String(a).trim() !== "");
  if (entered.length === 0) return { error: "Add at least one appliance input rating (BTU/hr)." };
  for (const a of entered) {
    const v = Number(a);
    if (!Number.isFinite(v) || v < 0) return { error: "Each appliance input must be a non-negative finite number (BTU/hr)." };
    total += v;
  }
  const cfh = total / hv;
  if (!Number.isFinite(cfh)) return { error: "Demand is not a finite value." };
  return {
    total_btuh: total,
    cfh,
    heating_value: hv,
    fuel: fuel === "propane" ? "propane" : "natural gas",
    appliance_count: entered.length,
    note: "Fuel-gas piping is sized for the full connected load unless the AHJ accepts a demand factor (IFGC 402.2). Propane delivers more energy per cubic foot, so the same BTU load is fewer CFH and sizes a smaller pipe for the same length. This CFH plus the longest run length feed gas-pipe-sizing - it is the demand, not the pipe size.",
  };
}

export const gasApplianceDemandExample = {
  inputs: { appliances: [100000, 40000, 65000, 35000], fuel: "natural_gas" },
  expectedRange: { total_btuh: { min: 239999, max: 240001 }, cfh: { min: 239.9, max: 240.1 } },
};

function renderGasApplianceDemand(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IFGC 2027 Section 402 (unchanged from 2021) / NFPA 54 (National Fuel Gas Code) by name. cfh = total connected BTU/hr / heating value; default heating values (1,000 BTU/ft^3 natural gas, 2,516 BTU/ft^3 propane) are editable.";
  const DEFAULT = "furnace,100000\nwater heater,40000\nrange,65000\ndryer,35000";
  const list = makeTextarea("Appliances, one per line as name,BTU/hr (or just BTU/hr)", "gad-list", { rows: "4" });
  list.input.value = DEFAULT;
  const fuel = makeSelect("Fuel", "gad-fuel", [
    { value: "natural_gas", label: "Natural gas (~1,000 BTU/ft³)", selected: true }, { value: "propane", label: "Propane (~2,516 BTU/ft³)" },
  ]);
  const hv = makeNumber("Heating value override (BTU/ft³, optional)", "gad-hv", { step: "any", min: "0" });
  for (const f of [list, fuel, hv]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { list.input.value = DEFAULT; fuel.select.value = "natural_gas"; hv.input.value = ""; update(); });
  const oTotal = makeOutputLine(outputRegion, "Total connected load", "gad-out-total");
  const oCfh = makeOutputLine(outputRegion, "Demand", "gad-out-cfh");
  const oList = makeOutputLine(outputRegion, "Per appliance", "gad-out-list");
  function parseAppliances(text) {
    const vals = [], labels = [];
    for (const raw of String(text).split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      // The number may carry thousands separators ("furnace,100,000"), which a plain split on
      // commas read as a 0 BTU/hr appliance named "furnace,100".
      const m = /^(?:(.*?),\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*$/.exec(line);
      if (!m) return null;
      const num = Number(m[2].replace(/,/g, ""));
      if (!Number.isFinite(num)) return null;
      vals.push(num);
      labels.push(m[1] ? m[1].trim() : "appliance " + vals.length);
    }
    return { vals, labels };
  }
  const update = debounce(() => {
    const parsed = parseAppliances(list.input.value);
    if (parsed === null || parsed.vals.length === 0) { oTotal.textContent = "Each line needs a finite BTU/hr value."; oCfh.textContent = "-"; oList.textContent = "-"; return; }
    const r = computeGasApplianceDemand({ appliances: parsed.vals, fuel: fuel.select.value, heating_value: hv.input.value === "" ? null : Number(hv.input.value) }); stepsFor(outputRegion, inputRegion, ["appliances", "fuel", "heating_value"], r);
    if (r.error) { oTotal.textContent = r.error; oCfh.textContent = "-"; oList.textContent = "-"; return; }
    oTotal.textContent = fmt(r.total_btuh, 0) + " BTU/hr";
    oCfh.textContent = fmt(r.cfh, 1) + " CFH (" + r.fuel + ", " + fmt(r.heating_value, 0) + " BTU/ft^3)";
    oList.textContent = parsed.labels.map((l, i) => l + " " + fmt(parsed.vals[i], 0)).join("; ");
  }, DEBOUNCE_MS);
  for (const el of [list.input, fuel.select, hv.input]) el.addEventListener("input", update);
}
SERVICE_RENDERERS["gas-appliance-demand"] = renderGasApplianceDemand;

// --- tpr-discharge: Water-Heater Relief Valve and Discharge Check ---
//
// rating_ok = valve_rating >= heater_input; the discharge line is the full valve
// outlet, never reduced. IPC 2027 (and 2021) 504.5 sets the rating rule (and the valve
// settings, 210 F and 150 psi maximum); 504.6 the discharge piping. Output is a verdict plus the IPC 504.6 discharge
// checklist, not a continuous quantity.
const TPR_OUTLET_LABEL = { 0.75: "3/4", 1: "1" };
const TPR_CHECKLIST = [
  "Full valve-outlet size, no reduction along the run (one size larger with insert fittings)",
  "Gravity drain, downhill, no traps, no valves or tees",
  "Air gap in the same room; terminate not more than 6 in, and not less than 2 pipe diameters, above the floor or receptor rim",
  "No threaded connection at the end",
  "Materials per IPC 605.4 or rated to ASME A112.4.1",
  "To the floor, the heater pan, a waste receptor, or the outdoors, where occupants can see it; serves no other relief device",
];
// dims: in { heater_input: M L^2 T^-3, valve_rating: M L^2 T^-3, outlet_size: L } out: { discharge_in: L, rating_margin_btuh: M L^2 T^-3, rating_ok: dimensionless, heater_input: M L^2 T^-3, valve_rating: M L^2 T^-3 }
// (Heater input and valve relief capacity are energy rates M L^2 T^-3 (BTU/hr);
//  the discharge size is a length L equal to the valve outlet, never reduced.)
export function computeTprDischarge({ heater_input, valve_rating, outlet_size = 0.75 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const input = Number(heater_input);
  const rating = Number(valve_rating);
  const outlet = Number(outlet_size);
  if (!Number.isFinite(input) || input <= 0) return { error: "Heater input must be a positive finite number (BTU/hr)." };
  if (!Number.isFinite(rating) || rating <= 0) return { error: "Valve relief rating must be a positive finite number (BTU/hr)." };
  if (!Number.isFinite(outlet) || outlet <= 0) return { error: "Valve outlet size must be a positive finite number (in)." };
  const ratingOk = rating >= input;
  return {
    rating_ok: ratingOk,
    verdict: ratingOk ? "pass" : "fail - valve undersized for the heater input",
    discharge_in: outlet,
    rating_margin_btuh: rating - input,
    heater_input: input,
    valve_rating: rating,
    checklist: TPR_CHECKLIST,
    note: "An undersized or missing T&P valve is the top water-heater safety failure. The discharge pipe must be the full outlet size, may not serve any other valve, and follows IPC 504.6. The valve's relieving capacity must equal or exceed the heater input, set at not more than 210 F and at not more than 150 psi or the heater's rated working pressure, whichever is less (IPC 504.5). A replacement valve must match the heater's input and working pressure (ANSI Z21.22 / CSA 4.4).",
  };
}

export const tprDischargeExample = {
  inputs: { heater_input: 50000, valve_rating: 150000, outlet_size: 0.75 },
  expectedRange: { discharge_in: { min: 0.749, max: 0.751 }, rating_margin_btuh: { min: 99999, max: 100001 } },
};

function renderTprDischarge(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IPC 2027 Section 504 (504.5 valve relieving capacity vs heater input, 504.6 discharge piping; both unchanged from 2021) and ANSI Z21.22 / CSA 4.4 by name. The discharge line is the full valve outlet, never reduced.";
  const input = makeNumber("Heater input rating (BTU/hr)", "tpr-input", { step: "any", min: "0" });
  const rating = makeNumber("T&P valve marked relief capacity (BTU/hr)", "tpr-rating", { step: "any", min: "0" });
  const outlet = makeSelect("Valve discharge-outlet size", "tpr-outlet", [
    { value: "0.75", label: "3/4 in", selected: true }, { value: "1", label: "1 in" },
  ]);
  for (const f of [input, rating, outlet]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { input.input.value = "50000"; rating.input.value = "150000"; outlet.select.value = "0.75"; update(); });
  const oVerdict = makeOutputLine(outputRegion, "Rating check", "tpr-out-verdict");
  const oDisch = makeOutputLine(outputRegion, "Minimum discharge pipe", "tpr-out-disch");
  const oList = makeOutputLine(outputRegion, "IPC 504.6 discharge checklist", "tpr-out-list");
  const update = debounce(() => {
    const r = computeTprDischarge({ heater_input: Number(input.input.value) || 0, valve_rating: Number(rating.input.value) || 0, outlet_size: Number(outlet.select.value) }); stepsFor(outputRegion, inputRegion, ["heater_input", "valve_rating", "outlet_size"], r);
    if (r.error) { oVerdict.textContent = r.error; oDisch.textContent = "-"; oList.textContent = "-"; return; }
    oVerdict.textContent = r.verdict + " (valve " + fmt(r.valve_rating, 0) + " vs input " + fmt(r.heater_input, 0) + " BTU/hr; margin " + fmt(r.rating_margin_btuh, 0) + ")";
    oDisch.textContent = (TPR_OUTLET_LABEL[r.discharge_in] || fmt(r.discharge_in, 2)) + " in (full outlet, no reduction)";
    oList.textContent = r.checklist.join("; ");
  }, DEBOUNCE_MS);
  for (const el of [input.input, rating.input, outlet.select]) el.addEventListener("input", update);
}
SERVICE_RENDERERS["tpr-discharge"] = renderTprDischarge;

// =====================================================================
// spec-v64: Pipe support spacing and softener sizing (Group B).
// =====================================================================

// --- pipe-support-spacing: Hanger Spacing and Count for a Run ---
//
// max_spacing = lookup(table, material, size, orientation);
// hangers = ceil(run_length / max_spacing) + 1 (both ends plus interior).
// The bundled table is editable [material, max_size_in, horiz_ft, vert_ft]
// breakpoints from IPC 2027 Table 308.5 (identical in 2021) (copper = tubing; copper_pipe = the
// 12 ft copper-pipe row). MSS SP-58 is named for context. Helpers sit
// ABOVE the dims block so the v14 lint associates it with the export.
const SUPPORT_SPACING_TABLE = [
  ["copper", 1.25, 6, 10], ["copper", 999, 10, 10],
  ["copper_pipe", 999, 12, 10],
  ["steel", 999, 12, 15],
  ["cpvc", 1, 3, 10], ["cpvc", 999, 4, 10],
  ["pvc", 999, 4, 10],
  ["pex", 1, 2.67, 10], ["pex", 999, 4, 10],
  ["cast_iron", 999, 5, 15],
];
const _supportLookup = (table, material, size, orientation) => {
  const rows = table.filter((r) => r[0] === material).sort((a, b) => a[1] - b[1]);
  for (const r of rows) {
    if (size <= Number(r[1])) return orientation === "vertical" ? Number(r[3]) : Number(r[2]);
  }
  return null;
};
// dims: in { pipe_size: L, run_length: L, material: dimensionless, orientation: dimensionless } out: { max_spacing_ft: L, hangers: dimensionless }
// (Pipe size and run length are lengths L; the support spacing read from the
//  table is a length L; the hanger count is a dimensionless ceil ratio.)
export function computePipeSupportSpacing({ material = "copper", pipe_size, run_length, orientation = "horizontal", table = null } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (orientation !== "horizontal" && orientation !== "vertical") return { error: "Orientation must be horizontal or vertical." };
  const size = Number(pipe_size);
  const run = Number(run_length);
  if (!Number.isFinite(size) || size <= 0) return { error: "Pipe size must be a positive finite number (in)." };
  if (!Number.isFinite(run) || run <= 0) return { error: "Run length must be a positive finite number (ft)." };
  const tbl = Array.isArray(table) ? table : SUPPORT_SPACING_TABLE;
  const spacing = _supportLookup(tbl, material, size, orientation);
  if (!Number.isFinite(spacing) || spacing <= 0) return { error: "No support-spacing entry for that material and size." };
  const hangers = Math.ceil(run / spacing - 1e-9) + 1;
  if (!Number.isFinite(hangers)) return { error: "Hanger count is not a finite value." };
  return {
    max_spacing_ft: spacing,
    hangers,
    material,
    orientation,
    note: "Plastic pipe (PVC/CPVC/PEX) supports closer than metal and needs continuous support or mid-story guides on vertical runs. These are maximums - closer is always allowed, and required near valves, heavy fittings, and changes of direction. Vertical piping is also supported at each floor/story regardless of the interval (IPC 308.5). The spacing table is editable; tune it to the adopted edition.",
  };
}

export const pipeSupportSpacingExample = {
  inputs: { material: "copper", pipe_size: 1, run_length: 24, orientation: "horizontal" },
  expectedRange: { max_spacing_ft: { min: 5.99, max: 6.01 }, hangers: { min: 4.99, max: 5.01 } },
};

function renderPipeSupportSpacing(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IPC 2027 Table 308.5 (identical in 2021) (hanger spacing) and MSS SP-58 by name; the spacing table ships as editable breakpoints by material and size (PEX 32 in to 1 in, 4 ft from 1-1/4 in). hangers = ceil(run / max_spacing) + 1.";
  const material = makeSelect("Pipe material", "pss-mat", [
    { value: "copper", label: "Copper tube", selected: true }, { value: "copper_pipe", label: "Copper pipe (threaded)" }, { value: "steel", label: "Steel" }, { value: "cpvc", label: "CPVC" },
    { value: "pvc", label: "PVC" }, { value: "pex", label: "PEX" }, { value: "cast_iron", label: "Cast iron" },
  ]);
  const size = makeNumber("Nominal pipe size (in)", "pss-size", { step: "any", min: "0" });
  const run = makeNumber("Horizontal run to support (ft)", "pss-run", { step: "any", min: "0" });
  const orient = makeSelect("Orientation", "pss-orient", [
    { value: "horizontal", label: "Horizontal", selected: true }, { value: "vertical", label: "Vertical" },
  ]);
  for (const f of [material, size, run, orient]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { material.select.value = "copper"; size.input.value = "1"; run.input.value = "24"; orient.select.value = "horizontal"; update(); });
  const oSpacing = makeOutputLine(outputRegion, "Maximum support spacing", "pss-out-spacing");
  const oHangers = makeOutputLine(outputRegion, "Hangers for the run", "pss-out-hangers");
  const update = debounce(() => {
    const r = computePipeSupportSpacing({ material: material.select.value, pipe_size: Number(size.input.value) || 0, run_length: Number(run.input.value) || 0, orientation: orient.select.value }); stepsFor(outputRegion, inputRegion, ["material", "pipe_size", "run_length", "orientation"], r);
    if (r.error) { oSpacing.textContent = r.error; oHangers.textContent = "-"; return; }
    oSpacing.textContent = fmt(r.max_spacing_ft, 2) + " ft (" + r.material + ", " + r.orientation + ")";
    oHangers.textContent = r.hangers + " " + (r.hangers === 1 ? "hanger" : "hangers");
  }, DEBOUNCE_MS);
  for (const el of [size.input, run.input]) el.addEventListener("input", update);
  for (const el of [material.select, orient.select]) el.addEventListener("change", update);
}
SERVICE_RENDERERS["pipe-support-spacing"] = renderPipeSupportSpacing;

// --- softener-sizing: Grain Load, Regeneration Interval, and Salt ---
//
// comp_hardness = hardness_gpg + iron_ppm x 4 (WQA iron compensation);
// daily_gal = people x use_per_cap; grain_load = daily_gal x comp_hardness;
// days_between = floor(capacity / grain_load); annual_salt =
// salt_per_regen x (365 / days_between).
// dims: in { people: dimensionless, use_per_cap: L^3, hardness_gpg: dimensionless, iron_ppm: dimensionless, capacity: dimensionless, salt_per_regen: M } out: { comp_hardness: dimensionless, daily_gal: L^3, grain_load: dimensionless, days_between: dimensionless, annual_salt: M, salt_per_regen: M }
// (Daily use is a volume L^3 (gal); hardness and grain capacity are grain
//  counts (dimensionless); salt is a mass M (lb).)
export function computeSoftenerSizing({ people, use_per_cap = 75, hardness_gpg, iron_ppm = 0, capacity, salt_per_regen = null } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const ppl = Number(people);
  const use = Number(use_per_cap);
  const hardness = Number(hardness_gpg);
  const iron = Number(iron_ppm);
  const cap = Number(capacity);
  if (!Number.isFinite(ppl) || ppl <= 0) return { error: "Occupancy must be a positive finite number." };
  if (!Number.isFinite(use) || use <= 0) return { error: "Water use per person must be a positive finite number (gal/day)." };
  if (!Number.isFinite(hardness) || hardness < 0) return { error: "Hardness must be a non-negative finite number (gpg)." };
  if (!Number.isFinite(iron) || iron < 0) return { error: "Iron must be a non-negative finite number (ppm)." };
  if (!Number.isFinite(cap) || cap <= 0) return { error: "Resin capacity must be a positive finite number (grains)." };
  const salt = salt_per_regen != null ? Number(salt_per_regen) : cap / 2000;
  if (!Number.isFinite(salt) || salt < 0) return { error: "Salt per regeneration must be a non-negative finite number (lb)." };
  const compHardness = hardness + iron * 4;
  const dailyGal = ppl * use;
  const grainLoad = dailyGal * compHardness;
  if (!(grainLoad > 0)) return { error: "Grain load must be positive; raise hardness or usage." };
  const daysBetween = Math.floor(cap / grainLoad + 1e-9);
  const annualSalt = salt * 365 / Math.max(daysBetween, 1);
  if (![compHardness, dailyGal, grainLoad, daysBetween, annualSalt].every(Number.isFinite)) return { error: "Softener math is not a finite value." };
  return {
    comp_hardness: compHardness,
    daily_gal: dailyGal,
    grain_load: grainLoad,
    days_between: daysBetween,
    salt_per_regen: salt,
    annual_salt: annualSalt,
    undersized: daysBetween < 1 - 1e-9 * Math.abs(1),
    note: "Dissolved iron, manganese, and high TDS each raise the effective load and may exceed a softener's rating (pre-treatment may be required). A higher salt dose buys more capacity per cubic foot but at lower salt efficiency. The capacity used must match the dose the control valve is programmed for (NSF/ANSI 44).",
  };
}

export const softenerSizingExample = {
  inputs: { people: 4, use_per_cap: 75, hardness_gpg: 20, iron_ppm: 2, capacity: 32000, salt_per_regen: 15 },
  expectedRange: { grain_load: { min: 8399, max: 8401 }, days_between: { min: 2.99, max: 3.01 } },
};

function renderSoftenerSizing(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NSF/ANSI 44 and the Water Quality Association (WQA) hardness/iron-compensation practice by name. comp_hardness = hardness + iron x 4 gpg/ppm; grain_load = people x use x comp_hardness; 1 gpg = 17.1 ppm.";
  const people = makeNumber("Occupants", "sof-people", { step: "any", min: "0" });
  const use = makeNumber("Water use per person (gal/day)", "sof-use", { step: "any", min: "0", value: "75" });
  use.input.value = "75";
  const hardness = makeNumber("Total hardness (grains/gal)", "sof-hard", { step: "any", min: "0" });
  const iron = makeNumber("Dissolved iron (ppm, optional)", "sof-iron", { step: "any", min: "0", value: "0" });
  iron.input.value = "0";
  const cap = makeNumber("Usable resin capacity (grains)", "sof-cap", { step: "any", min: "0" });
  const salt = makeNumber("Salt per regeneration (lb)", "sof-salt", { step: "any", min: "0" });
  for (const f of [people, use, hardness, iron, cap, salt]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { people.input.value = "4"; use.input.value = "75"; hardness.input.value = "20"; iron.input.value = "2"; cap.input.value = "32000"; salt.input.value = "15"; update(); });
  const oComp = makeOutputLine(outputRegion, "Compensated hardness", "sof-out-comp");
  const oLoad = makeOutputLine(outputRegion, "Daily grain load", "sof-out-load");
  const oDays = makeOutputLine(outputRegion, "Days between regenerations", "sof-out-days");
  const oSalt = makeOutputLine(outputRegion, "Salt per regen / per year", "sof-out-salt");
  const update = debounce(() => {
    const r = computeSoftenerSizing({
      people: Number(people.input.value) || 0,
      use_per_cap: use.input.value === "" ? 75 : Number(use.input.value),
      hardness_gpg: Number(hardness.input.value) || 0,
      iron_ppm: iron.input.value === "" ? 0 : Number(iron.input.value),
      capacity: Number(cap.input.value) || 0,
      salt_per_regen: salt.input.value === "" ? null : Number(salt.input.value),
    }); stepsFor(outputRegion, inputRegion, ["people", "use_per_cap", "hardness_gpg", "iron_ppm", "capacity", "salt_per_regen"], r);
    if (r.error) { oComp.textContent = r.error; for (const o of [oLoad, oDays, oSalt]) o.textContent = "-"; return; }
    oComp.textContent = fmt(r.comp_hardness, 1) + " gpg (" + fmt(r.daily_gal, 0) + " gal/day)";
    oLoad.textContent = fmt(r.grain_load, 0) + " " + (fmt(r.grain_load, 0) === "1" ? "grain" : "grains") + "/day";
    oDays.textContent = r.days_between + " " + (r.days_between === 1 ? "day" : "days") + (r.undersized ? " (regenerates daily - undersized)" : "");
    oSalt.textContent = fmt(r.salt_per_regen, 1) + " lb/regen, " + fmt(r.annual_salt, 0) + " lb/yr";
  }, DEBOUNCE_MS);
  for (const el of [people.input, use.input, hardness.input, iron.input, cap.input, salt.input]) el.addEventListener("input", update);
}
SERVICE_RENDERERS["softener-sizing"] = renderSoftenerSizing;

// =====================================================================
// spec-v167..v169 - Group A: dwelling demand-factor trio (NEC 220.xx).
// =====================================================================

// NEC Table 220.55 Column C demand (kW) for equal-rated household ranges:
// 8 / 11 / 14 / 17 / 20 kW for 1-5 ranges, 15 kW + 1 kW per range for 6-40
// (21 kW at 6, 40 kW at 25, 55 kW at 40), and 25 kW + 0.75 kW per range for
// 41 and over. Until 2026-09-19 the table stopped at 16 ranges and held 31 kW
// for any larger count, so 50 ranges read 31 kW where Column C gives 62.5 kW.
function _rangeColCkW(n) {
  if (n <= 5) return [8, 11, 14, 17, 20][n - 1];
  if (n <= 40) return 15 + n;
  return 25 + 0.75 * n;
}

// NEC Table 220.55 Columns A (under 3.5 kW) and B (3.5 to 8.75 kW), percent of the summed
// nameplates, by number of appliances; added 2026-10-09 (the tile carried only one appliance).
// Index n-1 for 1-25, then the 26-30, 31-40, 41-50, 51-60, and 61-and-over rows.
const _COL_A_PCT = [80, 75, 70, 66, 62, 59, 56, 53, 51, 49, 47, 45, 43, 41, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30];
const _COL_B_PCT = [80, 65, 55, 50, 45, 43, 40, 36, 35, 34, 32, 32, 32, 32, 32, 28, 28, 28, 28, 28, 26, 26, 26, 26, 26];
function _rangeColABPct(n, colA) {
  if (n <= 25) return (colA ? _COL_A_PCT : _COL_B_PCT)[n - 1];
  if (colA) return 30;
  return n <= 30 ? 24 : n <= 40 ? 22 : n <= 50 ? 20 : n <= 60 ? 18 : 16;
}

// dims: in { num_ranges: dimensionless, nameplate_kw: M L^2 T^-3, supply_v: M L^2 T^-3 I^-1 } out: { col_c_kw: M L^2 T^-3, demand_kw: M L^2 T^-3, demand_a: I, column_pct: dimensionless, increase_pct: dimensionless }
export function computeRangeDemand22055({ num_ranges = 1, nameplate_kw = 0, supply_v = 240 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const n = Math.round(Number(num_ranges) || 0);
  const kw = Number(nameplate_kw) || 0;
  const v = Number(supply_v) || 0;
  if (!(kw > 0)) return { error: "Range nameplate rating must be positive (kW)." };
  if (kw > 27) return { error: "Table 220.55 stops at 27 kW per range; a larger appliance is taken at its nameplate." };
  if (!(n >= 1)) return { error: "Number of ranges must be at least 1." };
  if (!(v > 0)) return { error: "Service voltage must be positive (V)." };

  // Column C covers 8.75-27 kW. Under 8.75 kW Note 3 sends the rating to Columns A/B: the summed
  // nameplates times the column's percentage for the count. Until 2026-10-07 a 3 kW range read
  // Column C's 8 kW, more than its own nameplate; until 2026-10-09 only one such appliance was carried.
  if (kw < 8.75) {
    if (kw <= 1.75) return { error: "Table 220.55 covers household cooking appliances rated over 1-3/4 kW; a smaller one is calculated at its nameplate." };
    const colA = kw < 3.5;
    const pct = _rangeColABPct(n, colA);
    const demand_kw = n * kw * pct / 100;
    return {
      col_c_kw: null, increase_pct: 0, column: colA ? "A" : "B", column_pct: pct, demand_kw, demand_a: demand_kw * 1000 / v,
      note: "Under 8.75 kW, NEC Table 220.55 Note 3 applies Column A (under 3.5 kW) or Column B (3.5 to 8.75 kW): the summed nameplates of " + n + " appliance" + (n === 1 ? "" : "s") + " times " + pct + "%. Column C, which this tile otherwise reads, starts at 8.75 kW. Appliances in both columns are figured per column and added. The adopted NEC edition and the AHJ govern.",
    };
  }
  const col_c_kw = _rangeColCkW(n);
  // Note 1: ranges over 12 kW add 5% to Column C per kW (or major fraction) over 12.
  // "Major fraction thereof" counts >= 0.5 kW as a full step; < 0.5 kW is dropped -- round-half-up, not ceil.
  const increase = kw > 12 ? Math.round(kw - 12) * 0.05 : 0;
  const demand_kw = col_c_kw * (1 + increase);
  const demand_a = demand_kw * 1000 / v;
  return {
    col_c_kw,
    increase_pct: increase * 100,
    demand_kw: Number.isFinite(demand_kw) ? demand_kw : null,
    demand_a: Number.isFinite(demand_a) ? demand_a : null,
    note: "NEC Table 220.55 Column C (equal-rating ranges 8.75-27 kW). Note 1: a range over 12 kW adds 5% to Column C per kW (or major fraction) above 12 kW. This is the equal-rating Column C path; under 8.75 kW the tile applies Columns A/B (Note 3), and Note 2 unequal-rating averaging and the AHJ govern the other cases.",
  };
}
export const rangeDemand22055Example = { inputs: { num_ranges: 1, nameplate_kw: 12, supply_v: 240 } };

function _v167renderRangeDemand(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NEC 2023 Table 220.55 Column C and its Notes (household electric ranges, wall ovens, counter cooktops). One 12 kW range demands 8 kW, not 12; a range over 12 kW gets a 5%-per-kW Column C increase (Note 1); under 8.75 kW, Columns A (under 3.5 kW) and B (3.5-8.75 kW) apply their percentage for the count to the summed nameplates (Note 3). The AHJ-adopted edition governs. Free at nfpa.org/freeaccess.";
  const n = makeNumber("Number of ranges (equal rating)", "rd-n", { step: "1", min: "1" });
  const kw = makeNumber("Each range nameplate (kW)", "rd-kw", { step: "any", min: "0" });
  const v = makeNumber("Service voltage (V)", "rd-v", { step: "any", min: "0" });
  for (const f of [n, kw, v]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { n.input.value = "1"; kw.input.value = "12"; v.input.value = "240"; update(); });

  const oCol = makeOutputLine(outputRegion, "Column C demand (kW)", "rd-out-col");
  const oDemand = makeOutputLine(outputRegion, "Demand load", "rd-out-demand");
  const oNote = makeOutputLine(outputRegion, "Note", "rd-out-note");
  const update = debounce(() => {
    const r = computeRangeDemand22055({ num_ranges: Number(n.input.value) || 0, nameplate_kw: Number(kw.input.value) || 0, supply_v: Number(v.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["num_ranges", "nameplate_kw", "supply_v"], r);
    if (r.error) { oCol.textContent = r.error; oDemand.textContent = "-"; oNote.textContent = ""; return; }
    oCol.textContent = r.col_c_kw === null ? "n/a (under 8.75 kW: Column " + r.column + ", " + r.column_pct + "% of the summed nameplates)" : fmt(r.col_c_kw, 0) + " kW" + (r.increase_pct > 0 ? " (+" + fmt(r.increase_pct, 0) + "% over-12 kW adder)" : "");
    oDemand.textContent = fmt(r.demand_kw, 2) + " kW = " + fmt(r.demand_a, 1) + " A";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [n.input, kw.input, v.input]) f.addEventListener("input", update);
}
SERVICE_RENDERERS["range-demand-220-55"] = _v167renderRangeDemand;

// Table 220.54 demand factors for household electric clothes dryers, by count:
// 100% for 1-4, then 85 / 75 / 65 / 60 / 55 / 50 / 47% for 5-11; 47% minus 1%
// per dryer over 11 for 12-23; 35% minus 0.5% per dryer over 23 for 24-42;
// 25% for 43 and over. Until 2026-09-19 rows 12-15 read 45 / 43 / 41 / 40%
// (the table gives 46 / 45 / 44 / 43%) and every larger count was held at 40%,
// so 15 dryers were 7% light and 43 dryers 60% heavy.
const _DRYER_DEMAND_FACTOR = {
  1: 1.00, 2: 1.00, 3: 1.00, 4: 1.00, 5: 0.85, 6: 0.75, 7: 0.65, 8: 0.60,
  9: 0.55, 10: 0.50, 11: 0.47,
};
function _dryerDemandFactor(n) {
  if (n <= 11) return _DRYER_DEMAND_FACTOR[n];
  if (n <= 23) return (47 - (n - 11)) / 100;
  if (n <= 42) return (35 - 0.5 * (n - 23)) / 100;
  return 0.25;
}

// dims: in { num_dryers: dimensionless, nameplate_w: M L^2 T^-3, supply_v: M L^2 T^-3 I^-1 } out: { per_dryer_w: M L^2 T^-3, demand_w: M L^2 T^-3, demand_a: I, connected_w: M L^2 T^-3, demand_factor: dimensionless }
export function computeDryerDemand22054({ num_dryers = 1, nameplate_w = 5000, supply_v = 240 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A count of things is whole: fractional entries passed silently until 2026-11-15.
  if (num_dryers != null && num_dryers !== "" && !Number.isInteger(Number(num_dryers))) return { error: "Number of dryers must be a whole number." };
  const n = Math.round(Number(num_dryers) || 0);
  const w = Number(nameplate_w) || 0;
  const v = Number(supply_v) || 0;
  if (!(w > 0)) return { error: "Dryer nameplate rating must be positive (W)." };
  if (!(n >= 1)) return { error: "Number of dryers must be at least 1." };
  if (!(v > 0)) return { error: "Service voltage must be positive (V)." };

  const per_dryer_w = Math.max(w, 5000);          // 220.54: 5000 W or nameplate, larger
  const connected_w = per_dryer_w * n;
  const demand_factor = _dryerDemandFactor(n);
  const demand_w = connected_w * demand_factor;
  const demand_a = demand_w / v;
  return {
    per_dryer_w,
    connected_w,
    demand_factor,
    demand_w: Number.isFinite(demand_w) ? demand_w : null,
    demand_a: Number.isFinite(demand_a) ? demand_a : null,
    note: "NEC 220.54 and Table 220.54: each dryer counts at the larger of 5,000 W or its nameplate; the demand factor is 100% for 1-4 dryers, then declines (5 -> 85%, 6 -> 75%, ... 11 -> 47%, 23 -> 35%, 42 -> 25.5%) to 25% for 43 or more.",
  };
}
export const dryerDemand22054Example = { inputs: { num_dryers: 4, nameplate_w: 4500, supply_v: 240 } };

function _v168renderDryerDemand(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NEC 2023 220.54 and Table 220.54 (household electric clothes dryers). Each dryer counts at the larger of 5,000 W or nameplate; the Table 220.54 demand factor applies once there are five or more. The AHJ-adopted edition governs. Free at nfpa.org/freeaccess.";
  const n = makeNumber("Number of dryers", "dd-n", { step: "1", min: "1" });
  const w = makeNumber("Each dryer nameplate (W)", "dd-w", { step: "any", min: "0" });
  const v = makeNumber("Service voltage (V)", "dd-v", { step: "any", min: "0" });
  for (const f of [n, w, v]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { n.input.value = "4"; w.input.value = "4500"; v.input.value = "240"; update(); });

  const oPer = makeOutputLine(outputRegion, "Per-dryer load (5000 W floor)", "dd-out-per");
  const oFactor = makeOutputLine(outputRegion, "Demand factor", "dd-out-factor");
  const oDemand = makeOutputLine(outputRegion, "Demand load", "dd-out-demand");
  const oNote = makeOutputLine(outputRegion, "Note", "dd-out-note");
  const update = debounce(() => {
    const r = computeDryerDemand22054({ num_dryers: Number(n.input.value) || 0, nameplate_w: Number(w.input.value) || 0, supply_v: Number(v.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["num_dryers", "nameplate_w", "supply_v"], r);
    if (r.error) { oPer.textContent = r.error; oFactor.textContent = "-"; oDemand.textContent = "-"; oNote.textContent = ""; return; }
    oPer.textContent = fmt(r.per_dryer_w, 0) + " W x " + Math.round(r.connected_w / r.per_dryer_w) + " = " + fmt(r.connected_w, 0) + " W connected";
    oFactor.textContent = fmt(r.demand_factor * 100, 1) + "%";
    oDemand.textContent = fmt(r.demand_w, 0) + " W = " + fmt(r.demand_a, 1) + " A";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [n.input, w.input, v.input]) f.addEventListener("input", update);
}
SERVICE_RENDERERS["dryer-demand-220-54"] = _v168renderDryerDemand;

// dims: in { max_unbalanced_a: I, nonlinear_excluded: dimensionless } out: { neutral_demand_a: I, first_200_a: I, excess_a: I }
export function computeNeutralDemand22061({ max_unbalanced_a = 0, nonlinear_excluded = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const load = Number(max_unbalanced_a) || 0;
  const excluded = Number(nonlinear_excluded) ? 1 : 0;
  if (load < 0) return { error: "Maximum unbalanced load must be non-negative (A)." };

  let neutral_demand_a, first_200_a, excess_a;
  if (excluded) {
    first_200_a = load;
    excess_a = 0;
    neutral_demand_a = load;                      // 220.61(C): no reduction permitted
  } else {
    first_200_a = Math.min(load, 200);            // first 200 A at 100%
    excess_a = Math.max(load - 200, 0);           // portion over 200 A at 70%
    neutral_demand_a = first_200_a + 0.70 * excess_a;
  }
  return {
    neutral_demand_a: Number.isFinite(neutral_demand_a) ? neutral_demand_a : null,
    first_200_a,
    excess_a,
    nonlinear_excluded: !!excluded,
    note: excluded
      ? "NEC 220.61(C): the unbalanced load is nonlinear (electric-discharge lighting, data/electronic loads), so NO 70% reduction is permitted - the neutral carries the full unbalanced load."
      : "NEC 220.61(B)(1): the neutral carries the maximum unbalanced load; the first 200 A at 100%, the portion over 200 A at 70%. 220.61(C) prohibits the reduction for nonlinear-load portions (set the load type to nonlinear). The AHJ and the load classification govern.",
  };
}
export const neutralDemand22061Example = { inputs: { max_unbalanced_a: 250, nonlinear_excluded: 0 } };

function _v169renderNeutralDemand(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NEC 2023 220.61 (feeder and service neutral load). The neutral carries the maximum unbalanced load; 220.61(B) permits 70% on the portion over 200 A, and 220.61(C) prohibits any reduction for nonlinear-load portions. The AHJ governs. Free at nfpa.org/freeaccess.";
  const load = makeNumber("Maximum unbalanced load (A)", "nd-load", { step: "any", min: "0" });
  const excl = makeSelect("Load type", "nd-excl", [
    { value: "0", label: "Ordinary (70% on the part over 200 A)" },
    { value: "1", label: "Nonlinear (220.61(C) - no reduction)" },
  ]);
  for (const f of [load, excl]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { load.input.value = "250"; excl.select.value = "0"; update(); });

  const oFirst = makeOutputLine(outputRegion, "First 200 A / excess split", "nd-out-first");
  const oDemand = makeOutputLine(outputRegion, "Neutral demand (A)", "nd-out-demand");
  const oNote = makeOutputLine(outputRegion, "Note", "nd-out-note");
  const update = debounce(() => {
    const r = computeNeutralDemand22061({ max_unbalanced_a: Number(load.input.value) || 0, nonlinear_excluded: Number(excl.select.value) }); stepsFor(outputRegion, inputRegion, ["max_unbalanced_a", "nonlinear_excluded"], r);
    if (r.error) { oFirst.textContent = r.error; oDemand.textContent = "-"; oNote.textContent = ""; return; }
    oFirst.textContent = r.nonlinear_excluded ? "(no reduction - full load)" : fmt(r.first_200_a, 0) + " A at 100% + " + fmt(r.excess_a, 0) + " A at 70%";
    oDemand.textContent = fmt(r.neutral_demand_a, 1) + " A";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  load.input.addEventListener("input", update);
  excl.select.addEventListener("input", update);
}
SERVICE_RENDERERS["neutral-demand-220-61"] = _v169renderNeutralDemand;

// =====================================================================
// spec-v180 - Group A: Electrical (1 tile)
// Commercial general-lighting + receptacle demand (NEC 2023 Table 220.42(A)
// / 220.14(I) / 220.47; Table 220.12 and 220.44 before 2023).
// =====================================================================

// dims: in { floor_area_ft2: L^2, unit_load_va_ft2: M T^-3, receptacle_count: dimensionless, supply_v: M L^2 T^-3 I^-1, phases: dimensionless } out: { lighting_va: M L^2 T^-3, recep_va: M L^2 T^-3, recep_demand_va: M L^2 T^-3, total_va: M L^2 T^-3, total_a: I }
export function computeCommercialLightingLoad({ floor_area_ft2 = 0, unit_load_va_ft2 = 0, receptacle_count = 0, supply_v = 208, phases = 3 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(phases) !== 1 && Number(phases) !== 3) return { error: "Phases must be 1 or 3." };
  const area = Number(floor_area_ft2) || 0;
  if (!(area >= 0)) return { error: "Floor area must be non-negative (ft^2)." };
  const unit = Number(unit_load_va_ft2) || 0;
  if (!(unit >= 0)) return { error: "Unit load must be non-negative (VA/ft^2)." };
  const count = Number(receptacle_count) || 0;
  if (!(count >= 0)) return { error: "Receptacle count must be non-negative." };
  const v = Number(supply_v) || 0;
  if (!(v > 0)) return { error: "Supply voltage must be positive (V)." };
  const lighting_va = area * unit;
  const recep_va = count * 180;
  // NEC 2023 220.47: receptacle load >10 kVA is 100% of the first 10 kVA + 50% of
  // the remainder.
  const recep_demand_va = recep_va <= 10000 ? recep_va : 10000 + 0.50 * (recep_va - 10000);
  const total_va = lighting_va + recep_demand_va;
  // Three-phase line current is VA / (sqrt(3) x V line-to-line). Until
  // 2026-09-19 the default 208 V (a 208Y/120 three-phase service) was divided
  // straight through, reporting 122 A for 25.4 kVA where the line carries 70.5 A.
  const ph = Number(phases) === 1 ? 1 : 3;
  const total_a = total_va / (ph === 3 ? Math.sqrt(3) * v : v);
  return {
    lighting_va,
    recep_va,
    recep_demand_va,
    total_va,
    total_a,
    note: "NEC 2023 220.42 sets the general-lighting unit load by occupancy (Table 220.42(A), Table 220.12 before 2023); 220.14(I) counts each general-use receptacle strap at 180 VA; 220.47 (220.44 before 2023) applies a 100%/50% demand to the receptacle load above 10 kVA. The Table 220.42(A) unit loads already include the 125% continuous-load multiplier of 210.20(A) (the table footnote), so no second 125% is added to this lighting load; the energy code may set the lighting unit load. The AHJ governs.",
  };
}
export const commercialLightingLoadExample = { inputs: { floor_area_ft2: 5000, unit_load_va_ft2: 1.3, receptacle_count: 60, supply_v: 208 } };

function _v180renderCommercialLightingLoad(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NEC 2023 Table 220.42(A) (general-lighting unit load), 220.14(I) (180 VA per receptacle strap), and 220.47 (receptacle demand factor over 10 kVA). The table unit loads already include the 125% continuous multiplier, so no second 125% is added; the energy code may set the lighting load. The AHJ governs. Free at nfpa.org/freeaccess.";
  const area = makeNumber("Gross floor area (ft²)", "cll-area", { step: "any", min: "0" });
  const unit = makeNumber("Unit load (VA/ft², Table 220.42(A))", "cll-unit", { step: "any", min: "0" });
  const count = makeNumber("General-use receptacle straps", "cll-count", { step: "1", min: "0" });
  const volt = makeNumber("Supply voltage (V, line-to-line for 3-phase)", "cll-v", { step: "any", min: "0" });
  const phase = makeSelect("Phases", "cll-ph", [
    { value: "3", label: "3-phase", selected: true }, { value: "1", label: "Single-phase" },
  ]);
  for (const f of [area, unit, count, volt, phase]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { area.input.value = "5000"; unit.input.value = "1.3"; count.input.value = "60"; volt.input.value = "208"; phase.select.value = "3"; update(); });

  const oLight = makeOutputLine(outputRegion, "Lighting load (VA)", "cll-out-light");
  const oRecep = makeOutputLine(outputRegion, "Receptacle connected (VA)", "cll-out-recep");
  const oDemand = makeOutputLine(outputRegion, "Receptacle demand (220.47)", "cll-out-demand");
  const oTotal = makeOutputLine(outputRegion, "Total demand (VA)", "cll-out-total");
  const oAmps = makeOutputLine(outputRegion, "Total current (A)", "cll-out-amps");
  const oNote = makeOutputLine(outputRegion, "Note", "cll-out-note");

  const update = debounce(() => {
    const r = computeCommercialLightingLoad({
      floor_area_ft2: Number(area.input.value) || 0, unit_load_va_ft2: Number(unit.input.value) || 0,
      receptacle_count: Number(count.input.value) || 0, supply_v: Number(volt.input.value) || 0,
      phases: Number(phase.select.value) || 3,
    }); stepsFor(outputRegion, inputRegion, ["floor_area_ft2", "unit_load_va_ft2", "receptacle_count", "supply_v", "phases"], r);
    if (r.error) { oLight.textContent = r.error; oRecep.textContent = "-"; oDemand.textContent = "-"; oTotal.textContent = "-"; oAmps.textContent = "-"; oNote.textContent = ""; return; }
    oLight.textContent = fmt(r.lighting_va, 0) + " VA";
    oRecep.textContent = fmt(r.recep_va, 0) + " VA";
    oDemand.textContent = fmt(r.recep_demand_va, 0) + " VA";
    oTotal.textContent = fmt(r.total_va, 0) + " VA";
    oAmps.textContent = fmt(r.total_a, 1) + " A";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [area, unit, count, volt]) f.input.addEventListener("input", update);
  phase.select.addEventListener("input", update);
}
SERVICE_RENDERERS["commercial-lighting-load"] = _v180renderCommercialLightingLoad;

// =====================================================================
// spec-v181 - Group A: Electrical (1 tile)
// Noncoincident loads: larger of heating vs air-conditioning (NEC 220.60).
// =====================================================================

// dims: in { load_a_va: M L^2 T^-3, load_b_va: M L^2 T^-3, both_can_run: dimensionless } out: { counted_va: M L^2 T^-3, omitted_va: M L^2 T^-3 }
export function computeNoncoincidentLoad({ load_a_va = 0, load_b_va = 0, both_can_run = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const a = Number(load_a_va) || 0;
  const b = Number(load_b_va) || 0;
  if (a < 0 || b < 0) return { error: "Loads must be non-negative (VA)." };
  const both = (Number(both_can_run) || 0) === 1;
  const counted_va = both ? a + b : Math.max(a, b);
  const omitted_va = both ? 0 : Math.min(a, b);
  return {
    counted_va,
    omitted_va,
    both_can_run: both,
    note: both
      ? "NEC 220.60 exception: the two loads operate simultaneously (e.g. a heat-pump compressor with supplemental strip heat that energizes with it), so both are counted -- nothing is omitted."
      : "NEC 220.60: where two loads are unlikely to operate at the same time (electric heat vs air-conditioning), the service calc carries only the larger and omits the smaller. The AHJ judges noncoincidence; set both-can-run when the loads are coincident.",
  };
}
export const noncoincidentLoadExample = { inputs: { load_a_va: 9000, load_b_va: 6000, both_can_run: 0 } };

function _v181renderNoncoincidentLoad(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NEC 2023 220.60 (noncoincident loads) - where two loads are unlikely to be in use at the same time, the larger is counted and the smaller omitted; the exception adds both where they operate simultaneously. The AHJ judges noncoincidence. Free at nfpa.org/freeaccess.";
  const a = makeNumber("Load A - e.g. electric heat (VA)", "ncl-a", { step: "any", min: "0" });
  const b = makeNumber("Load B - e.g. air-conditioning (VA)", "ncl-b", { step: "any", min: "0" });
  const both = makeSelect("Can both run at the same time?", "ncl-both", [
    { value: "0", label: "No - noncoincident (count the larger)" },
    { value: "1", label: "Yes - simultaneous (add both, exception)" },
  ]);
  for (const f of [a, b, both]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { a.input.value = "9000"; b.input.value = "6000"; both.select.value = "0"; update(); });

  const oCounted = makeOutputLine(outputRegion, "Counted load (VA)", "ncl-out-counted");
  const oOmitted = makeOutputLine(outputRegion, "Omitted load (VA)", "ncl-out-omitted");
  const oNote = makeOutputLine(outputRegion, "Note", "ncl-out-note");

  const update = debounce(() => {
    const r = computeNoncoincidentLoad({ load_a_va: Number(a.input.value) || 0, load_b_va: Number(b.input.value) || 0, both_can_run: Number(both.select.value) || 0 }); stepsFor(outputRegion, inputRegion, ["load_a_va", "load_b_va", "both_can_run"], r);
    if (r.error) { oCounted.textContent = r.error; oOmitted.textContent = "-"; oNote.textContent = ""; return; }
    oCounted.textContent = fmt(r.counted_va, 0) + " VA";
    oOmitted.textContent = fmt(r.omitted_va, 0) + " VA";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const el of [a.input, b.input, both.select]) el.addEventListener("input", update);
}
SERVICE_RENDERERS["noncoincident-load"] = _v181renderNoncoincidentLoad;

// =====================================================================
// spec-v230..v232: electrical energy-cost-savings batch (Group A). The
// three retrofit business cases an electrician or energy auditor sells:
// a VFD on a centrifugal load, an LED lighting swap, and power-factor
// correction against a demand bill. Currency and rate figures are
// carried as dimensionless per the v14 economic-tile convention.
// =====================================================================

// --- spec-v230: vfd-energy-savings -- VFD retrofit energy and cost savings ---
//
// A centrifugal pump or fan throttled to part flow keeps drawing near-full
// power; slowed by a VFD it draws the cube of the speed ratio (the affinity
// law). The saving is that gap integrated over a three-bin duty cycle.
// dims: in { full_load_kw: M L^2 T^-3, frac_a: dimensionless, hours_a: T, frac_b: dimensionless, hours_b: T, frac_c: dimensionless, hours_c: T, rate_kwh: dimensionless } out: { vfd_kwh: M L^2 T^-2, full_kwh: M L^2 T^-2, saved_kwh: M L^2 T^-2, saved_usd: dimensionless, saved_pct: dimensionless }
export function computeVfdEnergySavings({ full_load_kw = 0, frac_a = 1.0, hours_a = 0, frac_b = 0.75, hours_b = 0, frac_c = 0.5, hours_c = 0, rate_kwh = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(full_load_kw > 0)) return { error: "Full-load motor power must be positive (kW)." };
  if (hours_a < 0 || hours_b < 0 || hours_c < 0) return { error: "Hours per bin must be non-negative." };
  for (const f of [frac_a, frac_b, frac_c]) if (!(f >= 0 && f <= 1)) return { error: "Each flow fraction must be between 0 and 1." };
  if (rate_kwh < 0) return { error: "Energy rate must be non-negative." };
  if (hours_a + hours_b + hours_c > 8760) return { error: "The three bins add up to more than the 8,760 hours in a year." };
  const vfd_kwh = full_load_kw * (frac_a ** 3 * hours_a + frac_b ** 3 * hours_b + frac_c ** 3 * hours_c);
  const full_kwh = full_load_kw * (hours_a + hours_b + hours_c);
  const saved_kwh = full_kwh - vfd_kwh;
  const saved_usd = rate_kwh > 0 ? saved_kwh * rate_kwh : null;
  const saved_pct = full_kwh > 0 ? saved_kwh / full_kwh * 100 : 0;
  return {
    vfd_kwh, full_kwh, saved_kwh, saved_usd, saved_pct,
    note: "Centrifugal affinity laws (P/P_full = (Q/Q_full)^3 for a fixed system curve) and the US DOE motor/pump-system energy method. The cube law holds for a centrifugal pump or fan on a friction-dominated system - a large static-head component flattens the curve and reduces the savings. The baseline here is full-speed operation for the same hours (a throttled or dampered constant-speed device already saves a little, so the VFD delta versus a throttle is smaller than versus full speed), and VFD and motor losses at low speed trim several points off the ideal (DOE Motor Tip Sheet #11: at half speed a 16.4 kW load falls to 2.8 kW, an 82.9% cut, where the pure cube law says 87.5%). A screening estimate, not a metered measurement-and-verification.",
  };
}
function renderVfdEnergySavings(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: centrifugal affinity cube law P/P_full = (Q/Q_full)^3 and the US DOE motor/pump-system energy method (by name). The cube law holds on a friction-dominated system; the baseline is full-speed operation for the same hours. A screening estimate, not a metered M&V.";
  const kw = makeNumber("Full-load motor input power (kW)", "vfd-kw", { step: "any", min: "0" });
  const fa = makeNumber("Bin A flow fraction (0-1)", "vfd-fa", { step: "any", min: "0" });
  const ha = makeNumber("Bin A hours/yr", "vfd-ha", { step: "any", min: "0" });
  const fb = makeNumber("Bin B flow fraction (0-1)", "vfd-fb", { step: "any", min: "0" });
  const hb = makeNumber("Bin B hours/yr", "vfd-hb", { step: "any", min: "0" });
  const fc = makeNumber("Bin C flow fraction (0-1)", "vfd-fc", { step: "any", min: "0" });
  const hc = makeNumber("Bin C hours/yr", "vfd-hc", { step: "any", min: "0" });
  const rate = makeNumber("Energy rate ($/kWh, 0 = skip the cost)", "vfd-rate", { step: "any", min: "0" });
  for (const f of [kw, fa, ha, fb, hb, fc, hc, rate]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { kw.input.value = "20"; fa.input.value = "1"; ha.input.value = "2000"; fb.input.value = "0.8"; hb.input.value = "3000"; fc.input.value = "0.6"; hc.input.value = "2000"; rate.input.value = "0.12"; update(); });
  const oFull = makeOutputLine(outputRegion, "Full-speed energy", "vfd-out-full");
  const oVfd = makeOutputLine(outputRegion, "VFD energy", "vfd-out-vfd");
  const oSaved = makeOutputLine(outputRegion, "Energy saved", "vfd-out-saved");
  const oUsd = makeOutputLine(outputRegion, "Dollars saved", "vfd-out-usd");
  const oNote = makeOutputLine(outputRegion, "Note", "vfd-out-note");
  const update = debounce(() => {
    const r = computeVfdEnergySavings({ full_load_kw: Number(kw.input.value) || 0, frac_a: fa.input.value === "" ? 1 : Number(fa.input.value), hours_a: Number(ha.input.value) || 0, frac_b: fb.input.value === "" ? 0.75 : Number(fb.input.value), hours_b: Number(hb.input.value) || 0, frac_c: fc.input.value === "" ? 0.5 : Number(fc.input.value), hours_c: Number(hc.input.value) || 0, rate_kwh: Number(rate.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["full_load_kw", "frac_a", "hours_a", "frac_b", "hours_b", "frac_c", "hours_c", "rate_kwh"], r);
    if (r.error) { oFull.textContent = r.error; oVfd.textContent = "-"; oSaved.textContent = "-"; oUsd.textContent = "-"; oNote.textContent = ""; return; }
    oFull.textContent = fmt(r.full_kwh, 0) + " kWh/yr";
    oVfd.textContent = fmt(r.vfd_kwh, 0) + " kWh/yr";
    oSaved.textContent = fmt(r.saved_kwh, 0) + " kWh/yr (" + fmt(r.saved_pct, 0) + "%)";
    oUsd.textContent = r.saved_usd === null ? "(enter energy rate)" : "$" + fmt(r.saved_usd, 0) + "/yr";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [kw, fa, ha, fb, hb, fc, hc, rate]) f.input.addEventListener("input", update);
}
SERVICE_RENDERERS["vfd-energy-savings"] = renderVfdEnergySavings;

// --- spec-v231: lighting-retrofit-savings -- LED retrofit energy, demand, payback ---
//
// A fixture swap trades installed watts for fewer; the value is the wattage
// reduction times burn hours times the energy rate, plus the demand-charge
// reduction, and the simple payback against install cost.
// dims: in { fixtures: dimensionless, watts_existing: M L^2 T^-3, watts_new: M L^2 T^-3, annual_hours: T, rate_kwh: dimensionless, demand_per_kw_mo: dimensionless, install_cost: dimensionless } out: { kw_saved: M L^2 T^-3, kwh_saved: M L^2 T^-2, energy_usd: dimensionless, demand_usd: dimensionless, annual_usd: dimensionless, payback_years: T }
export function computeLightingRetrofitSavings({ fixtures = 0, watts_existing = 0, watts_new = 0, annual_hours = 0, rate_kwh = 0, demand_per_kw_mo = 0, install_cost = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A count of things is whole: fractional entries passed silently until 2026-11-15.
  if (fixtures != null && fixtures !== "" && !Number.isInteger(Number(fixtures))) return { error: "Fixtures retrofitted must be a whole number." };
  if (!(fixtures > 0)) return { error: "Fixture count must be positive." };
  if (!(annual_hours > 0)) return { error: "Annual operating hours must be positive." };
  if (watts_existing < 0 || watts_new < 0) return { error: "Wattages must be non-negative." };
  if (rate_kwh < 0 || demand_per_kw_mo < 0 || install_cost < 0) return { error: "Rate, demand charge, and cost must be non-negative." };
  if (!(watts_new < watts_existing)) return { error: "New wattage must be below existing wattage (no saving otherwise)." };
  if (annual_hours > 8760) return { error: "Annual operating hours cannot exceed 8,760." };
  if (rate_kwh > 2) return { error: "Enter the energy rate in dollars per kWh (0.12), not cents." };
  const kw_saved = fixtures * (watts_existing - watts_new) / 1000;
  const kwh_saved = kw_saved * annual_hours;
  const energy_usd = kwh_saved * rate_kwh;
  const demand_usd = kw_saved * demand_per_kw_mo * 12;
  const annual_usd = energy_usd + demand_usd;
  const payback_years = install_cost > 0 && annual_usd > 0 ? install_cost / annual_usd : null;
  return {
    kw_saved, kwh_saved, energy_usd, demand_usd, annual_usd, payback_years,
    note: "Standard energy-and-demand savings method: kWh saved = fixtures x (W_old - W_new)/1000 x hours, demand savings at the utility's $/kW-month over twelve months, simple payback = cost / annual savings. The burn hours are the actual annual operating hours (a controls or occupancy-sensor retrofit changes them and is a separate credit); the demand savings apply only to the reduction coincident with the billed peak. An air-conditioned space also gains a cooling-energy credit (and a heated space a small heating penalty) not included here, and utility rebates are additive. A simple payback, not a discounted life-cycle analysis.",
  };
}
function renderLightingRetrofitSavings(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: energy-and-demand lighting-savings method kWh_saved = fixtures x (W_old - W_new)/1000 x hours, demand savings at $/kW-month x 12, simple payback = cost / annual savings (by name). Burn hours are the actual operating hours; demand savings apply only to the peak-coincident reduction. A simple payback, not a life-cycle analysis.";
  const fixtures = makeNumber("Fixtures retrofitted", "lrs-fix", { step: "any", min: "0" });
  const we = makeNumber("Existing watts/fixture", "lrs-we", { step: "any", min: "0" });
  const wn = makeNumber("New watts/fixture", "lrs-wn", { step: "any", min: "0" });
  const hours = makeNumber("Annual operating hours (hr)", "lrs-hours", { step: "any", min: "0" });
  const rate = makeNumber("Energy rate ($/kWh; energy-only if you also enter a demand charge)", "lrs-rate", { step: "any", min: "0" });
  const demand = makeNumber("Demand charge ($/kW-month, optional)", "lrs-demand", { step: "any", min: "0" });
  const cost = makeNumber("Installed cost ($, optional)", "lrs-cost", { step: "any", min: "0" });
  for (const f of [fixtures, we, wn, hours, rate, demand, cost]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { fixtures.input.value = "100"; we.input.value = "128"; wn.input.value = "44"; hours.input.value = "4000"; rate.input.value = "0.12"; demand.input.value = "12"; cost.input.value = "8000"; update(); });
  const oKw = makeOutputLine(outputRegion, "Connected load saved", "lrs-out-kw");
  const oKwh = makeOutputLine(outputRegion, "Energy saved", "lrs-out-kwh");
  const oEnergy = makeOutputLine(outputRegion, "Energy savings", "lrs-out-energy");
  const oDemand = makeOutputLine(outputRegion, "Demand savings", "lrs-out-demand");
  const oAnnual = makeOutputLine(outputRegion, "Total annual savings", "lrs-out-annual");
  const oPayback = makeOutputLine(outputRegion, "Simple payback", "lrs-out-payback");
  const oNote = makeOutputLine(outputRegion, "Note", "lrs-out-note");
  const update = debounce(() => {
    const r = computeLightingRetrofitSavings({ fixtures: Number(fixtures.input.value) || 0, watts_existing: Number(we.input.value) || 0, watts_new: Number(wn.input.value) || 0, annual_hours: Number(hours.input.value) || 0, rate_kwh: Number(rate.input.value) || 0, demand_per_kw_mo: Number(demand.input.value) || 0, install_cost: Number(cost.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["fixtures", "watts_existing", "watts_new", "annual_hours", "rate_kwh", "demand_per_kw_mo", "install_cost"], r);
    if (r.error) { oKw.textContent = r.error; for (const o of [oKwh, oEnergy, oDemand, oAnnual, oPayback]) o.textContent = "-"; oNote.textContent = ""; return; }
    oKw.textContent = fmt(r.kw_saved, 2) + " kW";
    oKwh.textContent = fmt(r.kwh_saved, 0) + " kWh/yr";
    oEnergy.textContent = "$" + fmt(r.energy_usd, 0) + "/yr";
    oDemand.textContent = "$" + fmt(r.demand_usd, 0) + "/yr";
    oAnnual.textContent = "$" + fmt(r.annual_usd, 0) + "/yr";
    oPayback.textContent = r.payback_years === null ? "(enter cost)" : fmt(r.payback_years, 2) + " years";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [fixtures, we, wn, hours, rate, demand, cost]) f.input.addEventListener("input", update);
}
SERVICE_RENDERERS["lighting-retrofit-savings"] = renderLightingRetrofitSavings;

// --- spec-v232: power-factor-billing-savings -- demand savings and payback from PF correction ---
//
// A low power factor draws more apparent power (kVA) than real power (kW),
// and the utility bills the demand in kVA (or adds a PF penalty). Correcting
// cuts the billed demand every month and releases service capacity.
// dims: in { real_power_kw: M L^2 T^-3, pf_existing: dimensionless, pf_target: dimensionless, demand_per_kva_mo: dimensionless, capacitor_cost: dimensionless } out: { kva_existing: M L^2 T^-3, kva_target: M L^2 T^-3, kva_reduction: M L^2 T^-3, kvar_needed: M L^2 T^-3, annual_usd: dimensionless, payback_years: T }
export function computePowerFactorBillingSavings({ real_power_kw = 0, pf_existing = 0, pf_target = 0.95, demand_per_kva_mo = 0, capacitor_cost = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(real_power_kw > 0)) return { error: "Real power must be positive (kW)." };
  if (!(pf_existing > 0 && pf_existing <= 1)) return { error: "Existing power factor must be over 0 and up to 1." };
  if (!(pf_target > 0 && pf_target <= 1)) return { error: "Target power factor must be over 0 and up to 1." };
  if (!(pf_target > pf_existing)) return { error: "Target power factor must exceed the existing power factor." };
  if (demand_per_kva_mo < 0 || capacitor_cost < 0) return { error: "Demand charge and cost must be non-negative." };
  const kva_existing = real_power_kw / pf_existing;
  const kva_target = real_power_kw / pf_target;
  const kva_reduction = kva_existing - kva_target;
  const kvar_needed = real_power_kw * (Math.tan(Math.acos(pf_existing)) - Math.tan(Math.acos(pf_target)));
  const annual_usd = kva_reduction * demand_per_kva_mo * 12;
  const payback_years = capacitor_cost > 0 && annual_usd > 0 ? capacitor_cost / annual_usd : null;
  return {
    kva_existing, kva_target, kva_reduction, kvar_needed, annual_usd, payback_years,
    note: "Power-triangle demand-billing method: kVA = kW / pf, correcting capacitor kVAR = kW x (tan(acos pf_old) - tan(acos pf_new)), demand savings = kVA reduction x $/kVA-month x 12. The utility rate structure governs - some bill demand directly in kVA, some in kW with a separate low-power-factor penalty clause, so enter the effective $/kVA-month. The kVA reduction also releases that much transformer and feeder capacity (deferring a service upgrade, a benefit beyond the demand line). Harmonics and switching transients require a detuned or filtered bank the sizing here does not address. A billing estimate, not a rate-tariff analysis.",
  };
}
function renderPowerFactorBillingSavings(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: power-triangle demand-billing method kVA = kW / pf, kVAR = kW x (tan(acos pf_old) - tan(acos pf_new)), demand savings = kVA reduction x $/kVA-month x 12 (by name). Enter the effective $/kVA-month for the tariff. Diminishing returns above ~0.9; a billing estimate, not a rate-tariff analysis.";
  const kw = makeNumber("Billed real power (kW)", "pfb-kw", { step: "any", min: "0" });
  const pfe = makeNumber("Existing power factor (0-1)", "pfb-pfe", { step: "any", min: "0" });
  const pft = makeNumber("Target power factor (0-1)", "pfb-pft", { step: "any", min: "0" });
  const demand = makeNumber("Demand charge ($/kVA-month)", "pfb-demand", { step: "any", min: "0" });
  const cost = makeNumber("Capacitor-bank cost ($, optional)", "pfb-cost", { step: "any", min: "0" });
  for (const f of [kw, pfe, pft, demand, cost]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { kw.input.value = "400"; pfe.input.value = "0.78"; pft.input.value = "0.95"; demand.input.value = "8"; cost.input.value = "5685"; update(); });
  const oBefore = makeOutputLine(outputRegion, "Apparent power before", "pfb-out-before");
  const oAfter = makeOutputLine(outputRegion, "Apparent power after", "pfb-out-after");
  const oRed = makeOutputLine(outputRegion, "kVA reduction (capacity freed)", "pfb-out-red");
  const oKvar = makeOutputLine(outputRegion, "Capacitor size needed", "pfb-out-kvar");
  const oAnnual = makeOutputLine(outputRegion, "Annual demand savings", "pfb-out-annual");
  const oPayback = makeOutputLine(outputRegion, "Simple payback", "pfb-out-payback");
  const oNote = makeOutputLine(outputRegion, "Note", "pfb-out-note");
  const update = debounce(() => {
    const r = computePowerFactorBillingSavings({ real_power_kw: Number(kw.input.value) || 0, pf_existing: Number(pfe.input.value) || 0, pf_target: Number(pft.input.value) || 0, demand_per_kva_mo: Number(demand.input.value) || 0, capacitor_cost: Number(cost.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["real_power_kw", "pf_existing", "pf_target", "demand_per_kva_mo", "capacitor_cost"], r);
    if (r.error) { oBefore.textContent = r.error; for (const o of [oAfter, oRed, oKvar, oAnnual, oPayback]) o.textContent = "-"; oNote.textContent = ""; return; }
    oBefore.textContent = fmt(r.kva_existing, 1) + " kVA";
    oAfter.textContent = fmt(r.kva_target, 1) + " kVA";
    oRed.textContent = fmt(r.kva_reduction, 1) + " kVA";
    oKvar.textContent = fmt(r.kvar_needed, 1) + " kVAR";
    oAnnual.textContent = "$" + fmt(r.annual_usd, 0) + "/yr";
    oPayback.textContent = r.payback_years === null ? "(enter cost)" : fmt(r.payback_years, 2) + " years";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [kw, pfe, pft, demand, cost]) f.input.addEventListener("input", update);
}
SERVICE_RENDERERS["power-factor-billing-savings"] = renderPowerFactorBillingSavings;

// =====================================================================
// spec-v279: dwelling service/feeder conductor at 83% (NEC 310.12),
// Group A. The service-load-* tiles produce the amperage; this turns it
// into the service-entrance conductor from the Table 310.16 75 degC
// column. ORDERED arrays (smallest first) -- JS would reorder
// integer-like object keys ("250", "300") ahead of string keys.
// =====================================================================
const _SC_CU_75 = [
  ["#4", 85], ["#3", 100], ["#2", 115], ["#1", 130], ["1/0", 150], ["2/0", 175],
  ["3/0", 200], ["4/0", 230], ["250 kcmil", 255], ["300 kcmil", 285], ["350 kcmil", 310], ["400 kcmil", 335],
];
// (The spec-v279 prose listed a shifted aluminum column; these are the
// Table 310.16 75 degC aluminum values, which reproduce Table 310.12's
// 200 A -> 4/0 Al.)
const _SC_AL_75 = [
  ["#2", 90], ["#1", 100], ["1/0", 120], ["2/0", 135], ["3/0", 155], ["4/0", 180],
  ["250 kcmil", 205], ["300 kcmil", 230], ["350 kcmil", 250], ["400 kcmil", 270],
];

// dims: in { service_A: I, material: dimensionless } out: { A_req: I, size_ampacity_A: I }
export function computeServiceConductorSizing({ service_A = 0, material = "copper" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(service_A > 0)) return { error: "Service rating must be positive (A)." };
  // "Aluminum" or "AL" used to be sized as copper (2/0 where aluminum needs 4/0).
  const _mat = String(material).trim().toLowerCase();
  if (!["aluminum", "al", "copper", "cu"].includes(_mat)) return { error: "Material must be copper or aluminum." };
  const set = _mat === "aluminum" || _mat === "al" ? _SC_AL_75 : _SC_CU_75;
  const A_req = 0.83 * service_A;
  let size = null, size_ampacity_A = null;
  for (const [s, amp] of set) {
    if (amp >= A_req) { size = s; size_ampacity_A = amp; break; }
  }
  if (!size) return { error: "The required ampacity exceeds the tabulated single-set conductors (to 400 kcmil); a service that large runs parallel sets, outside this tile." };
  return {
    A_req, size, size_ampacity_A,
    note: "NEC 310.12(A)/(B): a single-phase, 120/240 V one-family dwelling service (or the main feeder carrying the entire dwelling load) may use conductors rated 83% of the service rating; the conductor is then the smallest Table 310.16 75 degC size at or above 0.83 x the rating (Table 310.12 tabulates the common results: 100 A -> #4 Cu, 200 A -> 2/0 Cu). Dwelling single-phase services only; no ambient or conduit-fill adjustment, no 110.14(C) beyond 75 degC, and the neutral (250.24 / 220.61) is sized separately. A design aid; the AHJ governs.",
  };
}
export const serviceConductorSizingExample = { inputs: { service_A: 200, material: "copper" } };

function renderServiceConductorSizing(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: NEC 2023 310.12(A)/(B) dwelling service/feeder 83% allowance (A_req = 0.83 x service rating, conductor from the Table 310.16 75 degC column; Table 310.12 tabulates 100 A -> #4 Cu, 200 A -> 2/0 Cu), by name. Single-phase 120/240 V dwelling only; adjustments and the neutral are separate. The AHJ governs.";
  const svc = makeNumber("Service or main-feeder rating (A)", "scs-a", { step: "any", min: "0" });
  const mat = makeSelect("Conductor material", "scs-mat", [
    { value: "copper", label: "Copper" },
    { value: "aluminum", label: "Aluminum" },
  ]);
  inputRegion.appendChild(svc.wrap);
  inputRegion.appendChild(mat.wrap);
  attachExampleButton(inputRegion, () => { svc.input.value = "200"; mat.select.value = "copper"; update(); });
  const oReq = makeOutputLine(outputRegion, "Required ampacity (83%)", "scs-out-req");
  const oSize = makeOutputLine(outputRegion, "Service-entrance conductor", "scs-out-size");
  const oNote = makeOutputLine(outputRegion, "Note", "scs-out-note");
  const update = debounce(() => {
    const r = computeServiceConductorSizing({ service_A: Number(svc.input.value) || 0, material: mat.select.value }); stepsFor(outputRegion, inputRegion, ["service_A", "material"], r);
    if (r.error) { oReq.textContent = r.error; oSize.textContent = "-"; oNote.textContent = "-"; return; }
    oReq.textContent = fmt(r.A_req, 1) + " A";
    oSize.textContent = r.size + " (" + fmt(r.size_ampacity_A, 0) + " A at 75 degC)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  svc.input.addEventListener("input", update);
  mat.select.addEventListener("change", update);
}
SERVICE_RENDERERS["service-conductor-sizing"] = renderServiceConductorSizing;

// ===================== spec-v957: insulation-resistance PI / DAR (megger test) =====================
// dims: in { ir_30s_mohm: M L^2 T^-3 I^-2, ir_1min_mohm: M L^2 T^-3 I^-2, ir_10min_mohm: M L^2 T^-3 I^-2 } out: { polarization_index: dimensionless, dar: dimensionless }
export function computeInsulationResistancePi({ ir_30s_mohm = 800, ir_1min_mohm = 1040, ir_10min_mohm = 4160 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(ir_30s_mohm > 0)) return { error: "30-second insulation resistance must be positive (Mohm)." };
  if (!(ir_1min_mohm > 0)) return { error: "1-minute insulation resistance must be positive (Mohm)." };
  if (!(ir_10min_mohm > 0)) return { error: "10-minute insulation resistance must be positive (Mohm)." };
  // DAR = IR(60s)/IR(30s); PI = IR(10min)/IR(1min). 1 minute = 60 seconds, so ir_1min IS the 60-second reading.
  const dar = ir_1min_mohm / ir_30s_mohm;
  const polarization_index = ir_10min_mohm / ir_1min_mohm;
  // Band edges carry slack so a ratio sitting on an edge (8.3 then 11.62 Mohm is DAR 1.4) takes the upper band.
  const below = (v, edge) => v < edge - 1e-9 * edge;
  const piVerdict = below(polarization_index, 1) ? "dangerous (investigate)" : below(polarization_index, 2) ? "questionable" : below(polarization_index, 4) ? "good" : "excellent";
  const darVerdict = below(dar, 1) ? "poor (investigate)" : below(dar, 1.25) ? "questionable" : below(dar, 1.4) ? "acceptable" : "good";
  if (![dar, polarization_index].every(Number.isFinite)) return { error: "PI / DAR math is not a finite value." };
  return {
    polarization_index,
    dar,
    pi_verdict: piVerdict,
    dar_verdict: darVerdict,
    note: "The polarization index (PI) and dielectric absorption ratio (DAR) from a timed insulation-resistance (megger) test -- the ratios that reveal whether a motor, generator, or transformer winding is clean and dry or wet and contaminated. Good insulation keeps absorbing charge, so its measured resistance keeps RISING over the test; wet or dirty insulation stops rising or falls. DAR = IR at 60 s / IR at 30 s (a 1-minute test), and PI = IR at 10 minutes / IR at 1 minute (note the 1-minute and 60-second readings are the same). By IEEE 43, PI below 1 is dangerous and 1-2 questionable, 2-4 good, above 4 excellent; DAR below 1.25 is marginal and 1.4+ is good. An 800 -> 1,040 -> 4,160 Mohm test gives DAR 1.30 and PI 4.0. IMPORTANT: this is a trend/screen, not a pass/fail -- always temperature-correct the readings to a common base (about halving IR per 10 C rise) before comparing to history, and on modern high-resistance epoxy windings (IR above ~5,000 Mohm at 1 minute) PI loses meaning per IEEE 43 and the absolute IR and the trend govern. The machine's baseline trend, the OEM's acceptance criteria, and the test standard (IEEE 43 / 95) govern the verdict.",
  };
}

export const insulationResistancePiExample = { inputs: { ir_30s_mohm: 800, ir_1min_mohm: 1040, ir_10min_mohm: 4160 } };

function _v957renderInsulationResistancePi(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: insulation-resistance polarization index (PI) and dielectric absorption ratio (DAR), by name (IEEE 43). DAR = IR(60s)/IR(30s); PI = IR(10min)/IR(1min). PI < 1 dangerous, 1-2 questionable, 2-4 good, > 4 excellent; DAR < 1.25 marginal, 1.4+ good. Temperature-correct to a common base; on very-high-IR epoxy windings PI loses meaning. The baseline trend and OEM criteria govern.";
  const t30 = makeNumber("IR at 30 seconds (Mohm)", "irp-30", { step: "any", min: "0" });
  const t60 = makeNumber("IR at 1 minute / 60 s (Mohm)", "irp-60", { step: "any", min: "0" });
  const t600 = makeNumber("IR at 10 minutes (Mohm)", "irp-600", { step: "any", min: "0" });
  for (const f of [t30, t60, t600]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { t30.input.value = "800"; t60.input.value = "1040"; t600.input.value = "4160"; update(); });
  const oPi = makeOutputLine(outputRegion, "Polarization index (PI)", "irp-out-pi");
  const oDar = makeOutputLine(outputRegion, "Dielectric absorption ratio (DAR)", "irp-out-dar");
  const update = debounce(() => {
    const r = computeInsulationResistancePi({
      // A CLEARED field is a missing reading, not the worked example's (which built a PI on a phantom 4,160 Mohm).
      ir_30s_mohm: t30.input.value === "" ? NaN : Number(t30.input.value), ir_1min_mohm: t60.input.value === "" ? NaN : Number(t60.input.value),
      ir_10min_mohm: t600.input.value === "" ? NaN : Number(t600.input.value),
    }); stepsFor(outputRegion, inputRegion, ["ir_30s_mohm", "ir_1min_mohm", "ir_10min_mohm"], r);
    if (r.error) { oPi.textContent = r.error; oDar.textContent = "-"; return; }
    oPi.textContent = fmt(r.polarization_index, 2) + " -- " + r.pi_verdict;
    oDar.textContent = fmt(r.dar, 2) + " -- " + r.dar_verdict;
  }, DEBOUNCE_MS);
  for (const f of [t30, t60, t600]) f.input.addEventListener("input", update);
}
SERVICE_RENDERERS["insulation-resistance-pi"] = _v957renderInsulationResistancePi;
