// At-rest earth pressure (Jaky): value-pin (calc-geotech.js).
//
// computeAtRestEarthPressure sizes the lateral thrust on a non-yielding wall (a
// basement wall, a braced cut, a rigid culvert) from the at-rest coefficient
// K0 = 1 - sin(phi) (Jaky 1944): resultant soil thrust P0 = 0.5*K0*gamma*H^2
// acting at H/3 above the base, plus a uniform-surcharge thrust K0*q*H at H/2.
// Only generic bounds sweeps drove it; no test pinned its values. An understated
// at-rest pressure under-designs the wall (an overturning / wall-failure risk),
// so the coefficient, the thrusts, and the resultant height are pinned here,
// authored from Jaky and statics, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAtRestEarthPressure } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const K0 = (phiDeg) => 1 - Math.sin((phiDeg * Math.PI) / 180);

test("Jaky: K0 = 1 - sin(phi), and is 0.5 at phi = 30 deg", () => {
  assert.ok(near(computeAtRestEarthPressure({ phi: 30, gamma: 120, h_ft: 10 }).k0, 0.5), "phi 30 -> 0.5");
  for (const phi of [15, 25, 35, 45]) {
    assert.ok(near(computeAtRestEarthPressure({ phi, gamma: 120, h_ft: 10 }).k0, K0(phi)), `phi ${phi}`);
  }
});

test("At-rest pressure at the base is K0 * gamma * H", () => {
  const r = computeAtRestEarthPressure({ phi: 30, gamma: 120, h_ft: 10 });
  assert.ok(near(r.p0_base, 0.5 * 120 * 10), "600 psf at base"); // 0.5*120*10
});

test("Soil thrust P0 = 0.5 * K0 * gamma * H^2 (a triangular distribution)", () => {
  const r = computeAtRestEarthPressure({ phi: 30, gamma: 120, h_ft: 10 });
  assert.ok(near(r.p0_soil, 0.5 * 0.5 * 120 * 100), "3000 lb/ft"); // 0.5*K0*gamma*H^2
  // Quadratic in H: doubling the height quadruples the soil thrust.
  const r2 = computeAtRestEarthPressure({ phi: 30, gamma: 120, h_ft: 20 });
  assert.ok(near(r2.p0_soil, 4 * r.p0_soil), "P0 scales with H^2");
});

test("Surcharge thrust is K0 * q * H (uniform over the height)", () => {
  const r = computeAtRestEarthPressure({ phi: 30, gamma: 120, h_ft: 10, q: 200 });
  assert.ok(near(r.p0_surch, 0.5 * 200 * 10), "1000 lb/ft"); // K0*q*H
  assert.ok(near(r.p0_tot, r.p0_soil + r.p0_surch), "total = soil + surcharge");
});

test("Resultant acts at H/3 with no surcharge, and is raised by a surcharge", () => {
  const noQ = computeAtRestEarthPressure({ phi: 30, gamma: 120, h_ft: 12 });
  assert.ok(near(noQ.y_bar, 12 / 3), "triangular soil load resultant at H/3");
  // The uniform surcharge load acts at H/2, so adding it raises the combined
  // resultant above H/3: y_bar = (Psoil*H/3 + Psurch*H/2) / Ptot.
  const withQ = computeAtRestEarthPressure({ phi: 30, gamma: 120, h_ft: 12, q: 300 });
  const expected = (withQ.p0_soil * (12 / 3) + withQ.p0_surch * (12 / 2)) / withQ.p0_tot;
  assert.ok(near(withQ.y_bar, expected), "weighted resultant height");
  assert.ok(withQ.y_bar > 12 / 3, "surcharge raises the resultant");
});

test("The at-rest coefficient exceeds the Rankine active coefficient at the same phi", () => {
  // K0 = 1 - sin(phi) is larger than Ka = (1 - sin)/(1 + sin), so a non-yielding
  // wall carries more than one free to reach the active state.
  const phi = 30, s = Math.sin((phi * Math.PI) / 180);
  const r = computeAtRestEarthPressure({ phi, gamma: 120, h_ft: 10 });
  assert.ok(r.k0 > (1 - s) / (1 + s), "K0 > Ka");
});

test("Out-of-range inputs are refused", () => {
  assert.ok(computeAtRestEarthPressure({ phi: 0, gamma: 120, h_ft: 10 }).error, "phi <= 0");
  assert.ok(computeAtRestEarthPressure({ phi: 50, gamma: 120, h_ft: 10 }).error, "phi >= 50");
  assert.ok(computeAtRestEarthPressure({ phi: 30, gamma: 0, h_ft: 10 }).error, "gamma <= 0");
  assert.ok(computeAtRestEarthPressure({ phi: 30, gamma: 120, h_ft: 0 }).error, "H <= 0");
  assert.ok(computeAtRestEarthPressure({ phi: 30, gamma: 120, h_ft: 10, q: -1 }).error, "q < 0");
});
