// Max engine RPM for a mean-piston-speed ceiling: value-pin (calc-mechanic.js).
//
// computeMaxRpmFromPistonSpeed inverts MPS = stroke x RPM / 6 (ft/min):
//   rpm_max = 6 x MPS_limit / stroke ; MPS m/s = MPS ft/min x 0.00508
// Only the generic sweeps drove it. The 6 x MPS/stroke inversion and the 0.00508 ft/min->m/s
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMaxRpmFromPistonSpeed } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3.48 in stroke, 4,000 ft/min ceiling -> 6,897 rpm (20.3 m/s)", () => {
  const r = computeMaxRpmFromPistonSpeed({ stroke_in: 3.48, mps_limit_fpm: 4000 });
  assert.ok(near(r.rpm_max, 6 * 4000 / 3.48), "rpm_max = 6 x MPS_limit / stroke");
  assert.ok(near(r.rpm_max, 6896.551724137931));
  assert.ok(near(r.mps_limit_ms, 4000 * 0.00508), "m/s = ft/min x 0.00508");
  assert.ok(near(r.mps_limit_ms, 20.32));
});

test("A longer stroke lowers the RPM cap for the same piston-speed limit (the stroker trade)", () => {
  const short = computeMaxRpmFromPistonSpeed({ stroke_in: 3.0, mps_limit_fpm: 4000 });
  const long = computeMaxRpmFromPistonSpeed({ stroke_in: 4.0, mps_limit_fpm: 4000 });
  assert.ok(near(long.rpm_max / short.rpm_max, 3.0 / 4.0), "rpm cap is inverse in stroke");
  assert.ok(long.rpm_max < short.rpm_max);
});

test("A higher piston-speed ceiling raises the RPM cap proportionally", () => {
  const street = computeMaxRpmFromPistonSpeed({ stroke_in: 3.48, mps_limit_fpm: 4000 });
  const race = computeMaxRpmFromPistonSpeed({ stroke_in: 3.48, mps_limit_fpm: 5000 });
  assert.ok(near(race.rpm_max / street.rpm_max, 5000 / 4000), "cap scales with the chosen ceiling");
});

test("Guards: non-positive stroke or limit are refused", () => {
  assert.ok(computeMaxRpmFromPistonSpeed({ stroke_in: 0, mps_limit_fpm: 4000 }).error, "zero stroke refused");
  assert.ok(computeMaxRpmFromPistonSpeed({ stroke_in: 3.48, mps_limit_fpm: 0 }).error, "zero limit refused");
});
