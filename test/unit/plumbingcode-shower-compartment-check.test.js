// Shower compartment screen (IPC 421.4): value-pin (calc-plumbingcode.js).
//
// computeShowerCompartmentCheck: 421.4 has two paths, each with two conditions. Base: >= 900 sq in AND
//   >= 30 in least dimension. Exception: least dimension down to 25 in allowed if the area reaches
//   >= 1300 sq in. Area alone never settles it, because the least dimension is the binding limb for a
//   rectangle (the 30 in disc test). Thresholds authored from IPC 421.4, not the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShowerCompartmentCheck as compute } from "../../calc-plumbingcode.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 x 30 meets the base path exactly", () => {
  const r = compute({ width_in: 30, depth_in: 30 });
  assert.equal(r.area_sqin, 900);
  assert.equal(r.least_dim_in, 30);
  assert.equal(r.base_area_ok, true, "900 >= 900");
  assert.equal(r.base_dim_ok, true, "30 >= 30");
  assert.equal(r.base_path_ok, true);
  assert.equal(r.passes, true);
  assert.equal(r.path, "the base 421.4 rule");
  assert.equal(r.disc_fits, true, "30 in disc fits when the short side reaches 30");
  assert.ok(near(r.base_other_needed_in, 30), "max(30, 900/30)");
});

test("28 x 36 has the area but fails both paths on the least dimension", () => {
  const r = compute({ width_in: 28, depth_in: 36 });
  assert.equal(r.area_sqin, 1008, "well past 900");
  assert.equal(r.least_dim_in, 28);
  assert.equal(r.base_dim_ok, false, "28 < 30");
  assert.equal(r.exc_dim_ok, true, "28 >= 25, so the dimension limb is fine...");
  assert.equal(r.exc_area_ok, false, "...but 1008 < 1300");
  assert.equal(r.passes, false, "area does not rescue a narrow stall");
  assert.ok(near(r.area_deficit_exc, 292), "1300 - 1008");
  assert.equal(r.disc_fits, false, "28 in short side, 30 in disc will not fit");
});

test("25 x 52 passes via the 421.4 exception", () => {
  const r = compute({ width_in: 25, depth_in: 52 });
  assert.equal(r.area_sqin, 1300, "1300 >= 1300");
  assert.equal(r.least_dim_in, 25);
  assert.equal(r.base_path_ok, false, "25 < 30 base least dimension");
  assert.equal(r.exc_dim_ok, true, "25 >= 25");
  assert.equal(r.exc_area_ok, true, "1300 >= 1300");
  assert.equal(r.exception_path_ok, true);
  assert.equal(r.passes, true);
  assert.equal(r.path, "the 421.4 exception");
  assert.ok(near(r.exc_other_needed_in, 52), "max(25, 1300/25)");
});

test("a sub-25 in least dimension fails even the exception", () => {
  const r = compute({ width_in: 24, depth_in: 60 });
  assert.equal(r.area_sqin, 1440, "area is ample");
  assert.equal(r.exc_dim_ok, false, "24 < 25");
  assert.equal(r.exc_other_needed_in, null, "least dimension itself is under 25");
  assert.equal(r.passes, false);
});
