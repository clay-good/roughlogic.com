// Largest screen a projector can fill at a target luminance: value-pin (calc-stage.js).
//
// computeProjectorMaxScreenSize: foot-lamberts = lumens x gain / area solved for area, so max area =
//   lumens x gain / target fL; then width = sqrt(area x aspect_w/aspect_h), height = width x h/w, diagonal
//   = sqrt(w^2 + h^2). Only the generic sweeps drove it. The inverse is authored here, not read from code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeProjectorMaxScreenSize as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5000 lm, gain 1.0, 16 fL, 16:9 -> 312.5 ft^2, 23.57 x 13.26 ft, 27.04 ft diagonal", () => {
  const r = compute({ available_lumens: 5000, screen_gain: 1.0, target_foot_lamberts: 16, aspect_w: 16, aspect_h: 9 });
  assert.ok(near(r.max_area_sqft, 5000 * 1.0 / 16), "lumens x gain / target fL");
  assert.ok(near(r.max_width_ft, Math.sqrt((5000 / 16) * 16 / 9)), "width from area and aspect");
  assert.ok(near(r.max_height_ft, r.max_width_ft * 9 / 16), "height = width x h/w");
  assert.ok(near(r.max_diagonal_ft, Math.sqrt(r.max_width_ft ** 2 + r.max_height_ft ** 2)), "Pythagorean diagonal");
  assert.ok(near(r.max_area_sqft, 312.5, 1e-9), "312.5 ft^2");
  assert.ok(near(r.max_diagonal_ft, 27.0432, 1e-4), "~27 ft diagonal");
});

test("The width/height ratio is exactly the entered aspect ratio", () => {
  const r = compute({ available_lumens: 5000, screen_gain: 1.0, target_foot_lamberts: 16, aspect_w: 4, aspect_h: 3 });
  assert.ok(near(r.max_width_ft / r.max_height_ft, 4 / 3), "4:3 preserved");
});

test("Guards: non-positive lumens, gain, target, or aspect dimensions", () => {
  assert.ok(compute({ available_lumens: 0, target_foot_lamberts: 16 }).error, "zero lumens refused");
  assert.ok(compute({ available_lumens: 5000, screen_gain: 0, target_foot_lamberts: 16 }).error, "zero gain refused");
  assert.ok(compute({ available_lumens: 5000, target_foot_lamberts: 0 }).error, "zero fL refused");
  assert.ok(compute({ available_lumens: 5000, target_foot_lamberts: 16, aspect_w: 0, aspect_h: 9 }).error, "zero aspect refused");
});
