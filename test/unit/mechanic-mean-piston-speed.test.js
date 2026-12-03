// Mean piston speed: value-pin (calc-mechanic.js).
//
// computeMeanPistonSpeed is the engine-building identity MPS = 2 x stroke x RPM.
// With stroke in inches that is stroke_in x RPM / 6 ft/min (2/12 = 1/6), and the
// metric form is x 0.00508 (1 ft/min = 0.00508 m/s). The regime bands are 4,000 and
// 4,500 ft/min. Only the generic sweeps drove it. The ft/min identity, the metric
// factor, and the band thresholds are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMeanPistonSpeed } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("MPS (ft/min) = 2 x stroke(ft) x RPM = stroke_in x RPM / 6", () => {
  const r = computeMeanPistonSpeed({ stroke_in: 3.48, rpm: 6000 });
  // 2 x (3.48/12) ft x 6000 = 2 x 0.29 x 6000 = 3,480 ft/min.
  assert.ok(near(r.mps_fpm, 2 * (3.48 / 12) * 6000), "2 x stroke(ft) x RPM = 3,480 ft/min");
  assert.ok(near(r.mps_fpm, 3480));
});

test("Metric speed = ft/min x 0.00508 (1 ft/min = 0.00508 m/s)", () => {
  const r = computeMeanPistonSpeed({ stroke_in: 3.48, rpm: 6000 });
  assert.ok(near(r.mps_ms, 3480 * 0.00508), "3,480 ft/min x 0.00508 = 17.68 m/s");
  assert.ok(near(r.mps_ms, 17.6784));
});

test("Doubling RPM doubles the piston speed (linear in RPM and stroke)", () => {
  const base = computeMeanPistonSpeed({ stroke_in: 3.48, rpm: 3000 });
  const dbl = computeMeanPistonSpeed({ stroke_in: 3.48, rpm: 6000 });
  assert.ok(near(dbl.mps_fpm, 2 * base.mps_fpm), "2x RPM -> 2x MPS");
  const longer = computeMeanPistonSpeed({ stroke_in: 6.96, rpm: 3000 });
  assert.ok(near(longer.mps_fpm, 2 * base.mps_fpm), "2x stroke -> 2x MPS");
});

test("Regime bands fall at 4,000 and 4,500 ft/min", () => {
  // stroke_in x rpm / 6: pick RPMs that straddle each threshold for a 4 in stroke.
  // 4 in: 6/stroke x fpm = rpm; 4,000 ft/min at a 4 in stroke = 6000 rpm, 4,500 = 6750 rpm.
  const street = computeMeanPistonSpeed({ stroke_in: 4, rpm: 5900 }); // 3,933 ft/min
  assert.match(street.regime, /street|endurance/, "under 4,000 reads street/endurance");
  const perf = computeMeanPistonSpeed({ stroke_in: 4, rpm: 6100 }); // 4,067 ft/min
  assert.match(perf.regime, /performance/, "4,000-4,500 reads performance");
  const race = computeMeanPistonSpeed({ stroke_in: 4, rpm: 6800 }); // 4,533 ft/min
  assert.match(race.regime, /race/, "over 4,500 reads race-only");
});

test("Non-positive stroke or RPM is refused", () => {
  assert.ok(computeMeanPistonSpeed({ stroke_in: 0, rpm: 6000 }).error, "zero stroke refused");
  assert.ok(computeMeanPistonSpeed({ stroke_in: 3.48, rpm: 0 }).error, "zero RPM refused");
});
