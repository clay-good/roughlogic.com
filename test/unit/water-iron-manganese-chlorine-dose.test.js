// Chlorine dose to oxidize iron and manganese: value-pin (calc-water.js).
//
// computeIronManganeseChlorineDose: free-chlorine dose = 0.62 mg Cl2/mg Fe + 1.30 mg Cl2/mg Mn + other
//   demand + target residual; feed lb/day = dose x flow(MGD) x 8.34. Only the generic sweeps drove it.
//   The two stoichiometric factors and the pounds formula are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeIronManganeseChlorineDose } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3.0 Fe, 0.5 Mn, 0.5 other, 0.3 residual -> 3.31 mg/L; 0.05 MGD -> 1.38 lb/day", () => {
  const r = computeIronManganeseChlorineDose({ fe_mgl: 3.0, mn_mgl: 0.5, extra_demand_mgl: 0.5, target_residual_mgl: 0.3, flow_mgd: 0.05 });
  assert.ok(near(r.dose_mgl, 0.62 * 3.0 + 1.30 * 0.5 + 0.5 + 0.3), "1.86 + 0.65 + 0.5 + 0.3 = 3.31");
  assert.ok(near(r.dose_lb_day, r.dose_mgl * 0.05 * 8.34), "dose x flow x 8.34");
});

test("Manganese weighs more than twice iron per mg", () => {
  const feOnly = computeIronManganeseChlorineDose({ fe_mgl: 1, mn_mgl: 0, extra_demand_mgl: 0, target_residual_mgl: 0, flow_mgd: 1 });
  const mnOnly = computeIronManganeseChlorineDose({ fe_mgl: 0, mn_mgl: 1, extra_demand_mgl: 0, target_residual_mgl: 0, flow_mgd: 1 });
  assert.ok(near(feOnly.dose_mgl, 0.62), "0.62 mg Cl2/mg Fe");
  assert.ok(near(mnOnly.dose_mgl, 1.30), "1.30 mg Cl2/mg Mn");
});

test("Guards: negative Fe/Mn, non-positive flow", () => {
  assert.ok(computeIronManganeseChlorineDose({ fe_mgl: -1, mn_mgl: 0.5, flow_mgd: 0.05 }).error, "negative Fe refused");
  assert.ok(computeIronManganeseChlorineDose({ fe_mgl: 3, mn_mgl: -1, flow_mgd: 0.05 }).error, "negative Mn refused");
  assert.ok(computeIronManganeseChlorineDose({ fe_mgl: 3, mn_mgl: 0.5, flow_mgd: 0 }).error, "zero flow refused");
});
