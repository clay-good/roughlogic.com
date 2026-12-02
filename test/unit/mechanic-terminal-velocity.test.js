// Terminal velocity (drag balances weight): value-pin (calc-mechanic.js).
//
// computeTerminalVelocity solves W = 1/2*rho*V^2*Cd*A for the steady speed:
// V_t = sqrt(2*W/(rho_mass*Cd*A)) with rho_mass = (weight density)/g,
// g = 32.174 ft/s^2; from rest v = Vt*tanh(g*t/Vt), so 95% of terminal is
// reached after (Vt/g)*atanh(0.95) seconds and (Vt^2/g)*ln(1/sqrt(1-0.95^2))
// feet. Only the generic bounds sweeps drove it; no test pinned the values.
// They are the drag-balance formulas, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTerminalVelocity } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const g = 32.174;
const base = { weight_lb: 180, frontal_area_ft2: 7, drag_coefficient: 0.7, air_density_lb_ft3: 0.0765 };
const Vt = (W, A, Cd, rhoW) => Math.sqrt((2 * W) / ((rhoW / g) * Cd * A));

test("Terminal velocity V_t = sqrt(2W/((rho/g)*Cd*A)); the 180 lb skydiver ~ 120 mph", () => {
  const r = computeTerminalVelocity(base);
  assert.ok(near(r.terminal_velocity_fps, Vt(180, 7, 0.7, 0.0765)), "V_t formula");
  assert.ok(Math.abs(r.terminal_velocity_mph - 120) < 1, `~120 mph, got ${r.terminal_velocity_mph}`);
});

test("ft/s -> mph uses 3600/5280 = 0.6818", () => {
  const r = computeTerminalVelocity(base);
  assert.ok(near(r.terminal_velocity_mph, r.terminal_velocity_fps * (3600 / 5280), 1e-6), "mph = fps * 3600/5280");
});

test("V scales with sqrt(W) and inversely with sqrt(Cd*A)", () => {
  const b = computeTerminalVelocity(base);
  assert.ok(near(computeTerminalVelocity({ ...base, weight_lb: 360 }).terminal_velocity_fps, b.terminal_velocity_fps * Math.sqrt(2)), "double W -> sqrt(2) x V");
  assert.ok(near(computeTerminalVelocity({ ...base, drag_coefficient: 1.4 }).terminal_velocity_fps, b.terminal_velocity_fps / Math.sqrt(2)), "double Cd -> V/sqrt(2)");
  assert.ok(near(computeTerminalVelocity({ ...base, frontal_area_ft2: 28 }).terminal_velocity_fps, b.terminal_velocity_fps / 2), "4x A -> V/2");
});

test("Approach from rest: 95% of terminal at (Vt/g)*atanh(0.95) s and (Vt^2/g)*ln(1/sqrt(1-0.95^2)) ft", () => {
  const r = computeTerminalVelocity(base);
  const V = r.terminal_velocity_fps;
  assert.ok(near(r.time_to_95_s, (V / g) * Math.atanh(0.95)), "time to 95%");
  assert.ok(near(r.distance_to_95_ft, ((V * V) / g) * Math.log(1 / Math.sqrt(1 - 0.95 * 0.95))), "distance to 95%");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeTerminalVelocity({ ...base, weight_lb: 0 }).error, "W <= 0");
  assert.ok(computeTerminalVelocity({ ...base, frontal_area_ft2: 0 }).error, "A <= 0");
  assert.ok(computeTerminalVelocity({ ...base, drag_coefficient: 0 }).error, "Cd <= 0");
  assert.ok(computeTerminalVelocity({ ...base, air_density_lb_ft3: 0 }).error, "rho <= 0");
});
