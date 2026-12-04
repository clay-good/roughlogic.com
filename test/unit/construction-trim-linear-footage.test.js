import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTrimLinearFootage } from "../../calc-construction.js";

// Trim linear footage + corner-cut angles. Expected values authored from the
// published relations, NOT read from the code:
//   run to trim = perimeter - door openings
//   net footage = run x (1 + waste)
//   pieces      = net / stock length, rounded UP
//   flat miter  = 45 deg, no bevel (baseboard/casing inside/outside corner)
//   crown cut flat on the saw: miter = atan(sin(spring) x tan45),
//                              bevel = asin(cos(spring) x sin45)
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const DEG = 180 / Math.PI;

test("net footage and stick count: (100-10) x 1.10 = 99 ft / 16 ft -> 7 sticks", () => {
  const r = computeTrimLinearFootage({ perimeter_ft: 100, openings_ft: 10, waste_pct: 10, stock_len_ft: 16 });
  assert.ok(near(r.net_ft, (100 - 10) * 1.1));
  assert.ok(near(r.net_ft, 99));
  assert.equal(r.pieces, 7);
});

test("no spring angle = flat 45 deg miter, no bevel, not crown", () => {
  const r = computeTrimLinearFootage({ perimeter_ft: 100, openings_ft: 10 });
  assert.equal(r.crown, false);
  assert.ok(near(r.miter_deg, 45));
  assert.ok(near(r.bevel_deg, 0));
});

test("38 deg crown compound cut = 31.62 deg miter / 33.86 deg bevel", () => {
  const r = computeTrimLinearFootage({ perimeter_ft: 100, openings_ft: 10, spring_deg: 38 });
  assert.equal(r.crown, true);
  const sr = 38 * Math.PI / 180;
  assert.ok(near(r.miter_deg, Math.atan(Math.sin(sr) * Math.tan(Math.PI / 4)) * DEG));
  assert.ok(near(r.bevel_deg, Math.asin(Math.cos(sr) * Math.sin(Math.PI / 4)) * DEG));
  assert.ok(near(r.miter_deg, 31.619006537464543, 1e-6));
  assert.ok(near(r.bevel_deg, 33.86291398096766, 1e-6));
});

test("45 deg crown = 35.26 deg miter / exactly 30 deg bevel (asin 0.5)", () => {
  const r = computeTrimLinearFootage({ perimeter_ft: 100, openings_ft: 10, spring_deg: 45 });
  assert.ok(near(r.miter_deg, 35.264389682754654, 1e-6));
  assert.ok(near(r.bevel_deg, 30, 1e-6));
});

test("guards: positive perimeter, openings below perimeter, positive stock, non-negative waste", () => {
  assert.ok(computeTrimLinearFootage({ perimeter_ft: 0 }).error);
  assert.ok(computeTrimLinearFootage({ perimeter_ft: 100, openings_ft: 100 }).error);
  assert.ok(computeTrimLinearFootage({ perimeter_ft: 100, openings_ft: 10, stock_len_ft: 0 }).error);
  assert.ok(computeTrimLinearFootage({ perimeter_ft: 100, openings_ft: 10, waste_pct: -5 }).error);
});
