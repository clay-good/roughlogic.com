// Crane net capacity after rigging deductions: value-pin (calc-rigging.js).
//
// computeCraneNetCapacity: net = gross_chart - hook_block - jib - wire_rope; total on the hook =
//   load + below_hook; percent used = total/net x 100, with flag bands at 75/90/100%. Only the generic
//   sweeps drove it. The deduction arithmetic and the bands are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCraneNetCapacity } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50,000 gross less 1500/800/700, load 30,000 + 1200 below-hook -> net 47,000, 66.4% ok", () => {
  const r = computeCraneNetCapacity({ gross_chart_lb: 50000, hook_block_lb: 1500, jib_attach_lb: 800, wire_rope_lb: 700, below_hook_lb: 1200, load_weight_lb: 30000 });
  assert.ok(near(r.net_capacity_lb, 50000 - 1500 - 800 - 700), "net = gross - deductions");
  assert.equal(r.net_capacity_lb, 47000);
  assert.ok(near(r.total_hook_lb, 30000 + 1200), "total on hook = load + below-hook");
  assert.equal(r.total_hook_lb, 31200);
  assert.ok(near(r.pct_of_net, 31200 / 47000 * 100), "percent = total / net");
  assert.equal(r.flag, "ok", "under 75%");
});

test("The percent bands: >75 engineered, >90 margin gone, >100 stop", () => {
  const eng = computeCraneNetCapacity({ gross_chart_lb: 50000, hook_block_lb: 1500, jib_attach_lb: 800, wire_rope_lb: 700, load_weight_lb: 38000 }); // 80.9%
  assert.ok(eng.pct_of_net > 75 && eng.pct_of_net <= 90);
  assert.match(eng.flag, /critical \/ engineered/);
  const tight = computeCraneNetCapacity({ gross_chart_lb: 50000, hook_block_lb: 1500, jib_attach_lb: 800, wire_rope_lb: 700, load_weight_lb: 44000 }); // 93.6%
  assert.match(tight.flag, /margin gone/);
  const over = computeCraneNetCapacity({ gross_chart_lb: 50000, hook_block_lb: 1500, jib_attach_lb: 800, wire_rope_lb: 700, load_weight_lb: 48000 }); // 102%
  assert.match(over.flag, /STOP - over chart/);
});

test("A negative deduction (which would add phantom capacity) is refused", () => {
  const r = computeCraneNetCapacity({ gross_chart_lb: 50000, below_hook_lb: -600, load_weight_lb: 30000 });
  assert.ok(r.error, "a negative below-the-hook weight is refused");
});

test("Guards: non-positive gross or load, net driven non-positive by deductions", () => {
  assert.ok(computeCraneNetCapacity({ gross_chart_lb: 0, load_weight_lb: 30000 }).error, "zero gross refused");
  assert.ok(computeCraneNetCapacity({ gross_chart_lb: 50000, load_weight_lb: 0 }).error, "zero load refused");
  assert.ok(computeCraneNetCapacity({ gross_chart_lb: 2000, hook_block_lb: 3000, load_weight_lb: 100 }).error, "deductions exceeding gross refused");
});
