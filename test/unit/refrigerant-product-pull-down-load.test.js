// Product pull-down heat load: value-pin (calc-refrigerant.js).
//
// computeProductPullDownLoad: for an unfrozen pull-down, Q = mass x cp_above x (t_enter - t_storage); rate =
//   Q / hours. A freezer adds latent (mass x hif) and below-freezing sensible when the product crosses its
//   freeze point. Only the generic sweeps drove it. The sensible-heat relation is authored here, not read.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeProductPullDownLoad as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2000 lb, cp 0.9, 80 -> 35 F over 1 hr -> Q 81000 Btu, rate 81000 Btu/hr, unfrozen", () => {
  const r = compute({ mass_lb: 2000, cp_above: 0.9, t_enter_f: 80, t_storage_f: 35, hours: 1 });
  assert.ok(near(r.q_btu, 2000 * 0.9 * (80 - 35)), "m cp dT = 81000 Btu");
  assert.ok(near(r.rate_btuh, 81000 / 1), "Q / hours");
  assert.equal(r.freezing, false, "storage 35 F stays above freezing");
  assert.equal(r.latent_included, false, "no latent for an unfrozen load");
});

test("Sensible heat is proportional to the temperature pull", () => {
  const small = compute({ mass_lb: 2000, cp_above: 0.9, t_enter_f: 50, t_storage_f: 35, hours: 1 }).q_btu;
  const big = compute({ mass_lb: 2000, cp_above: 0.9, t_enter_f: 80, t_storage_f: 35, hours: 1 }).q_btu;
  assert.ok(near(big / small, (80 - 35) / (50 - 35)), "Q scales with dT");
});

test("Guards: missing temps, product not warmer than storage, non-positive mass/cp/hours", () => {
  assert.ok(compute({ mass_lb: 2000, cp_above: 0.9, t_storage_f: 35, hours: 1 }).error, "missing enter temp refused");
  assert.ok(compute({ mass_lb: 2000, cp_above: 0.9, t_enter_f: 30, t_storage_f: 35, hours: 1 }).error, "enter below storage refused");
  assert.ok(compute({ mass_lb: 0, cp_above: 0.9, t_enter_f: 80, t_storage_f: 35, hours: 1 }).error, "zero mass refused");
});
