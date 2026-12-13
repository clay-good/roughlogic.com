import { test } from "node:test";
import assert from "node:assert/strict";
import { computeWsfuDemand, computeSanitaryDfu, computePipeSizing } from "../../calc-plumbing.js";

// spec-v2063: a fixture-unit total sizes the pipe.
test("spec-v2063: WSFU demand gives the supply size pipe-sizing's ladder would", () => {
  assert.equal(computeWsfuDemand({ wsfu: 20 }).recommended_supply_size, "1"); // 19.6 gpm
  assert.equal(computeWsfuDemand({ wsfu: 120, system_type: "flush_valve" }).recommended_supply_size, "1-1/2"); // 73 gpm
  // Same ladder as pipe-sizing for the same total.
  const ps = computePipeSizing({ fixtures: [{ fixture: "lavatory", count: 2 }, { fixture: "water_closet_flush_tank", count: 2 }, { fixture: "shower", count: 1 }, { fixture: "kitchen_sink", count: 1 }] });
  assert.equal(computeWsfuDemand({ wsfu: ps.total_wsfu }).recommended_supply_size, ps.recommended_supply_size);
});

test("spec-v2063: a DFU total replaces the fixture counts (IPC Table 710.1)", () => {
  const r = (a) => computeSanitaryDfu(a);
  assert.deepEqual([r({ dfu_total: 40 }).min_size_in, r({ dfu_total: 40 }).capacity_at_size], [4, 160]);
  const bd = r({ dfu_total: 40, config: "building_drain", slope_in_per_ft: 0.25 });
  assert.deepEqual([bd.min_size_in, bd.capacity_at_size], [3, 42]);
  assert.equal(r({ dfu_total: 180, config: "building_drain", slope_in_per_ft: 0.125 }).min_size_in, 4); // exactly at capacity
  assert.equal(r({ dfu_total: 181, config: "building_drain", slope_in_per_ft: 0.125 }).min_size_in, 5);
  assert.equal(r({ dfu_total: 40, fixtures: { lavatory: 99 } }).total_dfu, 40); // the total wins
  assert.match(r({ dfu_total: 0 }).error, /greater than 0/);
  // Blank: the fixture counts as before.
  assert.equal(r({ fixtures: { lavatory: 1 } }).total_dfu, 1);
});
