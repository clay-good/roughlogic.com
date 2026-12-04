// Tanker shuttle cycle time (IFSTA/NFPA 1142): value-pin (calc-firewater.js).
//
// computeTankerShuttleCycle: fill = tank/fill; dump = tank/dump; travel = 2 dist/speed x 60 (round
//   trip); cycle = sum; single = tank/cycle. Only the generic sweeps drove it. Values authored from the
//   IFSTA relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTankerShuttleCycle as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3000 gal, 1000 gpm fill & dump, 2 mi at 35 mph", () => {
  const r = compute({ tank_gal: 3000, fill_gpm: 1000, dump_gpm: 1000, distance_mi: 2, speed_mph: 35 });
  assert.ok(near(r.fill_min, 3), "fill 3 min");
  assert.ok(near(r.dump_min, 3), "dump 3 min");
  assert.ok(near(r.travel_min, 2 * 2 / 35 * 60), "round-trip travel 6.86 min");
  assert.ok(near(r.cycle_min, 3 + 3 + 2 * 2 / 35 * 60), "cycle 12.86 min");
  assert.ok(near(r.single_tanker_gpm, 3000 / (6 + 2 * 2 / 35 * 60)), "one tanker 233 gpm");
});

test("Guards: non-positive rate, distance", () => {
  assert.ok(compute({ tank_gal: 3000, fill_gpm: 0, dump_gpm: 1000, distance_mi: 2, speed_mph: 35 }).error, "zero fill");
  assert.ok(compute({ tank_gal: 3000, fill_gpm: 1000, dump_gpm: 1000, distance_mi: 0, speed_mph: 35 }).error, "zero distance");
});
