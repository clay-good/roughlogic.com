// ACI 318-19 section depth for a target cracking moment: value-pin
// (calc-concrete.js).
//
// computeConcreteDepthForCrackingMoment inverts the gross-section cracking
// moment Mcr = fr*b*h^2/6 for the depth: h = sqrt(6*Mcr/(fr*b)), with the
// modulus of rupture fr = 7.5*lambda*sqrt(f'c) (ACI 19.2.3.1) and the gross
// section modulus S = b*h^2/6. Only the generic bounds sweeps drove it; no test
// pinned the values. These are the ACI cracking-moment relations, not read from
// the code; the self-consistency check recovers Mcr = fr*S from the depth.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteDepthForCrackingMoment } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("h = sqrt(6 Mcr / (fr b)) with fr = 7.5 lambda sqrt(f'c)", () => {
  const r = computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 31.6, b_in: 12, fc_psi: 4000, lambda: 1.0 });
  assert.ok(near(r.fr_psi, 7.5 * 1.0 * Math.sqrt(4000)), "fr = 474.34 psi");
  const mcr_lbin = 31.6 * 12000;
  assert.ok(near(r.h_in, Math.sqrt(6 * mcr_lbin / (r.fr_psi * 12))), "depth formula");
  assert.ok(Math.abs(r.h_in - 19.993) < 0.01, `h ~20.0 in, got ${r.h_in}`);
  assert.ok(near(r.sm_in3, 12 * r.h_in * r.h_in / 6), "S = b h^2/6");
  assert.equal(r.out_of_band, false, "lambda 1.0 in band");
});

test("Self-consistency: the depth recovers the target Mcr = fr S", () => {
  const r = computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 31.6, b_in: 12, fc_psi: 4000, lambda: 1.0 });
  const mcr_recovered_kipft = r.fr_psi * r.sm_in3 / 12000;
  assert.ok(Math.abs(mcr_recovered_kipft - 31.6) < 1e-6, `recovers 31.6 kip-ft, got ${mcr_recovered_kipft}`);
});

test("Depth scales with the square root of the target moment", () => {
  const b = computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 31.6, b_in: 12, fc_psi: 4000 });
  const q = computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 126.4, b_in: 12, fc_psi: 4000 });
  assert.ok(near(q.h_in, 2 * b.h_in), "4x Mcr -> 2x h");
});

test("Lightweight concrete (lower fr) needs a deeper section", () => {
  const nw = computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 31.6, b_in: 12, fc_psi: 4000, lambda: 1.0 });
  const lw = computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 31.6, b_in: 12, fc_psi: 4000, lambda: 0.75 });
  assert.ok(near(lw.fr_psi, 7.5 * 0.75 * Math.sqrt(4000)), "lightweight fr");
  assert.ok(lw.h_in > nw.h_in, "lower fr -> deeper h");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 0, b_in: 12, fc_psi: 4000 }).error, "Mcr <= 0");
  assert.ok(computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 31.6, b_in: 0, fc_psi: 4000 }).error, "b <= 0");
  assert.ok(computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 31.6, b_in: 12, fc_psi: 0 }).error, "f'c <= 0");
  assert.ok(computeConcreteDepthForCrackingMoment({ target_mcr_kipft: 31.6, b_in: 12, fc_psi: 4000, lambda: 1.5 }).error, "lambda > 1");
});
