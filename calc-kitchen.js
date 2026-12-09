// Group O: Kitchen and Food Service (utilities 222-226).
// See spec-v4.md section 2.6.

import { aFig,
  DEBOUNCE_MS, debounce, makeNumber, makeSelect,
  makeOutputLine, attachExampleButton, fmt, makeRowField, makeText,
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


// --- 222: Recipe Scaling ---
//
// Scales each ingredient row by target / original yield.

// Compact renderer factory, copied verbatim from calc-masonry.js (same
// ui-fields imports) per the new-module convention; only the inner render
// function's name differs, so the schema-coverage gates read it unchanged.
function _simpleRenderer(spec) {
  const _kiRender = function (inputRegion, outputRegion, citationEl) {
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

  _kiRender.schema = {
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
  return _kiRender;
}


// One large egg, about 50 g (USDA). Until 2026-10-03 the per-egg weight sat in the per-CUP table, so
// a cup of whole egg converted to 50 g instead of about 243.
const EGG_G = 50;

export const INGREDIENT_DENSITIES_G_PER_CUP = {
  flour_ap: 125,
  sugar_granulated: 200,
  sugar_brown_packed: 213,
  butter: 227,
  milk: 244,
  water: 237,
  oil: 218,
  egg_whole: 243, // grams per CUP of beaten whole egg (USDA); one large egg is EGG_G below
  honey: 340,
  rice_dry: 185,
  oats: 90,
};

// dims: in { rows: dimensionless, original_yield: dimensionless, target_yield: dimensionless }
//        out: { factor: dimensionless, rows: dimensionless }
// (Yields are dimensionless serving counts; rows is an array of caller-typed
// ingredient records. Per spec-v14 §7.1 the array input is conservatively
// dimensionless.)
export function computeRecipeScale({ rows = [], original_yield = 0, target_yield = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!Array.isArray(rows) || rows.length === 0) return { error: "Provide at least one ingredient row." };
  if (!(original_yield > 0)) return { error: "Original yield must be positive." };
  if (!(target_yield > 0)) return { error: "Target yield must be positive." };
  const factor = target_yield / original_yield;
  const out = [];
  for (const r of rows) {
    const qty = Number(r.quantity) || 0;
    if (qty < 0) return { error: "Quantity must be non-negative." };
    const scaled_qty = qty * factor;
    let alt_qty = null;
    let alt_unit = null;
    if (r.unit === "egg" && Math.abs(scaled_qty - Math.round(scaled_qty)) > 0.1) {
      alt_qty = scaled_qty * EGG_G;
      alt_unit = "g";
    } else if (r.unit === "cup" && r.ingredient && INGREDIENT_DENSITIES_G_PER_CUP[r.ingredient]) {
      const density = INGREDIENT_DENSITIES_G_PER_CUP[r.ingredient];
      alt_qty = scaled_qty * density;
      alt_unit = "g";
    }
    out.push({ ingredient: r.ingredient, quantity: scaled_qty, unit: r.unit, alt_quantity: alt_qty, alt_unit });
  }
  return { factor, rows: out };
}

export const recipeScaleExample = {
  inputs: {
    rows: [
      { ingredient: "flour_ap", quantity: 2, unit: "cup" },
      { ingredient: "sugar_granulated", quantity: 1, unit: "cup" },
      { ingredient: "egg_whole", quantity: 2, unit: "egg" },
      { ingredient: "butter", quantity: 0.5, unit: "cup" },
    ],
    original_yield: 12,
    target_yield: 30,
  },
};

// --- 223: Yield Percentage and Edible Portion ---

// dims: in { ap_weight: M, trim_weight: M, cooking_loss_pct: dimensionless, ap_cost_per_lb: dimensionless }
//        out: { yield_pct: dimensionless, ep_weight: M, after_trim_weight: M, ep_cost_per_lb: dimensionless }
// (AP / trim weights carry mass dimension; cost-per-lb is treated as
// dimensionless per the spec-v14 §7.1 convention for monetary quantities.)
export function computeYieldEP({ ap_weight = 0, trim_weight = 0, cooking_loss_pct = 0, ap_cost_per_lb = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Unit / range guard added 2026-09-26 after printed-example probing.
  if ([arguments[0]?.cooking_loss_pct].some((v) => Number(v) > 0 && Number(v) < 1)) return { error: "Enter the cooking loss as a percent (15 for 15%), not a fraction." }; if (Number(arguments[0]?.ap_cost_per_lb) < 0) return { error: "The AP cost cannot be negative." };
  if (!(ap_weight > 0)) return { error: "AP weight must be positive." };
  if (!(trim_weight >= 0)) return { error: "Trim weight must be non-negative." };
  if (trim_weight > ap_weight) return { error: "Trim weight cannot exceed AP weight." };
  if (!(cooking_loss_pct >= 0 && cooking_loss_pct < 100)) return { error: "Cooking loss must be 0-100%." };
  const after_trim = ap_weight - trim_weight;
  const ep_weight = after_trim * (1 - cooking_loss_pct / 100);
  const yield_pct = (ep_weight / ap_weight) * 100;
  const ep_cost_per_lb = ap_cost_per_lb > 0 && yield_pct > 0
    ? ap_cost_per_lb / (yield_pct / 100)
    : null;
  return { yield_pct, ep_weight, after_trim_weight: after_trim, ep_cost_per_lb };
}

export const yieldEPExample = { inputs: { ap_weight: 10, trim_weight: 1.5, cooking_loss_pct: 15, ap_cost_per_lb: 8 } };

// --- 224: Food Safety Cooling Curve ---

const COOLING_BASE_MIN = {
  // base minutes from 135 F to 70 F per container/medium combo
  "full_pan_4in": { thin_liquid: 90, thick_liquid: 110, dense_solid: 130 },
  "half_pan_2in": { thin_liquid: 50, thick_liquid: 60, dense_solid: 70 },
  "ice_bath":     { thin_liquid: 15, thick_liquid: 25, dense_solid: 40 },
  "blast_chiller":{ thin_liquid: 12, thick_liquid: 18, dense_solid: 30 },
};

// dims: in { start_F: T, ambient_F: T, container: dimensionless, product_type: dimensionless }
//        out: { phase1_minutes: T, phase2_minutes: T, phase1_pass: dimensionless, phase2_pass: dimensionless }
// (Temperatures and elapsed minutes both surface as `T` per the spec-v14
// §7.1 base-token set; the lint does not distinguish thermodynamic
// temperature from time.)
export function computeCoolingCurve({ start_F = 135, ambient_F = 70, container = "full_pan_4in", product_type = "thick_liquid" }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null; 0 F is a real reading, so a blank cannot stand in for it.
  if ([start_F, ambient_F].some((x) => x === null || x === "")) return { error: "Enter the starting and ambient temperatures (F)." };
  // The ambient adjustment stops growing at 100 F, so a hotter room used to pass anyway.
  if (Number(ambient_F) > 100) return { error: "Cooling in a space above 100 F is outside this model and is not creditable; move the product to refrigeration, an ice bath or a blast chiller." };
  const tbl = COOLING_BASE_MIN[container];
  if (!tbl) return { error: "Unknown container." };
  const base = tbl[product_type];
  if (!Number.isFinite(base)) return { error: "Unknown product type." };
  if (!(start_F > 70)) return { error: "Starting temperature must exceed 70 F." };
  // Adjust for ambient: warmer ambient lengthens, cooler shortens, capped.
  const ambient_factor = 1 + Math.max(-0.3, Math.min(0.6, (ambient_F - 70) / 50));
  const phase1_min = base * ambient_factor;
  const phase2_min = phase1_min * 1.6; // 70 F -> 41 F is roughly 1.6x phase 1
  const phase1_pass = phase1_min <= 120;
  // Food Code 3-501.14(A)(2): 135 F to 41 F "within a total of 6 hours", so the second stage has
  // whatever the first left, and cannot pass once the first has failed. (Until 2026-09-24 this was a
  // fixed 4 hours checked on its own.)
  const phase2_pass = phase1_pass && phase1_min + phase2_min <= 360;
  return { phase1_minutes: phase1_min, phase2_minutes: phase2_min, phase1_pass, phase2_pass };
}

export const coolingCurveExample = { inputs: { start_F: 135, ambient_F: 70, container: "full_pan_4in", product_type: "thick_liquid" } };

// --- 225: Plate Cost and Menu Pricing ---

// dims: in { ingredients: dimensionless, target_food_cost_pct: dimensionless }
//        out: { plate_cost: dimensionless, suggested_price: dimensionless, contribution_margin: dimensionless, sanity_flag: dimensionless }
// (Monetary quantities are dimensionless per spec-v14 §7.1; ingredients
// is a caller-typed array, conservatively dimensionless.)
export function computePlateCost({ ingredients = [], target_food_cost_pct = 30 }) {
  if (!Array.isArray(ingredients) || ingredients.length === 0) return { error: "Provide at least one ingredient." };
  if (!(target_food_cost_pct > 0 && target_food_cost_pct <= 100)) return { error: "Target food cost must be 1-100%." };
  let plate_cost = 0;
  for (const i of ingredients) {
    const lbs = Number(i.lbs) || 0;
    const cost_per_lb = Number(i.cost_per_lb) || 0;
    if (lbs < 0 || cost_per_lb < 0) return { error: "Lbs and cost must be non-negative." };
    plate_cost += lbs * cost_per_lb;
  }
  const suggested_price = plate_cost / (target_food_cost_pct / 100);
  const contribution_margin = suggested_price - plate_cost;
  let sanity_flag = "ok";
  if (suggested_price < 5) sanity_flag = "below typical menu range";
  else if (suggested_price > 100) sanity_flag = "above typical menu range";
  return { plate_cost, suggested_price, contribution_margin, sanity_flag };
}

export const plateCostExample = {
  inputs: {
    ingredients: [
      { name: "ribeye 8oz", lbs: 0.5, cost_per_lb: 16 },
      { name: "potato",     lbs: 0.4, cost_per_lb: 1.20 },
      { name: "veg side",   lbs: 0.25, cost_per_lb: 3 },
    ],
    target_food_cost_pct: 30,
  },
};

// --- 226: Steam Table and Pan Conversion ---

export const PAN_CAPACITIES_QT = {
  // pan_size: { depth_in: capacity_qt }
  full:        { 2.5: 8.5,  4: 13.5, 6: 21 },
  two_thirds:  { 2.5: 5.5,  4: 9,    6: 14 },
  half:        { 2.5: 4,    4: 6.5,  6: 10 },
  third:       { 2.5: 2.5,  4: 4,    6: 6.5 },
  quarter:     { 2.5: 1.75, 4: 2.75, 6: 4.5 },
  sixth:       { 2.5: 1.25, 4: 2,    6: 3.25 },
  ninth:       { 2.5: 0.75, 4: 1.25, 6: 2 },
};

// dims: in { target_qt: L^3, target_servings: dimensionless, portion_oz: L^3, pan_size: dimensionless, pan_depth_in: L }
//        out: { total_qt: L^3, capacity_qt: L^3, pans_needed: dimensionless, servings_per_pan: dimensionless, cooling_warning: dimensionless }
// (`portion_oz` here is fluid ounces -- a volume -- so the dimension is
// L^3 to match the quart inputs/outputs that consume it.)
export function computePanConversion({ target_qt = 0, target_servings = 0, portion_oz = 0, pan_size = "full", pan_depth_in = 4 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const sizeRow = PAN_CAPACITIES_QT[pan_size];
  if (!sizeRow) return { error: "Unknown pan size." };
  const cap = sizeRow[pan_depth_in];
  if (!Number.isFinite(cap)) return { error: "Unknown pan depth for this size." };
  let total_qt = target_qt;
  if (target_qt <= 0 && target_servings > 0 && portion_oz > 0) {
    total_qt = (target_servings * portion_oz) / 32; // 32 oz per quart
  }
  if (!(total_qt > 0)) return { error: "Provide target volume or servings + portion." };
  const pans_needed = Math.ceil(total_qt / cap - 1e-9);
  const servings_per_pan = portion_oz > 0 ? Math.floor((cap * 32) / portion_oz + 1e-9) : null;
  const cooling_warning = pan_depth_in >= 4 ? "Warning: pan depth >= 4 in slows cooling. Verify with utility 224." : null;
  return { total_qt, capacity_qt: cap, pans_needed, servings_per_pan, cooling_warning };
}

export const panConversionExample = { inputs: { target_qt: 0, target_servings: 120, portion_oz: 6, pan_size: "full", pan_depth_in: 4 } };

// --- Renderers ---

function _r(spec) {
  const _rlRender = function (inputRegion, outputRegion, citationEl) {
    citationEl.textContent = spec.citation;
    attachExampleButton(inputRegion, () => fillExample(spec.example));
    const fields = {};
    for (const f of spec.fields) {
      let field;
      if (f.kind === "select") field = makeSelect(f.label, f.id || f.key, f.options);
      else if (f.kind === "text") field = makeText(f.label, f.id || f.key, f.attrs || {});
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
        else if (f.kind === "text") params[f.key] = fields[f.key].input.value;
        // A field marked `required` passes null when blank, so the compute can
        // tell a cleared temperature from a typed 0.
        else params[f.key] = f.required && fields[f.key].input.value === "" ? null : fields[f.key].input.value === "" ? undefined : Number(fields[f.key].input.value);
      }
      const r = spec.compute(params); stepsFor(outputRegion, inputRegion, spec.fields, r, params);
      if (r.error) { for (const k of Object.keys(outs)) outs[k].textContent = "-"; outs[spec.outputs[0].key].textContent = r.error; return; }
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

function renderRecipeScale(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Notice: Bakers' percentages and yeast / leavening do not scale linearly. Verify critical ratios. Citation: USDA FoodData Central reference weights, public domain.";
  attachExampleButton(inputRegion, () => fillExample(recipeScaleExample.inputs));
  const list = document.createElement("div"); inputRegion.appendChild(list);
  const rows = [];
  for (let i = 0; i < 6; i++) {
    const wrap = document.createElement("div"); wrap.className = "field";
    const ing = document.createElement("select");
    ing.setAttribute("aria-label", "Ingredient " + (i + 1)); ing.id = "rs-i" + i + "-ing";
    const noneOpt = document.createElement("option"); noneOpt.value = ""; noneOpt.textContent = "(none)";
    ing.appendChild(noneOpt);
    for (const k of Object.keys(INGREDIENT_DENSITIES_G_PER_CUP)) {
      const o = document.createElement("option"); o.value = k; o.textContent = k.replace(/_/g, " "); ing.appendChild(o);
    }
    const qtyF = makeRowField("Ingredient " + (i + 1) + " quantity", "rs-i" + i + "-qty", { step: "any", min: "0" });
    const qty = qtyF.input;
    const unit = document.createElement("select");
    unit.setAttribute("aria-label", "Unit for ingredient " + (i + 1)); unit.id = "rs-i" + i + "-unit";
    for (const u of ["cup", "tbsp", "tsp", "egg", "g", "oz", "ml"]) {
      const o = document.createElement("option"); o.value = u; o.textContent = u; unit.appendChild(o);
    }
    wrap.appendChild(ing); wrap.appendChild(qtyF.wrap); wrap.appendChild(unit);
    list.appendChild(wrap);
    [ing, qty, unit].forEach((el) => el.addEventListener("input", update));
    rows.push({ ing, qty, unit });
  }
  const orig = makeNumber("Original yield", "rs-orig", { step: "any", min: "0" });
  const targ = makeNumber("Target yield", "rs-targ", { step: "any", min: "0" });
  for (const f of [orig, targ]) inputRegion.appendChild(f.wrap);
  const oF = makeOutputLine(outputRegion, "Scale factor", "rs-out-f");
  const oR = makeOutputLine(outputRegion, "Scaled rows", "rs-out-r");
  function fillExample(v) {
    for (let i = 0; i < rows.length; i++) {
      const r = v.rows[i];
      if (r) { rows[i].ing.value = r.ingredient; rows[i].qty.value = r.quantity; rows[i].unit.value = r.unit; }
    }
    orig.input.value = v.original_yield; targ.input.value = v.target_yield;
    update();
  }
  function update() {
    const inputRows = rows.map((r) => ({ ingredient: r.ing.value, quantity: Number(r.qty.value) || 0, unit: r.unit.value })).filter((r) => r.quantity > 0);
    if (inputRows.length === 0) { oF.textContent = "-"; oR.textContent = "-"; return; }
    const r = computeRecipeScale({ rows: inputRows, original_yield: Number(orig.input.value) || 0, target_yield: Number(targ.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["rows", "original_yield", "target_yield"], r);
    if (r.error) { oF.textContent = r.error; oR.textContent = "-"; return; }
    oF.textContent = fmt(r.factor, 3);
    oR.textContent = r.rows.map((row) => {
      let s = (row.ingredient || "?") + ": " + fmt(row.quantity, 3) + " " + row.unit;
      if (row.alt_quantity !== null) s += " (~" + fmt(row.alt_quantity, 1) + " " + row.alt_unit + ")";
      return s;
    }).join("; ");
  }
  // Until 2026-10-08 the original and target yields had no listener: the scale factor
  // only refreshed when an ingredient row changed.
  for (const el of [orig.input, targ.input]) el.addEventListener("input", update);
}

const renderYieldEP = _r({
  citation: "Citation: Public food-service operations practice. Yield % = (EP / AP) * 100. EP cost per lb = AP cost / yield %.",
  example: yieldEPExample.inputs,
  fields: [
    { key: "ap_weight",          label: "AP weight (lb)", kind: "number" , attrs: { min: "0" } },
    { key: "trim_weight",        label: "Trim loss (lb)", kind: "number" , attrs: { min: "0" } },
    { key: "cooking_loss_pct",   label: "Cooking loss %", kind: "number" , attrs: { min: "0" } },
    { key: "ap_cost_per_lb",     label: "AP cost ($/lb)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "y", id: "ye-out-y", label: "Yield %",            value: (r) => fmt(r.yield_pct, 1) + " %" },
    { key: "e", id: "ye-out-e", label: "EP weight",          value: (r) => fmt(r.ep_weight, 2) + " lb" },
    { key: "c", id: "ye-out-c", label: "EP cost / lb",       value: (r) => r.ep_cost_per_lb === null ? "-" : "$" + fmt(r.ep_cost_per_lb, 2) },
  ],
  compute: computeYieldEP,
 attrs: { min: "0" } });

const renderCoolingCurve = _r({
  citation: "Notice: This is a planning aid. The thermometer on the food governs. Citation: per FDA Food Code 2026 §3-501.14(A), unchanged from 2022 (135 F to 70 F within 2 hr, and 135 F to 41 F within a total of 6 hr). Local health code adopts and may modify. Free at fda.gov/food/retail-food-protection/fda-food-code.",
  example: coolingCurveExample.inputs,
  fields: [
    { key: "start_F",      label: "Starting temp (F; confirms food is hot; cooling time shown is the FDA 135-to-70-to-41 window, not measured from this temp)", kind: "number", default: 165, required: true },
    { key: "ambient_F",    label: "Ambient temp (°F)", kind: "number", default: 70, required: true },
    { key: "container",    label: "Container", kind: "select", options: Object.keys(COOLING_BASE_MIN).map((k) => ({ value: k, label: k.replace(/_/g, " ") })) },
    { key: "product_type", label: "Product type", kind: "select", options: [{ value: "thin_liquid", label: "Thin liquid" }, { value: "thick_liquid", label: "Thick liquid" }, { value: "dense_solid", label: "Dense solid" }] },
  ],
  outputs: [
    { key: "p1", id: "cc-out-p1", label: "Phase 1 (135->70 F)", value: (r) => fmt(r.phase1_minutes, 0) + " min - " + (r.phase1_pass ? "PASS (<=120)" : "FAIL (>120)") },
    { key: "p2", id: "cc-out-p2", label: "Phase 2 (70->41 F)",  value: (r) => fmt(r.phase2_minutes, 0) + " min - " + (r.phase2_pass ? "PASS (total <=360)" : "FAIL (total >360 or phase 1 failed)") },
  ],
  compute: computeCoolingCurve,
});

function renderPlateCost(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Public restaurant operations practice. Suggested menu price = plate cost / target food-cost %.";
  attachExampleButton(inputRegion, () => fillExample(plateCostExample.inputs));
  const list = document.createElement("div"); inputRegion.appendChild(list);
  const rows = [];
  for (let i = 0; i < 6; i++) {
    const wrap = document.createElement("div"); wrap.className = "field";
    const ing = "Ingredient " + (i + 1) + " ";
    const nF = makeRowField(ing + "name", "pc-i" + i + "-n", { type: "text", inputmode: "text" });
    const lbsF = makeRowField(ing + "weight (lb)", "pc-i" + i + "-lb", { step: "any", min: "0" });
    const cF = makeRowField(ing + "cost ($/lb)", "pc-i" + i + "-c", { step: "any", min: "0" });
    const n = nF.input, lbs = lbsF.input, c = cF.input;
    for (const f of [nF, lbsF, cF]) wrap.appendChild(f.wrap);
    list.appendChild(wrap);
    [n, lbs, c].forEach((el) => el.addEventListener("input", update));
    rows.push({ n, lbs, c });
  }
  const fc = makeNumber("Target food cost (%)", "pc-fc", { step: "any", min: "1", max: "100", value: "30" });
  fc.input.value = "30";
  inputRegion.appendChild(fc.wrap);
  const oP = makeOutputLine(outputRegion, "Plate cost", "pc-out-p");
  const oS = makeOutputLine(outputRegion, "Suggested price", "pc-out-s");
  const oM = makeOutputLine(outputRegion, "Contribution margin", "pc-out-m");
  const oF = makeOutputLine(outputRegion, "Sanity", "pc-out-f");
  function fillExample(v) {
    for (let i = 0; i < rows.length; i++) {
      const ig = v.ingredients[i];
      if (ig) { rows[i].n.value = ig.name; rows[i].lbs.value = ig.lbs; rows[i].c.value = ig.cost_per_lb; }
    }
    fc.input.value = v.target_food_cost_pct;
    update();
  }
  function update() {
    const ingredients = rows.map((r) => ({ name: r.n.value, lbs: Number(r.lbs.value) || 0, cost_per_lb: Number(r.c.value) || 0 })).filter((i) => i.lbs > 0);
    if (ingredients.length === 0) { for (const o of [oP, oS, oM, oF]) o.textContent = "-"; return; }
    const r = computePlateCost({ ingredients, target_food_cost_pct: fc.input.value === "" ? 30 : Number(fc.input.value) }); stepsFor(outputRegion, inputRegion, ["ingredients", "target_food_cost_pct"], r);
    if (r.error) { oP.textContent = r.error; for (const o of [oS, oM, oF]) o.textContent = "-"; return; }
    oP.textContent = "$" + fmt(r.plate_cost, 2);
    oS.textContent = "$" + fmt(r.suggested_price, 2);
    oM.textContent = "$" + fmt(r.contribution_margin, 2);
    oF.textContent = r.sanity_flag;
  }
  // Until 2026-10-08 the target food cost had no listener.
  fc.input.addEventListener("input", update);
}

const renderPanConversion = _r({
  citation: "Citation: NSF / public food-service standards generally. Pan capacities from manufacturer published specs.",
  example: panConversionExample.inputs,
  fields: [
    { key: "target_qt",       label: "Target volume (qt, optional)", kind: "number" },
    { key: "target_servings", label: "Target servings", kind: "number" , attrs: { min: "0" } },
    { key: "portion_oz",      label: "Portion (oz)", kind: "number" , attrs: { min: "0" } },
    { key: "pan_size",        label: "Pan size", kind: "select", options: Object.keys(PAN_CAPACITIES_QT).map((k) => ({ value: k, label: k.replace(/_/g, " ") })) },
    { key: "pan_depth_in",    label: "Depth (in)", kind: "select", options: [{ value: "2.5", label: "2.5\"" }, { value: "4", label: "4\"" }, { value: "6", label: "6\"" }] },
  ],
  outputs: [
    { key: "v", id: "pn-out-v", label: "Total volume",     value: (r) => fmt(r.total_qt, 2) + " qt" },
    { key: "c", id: "pn-out-c", label: "Pan capacity",     value: (r) => fmt(r.capacity_qt, 2) + " qt" },
    { key: "n", id: "pn-out-n", label: "Pans needed",      value: (r) => String(r.pans_needed) },
    { key: "s", id: "pn-out-s", label: "Servings per pan", value: (r) => r.servings_per_pan === null ? "-" : String(r.servings_per_pan) },
    { key: "w", id: "pn-out-w", label: "Cooling warning",  value: (r) => r.cooling_warning || "ok" },
  ],
  compute: (params) => computePanConversion({
    ...params,
    pan_depth_in: params.pan_depth_in == null || params.pan_depth_in === "" ? 4 : Number(params.pan_depth_in),
  }),
});

// =====================================================================
// v9 §H.6: Sous-vide pasteurization time (FDA Food Code Table 3-2)
// =====================================================================
//
// Simplified-screening tile. The bundled food-safety values are taken
// from the FDA Food Code 3-401.11(B)(2) Table 3-2 roast holding times (6.5-log Salmonella)
// reduction and from public sous-vide engineering references
// (Baldwin "Practical Guide to Sous Vide Cooking", an open work).
// The v10 §B.3 limitation banner above the inputs makes clear that
// this is a SCREEN and the local food-safety authority + a qualified
// processing authority govern any commercial-kitchen use.
//
// Math:
//
//   Come-up time uses the one-term slab solution at the centerline. The
//   center temperature ratio (T_bath - T_center) / (T_bath - T_initial)
//   reaches 0.005 at a Fourier number Fo that depends on the film at the bag
//   (Bi = h L / k; Fo = 2.245 only for an ideal surface, about 4.2 at 1 in):
//
//     come_up_seconds = Fo * L_m^2 / alpha
//
//   Hold time at bath = food center temperature, by linear interpolation
//   between the Table 3-2 rows. Bath temperature
//   below the lowest break point flags the tile as unsafe; above the
//   highest, hold time falls below 1 min (the calculator does not
//   recommend operating that hot; texture suffers).
//
//   Total = come_up + hold (with the limitation banner above and the
//   "field thermometer is the verdict" warning on every result).

// Thermal diffusivity (m^2/s) for typical food categories. Public
// engineering reference values; the user can override via the
// "category" select (custom alpha not exposed in this batch).
export const SOUS_VIDE_DIFFUSIVITY = {
  poultry: { alpha: 1.40e-7, label: "Poultry (chicken / turkey)" },
  pork:    { alpha: 1.40e-7, label: "Pork" },
  beef:    { alpha: 1.30e-7, label: "Beef / lamb" },
  fish:    { alpha: 1.45e-7, label: "Fish / seafood" },
  egg:     { alpha: 1.40e-7, label: "Egg (in-shell or yolk)" },
};

// FDA Food Code 3-401.11(B)(2) Table 3-2, whole meat roasts: the holding time
// at each internal temperature, in minutes (the seconds rows converted). Linear
// interpolation between rows; below 130 F the tile reports unsafe. Until
// 2026-09-19 this table matched the Food Code only at 131 F and ran about half
// its times elsewhere (140 F: 6 min where the code requires 12). Table 3-2
// covers whole meat roasts only; the tile says so for poultry, fish and egg.
const SOUS_VIDE_HOLD_TABLE_F = [
  [130, 112], [131, 89], [133, 56], [135, 36], [136, 28], [138, 18],
  [140, 12], [142, 8], [144, 5], [145, 4],
  [147, 134 / 60], [149, 85 / 60], [151, 54 / 60], [153, 34 / 60], [155, 22 / 60], [157, 14 / 60], [158, 0],
];

function _interpolateHoldMinutes(T_F) {
  if (T_F < SOUS_VIDE_HOLD_TABLE_F[0][0]) return null;
  const top = SOUS_VIDE_HOLD_TABLE_F[SOUS_VIDE_HOLD_TABLE_F.length - 1];
  if (T_F >= top[0]) return top[1];
  for (let i = 0; i < SOUS_VIDE_HOLD_TABLE_F.length - 1; i++) {
    const [t1, h1] = SOUS_VIDE_HOLD_TABLE_F[i];
    const [t2, h2] = SOUS_VIDE_HOLD_TABLE_F[i + 1];
    if (T_F >= t1 && T_F <= t2) {
      const frac = (T_F - t1) / (t2 - t1);
      return h1 + frac * (h2 - h1);
    }
  }
  return null;
}

// dims: in { category: dimensionless, thickness_in: L, bath_temperature_F: T, initial_temperature_F: T }
//        out: { come_up_minutes: T, hold_minutes: T, total_minutes: T, diffusivity_m2_per_s: L^2 T^-1, warnings: dimensionless, bath_temperature_F: T }
// (Heisler-slab come-up uses alpha [L^2 T^-1] * time [T] = L^2 (slab
// half-thickness squared), so the come-up and hold both surface as `T`.)
export function computeSousVidePasteurization({
  category = "beef",
  thickness_in = 0,
  bath_temperature_F = 0,
  initial_temperature_F = 38,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const cat = SOUS_VIDE_DIFFUSIVITY[category];
  if (!cat) return { error: "Unknown food category. Use poultry / pork / beef / fish / egg." };
  const thickness = Number(thickness_in) || 0;
  const T_bath = Number(bath_temperature_F);
  const T_init = Number(initial_temperature_F);
  if (!(thickness > 0)) return { error: "Thickness must be positive (in)." };
  if (!Number.isFinite(T_bath) || T_bath < 100) return { error: "Bath temperature must be a number >= 100 F." };
  if (!Number.isFinite(T_init)) return { error: "Initial temperature must be a number." };
  if (T_init >= T_bath) return { error: "Initial temperature must be below bath temperature." };
  // A frozen piece has to thaw first, and the latent heat is not in this model.
  if (T_init < 32) return { error: "A frozen start is outside this model (the latent heat of thawing is not counted); thaw under refrigeration first, or use a validated cook-from-frozen table." };

  // Slab half-thickness in meters. 1 in = 0.0254 m. The slab model
  // treats heating from both sides (typical sous-vide bag in water),
  // so the relevant half-thickness is thickness / 2.
  const L_m = (thickness * 0.0254) / 2;
  // One-term slab solution at the centerline (surface held at bath
  // temperature, Bi -> infinity, the best case): theta = (4/pi) exp(-(pi/2)^2 Fo).
  // A 99.5% approach (theta = 0.005) needs Fo = ln((4/pi)/0.005)/(pi/2)^2 = 2.245.
  // Until 2026-09-19 this took Fo = 0.4, where the center has closed only half
  // the gap (theta = 0.47): the come-up was 5.6x short, on the unsafe side.
  // That best case is NOT a water bath: the film at the bag is finite (about 95 W/m2K in a stirred
  // bath against a meat conductivity near 0.48 W/mK), so the surface lags and the come-up is
  // longer. With Biot = h L / k, the first eigenvalue solves zeta tan(zeta) = Bi and
  // theta = C1 exp(-zeta^2 Fo), C1 = 4 sin(zeta) / (2 zeta + sin(2 zeta)). For a 1 in piece that
  // is Fo = 4.2, not 2.245: until 2026-10-11 the come-up read about 1.9 times short (46 min where
  // the finite-film answer, and Baldwin's slab table, are near 75 to 85).
  const biot = 95 * L_m / 0.48;
  let zLo = 1e-6, zHi = Math.PI / 2 - 1e-9;
  for (let i = 0; i < 80; i++) { const zm = (zLo + zHi) / 2; if (zm * Math.tan(zm) < biot) zLo = zm; else zHi = zm; }
  const zeta = (zLo + zHi) / 2;
  const c1 = 4 * Math.sin(zeta) / (2 * zeta + Math.sin(2 * zeta));
  const Fo_995 = Math.log(c1 / 0.005) / (zeta * zeta);
  const come_up_seconds = (Fo_995 * L_m * L_m) / cat.alpha;
  const come_up_minutes = come_up_seconds / 60;

  const hold_minutes = _interpolateHoldMinutes(T_bath);
  if (hold_minutes === null) {
    return {
      error: "Bath temperature " + T_bath + " F is below the FDA Food Code Table 3-2 minimum (130 F). Pasteurization is not achievable at this temperature within reasonable time.",
    };
  }
  const total_minutes = come_up_minutes + hold_minutes;

  const warnings = [
    "Field thermometer at the geometric center of the thickest piece is the verdict; this is a planning estimate only.",
    "FDA Food Code 3-401.11(B)(2) Table 3-2 holding times, which the Food Code sets for WHOLE MEAT ROASTS (beef, pork, lamb). Other pathogens and products may require different times.",
  ];
  if (category === "poultry" || category === "fish" || category === "egg") warnings.push("The Food Code's Table 3-2 is written for whole meat roasts; for " + cat.label + " use a validated time-temperature (e.g. USDA-FSIS lethality tables) or the Food Code's own temperature for that food, not this roast table.");
  if (thickness > 4) warnings.push("Thickness above 4 in is outside the one-term slab approximation; come-up time may be longer than estimated.");
  if (T_bath >= 147) warnings.push("Bath temperature " + T_bath + " F is at the short end of Table 3-2 (seconds of hold at 147 F and above); texture suffers above 145 F for most cuts.");

  return {
    come_up_minutes,
    hold_minutes,
    total_minutes,
    bath_temperature_F: T_bath,
    category,
    category_label: cat.label,
    diffusivity_m2_per_s: cat.alpha,
    warnings,
  };
}

export const sousVidePasteurizationExample = {
  // 1-inch chicken breast in a 140 F bath, refrigerated initial 38 F.
  // L = 0.5 in = 0.0127 m -> Bi = 95 x 0.0127 / 0.48 = 2.51, zeta = 1.142, Fo = 4.19 (99.5% approach)
  //   t = 4.19 * 1.6129e-4 / 1.4e-7 = 4824 s = 80.4 min come-up
  // Hold at 140 F = 12 min (Table 3-2). Total ~92 min.
  inputs: { category: "poultry", thickness_in: 1.0, bath_temperature_F: 140, initial_temperature_F: 38 },
};

import { renderLimitationBanner as _v9sv_banner, getLimitationCopy as _v9sv_copy } from "./limitation-banner.js";

function renderSousVidePasteurization(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per FDA Food Code 3-401.11(B)(2) Table 3-2 holding times (whole meat roasts). Come-up time from the one-term slab solution at the centerline for a 99.5% approach with a finite film at the bag (h = 95 W/m2K, k = 0.48 W/mK; Fo about 4.2 at 1 in). Bundled food-thermal-diffusivity values per public engineering references (Baldwin Practical Guide to Sous Vide Cooking). Local food-safety authority and a qualified processing authority govern commercial-kitchen use. Free at fda.gov/food/retail-food-protection/fda-food-code.";
  _v9sv_banner(inputRegion, _v9sv_copy("sous-vide-pasteurization"));

  const c = makeSelect("Food category", "sv-c",
    Object.keys(SOUS_VIDE_DIFFUSIVITY).map((k) => ({ value: k, label: SOUS_VIDE_DIFFUSIVITY[k].label, selected: k === "poultry" })),
  );
  const th = makeNumber("Thickness (in; full slab, not half)", "sv-th", { step: "any", min: "0" });
  const tb = makeNumber("Bath temperature (°F)", "sv-tb", { step: "any", min: "100" });
  const ti = makeNumber("Initial food temperature (F; must be below bath; come-up time assumes a refrigerated start)", "sv-ti", { step: "any", value: "38" });
  ti.input.value = "38";
  for (const f of [c, th, tb, ti]) inputRegion.appendChild(f.wrap);

  attachExampleButton(inputRegion, () => {
    c.select.value = "poultry"; th.input.value = "1.0"; tb.input.value = "140"; ti.input.value = "38"; update();
  });

  const oCU = makeOutputLine(outputRegion, "Come-up time (min)", "sv-out-cu");
  const oH = makeOutputLine(outputRegion, "Hold time at bath temp (min)", "sv-out-h");
  const oT = makeOutputLine(outputRegion, "Total time (min)", "sv-out-t");
  const oW = makeOutputLine(outputRegion, "Notes", "sv-out-w");

  function readNum(input) {
    if (input.value === "") return null;
    const n = Number(input.value);
    return Number.isFinite(n) ? n : null;
  }
  const update = debounce(() => {
    const r = computeSousVidePasteurization({
      category: c.select.value,
      thickness_in: readNum(th.input),
      bath_temperature_F: readNum(tb.input),
      initial_temperature_F: readNum(ti.input),
    }); stepsFor(outputRegion, inputRegion, ["category", "thickness_in", "bath_temperature_F", "initial_temperature_F"], r);
    if (r.error) {
      oCU.textContent = r.error; oH.textContent = ""; oT.textContent = ""; oW.textContent = "";
      return;
    }
    oCU.textContent = fmt(r.come_up_minutes, 1) + " min";
    oH.textContent = fmt(r.hold_minutes, 1) + " min";
    oT.textContent = fmt(r.total_minutes, 1) + " min";
    oW.textContent = r.warnings.join(" ");
  }, DEBOUNCE_MS);
  for (const f of [c.select, th.input, tb.input, ti.input]) f.addEventListener("input", update);
}

export const KITCHEN_RENDERERS = {
  "recipe-scale":   renderRecipeScale,
  "yield-ep":       renderYieldEP,
  "cooling-curve":  renderCoolingCurve,
  "plate-cost":     renderPlateCost,
  "pan-conversion": renderPanConversion,
  // v9
  "sous-vide-pasteurization": renderSousVidePasteurization,
};

// ===========================================================================
// spec-v20 Phase O - brine / cure concentration (v18/v21 tile contract).
// ===========================================================================

// --- v20 O.1: Brine / cure concentration (`brine-cure`) ---
// brine% = salt/(salt+water)*100; equilibrium salt% = salt/(meat+water)*100;
// equilibrium ingoing nitrite ppm = cure*0.0625*1e6/meat (green meat weight), checked against the
// product's limit: 9 CFR 424.21(c) chopped 156 / dry cure 625; 424.22(b) bacon 120 immersion, 200 dry;
// brine nitrite ppm = cure*0.0625*1e6/(salt+water+cure); salt-to-add = target%*total/100 - salt.
// dims: in { mode: dimensionless, water_g: M, salt_g: M, meat_g: M, cure_g: M, target_pct: dimensionless, product: dimensionless } out: { concentration_pct: dimensionless, nitrite_ppm: dimensionless, product: dimensionless, nitrite_limit_ppm: dimensionless }
export function computeBrineCure({ mode = "brine", water_g = 0, salt_g = 0, meat_g = 0, cure_g = 0, target_pct = 0, product = "chopped" } = {}) {
  if (mode !== "brine" && mode !== "equilibrium") return { error: "Mode must be brine or equilibrium." };
  // The nitrite limit of an equilibrium cure is on the meat; with cure entered and no meat the check read "no cure".
  if (mode === "equilibrium" && Number(cure_g) > 0 && !(Number(meat_g) > 0)) return { error: "Enter the meat weight: the nitrite limit of an equilibrium cure is figured on the green weight of the meat." };
  const water = Number(water_g) || 0;
  const salt = Number(salt_g) || 0;
  const meat = Number(meat_g) || 0;
  const cure = Number(cure_g) || 0;
  const target = Number(target_pct) || 0;
  if (water < 0 || salt < 0 || meat < 0 || cure < 0 || !Number.isFinite(water) || !Number.isFinite(salt) || !Number.isFinite(meat) || !Number.isFinite(cure)) return { error: "Weights must be non-negative finite numbers (g)." };
  const NITRITE_FRACTION = 0.0625; // Prague Powder #1 is 6.25% sodium nitrite
  // Ingoing sodium nitrite maxima on the green weight, by product. 424.21(c): 1/4 oz per 100 lb
  // chopped product (156 ppm), 1 oz per 100 lb dry cure (625 ppm); 424.22(b): bacon 120 ppm
  // pumped / massaged / immersion cured, 200 ppm dry cured. (Until 2026-09-24 every equilibrium
  // cure was held to 156 and credited to 424.22, which passed bacon at up to 155 ppm.)
  // chopped is 1/4 oz per 100 lb exactly (156.25 ppm; FSIS rounds it to 156).
  const FSIS_INGOING_MAX_PPM = { chopped: 156.25, dry_cure: 625, bacon_immersion: 120, bacon_dry: 200 };
  if (!(product in FSIS_INGOING_MAX_PPM)) return { error: "Product must be chopped, dry_cure, bacon_immersion or bacon_dry." };
  const FSIS_PICKLE_MAX_PPM = 2400; // 424.21(c): 2 lb sodium nitrite per 100 gal of pickle
  let concentration, total;
  if (mode === "equilibrium") {
    total = meat + water + salt + cure;
    if (!(meat + water > 0)) return { error: "Enter meat (and any water) weight for an equilibrium cure." };
    concentration = salt / (meat + water) * 100;
  } else {
    total = salt + water + cure;
    if (!(salt + water > 0)) return { error: "Enter salt and water weight for a brine." };
    concentration = salt / (salt + water) * 100;
  }
  // Ingoing nitrite ppm. For an equilibrium cure the regulated basis is the GREEN WEIGHT OF THE
  // MEAT (9 CFR 424.21(c) / 424.22(b)): all the nitrite ends up in the meat, so 2.5 g Cure #1 / 1 kg meat = 156 ppm.
  // (Dividing by the whole batch weight -- meat + water + salt + cure -- understated it and could clear
  // the 156 ppm limit when the meat basis is at/over it.) For a brine, ppm is the nitrite concentration
  // in the pickle (its own total), which the meat then takes up at an uptake the operator controls.
  const nitriteBasis = mode === "equilibrium" ? meat : total;
  const nitritePpm = nitriteBasis > 0 && cure > 0 ? cure * NITRITE_FRACTION * 1e6 / nitriteBasis : 0;
  // The two modes report DIFFERENT quantities against DIFFERENT limits. Equilibrium ppm is
  // ingoing nitrite on the green weight of the meat, capped by product (424.21(c) / 424.22(b)). Brine ppm is
  // the concentration of the pickle itself, which 424.21(c) caps at 2 lb sodium nitrite per
  // 100 gal -- about 2,400 ppm -- and the meat's ingoing figure then follows the pump level.
  const limit_ppm = mode === "equilibrium" ? FSIS_INGOING_MAX_PPM[product] : FSIS_PICKLE_MAX_PPM;
  // A maximum is reached, not exceeded, at the limit, and 120 ppm is the level pumped bacon is
  // required to carry. Until 2026-10-03 ">=" flagged a cure exactly at each limit.
  const over_max = nitritePpm > limit_ppm + 1e-9 * limit_ppm;
  // Salt to reach the target BY THE SAME DEFINITION the concentration above uses: a brine is
  // salt / (salt + water), so salt = t water / (1 - t); an equilibrium cure is salt / (meat + water).
  // Until 2026-10-11 this was target x (everything in the tub) - salt, which for a 10% brine on
  // 1,000 g of water said 100 g (a 9.1% brine) where 111 g is needed.
  const tFrac = target / 100;
  const saltNeeded = mode === "equilibrium" ? tFrac * (meat + water) : (tFrac < 1 ? tFrac * water / (1 - tFrac) : NaN);
  const saltToAdd = target > 0 ? Math.max(0, saltNeeded - salt) : null;
  return {
    concentration_pct: Number.isFinite(concentration) ? concentration : null,
    nitrite_ppm: Number.isFinite(nitritePpm) ? nitritePpm : null,
    nitrite_over_max: over_max,
    nitrite_limit_ppm: limit_ppm,
    product,
    salt_to_add_g: saltToAdd != null && Number.isFinite(saltToAdd) ? saltToAdd : null,
    note: (over_max ? (mode === "equilibrium" ? "Ingoing nitrite is at or above the " + limit_ppm + " ppm maximum for this product on the green weight of the meat - reduce cure (confirm the current FSIS limit). " : "This pickle is at or above the strength 9 CFR 424.21(c) permits, 2 lb sodium nitrite per 100 gal (about 2,400 ppm) - reduce cure (confirm the current FSIS limit). ") : "")
      + (mode === "brine" ? "The ppm shown is the concentration of the PICKLE, not the ingoing nitrite in the meat: the meat takes up nitrite at the pump or immersion uptake the operator controls, and 424.21(c) limits an immersion pickle to 2 lb sodium nitrite per 100 gal rather than to a meat-basis figure. " : "")
      + "Salt % by weight (not by volume). Equilibrium cure assumes full absorption (real uptake varies). Prague Powder #1 is 6.25% sodium nitrite.",
  };
}
export const brineCureExample = { inputs: { mode: "equilibrium", water_g: 0, salt_g: 25, meat_g: 1000, cure_g: 2.5, target_pct: 0 } };

function renderBrineCure(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: First-principles mass-fraction chemistry. Prague Powder #1 is 6.25% sodium nitrite. Ingoing nitrite limits: 9 CFR 424.21(c), 156 ppm for chopped product and 625 ppm for a dry cure; 9 CFR 424.22(b), bacon 120 ppm pumped or immersion cured and 200 ppm dry cured; an immersion pickle 2 lb per 100 gal. The user confirms the current FSIS limit. Free at fsis.usda.gov and ecfr.gov.";
  const mode = makeSelect("Mode", "bc-mode", [{ value: "brine", label: "Brine by volume", selected: true }, { value: "equilibrium", label: "Equilibrium cure by weight" }]);
  const meat = makeNumber("Meat weight (g, equilibrium)", "bc-meat", { step: "any", min: "0" });
  const water = makeNumber("Water weight (g)", "bc-water", { step: "any", min: "0" });
  const salt = makeNumber("Salt added (g)", "bc-salt", { step: "any", min: "0", value: "25" }); salt.input.value = "25";
  const cure = makeNumber("Cure #1 (g, 6.25% nitrite, optional)", "bc-cure", { step: "any", min: "0" });
  const target = makeNumber("Target salt % (optional)", "bc-target", { step: "any", min: "0" });
  const prod = makeSelect("Product (sets the equilibrium nitrite limit)", "bc-prod", [
    { value: "chopped", label: "Chopped / ground (156 ppm)", selected: true }, { value: "dry_cure", label: "Whole muscle, dry cure (625 ppm)" },
    { value: "bacon_immersion", label: "Bacon, pumped or immersion (120 ppm)" }, { value: "bacon_dry", label: "Bacon, dry cured (200 ppm)" },
  ]);
  for (const f of [mode, meat, water, salt, cure, target, prod]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { mode.select.value = "equilibrium"; meat.input.value = "1000"; water.input.value = ""; salt.input.value = "25"; cure.input.value = "2.5"; target.input.value = ""; update(); });
  const oConc = makeOutputLine(outputRegion, "Concentration", "bc-out-conc");
  const oNitrite = makeOutputLine(outputRegion, "Nitrite (ingoing / pickle)", "bc-out-nit");
  const oNote = makeOutputLine(outputRegion, "Note", "bc-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeBrineCure({ mode: mode.select.value, water_g: readNum(water.input), salt_g: readNum(salt.input), meat_g: readNum(meat.input), cure_g: readNum(cure.input), target_pct: readNum(target.input), product: prod.select.value }); stepsFor(outputRegion, inputRegion, ["mode", "water_g", "salt_g", "meat_g", "cure_g", "target_pct", "product"], r);
    if (r.error) { oConc.textContent = r.error; oNitrite.textContent = ""; oNote.textContent = ""; return; }
    oConc.textContent = fmt(r.concentration_pct, 2) + "% salt" + (r.salt_to_add_g != null ? " (add " + fmt(r.salt_to_add_g, 1) + " g for target)" : "");
    oNitrite.textContent = r.nitrite_ppm > 0 ? fmt(r.nitrite_ppm, 0) + " ppm nitrite" + (r.nitrite_over_max ? " (AT/OVER MAX)" : "") : "No cure entered";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [mode.select, meat.input, water.input, salt.input, cure.input, target.input, prod.select]) f.addEventListener("input", update);
}
KITCHEN_RENDERERS["brine-cure"] = renderBrineCure;

// =====================================================================
// spec-v50 O - bakers-percentage (Baker's Percentage / Dough Hydration)
// The bakery / pizzeria formulation method: flour is 100%, every other
// ingredient is its weight as a percent of total flour, and hydration is
// water as a percent of flour. From flour weight + percentages, compute
// each ingredient weight, total dough weight, and per-piece weight. This
// is the method recipe-scale explicitly does NOT do (its renderer warns
// "bakers' percentages do not scale linearly"). First-principles arithmetic.
// =====================================================================

// dims: in { flour_g: M, hydration_pct: dimensionless, salt_pct: dimensionless, yeast_pct: dimensionless, other_pct: dimensionless, pieces: dimensionless } out: { water_g: M, salt_g: M, yeast_g: M, total_dough_g: M, total_pct: dimensionless, hydration_pct: dimensionless, pieces: dimensionless, flour_g: M, other_g: M, per_piece_g: M, total_dough_oz: M, water_oz: M }
export function computeBakersPercentage({ flour_g = 0, hydration_pct = 0, salt_pct = 0, yeast_pct = 0, other_pct = 0, pieces = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A count of things is whole: fractional entries passed silently until 2026-11-15.
  if (pieces != null && pieces !== "" && !Number.isInteger(Number(pieces))) return { error: "Number of pieces must be a whole number." };
  const flour = Number(flour_g) || 0;
  if (!(flour > 0)) return { error: "Flour weight must be positive (g)." };
  const hyd = Number(hydration_pct) || 0, salt = Number(salt_pct) || 0, yeast = Number(yeast_pct) || 0, other = Number(other_pct) || 0;
  for (const [k, v] of [["Hydration", hyd], ["Salt", salt], ["Yeast / leaven", yeast], ["Other", other]]) {
    if (v < 0) return { error: k + " percent cannot be negative." };
  }
  const G_PER_OZ = 28.349523125;
  const water_g = flour * hyd / 100;
  const salt_g = flour * salt / 100;
  const yeast_g = flour * yeast / 100;
  const other_g = flour * other / 100;
  const total_dough_g = flour + water_g + salt_g + yeast_g + other_g;
  const total_pct = 100 + hyd + salt + yeast + other;
  const n = Math.round(Number(pieces) || 0);
  const per_piece_g = n >= 1 ? total_dough_g / n : null;
  const notes = [];
  notes.push("Baker's percentage: flour is 100%, every ingredient is its weight as a percent of total flour, and hydration is water as a percent of flour. Ingredient weight = flour x percent / 100; total dough = the sum.");
  notes.push("Yeast / leaven amount and ferment time depend on the leaven type, temperature, and schedule (instant yeast around 0.5-1%, more for a quick rise, less for a long cold ferment); salt is typically about 2% of flour. Verify against your formula.");
  return {
    flour_g: flour, hydration_pct: hyd,
    water_g, salt_g, yeast_g, other_g,
    water_oz: water_g / G_PER_OZ,
    total_dough_g, total_dough_oz: total_dough_g / G_PER_OZ,
    total_pct, pieces: n >= 1 ? n : null, per_piece_g,
    notes,
  };
}
export const bakersPercentageExample = { inputs: { flour_g: 1000, hydration_pct: 65, salt_pct: 2, yeast_pct: 1, other_pct: 0, pieces: 4 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function renderBakersPercentage(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Baker's percentage (baker's math) - flour = 100%, each ingredient is its weight as a percent of flour, hydration = water / flour - the standard bakery / pizzeria formulation method; first-principles arithmetic, public domain. Yeast amount and ferment time are leaven / temperature / schedule specific.";
  const flour = makeNumber("Total flour (g, = 100%)", "bp-flour", { step: "any", min: "0" });
  const hyd = makeNumber("Hydration (water, % of flour)", "bp-hyd", { step: "any", min: "0" });
  const salt = makeNumber("Salt (% of flour)", "bp-salt", { step: "any", min: "0" });
  const yeast = makeNumber("Yeast / leaven (% of flour)", "bp-yeast", { step: "any", min: "0" });
  const other = makeNumber("Other (oil, sugar, etc., % of flour)", "bp-other", { step: "any", min: "0" });
  const pieces = makeNumber("Number of pieces (optional)", "bp-pieces", { step: "1", min: "0" });
  for (const f of [flour, hyd, salt, yeast, other, pieces]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { flour.input.value = "1000"; hyd.input.value = "65"; salt.input.value = "2"; yeast.input.value = "1"; other.input.value = ""; pieces.input.value = "4"; update(); });
  const oIng = makeOutputLine(outputRegion, "Ingredient weights", "bp-out-ing");
  const oTotal = makeOutputLine(outputRegion, "Total dough", "bp-out-total");
  const oPiece = makeOutputLine(outputRegion, "Per piece", "bp-out-piece");
  const oNote = makeOutputLine(outputRegion, "Notes", "bp-out-note");
  const update = debounce(() => {
    const r = computeBakersPercentage({ flour_g: Number(flour.input.value) || 0, hydration_pct: Number(hyd.input.value) || 0, salt_pct: Number(salt.input.value) || 0, yeast_pct: Number(yeast.input.value) || 0, other_pct: Number(other.input.value) || 0, pieces: Number(pieces.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["flour_g", "hydration_pct", "salt_pct", "yeast_pct", "other_pct", "pieces"], r);
    if (r.error) { oIng.textContent = r.error; oTotal.textContent = "-"; oPiece.textContent = "-"; oNote.textContent = ""; return; }
    let ing = "flour " + fmt(r.flour_g, 1) + " g, water " + fmt(r.water_g, 1) + " g, salt " + fmt(r.salt_g, 1) + " g, yeast " + fmt(r.yeast_g, 1) + " g";
    if (r.other_g > 0) ing += ", other " + fmt(r.other_g, 1) + " g";
    oIng.textContent = ing;
    oTotal.textContent = fmt(r.total_dough_g, 1) + " g (" + fmt(r.total_dough_oz, 2) + " oz), total formula " + fmt(r.total_pct, 1) + "%";
    oPiece.textContent = r.per_piece_g === null ? "(enter a piece count)" : fmt(r.per_piece_g, 1) + " g per piece x " + r.pieces;
    oNote.textContent = r.notes.join(" ");
  }, DEBOUNCE_MS);
  for (const f of [flour.input, hyd.input, salt.input, yeast.input, other.input, pieces.input]) f.addEventListener("input", update);
}
KITCHEN_RENDERERS["bakers-percentage"] = renderBakersPercentage;

// =====================================================================
// spec-v90 O - food-service cost control: food-cost-percentage,
// prime-cost, pour-cost. The numbers an operator runs after service off
// the inventory sheet and the bar to find out whether the plates make
// money. Standard restaurant-accounting identities (COGS = beginning +
// purchases - ending; prime = COGS + labor) and the US fluid-ounce
// (29.5735295625 mL). GOVERNANCE.general (business arithmetic, not food safety).
// =====================================================================

// dims: in { beginning_inventory: dimensionless, purchases: dimensionless, ending_inventory: dimensionless, food_sales: dimensionless, theoretical_cost_pct: dimensionless, employee_meals: dimensionless } out: { cogs: dimensionless, food_cost_pct: dimensionless, variance_dollars: dimensionless, variance_pts: dimensionless }
// (Dollar amounts are dimensionless money per spec-v14; percent is dimensionless.)
export function computeFoodCostPercentage({ beginning_inventory = 0, purchases = 0, ending_inventory = 0, food_sales = 0, theoretical_cost_pct = 0, employee_meals = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(beginning_inventory) + Number(purchases) - Number(ending_inventory) - Number(employee_meals) < 0) return { error: "Ending inventory and employee meals exceed what was on hand: the cost of goods is negative, which means a miscount." };
  if (beginning_inventory < 0 || purchases < 0 || ending_inventory < 0 || theoretical_cost_pct < 0 || employee_meals < 0) return { error: "Dollar and percent inputs must be non-negative." };
  if (!(food_sales > 0)) return { error: "Food sales must be positive." };
  // Cost of food consumed = beginning + purchases - ending; cost of food SOLD then deducts food that left
  // without a sale -- employee meals and transfers out (Dopson & Hayes, Food and Beverage Cost Control, Ch. 5).
  // Until 2026-09-25 there was no deduction, so staff meals inflated the food-cost percentage.
  const cogs = beginning_inventory + purchases - ending_inventory - employee_meals;
  const food_cost_pct = cogs / food_sales * 100;
  const variance_pts = theoretical_cost_pct > 0 ? food_cost_pct - theoretical_cost_pct : null;
  const variance_dollars = theoretical_cost_pct > 0 ? (food_cost_pct - theoretical_cost_pct) / 100 * food_sales : null;
  return {
    cogs, food_cost_pct,
    variance_pts: variance_pts != null && Number.isFinite(variance_pts) ? variance_pts : null,
    variance_dollars: variance_dollars != null && Number.isFinite(variance_dollars) ? variance_dollars : null,
    note: "Actual food cost from the inventory count - the gap a per-plate recipe cost (plate-cost) cannot see: waste, theft, over-portioning, spoilage, vendor price creep. Full-service food cost often runs 28-35% of food sales; your target is your own. Count and value inventory the same way every period. A variance over about 1-2 points is worth a walk through the walk-in.",
  };
}
export const foodCostPercentageExample = { inputs: { beginning_inventory: 12000, purchases: 30000, ending_inventory: 10000, food_sales: 120000, theoretical_cost_pct: 30 } };
const renderFoodCostPercentage = _r({
  citation: "Citation: Standard restaurant-accounting identity: cost of food consumed = beginning inventory + purchases - ending inventory; cost of food sold = consumed - employee meals and transfers out (Dopson & Hayes, Food and Beverage Cost Control, Ch. 5). Food cost % = cost of food sold / food sales.",
  example: foodCostPercentageExample.inputs,
  fields: [
    { key: "beginning_inventory", label: "Beginning inventory ($)", kind: "number" , attrs: { min: "0" } },
    { key: "purchases", label: "Purchases ($)", kind: "number" , attrs: { min: "0" } },
    { key: "ending_inventory", label: "Ending inventory ($)", kind: "number" , attrs: { min: "0" } },
    { key: "food_sales", label: "Food sales ($)", kind: "number" , attrs: { min: "0" } },
    { key: "theoretical_cost_pct", label: "Theoretical food cost (%, optional)", kind: "number" , attrs: { min: "0" } },
    { key: "employee_meals", label: "Less employee meals / transfers out ($, optional)", kind: "number" },
  ],
  outputs: [
    { key: "c", id: "fcp-out-c", label: "Cost of food sold", value: (r) => "$" + fmt(r.cogs, 2) },
    { key: "p", id: "fcp-out-p", label: "Food cost", value: (r) => fmt(r.food_cost_pct, 2) + "%" },
    { key: "v", id: "fcp-out-v", label: "Variance", value: (r) => r.variance_pts === null ? "-" : fmt(r.variance_pts, 2) + " pts" },
    { key: "d", id: "fcp-out-d", label: "Variance ($)", value: (r) => r.variance_dollars === null ? "-" : "$" + fmt(r.variance_dollars, 2) },
    { key: "n", id: "fcp-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeFoodCostPercentage,
 attrs: { min: "0" } });
KITCHEN_RENDERERS["food-cost-percentage"] = renderFoodCostPercentage;

// dims: in { food_cost: dimensionless, beverage_cost: dimensionless, labor_cost: dimensionless, total_sales: dimensionless } out: { prime_cost: dimensionless, prime_cost_pct: dimensionless, cogs_pct: dimensionless, labor_pct: dimensionless, cogs_total: dimensionless }
export function computePrimeCost({ food_cost = 0, beverage_cost = 0, labor_cost = 0, total_sales = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  food_cost = Number(food_cost); beverage_cost = Number(beverage_cost); labor_cost = Number(labor_cost);
  if (food_cost < 0 || beverage_cost < 0 || labor_cost < 0) return { error: "Cost inputs must be non-negative." };
  if (!(total_sales > 0)) return { error: "Total sales must be positive." };
  const cogs_total = food_cost + beverage_cost;
  const prime_cost = cogs_total + labor_cost;
  return {
    cogs_total, prime_cost,
    prime_cost_pct: prime_cost / total_sales * 100,
    labor_pct: labor_cost / total_sales * 100,
    cogs_pct: cogs_total / total_sales * 100,
    note: "Prime cost (COGS plus labor) is the cost you control - rent, utilities, and the other fixed costs come out of what is left. The rule of thumb keeps prime at or below about 60% of sales full-service (nearer 55% limited-service); much above 65% leaves little for profit. Labor here is all-in (wages, payroll taxes, benefits). Track it weekly - by month-end the labor is already spent.",
  };
}
export const primeCostExample = { inputs: { food_cost: 32000, beverage_cost: 8000, labor_cost: 42000, total_sales: 140000 } };
const renderPrimeCost = _r({
  citation: "Citation: Standard restaurant P&L prime-cost definition prime cost = COGS + total labor (NRA / restaurant-accounting practice, by name). Percents are of total sales.",
  example: primeCostExample.inputs,
  fields: [
    { key: "food_cost", label: "Food COGS ($)", kind: "number" , attrs: { min: "0" } },
    { key: "beverage_cost", label: "Beverage COGS ($)", kind: "number" , attrs: { min: "0" } },
    { key: "labor_cost", label: "Total labor ($, all-in)", kind: "number" , attrs: { min: "0" } },
    { key: "total_sales", label: "Total sales ($)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "c", id: "pcst-out-c", label: "Total COGS", value: (r) => "$" + fmt(r.cogs_total, 2) },
    { key: "p", id: "pcst-out-p", label: "Prime cost", value: (r) => "$" + fmt(r.prime_cost, 2) + " (" + fmt(r.prime_cost_pct, 2) + "%)" },
    { key: "l", id: "pcst-out-l", label: "Labor", value: (r) => fmt(r.labor_pct, 2) + "%" },
    { key: "g", id: "pcst-out-g", label: "COGS", value: (r) => fmt(r.cogs_pct, 2) + "%" },
    { key: "n", id: "pcst-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computePrimeCost,
 attrs: { min: "0" } });
KITCHEN_RENDERERS["prime-cost"] = renderPrimeCost;

// dims: in { bottle_cost: dimensionless, bottle_size_ml: L^3, pour_size_oz: L^3, target_pour_cost_pct: dimensionless, other_cost_per_drink: dimensionless } out: { pours_per_bottle: dimensionless, suggested_price: dimensionless, cost_per_pour: dimensionless, drink_cost: dimensionless }
export function computePourCost({ bottle_cost = 0, bottle_size_ml = 0, pour_size_oz = 0, target_pour_cost_pct = 0, other_cost_per_drink = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Unit / range guard added 2026-09-26 after printed-example probing.
  if (Number(arguments[0]?.target_pour_cost_pct) > 0 && (Number(arguments[0]?.target_pour_cost_pct) < 1 || Number(arguments[0]?.target_pour_cost_pct) >= 100)) return { error: "Enter the target pour cost as a percent between 1 and 100 (18 for 18%)." }; if (Number(arguments[0]?.pour_size_oz) > 10) return { error: "Enter the pour in fluid ounces (1.5), not milliliters." }; if (Number(arguments[0]?.bottle_size_ml) > 0 && Number(arguments[0]?.bottle_size_ml) < 50) return { error: "Enter the bottle size in milliliters (750), not liters." };
  other_cost_per_drink = Number(other_cost_per_drink);
  if (other_cost_per_drink < 0) return { error: "Per-drink add must be non-negative." };
  if (!(bottle_cost > 0)) return { error: "Bottle cost must be positive." };
  if (!(bottle_size_ml > 0)) return { error: "Bottle size must be positive." };
  if (!(pour_size_oz > 0)) return { error: "Pour size must be positive." };
  if (!(target_pour_cost_pct > 0)) return { error: "Target pour cost must be positive." };
  const ML_PER_OZ = 29.5735295625; // US fluid ounce, exact by definition
  const pours_per_bottle = bottle_size_ml / (pour_size_oz * ML_PER_OZ);
  const cost_per_pour = bottle_cost / pours_per_bottle;
  const drink_cost = cost_per_pour + other_cost_per_drink;
  const suggested_price = drink_cost / (target_pour_cost_pct / 100);
  return {
    pours_per_bottle, cost_per_pour, drink_cost, suggested_price,
    note: "Pour cost is the drink's cost over its price; spirits typically run 18-24% (beer and wine higher). A free-pour bartender easily gives away a half-ounce on a 1.5-oz spec, which quietly wrecks the pour cost - a jigger or measured pourer pays for itself. The bottle size is the usable volume; fold mixers, garnish, ice, and spillage into the optional per-drink add; round the suggested price to a sensible menu number.",
  };
}
export const pourCostExample = { inputs: { bottle_cost: 24, bottle_size_ml: 750, pour_size_oz: 1.5, target_pour_cost_pct: 20, other_cost_per_drink: 0.25 } };
const renderPourCost = _r({
  citation: "Citation: First-principles bar cost control. Pours per bottle = bottle size / (pour x 29.5735295625 mL/oz); suggested price = drink cost / target pour cost.",
  example: pourCostExample.inputs,
  fields: [
    { key: "bottle_cost", label: "Bottle cost ($)", kind: "number" , attrs: { min: "0" } },
    { key: "bottle_size_ml", label: "Bottle size (mL)", kind: "number" , attrs: { min: "0" } },
    { key: "pour_size_oz", label: "House pour (oz)", kind: "number" , attrs: { min: "0" } },
    { key: "target_pour_cost_pct", label: "Target pour cost (%)", kind: "number" , attrs: { min: "0" } },
    { key: "other_cost_per_drink", label: "Garnish / mixer ($/drink, optional)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "b", id: "pour-out-b", label: "Pours per bottle", value: (r) => fmt(r.pours_per_bottle, 2) },
    { key: "c", id: "pour-out-c", label: "Cost per pour", value: (r) => "$" + fmt(r.cost_per_pour, 2) },
    { key: "d", id: "pour-out-d", label: "Drink cost", value: (r) => "$" + fmt(r.drink_cost, 2) },
    { key: "s", id: "pour-out-s", label: "Suggested price", value: (r) => "$" + fmt(r.suggested_price, 2) },
    { key: "n", id: "pour-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computePourCost,
 attrs: { min: "0" } });
KITCHEN_RENDERERS["pour-cost"] = renderPourCost;

// --- spec-v537 O: Menu engineering matrix (`menu-engineering`) ---
// Kasavana-Smith: quadrant from contribution-margin dollars vs average, popularity share vs (1/item_count)x0.70.
// dims: in { units_sold: dimensionless, menu_price: dimensionless, food_cost: dimensionless, total_units: dimensionless, item_count: dimensionless, average_margin: dimensionless } out: { contribution_margin: dimensionless, popularity_share: dimensionless, popularity_threshold: dimensionless }
export function computeMenuEngineering({ units_sold = 0, menu_price = 0, food_cost = 0, total_units = 0, item_count = 0, average_margin = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A count of things is whole: fractional entries passed silently until 2026-11-15.
  if (item_count != null && item_count !== "" && !Number.isInteger(Number(item_count))) return { error: "Number of menu items must be a whole number." };
  const units = Number(units_sold) || 0;
  const price = Number(menu_price) || 0;
  const fcost = Number(food_cost) || 0;
  const total = Number(total_units) || 0;
  const items = Number(item_count) || 0;
  const avg = Number(average_margin) || 0;
  if (!(total > 0)) return { error: "Total units sold must be positive." };
  if (!(items > 0)) return { error: "Item count must be positive." };
  if (units < 0) return { error: "Units sold must be non-negative." };
  if (fcost < 0) return { error: "Food cost must be non-negative." };
  if (price < fcost) return { error: "Menu price cannot be below the food cost (negative margin)." };
  const contribution_margin = price - fcost;
  const popularity_share = units / total;
  const popularity_threshold = (1 / items) * 0.70;
  const high_margin = contribution_margin >= avg;
  const high_pop = popularity_share >= popularity_threshold;
  const quadrant = high_margin && high_pop ? "Star"
    : !high_margin && high_pop ? "Plowhorse"
    : high_margin && !high_pop ? "Puzzle" : "Dog";
  const action = { Star: "Promote and protect the recipe.", Plowhorse: "Popular but thin - gently reprice or re-portion.", Puzzle: "Profitable but slow - reposition, rename, or feature it.", Dog: "Low margin and low sales - consider cutting or reworking." }[quadrant];
  return {
    contribution_margin, popularity_share, popularity_threshold, high_margin, high_pop, quadrant, action,
    note: "The margin axis is contribution-margin dollars, not food-cost percent - a low-food-cost item can still be a Dog if it earns few dollars. Popularity is judged against the menu-average share times the 0.70 rule. The classification needs the full sales mix, not a single dish. The operator's cost and pricing data govern.",
  };
}
export const menuEngineeringExample = { inputs: { units_sold: 200, menu_price: 12, food_cost: 4, total_units: 1000, item_count: 10, average_margin: 6 } };
const renderMenuEngineering = _r({
  citation: "Citation: Kasavana & Smith menu-engineering model, by name. contribution_margin = price - food_cost; popularity_share = units_sold / total_units; popularity_threshold = (1 / item_count) x 0.70; quadrant from margin vs average and popularity vs threshold. The margin axis is contribution-margin dollars, not food-cost percent. Needs the full sales mix; the operator's data govern.",
  example: menuEngineeringExample.inputs,
  fields: [
    { key: "units_sold", label: "This item's units sold", kind: "number" , attrs: { min: "0" } },
    { key: "menu_price", label: "Menu price ($)", kind: "number" , attrs: { min: "0" } },
    { key: "food_cost", label: "Plate food cost ($)", kind: "number" , attrs: { min: "0" } },
    { key: "total_units", label: "Total units sold (all items)", kind: "number" , attrs: { min: "0" } },
    { key: "item_count", label: "Number of menu items", kind: "number" , attrs: { min: "0" } },
    { key: "average_margin", label: "Menu average contribution margin ($)", kind: "number" },
  ],
  outputs: [
    { key: "q", id: "menu-out-q", label: "Quadrant", value: (r) => r.quadrant + " - " + r.action },
    { key: "m", id: "menu-out-m", label: "Contribution margin", value: (r) => "$" + fmt(r.contribution_margin, 2) + (r.high_margin ? " (high)" : " (low)") },
    { key: "p", id: "menu-out-p", label: "Popularity share", value: (r) => fmt(r.popularity_share * 100, 1) + "% vs " + fmt(r.popularity_threshold * 100, 1) + "% threshold" + (r.high_pop ? " (high)" : " (low)") },
    { key: "n", id: "menu-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeMenuEngineering,
 attrs: { min: "0" } });
KITCHEN_RENDERERS["menu-engineering"] = renderMenuEngineering;

// --- spec-v538 O: 3-compartment sink sanitizer dilution (`kitchen-sanitizer-ppm`) ---
// oz_per_gal = 128 x target_ppm / (active_pct x 10000). FDA Food Code 4-501.114 bands.
// Contact times are FDA Food Code 4-703.11(C) (2022; unchanged in 2026). Until 2026-09-24 chlorine
// read "at least 7 seconds at 100 ppm"; 7 seconds is (C)(2)'s allowance for a
// 50 ppm solution in warm water only, and at 100 ppm (C)(1) requires 10.
const SANITIZER_BANDS = {
  chlorine: { lo: 50, hi: 100, label: "chlorine", contact: "at least 10 seconds (Food Code 4-703.11(C)(1)); 7 seconds only for a 50 ppm solution at pH 10 or less and 100 F or warmer, or pH 8 or less and 75 F or warmer" },
  quat: { lo: 150, hi: 400, label: "quaternary ammonium", contact: "at least 30 seconds (Food Code 4-703.11(C)(3)), or longer if the EPA-registered label says so" },
  iodine: { lo: 12.5, hi: 25, label: "iodine", contact: "at least 30 seconds (Food Code 4-703.11(C)(3))" },
};
// dims: in { sanitizer_type: dimensionless, active_pct: dimensionless, target_ppm: dimensionless, batch_gallons: L^3 } out: { oz_per_gal: dimensionless, total_oz: L^3, band_hi: dimensionless, band_lo: dimensionless }
export function computeKitchenSanitizerPpm({ sanitizer_type = "chlorine", active_pct = 0, target_ppm = 0, batch_gallons = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const active = Number(active_pct) || 0;
  const ppm = Number(target_ppm) || 0;
  const gal = Number(batch_gallons) || 0;
  const band = SANITIZER_BANDS[sanitizer_type];
  if (!band) return { error: "Sanitizer type must be chlorine, quat, or iodine." };
  if (!(active > 0)) return { error: "Active-ingredient percent must be positive." };
  if (active > 100) return { error: "Active-ingredient percent cannot exceed 100." };
  if (!(ppm > 0)) return { error: "Target ppm must be positive." };
  if (!(gal > 0)) return { error: "Batch volume must be positive (gallons)." };
  const oz_per_gal = 128 * ppm / (active * 10000);
  const total_oz = oz_per_gal * gal;
  const in_range = ppm >= band.lo && ppm <= band.hi;
  return {
    oz_per_gal, total_oz, in_range, band_lo: band.lo, band_hi: band.hi, contact_time: band.contact,
    note: (in_range ? "" : "Target ppm is outside the FDA Food Code " + band.label + " band (" + band.lo + "-" + band.hi + " ppm). ")
      + "Chlorine's required concentration rises as water gets colder or more alkaline (the Food Code table steps ppm up by temperature and pH, so a fixed dose can under-sanitize); quats are inactivated by hot or hard water. Confirm the concentration with test strips and observe the minimum contact time (" + band.contact + "). The EPA-registered product label is the legal authority.",
  };
}
export const kitchenSanitizerPpmExample = { inputs: { sanitizer_type: "chlorine", active_pct: 5.25, target_ppm: 100, batch_gallons: 3 } };
const renderKitchenSanitizerPpm = _r({
  citation: "Citation: FDA Food Code Sec. 4-501.114 sanitizing-solution concentrations, by name. oz_per_gal = 128 x target_ppm / (active_pct x 10000); total_oz = oz_per_gal x gallons. Food Code bands: chlorine 50-100 ppm, quat per its EPA-registered label, commonly 200 ppm and screened here at 150-400 ppm, iodine 12.5-25 ppm. Chlorine's required ppm rises with colder or more alkaline water; quats weaken in hot or hard water. Confirm with test strips; the EPA-registered product label is the legal authority.",
  example: kitchenSanitizerPpmExample.inputs,
  fields: [
    { key: "sanitizer_type", label: "Sanitizer type", kind: "select", options: [{ value: "chlorine", label: "Chlorine (50-100 ppm)" }, { value: "quat", label: "Quaternary ammonium (150-400 ppm per label)" }, { value: "iodine", label: "Iodine (12.5-25 ppm)" }] },
    { key: "active_pct", label: "Concentrate active (%)", kind: "number" , attrs: { min: "0" } },
    { key: "target_ppm", label: "Target concentration (ppm)", kind: "number" , attrs: { min: "0" } },
    { key: "batch_gallons", label: "Sink compartment volume (gal)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "o", id: "ksan-out-o", label: "Concentrate per gallon", value: (r) => fmt(r.oz_per_gal, 2) + " fl oz/gal" },
    { key: "t", id: "ksan-out-t", label: "Total concentrate", value: (r) => fmt(r.total_oz, 2) + " fl oz" },
    { key: "r", id: "ksan-out-r", label: "Food Code range", value: (r) => r.in_range ? "In range (" + r.band_lo + "-" + r.band_hi + " ppm)" : "OUT of range (" + r.band_lo + "-" + r.band_hi + " ppm)" },
    { key: "c", id: "ksan-out-c", label: "Minimum contact time", value: (r) => r.contact_time },
    { key: "n", id: "ksan-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeKitchenSanitizerPpm,
});
KITCHEN_RENDERERS["kitchen-sanitizer-ppm"] = renderKitchenSanitizerPpm;

// --- spec-v539 O: Cocktail final ABV with dilution (`drink-abv-dilution`) ---
// final_abv = pure_alcohol / (total + melt) x 100. standard_drinks = pure_alcohol / 0.6.
const DRINK_METHOD_DILUTION = { shaken: 28, stirred: 23, rocks: 15, neat: 0 };
// dims: in { total_volume_oz: L^3, weighted_abv_pct: dimensionless, method: dimensionless, dilution_pct: dimensionless } out: { pure_alcohol_oz: L^3, final_volume_oz: L^3, final_abv_pct: dimensionless, standard_drinks: dimensionless, method_pct: dimensionless, dilution_water_oz: L^3 }
export function computeDrinkAbvDilution({ total_volume_oz = 0, weighted_abv_pct = 0, method = "stirred", dilution_pct = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const vol = Number(total_volume_oz) || 0;
  const abv = Number(weighted_abv_pct) || 0;
  const override = Number(dilution_pct) || 0;
  if (!(vol > 0)) return { error: "Total ingredient volume must be positive (fl oz)." };
  if (!(abv >= 0 && abv <= 100)) return { error: "Weighted ABV must be between 0 and 100 percent." };
  if (override < 0) return { error: "Dilution percent must be non-negative." };
  let method_pct;
  if (override > 0) method_pct = override;
  else {
    method_pct = DRINK_METHOD_DILUTION[method];
    if (method_pct === undefined) return { error: "Method must be shaken, stirred, rocks, or neat (or supply an explicit dilution percent)." };
  }
  const pure_alcohol_oz = vol * abv / 100;
  const dilution_water_oz = vol * method_pct / 100;
  const final_volume_oz = vol + dilution_water_oz;
  const final_abv_pct = pure_alcohol_oz / final_volume_oz * 100;
  const standard_drinks = pure_alcohol_oz / 0.6;
  return {
    pure_alcohol_oz, dilution_water_oz, final_volume_oz, final_abv_pct, standard_drinks, method_pct,
    note: "Ice-melt dilution is not optional - shaking adds about 25-30% water, stirring 20-25%, lowering the ABV 15-25% and balancing the drink; a strength figure that ignores the melt overstates the pour. The serving temperature and ice type shift the actual dilution. Responsible-service practice governs (0.6 fl oz pure alcohol = one US standard drink).",
  };
}
export const drinkAbvDilutionExample = { inputs: { total_volume_oz: 3, weighted_abv_pct: 32.67, method: "stirred", dilution_pct: 25 } };
const renderDrinkAbvDilution = _r({
  citation: "Citation: Cocktail dilution model (per Dave Arnold, Liquid Intelligence, by name). pure_alcohol = total_volume x weighted_abv / 100; dilution_water = total_volume x method_pct / 100; final_abv = pure_alcohol / (total + dilution) x 100; standard_drinks = pure_alcohol / 0.6. Ice-melt dilution is not optional (shaken ~28%, stirred ~23%, rocks ~15%, neat 0%); a strength figure that ignores the melt overstates the pour. Responsible-service practice governs.",
  example: drinkAbvDilutionExample.inputs,
  fields: [
    { key: "total_volume_oz", label: "Total ingredient volume (fl oz)", kind: "number" , attrs: { min: "0" } },
    { key: "weighted_abv_pct", label: "Volume-weighted ABV (%)", kind: "number" , attrs: { min: "0" } },
    { key: "method", label: "Prep method", kind: "select", options: [{ value: "shaken", label: "Shaken (~28%)" }, { value: "stirred", label: "Stirred (~23%)" }, { value: "rocks", label: "Built on rocks (~15%)" }, { value: "neat", label: "Neat / up, no ice (0%)" }] },
    { key: "dilution_pct", label: "Explicit dilution % (0 = use method)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "p", id: "abv-out-p", label: "Pure alcohol", value: (r) => fmt(r.pure_alcohol_oz, 2) + " fl oz" },
    { key: "v", id: "abv-out-v", label: "Final volume", value: (r) => fmt(r.final_volume_oz, 2) + " fl oz (+" + fmt(r.dilution_water_oz, 2) + " melt)" },
    { key: "a", id: "abv-out-a", label: "Final ABV", value: (r) => fmt(r.final_abv_pct, 1) + "%" },
    { key: "d", id: "abv-out-d", label: "Standard drinks", value: (r) => fmt(r.standard_drinks, 2) },
    { key: "n", id: "abv-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDrinkAbvDilution,
});
KITCHEN_RENDERERS["drink-abv-dilution"] = renderDrinkAbvDilution;

// --- spec-v782 O: Ice cream overrun by weight (`overrun-percent`) ---
// overrun% = (mix_weight - finished_weight) / finished_weight x 100 for equal volumes.
// air% = (mix_weight - finished_weight) / mix_weight x 100 (air fraction of the finished volume).
// dims: in { mix_weight_lb: M, finished_weight_lb: M } out: { overrun_pct: dimensionless, air_pct: dimensionless, meets_fda: dimensionless, finished_lb_per_gal: M L^-3 }
export function computeOverrunPercent({ mix_weight_lb = 0, finished_weight_lb = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const mix = Number(mix_weight_lb) || 0;
  const finished = Number(finished_weight_lb) || 0;
  if (!(mix > 0)) return { error: "Mix weight must be positive (weight of a gallon of unfrozen mix)." };
  if (!(finished > 0)) return { error: "Finished weight must be positive (weight of a gallon of frozen product)." };
  if (mix <= finished) return { error: "The mix must weigh more than the finished product for equal volumes: freezing whips in air, which lowers density." };
  const overrun_pct = (mix - finished) / finished * 100;
  const air_pct = (mix - finished) / mix * 100;
  const meets_fda = finished >= 4.5 - 1e-9 * Math.abs(4.5);
  let band = "economy / soft-serve";
  if (overrun_pct < 35) band = "gelato / premium (dense)";
  else if (overrun_pct < 80) band = "standard ice cream";
  return {
    overrun_pct, air_pct, meets_fda, finished_lb_per_gal: finished, band,
    note: (meets_fda ? "" : "The finished product weighs less than the FDA minimum of 4.5 lb/gal, so it cannot be labeled \"ice cream\" (21 CFR 135.110). ")
      + "Overrun is the volume of air whipped into the mix, measured here by weighing equal volumes of mix and finished product. This " + fmt(overrun_pct, 0) + "% overrun sits in the " + band + " range (gelato and premium run low, economy and soft-serve run high near 100%). Air fraction is the share of the finished volume that is air. Overrun also depends on freezer type, fat and solids, and draw temperature; the weighed cup is the shop measurement of record.",
  };
}
export const overrunPercentExample = { inputs: { mix_weight_lb: 9.0, finished_weight_lb: 4.5 } };
const renderOverrunPercent = _r({
  citation: "Citation: Ice cream overrun by weight (Goff & Hartel, Ice Cream, 7th ed., by name; FDA 21 CFR 135.110 standard of identity). overrun% = (weight of mix - weight of finished) / weight of finished x 100 for equal volumes; air% = (mix - finished) / mix x 100. Federal standard: finished ice cream must weigh at least 4.5 lb/gal and contain at least 1.6 lb of total solids per gallon. Overrun bands: gelato/premium ~20-35%, standard ~50-90%, economy/soft-serve ~90-100%. The weighed cup governs; freezer type, fat, solids, and draw temperature all move the number.",
  example: overrunPercentExample.inputs,
  fields: [
    { key: "mix_weight_lb", label: "Mix weight (lb per gallon)", kind: "number" , attrs: { min: "0" } },
    { key: "finished_weight_lb", label: "Finished weight (lb per gallon)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "o", id: "ovr-out-o", label: "Overrun", value: (r) => fmt(r.overrun_pct, 1) + "%" },
    { key: "a", id: "ovr-out-a", label: "Air fraction of volume", value: (r) => fmt(r.air_pct, 1) + "%" },
    { key: "f", id: "ovr-out-f", label: "Meets FDA ice-cream density", value: (r) => r.meets_fda ? "Yes (>= 4.5 lb/gal)" : "No (< 4.5 lb/gal)" },
    { key: "b", id: "ovr-out-b", label: "Overrun range", value: (r) => r.band },
    { key: "n", id: "ovr-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeOverrunPercent,
 attrs: { min: "0" } });
KITCHEN_RENDERERS["overrun-percent"] = renderOverrunPercent;

// --- spec-v787 O: draft beer line balancing (`draft-beer-line-balance`) ---
// System balance (Brewers Association Draught Beer Quality Manual, 4th ed. 2019, Ch. 4): applied CO2
// pressure = line restriction (R x length) + rise (0.5 psi/ft) + any tower/fixture resistance. The DBQM
// calls couplers and faucets negligible and puts a tower at 0-8 psi per its maker, so the fixture term is
// an input defaulting to 0. Until 2026-09-25 a fixed 1 psi "faucet allowance" was subtracted and credited
// to the DBQM, which has no such term. R values are DBQM Table 4.1 except 3/16" barrier, which the table
// does not list.
const BEER_LINE_RESISTANCE = {
  vinyl_316: { r: 3.0, label: '3/16" ID vinyl' },
  vinyl_14: { r: 0.85, label: '1/4" ID vinyl' },
  barrier_316: { r: 2.2, label: '3/16" ID barrier (not in DBQM Table 4.1)' },
  vinyl_516: { r: 0.4, label: '5/16" ID vinyl' },
  barrier_14: { r: 0.3, label: '1/4" ID barrier' },
  barrier_516: { r: 0.1, label: '5/16" ID barrier' },
  barrier_38: { r: 0.06, label: '3/8" ID barrier' },
};
// dims: in { applied_pressure_psi: M L^-1 T^-2, rise_ft: L, tubing_type: dimensionless, fixture_psi: M L^-1 T^-2 } out: { line_length_ft: L, resistance_psi_per_ft: dimensionless }
export function computeDraftBeerLineBalance({ applied_pressure_psi = 0, rise_ft = 0, tubing_type = "vinyl_316", fixture_psi = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const P = Number(applied_pressure_psi) || 0;
  const rise = Number(rise_ft) || 0;
  const tube = BEER_LINE_RESISTANCE[tubing_type];
  if (!tube) return { error: "Tubing type must be one of the listed beer-line sizes." };
  if (!(P > 0)) return { error: "Applied CO2 pressure must be positive (psi)." };
  const fixture = Number(fixture_psi) || 0;
  if (!(fixture >= 0)) return { error: "Tower/fixture resistance cannot be negative (psi)." };
  const R = tube.r;
  const line_length_ft = (P - 0.5 * rise - fixture) / R;
  if (!Number.isFinite(line_length_ft)) return { error: "Line-balance math is not a finite value." };
  const balanced = line_length_ft > 1e-9;
  return {
    line_length_ft, resistance_psi_per_ft: R, tubing_label: tube.label, balanced,
    note: (balanced ? "" : "The applied pressure does not exceed the rise plus the tower/fixture resistance, so no positive line length balances it -- raise the applied pressure, use a less restrictive (larger) line, or shorten the rise. ")
      + "Draft-beer line balancing (Brewers Association Draught Beer Quality Manual): at balance the applied CO2 pressure equals the total restriction -- the line (restriction R per foot times length), plus 0.5 psi per foot of vertical rise, plus any tower resistance (the manual treats couplers and faucets as negligible and puts a tower at 0-8 psi per its maker). Solve for length: line = (pressure - 0.5 x rise - tower) / R. Set the applied pressure to the beer's carbonation level first (that is fixed by style and temperature); then choose the line to balance it so the pour is not foamy (too short/fast) or flat and slow (too long). Restriction values are nominal for the listed tubing at cellar temperature; measure the actual pour rate (about 2 oz per second -- a 12 oz glass in 6-8 s, about 1 gal a minute) and trim the line to tune it. A design aid; the dispense system and the beer govern.",
  };
}
export const draftBeerLineBalanceExample = { inputs: { applied_pressure_psi: 12, rise_ft: 4, tubing_type: "vinyl_316", fixture_psi: 0 } };
const renderDraftBeerLineBalance = _r({
  citation: "Citation: draft-beer line balancing (Brewers Association Draught Beer Quality Manual): at balance the applied CO2 pressure = line restriction (R x length) + rise (0.5 psi/ft) + tower (0-8 psi per its maker; couplers and faucets negligible); line = (pressure - 0.5 x rise - tower) / R. Restriction R (psi/ft, DBQM Table 4.1): 3/16\" vinyl 3.0, 1/4\" vinyl 0.85, 5/16\" vinyl 0.4, 1/4\" barrier 0.30, 5/16\" barrier 0.10, 3/8\" barrier 0.06; 3/16\" barrier 2.2 is not in the table (nominal, cellar temp). Set the applied pressure to the carbonation level, then balance the line; measure the pour rate and trim. A design aid; the dispense system governs.",
  example: draftBeerLineBalanceExample.inputs,
  fields: [
    { key: "applied_pressure_psi", label: "Applied CO2 pressure (psi, = carbonation level)", kind: "number" , attrs: { min: "0" } },
    { key: "rise_ft", label: "Vertical rise, keg to faucet (ft)", kind: "number" },
    { key: "tubing_type", label: "Beer line", kind: "select", options: [
      { value: "vinyl_316", label: "3/16\" ID vinyl (3.0 psi/ft)" },
      { value: "vinyl_14", label: "1/4\" ID vinyl (0.85 psi/ft)" },
      { value: "barrier_316", label: "3/16\" ID barrier (2.2 psi/ft)" },
      { value: "vinyl_516", label: "5/16\" ID vinyl (0.4 psi/ft)" },
      { value: "barrier_14", label: "1/4\" ID barrier (0.30 psi/ft)" },
      { value: "barrier_516", label: "5/16\" ID barrier (0.10 psi/ft)" },
      { value: "barrier_38", label: "3/8\" ID barrier (0.06 psi/ft)" },
    ] },
    { key: "fixture_psi", label: "Tower / fixture resistance (psi, 0 if none)", kind: "number" },
  ],
  outputs: [
    { key: "l", id: "beerbal-out-l", label: "Balanced line length", value: (r) => r.balanced ? fmt(r.line_length_ft, 1) + " ft of " + r.tubing_label : "no positive length balances (see note)" },
    { key: "r", id: "beerbal-out-r", label: "Line restriction", value: (r) => fmt(r.resistance_psi_per_ft, 2) + " psi/ft" },
    { key: "n", id: "beerbal-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDraftBeerLineBalance,
});
KITCHEN_RENDERERS["draft-beer-line-balance"] = renderDraftBeerLineBalance;

// ===================== spec-v1000: desired dough temperature (mixing water temp) =====================
// dims: in { desired_dough_temp_f: T, flour_temp_f: T, room_temp_f: T, friction_factor_f: T, preferment_temp_f: T } out: { water_temp_f: T, factor_count: dimensionless }
export function computeDoughWaterTemperature({ desired_dough_temp_f = 75, flour_temp_f = 68, room_temp_f = 72, friction_factor_f = 24, preferment_temp_f = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null; 0 F is a real reading, so a blank cannot stand in for it.
  if ([flour_temp_f, room_temp_f].some((x) => x === null || x === "")) return { error: "Enter the flour and room temperatures (F)." };
  if (!(desired_dough_temp_f > 0)) return { error: "Desired dough temperature must be positive (F)." };
  if (!(friction_factor_f >= 0)) return { error: "Friction factor cannot be negative (F)." };
  const usePreferment = preferment_temp_f > 0;
  const factor_count = usePreferment ? 4 : 3;
  // Water temp = DDT x N minus the sum of the other N-1 temperature factors and the friction factor.
  const known = flour_temp_f + room_temp_f + friction_factor_f + (usePreferment ? preferment_temp_f : 0);
  const water_temp_f = desired_dough_temp_f * factor_count - known;
  if (!Number.isFinite(water_temp_f)) return { error: "Water-temperature math is not a finite value." };
  const practicality = water_temp_f < 33 ? "Below freezing -- use ice water (weigh ice as part of the water) or cool the flour/room." : water_temp_f > 100 ? "Very warm -- verify the friction factor; hot tap water may not reach it." : "";
  return {
    water_temp_f,
    factor_count,
    practicality,
    note: "The temperature of the mixing water to hit a target finished dough temperature (DDT), the calculation a baker runs before every mix because fermentation speed depends on dough temperature. The DDT is the sum of the temperature 'factors' that go into the dough, so the water -- the one factor the baker controls -- is the DDT multiplied by the number of factors, minus all the other known temperatures. In a straight dough there are three factors (flour, room, and the friction of mixing), so water = DDT x 3 - (flour + room + friction). Add a preferment (a poolish, biga, or levain) and there are four factors: water = DDT x 4 - (flour + room + preferment + friction). The FRICTION FACTOR is the temperature rise the mixer imparts, measured once for a given mixer and batch: roughly 0-5 F for hand mixing, and about 24-30 F for a spiral mixer at speed. To reach a 75 F DDT with 68 F flour, a 72 F room, and a 24 F friction factor, the water must be 75 x 3 - (68 + 72 + 24) = 61 F. With a 74 F preferment and a 78 F DDT at a 26 F friction factor, water = 78 x 4 - (65 + 70 + 74 + 26) = 77 F. If the answer comes out below freezing, part of the water is added as weighed ICE; if it comes out very hot, the friction factor is probably wrong. A working setpoint; the actual measured friction factor for the specific mixer and batch, and the baker's finished-dough temperature reading, govern.",
  };
}

export const doughWaterTemperatureExample = { inputs: { desired_dough_temp_f: 75, flour_temp_f: 68, room_temp_f: 72, friction_factor_f: 24, preferment_temp_f: 0 } };

KITCHEN_RENDERERS["dough-water-temperature"] = _r({
  citation: "Citation: desired dough temperature (DDT) mixing-water calculation (Hamelman / Bread Bakers Guild), by name. water = DDT x N - (sum of the other factors + friction); N = 3 (flour, room, friction) or 4 (adds a preferment). Friction factor ~0-5 F hand, ~24-30 F spiral mixer, measured per mixer. If below freezing, add weighed ice. The measured friction factor and the finished-dough reading govern.",
  example: doughWaterTemperatureExample.inputs,
  fields: [
    { key: "desired_dough_temp_f", label: "Desired dough temp DDT (°F)", kind: "number", whenBlank: 75 },
    { key: "flour_temp_f", label: "Flour temp (°F)", kind: "number", required: true },
    { key: "room_temp_f", label: "Room temp (°F)", kind: "number", required: true },
    { key: "friction_factor_f", label: "Friction factor (F, ~24-30 spiral, 0-5 hand)", kind: "number", default: 24 , attrs: { min: "0" } },
    { key: "preferment_temp_f", label: "Preferment temp (F, 0 if none)", kind: "number" },
  ],
  outputs: [
    { key: "w", id: "dwt-out-w", label: "Mixing water temperature", value: (r) => fmt(r.water_temp_f, 0) + " F (" + r.factor_count + "-factor)" },
    { key: "n", id: "dwt-out-n", label: "Note", value: (r) => (r.practicality ? r.practicality + " " : "") + r.note },
  ],
  compute: computeDoughWaterTemperature,
});

// ===================== spec-v1001: as-purchased quantity from edible-portion needed =====================
// dims: in { ep_quantity_needed: dimensionless, yield_pct: dimensionless, purchase_unit_size: dimensionless } out: { ap_quantity: dimensionless, ap_units: dimensionless }
// purchase_unit_size is in the same unit as ep_quantity_needed (lb or each), so ap_units is a pure count.
// Until 2026-10-19 it was keyed unit_weight, a name that means M L^-3 everywhere else in the catalog.
export function computeAsPurchasedQuantity({ ep_quantity_needed = 20, yield_pct = 75, purchase_unit_size = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(ep_quantity_needed > 0)) return { error: "Edible-portion quantity needed must be positive." };
  if (!(yield_pct > 0 && yield_pct <= 100)) return { error: "Yield percent must be between 0 and 100." };
  if (!(purchase_unit_size >= 0)) return { error: "Purchase unit size cannot be negative." };
  // Buy MORE than you serve: AP = EP needed / yield. Optional AP units = AP quantity / amount per purchase unit.
  const ap_quantity = ep_quantity_needed / (yield_pct / 100);
  const ap_units = purchase_unit_size > 0 ? ap_quantity / purchase_unit_size : null;
  if (!Number.isFinite(ap_quantity)) return { error: "As-purchased-quantity math is not a finite value." };
  return {
    ap_quantity,
    ap_units,
    note: "How much to BUY (as-purchased) to end up with a needed amount of usable, edible-portion product -- the purchasing inverse of the yield tile, which runs the other way from as-purchased to edible-portion. Trimming, peeling, boning, and cooking loss all shrink a raw ingredient, and the yield percentage is the fraction that survives to the plate, so the as-purchased quantity is the edible-portion amount DIVIDED by the yield (never multiplied): AP = EP needed / yield. To serve 20 lb of trimmed beef tenderloin at a 75% yield you must buy 20 / 0.75 = 26.67 lb; 10 lb of diced onion at an 88% yield needs 10 / 0.88 = 11.36 lb as purchased. Because you always divide by a number less than one, the purchase is always larger than what you serve, and the lower the yield the bigger the gap -- a 50% yield doubles the buy. If a purchase unit size is given (the amount in one case, bag, or each, in the same unit as the edible-portion quantity), dividing the AP quantity by it gives the number of units to order, rounded up in practice. A purchasing estimate; the actual yield varies with the grade, the season, and the cook's trimming, so a yield TEST on the real product governs the order.",
  };
}

export const asPurchasedQuantityExample = { inputs: { ep_quantity_needed: 20, yield_pct: 75, purchase_unit_size: 0 } };

KITCHEN_RENDERERS["as-purchased-quantity"] = _r({
  citation: "Citation: as-purchased quantity from edible-portion needed (standard culinary math; CIA The Professional Chef, On Cooking), by name. AP = EP needed / yield (always divide, so the buy exceeds what you serve); AP units = AP / purchase unit size. The purchasing inverse of the yield-ep tile. The actual yield varies with grade, season, and trimming, so a yield test on the real product governs.",
  example: asPurchasedQuantityExample.inputs,
  fields: [
    { key: "ep_quantity_needed", label: "Edible-portion quantity needed (lb or each)", kind: "number", whenBlank: 20 , attrs: { min: "0" } },
    { key: "yield_pct", label: "Yield (%)", kind: "number", whenBlank: 75 , attrs: { min: "0" } },
    { key: "purchase_unit_size", label: "Amount per purchase unit, in the EP unit (0 to skip)", kind: "number" },
  ],
  outputs: [
    { key: "q", id: "apq-out-q", label: "As-purchased quantity", value: (r) => fmt(r.ap_quantity, 2) },
    { key: "u", id: "apq-out-u", label: "Units to order", value: (r) => r.ap_units === null ? "-" : fmt(r.ap_units, 2) + " units (round up)" },
    { key: "n", id: "apq-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAsPurchasedQuantity,
 attrs: { min: "0" } });

// ===================== spec-v1002: alcohol by volume from gravity =====================
// dims: in { original_gravity: dimensionless, final_gravity: dimensionless } out: { abv_pct: dimensionless, apparent_attenuation_pct: dimensionless }
export function computeAbvFromGravity({ original_gravity = 1.055, final_gravity = 1.012 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(Number(original_gravity) >= 1 && Number(original_gravity) <= 1.2) || !(Number(final_gravity) >= 0.98 && Number(final_gravity) <= 1.2)) return { error: "Enter specific gravities (1.055 and 1.012), not points or degrees Plato." };
  if (!(original_gravity > 1)) return { error: "Original gravity must be greater than 1.000." };
  if (!(final_gravity > 0)) return { error: "Final gravity must be positive." };
  if (!(original_gravity > final_gravity)) return { error: "Original gravity must exceed the final gravity (fermentation lowers gravity)." };
  // Standard homebrew screen: ABV% = (OG - FG) x 131.25; apparent attenuation = (OG - FG)/(OG - 1).
  const abv_pct = (original_gravity - final_gravity) * 131.25;
  const apparent_attenuation_pct = (original_gravity - final_gravity) / (original_gravity - 1) * 100;
  if (![abv_pct, apparent_attenuation_pct].every(Number.isFinite)) return { error: "ABV math is not a finite value." };
  return {
    abv_pct,
    apparent_attenuation_pct,
    note: "The alcohol by volume of a fermented beer, wine, cider, or mead from its gravity readings, the number a brewer or vintner computes at the end of fermentation. Specific gravity is the density relative to water (1.000); the sugars in the unfermented wort or must push it above 1.000 (the ORIGINAL gravity), and as yeast converts sugar to alcohol and CO2 the gravity falls to the FINAL gravity. The common screen multiplies the gravity drop by 131.25: ABV% = (OG - FG) x 131.25. A beer that starts at 1.055 and finishes at 1.012 drops 0.043, so it is about 0.043 x 131.25 = 5.6% ABV. The apparent attenuation -- how much of the original extract the yeast consumed -- is the gravity drop divided by the original excess over water: (OG - FG)/(OG - 1), here 0.043/0.055 = 78%, a normal ale. A stronger wort at 1.065 finishing at 1.010 is about 7.2% ABV and 85% attenuated. The 131.25 factor is a widely used approximation; it drifts low on strong brews, where a more elaborate formula (76.08 x (OG - FG)/(1.775 - OG) x FG/0.794) tracks better, and 'apparent' attenuation reads high because dissolved alcohol is lighter than water. A working estimate; a calibrated hydrometer or refractometer (temperature-corrected) and, for anything sold, the TTB/lab method govern the label value.",
  };
}

export const abvFromGravityExample = { inputs: { original_gravity: 1.055, final_gravity: 1.012 } };

KITCHEN_RENDERERS["abv-from-gravity"] = _r({
  citation: "Citation: alcohol by volume from gravity (standard homebrew/brewing formula; Papazian, The Complete Joy of Homebrewing), by name. ABV% = (OG - FG) x 131.25; apparent attenuation = (OG - FG)/(OG - 1). The 131.25 factor is an approximation (drifts low on strong brews). A temperature-corrected hydrometer/refractometer and, for a sold product, the TTB/lab method govern the label.",
  example: abvFromGravityExample.inputs,
  fields: [
    { key: "original_gravity", label: "Original gravity (OG)", kind: "number", whenBlank: 1.055 , attrs: { min: "0" } },
    { key: "final_gravity", label: "Final gravity (FG)", kind: "number", whenBlank: 1.012 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "a", id: "abv-out-a", label: "Alcohol by volume", value: (r) => fmt(r.abv_pct, 2) + " % ABV" },
    { key: "t", id: "abv-out-t", label: "Apparent attenuation", value: (r) => fmt(r.apparent_attenuation_pct, 1) + " %" },
    { key: "n", id: "abv-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeAbvFromGravity,
 attrs: { min: "0" } });

// ===========================================================================
// spec-v1350..v1363: the 2026-08-26 trade-expansion Group O band.
// See specs/scope-trade-expansion.md. Fourteen tiles, no new dependency.
// ===========================================================================

// ===================== spec-v1350: ice machine capacity and bin sizing =====================
// dims: in { covers_per_day: T^-1, lb_per_cover: M, derate_factor: dimensionless, utilization: dimensionless, peak_fraction: dimensionless } out: { daily_demand_lb: M, required_nameplate_lb: M, bin_capacity_lb: M }
export function computeIceMachineSizing({ covers_per_day = 0, lb_per_cover = 0, derate_factor = 0.8, utilization = 0.9, peak_fraction = 0.4 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(covers_per_day > 0)) return { error: "Covers per day must be positive." };
  if (!(lb_per_cover > 0)) return { error: "Pounds of ice per cover must be positive." };
  if (!(derate_factor > 0 && derate_factor <= 1)) return { error: "Derate factor must be between 0 and 1." };
  if (!(utilization > 0 && utilization <= 1)) return { error: "Utilization must be between 0 and 1." };
  if (!(peak_fraction > 0 && peak_fraction <= 1)) return { error: "Peak-period fraction must be between 0 and 1." };
  // Machine is sized for the DAY, bin for the PEAK BLOCK; the two are different numbers.
  const daily_demand_lb = covers_per_day * lb_per_cover;
  const required_nameplate_lb = daily_demand_lb / (derate_factor * utilization);
  const bin_capacity_lb = daily_demand_lb * peak_fraction;
  if (![daily_demand_lb, required_nameplate_lb, bin_capacity_lb].every(Number.isFinite)) return { error: "Ice-machine sizing math is not a finite value." };
  return {
    daily_demand_lb,
    required_nameplate_lb,
    bin_capacity_lb,
    note: "Ice machine nameplate production and bin capacity from the covers a kitchen serves, the two sizing questions a food-service package gets wrong most often. Daily demand is covers times pounds of ice per cover, a planning benchmark near 1.5 lb for a full-service restaurant and well above that for a bar-heavy concept. Many makers catalog a machine at 70 F air with 50 F inlet water, which a real kitchen rarely delivers: at 90 F air and 70 F water, the AHRI 810 standard rating point, the same machine makes roughly a fifth less ice. The default 0.8 derate converts a 70/50 catalog figure; against an AHRI 810 (90/70) rating, set the derate to 1. Utilization is the second derate, because a machine run at 100% duty has no recovery margin, and the practice is to size near 90%. Nameplate = daily demand / (derate x utilization). A 300-cover restaurant at 1.5 lb per cover needs 450 lb/day, and at a 0.80 derate and 0.90 utilization the nameplate is 450 / 0.72 = 625 lb/day, so a 500 lb/day machine is undersized by a fifth. The bin is a separate question: it is sized for the peak block, the fraction of the day's ice that must be sitting in the bin when the rush starts, because production during the rush is slower than draw, so 40% of 450 lb is a 180 lb bin. A planning estimate; the manufacturer's published capacity table at the installed air and water temperature governs the selection.",
  };
}

export const iceMachineSizingExample = { inputs: { covers_per_day: 300, lb_per_cover: 1.5, derate_factor: 0.80, utilization: 0.90, peak_fraction: 0.40 } };

KITCHEN_RENDERERS["ice-machine-sizing"] = _r({
  citation: "Citation: ice machine capacity and bin sizing against AHRI Standard 810 (rating point 90 F air / 70 F water) by name, a 70 F / 50 F catalog figure derated, with the standard installed-condition derate and utilization practice. Daily demand = covers x lb per cover; nameplate = demand / (derate x utilization); bin = demand x peak fraction. A planning screen; the manufacturer's published capacity at the installed air and water temperature governs the selection.",
  example: iceMachineSizingExample.inputs,
  fields: [
    { key: "covers_per_day", label: "Covers per day", kind: "number" , attrs: { min: "0" } },
    { key: "lb_per_cover", label: "Ice per cover (lb)", kind: "number" , attrs: { min: "0" } },
    { key: "derate_factor", label: "Installed-condition derate (0-1)", kind: "number", whenBlank: 0.8 , attrs: { min: "0" } },
    { key: "utilization", label: "Target utilization (0-1)", kind: "number", whenBlank: 0.9 , attrs: { min: "0" } },
    { key: "peak_fraction", label: "Peak-period fraction of daily demand (0-1)", kind: "number", whenBlank: 0.4 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "d", id: "icems-out-d", label: "Daily ice demand", value: (r) => fmt(r.daily_demand_lb, 1) + " lb/day" },
    { key: "m", id: "icems-out-m", label: "Required nameplate at 70/50", value: (r) => fmt(r.required_nameplate_lb, 1) + " lb/day" },
    { key: "b", id: "icems-out-b", label: "Required bin capacity", value: (r) => fmt(r.bin_capacity_lb, 1) + " lb" },
    { key: "n", id: "icems-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeIceMachineSizing,
 attrs: { min: "0" } });

// ===================== spec-v1351: warewasher hot-water demand and booster sizing =====================
// dims: in { rinse_gpm: L^3 T^-1, supply_temp_f: T, rinse_temp_f: T, racks_per_hour: T^-1, gal_per_rack: L^3, booster_efficiency: dimensionless } out: { delta_t_f: T, booster_btuh: M L^2 T^-3, booster_kw: M L^2 T^-3, gas_input_btuh: M L^2 T^-3, hourly_hot_water_gal: L^3 }
export function computeWarewasherHotWater({ rinse_gpm = 0, supply_temp_f = 140, rinse_temp_f = 180, racks_per_hour = 0, gal_per_rack = 0, booster_efficiency = 0.8 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null; 0 F is a real reading, so a blank cannot stand in for it.
  if ([supply_temp_f].some((x) => x === null || x === "")) return { error: "Enter the supply water temperature (F)." };
  // Unit / range guard added 2026-09-26 after printed-example probing.
  if (Number(arguments[0]?.rinse_gpm) > 20) return { error: "Enter the rinse flow in gallons per minute (a door machine is about 1 to 3), not gallons per hour." };
  if (!(rinse_gpm > 0)) return { error: "Final-rinse flow must be positive." };
  if (!(rinse_temp_f > supply_temp_f)) return { error: "Final-rinse temperature must exceed the supply temperature." };
  if (!(racks_per_hour > 0)) return { error: "Racks per hour must be positive." };
  if (!(gal_per_rack > 0)) return { error: "Gallons per rack must be positive." };
  if (!(booster_efficiency > 0 && booster_efficiency <= 1)) return { error: "Booster thermal efficiency must be between 0 and 1." };
  // 500.4 = 8.34 lb/gal x 60 min/hr: one gpm raised one degree F is 500.4 BTU/hr.
  const delta_t_f = rinse_temp_f - supply_temp_f;
  const booster_btuh = rinse_gpm * delta_t_f * 500.4;
  const booster_kw = booster_btuh / 3412;
  const gas_input_btuh = booster_btuh / booster_efficiency;
  const hourly_hot_water_gal = racks_per_hour * gal_per_rack;
  if (![delta_t_f, booster_btuh, booster_kw, gas_input_btuh, hourly_hot_water_gal].every(Number.isFinite)) return { error: "Warewasher hot-water math is not a finite value." };
  return {
    delta_t_f,
    booster_btuh,
    booster_kw,
    gas_input_btuh,
    hourly_hot_water_gal,
    note: "Booster heater load and building hot-water demand for a high-temperature dish machine, the two numbers that decide whether a rack comes out sanitized. A high-temp machine sanitizes with a 180 F final rinse and the building rarely delivers more than 140 F, so a booster makes up the last 40 degrees, and it must make them up at the rinse flow rate rather than averaged over the hour. The constant 500.4 is 8.34 lb/gal x 60 min/hr, so one gallon per minute raised one degree F is 500.4 BTU/hr, and the booster load is rinse gpm x rise x 500.4. A door-type machine with a 1.16 gpm rinse from 140 F to 180 F needs 1.16 x 40 x 500.4 = 23,219 BTU/hr, which is 6.8 kW, so a 9 kW electric booster covers it and a 7 kW does not once connection losses are counted; on a gas booster at 80% thermal efficiency the input is 23,219 / 0.80 = 29,023 BTU/hr. The second output sizes the building water heater instead of the booster: racks per hour times gallons per rack is the total volume the machine pulls off the 140 F system, 40 x 1.2 = 48 gal/hr here, and a machine can be perfectly boosted and still run cold because the building heater cannot keep up with that volume. A sizing screen; the machine's data plate, the local plumbing code, and the health authority's sanitizing-temperature rule govern.",
  };
}

export const warewasherHotWaterExample = { inputs: { rinse_gpm: 1.16, supply_temp_f: 140, rinse_temp_f: 180, racks_per_hour: 40, gal_per_rack: 1.2, booster_efficiency: 0.80 } };

KITCHEN_RENDERERS["warewasher-hot-water"] = _r({
  citation: "Citation: warewasher booster-heater load from the sensible-heat relation with the 500.4 BTU/hr per gpm-degree F constant (8.34 lb/gal x 60 min/hr), and hourly hot-water demand from racks per hour x gallons per rack, by name. The 180 F final-rinse temperature is the NSF/ANSI 3 and FDA Food Code high-temperature sanitizing condition, cited not mirrored. The machine data plate and the local health authority govern.",
  example: warewasherHotWaterExample.inputs,
  fields: [
    { key: "rinse_gpm", label: "Final-rinse flow (gpm)", kind: "number" , attrs: { min: "0" } },
    { key: "supply_temp_f", label: "Supply water temperature (F)", kind: "number", required: true },
    { key: "rinse_temp_f", label: "Final-rinse temperature (F)", kind: "number", whenBlank: 180 },
    { key: "racks_per_hour", label: "Racks per hour", kind: "number" , attrs: { min: "0" } },
    { key: "gal_per_rack", label: "Gallons per rack", kind: "number" , attrs: { min: "0" } },
    { key: "booster_efficiency", label: "Booster thermal efficiency (0-1)", kind: "number", whenBlank: 0.8 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "t", id: "wwhw-out-t", label: "Temperature rise", value: (r) => fmt(r.delta_t_f, 1) + " F" },
    { key: "b", id: "wwhw-out-b", label: "Booster load", value: (r) => fmt(r.booster_btuh, 0) + " BTU/hr (" + fmt(r.booster_kw, 2) + " kW)" },
    { key: "g", id: "wwhw-out-g", label: "Gas input at stated efficiency", value: (r) => fmt(r.gas_input_btuh, 0) + " BTU/hr" },
    { key: "w", id: "wwhw-out-w", label: "Hourly hot-water demand", value: (r) => fmt(r.hourly_hot_water_gal, 1) + " gal/hr" },
    { key: "n", id: "wwhw-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeWarewasherHotWater,
 attrs: { min: "0" } });

// ===================== spec-v1352: freezing time by Plank's equation =====================
// Plank shape constants: slab P=1/2 R=1/8; cylinder P=1/4 R=1/16; sphere P=1/6 R=1/24.
export const PLANK_SHAPE_CONSTANTS = {
  slab:     { P: 1 / 2, R: 1 / 8,  label: "Slab (thickness a)" },
  cylinder: { P: 1 / 4, R: 1 / 16, label: "Cylinder (diameter a)" },
  sphere:   { P: 1 / 6, R: 1 / 24, label: "Sphere (diameter a)" },
};

// dims: in { a_ft: L, shape: dimensionless, density_pcf: M L^-3, latent_heat_btu_lb: L^2 T^-2, freezing_point_f: T, medium_temp_f: T, h_coeff: M T^-3, k_frozen: M L T^-3 } out: { freezing_time_hr: T, surface_term: dimensionless, internal_term: dimensionless, driving_term: dimensionless }
export function computeFreezingTimePlank({ a_ft = 0, shape = "slab", density_pcf = 0, latent_heat_btu_lb = 0, freezing_point_f = 28, medium_temp_f = -10, h_coeff = 0, k_frozen = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null; 0 F is a real reading, so a blank cannot stand in for it.
  if ([medium_temp_f].some((x) => x === null || x === "")) return { error: "Enter the freezing-medium temperature (F)." };
  const s = PLANK_SHAPE_CONSTANTS[shape];
  if (!s) return { error: "Shape must be slab, cylinder, or sphere." };
  if (!(a_ft > 0)) return { error: "Characteristic dimension must be positive." };
  if (!(density_pcf > 0)) return { error: "Density must be positive." };
  if (!(latent_heat_btu_lb > 0)) return { error: "Latent heat must be positive." };
  if (!(h_coeff > 0)) return { error: "Surface heat-transfer coefficient must be positive." };
  if (!(k_frozen > 0)) return { error: "Frozen thermal conductivity must be positive." };
  if (!(freezing_point_f > medium_temp_f)) return { error: "The freezing medium must be colder than the product's freezing point." };
  // t = (rho Lf / (Tf - Ta)) x (P a / h + R a^2 / k). The internal term goes as a^2.
  const driving_term = density_pcf * latent_heat_btu_lb / (freezing_point_f - medium_temp_f);
  const surface_term = s.P * a_ft / h_coeff;
  const internal_term = s.R * a_ft * a_ft / k_frozen;
  const freezing_time_hr = driving_term * (surface_term + internal_term);
  const controlling = surface_term >= internal_term ? "surface (airflow-limited)" : "internal (thickness-limited)";
  if (![driving_term, surface_term, internal_term, freezing_time_hr].every(Number.isFinite)) return { error: "Plank freezing-time math is not a finite value." };
  return {
    freezing_time_hr,
    surface_term,
    internal_term,
    driving_term,
    controlling,
    note: "Freezing time for a product in a blast or still freezer by Plank's equation, the classic refrigeration estimate that splits the answer into the two resistances that actually control it. The surface term P a / h is how hard it is to get heat off the product, which is airflow; the internal term R a^2 / k is how hard it is to get heat out of the middle, which is thickness, and it enters SQUARED. Halving the thickness cuts the internal term by four, while doubling the air velocity only helps the surface term. The shape constants are P = 1/2 and R = 1/8 for a slab, 1/4 and 1/16 for a cylinder, 1/6 and 1/24 for a sphere. Latent heat is the product's water, not pure water's 143.4 BTU/lb, so a 74% moisture beef slab carries about 106 BTU/lb, and the freezing point sits a few degrees below 32 F because of dissolved solids. A 3 in (0.25 ft) beef slab at 65 lb/ft3, freezing point 28 F, blast freezer at -10 F, h = 3.0 and frozen k = 0.9 gives a driving term of 6890 / 38 = 181.3, a surface term of 0.0417 and an internal term of 0.0087, so the time is about 9.1 hr and the product is airflow-limited. Double the slab to 6 in and the time more than doubles, because the internal term grew fourfold while the surface term only doubled. An engineering estimate; Plank neglects sensible heat above and below the freezing point and assumes a single freezing temperature, so it runs optimistic, and a measured product-temperature log governs a food-safety decision.",
  };
}

export const freezingTimePlankExample = { inputs: { a_ft: 0.25, shape: "slab", density_pcf: 65, latent_heat_btu_lb: 106, freezing_point_f: 28, medium_temp_f: -10, h_coeff: 3.0, k_frozen: 0.9 } };

KITCHEN_RENDERERS["freezing-time-plank"] = _r({
  citation: "Citation: Plank's equation for freezing time, t = (rho Lf / (Tf - Ta)) x (P a / h + R a^2 / k), by name, with the standard shape constants (slab 1/2, 1/8; cylinder 1/4, 1/16; sphere 1/6, 1/24) as published in ASHRAE Handbook Refrigeration, chapter on food freezing times, cited not mirrored. Plank neglects sensible heat above and below the freezing point, so it runs optimistic; a measured product-temperature log governs a food-safety decision.",
  example: freezingTimePlankExample.inputs,
  fields: [
    { key: "a_ft", label: "Characteristic dimension a (ft)", kind: "number" , attrs: { min: "0" } },
    { key: "shape", label: "Shape", kind: "select", options: Object.keys(PLANK_SHAPE_CONSTANTS).map((k) => ({ value: k, label: PLANK_SHAPE_CONSTANTS[k].label })) },
    { key: "density_pcf", label: "Product density (lb/ft3)", kind: "number" , attrs: { min: "0" } },
    { key: "latent_heat_btu_lb", label: "Latent heat of the product (BTU/lb)", kind: "number" , attrs: { min: "0" } },
    { key: "freezing_point_f", label: "Initial freezing point (°F)", kind: "number", default: 28 , attrs: { min: "0" } },
    { key: "medium_temp_f", label: "Freezing-medium temperature (F)", kind: "number", required: true, default: -10 },
    { key: "h_coeff", label: "Surface coefficient h (BTU/hr-ft2-F)", kind: "number" , attrs: { min: "0" } },
    { key: "k_frozen", label: "Frozen conductivity k (BTU/hr-ft-F)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "t", id: "ftpl-out-t", label: "Freezing time", value: (r) => fmt(r.freezing_time_hr, 2) + " hr" },
    { key: "s", id: "ftpl-out-s", label: "Surface resistance term", value: (r) => fmt(r.surface_term, 5) + " hr-F-ft3/BTU" },
    { key: "i", id: "ftpl-out-i", label: "Internal resistance term", value: (r) => fmt(r.internal_term, 5) + " hr-F-ft3/BTU" },
    { key: "c", id: "ftpl-out-c", label: "Controlling resistance", value: (r) => r.controlling },
    { key: "n", id: "ftpl-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeFreezingTimePlank,
});

// ===================== spec-v1353: refrigerated thawing time =====================
// dims: in { a_ft: L, shape: dimensionless, density_pcf: M L^-3, latent_heat_btu_lb: L^2 T^-2, thaw_point_f: T, cooler_temp_f: T, h_coeff: M T^-3, k_unfrozen: M L T^-3 } out: { thaw_time_hr: T, thaw_time_days: T, surface_term: dimensionless, internal_term: dimensionless }
export function computeThawTime({ a_ft = 0, shape = "sphere", density_pcf = 0, latent_heat_btu_lb = 0, thaw_point_f = 28, cooler_temp_f = 38, h_coeff = 0, k_unfrozen = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const s = PLANK_SHAPE_CONSTANTS[shape];
  if (!s) return { error: "Shape must be slab, cylinder, or sphere." };
  if (!(a_ft > 0)) return { error: "Characteristic dimension must be positive." };
  if (!(density_pcf > 0)) return { error: "Density must be positive." };
  if (!(latent_heat_btu_lb > 0)) return { error: "Latent heat must be positive." };
  if (!(h_coeff > 0)) return { error: "Surface heat-transfer coefficient must be positive." };
  if (!(k_unfrozen > 0)) return { error: "Unfrozen thermal conductivity must be positive." };
  if (!(cooler_temp_f > thaw_point_f)) return { error: "The cooler must be warmer than the product's thaw point." };
  // Plank run the other way: the driving difference is the cooler ABOVE the thaw point,
  // and conduction is through the THAWED outer layer, whose k is about a third of frozen.
  const driving_term = density_pcf * latent_heat_btu_lb / (cooler_temp_f - thaw_point_f);
  const surface_term = s.P * a_ft / h_coeff;
  const internal_term = s.R * a_ft * a_ft / k_unfrozen;
  const thaw_time_hr = driving_term * (surface_term + internal_term);
  const thaw_time_days = thaw_time_hr / 24;
  const controlling = internal_term >= surface_term ? "internal (thickness-limited)" : "surface (airflow-limited)";
  if (![driving_term, surface_term, internal_term, thaw_time_hr, thaw_time_days].every(Number.isFinite)) return { error: "Thawing-time math is not a finite value." };
  return {
    thaw_time_hr,
    thaw_time_days,
    surface_term,
    internal_term,
    driving_term,
    controlling,
    food_code_methods: "FDA Food Code section 3-501.13 permits four thawing methods: under refrigeration at 41 F or below; submerged under running water at 70 F or below with the product reaching 41 F or below within four hours; in a microwave immediately followed by cooking; or as part of the cooking process. Countertop thawing is not one of them.",
    note: "Refrigerated thawing time by Plank's equation run in reverse, the number kitchens underestimate more than any other. Thawing carries the same latent heat and the same two resistances as freezing, but two things change and both push the same direction: the driving temperature difference is now the cooler ABOVE the thaw point instead of the freezer below it, and conduction happens through the THAWED outer layer, whose conductivity is roughly a third of frozen product's. A 38 F cooler gives a driving difference near 10 F where a -10 F freezer gave 38 F, so thawing takes several times longer than freezing did. A 12 lb turkey treated as a 0.7 ft sphere at 64 lb/ft3 and 106 BTU/lb, thaw point 28 F, walk-in at 38 F, h = 2.0 and unfrozen k = 0.28 gives a driving term of 6784 / 10 = 678.4, a surface term of 0.0583 and an internal term of 0.0729, so about 89 hr, which is 3.7 days. That brackets the USDA rule of thumb of roughly 24 hours per 4 to 5 pounds a little long, which is the safe direction. Note that the internal term now EXCEEDS the surface term, the reverse of the frozen slab: in thawing, thickness usually controls and blowing more air at a frozen turkey does very little. An engineering estimate; the FDA Food Code's permitted methods and a measured product temperature govern.",
  };
}

export const thawTimeExample = { inputs: { a_ft: 0.7, shape: "sphere", density_pcf: 64, latent_heat_btu_lb: 106, thaw_point_f: 28, cooler_temp_f: 38, h_coeff: 2.0, k_unfrozen: 0.28 } };

KITCHEN_RENDERERS["thaw-time"] = _r({
  citation: "Citation: Plank's equation applied to thawing, t = (rho Lf / (Ta - Tf)) x (P a / h + R a^2 / k_unfrozen), by name, with the ASHRAE Handbook Refrigeration shape constants, cited not mirrored. Reported against the four thawing methods permitted by FDA Food Code section 3-501.13, cited by section and not reproduced. A conduction estimate; the Food Code method and a measured product temperature govern.",
  example: thawTimeExample.inputs,
  fields: [
    { key: "a_ft", label: "Characteristic dimension a (ft)", kind: "number" , attrs: { min: "0" } },
    { key: "shape", label: "Shape", kind: "select", options: Object.keys(PLANK_SHAPE_CONSTANTS).map((k) => ({ value: k, label: PLANK_SHAPE_CONSTANTS[k].label })) },
    { key: "density_pcf", label: "Product density (lb/ft3)", kind: "number" , attrs: { min: "0" } },
    { key: "latent_heat_btu_lb", label: "Latent heat of the product (BTU/lb)", kind: "number" , attrs: { min: "0" } },
    { key: "thaw_point_f", label: "Thaw point (°F)", kind: "number", default: 28 },
    { key: "cooler_temp_f", label: "Cooler air temperature (F)", kind: "number", whenBlank: 38 },
    { key: "h_coeff", label: "Surface coefficient h (BTU/hr-ft2-F)", kind: "number" , attrs: { min: "0" } },
    { key: "k_unfrozen", label: "Unfrozen conductivity k (BTU/hr-ft-F)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "t", id: "thwt-out-t", label: "Thawing time", value: (r) => fmt(r.thaw_time_hr, 1) + " hr (" + fmt(r.thaw_time_days, 2) + " days)" },
    { key: "s", id: "thwt-out-s", label: "Surface resistance term", value: (r) => fmt(r.surface_term, 5) + " hr-F-ft3/BTU" },
    { key: "i", id: "thwt-out-i", label: "Internal resistance term", value: (r) => fmt(r.internal_term, 5) + " hr-F-ft3/BTU" },
    { key: "c", id: "thwt-out-c", label: "Controlling resistance", value: (r) => r.controlling },
    { key: "m", id: "thwt-out-m", label: "Permitted methods", value: (r) => r.food_code_methods },
    { key: "n", id: "thwt-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeThawTime,
});

// ===================== spec-v2051: turkey thawing time (USDA) =====================
// How long a frozen whole turkey takes to thaw by the USDA FSIS rules of thumb:
// in a refrigerator at 40 F or below, about 24 hours for every 4 to 5 pounds;
// in cold water, about 30 minutes per pound, the water changed every 30 minutes.
// dims: in { weight_lb: M } out: { fridge_days_low: T, fridge_days_high: T, fridge_hours: T, plan_days: T, cold_water_hours: T }
export function computeTurkeyThawTime({ weight_lb } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (weight_lb == null || weight_lb === "") return { error: "Enter the turkey's weight (lb)." };
  const w = Number(weight_lb);
  if (!(w > 0)) return { error: "Turkey weight must be positive (lb)." };
  if (w > 60) return { error: "A turkey above 60 lb is outside the USDA thawing guidance." };
  const fridge_days_low = w / 5;
  const fridge_days_high = w / 4;
  const fridge_hours = fridge_days_high * 24;
  const plan_days = Math.ceil(fridge_days_high - 1e-9);
  const cold_water_hours = w * 0.5;
  return {
    fridge_days_low, fridge_days_high, fridge_hours, plan_days, cold_water_hours,
    note: "USDA FSIS: in a refrigerator at 40 F or below, allow about 24 hours for every 4 to 5 pounds, so this turkey needs " + fmt(fridge_days_low, 1) + " to " + fmt(fridge_days_high, 1) + " days; move it to the refrigerator " + plan_days + (plan_days === 1 ? " day" : " days") + " before cooking. A turkey thawed in the refrigerator keeps 1 to 2 more days there. In cold water, allow about 30 minutes per pound, " + fmt(cold_water_hours, 1) + " hours, with the bird in leak-proof wrapping, fully submerged and the water changed every 30 minutes; cook it right after a cold-water or microwave thaw. Never thaw on the counter. A turkey can also be cooked from frozen, taking about 50% longer.",
  };
}

export const turkeyThawTimeExample = { inputs: { weight_lb: 20 } };

KITCHEN_RENDERERS["turkey-thaw-time"] = _simpleRenderer({
  citation: "Citation: USDA Food Safety and Inspection Service, The Big Thaw and Let's Talk Turkey consumer guidance, by name: refrigerator thawing at 40 F or below, about 24 hours per 4 to 5 pounds; cold-water thawing about 30 minutes per pound, the water changed every 30 minutes. The thermometer in the cooked bird (165 F) is the verdict.",
  example: turkeyThawTimeExample.inputs,
  fields: [
    { key: "weight_lb", label: "Frozen turkey weight (lb)", kind: "number", attrs: { step: "any", min: "0", max: "60" } },
  ],
  outputs: [
    { key: "f", id: "ttt-out-f", label: "In the refrigerator", value: (r) => fmt(r.fridge_days_low, 1) + " to " + fmt(r.fridge_days_high, 1) + " days (up to " + fmt(r.fridge_hours, 0) + " hr)" },
    { key: "p", id: "ttt-out-p", label: "Start thawing", value: (r) => r.plan_days + (r.plan_days === 1 ? " day" : " days") + " before cooking" },
    { key: "w", id: "ttt-out-w", label: "In cold water", value: (r) => fmt(r.cold_water_hours, 1) + " hr, water changed every 30 minutes" },
    { key: "n", id: "ttt-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeTurkeyThawTime,
});

// ===================== spec-v1354: fryer oil turnover, life, and annual cost =====================
// dims: in { vat_capacity_lb: M, daily_product_lb: M, absorption_fraction: dimensionless, operating_days: T, oil_price_per_lb: dimensionless } out: { daily_oil_loss_lb: M, turnover_days: T, annual_oil_lb: M, annual_cost: dimensionless, vat_charges_per_year: T^-1 }
export function computeFryerOilTurnover({ vat_capacity_lb = 0, daily_product_lb = 0, absorption_fraction = 0.12, operating_days = 360, oil_price_per_lb = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(vat_capacity_lb > 0)) return { error: "Vat oil capacity must be positive." };
  if (!(daily_product_lb > 0)) return { error: "Daily product weight must be positive." };
  if (!(absorption_fraction > 0 && absorption_fraction <= 1)) return { error: "Oil absorption fraction must be between 0 and 1." };
  if (!(operating_days > 0)) return { error: "Operating days per year must be positive." };
  if (!(oil_price_per_lb >= 0)) return { error: "Oil price cannot be negative." };
  // Turnover runs OPPOSITE to intuition: a busy fryer holds better oil than a slow one.
  const daily_oil_loss_lb = daily_product_lb * absorption_fraction;
  const turnover_days = vat_capacity_lb / daily_oil_loss_lb;
  const annual_oil_lb = daily_oil_loss_lb * operating_days;
  const annual_cost = oil_price_per_lb > 0 ? annual_oil_lb * oil_price_per_lb : null;
  const vat_charges_per_year = annual_oil_lb / vat_capacity_lb;
  if (![daily_oil_loss_lb, turnover_days, annual_oil_lb, vat_charges_per_year].every(Number.isFinite)) return { error: "Fryer oil-turnover math is not a finite value." };
  return {
    daily_oil_loss_lb,
    turnover_days,
    annual_oil_lb,
    annual_cost,
    vat_charges_per_year,
    note: "Fryer oil turnover rate, annual consumption, and annual cost, the numbers that decide whether a filter machine pays for itself. Fried product carries oil out of the vat, roughly 8% of its weight for a naked product and 10% to 15% for a breaded or battered one, and that loss is replaced with fresh oil. The turnover rate is how many days it takes for the replacement to equal the vat's whole charge, and it is the single best predictor of oil life. Turnover is counted in the period the product is entered in -- enter pounds per frying hour and it reads in frying hours, the unit Oklahoma State's FAPC-126 benchmark uses (5 to 12 hours is good; oil past about 20 cannot be kept in condition). It runs opposite to intuition: a busy fryer with a three-day turnover holds better oil than a slow one with a fifteen-day turnover, because the busy fryer constantly dilutes its own degradation products with fresh oil, while a slow fryer degrades on the clock whether or not anything is cooked in it. A 50 lb vat frying 120 lb/day of breaded product at 12% pickup loses 14.4 lb/day, turns over in 50 / 14.4 = 3.5 days, and consumes 14.4 x 360 = 5184 lb/yr, which at $1.10/lb is $5702 a year, a hundred vat charges. The same vat frying 30 lb/day turns over in 13.9 days, and that oil will be dark and smoking long before it has been replaced once. A cost and practice estimate; the polar-materials reading or the operator's discard test governs when oil is actually spent.",
  };
}

export const fryerOilTurnoverExample = { inputs: { vat_capacity_lb: 50, daily_product_lb: 120, absorption_fraction: 0.12, operating_days: 360, oil_price_per_lb: 1.10 } };

KITCHEN_RENDERERS["fryer-oil-turnover"] = _r({
  citation: "Citation: fryer oil turnover from the oil-absorption balance (public food-service and frying-oil management practice; the turnover-rate predictor of oil life is standard in the frying literature), by name. Daily loss = product weight x absorption; turnover = vat capacity / daily loss. A polar-materials reading or the operator's discard test governs when oil is spent.",
  example: fryerOilTurnoverExample.inputs,
  fields: [
    { key: "vat_capacity_lb", label: "Vat oil capacity (lb)", kind: "number" , attrs: { min: "0" } },
    { key: "daily_product_lb", label: "Product fried per day (lb)", kind: "number" , attrs: { min: "0" } },
    { key: "absorption_fraction", label: "Oil absorption fraction (0-1)", kind: "number", whenBlank: 0.12 , attrs: { min: "0" } },
    { key: "operating_days", label: "Operating days per year", kind: "number", whenBlank: 360 , attrs: { min: "0" } },
    { key: "oil_price_per_lb", label: "Oil price ($/lb, 0 to skip the cost)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "d", id: "fryot-out-d", label: "Daily oil loss", value: (r) => fmt(r.daily_oil_loss_lb, 2) + " lb/day" },
    { key: "t", id: "fryot-out-t", label: "Turnover", value: (r) => fmt(r.turnover_days, 1) + " days" },
    { key: "a", id: "fryot-out-a", label: "Annual oil consumption", value: (r) => fmt(r.annual_oil_lb, 0) + " lb/yr (" + fmt(r.vat_charges_per_year, 1) + " vat charges)" },
    { key: "c", id: "fryot-out-c", label: "Annual oil cost", value: (r) => r.annual_cost === null ? "(enter an oil price)" : "$" + fmt(r.annual_cost, 2) },
    { key: "n", id: "fryot-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeFryerOilTurnover,
 attrs: { min: "0" } });

// ===================== spec-v1355: keg yield, pours, and cost per ounce =====================
export const KEG_SIZES_GAL = {
  half_barrel:    { gal: 15.5,  label: "Half barrel (15.5 gal)" },
  quarter_barrel: { gal: 7.75,  label: "Quarter barrel (7.75 gal)" },
  sixth_barrel:   { gal: 5.16,  label: "Sixth barrel (5.16 gal)" },
  full_barrel:    { gal: 31.0,  label: "Full barrel (31 gal)" },
  custom:         { gal: 0,     label: "Custom (enter gallons)" },
};

// dims: in { keg_size: dimensionless, custom_gallons: L^3, serving_oz: L^3, loss_fraction: dimensionless, keg_cost: dimensionless, menu_price: dimensionless } out: { gross_oz: L^3, net_oz: L^3, servings: dimensionless, cost_per_serving: dimensionless, pour_cost_pct: dimensionless, gallons: L^3, revenue_per_keg: dimensionless }
export function computeKegYield({ keg_size = "half_barrel", custom_gallons = 0, serving_oz = 16, loss_fraction = 0.15, keg_cost = 0, menu_price = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Unit / range guard added 2026-09-26 after printed-example probing.
  if (Number(arguments[0]?.serving_oz) > 64) return { error: "Enter the serving in fluid ounces (16), not milliliters." };
  const preset = KEG_SIZES_GAL[keg_size];
  if (!preset) return { error: "Keg size must be a listed barrel size or custom." };
  const gallons = keg_size === "custom" ? custom_gallons : preset.gal;
  if (!(gallons > 0)) return { error: "Keg volume must be positive (enter gallons for a custom size)." };
  if (!(serving_oz > 0)) return { error: "Serving size must be positive." };
  if (!(loss_fraction >= 0 && loss_fraction < 1)) return { error: "Loss fraction must be at least 0 and below 1." };
  if (!(keg_cost > 0)) return { error: "Keg cost must be positive." };
  if (!(menu_price > 0)) return { error: "Menu price per serving must be positive." };
  // The NET number, not the gross one, is what pour cost has to be computed against.
  const gross_oz = gallons * 128;
  const net_oz = gross_oz * (1 - loss_fraction);
  const servings = net_oz / serving_oz;
  const cost_per_serving = keg_cost / servings;
  const pour_cost_pct = cost_per_serving / menu_price * 100;
  const revenue_per_keg = servings * menu_price;
  if (![gross_oz, net_oz, servings, cost_per_serving, pour_cost_pct, revenue_per_keg].every(Number.isFinite)) return { error: "Keg-yield math is not a finite value." };
  return {
    gross_oz,
    net_oz,
    servings,
    cost_per_serving,
    pour_cost_pct,
    revenue_per_keg,
    gallons,
    note: "Servings, cost per pour, and pour cost from a keg, computed against the NET yield rather than the number on paper. A half barrel is 15.5 gallons, which is 15.5 x 128 = 1984 fluid ounces, which on paper is 124 sixteen-ounce pints, and nobody gets 124. Foam at the tap, the first pull of a new keg, line cleaning, the heel left in the keg, and the head on every glass take 10% to 20% off the top, and a poorly balanced draft system takes more. Pricing off the gross number is the mistake this calculation exists to prevent. A $150 half barrel poured as 16 oz pints at a 15% loss nets 1984 x 0.85 = 1686 oz, which is 105.4 pints, so the cost is 150 / 105.4 = $1.42 a pint and the pour cost against a $7 menu price is 20.3%. Now tighten the system: cutting the loss from 15% to 8% yields 114.1 pints, drops the cost to $1.31, and moves the pour cost to 18.8%, which is about $11 of margin per keg from balancing the draft lines rather than raising the price. Balancing the draft lines is where that work happens, and pour cost prices a drink once the cost per ounce is known; this calculation produces that cost per ounce. An operating estimate; the bar's own measured yield over several kegs governs.",
  };
}

export const kegYieldExample = { inputs: { keg_size: "half_barrel", custom_gallons: 0, serving_oz: 16, loss_fraction: 0.15, keg_cost: 150, menu_price: 7 } };

KITCHEN_RENDERERS["keg-yield"] = _r({
  citation: "Citation: keg yield and pour cost from published US keg volumes (half barrel 15.5 gal, quarter 7.75 gal, sixth 5.16 gal, full barrel 31 gal) and the standard 128 fl oz per gallon, by name, with a draft-system loss fraction from public bar-operations practice. Net ounces = gallons x 128 x (1 - loss); pour cost = cost per serving / menu price. The bar's own measured yield over several kegs governs.",
  example: kegYieldExample.inputs,
  fields: [
    { key: "keg_size", label: "Keg size", kind: "select", options: Object.keys(KEG_SIZES_GAL).map((k) => ({ value: k, label: KEG_SIZES_GAL[k].label })) },
    { key: "custom_gallons", label: "Custom keg volume (gal, 0 to use the preset)", kind: "number" },
    { key: "serving_oz", label: "Serving size (oz)", kind: "number", whenBlank: 16 , attrs: { min: "0" } },
    { key: "loss_fraction", label: "Loss fraction (0-1)", kind: "number", default: 0.15 , attrs: { min: "0" } },
    { key: "keg_cost", label: "Keg cost ($)", kind: "number" , attrs: { min: "0" } },
    { key: "menu_price", label: "Menu price per serving ($)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "g", id: "kegy-out-g", label: "Gross volume", value: (r) => fmt(r.gross_oz, 0) + " oz (" + fmt(r.gallons, 2) + " gal)" },
    { key: "e", id: "kegy-out-e", label: "Net volume after loss", value: (r) => fmt(r.net_oz, 0) + " oz" },
    { key: "s", id: "kegy-out-s", label: "Servings per keg", value: (r) => fmt(r.servings, 1) },
    { key: "c", id: "kegy-out-c", label: "Cost per serving", value: (r) => "$" + fmt(r.cost_per_serving, 2) },
    { key: "p", id: "kegy-out-p", label: "Pour cost", value: (r) => fmt(r.pour_cost_pct, 1) + " % (revenue $" + fmt(r.revenue_per_keg, 2) + " per keg)" },
    { key: "n", id: "kegy-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeKegYield,
});

// ===================== spec-v1356: beverage CO2 cylinder duration =====================
// dims: in { cylinder_lb: M, lb_co2_per_keg: M, kegs_per_day: T^-1, reserve_fraction: dimensionless } out: { kegs_per_cylinder: dimensionless, days_of_supply: T, changeout_kegs: dimensionless, changeout_days: T }
export function computeBeverageCo2Duration({ cylinder_lb = 0, lb_co2_per_keg = 1.2, kegs_per_day = 0, reserve_fraction = 0.2 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(cylinder_lb > 0)) return { error: "Cylinder weight must be positive." };
  if (!(lb_co2_per_keg > 0)) return { error: "Pounds of CO2 per keg must be positive." };
  if (!(kegs_per_day > 0)) return { error: "Kegs dispensed per day must be positive." };
  if (!(reserve_fraction >= 0 && reserve_fraction < 1)) return { error: "Reserve fraction must be at least 0 and below 1." };
  // Consumption scales with VOLUME dispensed, not with the number of taps.
  const kegs_per_cylinder = cylinder_lb / lb_co2_per_keg;
  const days_of_supply = kegs_per_cylinder / kegs_per_day;
  const changeout_kegs = kegs_per_cylinder * (1 - reserve_fraction);
  const changeout_days = changeout_kegs / kegs_per_day;
  if (![kegs_per_cylinder, days_of_supply, changeout_kegs, changeout_days].every(Number.isFinite)) return { error: "CO2 duration math is not a finite value." };
  return {
    kegs_per_cylinder,
    days_of_supply,
    changeout_kegs,
    changeout_days,
    note: "How long a beverage CO2 cylinder lasts and when to swap it, from the gas a draft system actually consumes. CO2 leaves the cylinder two ways: it pushes beer out of the keg, and it stays dissolved in the beer that leaves. Both scale with volume dispensed, which is why a two-tap bar and a twelve-tap bar pouring the same number of kegs a year use the same gas. Direct-draw systems at 12 to 14 psi run near one pound of CO2 per half barrel; a long-draw system pushing 30 to 40 psi through a glycol trunk uses considerably more, and blended gas changes the arithmetic again. A 20 lb cylinder on a direct-draw system at 1.2 lb per keg carries 20 / 1.2 = 16.7 kegs, and a bar pouring 2 kegs a day gets 8.3 days out of it. The practical output is the change-out point, because a cylinder run to empty goes flat mid-pour and the regulator loses pressure without warning, so a 20% reserve puts the swap at 13.3 kegs, about 6.7 days. That makes a single 20 lb cylinder a weekly item and the bar needs a second one on the wall, not a phone call. Push the same bar to a long-draw system at 1.5 lb per keg and the cylinder drops to 13.3 kegs: the system design, not the volume, moved the delivery schedule. An operating estimate; a cylinder scale and the gas supplier's measured consumption govern.",
  };
}

export const beverageCo2DurationExample = { inputs: { cylinder_lb: 20, lb_co2_per_keg: 1.2, kegs_per_day: 2, reserve_fraction: 0.20 } };

KITCHEN_RENDERERS["beverage-co2-duration"] = _r({
  citation: "Citation: beverage CO2 cylinder duration from the per-keg gas consumption of a draft system (public draft-beer engineering practice; the Brewers Association Draught Beer Quality Manual is the standard reference), by name. Kegs per cylinder = cylinder weight / lb CO2 per keg; change-out = kegs per cylinder x (1 - reserve). A cylinder scale and the gas supplier's measured consumption govern.",
  example: beverageCo2DurationExample.inputs,
  fields: [
    { key: "cylinder_lb", label: "Cylinder weight (lb of CO2)", kind: "number" , attrs: { min: "0" } },
    { key: "lb_co2_per_keg", label: "CO2 per keg (lb)", kind: "number", whenBlank: 1.2 , attrs: { min: "0" } },
    { key: "kegs_per_day", label: "Kegs dispensed per day", kind: "number" , attrs: { min: "0" } },
    { key: "reserve_fraction", label: "Reserve fraction (0-1)", kind: "number", default: 0.2 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "k", id: "bco2-out-k", label: "Kegs per cylinder", value: (r) => fmt(r.kegs_per_cylinder, 1) },
    { key: "d", id: "bco2-out-d", label: "Days of supply", value: (r) => fmt(r.days_of_supply, 1) + " days" },
    { key: "c", id: "bco2-out-c", label: "Change out at", value: (r) => fmt(r.changeout_kegs, 1) + " kegs (" + fmt(r.changeout_days, 1) + " days)" },
    { key: "n", id: "bco2-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeBeverageCo2Duration,
 attrs: { min: "0" } });

// ===================== spec-v1357: dough ball weight from thickness factor =====================
// dims: in { pan_shape: dimensionless, diameter_in: L, length_in: L, width_in: L, thickness_factor: M L^-2, reference_weight_oz: M, reference_diameter_in: L } out: { pan_area_sqin: L^2, dough_weight_oz: M, scaled_weight_oz: M, reference_area_sqin: L^2 }
export function computeDoughBallScaling({ pan_shape = "round", diameter_in = 0, length_in = 0, width_in = 0, thickness_factor = 0.1, reference_weight_oz = 0, reference_diameter_in = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Unit / range guard added 2026-09-26 after printed-example probing.
  if (Number(arguments[0]?.thickness_factor) > 1) return { error: "The thickness factor is ounces per square inch (about 0.08 to 0.13); check the value." };
  if (pan_shape !== "round" && pan_shape !== "rectangular") return { error: "Pan shape must be round or rectangular." };
  if (!(thickness_factor > 0)) return { error: "Thickness factor must be positive." };
  let pan_area_sqin;
  if (pan_shape === "round") {
    if (!(diameter_in > 0)) return { error: "Pan diameter must be positive." };
    pan_area_sqin = Math.PI * (diameter_in / 2) ** 2;
  } else {
    if (!(length_in > 0 && width_in > 0)) return { error: "Pan length and width must be positive." };
    pan_area_sqin = length_in * width_in;
  }
  if (!(reference_weight_oz >= 0 && reference_diameter_in >= 0)) return { error: "Reference weight and diameter cannot be negative." };
  // Area goes as the SQUARE of the diameter, so scaling a dough ball by diameter runs thin.
  const dough_weight_oz = thickness_factor * pan_area_sqin;
  let scaled_weight_oz = null;
  let reference_area_sqin = null;
  if (reference_weight_oz > 0 && reference_diameter_in > 0) {
    reference_area_sqin = Math.PI * (reference_diameter_in / 2) ** 2;
    scaled_weight_oz = reference_weight_oz * (pan_area_sqin / reference_area_sqin);
  }
  if (![pan_area_sqin, dough_weight_oz].every(Number.isFinite)) return { error: "Dough-ball scaling math is not a finite value." };
  if (scaled_weight_oz !== null && !Number.isFinite(scaled_weight_oz)) return { error: "Dough-ball scaling math is not a finite value." };
  return {
    pan_area_sqin,
    dough_weight_oz,
    scaled_weight_oz,
    reference_area_sqin,
    note: "Dough ball weight for any pan size from a thickness factor, the constant that makes a pizza program repeatable. The thickness factor is dough ounces per square inch of pan, and once a shop knows its crust is right at a factor of 0.10, every pan in the house is one multiplication away: thin crust runs roughly 0.075 to 0.090, a standard hand-tossed 0.095 to 0.11, and a thick or pan style 0.12 and up. The reason to compute rather than eyeball is that area goes as the SQUARE of the diameter. A 16 in pizza is not a third bigger than a 12 in, it is 78% bigger, and a dough ball scaled by diameter comes out visibly thin. At a factor of 0.10 a 16 in pan has an area of pi x 8 x 8 = 201.1 sq in and takes a 20.1 oz ball, a 14 in takes 15.4 oz, a 12 in takes 11.3 oz, and an 18 in takes 25.4 oz. Scaling by diameter instead would have put the 12 in ball at 20.1 x 12 / 16 = 15.1 oz, a third heavy. Given a known-good reference ball and its pan diameter, the second output does the area-ratio conversion directly, so one measured ball produces the whole ladder. A scaling relation, not a recipe; hydration, flour, and the shop's own bake test govern whether the factor is right to begin with.",
  };
}

export const doughBallScalingExample = { inputs: { pan_shape: "round", diameter_in: 12, length_in: 0, width_in: 0, thickness_factor: 0.10, reference_weight_oz: 20.11, reference_diameter_in: 16 } };

KITCHEN_RENDERERS["dough-ball-scaling"] = _r({
  citation: "Citation: dough ball weight from the thickness factor (dough ounces per square inch of pan), standard pizza-industry scaling practice as taught by the American Institute of Baking and the pizza trade press, by name. Round area = pi (d/2)^2, rectangular = L x W; weight = thickness factor x area; scaled weight = reference weight x area ratio. The shop's own bake test governs the factor.",
  example: doughBallScalingExample.inputs,
  fields: [
    { key: "pan_shape", label: "Pan shape", kind: "select", options: [{ value: "round", label: "Round" }, { value: "rectangular", label: "Rectangular" }] },
    { key: "diameter_in", label: "Round pan diameter (in)", kind: "number" , attrs: { min: "0" } },
    { key: "length_in", label: "Rectangular pan length (in)", kind: "number" },
    { key: "width_in", label: "Rectangular pan width (in)", kind: "number" },
    { key: "thickness_factor", label: "Thickness factor (oz per sq in)", kind: "number", whenBlank: 0.1 , attrs: { min: "0" } },
    { key: "reference_weight_oz", label: "Known-good dough ball weight (oz, 0 to skip)", kind: "number" , attrs: { min: "0" } },
    { key: "reference_diameter_in", label: "Diameter of that known-good pan (in, 0 to skip)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "a", id: "dbsc-out-a", label: "Pan area", value: (r) => fmt(r.pan_area_sqin, 1) + " sq in" },
    { key: "w", id: "dbsc-out-w", label: "Dough ball weight", value: (r) => fmt(r.dough_weight_oz, 2) + " oz" },
    { key: "s", id: "dbsc-out-s", label: "Weight scaled from the reference ball", value: (r) => r.scaled_weight_oz === null ? "-" : fmt(r.scaled_weight_oz, 2) + " oz" },
    { key: "n", id: "dbsc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeDoughBallScaling,
});

// ===================== spec-v1358: fermentation and proof time vs temperature (Q10) =====================
// dims: in { reference_time_hr: T, reference_temp_f: T, actual_temp_f: T, q10: dimensionless } out: { predicted_time_hr: T, predicted_time_min: T, ratio: dimensionless, delta_f: T, delta_c: T }
export function computeFermentationTimeQ10({ reference_time_hr = 0, reference_temp_f = 78, actual_temp_f = 78, q10 = 2.0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Unit / range guard added 2026-09-26 after printed-example probing.
  if ([arguments[0]?.reference_temp_f, arguments[0]?.actual_temp_f].some((v) => v !== undefined && (Number(v) < 32 || Number(v) > 140))) return { error: "Fermentation temperatures must be between 32 and 140 deg F; check the unit (deg F)." };
  if (!(reference_time_hr > 0)) return { error: "Reference proof or bulk time must be positive." };
  if (!(q10 > 1)) return { error: "Q10 must be greater than 1." };
  if (!Number.isFinite(reference_temp_f) || !Number.isFinite(actual_temp_f)) return { error: "Temperatures must be finite numbers." };
  // 10 C is 18 F, so a 10 F miss on dough temperature is worth roughly 45% on the clock.
  const delta_f = reference_temp_f - actual_temp_f;
  const delta_c = delta_f * 5 / 9;
  const ratio = Math.pow(q10, delta_c / 10);
  const predicted_time_hr = reference_time_hr * ratio;
  const predicted_time_min = predicted_time_hr * 60;
  const direction = delta_f > 1e-9 ? "colder than reference, so slower" : delta_f < -1e-9 ? "warmer than reference, so faster" : "at the reference temperature";
  if (![delta_f, delta_c, ratio, predicted_time_hr, predicted_time_min].every(Number.isFinite)) return { error: "Q10 fermentation math is not a finite value." };
  return {
    predicted_time_hr,
    predicted_time_min,
    ratio,
    delta_f,
    delta_c,
    direction,
    note: "Bulk fermentation or proof time at today's dough temperature, scaled from the shop's own reference time by the Q10 rule. Q10 is the factor by which a biological rate changes for a 10 degree C change in temperature, and for baker's yeast in the range a bakery actually works in it is close to 2: warm the dough 10 C and it ferments twice as fast, cool it 10 C and it takes twice as long. Ten degrees C is 18 degrees F, which is why a 10 degree F miss on dough temperature is worth roughly 45% on the clock, large enough to blow a production schedule and small enough that it gets ignored. The relation is t = t_reference x Q10 ^ (delta C / 10), where delta C is the shortfall below the reference temperature. A bulk ferment that takes 2.0 hr at 78 F, on a morning when the dough comes off the mixer at 68 F, is 10 F or 5.56 C colder, so the ratio is 2 ^ 0.556 = 1.47 and the ferment runs 2.94 hr, nearly an hour late on a two-hour bulk. Run it the other way and at 88 F the same dough finishes in 1.36 hr, so a schedule built on 2 hours over-proofs it. Between 68 F and 88 F, an ordinary summer-versus-winter swing in an un-air-conditioned bakery, the same dough takes anywhere from 82 to 176 minutes. A scheduling estimate; the dough itself, judged by volume and the poke test, governs when it is ready.",
  };
}

export const fermentationTimeQ10Example = { inputs: { reference_time_hr: 2.0, reference_temp_f: 78, actual_temp_f: 68, q10: 2.0 } };

KITCHEN_RENDERERS["fermentation-time-q10"] = _r({
  citation: "Citation: the Q10 temperature-coefficient rule applied to yeast fermentation, t = t_reference x Q10 ^ (delta C / 10), by name; Q10 near 2.0 for baker's yeast is the value published in the standard baking-science references (Calvel, The Taste of Bread; AIB technical bulletins), cited not mirrored. The dough itself, judged by volume and the poke test, governs when it is ready.",
  example: fermentationTimeQ10Example.inputs,
  fields: [
    { key: "reference_time_hr", label: "Reference proof or bulk time (hr)", kind: "number" , attrs: { min: "0" } },
    { key: "reference_temp_f", label: "Reference dough temperature (F)", kind: "number", whenBlank: 78 },
    { key: "actual_temp_f", label: "Actual dough temperature (F)", kind: "number", whenBlank: 78 },
    { key: "q10", label: "Q10", kind: "number", whenBlank: 2 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "t", id: "ferq-out-t", label: "Predicted time", value: (r) => fmt(r.predicted_time_hr, 2) + " hr (" + fmt(r.predicted_time_min, 0) + " min)" },
    { key: "r", id: "ferq-out-r", label: "Ratio to the reference time", value: (r) => fmt(r.ratio, 3) + " x" },
    { key: "d", id: "ferq-out-d", label: "Temperature difference", value: (r) => fmt(r.delta_f, 1) + " F (" + fmt(r.delta_c, 2) + " C) " + r.direction },
    { key: "n", id: "ferq-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeFermentationTimeQ10,
 attrs: { min: "0" } });

// ===================== spec-v1359: covers and sales per labor hour =====================
// dims: in { covers: dimensionless, labor_hours: T, net_sales: dimensionless, labor_cost: dimensionless } out: { cplh: dimensionless, splh: dimensionless, labor_cost_pct: dimensionless, average_check: dimensionless, labor_per_cover: dimensionless }
export function computeCoversPerLaborHour({ covers = 0, labor_hours = 0, net_sales = 0, labor_cost = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(covers > 0)) return { error: "Covers served must be positive." };
  if (!(labor_hours > 0)) return { error: "Labor hours must be positive." };
  if (!(net_sales > 0)) return { error: "Net sales must be positive." };
  if (!(labor_cost >= 0)) return { error: "Labor cost cannot be negative." };
  // CPLH is menu-price-independent: it measures throughput, which labor % cannot.
  const cplh = covers / labor_hours;
  const splh = net_sales / labor_hours;
  const has_labor_cost = labor_cost > 0;
  const labor_cost_pct = has_labor_cost ? labor_cost / net_sales * 100 : null;
  const average_check = net_sales / covers;
  const labor_per_cover = has_labor_cost ? labor_cost / covers : null;
  if (![cplh, splh, average_check].every(Number.isFinite)) return { error: "Labor-productivity math is not a finite value." };
  return {
    cplh,
    splh,
    labor_cost_pct,
    average_check,
    labor_per_cover,
    note: "Covers per labor hour, sales per labor hour, labor cost percentage, average check, and labor dollars per cover, the five readings that together say whether a shift was staffed right. Labor cost percentage alone cannot answer that, because it moves whenever the menu price moves: raise prices and the percentage falls without a single scheduling change. Covers per labor hour is menu-price-independent, so it measures throughput; sales per labor hour sits in between and is the one that scales across concepts, since a fine-dining room at 2 covers per labor hour on a $90 check can be more productive per hour worked than a diner at 8 covers on a $14 check. A dinner period with 420 covers, 96 labor hours across front and back of house, $12,600 in net sales and $1,680 in labor runs 420 / 96 = 4.38 covers per labor hour, $131.25 in sales per labor hour, a labor cost of 1680 / 12600 = 13.3%, a $30.00 average check, and $4.00 of labor per cover. That 13.3% is strong, and reporting all five together shows what carried it: each labor hour turned 4.4 covers on a $30 check. Cut eight hours from the schedule and covers per labor hour goes to 4.77 and labor to 12.2% -- if the covers still get served, which is the judgment no calculation makes. A management reading; the schedule, the service standard, and the guests waiting at the door govern.",
  };
}

export const coversPerLaborHourExample = { inputs: { covers: 420, labor_hours: 96, net_sales: 12600, labor_cost: 1680 } };

KITCHEN_RENDERERS["covers-per-labor-hour"] = _r({
  citation: "Citation: covers per labor hour and sales per labor hour, the standard restaurant labor-productivity readings (National Restaurant Association operations reporting; standard food-service management texts), by name. CPLH = covers / labor hours; SPLH = net sales / labor hours; labor cost % = labor cost / net sales. A management reading, not a staffing decision.",
  example: coversPerLaborHourExample.inputs,
  fields: [
    { key: "covers", label: "Covers served", kind: "number" , attrs: { min: "0" } },
    { key: "labor_hours", label: "Labor hours worked (hr)", kind: "number" , attrs: { min: "0" } },
    { key: "net_sales", label: "Net sales ($)", kind: "number" },
    { key: "labor_cost", label: "Labor cost ($, 0 to skip the labor lines)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "c", id: "cplh-out-c", label: "Covers per labor hour", value: (r) => fmt(r.cplh, 2) },
    { key: "s", id: "cplh-out-s", label: "Sales per labor hour", value: (r) => "$" + fmt(r.splh, 2) },
    { key: "l", id: "cplh-out-l", label: "Labor cost", value: (r) => r.labor_cost_pct === null ? "(enter the labor cost)" : fmt(r.labor_cost_pct, 1) + " % of net sales" },
    { key: "a", id: "cplh-out-a", label: "Average check", value: (r) => "$" + fmt(r.average_check, 2) },
    { key: "p", id: "cplh-out-p", label: "Labor per cover", value: (r) => r.labor_per_cover === null ? "(enter the labor cost)" : "$" + fmt(r.labor_per_cover, 2) },
    { key: "n", id: "cplh-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeCoversPerLaborHour,
 attrs: { min: "0" } });

// ===================== spec-v1360: par level and order quantity =====================
// dims: in { daily_usage: T^-1, lead_time_days: T, order_cycle_days: T, safety_factor: dimensionless, on_hand: dimensionless, on_order: dimensionless, units_per_case: dimensionless } out: { coverage_days: T, par_level: dimensionless, order_needed: dimensionless, cases: dimensionless, overshoot: dimensionless, ordered_quantity: dimensionless }
export function computeParLevelOrder({ daily_usage = 0, lead_time_days = 0, order_cycle_days = 0, safety_factor = 0.25, on_hand = 0, on_order = 0, units_per_case = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Unit / range guard added 2026-09-26 after printed-example probing.
  if (Number(arguments[0]?.safety_factor) > 3) return { error: "Enter the safety factor as a fraction of usage (0.25 for 25%), not a percent." };
  if (!(daily_usage > 0)) return { error: "Average daily usage must be positive." };
  if (!(lead_time_days >= 0)) return { error: "Lead time cannot be negative." };
  if (!(order_cycle_days > 0)) return { error: "Order cycle must be positive." };
  if (!(safety_factor >= 0)) return { error: "Safety factor cannot be negative." };
  if (!(on_hand >= 0 && on_order >= 0)) return { error: "On-hand and on-order quantities cannot be negative." };
  if (!(units_per_case > 0)) return { error: "Units per case must be positive." };
  // A par covers TWO intervals: the lead time until this order lands, plus the full
  // cycle until the following one does. Sizing to lead time alone is how a walk-in runs dry.
  const coverage_days = lead_time_days + order_cycle_days;
  const par_level = daily_usage * coverage_days * (1 + safety_factor);
  const order_needed = Math.max(0, par_level - on_hand - on_order);
  const cases = Math.ceil(order_needed / units_per_case - 1e-9);
  const ordered_quantity = cases * units_per_case;
  const overshoot = ordered_quantity - order_needed;
  if (![coverage_days, par_level, order_needed, cases, ordered_quantity, overshoot].every(Number.isFinite)) return { error: "Par-level math is not a finite value." };
  return {
    coverage_days,
    par_level,
    order_needed,
    cases,
    ordered_quantity,
    overshoot,
    note: "Par level and the order that brings inventory back up to it, in whole cases. A par is not a minimum and it is not an average: it is the quantity that has to be on the shelf the moment an order is placed so the kitchen does not run out before the NEXT delivery lands. That is two intervals, not one -- the lead time until this order arrives plus the full cycle until the following order arrives -- and sizing a par to lead time alone is the most common way a walk-in runs dry on a Saturday. Par = daily usage x (lead time + order cycle) x (1 + safety factor), and the order is that par less what is on hand and already on order. The last step is what separates this from a spreadsheet: food arrives in cases, so the order is always rounded up, and both the raw shortfall and the whole cases are reported along with the overshoot that the rounding puts in the walk-in as excess. A protein used at 24 lb/day with a 2-day lead time, ordered every 3 days at a 25% safety factor, with 40 lb on hand and nothing on order, covers 5 days, pars at 24 x 5 x 1.25 = 150 lb, needs 110 lb, and orders 11 ten-pound cases with no overshoot. Drop the safety factor to zero and the par falls to 120 lb and the order to 8 cases, which is 30 lb less inventory and a stockout on any day usage runs a quarter above average. A purchasing estimate; the actual usage history and the vendor's delivery reliability govern.",
  };
}

export const parLevelOrderExample = { inputs: { daily_usage: 24, lead_time_days: 2, order_cycle_days: 3, safety_factor: 0.25, on_hand: 40, on_order: 0, units_per_case: 10 } };

KITCHEN_RENDERERS["par-level-order"] = _r({
  citation: "Citation: par level from usage over the coverage window (lead time plus order cycle) with a safety factor, the standard food-service inventory practice taught in the purchasing texts (CIA Purchasing; ServSafe management), by name. Par = daily usage x coverage days x (1 + safety); order = par - on hand - on order, rounded up to whole cases. Actual usage history and vendor reliability govern.",
  example: parLevelOrderExample.inputs,
  fields: [
    { key: "daily_usage", label: "Average daily usage (counting unit)", kind: "number" , attrs: { min: "0" } },
    { key: "lead_time_days", label: "Lead time (days)", kind: "number" , attrs: { min: "0" } },
    { key: "order_cycle_days", label: "Order cycle (days)", kind: "number" , attrs: { min: "0" } },
    { key: "safety_factor", label: "Safety factor (0.25 = 25%)", kind: "number", default: 0.25 , attrs: { min: "0" } },
    { key: "on_hand", label: "Quantity on hand", kind: "number" , attrs: { min: "0" } },
    { key: "on_order", label: "Quantity already on order", kind: "number" },
    { key: "units_per_case", label: "Units per case", kind: "number", whenBlank: 1 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "c", id: "parl-out-c", label: "Coverage window", value: (r) => fmt(r.coverage_days, 1) + " days" },
    { key: "p", id: "parl-out-p", label: "Par level", value: (r) => fmt(r.par_level, 1) + " units" },
    { key: "o", id: "parl-out-o", label: "Order needed", value: (r) => fmt(r.order_needed, 1) + " units" },
    { key: "s", id: "parl-out-s", label: "Cases to order", value: (r) => String(r.cases) + " " + (String(r.cases) === "1" ? "case" : "cases") + " (" + fmt(r.ordered_quantity, 1) + " units)" },
    { key: "v", id: "parl-out-v", label: "Overshoot above par", value: (r) => fmt(r.overshoot, 1) + " units" },
    { key: "n", id: "parl-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeParLevelOrder,
 attrs: { min: "0" } });

// ===================== spec-v1361: time as a public health control window =====================
export const TPHC_WINDOWS = {
  cold_4: { hours: 4, label: "Cold food, 4-hour option (no temperature condition)" },
  cold_6: { hours: 6, label: "Cold food, 6-hour option (must stay at or below 70 F)" },
  hot_4:  { hours: 4, label: "Hot food, 4-hour option (starts at 135 F or above)" },
};

// Parse "HH:MM" (24-hour) or "H:MM am/pm" into minutes past midnight. Returns null on a
// string the reader has not finished typing, so the tile reports a parse error rather
// than a wrong discard time.
function _parseClock(s) {
  const t = String(s || "").trim().toLowerCase();
  const m = t.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    if (m[3] === "pm" && h !== 12) h += 12;
    if (m[3] === "am" && h === 12) h = 0;
  } else if (h > 23) return null;
  return h * 60 + min;
}

function _formatClock(minutes) {
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60 + 1e-9);
  const min = Math.round(wrapped % 60);
  const ampm = h24 < 12 ? "am" : "pm";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return h12 + ":" + String(min).padStart(2, "0") + " " + ampm + (minutes >= 1440 ? " (next day)" : "");
}

// dims: in { mark_time: dimensionless, window_option: dimensionless, start_temp_f: T, ambient_f: T, tau_hr: T } out: { window_hr: T, projected_temp_f: T, time_to_70_hr: T }
export function computeTphcWindow({ mark_time = "10:30", window_option = "cold_6", start_temp_f = 41, ambient_f = 75, tau_hr = 4 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page passes a blank box as null; 0 F is a real reading, so a blank cannot stand in for it.
  if ([start_temp_f, ambient_f].some((x) => x === null || x === "")) return { error: "Enter the starting product and ambient temperatures (F)." };
  const w = TPHC_WINDOWS[window_option];
  if (!w) return { error: "Window option must be the cold 4-hour, cold 6-hour, or hot 4-hour choice." };
  const marked = _parseClock(mark_time);
  if (marked === null) return { error: "Mark time must be a clock time such as 10:30 or 10:30 am." };
  if (!(tau_hr > 0)) return { error: "Product time constant must be positive." };
  if (!Number.isFinite(start_temp_f) || !Number.isFinite(ambient_f)) return { error: "Temperatures must be finite numbers." };
  if (window_option === "hot_4" && start_temp_f < 135) return { error: "The hot-food option starts at 135 F or above." };
  if (window_option !== "hot_4" && start_temp_f > 41) return { error: "The cold-food options start at 41 F or below." };
  // Newtonian approach to room temperature: T(t) = Ta - (Ta - T0) exp(-t/tau).
  const window_hr = w.hours;
  const discard_minutes = marked + window_hr * 60;
  const projected_temp_f = ambient_f - (ambient_f - start_temp_f) * Math.exp(-window_hr / tau_hr);
  let time_to_70_hr = null;
  if (ambient_f > 70 && start_temp_f < 70) {
    time_to_70_hr = -tau_hr * Math.log((ambient_f - 70) / (ambient_f - start_temp_f));
  }
  const six_hour_supportable = window_option !== "cold_6"
    ? "not applicable to this option"
    : (time_to_70_hr === null || time_to_70_hr > window_hr)
      ? "supportable: the product is projected to stay at or below 70 F through the window, subject to the measurement the Food Code still requires"
      : "not supportable: the product is projected to cross 70 F before the window ends, so only the 4-hour option is available";
  if (!Number.isFinite(projected_temp_f)) return { error: "Time-as-a-public-health-control math is not a finite value." };
  if (time_to_70_hr !== null && !Number.isFinite(time_to_70_hr)) return { error: "Time-as-a-public-health-control math is not a finite value." };
  return {
    window_hr,
    discard_time: _formatClock(discard_minutes),
    projected_temp_f,
    time_to_70_hr,
    six_hour_supportable,
    note: "The discard time and the temperature projection behind a Time as a Public Health Control window. The FDA Food Code lets a kitchen hold time/temperature control for safety food with no temperature control if it works to a clock instead of a thermometer: cold food starting at 41 F or below may be held up to four hours and then discarded with no temperature condition, or up to six hours but only if the food never exceeds 70 F during the window, which must be verified by measurement; hot food starting at 135 F or above gets four hours. In every case the food is marked with its start time and discarded at the end, and it may not be returned to refrigeration. The part a wall clock cannot answer is whether a pan will cross 70 F inside six hours, and that depends on the room and on the product's time constant tau, roughly how quickly that pan of that product responds. Warming follows a first-order approach, T(t) = ambient - (ambient - start) x exp(-t / tau). Potato salad marked out of the walk-in at 41 F into a 75 F dining room with tau = 4.0 hr sits at 67.4 F after six hours and does not reach 70 F until 7.7 hr, so the six-hour option is supportable. Move the same pan to a 90 F kitchen line and it crosses 70 F at 3.6 hr, so only the four-hour option is available. This is a projection from the marked time, not a countdown against the wall clock. A projection; the Food Code, the local health authority, and an actual measured product temperature govern.",
  };
}

export const tphcWindowExample = { inputs: { mark_time: "10:30", window_option: "cold_6", start_temp_f: 41, ambient_f: 75, tau_hr: 4.0 } };

KITCHEN_RENDERERS["tphc-window"] = _r({
  citation: "Citation: Time as a Public Health Control, FDA Food Code section 3-501.19 (4-hour and 6-hour options, the 70 F ceiling on the 6-hour option, and the mark-and-discard requirement), cited by section and not reproduced, with the first-order Newtonian warming projection T(t) = ambient - (ambient - start) exp(-t/tau). A projection, never a determination; the local health authority and a measured product temperature govern.",
  example: tphcWindowExample.inputs,
  fields: [
    { key: "mark_time", label: "Mark time (clock time, e.g. 10:30 am)", kind: "text" },
    { key: "window_option", label: "Window option", kind: "select", options: Object.keys(TPHC_WINDOWS).map((k) => ({ value: k, label: TPHC_WINDOWS[k].label })) },
    { key: "start_temp_f", label: "Starting product temperature (F)", kind: "number", required: true },
    { key: "ambient_f", label: "Ambient temperature (F)", kind: "number", required: true, default: 75 },
    { key: "tau_hr", label: "Product time constant tau (hr)", kind: "number", whenBlank: 4 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "d", id: "tphc-out-d", label: "Discard time", value: (r) => r.discard_time + " (" + fmt(r.window_hr, 0) + " hr window)" },
    { key: "t", id: "tphc-out-t", label: "Projected temperature at the end of the window", value: (r) => fmt(r.projected_temp_f, 1) + " F" },
    { key: "s", id: "tphc-out-s", label: "Projected time to reach 70 F", value: (r) => r.time_to_70_hr === null ? "never reaches 70 F at this ambient" : fmt(r.time_to_70_hr, 2) + " hr" },
    { key: "v", id: "tphc-out-v", label: "Six-hour option", value: (r) => r.six_hour_supportable },
    { key: "n", id: "tphc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeTphcWindow,
});

// ===================== spec-v1362: steam kettle heat-up time and steam demand =====================
// dims: in { gallons: L^3, specific_gravity: dimensionless, specific_heat: L^2 T^-2, start_temp_f: T, final_temp_f: T, rated_input_btuh: M L^2 T^-3, jacket_efficiency: dimensionless, latent_heat_btu_lb: L^2 T^-2 } out: { mass_lb: M, heat_btu: M L^2 T^-2, heatup_min: T, steam_per_batch_lb: M, steam_rate_lb_hr: M T^-1, boiler_hp: M L^2 T^-3, heatup_hr: T }
export function computeSteamKettleHeatup({ gallons = 0, specific_gravity = 1.0, specific_heat = 1.0, start_temp_f = 60, final_temp_f = 200, rated_input_btuh = 0, jacket_efficiency = 0.85, latent_heat_btu_lb = 945.6 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // The page's cleared box is not 0 F; an omitted key keeps the 60 F default.
  if (start_temp_f === null || start_temp_f === "") return { error: "Enter the starting temperature (F)." };
  // Unit / range guard added 2026-09-26 after printed-example probing.
  if (Number(arguments[0]?.final_temp_f) > 250) return { error: "A steam-jacketed kettle cannot take product past about 250 deg F; check the final temperature (deg F)." }; if (Number(arguments[0]?.rated_input_btuh) > 0 && Number(arguments[0]?.rated_input_btuh) < 1000) return { error: "Enter the rated input in Btu/hr (a 40 gal kettle is about 130,000), not kW." };
  if (!(gallons > 0)) return { error: "Kettle working volume must be positive." };
  if (!(specific_gravity > 0)) return { error: "Specific gravity must be positive." };
  if (!(specific_heat > 0)) return { error: "Specific heat must be positive." };
  if (!(final_temp_f > start_temp_f)) return { error: "The final temperature must exceed the starting temperature." };
  if (!(rated_input_btuh > 0)) return { error: "Rated heat input must be positive." };
  if (!(jacket_efficiency > 0 && jacket_efficiency <= 1)) return { error: "Jacket efficiency must be between 0 and 1." };
  if (!(latent_heat_btu_lb > 0)) return { error: "Latent heat of steam must be positive." };
  // Kettles are sized on batch volume and boilers on PEAK steam rate, and the peak is the come-up.
  const mass_lb = gallons * 8.34 * specific_gravity;
  const heat_btu = mass_lb * specific_heat * (final_temp_f - start_temp_f);
  const useful_input_btuh = rated_input_btuh * jacket_efficiency;
  const heatup_hr = heat_btu / useful_input_btuh;
  const heatup_min = heatup_hr * 60;
  // The jacket condenses steam for the product AND its losses, so the steam drawn is heat / (latent x efficiency);
  // until 2026-09-26 the tile left the efficiency out and understated the boiler load by that factor.
  const steam_per_batch_lb = heat_btu / (latent_heat_btu_lb * jacket_efficiency);
  const steam_rate_lb_hr = steam_per_batch_lb / heatup_hr;
  const boiler_hp = steam_rate_lb_hr / 34.5;
  if (![mass_lb, heat_btu, heatup_hr, heatup_min, steam_per_batch_lb, steam_rate_lb_hr, boiler_hp].every(Number.isFinite)) return { error: "Steam-kettle math is not a finite value." };
  return {
    mass_lb,
    heat_btu,
    heatup_hr,
    heatup_min,
    steam_per_batch_lb,
    steam_rate_lb_hr,
    boiler_hp,
    note: "Heat-up time for a steam-jacketed kettle and the steam rate the boiler has to deliver while it comes up. The first half is the ordinary sensible-heat relation: mass is gallons x 8.34 x specific gravity, the heat required is mass x specific heat x temperature rise, and the time is that heat divided by the rated input times the jacket efficiency. What makes it worth computing is the second reading. Dividing the same heat by the latent heat of the steam AND the jacket efficiency -- the jacket condenses steam for its own losses too -- gives pounds of steam per batch, and dividing that by the heat-up time gives the pounds per hour the boiler must supply DURING the come-up. Kettles are sized on batch volume and boilers on peak steam rate, and the peak is the come-up, not the simmer, so a kitchen with four kettles that all start at 6 am has a boiler problem that never appears on the equipment schedule. At 15 psig the latent heat of saturated steam is about 945.6 BTU/lb; higher pressure carries slightly less latent heat per pound but a larger temperature difference across the jacket, so it heats faster. A 40 gal kettle of water-like stock from 60 F to 200 F rated at 100,000 BTU/hr with an 85% jacket holds 333.6 lb, needs 46,704 BTU, comes up in 0.55 hr or 33 minutes, and draws 58.1 lb of steam per batch, which is about 106 lb/hr or roughly 3.1 boiler horsepower. Four of them starting together want about 12.3 boiler horsepower for half an hour; stagger the starts and the peak halves. A sizing estimate; the kettle's rated input and the boiler manufacturer's data govern.",
  };
}

export const steamKettleHeatupExample = { inputs: { gallons: 40, specific_gravity: 1.0, specific_heat: 1.0, start_temp_f: 60, final_temp_f: 200, rated_input_btuh: 100000, jacket_efficiency: 0.85, latent_heat_btu_lb: 945.6 } };

KITCHEN_RENDERERS["steam-kettle-heatup"] = _r({
  citation: "Citation: steam-jacketed kettle heat-up from the sensible-heat relation Q = m c dT with 8.34 lb per gallon of water, and steam demand from Q divided by the latent heat of saturated steam at the operating pressure and by the jacket efficiency (about 945.6 BTU/lb at 15 psig per the ASME steam tables), cited by name and not reproduced. Boiler horsepower at 34.5 lb/hr of steam. The kettle's rated input and the boiler manufacturer's data govern.",
  example: steamKettleHeatupExample.inputs,
  fields: [
    { key: "gallons", label: "Kettle working volume (gal)", kind: "number" , attrs: { min: "0" } },
    { key: "specific_gravity", label: "Product specific gravity", kind: "number", whenBlank: 1 , attrs: { min: "0" } },
    { key: "specific_heat", label: "Product specific heat (BTU/lb-F)", kind: "number", whenBlank: 1 , attrs: { min: "0" } },
    { key: "start_temp_f", label: "Starting temperature (F)", kind: "number", required: true },
    { key: "final_temp_f", label: "Final temperature (F)", kind: "number", whenBlank: 200 },
    { key: "rated_input_btuh", label: "Rated heat input (BTU/hr)", kind: "number" , attrs: { min: "0" } },
    { key: "jacket_efficiency", label: "Jacket efficiency (0-1)", kind: "number", whenBlank: 0.85 , attrs: { min: "0" } },
    { key: "latent_heat_btu_lb", label: "Latent heat of steam (BTU/lb)", kind: "number", whenBlank: 945.6 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "m", id: "stkh-out-m", label: "Batch mass", value: (r) => fmt(r.mass_lb, 1) + " lb" },
    { key: "q", id: "stkh-out-q", label: "Heat required", value: (r) => fmt(r.heat_btu, 0) + " BTU" },
    { key: "t", id: "stkh-out-t", label: "Heat-up time", value: (r) => fmt(r.heatup_min, 1) + " min (" + fmt(r.heatup_hr, 2) + " hr)" },
    { key: "s", id: "stkh-out-s", label: "Steam per batch", value: (r) => fmt(r.steam_per_batch_lb, 1) + " lb" },
    { key: "r", id: "stkh-out-r", label: "Peak steam rate during come-up", value: (r) => fmt(r.steam_rate_lb_hr, 1) + " lb/hr (" + fmt(r.boiler_hp, 2) + " boiler hp)" },
    { key: "n", id: "stkh-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeSteamKettleHeatup,
 attrs: { min: "0" } });

// ===================== spec-v1363: hot-holding connected load, demand, and kitchen heat gain =====================
// dims: in { equipment: dimensionless, diversity_factor: dimensionless, voltage: M L^2 T^-3 I^-1, phase: dimensionless } out: { connected_kw: M L^2 T^-3, demand_kw: M L^2 T^-3, demand_amps: I, sensible_btuh: M L^2 T^-3, tons: M L^2 T^-3, diversified_kw: M L^2 T^-3, two_largest_kw: M L^2 T^-3 }
export function computeHotHoldingEnergy({ equipment = [], diversity_factor = 0.65, voltage = 208, phase = "three" } = {}) {
  if (!Array.isArray(equipment) || equipment.length === 0) return { error: "List at least one piece of hot-holding equipment." };
  if (!(Number(diversity_factor) > 0 && Number(diversity_factor) <= 1)) return { error: "Diversity factor must be between 0 and 1." };
  if (!(Number(voltage) > 0)) return { error: "Service voltage must be positive." };
  if (phase !== "single" && phase !== "three") return { error: "Phase must be single or three." };
  let connected_kw = 0;
  const unit_kws = [];
  for (const e of equipment) {
    const kw = Number(e.kw);
    const qty = Number(e.qty);
    if (!Number.isFinite(kw) || !Number.isFinite(qty)) return { error: "Each item needs a numeric kW and quantity." };
    if (kw < 0 || qty < 0) return { error: "Equipment kW and quantity cannot be negative." };
    if (!Number.isInteger(qty)) return { error: "Quantities must be whole numbers." };
    if (kw > 100) return { error: "Enter each unit's rating in kW (1.5), not watts (1,500)." };
    connected_kw += kw * qty;
    for (let i = 0; i < Math.min(qty, 2); i++) unit_kws.push(kw);
  }
  if (!(connected_kw > 0)) return { error: "Total connected load must be positive." };
  // Every watt a holding cabinet draws comes back out as sensible heat: 3412 BTU/hr per kW.
  if (Number(voltage) < 100) return { error: "Enter the service voltage in volts (208), not kV." };
  // NEC 220.56: the demand is never less than the two largest kitchen loads (Electrical Knowhow Example 2:
  // 60 kW x 65% = 39 kW, raised to the 40 kW of the two largest). Until 2026-09-26 the tile had no floor.
  unit_kws.sort((a, b) => b - a);
  const two_largest_kw = (unit_kws[0] || 0) + (unit_kws[1] || 0);
  const diversified_kw = connected_kw * Number(diversity_factor);
  const demand_kw = Math.max(diversified_kw, two_largest_kw);
  const denominator = phase === "three" ? Number(voltage) * Math.sqrt(3) : Number(voltage);
  const demand_amps = demand_kw * 1000 / denominator;
  const sensible_btuh = demand_kw * 3412;
  const tons = sensible_btuh / 12000;
  if (![connected_kw, demand_kw, demand_amps, sensible_btuh, tons].every(Number.isFinite)) return { error: "Hot-holding load math is not a finite value." };
  return {
    connected_kw,
    diversified_kw,
    two_largest_kw,
    demand_kw,
    demand_amps,
    sensible_btuh,
    tons,
    note: "Connected load, diversified demand, feeder amps, and kitchen heat gain from a line of hot-holding equipment, printed from one input list. Steam tables, holding cabinets, heat lamps, and soup wells are thermostatically cycling resistance heat. Connected load is the sum of the nameplates and is the wrong number to size anything by, because the units are never all in their on-cycle at the same moment; diversified demand, typically 0.6 to 0.75 for a mixed holding line, is what the feeder actually sees. The same demand number then does double duty, and that is the whole point: every watt a holding cabinet draws comes back out as sensible heat into the kitchen, so demand kilowatts convert directly to cooling load at 3412 BTU/hr per kilowatt with no efficiency to discount. Kitchens are routinely designed with the electrical load counted and the same load forgotten on the cooling side. Three 1.5 kW steam tables, two 0.5 kW heat lamps, and one 2.0 kW holding cabinet total 7.5 kW connected; at a 0.65 diversity that is 4.875 kW of demand, which on a 208 V three-phase service is 13.5 A and 16,634 BTU/hr, or 1.39 tons. Thirteen and a half amps is a modest feeder; nearly a ton and a half of cooling from six pieces nobody thinks of as heat sources is not, and that is before the fryers, the range, and the dish machine. Note that the exhaust hood captures only the fraction that rises into it, and the holding cabinet's share stays in the room. A load estimate; NEC Article 220 kitchen-equipment demand factors and the equipment nameplates govern the feeder, and the mechanical engineer's load calculation governs the cooling.",
  };
}

export const hotHoldingEnergyExample = {
  inputs: {
    equipment: [
      { name: "steam table", kw: 1.5, qty: 3 },
      { name: "heat lamp", kw: 0.5, qty: 2 },
      { name: "holding cabinet", kw: 2.0, qty: 1 },
    ],
    diversity_factor: 0.65,
    voltage: 208,
    phase: "three",
  },
};

function renderHotHoldingEnergy(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: hot-holding connected load, diversified demand, and kitchen sensible heat gain. Demand = connected kW x diversity factor, never less than the two largest units (NEC 220.56); amps = kW x 1000 / (V x sqrt(3)) three-phase or / V single-phase; heat gain = demand kW x 3412 BTU/hr per kW, the exact electrical-to-thermal conversion. NEC Article 220 kitchen-equipment demand factors and the equipment nameplates govern the feeder; the mechanical engineer's load calculation governs the cooling.";
  attachExampleButton(inputRegion, () => fillExample(hotHoldingEnergyExample.inputs));
  const list = document.createElement("div"); inputRegion.appendChild(list);
  const rows = [];
  for (let i = 0; i < 6; i++) {
    const wrap = document.createElement("div"); wrap.className = "field";
    const tag = "Equipment " + (i + 1) + " ";
    const nF = makeRowField(tag + "name", "hhe-i" + i + "-n", { type: "text", inputmode: "text" });
    const kF = makeRowField(tag + "unit load (kW)", "hhe-i" + i + "-kw", { step: "any", min: "0" });
    const qF = makeRowField(tag + "quantity", "hhe-i" + i + "-q", { step: "any", min: "0" });
    for (const f of [nF, kF, qF]) wrap.appendChild(f.wrap);
    list.appendChild(wrap);
    [nF.input, kF.input, qF.input].forEach((el) => el.addEventListener("input", update));
    rows.push({ n: nF.input, kw: kF.input, q: qF.input });
  }
  const dv = makeNumber("Diversity factor (0-1)", "hhe-dv", { step: "any", min: "0", max: "1" });
  const vt = makeNumber("Service voltage (V)", "hhe-vt", { step: "any", min: "1" });
  dv.input.value = "0.65";
  vt.input.value = "208";
  const ph = makeSelect("Phase", "hhe-ph", [{ value: "three", label: "Three-phase" }, { value: "single", label: "Single-phase" }]);
  for (const f of [dv, vt, ph]) inputRegion.appendChild(f.wrap);
  for (const el of [dv.input, vt.input, ph.select]) el.addEventListener("input", update);
  const oC = makeOutputLine(outputRegion, "Connected load", "hhe-out-c");
  const oD = makeOutputLine(outputRegion, "Diversified demand", "hhe-out-d");
  const oA = makeOutputLine(outputRegion, "Demand amps", "hhe-out-a");
  const oH = makeOutputLine(outputRegion, "Sensible heat gain", "hhe-out-h");
  const oN = makeOutputLine(outputRegion, "Note", "hhe-out-n");
  function fillExample(v) {
    for (let i = 0; i < rows.length; i++) {
      const e = v.equipment[i];
      if (e) { rows[i].n.value = e.name; rows[i].kw.value = e.kw; rows[i].q.value = e.qty; }
    }
    dv.input.value = v.diversity_factor;
    vt.input.value = v.voltage;
    ph.select.value = v.phase;
    update();
  }
  function update() {
    const equipment = rows
      .map((r) => ({ name: r.n.value, kw: Number(r.kw.value) || 0, qty: Number(r.q.value) || 0 }))
      .filter((e) => e.kw > 0 && e.qty > 0);
    const outs = [oC, oD, oA, oH, oN];
    if (equipment.length === 0) { for (const o of outs) o.textContent = "-"; return; }
    const r = computeHotHoldingEnergy({
      equipment,
      diversity_factor: Number(dv.input.value) || 0,
      voltage: Number(vt.input.value) || 0,
      phase: ph.select.value,
    }); stepsFor(outputRegion, inputRegion, ["equipment", "diversity_factor", "voltage", "phase"], r);
    if (r.error) { oC.textContent = r.error; for (const o of [oD, oA, oH, oN]) o.textContent = "-"; return; }
    oC.textContent = fmt(r.connected_kw, 3) + " kW";
    oD.textContent = fmt(r.demand_kw, 3) + " kW";
    oA.textContent = fmt(r.demand_amps, 1) + " A";
    oH.textContent = fmt(r.sensible_btuh, 0) + " BTU/hr (" + fmt(r.tons, 2) + " tons)";
    oN.textContent = r.note;
  }
}
KITCHEN_RENDERERS["hot-holding-energy"] = renderHotHoldingEnergy;

// ===========================================================================
// spec-v1637..v1639: the 2026-09-08 trade-expansion commercial kitchen band.
// Three tiles, all group O. `hood-exhaust` in calc-hvac.js sizes the exhaust
// itself and `mua-tempering-load` conditions the makeup air; neither computes
// the BALANCE between them, which is v1639.

// ============ spec-v1637: grease duct buildup and cleaning interval ============

// dims: in { inspection_interval_months: T, months_since_inspection: T, measured_thickness_um: L, cleaning_trigger_um: L, inspection_point_trigger_um: L, is_designated_point: dimensionless } out: { months_overdue: T, next_inspection_months: T, thickness_margin_um: L, applicable_trigger_um: L, thickness_ratio: dimensionless, inspections_per_year: T^-1, measured_thickness_in: L, trigger_thickness_in: L, clean_to_um: L, cleaning_trigger_um: L, inspection_interval_months: T, inspection_point_trigger_um: L, is_designated_point: dimensionless, measured_thickness_um: L, months_since_inspection: T }
export function computeGreaseDuctCleaningInterval({ inspection_interval_months = 0, months_since_inspection = 0, measured_thickness_um = 0, cleaning_trigger_um = 2000, inspection_point_trigger_um = 3175, is_designated_point = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(inspection_interval_months > 0)) return { error: "The inspection interval must be positive (months) -- monthly for solid fuel, quarterly for high volume, semiannually for moderate, annually for low volume." };
  if (months_since_inspection < 0) return { error: "Months since the last inspection cannot be negative." };
  if (measured_thickness_um < 0) return { error: "The measured grease thickness cannot be negative (micrometres)." };
  if (!(cleaning_trigger_um > 0)) return { error: "The cleaning trigger must be positive (micrometres)." };
  if (!(inspection_point_trigger_um > 0)) return { error: "The fan housing trigger must be positive (micrometres)." };
  if (measured_thickness_um > 0 && measured_thickness_um < 1) return { error: "Enter the grease depth in micrometres (2,000 is 0.078 in), not inches." };
  if (!(is_designated_point === 0 || is_designated_point === 1)) return { error: "The fan-housing flag is 1 or 0." };
  const MONTHS_PER_YEAR = 12;
  const UM_PER_IN = 25400;
  // NFPA 96 12.6.1.1: clean at 2,000 um (0.078 in) in the system and 3,175 um (0.125 in) in a fan housing, and clean
  // to 50 um (0.002 in). Until 2026-09-26 the tile read 50 um as a "designated inspection point trigger".
  const CLEAN_TO_UM = 50;
  const at_designated_point = is_designated_point === 1;
  const applicable_trigger_um = at_designated_point ? inspection_point_trigger_um : cleaning_trigger_um;
  const months_overdue = months_since_inspection - inspection_interval_months;
  const inspection_overdue = months_overdue > 1e-9;
  const next_inspection_months = Math.max(0, -months_overdue);
  const inspections_per_year = MONTHS_PER_YEAR / inspection_interval_months;
  const thickness_margin_um = applicable_trigger_um - measured_thickness_um;
  const thickness_ratio = applicable_trigger_um > 0 ? measured_thickness_um / applicable_trigger_um : null;
  // NFPA 96 states each depth inch-first -- "0.078 in. (2000 um)" -- so a comb reading of
  // exactly 0.078 in (1,981.2 um) must trigger. Judge at the trigger's inch value truncated
  // to the thousandth, as NFPA prints it (2,000 um -> 0.078 in; 3,175 um -> 0.125 in).
  const trigger_judged_um = Math.min(applicable_trigger_um, Math.floor(applicable_trigger_um / UM_PER_IN * 1000 + 1e-9) / 1000 * UM_PER_IN);
  const cleaning_triggered = measured_thickness_um >= trigger_judged_um - 1e-9 * Math.abs(trigger_judged_um);
  const measured_thickness_in = measured_thickness_um / UM_PER_IN;
  const trigger_thickness_in = applicable_trigger_um / UM_PER_IN;
  const outs = [months_overdue, next_inspection_months, applicable_trigger_um, thickness_margin_um, inspections_per_year];
  if (!outs.every(Number.isFinite)) return { error: "Cleaning interval math is not a finite value." };
  const schedule_verdict = inspection_overdue
    ? "INSPECTION OVERDUE by " + fmt(months_overdue, 1) + " months: " + fmt(months_since_inspection, 1) + " months since the last one against " + aFig(fmt(inspection_interval_months, 1)) + " month interval (" + fmt(inspections_per_year, 1) + " a year)"
    : "ON SCHEDULE: " + fmt(months_since_inspection, 1) + " months since the last inspection, with " + fmt(next_inspection_months, 1) + " months to the next at " + aFig(fmt(inspection_interval_months, 1)) + " month interval";
  const measurement_verdict = cleaning_triggered
    ? "CLEAN NOW: " + fmt(measured_thickness_um, 0) + " " + (fmt(measured_thickness_um, 0) === "1" ? "micrometre" : "micrometres") + " (" + fmt(measured_thickness_in, 4) + " in) against " + aFig(fmt(applicable_trigger_um, 0)) + " micrometre trigger" + (at_designated_point ? " in the fan housing" : "") + ", and the surfaces are cleaned to " + CLEAN_TO_UM + " micrometres (0.002 in). THE MEASUREMENT GOVERNS, whatever the schedule says"
    : "Below the trigger at " + fmt(measured_thickness_um, 0) + " " + (fmt(measured_thickness_um, 0) === "1" ? "micrometre" : "micrometres") + " against " + fmt(applicable_trigger_um, 0) + ", with " + fmt(thickness_margin_um, 0) + " to go" + (at_designated_point ? " in the fan housing" : "") + " -- below the NFPA 96 trigger no cleaning is required yet, and the system is still inspected again at the interval";
  return {
    inspection_interval_months, months_since_inspection, months_overdue,
    inspection_overdue, next_inspection_months, inspections_per_year,
    measured_thickness_um, measured_thickness_in, cleaning_trigger_um,
    inspection_point_trigger_um, is_designated_point: at_designated_point ? 1 : 0,
    applicable_trigger_um, trigger_thickness_in, thickness_margin_um, clean_to_um: CLEAN_TO_UM,
    thickness_ratio, cleaning_triggered, schedule_verdict, measurement_verdict,
    note: "NFPA 96 sets the inspection interval by COOKING VOLUME rather than by the size of the kitchen: monthly for solid fuel, quarterly for high volume operations -- twenty four hour cooking, charbroiling, wok cooking -- semiannually for moderate volume, and annually for low volume such as churches, seasonal businesses and day camps. Getting the category right is the whole scheduling decision, and a charbroiler in an otherwise moderate kitchen moves the whole system into the quarterly column. THE SCHEDULE AND THE MEASUREMENT ARE TWO SEPARATE TESTS AND THE MEASUREMENT GOVERNS. An inspection at the interval is required whatever the system looks like, and a cleaning is required whenever the buildup reaches the NFPA 96 depth trigger (2,000 micrometres, 3,175 in a fan housing), whatever the schedule says. A system inspected on time and found at the trigger is cleaned on the spot; a system found clean is still inspected again at the interval. Neither test substitutes for the other, and reporting only the schedule is how a system that needed cleaning in month two gets cleaned in month six. The depth criterion is where the two meet: NFPA 96 calls for cleaning at 2,000 micrometres (0.078 in) of buildup in the system and 3,175 (0.125 in) in a fan housing, and the surfaces are then cleaned down to 50 micrometres (0.002 in) -- 50 is the finish, not a trigger. THE SCOPE TRAP IS THE ONE THAT LEAVES BUILDINGS ON FIRE. Cleaning means the ENTIRE system -- hood, filters, the full length of duct including horizontal runs and every access panel, the fan, and the roof discharge -- and a cleaning that addresses the hood, the filters and the first accessible section of duct has cleaned the part that is easy to reach and left the part that burns. The fan housing and the roof curb accumulate heavily and are routinely skipped, and a certificate that does not say what was cleaned has not said anything. A schedule check and a depth comparison. It does not determine the cooking volume category, which is a judgment about the operation; it does not address the access panel spacing and placement that make a full cleaning possible in the first place, which is a design and installation matter; and it does not cover the fire suppression system, its inspection interval, its nozzle placement relative to the appliances beneath, or the semiannual servicing that is a separate requirement. Cleaning method, chemicals, containment of the runoff, and the certification of the cleaning contractor are all outside it. NFPA 96 as adopted, the authority having jurisdiction, and the certified cleaning contractor govern.",
  };
}
const greaseDuctCleaningIntervalExample = { inputs: { inspection_interval_months: 3, months_since_inspection: 5, measured_thickness_um: 2400, cleaning_trigger_um: 2000, inspection_point_trigger_um: 3175, is_designated_point: 0 } };
KITCHEN_RENDERERS["grease-duct-cleaning-interval"] = _simpleRenderer({
  citation: "Citation: the NFPA 96 inspection intervals by cooking volume, by name -- monthly for solid fuel, quarterly for high volume (24 hour, charbroiling, wok), semiannually for moderate, annually for low volume -- with the NFPA 96 12.6.1.1 depth criteria: clean at 2,000 micrometres (0.078 in) in the system or 3,175 (0.125 in) in a fan housing, and clean to 50 micrometres (0.002 in). The schedule and the measurement are separate tests and the MEASUREMENT GOVERNS. Cleaning scope is the entire system: hood, filters, the full duct, the fan and the roof discharge. NFPA 96 as adopted, the authority having jurisdiction, and the certified cleaning contractor govern.",
  example: greaseDuctCleaningIntervalExample.inputs,
  fields: [
    { key: "inspection_interval_months", label: "Inspection interval for the cooking volume (months)", kind: "number" },
    { key: "months_since_inspection", label: "Months since the last inspection", kind: "number" },
    { key: "measured_thickness_um", label: "Measured grease thickness (micrometres)", kind: "number" },
    { key: "cleaning_trigger_um", label: "General cleaning trigger (micrometres)", kind: "number", default: 2000 },
    { key: "inspection_point_trigger_um", label: "Fan housing cleaning trigger (micrometres; NFPA 96: 3,175)", kind: "number", default: 3175 },
    { key: "is_designated_point", label: "Measured in the exhaust fan housing (1 yes, 0 no)", kind: "number", default: 0, attrs: { step: "1", min: "0", max: "1" } },
  ],
  outputs: [
    { key: "s", id: "gdci-out-s", label: "Against the schedule", value: (r) => r.schedule_verdict },
    { key: "m", id: "gdci-out-m", label: "Against the measurement", value: (r) => r.measurement_verdict },
    { key: "t", id: "gdci-out-t", label: "Trigger in use", value: (r) => fmt(r.applicable_trigger_um, 0) + " " + (fmt(r.applicable_trigger_um, 0) === "1" ? "micrometre" : "micrometres") + " (" + fmt(r.trigger_thickness_in, 4) + " in), the " + (r.is_designated_point ? "fan housing" : "general") + " criterion -- the measurement is " + fmt(r.thickness_ratio, 2) + "x it" },
    { key: "f", id: "gdci-out-f", label: "Inspection frequency", value: (r) => fmt(r.inspections_per_year, 1) + " inspections a year at this interval" },
    { key: "n", id: "gdci-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeGreaseDuctCleaningInterval,
});

// ============ spec-v1638: walk-in door infiltration load ============

// dims: in { door_width_ft: L, door_height_ft: L, full_open_cfm: L^3 T^-1, openings_per_hour: T^-1, seconds_open_each: T, protection_factor: dimensionless, enthalpy_difference_btu_lb: L^2 T^-2, moisture_difference_lb_lb: dimensionless, air_density_lb_ft3: M L^-3 } out: { door_area_ft2: L^2, door_open_factor: dimensionless, effective_cfm: L^3 T^-1, total_load_btuh: M L^2 T^-3, latent_load_btuh: M L^2 T^-3, latent_share_pct: dimensionless, frost_lb_day: M, air_density_lb_ft3: M L^-3, door_height_ft: L, door_width_ft: L, full_open_cfm: L^3 T^-1, load_avoided_btuh: M L^2 T^-3, mass_flow_lb_hr: M T^-1, reduction_pct: dimensionless, sensible_load_btuh: M L^2 T^-3, unprotected_cfm: L^3 T^-1, unprotected_load_btuh: M L^2 T^-3, enthalpy_difference_btu_lb: L^2 T^-2, moisture_difference_lb_lb: dimensionless, openings_per_hour: T^-1, protection_factor: dimensionless, seconds_open_each: T, total_load_tons: M L^2 T^-3 }
export function computeWalkInDoorInfiltration({ door_width_ft = 0, door_height_ft = 0, full_open_cfm = 0, openings_per_hour = 0, seconds_open_each = 0, protection_factor = 1, enthalpy_difference_btu_lb = 0, moisture_difference_lb_lb = 0, air_density_lb_ft3 = 0.0765 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(moisture_difference_lb_lb) * 1061 > Number(enthalpy_difference_btu_lb) * (1 + 1e-9) && Number(enthalpy_difference_btu_lb) > 0) return { error: "The moisture difference carries more latent heat than the whole enthalpy difference entered; the two psychrometric readings are not consistent." };
  // Unit / range guard added 2026-09-26 after printed-example probing.
  if (Number(arguments[0]?.moisture_difference_lb_lb) > 0.05) return { error: "Enter the humidity ratio difference in lb of water per lb of dry air (about 0.005), not grains." }; if (Number(arguments[0]?.openings_per_hour) * Number(arguments[0]?.seconds_open_each) > 3600) return { error: "The door cannot be open more than 3,600 seconds an hour; check openings and seconds." };
  if (!(door_width_ft > 0)) return { error: "Door width must be positive (ft)." };
  if (!(door_height_ft > 0)) return { error: "Door height must be positive (ft)." };
  if (!(full_open_cfm > 0)) return { error: "The fully-open doorway airflow must be positive (cfm) -- from the doorway flow chart for this door size and temperature difference." };
  if (!(openings_per_hour > 0)) return { error: "Openings per hour must be positive." };
  if (!(seconds_open_each > 0)) return { error: "Seconds open per opening must be positive." };
  if (!(protection_factor > 0 && protection_factor <= 1)) return { error: "The doorway protection factor must be greater than zero and no more than one -- 1.0 is no protection, new strip curtains about 0.05 (0.15 to 0.2 worn), an air curtain 0.3 or more (ASHRAE Refrigeration ch. 24)." };
  if (!(enthalpy_difference_btu_lb > 0)) return { error: "The enthalpy difference must be positive (Btu/lb) -- from a psychrometric chart at the two conditions." };
  if (moisture_difference_lb_lb < 0) return { error: "The moisture difference cannot be negative (lb of water per lb of dry air)." };
  if (!(air_density_lb_ft3 > 0)) return { error: "Air density must be positive (lb per cubic foot)." };
  const MIN_PER_HOUR = 60;
  const HOURS_PER_DAY = 24;
  const LATENT_HEAT_BTU_LB = 1061;
  const SECONDS_PER_HOUR = 3600;
  const door_area_ft2 = door_width_ft * door_height_ft;
  // The door open factor is simply the fraction of the hour it stands open.
  const door_open_factor = openings_per_hour * seconds_open_each / SECONDS_PER_HOUR;
  const unprotected_cfm = full_open_cfm * door_open_factor;
  const effective_cfm = unprotected_cfm * protection_factor;
  const mass_flow_lb_hr = effective_cfm * MIN_PER_HOUR * air_density_lb_ft3;
  const total_load_btuh = mass_flow_lb_hr * enthalpy_difference_btu_lb;
  const latent_load_btuh = mass_flow_lb_hr * moisture_difference_lb_lb * LATENT_HEAT_BTU_LB;
  const sensible_load_btuh = total_load_btuh - latent_load_btuh;
  const latent_share_pct = total_load_btuh > 0 ? latent_load_btuh / total_load_btuh * 100 : null;
  const unprotected_load_btuh = total_load_btuh / protection_factor;
  const load_avoided_btuh = unprotected_load_btuh - total_load_btuh;
  const reduction_pct = (1 - protection_factor) * 100;
  const total_load_tons = total_load_btuh / 12000;
  // The moisture that comes in has to leave as frost on the coil, which is
  // what drives the defrost schedule.
  const frost_lb_day = mass_flow_lb_hr * moisture_difference_lb_lb * HOURS_PER_DAY;
  const outs = [door_area_ft2, door_open_factor, effective_cfm, mass_flow_lb_hr, total_load_btuh, latent_load_btuh];
  if (!outs.every(Number.isFinite)) return { error: "Door infiltration math is not a finite value." };
  const protection_verdict = protection_factor >= 1
    ? "NO DOORWAY PROTECTION: the full " + fmt(unprotected_load_btuh, 0) + " Btu/h crosses the doorway. New strip curtains pass about 5 percent of it and worn ones 15 to 20 (ASHRAE: effectiveness 0.95 new, 0.8 to 0.85 in service); an air curtain passes 30 percent or more."
    : "PROTECTION AT " + fmt(protection_factor, 2) + ": " + fmt(total_load_btuh, 0) + " Btu/h passes against " + fmt(unprotected_load_btuh, 0) + " unprotected -- " + fmt(reduction_pct, 0) + " percent avoided, " + fmt(load_avoided_btuh, 0) + " Btu/h, for the cost of a curtain";
  return {
    door_width_ft, door_height_ft, door_area_ft2, full_open_cfm, openings_per_hour,
    seconds_open_each, door_open_factor, unprotected_cfm, protection_factor,
    effective_cfm, air_density_lb_ft3, mass_flow_lb_hr, enthalpy_difference_btu_lb,
    total_load_btuh, total_load_tons, moisture_difference_lb_lb, latent_load_btuh,
    sensible_load_btuh, latent_share_pct, unprotected_load_btuh, load_avoided_btuh,
    reduction_pct, frost_lb_day, protection_verdict,
    note: "The stack effect through an open walk-in door is powerful because the density difference across it is large: cold dense air pours out along the floor while warm humid air flows in above, and the exchange runs continuously for as long as the door stands open. THE DOOR OPEN FACTOR IS JUST THE FRACTION OF THE HOUR THE DOOR IS OPEN, and it is where a busy kitchen diverges from a design assumption -- sixty openings an hour at twenty seconds each is a third of the hour, and a door propped open during a delivery is a hundred percent of it. On a box of ordinary size the door load at that duty commonly rivals or exceeds the product and transmission loads combined, which is why it is worth calculating rather than assuming. A LARGE SHARE OF THE FREEZER DOOR LOAD IS LATENT -- commonly a third to a half of it by enthalpy, and the share is computed here rather than asserted, because it depends entirely on the two conditions -- and that share is the part with consequences beyond the compressor. The moisture carried in with the warm air does not simply add heat: it condenses and freezes on the evaporator coil, which blocks airflow, which raises the defrost frequency, and every defrost cycle puts heat back into the box that the compressor then has to remove again. The frost accumulation is reported here in pounds per day for that reason -- it is the number that explains a coil that ices between defrosts and a box that cannot hold temperature on a hot day. DOORWAY PROTECTION IS THE CHEAPEST INTERVENTION ON THE LIST. New strip curtains pass about five percent of the unprotected load and worn ones fifteen to twenty (ASHRAE), an air curtain thirty or more, so the avoided load is most of it -- and cutting infiltration by that much cuts the frost accumulation by roughly the same, which lengthens the interval between defrosts and compounds the saving. The word new is doing work: strips that are torn, missing, curled, or hung too short pass far more than even the worn figure, and a curtain nobody has looked at in two years is not the curtain in the calculation. A steady-state estimate from a doorway airflow the reader takes from the ASHRAE doorway flow relations or the manufacturer's data for the door size and temperature difference, with the enthalpy and moisture differences read off a psychrometric chart at the two conditions. It does not compute that doorway airflow, which depends on the door height, the density ratio, and the flow regime; it does not model the transient at each opening, the time the air curtain takes to re-establish, or the mixing that a heavily trafficked doorway produces. It does not size the refrigeration system, which needs the transmission, product, lighting, motor, personnel and defrost loads alongside this one, and it does not evaluate the defrost strategy, the coil, or the anti-sweat and floor heat that a freezer door needs. ASHRAE's refrigeration handbook, the box and door manufacturer's data, and the refrigeration designer govern.",
  };
}
const walkInDoorInfiltrationExample = { inputs: { door_width_ft: 4, door_height_ft: 7, full_open_cfm: 2100, openings_per_hour: 60, seconds_open_each: 20, protection_factor: 1, enthalpy_difference_btu_lb: 24.5, moisture_difference_lb_lb: 0.0092, air_density_lb_ft3: 0.0765 } };
KITCHEN_RENDERERS["walk-in-door-infiltration"] = _simpleRenderer({
  citation: "Citation: the walk-in doorway infiltration relations by name -- the door open factor is the fraction of the hour the door stands open (openings x seconds / 3,600); the effective airflow is the fully-open doorway flow times that factor times the doorway protection factor; the load is that airflow x 60 x air density x the enthalpy difference, with the latent share as the moisture difference x 1,061 Btu per lb. The fully-open doorway flow comes from the ASHRAE doorway flow relations or the manufacturer's data, and the enthalpy and moisture differences from a psychrometric chart. Protection factors (the share that still gets through) run about 0.05 for new strip curtains, rising to 0.15 to 0.2 as they wear (ASHRAE Refrigeration ch. 24: effectiveness 0.95 new, 0.8 to 0.85 in service), and 0.3 or more for an air curtain; ASHRAE also applies a doorway flow factor of 0.8 above an 11 C (20 F) difference, which the full-open airflow entered here should carry. ASHRAE's refrigeration handbook, the box and door manufacturer's data, and the refrigeration designer govern.",
  example: walkInDoorInfiltrationExample.inputs,
  fields: [
    { key: "door_width_ft", label: "Door width (ft)", kind: "number" },
    { key: "door_height_ft", label: "Door height (ft)", kind: "number" },
    { key: "full_open_cfm", label: "Fully-open doorway airflow (cfm)", kind: "number" },
    { key: "openings_per_hour", label: "Openings per hour", kind: "number" },
    { key: "seconds_open_each", label: "Seconds open each time (s)", kind: "number" },
    { key: "protection_factor", label: "Doorway protection factor (1.0 none)", kind: "number", default: 1 },
    { key: "enthalpy_difference_btu_lb", label: "Enthalpy difference (Btu per lb of dry air)", kind: "number" },
    { key: "moisture_difference_lb_lb", label: "Moisture difference (lb water per lb dry air)", kind: "number" },
    { key: "air_density_lb_ft3", label: "Air density (lb per cu ft)", kind: "number", default: 0.0765 },
  ],
  outputs: [
    { key: "d", id: "wdi-out-d", label: "Door open factor", value: (r) => fmt(r.door_open_factor, 3) + " -- " + fmt(r.openings_per_hour, 0) + " " + (fmt(r.openings_per_hour, 0) === "1" ? "opening" : "openings") + " of " + fmt(r.seconds_open_each, 0) + " s is " + fmt(r.door_open_factor * 100, 0) + "% of the hour, through " + fmt(r.door_area_ft2, 0) + " sq ft of door" },
    { key: "q", id: "wdi-out-q", label: "Effective infiltration", value: (r) => fmt(r.effective_cfm, 0) + " cfm, " + fmt(r.mass_flow_lb_hr, 0) + " lb of air an hour" },
    { key: "l", id: "wdi-out-l", label: "Infiltration load", value: (r) => fmt(r.total_load_btuh, 0) + " Btu/h (" + fmt(r.total_load_tons, 2) + " tons) -- " + fmt(r.latent_load_btuh, 0) + " of it LATENT, " + fmt(r.latent_share_pct, 0) + "%" },
    { key: "p", id: "wdi-out-p", label: "Doorway protection", value: (r) => r.protection_verdict },
    { key: "f", id: "wdi-out-f", label: "Frost on the coil", value: (r) => fmt(r.frost_lb_day, 1) + " lb of water a day arrives as frost -- which blocks the coil, drives the defrost frequency, and puts that heat back in each cycle" },
    { key: "n", id: "wdi-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeWalkInDoorInfiltration,
});

// ============ spec-v1639: kitchen exhaust and makeup air balance ============

// dims: in { hood_exhaust_cfm: L^3 T^-1, other_exhaust_cfm: L^3 T^-1, dedicated_makeup_cfm: L^3 T^-1, intended_transfer_cfm: L^3 T^-1, building_leakage_cfm_per_pa: M^-1 L^4 T, door_width_ft: L, door_height_ft: L, door_closer_force_lbf: M L T^-2 } out: { total_exhaust_cfm: L^3 T^-1, deficit_cfm: L^3 T^-1, deficit_percent: dimensionless, uncontrolled_cfm: L^3 T^-1, makeup_shortfall_cfm: L^3 T^-1, door_force_lbf: M L T^-2, door_total_force_lbf: M L T^-2, dedicated_makeup_cfm: L^3 T^-1, door_area_ft2: L^2, door_closer_force_lbf: M L T^-2, door_height_ft: L, door_width_ft: L, egress_limit_lbf: M L T^-2, hood_exhaust_cfm: L^3 T^-1, intended_transfer_cfm: L^3 T^-1, other_exhaust_cfm: L^3 T^-1, pressure_psf: M L^-1 T^-2, knob_factor: dimensionless, pressure_inwc: M L^-1 T^-2, pressure_pa: M L^-1 T^-2, building_leakage_cfm_per_pa: M^-1 L^4 T }
export function computeKitchenMakeupAirDeficit({ hood_exhaust_cfm = 0, other_exhaust_cfm = 0, dedicated_makeup_cfm = 0, intended_transfer_cfm = 0, building_leakage_cfm_per_pa = 0, door_width_ft = 3, door_height_ft = 7, door_closer_force_lbf = 8 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (door_closer_force_lbf < 0) return { error: "The door closer force cannot be negative (lbf)." };
  if (!(Number(arguments[0]?.door_width_ft ?? 3) > 0.5)) return { error: "Enter the door width in feet (3), wider than the 3 in knob offset." };
  if (!(hood_exhaust_cfm > 0)) return { error: "Hood exhaust must be positive (cfm)." };
  if (other_exhaust_cfm < 0) return { error: "Other exhaust cannot be negative (cfm)." };
  if (dedicated_makeup_cfm < 0) return { error: "Dedicated makeup air cannot be negative (cfm)." };
  if (intended_transfer_cfm < 0) return { error: "The intended transfer air cannot be negative (cfm)." };
  if (building_leakage_cfm_per_pa < 0) return { error: "The building leakage coefficient cannot be negative." };
  if (!(door_width_ft > 0)) return { error: "Door width must be positive (ft)." };
  if (!(door_height_ft > 0)) return { error: "Door height must be positive (ft)." };
  const LBF_PER_PSF_SQFT = 1;
  const PA_PER_PSF = 4.4482216152605 / (0.3048 * 0.3048);
  const EGRESS_DOOR_LIMIT_LBF = 30;
  const total_exhaust_cfm = hood_exhaust_cfm + other_exhaust_cfm;
  const deficit_cfm = total_exhaust_cfm - dedicated_makeup_cfm;
  const deficit_percent = total_exhaust_cfm > 0 ? deficit_cfm / total_exhaust_cfm * 100 : 0;
  // Some deficit is deliberate, drawing air from the dining room so odours
  // stay in the kitchen. What is left comes through the envelope and the flues.
  const uncontrolled_cfm = deficit_cfm - intended_transfer_cfm;
  const makeup_shortfall_cfm = Math.max(0, uncontrolled_cfm);
  const balanced = deficit_cfm <= intended_transfer_cfm;
  // A tight building turns a modest deficit into a large negative pressure,
  // and the door is where it becomes a code question.
  const pressure_pa = building_leakage_cfm_per_pa > 0 ? makeup_shortfall_cfm / building_leakage_cfm_per_pa : null;
  const pressure_psf = pressure_pa === null ? null : pressure_pa / PA_PER_PSF;
  const door_area_ft2 = door_width_ft * door_height_ft;
  // The pressure acts at the door's centroid and the user pulls at the knob, about 3 in from the latch edge:
  // F = A dP W / (2 (W - d)), the NFPA 92 / Klote relation. Until 2026-09-26 the tile used the whole A x dP,
  // about 1.8x the force at the knob.
  const knob_factor = door_width_ft / (2 * (door_width_ft - 0.25));
  const door_force_lbf = pressure_psf === null ? null : pressure_psf * door_area_ft2 * LBF_PER_PSF_SQFT * knob_factor;
  // NFPA 92 / NFPA 101 put the CLOSER inside the 30 lbf: F = Fdc + the pressure
  // term (CED / Bhatia). Until 2026-10-01 only the pressure term was checked, so
  // 29.8 lbf at 0.50 in wc read OK where a 6 to 14 lb closer makes it 36 to 44.
  //
  // Which is why the parameter defaults to 8 lbf and not 0 (2026-11-26). The
  // page prefills 8 and the worked example sends 8; the parameter defaulted to
  // 0, so a CALLER WHO OMITTED IT re-opened exactly the defect above -- the
  // closer dropped out of the sum and a door at 29.8 lbf of pressure read OK.
  // Omitting a closer force is not a claim that there is no closer, and the
  // conservative reading of silence on an EGRESS door is that one is fitted: an
  // over-assumed closer gives a false "NOT OK", which is the safe failure, while
  // a missing one gives a false "OK" on a door nobody can open. A door with no
  // closer is stated as 0.
  const door_total_force_lbf = door_force_lbf === null ? null : door_force_lbf + door_closer_force_lbf;
  // NFPA 96 8.3.1 and UMC 511.3 cap the kitchen's negative pressure at 0.02 in wc
  // (about 5 Pa); IMC 508.1 itself only asks makeup air about equal to exhaust.
  const pressure_inwc = pressure_pa === null ? null : pressure_pa / 249.089;
  const negative_pressure_ok = pressure_inwc === null ? null : pressure_inwc <= 0.02 + 1e-9 * Math.abs(0.02);
  const door_force_ok = door_total_force_lbf === null ? null : door_total_force_lbf <= EGRESS_DOOR_LIMIT_LBF + 1e-9 * Math.abs(EGRESS_DOOR_LIMIT_LBF);
  const outs = [total_exhaust_cfm, deficit_cfm, deficit_percent, uncontrolled_cfm, makeup_shortfall_cfm];
  if (!outs.every(Number.isFinite)) return { error: "Makeup air balance math is not a finite value." };
  // More makeup than exhaust is not "balanced": the kitchen runs positive and pushes its air into the dining room.
  const balance_verdict = deficit_cfm < -1e-9 * total_exhaust_cfm
    ? "SURPLUS OF " + fmt(-deficit_cfm, 0) + " CFM: dedicated makeup exceeds the exhaust, so the kitchen runs POSITIVE and pushes heat, grease and odours toward the dining room. A kitchen is kept slightly negative; trim the makeup air."
    : balanced
    ? "BALANCED within the intended transfer: " + aFig(fmt(deficit_cfm, 0)) + " cfm deficit against " + fmt(intended_transfer_cfm, 0) + " cfm of transfer air the design intends to draw from the dining room"
    : "SHORT BY " + fmt(makeup_shortfall_cfm, 0) + " CFM: " + aFig(fmt(deficit_cfm, 0)) + " cfm deficit (" + fmt(deficit_percent, 0) + "% of exhaust) less " + fmt(intended_transfer_cfm, 0) + " cfm of intended transfer. That air comes through the envelope, under doors, and down any flue that will pass it";
  const door_verdict = door_force_lbf === null
    ? "Enter the building leakage coefficient to turn the shortfall into a pressure and a door force."
    : door_force_ok
      ? "DOOR FORCE OK: about " + fmt(door_total_force_lbf, 1) + " lbf with the closer (" + fmt(door_force_lbf, 1) + " from pressure) on " + aFig(fmt(door_width_ft, 1)) + " by " + fmt(door_height_ft, 1) + " ft door at " + fmt(pressure_pa, 1) + " Pa, inside the " + fmt(EGRESS_DOOR_LIMIT_LBF, 0) + " lbf egress limit"
      : "DOOR FORCE OVER THE EGRESS LIMIT: about " + fmt(door_total_force_lbf, 1) + " lbf with the closer (" + fmt(door_force_lbf, 1) + " from pressure) on " + aFig(fmt(door_width_ft, 1)) + " by " + fmt(door_height_ft, 1) + " ft door at " + fmt(pressure_pa, 1) + " Pa, against " + aFig(fmt(EGRESS_DOOR_LIMIT_LBF, 0)) + " lbf limit. An exterior door people cannot open is a life safety problem before it is a comfort one";
  return {
    hood_exhaust_cfm, other_exhaust_cfm, total_exhaust_cfm, dedicated_makeup_cfm,
    deficit_cfm, deficit_percent, intended_transfer_cfm, uncontrolled_cfm,
    makeup_shortfall_cfm, balanced, building_leakage_cfm_per_pa, pressure_pa,
    pressure_psf, pressure_inwc, negative_pressure_ok, knob_factor, door_width_ft, door_height_ft, door_area_ft2, door_force_lbf, door_total_force_lbf, door_closer_force_lbf,
    door_force_ok, egress_limit_lbf: EGRESS_DOOR_LIMIT_LBF, balance_verdict, door_verdict,
    note: "Every cubic foot a kitchen exhausts has to come back in from somewhere, and the deficit between exhaust and dedicated makeup air is the quantity that decides where. SOME DEFICIT IS INTENTIONAL: a kitchen is deliberately kept slightly negative to the dining room so odours and grease-laden air stay where they belong, and a small transfer across that boundary is design rather than fault. What matters is the part NOT accounted for, because that air comes through the building envelope, under exterior doors, and down any flue that will pass it -- and the flue is the one that matters. THE CONSEQUENCES ARRIVE IN AN ORDER. A modest deficit in a tight building produces a large negative pressure, because pressure is the deficit divided by how leaky the building is, and a well-sealed building has very little leakage to work with. That pressure shows up first as door opening force: an exterior door in a tight negative building can exceed the thirty pound egress limit, which is a life safety problem before it is a comfort one and which an inspector can measure. Next it shows up as combustion appliance backdrafting -- a water heater or a boiler in or near the kitchen can spill flue gases into the space, and the test is done at worst case with every exhaust fan running and every makeup path closed. Then other exhaust systems reverse: restroom fans stop exhausting and start blowing restroom air into the restrooms. AND THE HOOD ITSELF STOPS WORKING, which is the consequence people least expect. A hood starved of makeup air cannot move its rated exhaust -- the fan is on a system curve, and raising the resistance by making the room negative moves it back along that curve -- so capture degrades and grease-laden vapour escapes into the space. A kitchen with a capture problem is often a makeup air problem wearing a hood problem's clothes, and adding fan speed to a starved hood makes the negative pressure worse rather than better. The fix is makeup air, and the amount is the deficit less the intended transfer. An air balance, not a design. It does not size the hood or its exhaust, which follows from the appliance line-up and the hood style (hood-exhaust sizes it); it does not size or select the makeup air unit, temper it, or compute the heating and cooling that tempering requires, which on a cold day is a very large load; and it does not distribute the makeup air, which matters as much as its quantity -- makeup air delivered as a draft across the cooking surface disrupts capture as effectively as having none. The leakage coefficient is a crude single-parameter model of a building, and a measured blower-door result is the only sound source for it. It does not perform the combustion safety test, which is a field measurement. The applicable mechanical code, the hood and makeup air manufacturers' data, a measured air balance, and the mechanical designer govern.",
  };
}
const kitchenMakeupAirDeficitExample = { inputs: { hood_exhaust_cfm: 6000, other_exhaust_cfm: 0, dedicated_makeup_cfm: 4800, intended_transfer_cfm: 400, building_leakage_cfm_per_pa: 120, door_width_ft: 3, door_height_ft: 7, door_closer_force_lbf: 8 } };
KITCHEN_RENDERERS["kitchen-makeup-air-deficit"] = _simpleRenderer({
  citation: "Citation: the kitchen air balance identities by name -- deficit = total exhaust - dedicated makeup air; the uncontrolled shortfall is that deficit less the intended transfer from adjacent space; the negative pressure is the shortfall over the building's leakage coefficient; and the door force is the closer force plus that pressure times the door area times W / (2 (W - d)) at the knob, against the 30 lbf egress limit. It balances air, it does not size a hood or a makeup air unit or temper it. The leakage coefficient is a crude single-parameter building model and a measured blower-door result is the only sound source for it. The applicable mechanical code, the hood and makeup air manufacturers' data, a measured air balance, and the mechanical designer govern.",
  example: kitchenMakeupAirDeficitExample.inputs,
  fields: [
    { key: "hood_exhaust_cfm", label: "Hood exhaust total (cfm)", kind: "number" },
    { key: "other_exhaust_cfm", label: "Other exhaust in the space (cfm)", kind: "number", default: 0 },
    { key: "dedicated_makeup_cfm", label: "Dedicated makeup air (cfm)", kind: "number" },
    { key: "intended_transfer_cfm", label: "Intended transfer from adjacent space (cfm)", kind: "number" },
    { key: "building_leakage_cfm_per_pa", label: "Building leakage (cfm per Pa, 0 to skip)", kind: "number" },
    { key: "door_width_ft", label: "Exterior door width (ft)", kind: "number", default: 3 },
    { key: "door_height_ft", label: "Exterior door height (ft)", kind: "number", default: 7 },
    { key: "door_closer_force_lbf", label: "Door closer force (lbf; counted inside the 30 lbf egress limit)", kind: "number", default: 8 },
  ],
  outputs: [
    { key: "e", id: "kmad-out-e", label: "Exhaust against makeup", value: (r) => fmt(r.total_exhaust_cfm, 0) + " cfm out against " + fmt(r.dedicated_makeup_cfm, 0) + " cfm in -- " + aFig(fmt(Math.abs(r.deficit_cfm), 0)) + (r.deficit_cfm < 0 ? " cfm SURPLUS, " : " cfm deficit, ") + fmt(Math.abs(r.deficit_percent), 0) + "% of exhaust" },
    { key: "b", id: "kmad-out-b", label: "Balance", value: (r) => r.balance_verdict },
    { key: "p", id: "kmad-out-p", label: "Negative pressure", value: (r) => r.pressure_pa === null ? "(no leakage coefficient entered)" : fmt(r.pressure_pa, 1) + " Pa (" + fmt(r.pressure_inwc, 3) + " in wc) from " + fmt(r.makeup_shortfall_cfm, 0) + " cfm through a building that leaks " + fmt(r.building_leakage_cfm_per_pa, 0) + " cfm per Pa -- " + (r.negative_pressure_ok ? "within" : "OVER") + " the 0.02 in wc kitchen limit of UMC 511.3.1 / NFPA 96 (the IMC sets none; the adopted code governs)" },
    { key: "d", id: "kmad-out-d", label: "Door opening force", value: (r) => r.door_verdict },
    { key: "f", id: "kmad-out-f", label: "The fix", value: (r) => r.balanced ? "no additional makeup air indicated by the balance" : fmt(r.makeup_shortfall_cfm, 0) + " cfm of makeup air -- and note a starved hood cannot move its rated exhaust, so capture degrades and adding fan speed makes the pressure worse" },
    { key: "n", id: "kmad-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeKitchenMakeupAirDeficit,
});

// ===================== spec-v2055: coffee brew ratio =====================
// A "cup" on a drip coffee maker is 5 fl oz, not 8, so a 12-cup pot holds
// 1,774 mL and not 2,840 -- which is why a scoop-per-cup habit built on an
// 8 oz cup brews weak. The ratio is water to coffee BY WEIGHT and is an input,
// not a constant: home brewers run 1:15 to 1:18 and it is a preference, not a
// property. Strength in grams per litre is the same ratio in the unit the
// Specialty Coffee Association states its golden cup in, 55 g/L.
// dims: in { cups: dimensionless, cup_floz: L^3, ratio: dimensionless } out: { water_g: M, coffee_g: M, strength_g_per_l: M L^-3 }
export function computeCoffeeBrewRatio({ cups, cup_floz = 5, ratio = 16 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (cups == null || cups === "") return { error: "Enter how many cups the pot is being filled to." };
  const n = Number(cups);
  if (!(n > 0)) return { error: "Cups must be positive." };
  const oz = Number(cup_floz);
  if (!(oz > 0)) return { error: "Water per cup must be positive (fl oz)." };
  const r = Number(ratio);
  if (!(r > 0)) return { error: "The water-to-coffee ratio must be positive." };
  // Water at room temperature is 1.0 g/mL to within a few tenths of a percent,
  // so the millilitres and the grams are the same number here.
  const water_g = n * oz * 29.5735295625;
  const coffee_g = water_g / r;
  const strength_g_per_l = 1000 / r;
  return {
    water_g, coffee_g, strength_g_per_l,
    note: "A drip maker's cup is 5 fl oz, not 8, so " + fmt(n, 0) + (fmt(n, 0) === "1" ? " cup is " : " cups is ") + fmt(water_g, 0) + " mL of water -- check the pot's own markings, since some makers use 6. At 1 to " + fmt(r, 1) + " by weight that is " + fmt(coffee_g, 1) + " g of coffee, about " + fmt(coffee_g / 5.3, 1) + " level tablespoons at roughly 5.3 g each, which moves with the grind and the bean; a scale is the only way to repeat a brew. The strength works out at " + fmt(strength_g_per_l, 1) + " g per litre against the Specialty Coffee Association's golden cup of 55 g/L, which is a ratio of 1 to 18.2.",
  };
}

export const coffeeBrewRatioExample = { inputs: { cups: 12, cup_floz: 5, ratio: 16 } };

KITCHEN_RENDERERS["coffee-brew-ratio"] = _simpleRenderer({
  citation: "Citation: the brew ratio is arithmetic -- water weight divided by the ratio. The Specialty Coffee Association's golden cup strength, 55 g of coffee per litre of water, is named as the reference a ratio can be checked against. First principles.",
  example: coffeeBrewRatioExample.inputs,
  fields: [
    { key: "cups", label: "Cups the pot is filled to", kind: "number", attrs: { step: "any", min: "0" } },
    { key: "cup_floz", label: "Water per cup (fl oz)", kind: "number", default: 5, attrs: { step: "any", min: "0" } },
    { key: "ratio", label: "Water to coffee by weight (1 to this)", kind: "number", default: 16, attrs: { step: "any", min: "0" } },
  ],
  outputs: [
    { key: "c", id: "cbr-out-c", label: "Coffee", value: (r) => fmt(r.coffee_g, 1) + " g" },
    { key: "w", id: "cbr-out-w", label: "Water", value: (r) => fmt(r.water_g, 0) + " g (the same number in mL)" },
    { key: "s", id: "cbr-out-s", label: "Strength", value: (r) => fmt(r.strength_g_per_l, 1) + " g per litre of water" },
    { key: "n", id: "cbr-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeCoffeeBrewRatio,
});
