// Max thickness / hole a press can punch (inverse of punch-force): value-pin (calc-shop.js).
//
// computePunchCapacity inverts F = (pi D) T tau with F = capacity_tons x 2000:
//   max thickness = F / (pi D tau)
//   max diameter  = F / (pi T tau)
// Only the generic sweeps drove it. The F = tons x 2000 and the two inverse formulas are
// authored here, and the round-trip against computePunchForce confirms the pairing, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePunchCapacity, computePunchForce } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("F = capacity_tons x 2000, max thickness = F / (pi D tau)", () => {
  const r = computePunchCapacity({ capacity_tons: 9.82, shear_strength_psi: 50000, solve_for: "thickness", diameter_in: 0.5 });
  assert.ok(near(r.force_lb, 9.82 * 2000), "F = tons x 2000 = 19,640 lb");
  assert.ok(near(r.max_thickness_in, 9.82 * 2000 / (Math.PI * 0.5 * 50000)), "T = F / (pi D tau)");
  assert.ok(near(r.max_thickness_in, 0.25006424658598597));
});

test("max diameter = F / (pi T tau)", () => {
  const r = computePunchCapacity({ capacity_tons: 9.82, shear_strength_psi: 50000, solve_for: "diameter", thickness_in: 0.25 });
  assert.ok(near(r.max_diameter_in, 9.82 * 2000 / (Math.PI * 0.25 * 50000)), "D = F / (pi T tau)");
  assert.ok(near(r.max_diameter_in, 0.5001284931719719));
});

test("Round-trip: the tonnage punch-force reports punches exactly that hole", () => {
  // punch-force for a 0.5 in hole, 0.25 in, 50 ksi needs 9.8175 tons; feeding that back as
  // the press capacity must return a 0.25 in max thickness and a 0.5 in max diameter.
  const f = computePunchForce({ shape: "round", diameter_in: 0.5, thickness_in: 0.25, shear_strength_psi: 50000 });
  const t = computePunchCapacity({ capacity_tons: f.force_tons, shear_strength_psi: 50000, solve_for: "thickness", diameter_in: 0.5 });
  const d = computePunchCapacity({ capacity_tons: f.force_tons, shear_strength_psi: 50000, solve_for: "diameter", thickness_in: 0.25 });
  assert.ok(near(t.max_thickness_in, 0.25), "round-trips to the 0.25 in thickness");
  assert.ok(near(d.max_diameter_in, 0.5), "round-trips to the 0.5 in diameter");
});

test("Guards: non-positive capacity/shear, bad mode, and missing partner dim are refused", () => {
  assert.ok(computePunchCapacity({ capacity_tons: 0, shear_strength_psi: 50000, solve_for: "thickness", diameter_in: 0.5 }).error, "zero capacity refused");
  assert.ok(computePunchCapacity({ capacity_tons: 9.82, shear_strength_psi: 0, solve_for: "thickness", diameter_in: 0.5 }).error, "zero shear refused");
  assert.ok(computePunchCapacity({ capacity_tons: 9.82, shear_strength_psi: 50000, solve_for: "area", diameter_in: 0.5 }).error, "bad mode refused");
  assert.ok(computePunchCapacity({ capacity_tons: 9.82, shear_strength_psi: 50000, solve_for: "thickness", diameter_in: 0 }).error, "missing diameter refused");
});
