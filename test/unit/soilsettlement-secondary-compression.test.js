// Secondary (creep) compression: value-pin (calc-soilsettlement.js).
//
// computeSecondaryCompression: Ss = (C_alpha/(1+ep)) H log10(t2/t1); the modified index
//   C_alpha_eps = C_alpha/(1+ep). Authored from the Mesri secondary-compression law, not the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSecondaryCompression as compute } from "../../calc-soilsettlement.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft clay, C_alpha 0.02, ep 0.85, year 1 to year 50", () => {
  const r = compute({ c_alpha: 0.02, h_ft: 10, ep: 0.85, t1_yr: 1, t2_yr: 50 });
  assert.ok(near(r.c_alpha_eps, 0.02 / 1.85), "0.02/1.85 = 0.010811");
  assert.ok(near(r.ss_ft, (0.02 / 1.85) * 10 * Math.log10(50)), "0.1837 ft");
  assert.ok(near(r.ss_in, (0.02 / 1.85) * 10 * Math.log10(50) * 12), "2.20 in");
});

test("Creep grows with log of the time ratio: a decade doubling from 1->10 vs 10->100 match", () => {
  const a = compute({ c_alpha: 0.02, h_ft: 10, ep: 0.85, t1_yr: 1, t2_yr: 10 });
  const b = compute({ c_alpha: 0.02, h_ft: 10, ep: 0.85, t1_yr: 10, t2_yr: 100 });
  assert.ok(near(a.ss_ft, b.ss_ft), "each log-decade adds the same settlement");
});

test("Guards: nonpositive C_alpha, t2 not after t1", () => {
  assert.ok(compute({ c_alpha: 0, h_ft: 10, ep: 0.85, t1_yr: 1, t2_yr: 50 }).error, "C_alpha > 0");
  assert.ok(compute({ c_alpha: 0.02, h_ft: 10, ep: 0.85, t1_yr: 50, t2_yr: 50 }).error, "t2 > t1");
});
