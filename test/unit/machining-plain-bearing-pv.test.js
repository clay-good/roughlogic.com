// Plain (sleeve/journal) bearing pressure and PV: value-pin (calc-machining.js).
//
// computePlainBearingPressurePv sizes a sleeve bearing on projected pressure and
// the PV factor: P = W/(L*D) on the projected area, journal surface velocity
// V = pi*D*N/12 ft/min, and PV = P*V, the product that governs frictional heat
// and wear, checked against the ~50,000 psi-ft/min oil-impregnated-bronze
// guidepost. Only the generic bounds sweeps drove it; no test pinned the values.
// They are the Machinery's Handbook relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePlainBearingPressurePv } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { radial_load_lbf: 800, journal_diameter_in: 1.0, bearing_length_in: 1.5, speed_rpm: 300 };

test("P = W/(L*D) on the projected area, V = pi*D*N/12, PV = P*V", () => {
  const r = computePlainBearingPressurePv(base);
  assert.ok(near(r.projected_pressure_psi, 800 / (1.5 * 1.0)), "P = W/(L D)");
  assert.ok(Math.abs(r.projected_pressure_psi - 533.333) < 0.01, `~533 psi, got ${r.projected_pressure_psi}`);
  assert.ok(near(r.surface_velocity_fpm, (Math.PI * 1.0 * 300) / 12), "V = pi D N/12");
  assert.ok(Math.abs(r.surface_velocity_fpm - 78.54) < 0.01, `~78.5 fpm, got ${r.surface_velocity_fpm}`);
  assert.ok(near(r.pv_factor, r.projected_pressure_psi * r.surface_velocity_fpm), "PV = P V");
  assert.ok(Math.abs(r.pv_factor - 41888) < 1, `~41,888 psi-ft/min, got ${r.pv_factor}`);
});

test("PV flag trips at the ~50,000 psi-ft/min guidepost", () => {
  const within = computePlainBearingPressurePv(base);
  assert.ok(within.pv_factor < 50000 && /within/i.test(within.pv_flag), "example is within the limit");
  // raise the speed until PV clears 50,000
  const fast = computePlainBearingPressurePv({ ...base, speed_rpm: 400 });
  assert.ok(fast.pv_factor > 50000 && /above/i.test(fast.pv_flag), "oversped bearing is flagged above");
});

test("Pressure falls with more bearing area; velocity scales with diameter and speed", () => {
  const b = computePlainBearingPressurePv(base);
  assert.ok(near(computePlainBearingPressurePv({ ...base, bearing_length_in: 3.0 }).projected_pressure_psi, b.projected_pressure_psi / 2), "2x length -> half the pressure");
  assert.ok(near(computePlainBearingPressurePv({ ...base, speed_rpm: 600 }).surface_velocity_fpm, 2 * b.surface_velocity_fpm), "2x rpm -> 2x velocity");
});

test("Invalid inputs are refused", () => {
  assert.ok(computePlainBearingPressurePv({ ...base, radial_load_lbf: 0 }).error, "W <= 0");
  assert.ok(computePlainBearingPressurePv({ ...base, journal_diameter_in: 0 }).error, "D <= 0");
  assert.ok(computePlainBearingPressurePv({ ...base, bearing_length_in: 0 }).error, "L <= 0");
  assert.ok(computePlainBearingPressurePv({ ...base, speed_rpm: 0 }).error, "N <= 0");
});
