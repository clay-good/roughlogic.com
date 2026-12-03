// Roller/skate push force on a grade (rolling + grade resistance): value-pin (calc-rigging.js).
//
// computeRollerJackForce: rolling resistance = load x coef x cos(incline); grade resistance = load x sin(incline);
//   steady push = their sum; breakaway = 1.5 x steady; skates = ceil(load / skate_capacity). Only the generic
//   sweeps drove it. The resistance components and the breakaway factor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRollerJackForce } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20,000 lb, coef 0.03, 2 deg grade, 8000 lb skates", () => {
  const r = computeRollerJackForce({ load_lb: 20000, roll_coef: 0.03, incline_deg: 2, skate_cap_lb: 8000 });
  const rad = 2 * Math.PI / 180;
  assert.ok(near(r.roll_force_lb, 20000 * 0.03 * Math.cos(rad)), "rolling = load x coef x cos(incline)");
  assert.ok(near(r.roll_force_lb, 599.6344962114574));
  assert.ok(near(r.grade_force_lb, 20000 * Math.sin(rad)), "grade = load x sin(incline)");
  assert.ok(near(r.grade_force_lb, 697.9899340500194));
  assert.ok(near(r.push_steady_lb, r.roll_force_lb + r.grade_force_lb), "steady = rolling + grade");
  assert.ok(near(r.push_steady_lb, 1297.6244302614768));
  assert.ok(near(r.push_breakaway_lb, r.push_steady_lb * 1.5), "breakaway = 1.5 x steady");
  assert.equal(r.skates_needed, Math.ceil(20000 / 8000), "skates = ceil(load / capacity)");
  assert.equal(r.skates_needed, 3);
});

test("On the level there is no grade force; the push is pure rolling resistance", () => {
  const r = computeRollerJackForce({ load_lb: 20000, roll_coef: 0.03, incline_deg: 0, skate_cap_lb: 8000 });
  assert.equal(r.grade_force_lb, 0, "sin(0) grade force is zero");
  assert.ok(near(r.roll_force_lb, 20000 * 0.03), "cos(0) = 1, so rolling = load x coef");
  assert.ok(near(r.push_steady_lb, r.roll_force_lb));
});

test("A steeper grade adds grade resistance; the load wants to run away", () => {
  const flat = computeRollerJackForce({ load_lb: 20000, roll_coef: 0.03, incline_deg: 2, skate_cap_lb: 8000 });
  const steep = computeRollerJackForce({ load_lb: 20000, roll_coef: 0.03, incline_deg: 10, skate_cap_lb: 8000 });
  assert.ok(steep.grade_force_lb > flat.grade_force_lb, "more grade, more grade force");
  assert.ok(steep.push_steady_lb > flat.push_steady_lb);
});

test("Guards: non-positive load/coef/skate capacity, incline outside [0,90)", () => {
  assert.ok(computeRollerJackForce({ load_lb: 0, roll_coef: 0.03, incline_deg: 2, skate_cap_lb: 8000 }).error, "zero load refused");
  assert.ok(computeRollerJackForce({ load_lb: 20000, roll_coef: 0, incline_deg: 2, skate_cap_lb: 8000 }).error, "zero coef refused");
  assert.ok(computeRollerJackForce({ load_lb: 20000, roll_coef: 0.03, incline_deg: 90, skate_cap_lb: 8000 }).error, "90 deg incline refused");
  assert.ok(computeRollerJackForce({ load_lb: 20000, roll_coef: 0.03, incline_deg: 2, skate_cap_lb: 0 }).error, "zero skate capacity refused");
});
