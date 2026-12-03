// Projector lumens for a target screen luminance: value-pin (calc-stage.js).
//
// computeProjectorBrightness: foot-lamberts = lumens x gain / area, so required lumens = target fL x area /
//   gain; throw distance = throw ratio x screen width. Only the generic sweeps drove it. The identity is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeProjectorBrightness as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("16x9 ft screen, gain 1.0, 16 fL, 1.5 throw ratio -> 2304 lumens, 24 ft throw", () => {
  const r = compute({ screen_w_ft: 16, screen_h_ft: 9, screen_gain: 1.0, target_foot_lamberts: 16, throw_ratio: 1.5 });
  assert.ok(near(r.area_sqft, 16 * 9), "area = w h = 144 ft^2");
  assert.ok(near(r.required_lumens, 16 * 144 / 1.0), "target fL x area / gain = 2304 lm");
  assert.ok(near(r.throw_distance_ft, 1.5 * 16), "throw ratio x width = 24 ft");
  assert.ok(near(r.required_lumens, 2304, 1e-9), "2304 lumens");
});

test("Higher screen gain lowers the required lumens (gain divides)", () => {
  const g1 = compute({ screen_w_ft: 16, screen_h_ft: 9, screen_gain: 1.0, target_foot_lamberts: 16 }).required_lumens;
  const g2 = compute({ screen_w_ft: 16, screen_h_ft: 9, screen_gain: 1.3, target_foot_lamberts: 16 }).required_lumens;
  assert.ok(near(g2, g1 / 1.3), "gain 1.3 -> 1/1.3 the lumens");
});

test("No throw ratio -> null throw distance", () => {
  const r = compute({ screen_w_ft: 16, screen_h_ft: 9, screen_gain: 1.0, target_foot_lamberts: 16, throw_ratio: 0 });
  assert.equal(r.throw_distance_ft, null, "zero throw ratio omits the distance");
});

test("Guards: non-positive screen dims, gain, or target; negative throw ratio", () => {
  assert.ok(compute({ screen_w_ft: 0, screen_h_ft: 9, target_foot_lamberts: 16 }).error, "zero width refused");
  assert.ok(compute({ screen_w_ft: 16, screen_h_ft: 9, screen_gain: 0, target_foot_lamberts: 16 }).error, "zero gain refused");
  assert.ok(compute({ screen_w_ft: 16, screen_h_ft: 9, target_foot_lamberts: 0 }).error, "zero fL refused");
  assert.ok(compute({ screen_w_ft: 16, screen_h_ft: 9, target_foot_lamberts: 16, throw_ratio: -1 }).error, "negative throw ratio refused");
});
