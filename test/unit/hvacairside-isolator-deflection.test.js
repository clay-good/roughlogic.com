// Required isolator static deflection: value-pin (calc-hvacairside.js).
//
// computeIsolatorDeflection: from target transmissibility T = 1 - efficiency, frequency ratio =
//   sqrt(1 + 1/T), required fn = (rpm/60)/ratio, required deflection = (3.13/fn)^2 in. Authored from
//   the Den Hartog single-DOF relation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeIsolatorDeflection as compute } from "../../calc-hvacairside.js";
import { computeVibrationIsolation as forward } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1200 rpm, 95% target isolation", () => {
  const r = compute({ equipment_rpm: 1200, target_efficiency: 95 });
  assert.ok(near(r.transmissibility, 0.05), "1 - 0.95");
  assert.ok(near(r.ratio, Math.sqrt(1 + 1 / 0.05)), "sqrt(21) = 4.583");
  assert.ok(near(r.disturbing_hz, 20), "1200/60");
  assert.ok(near(r.fn_hz, 20 / Math.sqrt(21)), "4.364 Hz");
  assert.ok(near(r.deflection_in, Math.pow(3.13 / (20 / Math.sqrt(21)), 2)), "0.514 in");
});

test("Feeding the required deflection into the forward isolation tile returns 95%", () => {
  const r = compute({ equipment_rpm: 1200, target_efficiency: 95 });
  const f = forward({ equipment_rpm: 1200, static_deflection_in: r.deflection_in });
  assert.ok(near(f.efficiency_pct, 95), "round-trips to 95%");
});

test("Guards: nonpositive rpm, efficiency out of (0,100)", () => {
  assert.ok(compute({ equipment_rpm: 0, target_efficiency: 95 }).error, "rpm > 0");
  assert.ok(compute({ equipment_rpm: 1200, target_efficiency: 100 }).error, "0 < eff < 100");
});
