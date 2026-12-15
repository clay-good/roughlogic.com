import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// Probing ~200 everyday trade questions at the agent door, 2026-12-14
// (agriculture, timber, diving, marine, trucking, rail, welding, machining,
// rigging, warehouse, low voltage, septic, wells, fire, steam, refrigeration,
// finance, finish trades, electrical, solar, HVAC). NO_MATCH is an honest
// answer; these were CONFIDENT WRONG ones.

// "4/0 awg" was rewritten "4/wire size 0 awg" and read as #4, and a bare "4/0"
// beside the word "wire" read as both options 4 and 4/0, so neither filled and
// the size sat on its 10 AWG default: "100 feet of 4/0 aluminum wire" weighed
// 0.96 lb, and a 4/0 voltage drop came back 15% for #4 wire.
test("an aught wire size is read whole, with or without awg", async () => {
  for (const q of ["how much does 100 feet of 4/0 aluminum wire weigh", "how much does 100 feet of 4/0 awg aluminum wire weigh"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "wire-weight", q);
    assert.equal(r.inputs.size, "4/0", q);
    assert.ok(r.result.weight_lb > 19 && r.result.weight_lb < 20, q);
  }
  const v = await answerQuery({ query: "voltage drop 4/0 awg 300 ft 200 amps 240 volt" });
  assert.equal(v.id, "voltage-drop");
  assert.equal(v.inputs.awg, "4/0");
  assert.ok(v.result.percent < 3.1 && v.result.percent > 3);
});

// ...and above 4/0 in kcmil or MCM: "350 mcm" left the size at 10 AWG.
test("a kcmil or MCM size picks the conductor size", async () => {
  const r = await answerQuery({ query: "weight of 300 ft of 350 mcm aluminum" });
  assert.equal(r.id, "wire-weight");
  assert.equal(r.inputs.size, "350");
  assert.equal(r.unread, undefined);
});

// A written wire size the first-ranked tile cannot hold leaves it to one that
// can: "voltage drop 200 ft #4/0 copper" answered the minimum size (2/0) and
// 2/0's drop.
test("a voltage drop for a named size is that size's drop", async () => {
  for (const q of ["voltage drop 200 ft #4/0 copper 150 amps 240v", "voltage drop on 200 feet of 4/0 aluminum wire at 150 amps 240 volts"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "voltage-drop", q);
    assert.equal(r.inputs.awg, "4/0", q);
  }
  // No size written: the minimum-size tile still answers.
  assert.equal((await answerQuery({ query: "what size wire for 100 amps 200 feet 240 volts" })).id, "min-conductor-for-vd");
});

// "the 11 hour rule" and "my 70 hour clock" name a regulation: the 70 filled
// the hours already used (weekly remaining 0), and "hours left on my 70 hour
// clock if i used 52 hours" went to a pesticide re-entry interval.
test("an hours-of-service rule's number is not hours used", async () => {
  const a = await answerQuery({ query: "hours left on my 70 hour clock if i used 52 hours" });
  assert.equal(a.id, "hos-math");
  assert.equal(Number(a.inputs.weekly_on_duty_used_hr), 52);
  assert.equal(a.result.weekly_remaining, 18);
  const b = await answerQuery({ query: "i have 45 hours on my 60 hour clock how many left" });
  assert.equal(b.inputs.profile, "property_60_7");
  assert.equal(b.result.weekly_remaining, 15);
  const c = await answerQuery({ query: "how many hours can I drive under the 11 hour rule if I started at 6 am" });
  assert.equal(c.id, "hos-math");
  assert.notEqual(Number((c.inputs || {}).weekly_on_duty_used_hr), 11);
});

// A storage water heater (NEC 422.13) and an EV charger (NEC 625.41) are
// continuous loads: a 4500 W water heater sized a 20 A breaker.
test("a water heater's breaker is sized at 125%", async () => {
  const r = await answerQuery({ query: "what size breaker for a 4500 watt water heater 240v" });
  assert.equal(r.id, "breaker-sizing");
  assert.equal(r.inputs.continuous, true);
  assert.equal(r.result.next_standard_A, 25);
  assert.equal((await answerQuery({ query: "what size breaker for a 5000 watt water heater at 240 volts" })).result.next_standard_A, 30);
  // A tankless heater is not a storage heater.
  const t = await answerQuery({ query: "breaker for a 18000 watt tankless water heater at 240 volts" });
  assert.notEqual(t.inputs.continuous, true);
  // ...wherever the tankless word sits, not only right before "water heater".
  for (const q of ["what size breaker for a 4500 watt tankless electric water heater", "breaker for a tankless hot water heater 9000 watts 240v", "instant hot water heater 9000 watts breaker size", "4500 watt on demand electric water heater breaker"]) {
    assert.notEqual((await answerQuery({ query: q })).inputs?.continuous, true, q);
  }
  // A question about the draw is not a breaker question: the load stays 18.75 A.
  assert.notEqual((await answerQuery({ query: "how many amps does a 4500 watt water heater draw at 240 volts" })).inputs?.continuous, true);
});

// A question asking what something weighs is not answered by a tile with no
// weight among its answers: board feet for a log, a root-zone radius for a
// tree. No weight calculator could take them, so they are NO_MATCH now.
test("a weight question is not answered with board feet or a radius", async () => {
  for (const [q, was] of [["how much does a 20 foot log 18 inches diameter weigh", "timber-cruise"], ["how much does a 24 inch diameter oak tree weigh", "tree-protection-zone"]]) {
    const r = await answerQuery({ query: q });
    assert.notEqual(r.id, was, q);
    assert.notEqual(r.status, "OK", q);
  }
  // A weight tile still answers its own question.
  for (const [q, id] of [
    ["how much does a 4x8 sheet of 3/4 plywood weigh", "wood-panel-weight"],
    ["how much does a 55 gallon drum of water weigh", "liquid-weight"],
    ["how much does a cubic yard of granite weigh", "aggregate"],
  ]) assert.equal((await answerQuery({ query: q })).id, id, q);
});

test("how big a generator reaches generator sizing", async () => {
  const r = await answerQuery({ query: "how big a generator do I need for a 4 ton air conditioner" });
  assert.equal(r.id, "generator-sizing");
  assert.notEqual(r.status, "OK");
});

// Probed questions that already answered from the right tile, pinned so a
// later rule cannot move them.
const answered = [
  ["how many board feet in a 2x12 that is 16 feet long", "board-footage"],
  ["what is the board footage of 50 pieces of 2x6x10", "board-footage"],
  ["how many board feet in a log 16 ft long and 20 inches diameter", "timber-cruise"],
  ["what anchor rode length for 20 feet of water", "anchor-rode-scope"],
  ["what rpm to drill a 1/2 inch hole in steel", "speeds-feeds"],
  ["what tap drill for a 1/4-20 thread", "tap-drill-size"],
  ["what size septic tank for a 4 bedroom house", "septic-tank"],
  ["what is the curvature correction over 1 mile", "leveling-curvature-refraction"],
  ["what is the hydrostatic pressure of 10 ppg mud at 8000 feet", "mud-hydrostatic-pressure"],
  ["what is my markup if I want a 25% margin", "markup-vs-margin"],
  ["what is my monthly mortgage on 400000 at 7% for 30 years", "piti"],
  ["how many bags of thinset for 300 square feet of tile", "thinset-coverage"],
  ["how many shingles bundles for a 30x40 roof with a 6/12 pitch", "roofing-squares"],
  ["how many concrete blocks for a 40 foot wall 6 feet tall", "masonry-count"],
  ["how much mortar for 1000 bricks", "mortar-mix"],
  ["how many amps does a 5 hp single phase motor draw at 230 volts", "motor-fla"],
  ["what size breaker for a 30 amp continuous load", "breaker-sizing"],
  ["how many solar panels to power 900 kwh a month", "pv-array-sizing"],
  ["what size charge controller for 800 watts of panels on a 24 volt battery", "mppt-controller-output-current"],
  ["what size duct for 400 cfm", "duct-sizing"],
  ["how many cfm for a 12x12 bathroom", "bath-exhaust-fan-sizing"],
  ["what is the rise and run for stairs with a 9 foot floor to floor height", "stairs"],
  ["how many yards of concrete for a 24x24 garage slab 4 inches thick", "concrete"],
  ["how many joists for a 16 foot deck at 16 inches on center", "joist-count"],
  ["how many pavers for a 12x12 patio with 4x8 pavers", "paver-patio"],
  ["how much chlorine to raise 15000 gallons by 2 ppm", "pool-chlorine-dose"],
  ["how long to fill a 15000 gallon pool with a garden hose at 10 gpm", "hose-fill-time"],
  ["how many amps is 10000 watts at 240 volts", "amps-watts-kva"],
  ["how much does it cost to run a 1500 watt heater for 8 hours at 15 cents per kwh", "appliance-energy-cost"],
  ["how many hours will a 20 lb propane tank run a 30000 btu heater", "fuel-burn-rate"],
  ["how long to charge a 60 kwh car on a 7 kw charger", "ev-charge-time"],
  ["how much does it cost to drive 500 miles at 25 mpg and $3.50 a gallon", "mileage-cost"],
  ["how many gallons of water to fill a 2 inch pipe 500 feet long", "pipe-volume"],
  ["how big a battery bank for 10 kwh a day with 2 days of autonomy", "off-grid-battery"],
];
for (const [q, id] of answered) {
  test(`answers from ${id}: "${q}"`, async () => {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, id, q);
  });
}
