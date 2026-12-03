// Orifice diameter for a target flow: value-pin (calc-plumbing.js).
//
// computeOrificeDiameterForFlow: from the orifice equation Q = Cd A sqrt(2 g h), the required area
//   A = Q / (Cd sqrt(2 g h)) and diameter d (in) = 12 sqrt(4 A / pi). Only the generic sweeps drove
//   it. The orifice-equation inverse and the area-to-diameter step are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOrificeDiameterForFlow } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 cfs at 4 ft head, Cd 0.60 -> ~0.52 ft^2, ~9.76 in", () => {
  const r = computeOrificeDiameterForFlow({ q_cfs: 5, h_ft: 4, cd: 0.60 });
  const a = 5 / (0.60 * Math.sqrt(2 * 32.2 * 4));
  assert.ok(near(r.a_ft2, a), "A = Q / (Cd sqrt(2 g h))");
  assert.ok(near(r.d_in, 12 * Math.sqrt(4 * a / Math.PI)), "d = 12 sqrt(4A/pi)");
  assert.ok(r.d_in > 9.7 && r.d_in < 9.8, "~9.76 in");
});

test("More head lets a smaller orifice pass the same flow", () => {
  const low = computeOrificeDiameterForFlow({ q_cfs: 5, h_ft: 4, cd: 0.60 });
  const high = computeOrificeDiameterForFlow({ q_cfs: 5, h_ft: 16, cd: 0.60 });
  assert.ok(high.d_in < low.d_in, "higher head, smaller orifice");
});

test("Guards: non-positive flow/head, Cd outside (0,1]", () => {
  assert.ok(computeOrificeDiameterForFlow({ q_cfs: 0, h_ft: 4, cd: 0.60 }).error, "zero flow refused");
  assert.ok(computeOrificeDiameterForFlow({ q_cfs: 5, h_ft: 0, cd: 0.60 }).error, "zero head refused");
  assert.ok(computeOrificeDiameterForFlow({ q_cfs: 5, h_ft: 4, cd: 1.5 }).error, "Cd over 1 refused");
});
