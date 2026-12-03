// Horsepower from quarter-mile ET (Hale, inverse): value-pin (calc-mechanic.js).
//
// computeEtHorsepower inverts Hale's ET relation:
//   HP = weight x (5.825 / ET)^3
// Only the generic sweeps drove it. The 5.825 constant and the cube of 1/ET are authored
// here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEtHorsepower, computeTrapSpeedHorsepower } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3200 lb, 12.5 s ET -> ~324 hp", () => {
  const r = computeEtHorsepower({ weight_lb: 3200, et_s: 12.5 });
  assert.ok(near(r.hp, 3200 * Math.pow(5.825 / 12.5, 3)), "HP = weight (5.825/ET)^3");
  assert.ok(near(r.hp, 323.82302720000007));
});

test("It is the inverse of the trap-speed tile's ET: feeding ET back recovers the HP", () => {
  const trap = computeTrapSpeedHorsepower({ weight_lb: 3200, trap_mph: 108 });
  const back = computeEtHorsepower({ weight_lb: 3200, et_s: trap.et_s });
  assert.ok(near(back.hp, trap.hp), "ET(HP) then HP(ET) round-trips");
});

test("HP scales with the cube of 1/ET: a small ET drop is a large power gain", () => {
  const slow = computeEtHorsepower({ weight_lb: 3200, et_s: 13.0 });
  const fast = computeEtHorsepower({ weight_lb: 3200, et_s: 12.0 });
  assert.ok(near(fast.hp / slow.hp, Math.pow(13.0 / 12.0, 3)), "hp ratio is the cube of the inverse ET ratio");
});

test("Guards: non-positive weight or ET are refused", () => {
  assert.ok(computeEtHorsepower({ weight_lb: 0, et_s: 12.5 }).error, "zero weight refused");
  assert.ok(computeEtHorsepower({ weight_lb: 3200, et_s: 0 }).error, "zero ET refused");
});
