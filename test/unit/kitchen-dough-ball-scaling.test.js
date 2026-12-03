// Dough ball scaling (pizza thickness factor): value-pin (calc-kitchen.js).
//
// computeDoughBallScaling: pan area = pi (D/2)^2 (round) or L x W (rectangular); dough weight oz =
//   thickness factor x area; a reference ball scales by the area ratio, which goes as the SQUARE of
//   diameter. Only the generic sweeps drove it. The circle area, the factor-times-area, and the
//   area-ratio scaling are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDoughBallScaling } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("16 in round at factor 0.10 -> 201.1 sq in, 20.1 oz", () => {
  const r = computeDoughBallScaling({ pan_shape: "round", diameter_in: 16, thickness_factor: 0.10 });
  assert.ok(near(r.pan_area_sqin, Math.PI * 8 * 8), "pi r^2");
  assert.ok(near(r.dough_weight_oz, 0.10 * Math.PI * 8 * 8), "factor x area");
  assert.ok(r.dough_weight_oz > 20.1 && r.dough_weight_oz < 20.11, "~20.1 oz");
  assert.equal(r.scaled_weight_oz, null, "no reference -> no scaled weight");
});

test("A reference ball scales by area ratio, not diameter ratio", () => {
  const r = computeDoughBallScaling({ pan_shape: "round", diameter_in: 16, thickness_factor: 0.10, reference_weight_oz: 15.4, reference_diameter_in: 14 });
  const ratio = (Math.PI * 8 * 8) / (Math.PI * 7 * 7);
  assert.ok(near(r.scaled_weight_oz, 15.4 * ratio), "scaled = ref x area ratio");
  assert.ok(r.scaled_weight_oz > 15.4 * (16 / 14), "area ratio exceeds the diameter ratio");
});

test("Guards: factor > 1, unknown shape, non-positive diameter", () => {
  assert.ok(computeDoughBallScaling({ pan_shape: "round", diameter_in: 16, thickness_factor: 1.5 }).error, "factor over 1 refused");
  assert.ok(computeDoughBallScaling({ pan_shape: "hexagon", diameter_in: 16, thickness_factor: 0.10 }).error, "unknown shape refused");
  assert.ok(computeDoughBallScaling({ pan_shape: "round", diameter_in: 0, thickness_factor: 0.10 }).error, "zero diameter refused");
});
