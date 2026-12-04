// Noncoincident load (NEC 220.60): value-pin (calc-service.js).
//
// computeNoncoincidentLoad: when the two loads cannot run together, carry only the larger and omit the
//   smaller; when both can run, carry the sum. Authored from NEC 220.60, not the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNoncoincidentLoad as compute } from "../../calc-service.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Heat vs A/C (noncoincident): carry the larger, omit the smaller", () => {
  const r = compute({ load_a_va: 10000, load_b_va: 6000, both_can_run: 0 });
  assert.ok(near(r.counted_va, 10000), "max(10000, 6000)");
  assert.ok(near(r.omitted_va, 6000), "min omitted");
  assert.equal(r.both_can_run, false);
});

test("Coincident loads: both are counted (220.60 exception)", () => {
  const r = compute({ load_a_va: 10000, load_b_va: 6000, both_can_run: 1 });
  assert.ok(near(r.counted_va, 16000), "sum");
  assert.ok(near(r.omitted_va, 0));
  assert.equal(r.both_can_run, true);
});

test("Guard: negative load", () => {
  assert.ok(compute({ load_a_va: -1, load_b_va: 6000 }).error, "loads >= 0");
});
