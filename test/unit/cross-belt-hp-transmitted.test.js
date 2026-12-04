// Belt power transmitted: value-pin (calc-cross.js).
//
// computeBeltHpTransmitted: P = (T1 - T2) V / 33000 hp, belt speed V = pi D N / 12 ft/min; only
//   the effective tension Te = T1 - T2 does work. Only the generic sweeps drove it. Values authored
//   from the power relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBeltHpTransmitted as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("T1 250 lb, T2 100 lb, 6 in sheave at 1750 rpm", () => {
  const r = compute({ tight_side_tension_lb: 250, slack_side_tension_lb: 100, sheave_diameter_in: 6, sheave_rpm: 1750 });
  assert.ok(near(r.belt_speed_fpm, Math.PI * 6 * 1750 / 12), "2749 ft/min");
  assert.ok(near(r.effective_tension_lb, 250 - 100), "150 lb net tension");
  assert.ok(near(r.power_hp, (250 - 100) * (Math.PI * 6 * 1750 / 12) / 33000), "12.49 HP");
});

test("Only the tension difference does work -- raising both sides equally adds nothing", () => {
  const a = compute({ tight_side_tension_lb: 250, slack_side_tension_lb: 100, sheave_diameter_in: 6, sheave_rpm: 1750 });
  const b = compute({ tight_side_tension_lb: 350, slack_side_tension_lb: 200, sheave_diameter_in: 6, sheave_rpm: 1750 });
  assert.ok(near(a.power_hp, b.power_hp), "same Te, same power");
});

test("Guards: missing slack tension, non-positive speed", () => {
  assert.ok(compute({ tight_side_tension_lb: 250, sheave_diameter_in: 6, sheave_rpm: 1750 }).error, "both tensions required");
  assert.ok(compute({ tight_side_tension_lb: 250, slack_side_tension_lb: 100, sheave_diameter_in: 6, sheave_rpm: 0 }).error, "speed positive");
});
