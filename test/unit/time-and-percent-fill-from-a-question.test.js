import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery, inputLabels } from "../../mcp/catalog.mjs";
import { unitFromLabel } from "../../field-units.js";

// 2026-12-09, the same gap as the horsepower one: unitFromLabel reads a unit
// from a parenthetical or from a label that IS the unit, so a label that merely
// SAYS the unit in words -- "Run hours", "Drawdown minutes", "Business-use
// percent" -- carried no unit, and a question naming hours, seconds, minutes or
// a percent could not fill it. Nineteen labels across 18 tiles now say it in
// the parenthetical too.

test("seconds, hours and a percent in the question fill their field", async () => {
  const lightning = await answerQuery({ query: "how long between lightning flash and thunder 10 seconds" });
  assert.equal(lightning.id, "lightning-countdown");
  assert.equal(Number(lightning.inputs.flash_to_bang_s), 10);

  const hose = await answerQuery({ query: "gpm from a bucket that fills in 12 seconds" });
  assert.equal(hose.id, "hose-fill-time");
  assert.equal(Number(hose.inputs.bucket_seconds), 12);

  const retrofit = await answerQuery({ query: "lighting retrofit savings 4000 hours" });
  assert.equal(retrofit.id, "lighting-retrofit-savings");
  assert.equal(Number(retrofit.inputs.annual_hours), 4000);

  const s179 = await answerQuery({ query: "section 179 deduction 80 percent business use" });
  assert.equal(s179.id, "section-179");
  assert.equal(Number(s179.inputs.business_use_pct), 80);
});

test("the time and percent labels that named their unit in words now carry it", async () => {
  for (const [id, key, want] of [
    ["overhead-recovery-rate", "billable_hours", "hr"],
    ["grains-removed", "hours", "hr"],
    ["economizer-savings-hours", "hours", "hr"],
    ["covers-per-labor-hour", "labor_hours", "hr"],
    ["mold", "hours_elevated", "hr"],
    ["lighting-retrofit-savings", "annual_hours", "hr"],
    ["motor-efficiency-upgrade-savings", "hours", "hr"],
    ["economic-conductor-sizing", "hours", "hr"],
    ["scrubber-lg-ratio", "annual_hours", "hr"],
    ["fermenter-glycol-load", "crash_hours", "hr"],
    ["pump-impeller-trim", "annual_hours", "hr"],
    ["condenser-td-head-pressure", "annual_hours", "hr"],
    ["secondary-glycol-loop", "annual_hours", "hr"],
    ["hose-fill-time", "bucket_seconds", "s"],
    ["lightning-countdown", "flash_to_bang_s", "s"],
    ["walk-in-door-infiltration", "seconds_open_each", "s"],
    ["air-receiver", "drawdown_minutes", "min"],
    ["section-179", "business_use_pct", "pct"],
    ["blast-fume-clearance-time", "target_fraction_pct", "pct"],
  ]) {
    const labels = await inputLabels(id);
    assert.equal(unitFromLabel(labels[key]), want, `${id}.${key} is ${JSON.stringify(labels[key])}`);
  }
});

// The fields that merely MENTION a time and are not a time at all. Tagging any
// of these would let a bare number land in the wrong box, which is the failure
// the horsepower pass was fixing in the first place.
test("a label that only mentions a time is not given that unit", async () => {
  for (const [id, key] of [
    ["breaker-sizing", "continuous"],              // "Continuous load (3 hours or more)" -- a yes/no
    ["dry-time-projection", "daily_drop_pct"],     // "Drop over the last 24 hours (points)" -- percentage points
    ["insulation-resistance-pi", "ir_30s_mohm"],   // "IR at 30 seconds (Mohm)" -- a resistance
    ["insulation-resistance-pi", "ir_10min_mohm"], // "IR at 10 minutes (Mohm)" -- a resistance
    ["pool-cover-evaporation", "cover_hours_per_day"], // hours PER DAY -- a rate, not hours
  ]) {
    const labels = await inputLabels(id);
    const u = unitFromLabel(labels[key]);
    assert.ok(!["hr", "s", "min"].includes(u), `${id}.${key} took unit ${u} from ${JSON.stringify(labels[key])}`);
  }
});

// NOT asserted here: that a tile never holds two fields of the same unit.
// 1,727 tiles do, 135 of them in hr/s/min/pct (battery-charge-time alone has
// three percent fields), and the suite is green -- so a same-unit pair is the
// normal case, not a defect. What bit the horsepower pass was narrower: giving
// a SECOND hp field its unit made the filler misassign that one tile's pair.
// The authority on whether any given tile is safe is the worked-example gate
// in query-fill-wrong-zero.test.js, which names the tile and field it swapped.
// Re-run the full suite after adding a unit; do not reason from a global rule.
