// Fill-site-limited tanker fleet size (IFSTA/NFPA 1142): value-pin (calc-firewater.js).
//
// computeTankerFleetSize: bottleneck = max(fill_min, dump_min); fleet = ceil(cycle/bottleneck);
//   site-limited flow = tank/bottleneck. Only the generic sweeps drove it. Values authored from the
//   IFSTA relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTankerFleetSize as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3000 gal, 1000 gpm fill & dump, 2 mi at 35 mph", () => {
  const r = compute({ tank_gal: 3000, fill_gpm: 1000, dump_gpm: 1000, distance_mi: 2, speed_mph: 35 });
  const cycle = 6 + 2 * 2 / 35 * 60;
  assert.ok(near(r.bottleneck_min, 3), "bottleneck 3 min (fill = dump)");
  assert.equal(r.fleet_for_max, Math.ceil(cycle / 3 - 1e-9), "5 tankers reach the ceiling");
  assert.ok(near(r.site_limited_flow_gpm, 3000 / 3), "ceiling 1000 gpm");
});

test("A faster dump makes the fill the bottleneck", () => {
  const r = compute({ tank_gal: 3000, fill_gpm: 500, dump_gpm: 2000, distance_mi: 2, speed_mph: 35 });
  assert.equal(r.bottleneck_site, "fill", "slower fill governs");
});

test("Guards: non-positive rate", () => {
  assert.ok(compute({ tank_gal: 3000, fill_gpm: 0, dump_gpm: 1000, distance_mi: 2, speed_mph: 35 }).error, "zero fill");
});
