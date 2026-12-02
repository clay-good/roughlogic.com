// Orifice discharge: value-pin (calc-plumbing.js).
//
// computeOrificeFlow is the small-orifice discharge Q = Cd*A*sqrt(2*g*h) with
// g = 32.2 ft/s^2, Cd ~ 0.6 sharp-edged, head to the orifice centroid; the flow
// scales with the square root of the head. Only the generic bounds sweeps drove
// it; no test pinned the values. They are the orifice equation, not read from
// the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOrificeFlow } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { d_in: 6, h_ft: 4, cd: 0.60 };

test("Orifice area A = pi/4 * (d/12)^2, and discharge Q = Cd*A*sqrt(2*g*h)", () => {
  const r = computeOrificeFlow(base);
  assert.ok(near(r.a_ft2, (Math.PI / 4) * Math.pow(6 / 12, 2)), "A = pi/4 (d/12)^2");
  assert.ok(near(r.q_cfs, 0.60 * r.a_ft2 * Math.sqrt(2 * 32.2 * 4)), "Q = Cd A sqrt(2gh)");
  // 6 in orifice, 4 ft head, Cd 0.6 -> ~1.89 cfs.
  assert.ok(Math.abs(r.q_cfs - 1.891) < 0.005, `~1.89 cfs, got ${r.q_cfs}`);
  assert.ok(near(r.q_gpm, r.q_cfs * (60 * 1728 / 231)), "cfs -> gpm x 448.83");
});

test("Flow scales with the square root of head and linearly with Cd", () => {
  const b = computeOrificeFlow(base);
  assert.ok(near(computeOrificeFlow({ ...base, h_ft: 16 }).q_cfs, 2 * b.q_cfs), "4x head -> 2x flow");
  assert.ok(near(computeOrificeFlow({ ...base, cd: 0.30 }).q_cfs, b.q_cfs / 2), "half Cd -> half flow");
});

test("A head below the orifice radius flows as a weir, not an orifice", () => {
  // head < d/24 ft (the radius in feet) is rejected.
  assert.ok(computeOrificeFlow({ d_in: 6, h_ft: 0.2, cd: 0.6 }).error, "head under the radius");
  // Just above the radius is accepted.
  assert.ok(!computeOrificeFlow({ d_in: 6, h_ft: 0.3, cd: 0.6 }).error, "head above the radius ok");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeOrificeFlow({ ...base, d_in: 0 }).error, "d <= 0");
  assert.ok(computeOrificeFlow({ ...base, h_ft: 0 }).error, "h <= 0");
  assert.ok(computeOrificeFlow({ ...base, cd: 0 }).error, "Cd <= 0");
  assert.ok(computeOrificeFlow({ ...base, cd: 1.2 }).error, "Cd > 1");
});
