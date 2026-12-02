// Hydraulic pump horsepower: value-pin (calc-mechanic.js).
//
// computeHydraulicPumpHorsepower is the fluid-power sizing relation: fluid
// horsepower = gpm*psi/1714 (the 1714 folds the psi-gpm-to-HP conversion), and
// the drive (input) horsepower = fluid HP / overall efficiency. Only the generic
// bounds sweeps drove it; no test pinned the values. They are the fluid-power
// formulas, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydraulicPumpHorsepower } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { gpm: 10, psi: 2000, efficiency: 0.85 };

test("Fluid HP = gpm*psi/1714; drive HP = fluid/efficiency; loss is the difference", () => {
  const r = computeHydraulicPumpHorsepower(base);
  assert.ok(near(r.fluid_hp, 10 * 2000 / 1714), "fluid = gpm psi/1714");
  assert.ok(Math.abs(r.fluid_hp - 11.669) < 0.005, `~11.67 HP, got ${r.fluid_hp}`);
  assert.ok(near(r.input_hp, r.fluid_hp / 0.85), "input = fluid/eff");
  assert.ok(near(r.loss_hp, r.input_hp - r.fluid_hp), "loss = input - fluid");
});

test("Fluid HP scales with flow and with pressure", () => {
  const b = computeHydraulicPumpHorsepower(base);
  assert.ok(near(computeHydraulicPumpHorsepower({ ...base, gpm: 20 }).fluid_hp, 2 * b.fluid_hp), "double gpm -> double fluid HP");
  assert.ok(near(computeHydraulicPumpHorsepower({ ...base, psi: 4000 }).fluid_hp, 2 * b.fluid_hp), "double psi -> double fluid HP");
});

test("Efficiency sets the drive HP: 100% has no loss, 50% doubles the input", () => {
  const perfect = computeHydraulicPumpHorsepower({ ...base, efficiency: 1.0 });
  assert.ok(near(perfect.input_hp, perfect.fluid_hp), "eff 1.0 -> input = fluid");
  assert.equal(perfect.loss_hp, 0, "no loss at 100%");
  const half = computeHydraulicPumpHorsepower({ ...base, efficiency: 0.5 });
  assert.ok(near(half.input_hp, 2 * half.fluid_hp), "eff 0.5 -> input = 2x fluid");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeHydraulicPumpHorsepower({ ...base, gpm: 0 }).error, "gpm <= 0");
  assert.ok(computeHydraulicPumpHorsepower({ ...base, psi: 0 }).error, "psi <= 0");
  assert.ok(computeHydraulicPumpHorsepower({ ...base, efficiency: 0 }).error, "eff <= 0");
  assert.ok(computeHydraulicPumpHorsepower({ ...base, efficiency: 1.2 }).error, "eff > 1");
});
