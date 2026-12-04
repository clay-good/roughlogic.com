// Steam main capacity by continuity: value-pin (calc-pipefit.js).
//
// computeSteamPipeCapacity: max flow = velocity * 60 * internal area / specific volume, area from the
//   Sch 40 ID -- the inverse of the main sizer. Only the generic sweeps drove it. Values authored from
//   the continuity relation and the published NPS 2 Sch 40 ID, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteamPipeCapacity as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 in Sch 40, 13.7 ft3/lb, 6000 ft/min", () => {
  const r = compute({ nps: "2", spec_vol_ft3lb: 13.7, vel_ceiling_fpm: 6000 });
  assert.ok(near(r.id_in, 2.067), "NPS 2 Sch 40 ID is 2.067 in");
  const areaFt2 = (Math.PI / 4) * Math.pow(2.067 / 12, 2);
  assert.ok(near(r.area_in2, areaFt2 * 144), "internal area 3.36 in^2");
  assert.ok(near(r.capacity_lbhr, 6000 * 60 * areaFt2 / 13.7), "612 lb/hr capacity");
});

test("Guards: unknown size, non-positive velocity", () => {
  assert.ok(compute({ nps: "99", spec_vol_ft3lb: 13.7, vel_ceiling_fpm: 6000 }).error, "unknown NPS");
  assert.ok(compute({ nps: "2", spec_vol_ft3lb: 13.7, vel_ceiling_fpm: 0 }).error, "zero velocity");
});
