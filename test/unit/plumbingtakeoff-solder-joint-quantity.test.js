import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSolderJointQuantity } from "../../calc-plumbingtakeoff.js";

// Solder quantity for soldered copper joints. The expected figures are authored
// from the physical model, NOT read from the code: a length of solid solder
// wire is a cylinder, so its weight per inch is its cross-sectional area times
// the solder density:
//   area per inch = (pi/4) * d^2         (round wire, diameter d)
//   weight/inch   = area * density       (lb/in)
//   total solder  = joints * wire/joint * weight/inch
//   spools        = total / spool weight, rounded UP (you buy whole spools)
// Lead-free plumbing solder (mostly tin) runs ~0.265 lb/in^3.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("weight per inch of 1/8 in wire = (pi/4) d^2 * density", () => {
  const r = computeSolderJointQuantity();
  const expected = (Math.PI / 4) * 0.125 * 0.125 * 0.265;
  assert.ok(near(r.w_per_in, expected));
  assert.ok(near(r.w_per_in, 0.0032520392703175595));
});

test("total solder = joints x wire per joint x weight per inch", () => {
  const r = computeSolderJointQuantity();
  // 200 joints x 0.75 in of wire each x weight/inch.
  const expected = 200 * 0.75 * ((Math.PI / 4) * 0.125 * 0.125 * 0.265);
  assert.ok(near(r.solder_lb, expected));
  assert.ok(near(r.solder_lb, 0.48780589054763396));
});

test("spools round UP: 0.488 lb on a 1 lb spool = 1 spool", () => {
  const r = computeSolderJointQuantity();
  assert.equal(r.spools, 1);
  // 1.626 lb on 1 lb spools = 2 spools.
  const big = computeSolderJointQuantity({ joints: 500, wire_in_per_joint: 1 });
  assert.ok(near(big.solder_lb, 500 * 1 * ((Math.PI / 4) * 0.125 * 0.125 * 0.265)));
  assert.equal(big.spools, 2);
});

test("guards: every quantity must be positive", () => {
  assert.ok(computeSolderJointQuantity({ joints: 0 }).error);
  assert.ok(computeSolderJointQuantity({ wire_in_per_joint: 0 }).error);
  assert.ok(computeSolderJointQuantity({ wire_dia_in: 0 }).error);
  assert.ok(computeSolderJointQuantity({ solder_density_lb_in3: 0 }).error);
  assert.ok(computeSolderJointQuantity({ spool_lb: 0 }).error);
});
