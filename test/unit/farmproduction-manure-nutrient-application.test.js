// N-based manure application rate: value-pin (calc-farmproduction.js).
//
// computeManureNutrientApplication: available N/ton = total N x availability%; rate = crop N need /
//   available N; P2O5 and K2O delivered = rate x their content (NRCS Code 590). Only the generic sweeps
//   drove it. The balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeManureNutrientApplication as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("150 lb N/acre need, 10 lb N/ton at 50%, 5 P2O5, 8 K2O -> 30 ton/acre, 150 P2O5, 240 K2O", () => {
  const r = compute({ crop_n_need_lb_acre: 150, total_n_lb_ton: 10, availability_pct: 50, p2o5_lb_ton: 5, k2o_lb_ton: 8 });
  assert.ok(near(r.avail_n_per_ton, 10 * 50 / 100), "total N x availability = 5 lb/ton");
  assert.ok(near(r.rate_ton_acre, 150 / 5), "need / available = 30 ton/acre");
  assert.ok(near(r.p2o5_applied, 30 * 5), "rate x P2O5 = 150 lb/acre");
  assert.ok(near(r.k2o_applied, 30 * 8), "rate x K2O = 240 lb/acre");
});

test("P and K are null when not supplied", () => {
  const r = compute({ crop_n_need_lb_acre: 150, total_n_lb_ton: 10, availability_pct: 50 });
  assert.equal(r.p2o5_applied, null, "no P2O5 content");
  assert.equal(r.k2o_applied, null, "no K2O content");
});

test("Guards: non-positive need/N, availability out of (0,100], negative P/K", () => {
  assert.ok(compute({ crop_n_need_lb_acre: 0, total_n_lb_ton: 10, availability_pct: 50 }).error, "zero need refused");
  assert.ok(compute({ crop_n_need_lb_acre: 150, total_n_lb_ton: 0, availability_pct: 50 }).error, "zero N refused");
  assert.ok(compute({ crop_n_need_lb_acre: 150, total_n_lb_ton: 10, availability_pct: 150 }).error, "availability > 100 refused");
  assert.ok(compute({ crop_n_need_lb_acre: 150, total_n_lb_ton: 10, availability_pct: 50, p2o5_lb_ton: -1 }).error, "negative P2O5 refused");
});
