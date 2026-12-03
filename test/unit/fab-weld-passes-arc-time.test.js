// Weld passes, deposited weight, and arc time: value-pin (calc-fab.js).
//
// computeWeldPassesArcTime: passes = ceil(groove area / area per pass); weight = groove area x length x
//   density (steel 0.283 lb/in^3); arc hr = weight / deposition rate; total hr = arc / operator factor
//   (standard welding-cost estimating). Only the generic sweeps drove it. The relations are authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeldPassesArcTime as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.15 in2 groove, 12 in, 0.03 in2/pass, 8 lb/hr, 0.40 op factor -> 5 passes, 0.509 lb, 9.55 min", () => {
  const r = compute({ A_groove: 0.15, length_in: 12, a_pass: 0.03, dep_rate: 8, density: 0.283, op_factor: 0.40 });
  assert.equal(r.passes, 5, "ceil(0.15 / 0.03) = 5 passes");
  assert.ok(near(r.weight_lb, 0.15 * 12 * 0.283), "area x length x density = 0.5094 lb");
  assert.ok(near(r.arc_h, 0.5094 / 8), "weight / rate = 0.06368 hr");
  assert.ok(near(r.arc_min, r.arc_h * 60), "3.82 arc-min");
  assert.ok(near(r.total_min, (r.arc_h / 0.40) * 60), "arc / op factor = 9.55 min total");
});

test("Without an operator factor the total time is null (arc time only)", () => {
  const r = compute({ A_groove: 0.15, length_in: 12, a_pass: 0.03, dep_rate: 8, density: 0.283, op_factor: 0 });
  assert.equal(r.total_h, null, "no op factor -> no total");
  assert.ok(near(r.arc_min, 0.5094 / 8 * 60), "arc time still reported");
});

test("Guards: an operator factor typed as a percent, non-positive area/length/pass/rate", () => {
  assert.ok(compute({ A_groove: 0.15, length_in: 12, a_pass: 0.03, dep_rate: 8, op_factor: 40 }).error, "op factor 40 (percent) refused");
  assert.ok(compute({ A_groove: 0, length_in: 12, a_pass: 0.03, dep_rate: 8 }).error, "zero groove refused");
  assert.ok(compute({ A_groove: 0.15, length_in: 0, a_pass: 0.03, dep_rate: 8 }).error, "zero length refused");
  assert.ok(compute({ A_groove: 0.15, length_in: 12, a_pass: 0.03, dep_rate: 0 }).error, "zero rate refused");
});
