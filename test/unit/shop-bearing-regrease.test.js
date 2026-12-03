// Bearing relubrication quantity and interval: value-pin (calc-shop.js).
//
// computeBearingRegrease is the standard bearing-maintenance relation:
//   grease (g) = 0.005 x OD_mm x width_mm
//   base interval (hr) = K x (14,000,000 / (rpm x sqrt(bore_mm)) - 4 x bore_mm)
//     K = 10 radial ball, 5 cylindrical/needle, 1 spherical/tapered
//   corrected = base x correction_factor ; days = corrected / duty_hours_per_day
// Only the generic sweeps drove it. The 0.005 quantity rule, the interval relation, and the
// K ladder are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBearingRegrease } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6310 ball bearing (110/27/50) at 1,800 rpm -> 14.85 g, ~9,000 h", () => {
  const r = computeBearingRegrease({ od_mm: 110, width_mm: 27, bore_mm: 50, rpm: 1800, correction_factor: 1, duty_hours_per_day: 24, bearing_type: "ball" });
  assert.ok(near(r.grease_grams, 0.005 * 110 * 27), "G = 0.005 OD width");
  assert.ok(near(r.grease_grams, 14.85));
  assert.ok(near(r.base_interval_hr, 10 * (14000000 / (1800 * Math.sqrt(50)) - 4 * 50)), "K=10 x (14e6/(rpm sqrt bore) - 4 bore)");
  assert.ok(near(r.base_interval_hr, 8999.438818457404), "about 9,000 hours");
  assert.ok(near(r.corrected_interval_hr, r.base_interval_hr * 1), "correction 1.0 leaves it unchanged");
  assert.ok(near(r.interval_days, r.corrected_interval_hr / 24), "days = hr / duty hours");
});

test("The K ladder: spherical (K=1) regreases ten times as often as ball (K=10)", () => {
  const ball = computeBearingRegrease({ od_mm: 110, width_mm: 27, bore_mm: 50, rpm: 1800, bearing_type: "ball" });
  const cyl = computeBearingRegrease({ od_mm: 110, width_mm: 27, bore_mm: 50, rpm: 1800, bearing_type: "cylindrical" });
  const sph = computeBearingRegrease({ od_mm: 110, width_mm: 27, bore_mm: 50, rpm: 1800, bearing_type: "spherical" });
  assert.ok(near(cyl.base_interval_hr, ball.base_interval_hr / 2), "cylindrical K=5 is half the ball interval");
  assert.ok(near(sph.base_interval_hr, ball.base_interval_hr / 10), "spherical K=1 is a tenth");
  assert.ok(near(sph.base_interval_hr, 899.9438818457404));
});

test("The correction factor only shortens the interval (vertical + hot = quarter)", () => {
  const base = computeBearingRegrease({ od_mm: 110, width_mm: 27, bore_mm: 50, rpm: 1800, bearing_type: "ball" });
  const harsh = computeBearingRegrease({ od_mm: 110, width_mm: 27, bore_mm: 50, rpm: 1800, correction_factor: 0.25, bearing_type: "ball" });
  assert.ok(near(harsh.corrected_interval_hr, base.base_interval_hr * 0.25), "0.25 correction -> quarter the interval");
});

test("Guards: bore >= OD, non-positive rpm, bad type, and a correction above 1 are refused", () => {
  assert.ok(computeBearingRegrease({ od_mm: 50, width_mm: 27, bore_mm: 50, rpm: 1800, bearing_type: "ball" }).error, "bore = OD refused");
  assert.ok(computeBearingRegrease({ od_mm: 110, width_mm: 27, bore_mm: 50, rpm: 0, bearing_type: "ball" }).error, "zero rpm refused");
  assert.ok(computeBearingRegrease({ od_mm: 110, width_mm: 27, bore_mm: 50, rpm: 1800, bearing_type: "angular" }).error, "bad type refused");
  assert.ok(computeBearingRegrease({ od_mm: 110, width_mm: 27, bore_mm: 50, rpm: 1800, correction_factor: 1.5, bearing_type: "ball" }).error, "correction > 1 refused");
});
