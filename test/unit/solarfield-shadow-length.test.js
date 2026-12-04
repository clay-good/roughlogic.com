// Ground shadow length of a vertical object: value-pin (calc-solarfield.js).
//
// computeShadowLength: shadow = height / tan(sun altitude); ratio = cot(altitude), independent of
//   height. Authored from the right-triangle geometry, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShadowLength as compute } from "../../calc-solarfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 45 degree sun throws a shadow equal to the height", () => {
  const r = compute({ object_height_ft: 10, sun_altitude_deg: 45 });
  assert.ok(near(r.shadow_ratio, 1), "cot(45) = 1");
  assert.ok(near(r.shadow_length_ft, 10), "10 ft object, 10 ft shadow");
});

test("a 30 degree sun throws a shadow sqrt(3) times the height", () => {
  const r = compute({ object_height_ft: 12, sun_altitude_deg: 30 });
  assert.ok(near(r.shadow_ratio, 1 / Math.tan(30 * Math.PI / 180)), "cot(30) = sqrt(3)");
  assert.ok(near(r.shadow_length_ft, 12 / Math.tan(30 * Math.PI / 180)), "~20.78 ft");
});

test("a low 20 degree winter sun throws a shadow near 2.75x the height", () => {
  const r = compute({ object_height_ft: 10, sun_altitude_deg: 20 });
  assert.ok(near(r.shadow_ratio, 1 / Math.tan(20 * Math.PI / 180)), "cot(20)");
  assert.ok(r.shadow_length_ft > 27 && r.shadow_length_ft < 28, "~27.5 ft");
});
