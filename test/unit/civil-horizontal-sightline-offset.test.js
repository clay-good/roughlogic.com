// Horizontal sightline offset / middle ordinate (AASHTO HSO): value-pin (calc-civil.js).
//
// computeHorizontalSightlineOffset: M = R (1 - cos(28.6479 S / R deg)); inverse S = (R/28.6479) acos(1 - M/R)
//   in degrees-of-arc. Only the generic sweeps drove it. The relation is authored here from AASHTO, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHorizontalSightlineOffset as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R 1000 ft, S 400 ft -> M 19.933 ft cleared offset", () => {
  const r = compute({ mode: "M", R_ft: 1000, S_ft: 400 });
  assert.ok(near(r.M_ft, 1000 * (1 - Math.cos((28.6479 * 400 / 1000) * Math.PI / 180))), "R(1 - cos(28.6479 S/R))");
  assert.ok(near(r.M_ft, 19.933436366167623), "pinned 19.933 ft");
});

test("maxS mode is the inverse (that offset supports 400 ft of sight distance)", () => {
  const r = compute({ mode: "maxS", R_ft: 1000, M_ft: 19.933436366167623 });
  assert.ok(near(r.S_ft, (1000 / 28.6479) * (Math.acos(1 - 19.933436366167623 / 1000) * 180 / Math.PI)), "round-trips to 400 ft");
  assert.ok(near(r.S_ft, 400, 1e-6));
});

test("Guards: sight distance longer than a half circle, cleared offset over radius", () => {
  assert.ok(compute({ mode: "M", R_ft: 1000, S_ft: 4000 }).error, "S > pi R refused");
  assert.ok(compute({ mode: "maxS", R_ft: 1000, M_ft: 1500 }).error, "M > R refused");
});
