// Dynamic hydroplaning speed: value-pin (calc-trucking.js).
//
// computeHydroplaningSpeed: the NASA/FAA relation that depends only on tire inflation pressure -- a rolling
//   (spin-down) wheel loses contact at Vp = 9 sqrt(P) knots, a locked/stationary wheel begins earlier at
//   7.7 sqrt(P) knots; 1 knot = 1.1507794 mph. Only the generic sweeps drove it. The relation is authored
//   here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydroplaningSpeed as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const K = 1.1507794;

test("100 psi truck tire -> 90 kt / 103.6 mph rolling, 77 kt / 88.6 mph spin-up onset", () => {
  const r = compute({ tire_pressure_psi: 100 });
  assert.ok(near(r.hydroplaning_speed_knots, 9 * Math.sqrt(100)), "9 sqrt(P) = 90 kt");
  assert.ok(near(r.hydroplaning_speed_mph, 9 * Math.sqrt(100) * K), "~103.6 mph");
  assert.ok(near(r.spinup_onset_knots, 7.7 * Math.sqrt(100)), "7.7 sqrt(P) = 77 kt");
  assert.ok(near(r.spinup_onset_mph, 7.7 * Math.sqrt(100) * K), "~88.6 mph, the worse braking case");
  assert.ok(near(r.hydroplaning_speed_mph, 103.57, 0.01), "pinned decimal");
});

test("A low-pressure car tire hydroplanes far slower (why underinflation is dangerous in rain)", () => {
  const r = compute({ tire_pressure_psi: 24 });
  assert.ok(near(r.hydroplaning_speed_mph, 9 * Math.sqrt(24) * K), "9 sqrt(24) kt");
  assert.ok(r.hydroplaning_speed_mph < 55, "~51 mph, below highway speed");
});

test("Guards: non-positive pressure", () => {
  assert.ok(compute({ tire_pressure_psi: 0 }).error, "zero pressure refused");
  assert.ok(compute({ tire_pressure_psi: -10 }).error, "negative pressure refused");
});
