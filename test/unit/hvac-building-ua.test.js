// Whole-building heat-loss coefficient UA (ASHRAE/RESNET): value-pin (calc-hvac.js).
//
// computeBuildingUa: conductance = sum(area_i / R_i); infiltration UA = 1.08 x cfm
//   (1.08 = 60 x 0.075 x 0.24 sensible-air constant); UA = conductance + infiltration;
//   design load Q = UA x dT.
// Only the generic sweeps drove it. The sum(A/R) conductance, the 1.08 infiltration constant,
// and Q = UA x dT are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBuildingUa } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Four assemblies + 50 cfm infiltration at 70 degF design dT", () => {
  const r = computeBuildingUa({ assemblies: [{ area: 1200, r: 17 }, { area: 1500, r: 38 }, { area: 200, r: 3 }, { area: 1500, r: 19 }], cfm_inf: 50, dt_f: 70 });
  assert.ok(near(r.cond, 1200 / 17 + 1500 / 38 + 200 / 3 + 1500 / 19), "conductance = sum(A/R)");
  assert.ok(near(r.cond, 255.67595459236327));
  assert.ok(near(r.ua_inf, 1.08 * 50), "infiltration UA = 1.08 x cfm");
  assert.equal(r.ua_inf, 54);
  assert.ok(near(r.ua, r.cond + r.ua_inf), "UA = conductance + infiltration");
  assert.ok(near(r.ua, 309.67595459236327));
  assert.ok(near(r.design_load, r.ua * 70), "design load Q = UA x dT");
  assert.ok(near(r.design_load, 21677.31682146543));
});

test("A better-insulated assembly contributes less conductance (A/R)", () => {
  const poor = computeBuildingUa({ assemblies: [{ area: 1000, r: 10 }], cfm_inf: 0 });
  const good = computeBuildingUa({ assemblies: [{ area: 1000, r: 20 }], cfm_inf: 0 });
  assert.ok(near(good.cond, poor.cond / 2), "doubling R halves the conductance");
});

test("No design dT yields a null design load", () => {
  const r = computeBuildingUa({ assemblies: [{ area: 1000, r: 20 }], cfm_inf: 0, dt_f: 0 });
  assert.equal(r.design_load, null);
});

test("Guards: empty assembly list, a non-positive area or R, and negative infiltration", () => {
  assert.ok(computeBuildingUa({ assemblies: [], cfm_inf: 0 }).error, "no assemblies refused");
  assert.ok(computeBuildingUa({ assemblies: [{ area: 0, r: 20 }] }).error, "zero area refused");
  assert.ok(computeBuildingUa({ assemblies: [{ area: 1000, r: 0 }] }).error, "zero R refused");
  assert.ok(computeBuildingUa({ assemblies: [{ area: 1000, r: 20 }], cfm_inf: -5 }).error, "negative infiltration refused");
});
