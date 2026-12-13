import { test } from "node:test";
import assert from "node:assert/strict";
import { computeConcreteVolume } from "../../calc-construction.js";

// spec-v2071: a count multiplies the volume of any shape.
test("spec-v2071: ten tubes are ten times one", () => {
  const one = computeConcreteVolume({ shape: "column", diameter_in: 12, height_ft: 4 });
  const ten = computeConcreteVolume({ shape: "column", diameter_in: 12, height_ft: 4, count: 10 });
  assert.ok(Math.abs(ten.cubic_feet - 10 * Math.PI * 0.25 * 4) < 1e-9);
  assert.ok(Math.abs(ten.cubic_yards - 10 * one.cubic_yards) < 1e-12);
  assert.equal(ten.bags_80lb, Math.ceil(ten.cubic_yards * 1.1 * 27 / 0.6 - 1e-9));
  assert.deepEqual(computeConcreteVolume({ shape: "slab", length_ft: 10, width_ft: 10, thickness_in: 4, count: null }),
    computeConcreteVolume({ shape: "slab", length_ft: 10, width_ft: 10, thickness_in: 4 }));
  for (const bad of [0, -1, 1.5, 100001]) assert.ok("error" in computeConcreteVolume({ shape: "slab", length_ft: 1, width_ft: 1, thickness_in: 4, count: bad }), String(bad));
});

test("concrete: a blank or zero dimension refuses instead of answering 0", () => {
  assert.match(computeConcreteVolume({ shape: "column" }).error, /dimension/);
  assert.match(computeConcreteVolume({ shape: "slab", length_ft: 10, width_ft: 10, thickness_in: 0 }).error, /dimension/);
  assert.ok(computeConcreteVolume({ shape: "slab", length_ft: 10, width_ft: 10, thickness_in: 4 }).cubic_yards > 1.2);
});
