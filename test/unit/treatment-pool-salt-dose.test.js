// Pool salt dose (saltwater chlorinator): value-pin (calc-treatment.js).
//
// computePoolSaltDose: to raise salt, lb = gallons x 8.34 x delta(ppm) / 1,000,000 (ppm is mg/L, and a
//   gallon of water weighs 8.34 lb), bags = ceil(lb / 40); salt cannot be removed, so to lower it the
//   drain fraction = 1 - target/current and drain gallons = fraction x gallons. Only the generic sweeps
//   drove it. The mass-per-ppm step, the 40 lb bag, and the dilution fraction are authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoolSaltDose } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Raise 1000 -> 3200 ppm in 20,000 gal needs ~367 lb, 10 bags", () => {
  const r = computePoolSaltDose({ gallons: 20000, current_salt_ppm: 1000, target_salt_ppm: 3200 });
  assert.equal(r.action, "add");
  assert.equal(r.delta_ppm, 2200);
  assert.ok(near(r.salt_lb, 20000 * 8.34 * 2200 / 1000000), "lb = gal x 8.34 x delta / 1e6");
  assert.ok(r.salt_lb > 366 && r.salt_lb < 368, "~367 lb");
  assert.equal(r.salt_bags, 10, "ceil(366.96 / 40)");
});

test("Lower 4000 -> 3200 ppm can only be a 20% drain", () => {
  const r = computePoolSaltDose({ gallons: 20000, current_salt_ppm: 4000, target_salt_ppm: 3200 });
  assert.equal(r.action, "dilute");
  assert.ok(near(r.drain_fraction, 1 - 3200 / 4000), "fraction = 1 - target/current");
  assert.ok(near(r.drain_gallons, 4000));
  assert.equal(r.salt_lb, null);
});

test("Guards: negative reading, non-positive volume or target refused", () => {
  assert.ok(computePoolSaltDose({ gallons: 20000, current_salt_ppm: -1, target_salt_ppm: 3200 }).error, "negative reading refused");
  assert.ok(computePoolSaltDose({ gallons: 0, current_salt_ppm: 1000, target_salt_ppm: 3200 }).error, "zero volume refused");
  assert.ok(computePoolSaltDose({ gallons: 20000, current_salt_ppm: 1000, target_salt_ppm: 0 }).error, "zero target refused");
});
