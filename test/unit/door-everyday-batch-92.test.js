import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// The confident wrong answers left open by batch 91's probe (2026-12-14).
// Asking for a missing input, or NO_MATCH, is an honest answer; a number
// built from a box the question never filled is not.

// "#4 copper" filled the AWG dropdown with 4 but left the 4 counted as unread,
// so the door kept the minimum-size tile and answered 6 AWG's drop.
test("a #N conductor size picks the tile that takes the size", async () => {
  const r = await answerQuery({ query: "voltage drop 100 ft #4 copper 60 amps 240v" });
  assert.equal(r.id, "voltage-drop");
  assert.equal(r.inputs.awg, "4");
  assert.ok(r.result.percent > 1.5 && r.result.percent < 1.6);
});

// The board's thickness is its surface weight: 1/2 in drywall weighed as
// 5/8 Type X (70.4 lb a sheet).
test("drywall by thickness weighs at that thickness", async () => {
  const r = await answerQuery({ query: "how much does a 4x8 sheet of 1/2 inch drywall weigh" });
  assert.equal(r.id, "gypsum-board-weight");
  assert.equal(r.inputs.surface_weight_psf, 1.6);
  assert.ok(Math.abs(r.result.weight_lb_per_sheet - 51.2) < 0.01);
  assert.equal((await answerQuery({ query: "weight of 10 sheets of 5/8 type x drywall" })).inputs.surface_weight_psf, 2.2);
  // No thickness written: the box's own default, unchanged.
  assert.equal((await answerQuery({ query: "how much does a 4x8 sheet of drywall weigh" })).result.weight_lb_per_sheet, 70.4);
});

// "How many hours" is not answered in gallons.
test("a how-many-hours question needs a time among the answers", async () => {
  assert.equal((await answerQuery({ query: "how many hours to paint a 2000 sq ft house" })).status, "NO_MATCH");
  const ev = await answerQuery({ query: "how many hours to charge a 60 kwh battery at 7 kw" });
  assert.equal(ev.id, "ev-charge-time");
  assert.equal(ev.status, "OK");
  assert.equal((await answerQuery({ query: "how many hours to frame a 2000 sq ft house" })).id, "labor-hours-estimate");
});

// A cold-spring run with no temperatures answered 0 in of growth for a steam
// main; the temperatures are asked for now.
test("cold spring asks for the temperatures it was not given", async () => {
  const r = await answerQuery({ query: "how much condensate from 500 feet of 4 inch steam pipe" });
  assert.notEqual(r.status, "OK");
  if (r.missing) assert.ok(r.missing.some((m) => m.key === "operating_temp_f"));
});

// A measured figure does not fill a box that measures nothing.
test("a figure with a unit stays out of a unitless box", async () => {
  for (const [q, key] of [
    ["how many tons of refrigeration for a 2000 cubic foot walk in cooler", "nameplate_tons"],
    ["how much does it cost to heat 1500 square feet with propane at $3 a gallon", "btu_per_unit"],
    ["how many lights can I put on a 15 amp circuit with 60 watt bulbs", "llf"],
    ["how big a leach field for 3 bedrooms with a perc rate of 30 minutes per inch", "application_rate_gpd_per_ft2"],
  ]) {
    const r = await answerQuery({ query: q });
    assert.ok(!(r.inputs && key in r.inputs), q);
  }
  // ...unless its label names the unit.
  const t = await answerQuery({ query: "chiller with 20 tons nameplate 40 gpm" });
  assert.equal(t.id, "chiller-tons");
  assert.equal(String(t.inputs.nameplate_tons), "20");
});

// The sand's depth is not the base's.
test("sand depth does not fill the base depth", async () => {
  const r = await answerQuery({ query: "how much sand under 200 square feet of pavers 1 inch deep" });
  assert.notEqual(String((r.inputs || {}).base_depth_in), "1");
  const both = await answerQuery({ query: "paver patio 400 sq ft with 1 inch sand and 4 inch base" });
  assert.equal(both.inputs.sand_depth_in, "1");
  assert.equal(both.inputs.base_depth_in, "4");
});
