// Weld travel speed for a target heat input: value-pin (calc-fab.js).
//
// computeWeldTravelSpeed: TS = (60 x V x I x eta) / (1000 x HI); AWS D1.1 / ASME IX carry no arc
//   efficiency (eta = 1), EN 1011-1 uses process factors. Only the generic sweeps drove it. The
//   relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeldTravelSpeed as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 V, 200 A, eta 1, target 40 kJ/in -> 7.2 in/min, heat-input back-check 40", () => {
  const r = compute({ V_volts: 24, I_amps: 200, eta: 1.0, HI_kjin: 40 });
  assert.ok(near(r.travel_speed_ipm, (60 * 24 * 200 * 1.0) / (1000 * 40)), "60 V I eta / (1000 HI) = 7.2");
  assert.ok(near(r.travel_speed_ipm, 7.2), "7.2 in/min");
  assert.ok(near(r.hi_check, 40), "heat input at that travel speed reproduces the target");
});

test("A lower heat-input ceiling forces a faster travel (inverse TS-HI)", () => {
  const slow = compute({ V_volts: 24, I_amps: 200, eta: 1.0, HI_kjin: 40 });
  const fast = compute({ V_volts: 24, I_amps: 200, eta: 1.0, HI_kjin: 20 });
  assert.ok(near(fast.travel_speed_ipm, 2 * slow.travel_speed_ipm), "half the HI target, twice the travel speed");
});

test("An EN-basis efficiency scales the travel speed down", () => {
  const r = compute({ V_volts: 24, I_amps: 200, eta: 0.8, HI_kjin: 40 });
  assert.ok(near(r.travel_speed_ipm, (60 * 24 * 200 * 0.8) / (1000 * 40)), "eta 0.8 -> 5.76 in/min");
});

test("Guards: non-positive volts/amps/HI, eta out of (0,1]", () => {
  assert.ok(compute({ V_volts: 0, I_amps: 200, HI_kjin: 40 }).error, "zero volts refused");
  assert.ok(compute({ V_volts: 24, I_amps: 0, HI_kjin: 40 }).error, "zero amps refused");
  assert.ok(compute({ V_volts: 24, I_amps: 200, HI_kjin: 0 }).error, "zero HI refused");
  assert.ok(compute({ V_volts: 24, I_amps: 200, eta: 1.5, HI_kjin: 40 }).error, "eta > 1 refused");
});
