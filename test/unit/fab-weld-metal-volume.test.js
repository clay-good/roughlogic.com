// Weld metal volume, deposit, filler, and pass count: value-pin (calc-fab.js).
//
// computeWeldMetalVolume: fillet area = leg^2 / 2 (groove: area given); deposit = area x length;
//   deposit lb = deposit in3 x 0.2836 (steel density); filler = deposit / deposition efficiency; passes
//   = ceil(area / max single-pass area). Only the generic sweeps drove it. The geometry is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeldMetalVolume as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5/16 in fillet, 120 in long, 90% eff -> 0.0488 in2, 1.662 lb deposit, 1.846 lb filler", () => {
  const r = compute({ joint_type: "fillet", fillet_leg_in: 0.3125, length_in: 120, deposition_eff: 0.90, max_pass_area_in2: 0.05 });
  assert.ok(near(r.weld_area_in2, 0.3125 * 0.3125 / 2), "leg^2 / 2 = 0.04883 in2");
  assert.ok(near(r.deposit_in3, r.weld_area_in2 * 120), "area x length = 5.859 in3");
  assert.ok(near(r.deposit_lb, r.deposit_in3 * 0.2836), "x 0.2836 steel density = 1.662 lb");
  assert.ok(near(r.filler_lb, r.deposit_lb / 0.90), "deposit / eff = 1.846 lb");
  assert.equal(r.passes, 1, "ceil(0.0488 / 0.05) = 1 pass");
});

test("Groove mode uses the given area; passes scale with it", () => {
  const r = compute({ joint_type: "groove", groove_area_in2: 0.15, length_in: 10, deposition_eff: 0.90, max_pass_area_in2: 0.05 });
  assert.ok(near(r.weld_area_in2, 0.15), "groove area used directly");
  assert.ok(near(r.deposit_in3, 1.5), "0.15 x 10");
  assert.equal(r.passes, 3, "ceil(0.15 / 0.05) = 3 passes");
});

test("Guards: non-positive length, efficiency out of (0,1], bad joint type, missing dimension", () => {
  assert.ok(compute({ joint_type: "fillet", fillet_leg_in: 0.3125, length_in: 0 }).error, "zero length refused");
  assert.ok(compute({ joint_type: "fillet", fillet_leg_in: 0.3125, length_in: 120, deposition_eff: 1.5 }).error, "eff > 1 refused");
  assert.ok(compute({ joint_type: "plug", length_in: 120 }).error, "bad joint type refused");
  assert.ok(compute({ joint_type: "fillet", fillet_leg_in: 0, length_in: 120 }).error, "zero fillet leg refused");
});
