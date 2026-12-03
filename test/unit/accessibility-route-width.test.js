// Accessible route width: value-pin (calc-accessibility.js).
//
// computeAccessibleRouteWidth: 2010 ADA 403.5.1 sets the clear width at 36 in minimum, reducible to
//   32 in for a length of 24 in maximum only where the reduced segments are separated by full-width
//   runs 48 in long minimum; 403.5.2 governs the 180-degree turn around an element under 48 in wide
//   (42 in approaching, 48 in at the turn, unless the turn is 60 in or wider); 403.5.3 requires
//   passing spaces at 200 ft maximum intervals where the route is under 60 in wide. Only the generic
//   sweeps drove it. The widths, the three pinch conditions, and the passing interval are authored
//   here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAccessibleRouteWidth } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("36 in route, 250 ft, no pinch/turn -> passing spaces required (under 60 in)", () => {
  const r = computeAccessibleRouteWidth({ clear_width_in: 36, route_length_ft: 250, pinch_present: "no", turn_present: "no" });
  assert.ok(r.width_ok, "36 in meets the minimum");
  assert.ok(r.passing_required, "36 in < 60 in owes passing spaces");
  assert.equal(r.passing_spaces_required, 1, "ceil(250/200) - 1 = 2 - 1");
  assert.ok(near(r.longest_stretch_ft, 125), "250 / (1 + 1)");
  assert.ok(r.passes);
});

test("Pinch: 32 in needs the three conditions (width, 24 in length max, 48 in separation)", () => {
  const ok = computeAccessibleRouteWidth({ clear_width_in: 36, route_length_ft: 100, pinch_present: "yes", pinch_width_in: 32, pinch_length_in: 24, separation_length_in: 48, turn_present: "no" });
  assert.ok(ok.pinch_ok, "32 in over exactly 24 in with 48 in separation passes");
  const tooLong = computeAccessibleRouteWidth({ clear_width_in: 36, route_length_ft: 100, pinch_present: "yes", pinch_width_in: 32, pinch_length_in: 30, separation_length_in: 48, turn_present: "no" });
  assert.ok(!tooLong.pinch_length_ok && !tooLong.pinch_ok, "30 in > 24 in max");
  assert.ok(near(tooLong.pinch_length_excess_in, 6), "30 - 24");
});

test("A 60 in wide route owes no passing spaces", () => {
  const r = computeAccessibleRouteWidth({ clear_width_in: 60, route_length_ft: 500, pinch_present: "no", turn_present: "no" });
  assert.ok(!r.passing_required, "60 in is the trigger threshold");
  assert.equal(r.passing_spaces_required, 0);
});

test("Guards: non-positive width, non-positive length, missing yes/no", () => {
  assert.ok(computeAccessibleRouteWidth({ clear_width_in: 0, route_length_ft: 100, pinch_present: "no", turn_present: "no" }).error, "zero width refused");
  assert.ok(computeAccessibleRouteWidth({ clear_width_in: 36, route_length_ft: 0, pinch_present: "no", turn_present: "no" }).error, "zero length refused");
  assert.ok(computeAccessibleRouteWidth({ clear_width_in: 36, route_length_ft: 100, pinch_present: "maybe", turn_present: "no" }).error, "pinch flag must be yes/no");
});
