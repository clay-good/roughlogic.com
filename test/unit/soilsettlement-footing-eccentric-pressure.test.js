// Eccentric footing bearing pressure: value-pin (calc-soilsettlement.js).
//
// computeFootingEccentricPressure: e = M/P, kern = B/6. Inside the middle-third kern (e <= B/6):
//   q = (P/BL)(1 +/- 6e/B), full bearing length B. Outside (e > B/6): heel lifts, triangular bearing
//   over 3(B/2 - e), q_min = 0, q_max = 2P/(3L(B/2 - e)). Authored from the rigid-footing statics,
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFootingEccentricPressure as compute } from "../../calc-soilsettlement.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Inside the kern: P 100 kip, M 50 kip-ft, 6x6 footing", () => {
  const r = compute({ p_kip: 100, m_kft: 50, b_ft: 6, l_ft: 6 });
  assert.ok(near(r.e_ft, 0.5), "M/P = 0.5 ft");
  assert.ok(near(r.kern, 1), "B/6 = 1 ft");
  const qavg = 100 / 36;
  assert.ok(near(r.q_max_ksf, qavg * (1 + 6 * 0.5 / 6)), "4.167 ksf");
  assert.ok(near(r.q_min_ksf, qavg * (1 - 6 * 0.5 / 6)), "1.389 ksf");
  assert.ok(near(r.bearing_len_ft, 6), "full B");
  assert.match(r.kern_status, /inside the middle-third kern/);
});

test("Outside the kern: M 200 kip-ft lifts the heel into a triangle", () => {
  const r = compute({ p_kip: 100, m_kft: 200, b_ft: 6, l_ft: 6 });
  assert.ok(near(r.e_ft, 2), "M/P = 2 ft > B/6");
  assert.ok(near(r.q_max_ksf, 2 * 100 / (3 * 6 * (3 - 2))), "11.11 ksf");
  assert.ok(near(r.q_min_ksf, 0), "heel lifts");
  assert.ok(near(r.bearing_len_ft, 3 * (3 - 2)), "3(B/2 - e) = 3 ft");
  assert.match(r.kern_status, /outside the kern/);
});

test("Guards: nonpositive load, eccentricity past the edge", () => {
  assert.ok(compute({ p_kip: 0, m_kft: 50, b_ft: 6, l_ft: 6 }).error, "P > 0");
  assert.ok(compute({ p_kip: 100, m_kft: 350, b_ft: 6, l_ft: 6 }).error, "e >= B/2 overturns");
});
