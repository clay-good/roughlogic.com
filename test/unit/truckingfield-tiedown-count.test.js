// Cargo tiedown count: value-pin (calc-truckingfield.js).
//
// computeTiedownCount: count rule (length) -- <=5 ft one (two if > 1100 lb), <=10 ft two,
//   else 2 + ceil((len-10)/10); aggregate WLL rule (weight) -- sum WLL >= 0.5 x weight, with a
//   49 CFR 393.106(d) path credit of 1 (over to the other side) or 0.5 (direct / same side).
//   Authored from 49 CFR 393, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTiedownCount as compute } from "../../calc-truckingfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 ft, 12000 lb beam, 5000 lb WLL over the other side -> count rule governs, 4 needed", () => {
  const r = compute({ length_ft: 24, weight_lb: 12000, tiedowns: 4, wll_per_tiedown_lb: 5000, tiedown_path: "over_other_side" });
  assert.equal(r.min_tiedowns, 4, "2 + ceil((24-10)/10) = 4");
  assert.ok(near(r.required_wll_lb, 0.5 * 12000), "half the weight = 6,000 lb");
  assert.ok(near(r.provided_wll_lb, 4 * 5000), "4 x 5000 (full credit) = 20,000 lb");
  assert.equal(r.tiedowns_by_wll, 2, "ceil(6000/5000) = 2");
  assert.equal(r.governing, "the count rule (length)");
  assert.match(r.verdict, /PASSES both/);
});

test("a direct tiedown counts only half its WLL (393.106(d))", () => {
  const over = compute({ length_ft: 8, weight_lb: 10000, tiedowns: 2, wll_per_tiedown_lb: 5000, tiedown_path: "over_other_side" });
  const direct = compute({ length_ft: 8, weight_lb: 10000, tiedowns: 2, wll_per_tiedown_lb: 5000, tiedown_path: "direct" });
  assert.ok(near(over.provided_wll_lb, 2 * 5000), "full credit = 10,000 lb");
  assert.ok(near(direct.provided_wll_lb, 2 * 5000 * 0.5), "half credit = 5,000 lb");
});
