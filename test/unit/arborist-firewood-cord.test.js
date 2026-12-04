// Firewood cord count: value-pin (calc-arborist.js).
//
// computeFirewoodCord: stacked volume = length x height x depth; cords = volume / 128 (a full cord is a
//   4 x 4 x 8 ft stack = 128 cubic feet). Only the generic sweeps drove it. The cord definition is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFirewoodCord as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 x 4 x 4 ft stack -> 128 cubic ft = exactly 1 cord", () => {
  const r = compute({ length_ft: 8, height_ft: 4, depth_ft: 4 });
  assert.ok(near(r.volume_ft3, 8 * 4 * 4), "L x H x D = 128 cubic ft");
  assert.ok(near(r.cords, 128 / 128), "a 4x4x8 stack is one cord");
});

test("A 16 in (1.33 ft) deep face cord is a third of a cord", () => {
  const r = compute({ length_ft: 8, height_ft: 4, depth_ft: 16 / 12 });
  assert.ok(near(r.cords, (8 * 4 * (16 / 12)) / 128), "128/3 cubic ft -> ~0.333 cord");
});

test("Guards: non-positive length, height, or depth", () => {
  assert.ok(compute({ length_ft: 0, height_ft: 4, depth_ft: 4 }).error, "zero length refused");
  assert.ok(compute({ length_ft: 8, height_ft: 0, depth_ft: 4 }).error, "zero height refused");
  assert.ok(compute({ length_ft: 8, height_ft: 4, depth_ft: 0 }).error, "zero depth refused");
});
