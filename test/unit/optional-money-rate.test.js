// A price box held thirteen tiles hostage until 2026-12-08: every one of them
// answered a physical question (pounds of powder, cfm of exhaust, lb/hr of
// blowdown) and multiplied one line by a rate the asker rarely knows, so
// build-field-index measured the rate as REQUIRED and the agent door asked for
// it before answering. Relabelling the box alone would have been worse than the
// ask, because each compute returned a bare 0 and the page then printed "$0" --
// a real figure beside a real kWh, reading as free to run. The fix is the whole
// pattern: the compute returns null for the money line when the rate is 0, the
// printed line says so in words, and the label says the box can be skipped.
// This pins all three parts, so a later edit cannot quietly restore the $0.
import { test } from "node:test";
import assert from "node:assert/strict";
import { describe, run } from "../../mcp/catalog.mjs";

// tile id -> [the rate's field key, the output keys that must go null with it]
const TILES = {
  "freezer-underfloor-heat": ["energy_rate_per_kwh", ["annual_cost"]],
  "condenser-td-head-pressure": ["energy_rate_per_kwh", ["annual_cost_change"]],
  "secondary-glycol-loop": ["energy_rate_per_kwh", ["annual_cost"]],
  "cp-rectifier-sizing": ["energy_rate_per_kwh", ["annual_cost"]],
  "feeder-loss-load-factor": ["energy_cost_per_kwh", []],
  "pump-impeller-trim": ["energy_rate_per_kwh", ["annual_cost_saved"]],
  "scrubber-lg-ratio": ["energy_rate_per_kwh", ["annual_cost"]],
  "grow-light-fixture-count": ["energy_rate_per_kwh", ["season_cost"]],
  "co2-enrichment-rate": ["gas_price_per_lb", ["hourly_cost", "daily_cost", "vented_hourly_cost"]],
  "powder-coating-coverage": ["price_per_lb", ["waste_cost", "reclaim_cost", "cost_saving"]],
  "spray-transfer-efficiency": ["price_per_qt", ["material_cost_usd", "saving_per_job_usd", "annual_saving_usd"]],
  "laundry-dryer-evaporation": ["fuel_cost_per_mmbtu", ["daily_fuel_cost", "annual_fuel_cost", "extraction_saving_annual"]],
  "blowdown-heat-recovery": ["fuel_cost_per_mmbtu", ["annual_cost_of_blowdown", "annual_recovery_saving", "alt_cycles_annual_saving"]],
  "air-leak-cost": ["rate_kwh", ["annual_cost"]],
  "compressed-air-power": ["rate_kwh", ["annual_cost"]],
  "air-pressure-setpoint-savings": ["rate_kwh", ["annual_savings"]],
  "heat-pump-seasonal-energy": ["rate_kwh", ["hp_cost", "resistance_cost"]],
  "thermal-screen-energy-saving": ["screen_cost_per_sqft", ["screen_cost", "payback_years"]],
  "deaerator-steam-demand": ["fuel_cost_per_mmbtu", ["condensate_return_annual_saving", "vent_annual_cost"]],
  "spray-booth-airflow": ["price_per_therm", ["cost_per_hour", "annual_cost", "bake_cost_per_cycle", "bake_annual_cost"]],
  "landfill-airspace-density": ["airspace_value_per_cy", ["airspace_saved_value"]],
  "fryer-oil-turnover": ["oil_price_per_lb", ["annual_cost"]],
  "covers-per-labor-hour": ["labor_cost", ["labor_cost_pct", "labor_per_cover"]],
};

// The same pattern in the two tiles whose renderer is hand-written: the agent
// door reads the compute, and the page's own render is covered by the fake-DOM
// render sweep, so pin the compute and the label here.
const BESPOKE = {
  "motor-efficiency-upgrade-savings": ["rate_kwh", ["annual_saving"]],
  "vfd-energy-savings": ["rate_kwh", ["saved_usd"]],
  "ev-charge-cost": ["electricity_rate", ["cost", "cost_per_stored_kwh", "cost_per_mile"]],
  "economic-conductor-sizing": ["upsize_cost", ["payback_yr"]],
};

for (const [id, [rateKey, costKeys]] of Object.entries(TILES)) {
  test(`${id}: a rate of 0 answers the question and prints no dollar figure`, async () => {
    const d = await describe({ id });
    const example = d.example && d.example.inputs;
    assert.ok(example, `${id} has no worked example to blank the rate on`);
    assert.ok(rateKey in example, `${id}'s example does not set ${rateKey}`);

    const out = await run({ id, inputs: { ...example, [rateKey]: 0 } });
    assert.equal(out.result.error, undefined, `${id} refused to answer without ${rateKey}`);

    for (const key of costKeys) {
      assert.equal(out.result[key], null, `${id}: ${key} must be null with no rate, not a figure`);
    }

    const printed = out.outputs.map((o) => o.display).join(" | ");
    assert.doesNotMatch(printed, /\$\s*-?0(\.0+)?\b/, `${id} printed a zero dollar figure: ${printed}`);
    assert.doesNotMatch(printed, /NaN|undefined|null/, `${id} printed a placeholder: ${printed}`);

    // The label has to tell the asker the box is skippable, or they will guess a rate.
    const field = (d.inputs || []).find((f) => f.key === rateKey) || {};
    assert.match(String(field.label || ""), /0 (?:to|=) skip the \w+/, `${id}: ${rateKey}'s label must say the box can be skipped`);
  });
}

for (const [id, [rateKey, costKeys]] of Object.entries(BESPOKE)) {
  test(`${id}: a rate of 0 computes, with no dollar figure`, async () => {
    const d = await describe({ id });
    const example = d.example && d.example.inputs;
    assert.ok(example && rateKey in example, `${id}'s example does not set ${rateKey}`);
    const out = await run({ id, inputs: { ...example, [rateKey]: 0 } });
    assert.equal(out.result.error, undefined, `${id} refused to answer without ${rateKey}`);
    for (const key of costKeys) {
      assert.equal(out.result[key], null, `${id}: ${key} must be null with no rate, not a figure`);
    }
    const field = (d.inputs || []).find((f) => f.key === rateKey) || {};
    assert.match(String(field.label || ""), /0 (?:to|=) skip the \w+/, `${id}: ${rateKey}'s label must say the box can be skipped`);
  });
}
