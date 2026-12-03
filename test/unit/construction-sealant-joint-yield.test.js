// Sealant joint yield (cartridge coverage): value-pin (calc-construction.js).
//
// computeSealantJointYield treats the bead as a rectangle: cross-section = width x
// depth (in^2), length per cartridge = cartridge volume / cross-section / 12 (in to
// ft), cartridges = ceil(joint length / length per cartridge). The default
// cartridge is 18.23 in^3 (a 10.1 fl oz tube at 1.805 in^3 per fl oz). Only the
// generic sweeps drove it. The rectangular-bead coverage formula and the 18.23 in^3
// cartridge are authored here from the geometry and the fluid-ounce conversion,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSealantJointYield } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Cross-section = width x depth", () => {
  const r = computeSealantJointYield({ joint_lf: 500, cartridge_in3: 18.23, joint_width_in: 0.375, joint_depth_in: 0.25 });
  assert.ok(near(r.cross_in2, 0.375 * 0.25), "3/8 x 1/4 = 0.09375 in^2");
  assert.ok(near(r.cross_in2, 0.09375), "0.09375 in^2");
});

test("Length per cartridge = volume / cross-section / 12", () => {
  const r = computeSealantJointYield({ joint_lf: 500, cartridge_in3: 18.23, joint_width_in: 0.375, joint_depth_in: 0.25 });
  assert.ok(near(r.lf_per_cart, 18.23 / 0.09375 / 12), "18.23 / 0.09375 / 12 ft");
  assert.ok(near(r.lf_per_cart, 16.204444444444444), "~16.2 ft per cartridge");
});

test("Cartridges = ceil(joint length / length per cartridge)", () => {
  const r = computeSealantJointYield({ joint_lf: 500, cartridge_in3: 18.23, joint_width_in: 0.375, joint_depth_in: 0.25 });
  assert.equal(r.cartridges, Math.ceil(500 / r.lf_per_cart), "ceil(500 / 16.2) = 31");
  assert.equal(r.cartridges, 31, "31 cartridges");
});

test("The default cartridge is the 10.1 fl oz, 18.23 in^3 tube", () => {
  const def = computeSealantJointYield({ joint_lf: 500, joint_width_in: 0.375, joint_depth_in: 0.25 });
  const explicit = computeSealantJointYield({ joint_lf: 500, cartridge_in3: 18.23, joint_width_in: 0.375, joint_depth_in: 0.25 });
  assert.ok(near(def.lf_per_cart, explicit.lf_per_cart), "omitting the volume uses 18.23 in^3");
  assert.ok(near(def.lf_per_cart, 18.23 / 0.09375 / 12), "exactly 18.23 in^3");
});

test("Yield scales inversely with the joint cross-section", () => {
  const base = computeSealantJointYield({ joint_lf: 500, cartridge_in3: 18.23, joint_width_in: 0.375, joint_depth_in: 0.25 });
  const wide = computeSealantJointYield({ joint_lf: 500, cartridge_in3: 18.23, joint_width_in: 0.75, joint_depth_in: 0.25 });
  assert.ok(near(wide.lf_per_cart, base.lf_per_cart / 2), "double the width halves the yield");
  assert.ok(wide.cartridges > base.cartridges, "and needs more cartridges");
  // A bigger cartridge yields proportionally more.
  const sausage = computeSealantJointYield({ joint_lf: 500, cartridge_in3: 36.1, joint_width_in: 0.375, joint_depth_in: 0.25 });
  assert.ok(near(sausage.lf_per_cart / base.lf_per_cart, 36.1 / 18.23), "yield ratio = volume ratio");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeSealantJointYield({ joint_lf: 0, cartridge_in3: 18.23, joint_width_in: 0.375, joint_depth_in: 0.25 }).error, "zero joint refused");
  assert.ok(computeSealantJointYield({ joint_lf: 500, cartridge_in3: 0, joint_width_in: 0.375, joint_depth_in: 0.25 }).error, "zero cartridge refused");
  assert.ok(computeSealantJointYield({ joint_lf: 500, cartridge_in3: 18.23, joint_width_in: 0, joint_depth_in: 0.25 }).error, "zero width refused");
  assert.ok(computeSealantJointYield({ joint_lf: 500, cartridge_in3: 18.23, joint_width_in: 0.375, joint_depth_in: 0 }).error, "zero depth refused");
});
