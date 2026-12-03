// Taylor tool-life / speed trade-off: value-pin (calc-machining.js).
//
// computeTaylorToolLife: the Taylor relation V x T^n = C, so at speed V the tool life T = (C/V)^(1/n)
//   minutes, and the speed for a chosen life is V = C / T^n. Only the generic sweeps drove it. The
//   tool-life law is authored here from F.W. Taylor's equation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTaylorToolLife as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("C 300, n 0.2, 200 sfm -> 7.59 min life; 15 min target -> 174.5 sfm", () => {
  const r = compute({ taylor_c: 300, taylor_n: 0.2, cutting_speed_sfm: 200, target_life_min: 15 });
  assert.ok(near(r.tool_life_min, Math.pow(300 / 200, 1 / 0.2)), "(C/V)^(1/n)");
  assert.ok(near(r.tool_life_min, 7.59375, 1e-5), "(1.5)^5 = 7.59 min");
  assert.ok(near(r.speed_for_target_life_sfm, 300 / Math.pow(15, 0.2)), "C / T^n");
  assert.ok(near(r.speed_for_target_life_sfm, 174.54, 1e-2), "~174.5 sfm for 15 min");
});

test("At V = C the life is exactly 1 minute (the definition of C)", () => {
  const r = compute({ taylor_c: 300, taylor_n: 0.2, cutting_speed_sfm: 300, target_life_min: 15 });
  assert.ok(near(r.tool_life_min, 1), "(300/300)^(1/n) = 1");
});

test("Guards: non-positive C, n, speed, target life", () => {
  assert.ok(compute({ taylor_c: 0, taylor_n: 0.2, cutting_speed_sfm: 200, target_life_min: 15 }).error, "zero C refused");
  assert.ok(compute({ taylor_c: 300, taylor_n: 0, cutting_speed_sfm: 200, target_life_min: 15 }).error, "zero n refused");
  assert.ok(compute({ taylor_c: 300, taylor_n: 0.2, cutting_speed_sfm: 0, target_life_min: 15 }).error, "zero speed refused");
  assert.ok(compute({ taylor_c: 300, taylor_n: 0.2, cutting_speed_sfm: 200, target_life_min: 0 }).error, "zero target refused");
});
