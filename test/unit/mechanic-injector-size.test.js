// Fuel injector sizing from a power target: value-pin (calc-mechanic.js).
//
// computeInjectorSize is the standard port-injection fuel-demand split:
//   total lb/h = HP x BSFC ; per-injector lb/h = total / (n_cyl x duty)
//   cc/min = lb/h x 10.5 (gasoline, SG ~0.72)
// Only the generic sweeps drove it. The HP x BSFC demand, the n_cyl x duty divisor, and the
// 10.5 lb/h->cc/min are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeInjectorSize } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 hp, 0.50 BSFC, 8 injectors, 80% duty -> 200 lb/h total, 31.25 lb/h each", () => {
  const r = computeInjectorSize({ hp: 400, bsfc: 0.50, n_cyl: 8, duty: 0.80 });
  assert.ok(near(r.total_lbh, 400 * 0.50), "total = HP x BSFC");
  assert.equal(r.total_lbh, 200);
  assert.ok(near(r.inj_lbh, 200 / (8 * 0.80)), "per injector = total / (n x duty)");
  assert.equal(r.inj_lbh, 31.25);
  assert.ok(near(r.inj_ccmin, r.inj_lbh * 10.5), "cc/min = lb/h x 10.5");
  assert.ok(near(r.inj_ccmin, 328.125));
});

test("Boost (higher BSFC) demands bigger injectors for the same power", () => {
  const na = computeInjectorSize({ hp: 400, bsfc: 0.50, n_cyl: 8, duty: 0.80 });
  const boosted = computeInjectorSize({ hp: 400, bsfc: 0.65, n_cyl: 8, duty: 0.80 });
  assert.ok(near(boosted.inj_lbh / na.inj_lbh, 0.65 / 0.50), "flow scales with BSFC");
});

test("Fewer injectors or a lower duty cycle each raise the per-injector flow", () => {
  const eight = computeInjectorSize({ hp: 400, bsfc: 0.50, n_cyl: 8, duty: 0.80 });
  const four = computeInjectorSize({ hp: 400, bsfc: 0.50, n_cyl: 4, duty: 0.80 });
  const lowDuty = computeInjectorSize({ hp: 400, bsfc: 0.50, n_cyl: 8, duty: 0.40 });
  assert.ok(near(four.inj_lbh, eight.inj_lbh * 2), "half the injectors -> double the flow each");
  assert.ok(near(lowDuty.inj_lbh, eight.inj_lbh * 2), "half the duty -> double the flow each");
});

test("Guards: non-positive hp/bsfc, a non-integer injector count, and duty out of range", () => {
  assert.ok(computeInjectorSize({ hp: 0, bsfc: 0.5, n_cyl: 8, duty: 0.8 }).error, "zero hp refused");
  assert.ok(computeInjectorSize({ hp: 400, bsfc: 0, n_cyl: 8, duty: 0.8 }).error, "zero BSFC refused");
  assert.ok(computeInjectorSize({ hp: 400, bsfc: 0.5, n_cyl: 8.5, duty: 0.8 }).error, "fractional injector count refused");
  assert.ok(computeInjectorSize({ hp: 400, bsfc: 0.5, n_cyl: 8, duty: 1.5 }).error, "duty > 1 refused");
});
