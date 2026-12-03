// Absorption (sabins) needed for a target RT60: value-pin (calc-stage.js).
//
// computeRoomAbsorptionTarget: inverse of Sabine RT60 = k V / A, so A_required = k V / RT60_target (k the
//   imperial coefficient 0.049); additional = max(0, required - existing). Only the generic sweeps drove it.
//   The inverse is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRoomAbsorptionTarget as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5000 ft^3, target 0.6 s, 100 existing sabins -> 408.3 required, 308.3 to add", () => {
  const r = compute({ volume_ft3: 5000, target_rt60_s: 0.6, existing_sabins: 100 });
  assert.ok(near(r.required_sabins, 0.049 * 5000 / 0.6), "A = k V / RT60");
  assert.ok(near(r.additional_sabins, 0.049 * 5000 / 0.6 - 100), "required minus existing");
  assert.ok(near(r.required_sabins, 408.3333, 1e-3), "~408 sabins");
  assert.equal(r.meets_already, false, "100 existing is short of 408");
});

test("Existing absorption already meets the target -> zero to add, meets_already", () => {
  const r = compute({ volume_ft3: 5000, target_rt60_s: 0.6, existing_sabins: 500 });
  assert.equal(r.additional_sabins, 0, "floored at zero, never negative");
  assert.equal(r.meets_already, true, "500 >= 408 required");
});

test("A shorter target RT60 needs more absorption (inverse relation)", () => {
  const dry = compute({ volume_ft3: 5000, target_rt60_s: 0.4 }).required_sabins;
  const live = compute({ volume_ft3: 5000, target_rt60_s: 0.8 }).required_sabins;
  assert.ok(near(dry, 2 * live), "halving the target doubles the required sabins");
});

test("Guards: non-positive volume/target, negative existing", () => {
  assert.ok(compute({ volume_ft3: 0, target_rt60_s: 0.6 }).error, "zero volume refused");
  assert.ok(compute({ volume_ft3: 5000, target_rt60_s: 0 }).error, "zero target refused");
  assert.ok(compute({ volume_ft3: 5000, target_rt60_s: 0.6, existing_sabins: -1 }).error, "negative existing refused");
});
