// ACI 207 mass-concrete adiabatic temperature rise: value-pin (calc-construction.js).
//
// computeMassConcreteTempRise is the ACI 207 adiabatic-rise screen: rise =
// cementitious content * the per-100-lb coefficient / 100, the peak = placing
// temperature + rise, and the screen flags a rise above the surface-to-core
// differential target (~35 degF). Only the generic bounds sweeps drove it; no test
// pinned the values. These are the ACI 207 relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMassConcreteTempRise } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { cementitious_lb_per_cy: 600, rise_f_per_100lb: 12, placing_temp_f: 70, diff_limit_f: 35 };

test("Example: 600 lb/cy at 12 degF/100 lb rises 72 degF to a 142 degF peak", () => {
  const r = computeMassConcreteTempRise(EX);
  assert.ok(near(r.delta_t_f, 600 * 12 / 100), "rise = cementitious * coeff / 100 = 72 degF");
  assert.ok(near(r.peak_temp_f, 70 + 72), "peak = placing + rise = 142 degF");
  assert.equal(r.exceeds_screen, true, "72 > 35 differential -> over screen");
});

test("Rise is linear in cementitious content and the coefficient", () => {
  const base = computeMassConcreteTempRise(EX).delta_t_f;
  assert.ok(near(computeMassConcreteTempRise({ ...EX, cementitious_lb_per_cy: 1200 }).delta_t_f, 2 * base), "double cementitious -> double rise");
  // SCM lowers the coefficient and so the rise
  assert.ok(near(computeMassConcreteTempRise({ ...EX, rise_f_per_100lb: 6 }).delta_t_f, base / 2), "half coefficient (slag/fly ash) -> half rise");
});

test("The peak tracks the placing temperature one-for-one", () => {
  const cool = computeMassConcreteTempRise({ ...EX, placing_temp_f: 50 });
  assert.ok(near(cool.delta_t_f, 72), "rise is independent of placing temperature");
  assert.ok(near(cool.peak_temp_f, 50 + 72), "peak = 50 + 72 = 122 degF");
});

test("The screen flag trips when the rise exceeds the differential limit", () => {
  // 300 lb at 10 degF/100 lb -> 30 degF rise, under a 35 limit
  const under = computeMassConcreteTempRise({ cementitious_lb_per_cy: 300, rise_f_per_100lb: 10, placing_temp_f: 70, diff_limit_f: 35 });
  assert.ok(near(under.delta_t_f, 30), "30 degF rise");
  assert.equal(under.exceeds_screen, false, "30 < 35 -> under screen");
  const over = computeMassConcreteTempRise({ cementitious_lb_per_cy: 400, rise_f_per_100lb: 10, placing_temp_f: 70, diff_limit_f: 35 });
  assert.ok(near(over.delta_t_f, 40), "40 degF rise");
  assert.equal(over.exceeds_screen, true, "40 > 35 -> over screen");
});

test("An out-of-range placing temperature and non-positive inputs are refused", () => {
  assert.ok(computeMassConcreteTempRise({ ...EX, placing_temp_f: 120 }).error, "placing 120 degF above the 110 cap");
  assert.ok(computeMassConcreteTempRise({ ...EX, placing_temp_f: 30 }).error, "placing 30 degF below the 35 floor");
  assert.ok(computeMassConcreteTempRise({ ...EX, cementitious_lb_per_cy: 0 }).error, "zero cementitious refused");
  assert.ok(computeMassConcreteTempRise({ ...EX, rise_f_per_100lb: 0 }).error, "zero coefficient refused");
});
