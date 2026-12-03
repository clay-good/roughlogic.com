// Open-channel specific energy: value-pin (calc-plumbing.js).
//
// computeSpecificEnergy: E = y + q_unit^2 / (2 g y^2) (q_unit = Q/b, g = 32.2); critical depth
//   yc = cbrt(q_unit^2/g), critical energy Ec = 1.5 yc; Fr = V/sqrt(g y); the alternate depth is the
//   other positive root at the same E. Only the generic sweeps drove it. The specific-energy equation
//   and the critical depth are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpecificEnergy } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft wide, 100 cfs, 2 ft deep", () => {
  const r = computeSpecificEnergy({ b_ft: 10, q_cfs: 100, y_ft: 2 });
  const qu = 10;
  assert.ok(near(r.q_unit, qu), "Q/b");
  assert.ok(near(r.v_fps, qu / 2), "q_unit / y");
  assert.ok(near(r.e_ft, 2 + (qu * qu) / (2 * 32.2 * 2 * 2)), "E = y + q^2/(2 g y^2)");
  assert.ok(near(r.yc_ft, Math.cbrt((qu * qu) / 32.2)), "critical depth");
  assert.ok(near(r.ec_ft, 1.5 * Math.cbrt((qu * qu) / 32.2)), "Ec = 1.5 yc");
  assert.ok(r.fr < 1 && /subcritical/.test(r.regime), "subcritical here");
  assert.equal(r.alt_regime, "supercritical", "the alternate depth is on the rapid limb");
});

test("The alternate depth shares the same specific energy", () => {
  const r = computeSpecificEnergy({ b_ft: 10, q_cfs: 100, y_ft: 2 });
  const qu = 10;
  const eAlt = r.y_alt_ft + (qu * qu) / (2 * 32.2 * r.y_alt_ft * r.y_alt_ft);
  assert.ok(near(eAlt, r.e_ft, 1e-6), "E(y_alt) == E(y)");
});

test("Guards: non-positive width/discharge/depth", () => {
  assert.ok(computeSpecificEnergy({ b_ft: 0, q_cfs: 100, y_ft: 2 }).error, "zero width refused");
  assert.ok(computeSpecificEnergy({ b_ft: 10, q_cfs: 0, y_ft: 2 }).error, "zero discharge refused");
  assert.ok(computeSpecificEnergy({ b_ft: 10, q_cfs: 100, y_ft: 0 }).error, "zero depth refused");
});
