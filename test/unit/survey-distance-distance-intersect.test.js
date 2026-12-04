// Distance-distance (swing-tie) intersection: value-pin (calc-survey.js).
//
// computeDistanceDistanceIntersect: with control points d apart, a = (r0^2 - r1^2 + d^2)/(2d) along the
//   line and h = sqrt(r0^2 - a^2) each side; two mirror solutions. Only the generic sweeps drove it.
//   Values authored from two-circle geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDistanceDistanceIntersect as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Symmetric 5-5 swing over a 6 ft base: offset h = 4, mirror at N = +/-4, E = 3", () => {
  // control0 (0,0), control1 (0,6) E apart; r0 = r1 = 5. a = (25-25+36)/12 = 3, h = sqrt(25-9) = 4.
  const r = compute({ n0_ft: 0, e0_ft: 0, dist0_ft: 5, n1_ft: 0, e1_ft: 6, dist1_ft: 5 });
  assert.ok(near(r.d_ft, 6), "base separation");
  assert.ok(near(r.offset_h_ft, 4), "h = sqrt(r0^2 - a^2)");
  assert.ok(near(r.sol1_n_ft, -4) && near(r.sol1_e_ft, 3), "solution 1");
  assert.ok(near(r.sol2_n_ft, 4) && near(r.sol2_e_ft, 3), "solution 2 is the mirror");
  assert.equal(r.tangent, false);
});

test("Circles that just touch give a single (tangent) solution", () => {
  // d = 10, r0 = 6, r1 = 4: r0 + r1 = 10 = d exactly -> tangent, h = 0
  const r = compute({ n0_ft: 0, e0_ft: 0, dist0_ft: 6, n1_ft: 0, e1_ft: 10, dist1_ft: 4 });
  assert.ok(near(r.offset_h_ft, 0), "tangent -> h = 0");
  assert.equal(r.tangent, true);
  assert.ok(near(r.sol1_n_ft, r.sol2_n_ft) && near(r.sol1_e_ft, r.sol2_e_ft), "single point");
});

test("Guards: distances too short to meet, one circle inside the other", () => {
  assert.ok(compute({ n0_ft: 0, e0_ft: 0, dist0_ft: 2, n1_ft: 0, e1_ft: 10, dist1_ft: 2 }).error, "too short");
  assert.ok(compute({ n0_ft: 0, e0_ft: 0, dist0_ft: 20, n1_ft: 0, e1_ft: 1, dist1_ft: 2 }).error, "inside");
});
