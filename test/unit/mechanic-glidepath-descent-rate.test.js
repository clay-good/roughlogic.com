// Required rate of descent on a glidepath (FAA TERPS): value-pin (calc-mechanic.js).
//
// computeGlidepathDescentRate is the tangent descent relation:
//   ROD(fpm) = ground_speed(kt) x 101.269 x tan(angle)
//   path steepness = 6076.12 x tan(angle) ft/nm (318 ft/nm at 3 deg, the TERPS tangent value)
// Only the generic sweeps drove it. The 101.269 kt->fpm, the 6076.12 ft/nm, and the tangent
// (not sine) form are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGlidepathDescentRate } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("120 kt on a 3-degree ILS -> 637 fpm, 318 ft/nm", () => {
  const r = computeGlidepathDescentRate({ ground_speed_kt: 120, glidepath_angle_deg: 3 });
  const tan = Math.tan(3 * Math.PI / 180);
  assert.ok(near(r.tan, tan));
  assert.ok(near(r.rod_fpm, 120 * 101.269 * tan), "ROD = GS x 101.269 x tan(angle)");
  assert.ok(near(r.rod_fpm, 636.8740080257161));
  assert.ok(near(r.ft_per_nm, 6076.12 * tan), "steepness = 6076.12 tan(angle)");
  assert.ok(near(r.ft_per_nm, 318.43595585727235), "~318 ft/nm at 3 deg (the TERPS tangent value)");
});

test("ROD scales with GROUND speed: a tailwind demands a higher descent rate", () => {
  const slow = computeGlidepathDescentRate({ ground_speed_kt: 100, glidepath_angle_deg: 3 });
  const fast = computeGlidepathDescentRate({ ground_speed_kt: 140, glidepath_angle_deg: 3 });
  assert.ok(near(fast.rod_fpm / slow.rod_fpm, 140 / 100), "ROD is linear in ground speed");
});

test("A steeper path is a higher descent rate at the same speed", () => {
  const three = computeGlidepathDescentRate({ ground_speed_kt: 120, glidepath_angle_deg: 3 });
  const six = computeGlidepathDescentRate({ ground_speed_kt: 120, glidepath_angle_deg: 6 });
  assert.ok(near(six.ft_per_nm / three.ft_per_nm, Math.tan(6 * Math.PI / 180) / Math.tan(3 * Math.PI / 180)), "steepness follows the tangent");
  assert.ok(six.rod_fpm > three.rod_fpm);
});

test("Guards: non-positive ground speed and an angle out of (0,90) are refused", () => {
  assert.ok(computeGlidepathDescentRate({ ground_speed_kt: 0, glidepath_angle_deg: 3 }).error, "zero ground speed refused");
  assert.ok(computeGlidepathDescentRate({ ground_speed_kt: 120, glidepath_angle_deg: 0 }).error, "zero angle refused");
  assert.ok(computeGlidepathDescentRate({ ground_speed_kt: 120, glidepath_angle_deg: 90 }).error, "90 deg refused");
});
