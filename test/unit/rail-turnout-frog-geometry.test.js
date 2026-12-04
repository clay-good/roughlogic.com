import test from "node:test";
import assert from "node:assert/strict";
import { computeTurnoutFrogGeometry as compute } from "../../calc-rail.js";

// Expected values authored from the published turnout geometry. The frog number
// N is a slope: N units along the centerline per unit of spread, so the frog
// angle F = 2 arctan(1/(2N)). Past the frog's theoretical point the track
// centerlines are already one standard gauge (4 ft 8-1/2 in = 56.5/12 ft) apart
// and spread at 1 in N, so the separation at a distance d is gauge + d/N, and the
// clearance point (where a given separation is reached) is (sep - gauge) * N.
const GAUGE = 56.5 / 12;
const DEG = 180 / Math.PI;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a No. 10 frog: angle, separation, and clearance point", () => {
  const N = 10;
  const r = compute({ frog_number: 10, distance_beyond_frog_ft: 100, required_separation_ft: 13, lead_ft: 50 });
  // Angle a shade under 6 degrees.
  assert.ok(near(r.frog_angle_deg, 2 * Math.atan(1 / (2 * N)) * DEG)); // 5.7248 deg
  assert.ok(near(r.frog_angle_min, 2 * Math.atan(1 / (2 * N)) * DEG * 60));
  assert.ok(Math.abs(r.frog_angle_deg - 6) < 0.3);
  // Separation 100 ft beyond the frog = gauge + 100/10.
  assert.ok(near(r.separation_at_distance_ft, GAUGE + 100 / N)); // 14.708 ft
  // Clearance point for 13 ft separation = (13 - gauge) * 10.
  assert.ok(near(r.clearance_point_ft, (13 - GAUGE) * N)); // 82.92 ft
  assert.ok(near(r.total_from_switch_point_ft, 50 + (13 - GAUGE) * N)); // 132.92 ft
  assert.equal(r.slope_text, "1 in 10.0");
});

test("at 100 ft the diverging track is clear of the 13 ft foul point", () => {
  const r = compute({ frog_number: 10, distance_beyond_frog_ft: 100, required_separation_ft: 13, lead_ft: 50 });
  // 14.708 ft >= 13 ft required -> clear.
  assert.equal(r.fouls, false);
  assert.match(r.verdict, /clear -- at or beyond the clearance point/);
});

test("close behind the frog the tracks still foul the required separation", () => {
  // At 30 ft beyond a No. 10 frog the separation is 4.708 + 3 = 7.7 ft, under 13.
  const r = compute({ frog_number: 10, distance_beyond_frog_ft: 30, required_separation_ft: 13, lead_ft: 50 });
  assert.ok(near(r.separation_at_distance_ft, GAUGE + 30 / 10)); // 7.708 ft
  assert.equal(r.fouls, true);
  assert.match(r.verdict, /FOULING -- inside the clearance point/);
});
