// Horsepower from quarter-mile trap speed (Hale): value-pin (calc-mechanic.js).
//
// computeTrapSpeedHorsepower is Hale's empirical drag-racing pair:
//   HP = weight x (mph / 234)^3 ; companion ET = 5.825 x (weight / HP)^(1/3)
// Only the generic sweeps drove it. The 234 trap constant, the cube law, and the 5.825 ET
// constant are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTrapSpeedHorsepower } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3200 lb at a 108 mph trap -> ~315 hp, ET ~12.6 s", () => {
  const r = computeTrapSpeedHorsepower({ weight_lb: 3200, trap_mph: 108 });
  assert.ok(near(r.hp, 3200 * Math.pow(108 / 234, 3)), "HP = weight (mph/234)^3");
  assert.ok(near(r.hp, 314.61083295402824));
  assert.ok(near(r.et_s, 5.825 * Math.pow(3200 / r.hp, 1 / 3)), "companion ET = 5.825 (weight/HP)^(1/3)");
  assert.ok(near(r.et_s, 12.620833333333334));
});

test("Trap speed depends on power by a CUBE law: a small mph gain is a big power gain", () => {
  const slow = computeTrapSpeedHorsepower({ weight_lb: 3200, trap_mph: 108 });
  const fast = computeTrapSpeedHorsepower({ weight_lb: 3200, trap_mph: 115 });
  assert.ok(near(fast.hp / slow.hp, Math.pow(115 / 108, 3)), "hp ratio is the cube of the mph ratio");
  assert.ok(fast.hp / slow.hp > 1.19 && fast.hp / slow.hp < 1.22, "~7 mph on a 108 run is ~20% more power");
});

test("Power scales linearly with weight at a fixed trap speed", () => {
  const light = computeTrapSpeedHorsepower({ weight_lb: 2800, trap_mph: 108 });
  const heavy = computeTrapSpeedHorsepower({ weight_lb: 3500, trap_mph: 108 });
  assert.ok(near(heavy.hp / light.hp, 3500 / 2800), "heavier car at the same trap made more power");
});

test("Guards: non-positive weight or trap speed are refused", () => {
  assert.ok(computeTrapSpeedHorsepower({ weight_lb: 0, trap_mph: 108 }).error, "zero weight refused");
  assert.ok(computeTrapSpeedHorsepower({ weight_lb: 3200, trap_mph: 0 }).error, "zero trap refused");
});
