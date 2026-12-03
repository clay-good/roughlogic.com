// Oval (obround) tank partial volume: value-pin (calc-shop.js).
//
// computeOvalTankVolume is a rectangle of width W and straight height s = H - W capped
// by two semicircles of radius r = W/2, so full area = pi r^2 + W s. Filling from the
// bottom the wetted area is a circular segment (depth <= r), then a half-round plus a
// growing rectangle (r < depth <= r+s), then the full area minus the empty top segment.
// Volume = area x length; gal = in^3/231. Only the generic sweeps drove it. The obround
// cross-section geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOvalTankVolume } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Full volume = (pi r^2 + W s) x length; the nominal '275' is 268 gal", () => {
  const r = computeOvalTankVolume({ width_in: 27, height_in: 44, length_in: 60, depth_in: 44 });
  const W = 27, H = 44, rad = W / 2, s = H - W;
  const fullArea = Math.PI * rad * rad + W * s;
  assert.ok(near(r.full_gal, fullArea * 60 / 231), "full = (pi r^2 + W s) x 60 / 231 = 267.9 gal");
  assert.ok(near(r.full_gal, 267.9364314588934));
  assert.ok(near(r.volume_gal, r.full_gal), "filled to the top equals full");
});

test("Half-height is exactly half full (obround symmetry)", () => {
  const r = computeOvalTankVolume({ width_in: 27, height_in: 44, length_in: 60, depth_in: 22 });
  assert.ok(near(r.percent_full, 50), "a dipstick at H/2 reads 50% full");
  assert.ok(near(r.volume_gal, r.full_gal / 2), "exactly half the volume by symmetry");
});

test("Within the bottom rounded end the area is a circular segment", () => {
  const r = computeOvalTankVolume({ width_in: 27, height_in: 44, length_in: 60, depth_in: 5 });
  const rad = 13.5;
  const segArea = rad * rad * Math.acos((rad - 5) / rad) - (rad - 5) * Math.sqrt(2 * rad * 5 - 25);
  assert.ok(near(r.volume_in3, segArea * 60), "segment area x length");
  assert.ok(near(r.volume_in3, 73.00270672921883 * 60), "seg(5) x 60");
});

test("Depth over the tank height clamps to full", () => {
  const r = computeOvalTankVolume({ width_in: 27, height_in: 44, length_in: 60, depth_in: 100 });
  assert.ok(near(r.percent_full, 100), "over-tall depth reports 100%");
});

test("Guards: non-positive dims and height < width are refused", () => {
  assert.ok(computeOvalTankVolume({ width_in: 0, height_in: 44, length_in: 60 }).error, "zero width refused");
  assert.ok(computeOvalTankVolume({ width_in: 44, height_in: 27, length_in: 60 }).error, "height < width refused");
  assert.ok(computeOvalTankVolume({ width_in: 27, height_in: 44, length_in: 0 }).error, "zero length refused");
});
