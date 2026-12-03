// Interference shrink-fit assembly temperature: value-pin (calc-fab.js).
//
// computeShrinkFit: thermal growth delta_dia = alpha x dia x delta_T, so delta_T = (interference +
//   clearance) / (alpha x dia); heat-to = ambient + delta_T; chill-to = ambient - delta_T (null when
//   colder than liquid nitrogen, -320 F). Steel alpha ~ 6.5e-6 per F. Only the generic sweeps drove it.
//   The relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShrinkFit as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4 in dia, 0.004 interference + 0.002 clearance, steel alpha, 70 F -> 230.8 F swing", () => {
  const r = compute({ nominal_dia_in: 4.0, interference_in: 0.004, clearance_in: 0.002, alpha_per_f: 0.0000065, ambient_f: 70 });
  assert.ok(near(r.delta_t_f, (0.004 + 0.002) / (0.0000065 * 4.0)), "(int + clr) / (alpha dia) = 230.77 F");
  assert.ok(near(r.heat_to_f, 70 + r.delta_t_f), "heat to 300.77 F");
  assert.ok(near(r.chill_to_f, 70 - r.delta_t_f), "chill to -160.77 F (above -320)");
});

test("A large swing that would need colder than liquid nitrogen reports no chill path", () => {
  const r = compute({ nominal_dia_in: 1.0, interference_in: 0.004, clearance_in: 0, alpha_per_f: 0.0000065, ambient_f: 70 });
  assert.ok(near(r.delta_t_f, 0.004 / (0.0000065 * 1.0)), "615.4 F swing");
  assert.equal(r.chill_to_f, null, "70 - 615 = -545 F is below -320, so chilling alone cannot do it");
});

test("Guards: non-positive diameter and alpha, negative interference/clearance", () => {
  assert.ok(compute({ nominal_dia_in: 0, interference_in: 0.004 }).error, "zero diameter refused");
  assert.ok(compute({ nominal_dia_in: 4, interference_in: 0.004, alpha_per_f: 0 }).error, "zero alpha refused");
  assert.ok(compute({ nominal_dia_in: 4, interference_in: -0.004 }).error, "negative interference refused");
});
