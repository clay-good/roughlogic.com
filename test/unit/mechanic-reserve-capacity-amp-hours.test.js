// Battery reserve capacity to amp-hours (SAE/BCI): value-pin (calc-mechanic.js).
//
// computeReserveCapacityAmpHours converts a reserve-capacity minutes rating to an
// approximate amp-hour capacity using the BCI 25 A reserve-capacity discharge:
//   amp_hours = 25 x (rc_minutes / 60)
// Only the generic sweeps drove it. The 25 A discharge current and the /60 min->hr are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReserveCapacityAmpHours } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("120 min reserve capacity -> 50 Ah at the 25 A rate", () => {
  const r = computeReserveCapacityAmpHours({ rc_minutes: 120 });
  assert.ok(near(r.amp_hours, 25 * (120 / 60)), "Ah = 25 A x (RC minutes / 60)");
  assert.equal(r.amp_hours, 50);
});

test("Amp-hours are linear in the reserve-capacity minutes", () => {
  const low = computeReserveCapacityAmpHours({ rc_minutes: 60 });
  const high = computeReserveCapacityAmpHours({ rc_minutes: 180 });
  assert.equal(low.amp_hours, 25, "60 min = 25 Ah (one hour at 25 A)");
  assert.ok(near(high.amp_hours / low.amp_hours, 180 / 60), "3x minutes -> 3x amp-hours");
});

test("Guard: a non-positive reserve capacity is refused", () => {
  assert.ok(computeReserveCapacityAmpHours({ rc_minutes: 0 }).error, "zero reserve capacity refused");
  assert.ok(computeReserveCapacityAmpHours({ rc_minutes: -30 }).error, "negative reserve capacity refused");
});
