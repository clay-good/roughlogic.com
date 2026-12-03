// Required rate of climb for a departure gradient: value-pin (calc-mechanic.js).
//
// computeClimbGradientRoc reconciles a published ft/nm gradient with the VSI's ft/min:
//   ROC(fpm) = gradient(ft/nm) x ground_speed(kt) / 60
//   gradient percent = gradient / 6076.12 x 100 ; one nautical mile = 6076.12 ft
// Only the generic sweeps drove it. The /60 (knots to per-minute) and the 6076.12 ft/nm
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeClimbGradientRoc } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300 ft/nm at 120 kt ground speed -> 600 fpm, ~4.94%", () => {
  const r = computeClimbGradientRoc({ climb_gradient_ft_per_nm: 300, ground_speed_kt: 120 });
  assert.ok(near(r.roc_fpm, 300 * 120 / 60), "ROC = gradient x GS / 60");
  assert.equal(r.roc_fpm, 600);
  assert.ok(near(r.gradient_percent, 300 / 6076.12 * 100), "percent = ft_per_nm / 6076.12");
  assert.ok(near(r.gradient_percent, 4.937361342435633));
  assert.ok(near(r.gradient_deg, Math.atan(300 / 6076.12) * 180 / Math.PI));
});

test("It scales with GROUND speed: a tailwind (faster GS) demands a higher rate of climb", () => {
  const slow = computeClimbGradientRoc({ climb_gradient_ft_per_nm: 300, ground_speed_kt: 100 });
  const fast = computeClimbGradientRoc({ climb_gradient_ft_per_nm: 300, ground_speed_kt: 150 });
  assert.ok(near(fast.roc_fpm / slow.roc_fpm, 150 / 100), "50% more ground speed is 50% more fpm for the same gradient");
  assert.equal(slow.roc_fpm, 500);
  assert.equal(fast.roc_fpm, 750);
});

test("The 200 ft/nm standard departure gradient is about 3.3%", () => {
  const r = computeClimbGradientRoc({ climb_gradient_ft_per_nm: 200, ground_speed_kt: 120 });
  assert.ok(near(r.gradient_percent, 200 / 6076.12 * 100));
  assert.ok(r.gradient_percent > 3.2 && r.gradient_percent < 3.4);
});

test("Guards: non-positive gradient or ground speed are refused", () => {
  assert.ok(computeClimbGradientRoc({ climb_gradient_ft_per_nm: 0, ground_speed_kt: 120 }).error, "zero gradient refused");
  assert.ok(computeClimbGradientRoc({ climb_gradient_ft_per_nm: 300, ground_speed_kt: 0 }).error, "zero ground speed refused");
});
