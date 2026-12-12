import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

// Probing everyday trade questions at the agent door, 2026-12-12 (second batch).

// "how many fence posts for 200 feet at 8 foot spacing" put the 200 ft in the
// POST SPACING box ("posts for 200 feet") and left the 8 unread: "8 foot
// spacing" names that box after its number, as "8 ft apart" already did.
test("a spacing written after its number keeps the box, and the run takes the length", async () => {
  const r = await answerQuery({ query: "how many fence posts for 200 feet at 8 foot spacing" });
  assert.equal(r.id, "fence-estimate");
  assert.equal(Number(r.inputs.length_ft), 200);
  assert.equal(Number(r.inputs.post_spacing_ft), 8);
});

// "torque for a 1/2 inch grade 8 bolt" went to the proof-load tile, and on
// bolt-torque "grade 8" found no SAE_8 option -- then the 8 inside "SAE_8
// bolt" was read as eight bolts and reported unread.
test("a bolt torque question reaches bolt torque with its grade", async () => {
  const r = await answerQuery({ query: "torque for a 1/2 inch grade 8 bolt" });
  assert.equal(r.id, "bolt-torque");
  assert.equal(Number(r.inputs.diameter_in), 0.5);
  assert.equal(r.inputs.grade, "SAE_8");
  // ...and the 8 inside the rewritten option is not left over as "8 bolt".
  const rows = [
    { d: "grade", l: "Grade", k: "select", o: ["SAE_2", "SAE_5", "SAE_8", "ASTM_A307", "ASTM_A325", "ASTM_A490"] },
    { d: "diameter_in", l: "Diameter", k: "number", u: "in", r: 1 },
  ];
  assert.deepEqual(queryFill("torque for a 1/2 inch grade 8 bolt", rows, { name: "Bolt Torque to Clamp Load" }).unmatched, []);
  // A strength question still goes to proof load.
  assert.equal((await answerQuery({ query: "how strong is a 1/2 inch grade 8 bolt" })).id, "bolt-proof-load");
});

// "how many 2x4 studs for a 20 ft wall" filled the wall length AND the 20 ft
// plate-stock dropdown from the one 20: the rewrite "wall length 20 ft" put
// "length" beside it, which named "Plate stock length". One number, one box.
test("one written number does not also pick a numeric dropdown option", async () => {
  const r = await answerQuery({ query: "how many 2x4 studs for a 20 ft wall" });
  assert.equal(r.id, "wood-stud-wall-takeoff");
  assert.equal(Number(r.inputs.wall_length_ft), 20);
  assert.equal(r.inputs.plate_stock_ft, undefined);
  // Written twice, it is two values.
  const two = await answerQuery({ query: "studs for a 20 ft wall with 20 ft plate stock" });
  assert.equal(two.inputs.plate_stock_ft, "20");
});

// "what size ac for a 1500 sq ft house" matched nothing at the door, though the
// website ranker put the cooling load first. It reaches the load calculation,
// which asks for the envelope and design temperature instead of guessing a
// square-feet-per-ton rule; an AC breaker question still goes to breakers.
test("an AC size question reaches the cooling load with its floor area", async () => {
  const r = await answerQuery({ query: "what size ac for a 1500 sq ft house" });
  assert.equal(r.id, "manual-j-cooling");
  assert.equal(Number(r.inputs.floor_area_ft2), 1500);
  assert.equal((await answerQuery({ query: "what size breaker for a 3 ton ac" })).id, "breaker-sizing");
});

// "what size ac disconnect for a 40 amp unit" matched nothing; the equipment
// circuit now reports the NEC 440.12 disconnect. And "20 amp rla" is the
// compressor's, not the condenser fan's: RLA was under the label-term floor.
test("an AC disconnect question answers, and RLA names the compressor", async () => {
  const r = await answerQuery({ query: "what size ac disconnect for a 40 amp unit" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "hvac-equipment-circuit");
  assert.equal(r.result.disconnect_size_A, 60);
  const rla = await answerQuery({ query: "disconnect size for a condenser with 20 amp rla" });
  assert.equal(Number(rla.inputs.compressor_rla_A), 20);
  assert.equal(rla.inputs.fan_fla_A, undefined);
});

// "how much does a yard of gravel weigh" reached aggregate, which took only an
// area and a depth, and "3 yards of crushed stone" put 108 in into the depth:
// "crushed" stood between the yards and the material word.
test("a yard of gravel is a volume, with or without its kind in front", async () => {
  const one = await answerQuery({ query: "how much does a yard of gravel weigh" });
  assert.equal(one.status, "OK");
  assert.equal(Number(one.inputs.volume_yd3), 1);
  const three = await answerQuery({ query: "how much does 3 yards of crushed stone weigh" });
  assert.equal(three.id, "aggregate");
  assert.equal(Number(three.inputs.volume_yd3), 3);
  assert.equal(three.inputs.depth_in == null || three.inputs.depth_in === "", true);
  assert.equal((await answerQuery({ query: "how much does a yard of road base weigh" })).inputs.material, "road_base");
});

// "weight of a 20 ft w12x26" matched nothing; a rolled shape's designation
// carries its weight per foot (spec-v2059). Without a length it asks.
test("a steel beam designation is its weight per foot", async () => {
  const r = await answerQuery({ query: "weight of a 20 ft w12x26" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "steel-beam-weight");
  assert.equal(r.result.weight_lb_total, 520);
  const noLength = await answerQuery({ query: "how much does a w8x18 beam weigh" });
  assert.equal(noLength.status, "MISSING_INPUTS");
  assert.equal(Number(noLength.inputs.nominal_lb_per_ft), 18);
  assert.notEqual((await answerQuery({ query: "base plate size for a w10x49 column" })).id, "steel-beam-weight");
});

// "weight of 3 w10x33 beams 30 ft long" left the 3 unread and refused: a
// count written before a designation is its pieces.
test("a count before a beam designation is the number of pieces", async () => {
  const r = await answerQuery({ query: "weight of 3 w10x33 beams 30 ft long" });
  assert.equal(r.status, "OK");
  assert.equal(Number(r.inputs.count), 3);
  assert.equal(r.result.weight_lb_total, 2970);
});

// Probe batch 4 (2026-12-12). "500 feet of 12 gauge wire" answered for the
// default 10 AWG: "Conductor size" gave the reader no word to name it ("size"
// is a stopword, "AWG" was in a stripped parenthetical). And the "12 awg" the
// dropdown used was still reported unread.
test("a wire's gauge picks its size, and a used gauge is not reported unread", async () => {
  const r = await answerQuery({ query: "how much does 500 feet of 12 gauge wire weigh" });
  assert.equal(r.id, "wire-weight");
  assert.equal(r.inputs.size, "12");
  assert.equal(r.unread, undefined);
});

test("a door opening is a header span; a beam span and a house's cfm route", async () => {
  assert.equal(Number((await answerQuery({ query: "what size header for a 6 foot door opening" })).inputs.header_span_ft), 6);
  assert.equal(Number((await answerQuery({ query: "what size beam to span 16 feet" })).inputs.header_span_ft), 16);
  const v = await answerQuery({ query: "how many cfm for a 2000 sq ft house" });
  assert.equal(v.id, "ashrae-622-ventilation");
  assert.equal(Number(v.inputs.floor_area_ft2), 2000);
});
