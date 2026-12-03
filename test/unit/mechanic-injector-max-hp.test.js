// Fuel injector power capacity: value-pin (calc-mechanic.js).
//
// computeInjectorMaxHp is the inverse of injector sizing:
//   injector lb/h (from cc/min = lb/h x 10.5) ; total = inj lb/h x n_cyl x duty
//   HP_max = total / BSFC
// Only the generic sweeps drove it. The 10.5 cc/min->lb/h, the n x duty total, and the /BSFC
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeInjectorMaxHp } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("31.25 lb/h x 8 at 80% duty, 0.50 BSFC -> 400 hp (exact inverse of injector-size)", () => {
  const r = computeInjectorMaxHp({ inj_flow: 31.25, flow_unit: "lbh", n_cyl: 8, duty: 0.80, bsfc: 0.50 });
  assert.ok(near(r.total_lbh, 31.25 * 8 * 0.80), "total = inj x n x duty");
  assert.equal(r.total_lbh, 200);
  assert.ok(near(r.hp_max, 200 / 0.50), "HP_max = total / BSFC");
  assert.equal(r.hp_max, 400);
});

test("cc/min flow is converted by dividing 10.5 before the capacity math", () => {
  const r = computeInjectorMaxHp({ inj_flow: 550, flow_unit: "ccmin", n_cyl: 8, duty: 0.80, bsfc: 0.50 });
  assert.ok(near(r.inj_lbh, 550 / 10.5), "cc/min / 10.5 = lb/h");
  assert.ok(near(r.hp_max, (550 / 10.5) * 8 * 0.80 / 0.50));
  assert.ok(near(r.hp_max, 670.4761904761905));
});

test("The SAME injectors support less power once boost richens the tune (higher BSFC)", () => {
  const na = computeInjectorMaxHp({ inj_flow: 31.25, flow_unit: "lbh", n_cyl: 8, duty: 0.80, bsfc: 0.50 });
  const boosted = computeInjectorMaxHp({ inj_flow: 31.25, flow_unit: "lbh", n_cyl: 8, duty: 0.80, bsfc: 0.65 });
  assert.ok(near(boosted.hp_max, na.hp_max * 0.50 / 0.65), "capacity falls with 1/BSFC");
  assert.ok(boosted.hp_max < na.hp_max);
});

test("Guards: bad flow unit, non-positive flow, fractional count, and duty out of range", () => {
  assert.ok(computeInjectorMaxHp({ inj_flow: 31.25, flow_unit: "gps", n_cyl: 8 }).error, "unknown flow unit refused");
  assert.ok(computeInjectorMaxHp({ inj_flow: 0, flow_unit: "lbh", n_cyl: 8 }).error, "zero flow refused");
  assert.ok(computeInjectorMaxHp({ inj_flow: 31.25, flow_unit: "lbh", n_cyl: 8.5 }).error, "fractional count refused");
  assert.ok(computeInjectorMaxHp({ inj_flow: 31.25, flow_unit: "lbh", n_cyl: 8, duty: 0 }).error, "zero duty refused");
});
