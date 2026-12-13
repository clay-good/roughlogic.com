import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// Probing everyday trade questions at the agent door, 2026-12-12 (third batch).

// Each of these was NO_MATCH at the door while the website ranked the right
// tile first: "6 ft" missed the curated "6 foot opening", and nothing curated
// "btu needed to heat" or "how much gravel for a".
test("a header for a bare opening reaches header sizing with its span", async () => {
  for (const q of ["what size header for a 6 ft opening", "what size header for an 8 foot opening"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "header-sizing", q);
    assert.ok(Number(r.inputs.header_span_ft) > 0, q);
  }
});

test("btu needed to heat a house reaches the heating load, with the floor area", async () => {
  const r = await answerQuery({ query: "btu needed to heat a 1500 sq ft house" });
  assert.equal(r.id, "manual-j-heating");
  assert.equal(Number(r.inputs.floor_area_ft2), 1500);
});

// ...but a pool or a hot tub is not a house: the longer term keeps them on the
// pool heater (the website's first pick for both).
test("btu to heat a pool or hot tub stays on the pool heater", async () => {
  for (const q of ["how many btu to heat a pool", "btu needed to heat a hot tub"]) {
    assert.equal((await answerQuery({ query: q })).id, "pool-heater-btu", q);
  }
});

// Gravel for a driveway went to the mulch/topsoil volume; the gravel tile
// answers in tons as well as yards.
test("how much gravel for a driveway reaches the gravel tile", async () => {
  const r = await answerQuery({ query: "how much gravel for a 20x30 driveway 6 inches deep" });
  assert.equal(r.id, "aggregate");
  assert.equal(Number(r.inputs.area_ft2), 600);
  assert.equal(Number(r.inputs.depth_in), 6);
});

// "to R38" left the target R-value unread and asked for it. Read only where
// exactly one box asks for an R-value; two-box tiles keep asking.
test("R38 and R-38 fill the one R-value box", async () => {
  for (const [q, r38] of [["how much insulation for a 1000 sq ft attic to R38", 38], ["blown insulation to R-49 for 800 sq ft", 49]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "blown-insulation-coverage", q);
    assert.equal(Number(r.inputs.target_r), r38, q);
  }
});

// "1/2 inch emt" is a conduit's trade size, not a length: it filled a 0.5 in
// stub height and the door ANSWERED "mark 0.5 in" for a take-up question.
// Where a take-up dropdown is keyed by size it picks it; elsewhere the size
// is dropped, and conduit fill still reads it as its trade size.
test("a conduit trade size picks the take-up and never becomes a length", async () => {
  const a = await answerQuery({ query: "1/2 inch emt 90 degree bend take up" });
  assert.equal(a.id, "conduit-90-stub");
  assert.equal(a.status, "MISSING_INPUTS");
  assert.equal(Number(a.inputs.deduct_in), 5);
  assert.equal(a.inputs.height_in, undefined);
  const b = await answerQuery({ query: "10 inch stub up on 3/4 emt" });
  assert.equal(Number(b.inputs.height_in), 10);
  assert.equal(Number(b.inputs.deduct_in), 6);
  const c = await answerQuery({ query: "how to bend a 1/2 inch emt offset" });
  assert.equal(c.id, "conduit-offset");
  assert.notEqual(c.status, "OK");
  const d = await answerQuery({ query: "how many wires in a 3/4 inch emt" });
  assert.equal(d.id, "conduit-fill");
  assert.equal(d.inputs.trade_size, "3/4");
});

// Over-specific aliases ("how many wires in a 1/2 emt", "how much does steel
// plate weigh") missed the everyday spellings.
test("conduit size, steel plate, air compressor and axle limit questions reach their tiles", async () => {
  for (const [q, id] of [
    ["what size conduit for 3 #6 wires", "conduit-fill"],
    ["how much does a 1 inch steel plate weigh per square foot", "metal-weight"],
    ["what size air compressor for a 1/2 impact", "air-compressor-cfm-sizing"],
    ["what is the gross weight limit for a 5 axle truck", "bridge-formula"],
  ]) assert.equal((await answerQuery({ query: q })).id, id, q);
});

// "a 4x8 sheet of 1/4 steel plate" filled 4 in THICK and 8 in wide (and the
// 1/4 as the length). A sheet size is feet; the fraction before "plate" is
// its thickness.
test("a 4x8 sheet of 1/4 plate is 48 by 96 inches, 1/4 inch thick", async () => {
  const r = await answerQuery({ query: "how much does a 4x8 sheet of 1/4 steel plate weigh" });
  assert.equal(r.id, "metal-weight");
  assert.equal(Number(r.inputs.width_in), 48);
  assert.equal(Number(r.inputs.length_in), 96);
  assert.equal(Number(r.inputs.thickness_in), 0.25);
});

// Contractor money questions (2026-12-12). "30 an hour" is the one wage/rate
// box; "i charge 150" the selling price; a "10000 job" its price -- a
// following noun had claimed the number as ten thousand jobs.
test("money words fill the wage, the price and the cost", async () => {
  const a = await answerQuery({ query: "what is my markup if i charge 150 and it costs 100" });
  assert.equal(a.id, "markup-vs-margin");
  assert.equal(a.status, "OK");
  assert.equal(Math.round(a.result.markup_pct), 50);
  const b = await answerQuery({ query: "what is the profit margin on a 10000 job with 7000 cost" });
  assert.equal(b.status, "OK");
  assert.equal(Math.round(b.result.margin_pct), 30);
  const c = await answerQuery({ query: "what is the labor burden on 25 an hour" });
  assert.equal(c.id, "labor-burden-rate");
  assert.equal(Number(c.inputs.wage), 25);
  const d = await answerQuery({ query: "how many sod pallets for 2000 sq ft" });
  assert.equal(Number(d.inputs.lawn_ft2), 2000);
  assert.equal(d.inputs.pallet_ft2, undefined);
});

// markup's value was Number(null) = 0: "the margin on a 10000 job that cost
// 7000" came back OK with a 0% margin. A blank value is refused.
test("a blank markup value is refused, not a 0% margin", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  const r = await run({ id: "markup", inputs: { cost: 100, mode: "margin_percent", value: null } });
  assert.ok(r.result.error);
  const q = await answerQuery({ query: "what is the margin on a 10000 job that cost 7000" });
  assert.notEqual(q.status, "OK");
});

test("drip edge and fence post concrete reach their tiles", async () => {
  assert.equal((await answerQuery({ query: "how much drip edge for a 30x40 house" })).id, "drip-edge-takeoff");
  assert.equal((await answerQuery({ query: "how many bags of concrete for a fence post" })).id, "post-hole-concrete");
});

// wsfu-demand read a blank (or 0) fixture-unit total as 0 and printed 3 gpm,
// extrapolated below the curve's first point. No fixtures has no demand.
test("a blank or zero WSFU total is refused, not 3 gpm", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  for (const wsfu of [null, 0]) {
    const r = await run({ id: "wsfu-demand", inputs: { wsfu, system_type: "flush_valve" } });
    assert.ok(r.result.error, String(wsfu));
  }
  assert.equal((await run({ id: "wsfu-demand", inputs: { wsfu: 120, system_type: "flush_valve" } })).result.gpm, 73);
});
