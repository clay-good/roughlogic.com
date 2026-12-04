// Sandbag levee quantity: value-pin (calc-floodfight.js).
//
// computeSandbagLeveeQuantity: USACE Flood Fight Handbook Table 2.1 (6/21/45/78/120 bags per
//   linear ft at 1-5 ft height) is exactly bags/ft = 1.5 H + 4.5 H^2; total = bags/ft x length;
//   sand tons = bags x fill / 2000; base width = 3 H. Authored from the USACE table formula,
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSandbagLeveeQuantity as compute } from "../../calc-floodfight.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3 ft x 100 ft levee, 40 lb bags", () => {
  const r = compute({ height_ft: 3, length_ft: 100, fill_weight_lb: 40 });
  assert.ok(near(r.bags_per_ft, 1.5 * 3 + 4.5 * 3 * 3), "1.5 H + 4.5 H^2 = 45 bags/ft (matches USACE Table 2.1)");
  assert.equal(r.total_bags, 4500, "45 x 100");
  assert.ok(near(r.sand_tons, 4500 * 40 / 2000), "90 tons");
  assert.ok(near(r.base_width_ft, 3 * 3), "base = 3 H = 9 ft");
  assert.equal(r.over_preferred, false, "3 ft is the preferred maximum, not over it");
});

test("the USACE table rows fall on 1.5 H + 4.5 H^2", () => {
  for (const [h, bags] of [[1, 6], [2, 21], [4, 78], [5, 120]]) {
    const r = compute({ height_ft: h, length_ft: 1, fill_weight_lb: 40 });
    assert.ok(near(r.bags_per_ft, bags), `${h} ft -> ${bags} bags/ft`);
  }
});

test("above 5 ft is flagged past the practical sandbag limit", () => {
  const r = compute({ height_ft: 6, length_ft: 100, fill_weight_lb: 40 });
  assert.equal(r.over_practical, true, "use an earth levee or manufactured barrier");
});
