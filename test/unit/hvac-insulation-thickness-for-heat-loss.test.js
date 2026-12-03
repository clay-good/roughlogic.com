// Pipe insulation thickness for a target heat-loss rate (inverse log-mean cylindrical conduction): value-pin.
//
// computeInsulationThicknessForHeatLoss: for r1 = od/2 and k in BTU-in/hr-ft^2-F (so k/12 per foot of pipe),
//   the radial conduction is q = 2*pi*(k/12)*(hot - amb)/ln(r2/r1); inverting for the outer radius,
//   r2 = r1 x exp(2*pi*(k/12)*(hot - amb)/q), and thickness = r2 - r1. Only the generic sweeps drove it.
//   The log-mean inversion is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeInsulationThicknessForHeatLoss } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.375 in OD, k 0.27, 250 F to 70 F, target 50 BTU/hr-ft -> 0.788 in", () => {
  const r = computeInsulationThicknessForHeatLoss({ od_in: 2.375, k_value: 0.27, hot_f: 250, amb_f: 70, target_q_per_ft_btuh: 50 });
  const r1 = 2.375 / 2;
  const r2 = r1 * Math.exp(2 * Math.PI * (0.27 / 12) * (250 - 70) / 50);
  assert.ok(near(r.r2_in, r2), "r2 = r1 x exp(2 pi (k/12) dT / q)");
  assert.ok(near(r.thickness_in, r2 - r1), "thickness = r2 - r1");
  assert.ok(near(r.thickness_in, 0.7879342879402227));
});

test("Plugging the result back into the forward conduction reproduces the target loss", () => {
  const r = computeInsulationThicknessForHeatLoss({ od_in: 2.375, k_value: 0.27, hot_f: 250, amb_f: 70, target_q_per_ft_btuh: 50 });
  const r1 = 2.375 / 2;
  const qCheck = 2 * Math.PI * (0.27 / 12) * (250 - 70) / Math.log(r.r2_in / r1);
  assert.ok(near(qCheck, 50), "the forward log-mean conduction at r2 equals the target q");
});

test("A tighter loss budget needs more insulation", () => {
  const loose = computeInsulationThicknessForHeatLoss({ od_in: 2.375, k_value: 0.27, hot_f: 250, amb_f: 70, target_q_per_ft_btuh: 50 });
  const tight = computeInsulationThicknessForHeatLoss({ od_in: 2.375, k_value: 0.27, hot_f: 250, amb_f: 70, target_q_per_ft_btuh: 25 });
  assert.ok(tight.thickness_in > loose.thickness_in, "half the allowable loss, more thickness");
});

test("Guards: blank temps, non-positive OD/k/target, hot not above ambient", () => {
  assert.ok(computeInsulationThicknessForHeatLoss({ od_in: 2.375, k_value: 0.27, hot_f: null, amb_f: 70, target_q_per_ft_btuh: 50 }).error, "blank hot temp refused");
  assert.ok(computeInsulationThicknessForHeatLoss({ od_in: 0, k_value: 0.27, hot_f: 250, amb_f: 70, target_q_per_ft_btuh: 50 }).error, "zero OD refused");
  assert.ok(computeInsulationThicknessForHeatLoss({ od_in: 2.375, k_value: 0.27, hot_f: 60, amb_f: 70, target_q_per_ft_btuh: 50 }).error, "hot below ambient refused");
  assert.ok(computeInsulationThicknessForHeatLoss({ od_in: 2.375, k_value: 0.27, hot_f: 250, amb_f: 70, target_q_per_ft_btuh: 0 }).error, "zero target refused");
});
