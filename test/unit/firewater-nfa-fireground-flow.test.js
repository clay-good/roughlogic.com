// National Fire Academy fireground fire-flow: value-pin (calc-firewater.js).
//
// computeNfaFiregroundFlow: base = (L W / 3)(pct/100) floors; exposures add 0.25 base each. Only the
//   generic sweeps drove it. Values authored from the NFA quick-calc, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNfaFiregroundFlow as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 x 60, 50% involved, 1 floor, 2 exposures", () => {
  const r = compute({ length_ft: 40, width_ft: 60, percent_involved: 50, floors_involved: 1, exposures: 2 });
  assert.ok(near(r.base_gpm, (40 * 60 / 3) * 0.5 * 1), "base 400 gpm");
  assert.ok(near(r.exposure_gpm, 0.25 * 400 * 2), "exposures +200 gpm");
  assert.ok(near(r.total_gpm, 600), "total 600 gpm");
  assert.equal(r.valid, true, "within the NFA range (<=50% and <=1000 gpm)");
});

test("Over 50% involvement leaves the validated range", () => {
  const r = compute({ length_ft: 100, width_ft: 100, percent_involved: 75, floors_involved: 2, exposures: 0 });
  assert.equal(r.valid, false, "defensive: use ISO / required-fire-flow");
});

test("Guards: non-positive dimension, percent out of range", () => {
  assert.ok(compute({ length_ft: 0, width_ft: 60, percent_involved: 50 }).error, "zero length");
  assert.ok(compute({ length_ft: 40, width_ft: 60, percent_involved: 0 }).error, "percent over 0");
});
