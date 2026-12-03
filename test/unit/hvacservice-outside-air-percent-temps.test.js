// Outside-air fraction from a mixed-air temperature balance: value-pin (calc-hvacservice.js).
//
// computeOutsideAirPercentTemps: %OA = 100 (T_ra - T_ma) / (T_ra - T_oa); the mixed-air temperature
//   sits between return and outdoor in proportion to the outside-air fraction. A return-to-outdoor
//   spread under 10 F flags the result as sensitive to sensor error. Only the generic sweeps drove it.
//   The mixing balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOutsideAirPercentTemps } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("70 F return, 60 F mixed, 30 F outdoor -> 25% OA, adequate spread", () => {
  const r = computeOutsideAirPercentTemps({ t_ra_f: 70, t_ma_f: 60, t_oa_f: 30 });
  assert.ok(near(r.pct_oa, 100 * (70 - 60) / (70 - 30)), "%OA = 100 (Tra - Tma) / (Tra - Toa)");
  assert.equal(r.pct_oa, 25);
  assert.equal(r.low_spread, false, "40 F spread is plenty");
});

test("Mixed air at return = 0% OA; at outdoor = 100% OA", () => {
  const none = computeOutsideAirPercentTemps({ t_ra_f: 70, t_ma_f: 70, t_oa_f: 30 });
  const all = computeOutsideAirPercentTemps({ t_ra_f: 70, t_ma_f: 30, t_oa_f: 30 });
  assert.equal(none.pct_oa, 0);
  assert.equal(all.pct_oa, 100);
});

test("A return-to-outdoor spread under 10 F is flagged as sensitive", () => {
  const r = computeOutsideAirPercentTemps({ t_ra_f: 70, t_ma_f: 68, t_oa_f: 65 });
  assert.ok(near(r.pct_oa, 100 * (70 - 68) / (70 - 65)), "40% on a 5 F spread");
  assert.equal(r.low_spread, true);
});

test("Guards: missing outdoor, equal return/outdoor, mixed outside the band", () => {
  assert.ok(computeOutsideAirPercentTemps({ t_ra_f: 70, t_ma_f: 60, t_oa_f: null }).error, "missing outdoor refused");
  assert.ok(computeOutsideAirPercentTemps({ t_ra_f: 70, t_ma_f: 70, t_oa_f: 70 }).error, "equal return/outdoor refused");
  assert.ok(computeOutsideAirPercentTemps({ t_ra_f: 70, t_ma_f: 20, t_oa_f: 30 }).error, "mixed below the band refused");
});
