// Pool chlorine dose: value-pin (calc-treatment.js).
//
// computePoolChlorineDose: pounds of available chlorine lb_cl = rise(ppm) x (gallons/1e6) x 8.34;
//   for a dry product, product weight = lb_cl / (available fraction) and dry oz = that x 16. The 8.34
//   converts ppm in a million gallons to pounds. Only the generic sweeps drove it. The ppm-to-pounds
//   step and the available-chlorine division are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoolChlorineDose } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("+5 ppm in 20,000 gal with cal-hypo 65% -> 0.834 lb Cl, ~1.283 lb product", () => {
  const r = computePoolChlorineDose({ ppm: 5, gallons: 20000, product: "cal-hypo-65" });
  assert.ok(near(r.lb_cl, 5 * (20000 / 1e6) * 8.34), "lb Cl = rise x Mgal x 8.34");
  assert.ok(near(r.lb_cl, 0.834));
  assert.equal(r.avail_pct, 65);
  assert.equal(r.isLiquid, false);
  assert.ok(near(r.lb_prod, 0.834 / 0.65), "product weight = lb Cl / available fraction");
  assert.ok(near(r.dry_oz, 0.834 / 0.65 * 16), "dry oz = product lb x 16");
});

test("A weaker product needs more of it for the same chlorine", () => {
  const strong = computePoolChlorineDose({ ppm: 5, gallons: 20000, product: "trichlor-90" });
  const weak = computePoolChlorineDose({ ppm: 5, gallons: 20000, product: "dichlor-56" });
  assert.ok(near(strong.lb_cl, weak.lb_cl), "same chlorine delivered");
  assert.ok(weak.lb_prod > strong.lb_prod, "weaker product weighs more");
});

test("Guards: non-positive rise/volume, unknown product", () => {
  assert.ok(computePoolChlorineDose({ ppm: 0, gallons: 20000, product: "cal-hypo-65" }).error, "zero rise refused");
  assert.ok(computePoolChlorineDose({ ppm: 5, gallons: 0, product: "cal-hypo-65" }).error, "zero volume refused");
  assert.ok(computePoolChlorineDose({ ppm: 5, gallons: 20000, product: "made-up" }).error, "unknown product refused");
});
