// Ground potential rise (IEEE 80 screen): value-pin (calc-elecdesign.js).
//
// computeGroundPotentialRise: GPR = grid current x grid resistance; if GPR <= tolerable touch voltage, no
//   yard point can exceed it (no mesh/step study needed). Only the generic sweeps drove it. The relation is
//   authored here from IEEE 80, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGroundPotentialRise as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 A grid current, 0.5 ohm, 5000 V limit -> 500 V GPR, safe, 4500 V margin, ratio 0.1", () => {
  const r = compute({ grid_current_a: 1000, grid_resistance_ohm: 0.5, tolerable_touch_v: 5000 });
  assert.ok(near(r.gpr_v, 1000 * 0.5), "Ig x Rg = 500 V");
  assert.equal(r.safe_by_gpr, true, "500 <= 5000");
  assert.ok(near(r.margin_v, 5000 - 500), "4500 V margin");
  assert.ok(near(r.ratio, 500 / 5000), "ratio 0.1");
});

test("A GPR above the limit does not pass the screen (full study required)", () => {
  const r = compute({ grid_current_a: 12000, grid_resistance_ohm: 0.5, tolerable_touch_v: 5000 });
  assert.ok(near(r.gpr_v, 6000), "6000 V > 5000 V");
  assert.equal(r.safe_by_gpr, false);
});

test("With no limit entered there is no verdict, only the GPR", () => {
  const r = compute({ grid_current_a: 1000, grid_resistance_ohm: 0.5, tolerable_touch_v: 0 });
  assert.equal(r.has_limit, false);
  assert.equal(r.safe_by_gpr, false, "no limit -> not declared safe");
});

test("Guards: non-positive current or resistance", () => {
  assert.ok(compute({ grid_current_a: 0, grid_resistance_ohm: 0.5 }).error, "zero current refused");
  assert.ok(compute({ grid_current_a: 1000, grid_resistance_ohm: 0 }).error, "zero resistance refused");
});
