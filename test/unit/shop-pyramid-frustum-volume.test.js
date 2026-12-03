// Truncated rectangular pyramid (rectangular frustum) volume: value-pin (calc-shop.js).
//
// computePyramidFrustumVolume uses the PRISMOIDAL formula (exact for the solid):
//   V = (h/6)(A1 + A2 + 4 Am)
//   A1 = Lb Wb (bottom), A2 = Lt Wt (top), Am = ((Lb+Lt)/2)((Wb+Wt)/2) (mid section)
// NOT the similar-pyramid form (h/3)(A1 + A2 + sqrt(A1 A2)), which runs low on a hopper
// that tapers at different rates. A 0x0 top gives a full pyramid (A1 h / 3). Only the
// generic sweeps drove it. The prismoidal formula and the full-pyramid check are authored
// here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePyramidFrustumVolume } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6x6 bottom, 2x2 top, h=4 -> (4/6)(36 + 4 + 4*16)", () => {
  const r = computePyramidFrustumVolume({ bottom_length_ft: 6, bottom_width_ft: 6, top_length_ft: 2, top_width_ft: 2, height_ft: 4 });
  const A1 = 36, A2 = 4, Am = 4 * 4; // ((6+2)/2)^2
  assert.ok(near(r.volume_ft3, (4 / 6) * (A1 + A2 + 4 * Am)), "prismoidal (h/6)(A1 + A2 + 4 Am)");
  assert.ok(near(r.volume_ft3, 69.33333333333333), "208/3 = 69.333 ft^3");
  assert.equal(r.bottom_area_ft2, 36);
  assert.equal(r.top_area_ft2, 4);
  assert.ok(near(r.volume_yd3, r.volume_ft3 / 27), "yd^3 = ft^3 / 27");
  assert.ok(near(r.volume_gal, r.volume_ft3 * (1728 / 231)), "gal = ft^3 x 1728/231");
});

test("On an uneven taper the prismoidal form exceeds the similar-pyramid form (which runs low)", () => {
  // Bottom 6x6, top 4x1: length tapers 6->4, width tapers 6->1 (different rates).
  const r = computePyramidFrustumVolume({ bottom_length_ft: 6, bottom_width_ft: 6, top_length_ft: 4, top_width_ft: 1, height_ft: 4 });
  const A1 = 36, A2 = 4, Am = ((6 + 4) / 2) * ((6 + 1) / 2); // 5 x 3.5 = 17.5
  assert.ok(near(r.volume_ft3, (4 / 6) * (A1 + A2 + 4 * Am)), "prismoidal = (h/6)(A1 + A2 + 4 Am)");
  assert.ok(near(r.volume_ft3, 73.33333333333333), "prismoidal = 73.333 ft^3");
  const similar = (4 / 3) * (A1 + A2 + Math.sqrt(A1 * A2)); // (h/3)(A1+A2+sqrt(A1 A2)) = 69.333
  assert.ok(r.volume_ft3 > similar, "prismoidal (73.33) > similar-pyramid (69.33) when the taper rates differ");
  assert.ok(near(similar, 69.33333333333333), "the low form is 69.333 ft^3");
});

test("A 0x0 top is a full pyramid: V = A1 h / 3", () => {
  const r = computePyramidFrustumVolume({ bottom_length_ft: 6, bottom_width_ft: 6, top_length_ft: 0, top_width_ft: 0, height_ft: 4 });
  assert.ok(near(r.volume_ft3, 36 * 4 / 3), "full pyramid = base area x height / 3 = 48");
  assert.ok(near(r.volume_ft3, 48));
});

test("Equal top and bottom is a prism: V = A1 h", () => {
  const r = computePyramidFrustumVolume({ bottom_length_ft: 6, bottom_width_ft: 6, top_length_ft: 6, top_width_ft: 6, height_ft: 4 });
  assert.ok(near(r.volume_ft3, 36 * 4), "prism = base area x height = 144");
});

test("Guards: non-positive base/height and a top bigger than the bottom are refused", () => {
  assert.ok(computePyramidFrustumVolume({ bottom_length_ft: 0, bottom_width_ft: 6, top_length_ft: 2, top_width_ft: 2, height_ft: 4 }).error, "zero bottom length refused");
  assert.ok(computePyramidFrustumVolume({ bottom_length_ft: 6, bottom_width_ft: 6, top_length_ft: 8, top_width_ft: 2, height_ft: 4 }).error, "top longer than bottom refused");
  assert.ok(computePyramidFrustumVolume({ bottom_length_ft: 6, bottom_width_ft: 6, top_length_ft: 2, top_width_ft: 2, height_ft: 0 }).error, "zero height refused");
});
