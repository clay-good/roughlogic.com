// Cross-connection air gap: value-pin (calc-cross.js).
//
// computeCrossConnectionAirGap: IPC 2027 Table 608.16.1 -- stepped minimums 1/1.5/2 in for
//   openings up to 1/2, 3/4, 1 in (1.5/2.5/3 in near a wall), then 2x the opening (3x near a wall)
//   above 1 in. Only the generic sweeps drove it. Values authored from the table, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCrossConnectionAirGap as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 in opening, not near a wall, 2 in measured gap", () => {
  const r = compute({ opening_in: 1, near_wall: false, measured_in: 2 });
  assert.ok(near(r.air_gap_in, 2), "2 in standard at a 1 in opening");
  assert.ok(near(r.air_gap_wall_in, 3), "3 in near a wall");
  assert.ok(near(r.required_in, 2), "standard applies");
  assert.equal(r.passes, true, "2 in measured meets 2 in");
});

test("Above 1 in, the gap is 2x the opening (3x near a wall)", () => {
  const r = compute({ opening_in: 2, near_wall: true });
  assert.ok(near(r.air_gap_in, 2 * 2), "4 in standard");
  assert.ok(near(r.air_gap_wall_in, 3 * 2), "6 in near a wall");
  assert.ok(near(r.required_in, 6), "near-wall applies");
});

test("Stepped small-opening rows: 1/2 in -> 1 and 1.5 in", () => {
  const r = compute({ opening_in: 0.5 });
  assert.ok(near(r.air_gap_in, 1) && near(r.air_gap_wall_in, 1.5), "1 and 1.5 in");
});

test("Guards: non-positive opening", () => {
  assert.ok(compute({ opening_in: 0 }).error, "opening positive");
});
