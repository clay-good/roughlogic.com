// spec-v2020 epoxy-pour-volume: rectangular volume at 231 in^3 per US gallon,
// split by the kit's volume mix ratio. Expected values worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeEpoxyPourVolume as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("72 x 12 x 1 in with 10% waste: 950.4 in^3 = 4.1143 gal, 2.0571 gal each at 1:1", () => {
  const r = compute({});
  near(r.volume_in3, 950.4);
  near(r.gallons, 950.4 / 231);
  near(r.resin_gal, 950.4 / 231 / 2);
  near(r.liters, (950.4 / 231) * 3.785411784);
});

test("231 in^3 with no waste is exactly one gallon", () => {
  near(compute({ length_in: 11, width_in: 7, depth_in: 3, waste_pct: 0 }).gallons, 1);
});

test("a 2:1 kit puts two thirds of the volume in the resin", () => {
  const r = compute({ waste_pct: 0, ratio_resin: 2, ratio_hardener: 1 });
  near(r.resin_gal, (864 / 231) * (2 / 3));
  near(r.resin_gal + r.hardener_gal, 864 / 231);
});

test("guards", () => {
  assert.ok(compute({ depth_in: 0 }).error);
  assert.ok(compute({ ratio_hardener: 0 }).error);
  assert.ok(compute({ waste_pct: 150 }).error);
});
