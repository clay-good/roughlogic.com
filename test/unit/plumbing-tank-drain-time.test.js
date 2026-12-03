// Tank drain time (falling head through an orifice): value-pin (calc-plumbing.js).
//
// computeTankDrainTime: orifice area a = (pi/4)(d/12)^2; draining from h1 to h2 under gravity,
//   t = 2 A (sqrt(h1) - sqrt(h2)) / (Cd a sqrt(2 g)), g = 32.2. Only the generic sweeps drove it. The
//   orifice area and the falling-head integral are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTankDrainTime } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 ft^2 tank, 4 in orifice, Cd 0.60, 9 -> 1 ft", () => {
  const r = computeTankDrainTime({ tank_area_ft2: 100, d_in: 4, cd: 0.60, h1_ft: 9, h2_ft: 1 });
  const a = (Math.PI / 4) * (4 / 12) ** 2;
  assert.ok(near(r.a_o_ft2, a), "orifice area = (pi/4)(d/12)^2");
  const t = 2 * 100 * (Math.sqrt(9) - Math.sqrt(1)) / (0.60 * a * Math.sqrt(2 * 32.2));
  assert.ok(near(r.t_s, t), "falling-head drain time");
  assert.ok(near(r.t_min, t / 60), "seconds -> minutes");
});

test("A bigger orifice drains faster", () => {
  const small = computeTankDrainTime({ tank_area_ft2: 100, d_in: 4, cd: 0.60, h1_ft: 9, h2_ft: 1 });
  const big = computeTankDrainTime({ tank_area_ft2: 100, d_in: 6, cd: 0.60, h1_ft: 9, h2_ft: 1 });
  assert.ok(big.t_s < small.t_s, "larger orifice, shorter time");
});

test("Guards: h1 not above h2, Cd over 1, orifice too large", () => {
  assert.ok(computeTankDrainTime({ tank_area_ft2: 100, d_in: 4, cd: 0.60, h1_ft: 1, h2_ft: 9 }).error, "h1 below h2 refused");
  assert.ok(computeTankDrainTime({ tank_area_ft2: 100, d_in: 4, cd: 1.5, h1_ft: 9, h2_ft: 1 }).error, "Cd over 1 refused");
  assert.ok(computeTankDrainTime({ tank_area_ft2: 1, d_in: 10, cd: 0.60, h1_ft: 9, h2_ft: 1 }).error, "oversized orifice refused");
});
