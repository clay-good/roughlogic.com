// Combined axial + bending fiber stress: value-pin (calc-construction.js).
//
// computeCombinedStressAxialBending is the short-member fiber stress
// sigma = P/A +/- M*c/I: one extreme fiber at P/A + |M c/I|, the other at
// P/A - |M c/I| (the moment's sign only picks which face is which). A moment
// may be entered directly or as an eccentricity e that sets M = P*e. Only the
// generic bounds sweeps drove it; no test pinned the values. They are the
// mechanics-of-materials formula, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCombinedStressAxialBending } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { P_lb: 20000, M_lbin: 30000, A_in2: 30.25, c_in: 2.75, I_in4: 76.3, e_in: 0 };

test("Axial P/A, bending M*c/I, and section modulus S = I/c", () => {
  const r = computeCombinedStressAxialBending(base);
  assert.ok(near(r.sigma_axial, 20000 / 30.25), "P/A");
  assert.ok(near(r.sigma_bend, 30000 * 2.75 / 76.3), "M c/I");
  assert.ok(near(r.S_in3, 76.3 / 2.75), "S = I/c");
});

test("Extreme fibers are P/A +/- |M c/I|", () => {
  const r = computeCombinedStressAxialBending(base);
  const ax = 20000 / 30.25, bn = 30000 * 2.75 / 76.3;
  assert.ok(near(r.sigma_max, ax + bn), "max fiber = P/A + |M c/I|");
  assert.ok(near(r.sigma_min, ax - bn), "min fiber = P/A - |M c/I|");
  // Here bending exceeds axial, so the far fiber goes into net tension.
  assert.ok(r.sigma_min < 0, "net tension on the far face");
  assert.equal(r.no_tension, false);
});

test("The moment's sign only picks the face: -M gives the same extreme fibers", () => {
  const pos = computeCombinedStressAxialBending(base);
  const neg = computeCombinedStressAxialBending({ ...base, M_lbin: -30000 });
  assert.ok(near(neg.sigma_max, pos.sigma_max), "same max");
  assert.ok(near(neg.sigma_min, pos.sigma_min), "same min (not swapped)");
});

test("An eccentricity sets M = P*|e|; e and M are mutually exclusive", () => {
  const byE = computeCombinedStressAxialBending({ P_lb: 20000, A_in2: 30.25, c_in: 2.75, I_in4: 76.3, e_in: 1.5 });
  const byM = computeCombinedStressAxialBending({ ...base, M_lbin: 20000 * 1.5 });
  assert.ok(near(byE.M_used, 20000 * 1.5), "M = P e");
  assert.ok(near(byE.sigma_max, byM.sigma_max), "same stress as the equivalent moment");
  assert.ok(computeCombinedStressAxialBending({ ...base, e_in: 1.5 }).error, "both e and M is refused");
});

test("no_tension is true when axial keeps the far fiber in compression (kern)", () => {
  // Small moment: P/A dominates, so both fibers stay in compression.
  const r = computeCombinedStressAxialBending({ P_lb: 20000, M_lbin: 2000, A_in2: 30.25, c_in: 2.75, I_in4: 76.3 });
  assert.ok(r.sigma_min >= 0, "far fiber still in compression");
  assert.equal(r.no_tension, true);
});

test("Invalid inputs are refused", () => {
  assert.ok(computeCombinedStressAxialBending({ ...base, A_in2: 0 }).error, "A <= 0");
  assert.ok(computeCombinedStressAxialBending({ ...base, c_in: 0 }).error, "c <= 0");
  assert.ok(computeCombinedStressAxialBending({ ...base, I_in4: 0 }).error, "I <= 0");
});
