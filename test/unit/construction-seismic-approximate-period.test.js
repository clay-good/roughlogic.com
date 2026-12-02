// ASCE 7 §12.8.2.1 approximate fundamental period Ta: value-pin (calc-construction.js).
//
// computeSeismicApproximatePeriod returns Ta = Ct*hn^x (ASCE 7 Eq. 12.8-7) with
// the Table 12.8-2 coefficients -- steel moment frames 0.028/0.8, concrete moment
// frames 0.016/0.9, steel EBF/BRBF 0.03/0.75, all other systems 0.02/0.75 -- and
// the Cu*Ta upper limit on a computed period from Table 12.8-1 (Cu falls from 1.7
// at SD1 <= 0.1 to 1.4 at SD1 >= 0.4). Only the generic bounds sweeps drove it; no
// test pinned the values. These coefficients and the formula are from ASCE 7, not
// read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSeismicApproximatePeriod } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Table 12.8-2 Ct/x for each structural system", () => {
  const sys = {
    steel_mrf: [0.028, 0.8],
    concrete_mrf: [0.016, 0.9],
    steel_ebf_brbf: [0.03, 0.75],
    other: [0.02, 0.75],
  };
  for (const [system, [ct, x]] of Object.entries(sys)) {
    const r = computeSeismicApproximatePeriod({ system, hn_ft: 100 });
    assert.ok(near(r.ct, ct), `${system} Ct = ${ct}`);
    assert.ok(near(r.x_exp, x), `${system} x = ${x}`);
  }
});

test("Ta = Ct * hn^x (Eq. 12.8-7)", () => {
  // Steel moment frame, 120 ft: 0.028 * 120^0.8.
  const r = computeSeismicApproximatePeriod({ system: "steel_mrf", hn_ft: 120 });
  assert.ok(near(r.ta_s, 0.028 * Math.pow(120, 0.8)), "Ta recompute");
  assert.ok(Math.abs(r.ta_s - 1.29) < 0.01, "about 1.29 s as the note states");
  // Concrete moment frame, 80 ft: 0.016 * 80^0.9.
  const c = computeSeismicApproximatePeriod({ system: "concrete_mrf", hn_ft: 80 });
  assert.ok(near(c.ta_s, 0.016 * Math.pow(80, 0.9)), "concrete Ta recompute");
  // All-other, 40 ft: 0.02 * 40^0.75.
  const o = computeSeismicApproximatePeriod({ system: "other", hn_ft: 40 });
  assert.ok(near(o.ta_s, 0.02 * Math.pow(40, 0.75)), "other Ta recompute");
});

test("Cu from Table 12.8-1 at the breakpoints and interpolated", () => {
  const hn = 100, system = "other";
  const ta = 0.02 * Math.pow(hn, 0.75);
  // SD1 <= 0.1 -> 1.7
  const lo = computeSeismicApproximatePeriod({ system, hn_ft: hn, sd1: 0.05 });
  assert.ok(near(lo.cu, 1.7), "Cu = 1.7 at SD1 <= 0.1");
  // SD1 = 0.2 -> 1.5
  const mid = computeSeismicApproximatePeriod({ system, hn_ft: hn, sd1: 0.2 });
  assert.ok(near(mid.cu, 1.5), "Cu = 1.5 at SD1 = 0.2");
  // SD1 >= 0.4 -> 1.4
  const hi = computeSeismicApproximatePeriod({ system, hn_ft: hn, sd1: 0.6 });
  assert.ok(near(hi.cu, 1.4), "Cu = 1.4 at SD1 >= 0.4");
  // SD1 = 0.125, midway between 0.1 (1.7) and 0.15 (1.6) -> 1.65
  const interp = computeSeismicApproximatePeriod({ system, hn_ft: hn, sd1: 0.125 });
  assert.ok(near(interp.cu, 1.65), "linear interpolation gives 1.65");
  // Cu*Ta is the product.
  assert.ok(near(hi.cu_ta_s, 1.4 * ta), "Cu*Ta = 1.4 * Ta");
});

test("Cu and Cu*Ta are null until SD1 is entered", () => {
  const r = computeSeismicApproximatePeriod({ system: "steel_mrf", hn_ft: 120 });
  assert.equal(r.cu, null, "no Cu without SD1");
  assert.equal(r.cu_ta_s, null, "no Cu*Ta without SD1");
});

test("Ta scales with height by the system exponent", () => {
  // Doubling hn multiplies Ta by 2^x.
  const a = computeSeismicApproximatePeriod({ system: "concrete_mrf", hn_ft: 50 });
  const b = computeSeismicApproximatePeriod({ system: "concrete_mrf", hn_ft: 100 });
  assert.ok(near(b.ta_s / a.ta_s, Math.pow(2, 0.9)), "ratio = 2^0.9 for x = 0.9");
});

test("A bad system, non-positive height, and negative SD1 are refused", () => {
  assert.ok(computeSeismicApproximatePeriod({ system: "timber", hn_ft: 100 }).error, "bad system refused");
  assert.ok(computeSeismicApproximatePeriod({ system: "steel_mrf", hn_ft: 0 }).error, "zero height refused");
  assert.ok(computeSeismicApproximatePeriod({ system: "steel_mrf", hn_ft: 100, sd1: -0.1 }).error, "negative SD1 refused");
});
