// ASCE 7 §12.8.1 equivalent-lateral-force base shear: value-pin (calc-construction.js).
//
// computeSeismicBaseShear returns the ASCE 7 §12.8.1.1 seismic response
// coefficient and base shear: Cs = SDS/(R/Ie) (Eq. 12.8-2), capped at
// SD1/(T*(R/Ie)) for T <= TL (Eq. 12.8-3), with the minimum max(0.044*SDS*Ie, 0.01)
// (Eq. 12.8-5) plus 0.5*S1/(R/Ie) where S1 >= 0.6 g (Eq. 12.8-6); V = Cs*W
// (Eq. 12.8-1). Only the generic bounds sweeps drove it; no test pinned the
// values. These equations are from ASCE 7, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSeismicBaseShear } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Basic Cs governs: Cs = SDS/(R/Ie), V = Cs*W (Eq. 12.8-2, 12.8-1)", () => {
  // W=200, SDS=1.0, SD1=0.6, R=6.5, Ie=1.0, T=0.3.
  const r = computeSeismicBaseShear({ weight_kip: 200, sds: 1.0, sd1: 0.6, r_factor: 6.5, ie: 1.0, period_s: 0.3 });
  assert.ok(near(r.cs_basic, 1.0 / 6.5), "Cs basic = SDS/(R/Ie)");
  assert.ok(near(r.cs_cap, 0.6 / (0.3 * 6.5)), "Cs cap = SD1/(T*(R/Ie))");
  assert.ok(near(r.cs_min, Math.max(0.044 * 1.0 * 1.0, 0.01)), "Cs min = 0.044*SDS*Ie");
  assert.ok(near(r.cs, 1.0 / 6.5), "basic governs here (min < basic < cap)");
  assert.equal(r.governing, "basic Cs");
  assert.ok(near(r.base_shear_kip, (1.0 / 6.5) * 200), "V = Cs*W = 30.77 kips");
});

test("Period cap governs for a longer period (Eq. 12.8-3)", () => {
  // T=1.0: cap = 0.6/(1*6.5) = 0.0923, below the basic 0.1538, above the 0.044 min.
  const r = computeSeismicBaseShear({ weight_kip: 100, sds: 1.0, sd1: 0.6, r_factor: 6.5, ie: 1.0, period_s: 1.0 });
  assert.ok(near(r.cs_cap, 0.6 / (1.0 * 6.5)), "cap = SD1/(T*(R/Ie))");
  assert.ok(near(r.cs, 0.6 / (1.0 * 6.5)), "cap governs");
  assert.equal(r.governing, "period cap (T <= TL)");
});

test("Code minimum floors Cs at 0.01 (Eq. 12.8-5)", () => {
  // Low hazard: SDS=0.1, SD1=0.05, R=8, T=1. basic=0.0125, cap=0.00625, 0.044*SDS=0.0044 so the 0.01 floor wins.
  const r = computeSeismicBaseShear({ weight_kip: 100, sds: 0.1, sd1: 0.05, r_factor: 8, ie: 1.0, period_s: 1.0 });
  assert.ok(near(r.cs_min, Math.max(0.044 * 0.1 * 1.0, 0.01)), "min = max(0.0044, 0.01) = 0.01");
  assert.ok(near(r.cs, 0.01), "the 0.01 absolute floor governs");
  assert.equal(r.governing, "code minimum");
});

test("0.044*SDS*Ie minimum scales with the importance factor", () => {
  // Ie=1.5 lifts the 0.044*SDS*Ie floor above the basic and (at T=2) the cap.
  const r = computeSeismicBaseShear({ weight_kip: 100, sds: 0.5, sd1: 0.2, r_factor: 8, ie: 1.5, period_s: 2.0 });
  const floor = 0.044 * 0.5 * 1.5; // 0.033
  assert.ok(near(r.cs_min, Math.max(floor, 0.01)), "min = 0.044*SDS*Ie = 0.033");
  assert.ok(near(r.cs, floor), "the Ie-scaled floor governs");
  assert.equal(r.governing, "code minimum");
});

test("Near-fault S1 >= 0.6 g adds the 0.5*S1/(R/Ie) minimum (Eq. 12.8-6)", () => {
  // S1=0.75, R=8, Ie=1 -> 0.5*0.75/8 = 0.046875, above the 0.044*SDS and the cap.
  const r = computeSeismicBaseShear({ weight_kip: 100, sds: 0.5, sd1: 0.3, r_factor: 8, ie: 1.0, period_s: 1.0, s1: 0.75 });
  assert.ok(near(r.cs_min, 0.5 * 0.75 / 8), "Eq. 12.8-6 minimum = 0.046875");
  assert.ok(near(r.cs, 0.5 * 0.75 / 8), "the near-fault minimum governs");
  assert.equal(r.governing, "code minimum");
  // Below 0.6 g the extra minimum does not apply.
  const low = computeSeismicBaseShear({ weight_kip: 100, sds: 0.5, sd1: 0.3, r_factor: 8, ie: 1.0, period_s: 1.0, s1: 0.5 });
  assert.ok(near(low.cs_min, Math.max(0.044 * 0.5, 0.01)), "S1<0.6 leaves the ordinary floor");
});

test("Bad importance factor and non-positive inputs are refused", () => {
  assert.ok(computeSeismicBaseShear({ weight_kip: 100, sds: 1, sd1: 0.6, r_factor: 6.5, ie: 1.6, period_s: 0.3 }).error, "Ie > 1.5 refused");
  assert.ok(computeSeismicBaseShear({ weight_kip: 0, sds: 1, sd1: 0.6, r_factor: 6.5, ie: 1.0, period_s: 0.3 }).error, "zero weight refused");
  assert.ok(computeSeismicBaseShear({ weight_kip: 100, sds: 1, sd1: 0, r_factor: 6.5, ie: 1.0, period_s: 0.3 }).error, "zero SD1 refused");
  assert.ok(computeSeismicBaseShear({ weight_kip: 100, sds: 1, sd1: 0.6, r_factor: 0, ie: 1.0, period_s: 0.3 }).error, "zero R refused");
});
