// Tanker (water shuttle) sustained flow (ISO PPC / NFPA 1142): value-pin (calc-firewater.js).
//
// computeTankerShuttleFlow: usable = nominal x fraction; flow = usable x tankers / cycle. Only the
//   generic sweeps drove it. Values authored from the ISO/NFPA relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTankerShuttleFlow as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3000 gal tanks, 90% usable, 3 tankers, 12 min cycle", () => {
  const r = compute({ nominal_tank_gal: 3000, usable_fraction: 0.9, tanker_count: 3, cycle_time_min: 12 });
  assert.ok(near(r.usable_gal, 3000 * 0.9), "ISO credits 90% -> 2700 gal");
  assert.ok(near(r.shuttle_flow_gpm, 2700 * 3 / 12), "675 gpm sustained");
});

test("Guards: fractional tanker count, fraction out of range", () => {
  assert.ok(compute({ nominal_tank_gal: 3000, usable_fraction: 0.9, tanker_count: 2.5, cycle_time_min: 12 }).error, "tankers are whole");
  assert.ok(compute({ nominal_tank_gal: 3000, usable_fraction: 1.5, tanker_count: 3, cycle_time_min: 12 }).error, "fraction must be 0..1");
});
