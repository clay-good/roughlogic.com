// Conductive duct heat gain: value-pin (calc-hvacairside.js).
//
// computeDuctHeatGain: U = 1/R, Q = U A dT, air-temperature change dT_air = Q/(1.08 x cfm). Authored
//   from steady-state conduction, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDuctHeatGain as compute } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R-6 duct, 100 ft^2, 30 F difference, 1000 cfm", () => {
  const r = compute({ R_duct: 6, A_ft2: 100, dT_F: 30, cfm: 1000 });
  assert.ok(near(r.U, 1 / 6), "U = 1/R");
  assert.ok(near(r.Q_btuh, (1 / 6) * 100 * 30), "500 Btu/hr");
  assert.ok(near(r.dT_air, 500 / (1.08 * 1000)), "0.463 F rise");
});

test("Doubling R halves the gain", () => {
  const a = compute({ R_duct: 6, A_ft2: 100, dT_F: 30, cfm: 1000 });
  const b = compute({ R_duct: 12, A_ft2: 100, dT_F: 30, cfm: 1000 });
  assert.ok(near(b.Q_btuh, a.Q_btuh / 2), "half the loss");
});

test("Guards: nonpositive R, air change exceeding the driving difference", () => {
  assert.ok(compute({ R_duct: 0, A_ft2: 100, dT_F: 30, cfm: 1000 }).error, "R > 0");
  assert.ok(compute({ R_duct: 0.1, A_ft2: 100, dT_F: 65, cfm: 100 }).error, "linear model breaks down");
});
