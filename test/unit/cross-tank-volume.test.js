// Tank volume (partial fill): value-pin (calc-cross.js).
//
// computeTankVolume: horizontal cylinder liquid cross-section is a circular segment,
//   A = R^2 acos((R-h)/R) - (R-h) sqrt(2Rh - h^2), volume = A x length; vertical cylinder =
//   pi R^2 depth. US gallons = in^3 / 231. Only the generic sweeps drove it. Values authored from
//   the segment geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTankVolume as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Horizontal 24 in dia x 48 in, 6 in depth (segment formula, not a half-fill)", () => {
  const r = compute({ orientation: "horizontal", linear_unit: "in", diameter: 24, length: 48, depth: 6 });
  const R = 12, h = 6;
  const seg = R * R * Math.acos((R - h) / R) - (R - h) * Math.sqrt(2 * R * h - h * h);
  assert.ok(near(r.volume_in3, seg * 48), "segment x length");
  assert.ok(near(r.volume_gal, seg * 48 / 231), "US gallons");
});

test("Half-full horizontal tank is exactly 50%, vertical is pi R^2 h", () => {
  const h = compute({ orientation: "horizontal", linear_unit: "in", diameter: 24, length: 48, depth: 12 });
  assert.ok(near(h.percent_full, 50), "depth = radius is half full");
  assert.ok(near(h.full_in3, Math.PI * 12 * 12 * 48), "full = pi R^2 L");
  const v = compute({ orientation: "vertical", linear_unit: "in", diameter: 24, length: 48, depth: 30 });
  assert.ok(near(v.volume_in3, Math.PI * 12 * 12 * 30), "vertical = pi R^2 depth");
});

test("Guards: non-positive diameter, bad orientation", () => {
  assert.ok(compute({ orientation: "horizontal", diameter: 0, length: 48, depth: 6 }).error, "diameter positive");
  assert.ok(compute({ orientation: "diagonal", diameter: 24, length: 48, depth: 6 }).error, "orientation horizontal/vertical");
});
