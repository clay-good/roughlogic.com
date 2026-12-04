// Open-delta (V-V) transformer bank: value-pin (calc-electricalfield.js).
//
// computeOpenDeltaTransformer: available 3-phase = sqrt(3) * one unit; each unit carries load/sqrt(3);
//   utilization = per-unit / rating. Only the generic sweeps drove it. Values authored from open-delta
//   theory, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOpenDeltaTransformer as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Two 25 kVA units: 43.3 kVA available, each carries load/sqrt(3)", () => {
  const r = compute({ transformer_kva_each: 25, required_load_kva: 40 });
  assert.ok(near(r.available_3ph_kva, Math.sqrt(3) * 25), "sqrt(3) x one unit");
  assert.ok(near(r.per_transformer_kva, 40 / Math.sqrt(3)), "load / sqrt(3)");
  assert.ok(near(r.utilization_pct, (40 / Math.sqrt(3)) / 25 * 100), "~92.4%");
});

test("A load above sqrt(3) x one unit is flagged overloaded", () => {
  const r = compute({ transformer_kva_each: 25, required_load_kva: 50 });
  assert.ok(r.verdict.startsWith("OVERLOADED"), "50 > 43.3 kVA");
});

test("At the bank's rated load each unit sits at 100%", () => {
  const r = compute({ transformer_kva_each: 25, required_load_kva: Math.sqrt(3) * 25 });
  assert.ok(near(r.utilization_pct, 100), "100% loading at 43.3 kVA");
});

test("Guards: non-positive rating, negative load", () => {
  assert.ok(compute({ transformer_kva_each: 0, required_load_kva: 40 }).error, "zero rating");
  assert.ok(compute({ transformer_kva_each: 25, required_load_kva: -1 }).error, "negative load");
});
