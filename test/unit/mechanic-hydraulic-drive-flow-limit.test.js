// Max hydraulic flow at a working pressure for a drive HP: value-pin (calc-mechanic.js).
//
// computeHydraulicDriveFlowLimit inverts fluid HP = gpm x psi / 1714:
//   gpm = 1714 x drive_hp x efficiency / psi ; fluid_hp = drive_hp x efficiency
// Only the generic sweeps drove it. The 1714 (psi.gpm per HP) and the flow-vs-pressure
// trade are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydraulicDriveFlowLimit } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 HP at 1714 psi, 100% efficient -> 10 gpm", () => {
  const r = computeHydraulicDriveFlowLimit({ drive_hp: 10, psi: 1714, efficiency: 1 });
  assert.ok(near(r.fluid_hp, 10 * 1), "fluid HP = drive HP x efficiency");
  assert.ok(near(r.max_gpm, 1714 * 10 * 1 / 1714), "gpm = 1714 x HP x eff / psi");
  assert.equal(r.max_gpm, 10);
});

test("At fixed power, flow trades inversely with pressure", () => {
  const low = computeHydraulicDriveFlowLimit({ drive_hp: 10, psi: 1714, efficiency: 1 });
  const high = computeHydraulicDriveFlowLimit({ drive_hp: 10, psi: 3428, efficiency: 1 });
  assert.equal(high.max_gpm, 5, "doubling the pressure halves the flow");
  assert.ok(near(high.max_gpm, low.max_gpm / 2));
});

test("Efficiency scales the fluid power and the flow linearly", () => {
  const full = computeHydraulicDriveFlowLimit({ drive_hp: 10, psi: 1714, efficiency: 1 });
  const lossy = computeHydraulicDriveFlowLimit({ drive_hp: 10, psi: 1714, efficiency: 0.85 });
  assert.ok(near(lossy.fluid_hp, 8.5), "0.85 of the drive power reaches the fluid");
  assert.ok(near(lossy.max_gpm / full.max_gpm, 0.85));
});

test("Guards: non-positive HP or pressure, and efficiency outside (0,1]", () => {
  assert.ok(computeHydraulicDriveFlowLimit({ drive_hp: 0, psi: 1714, efficiency: 1 }).error, "zero HP refused");
  assert.ok(computeHydraulicDriveFlowLimit({ drive_hp: 10, psi: 0, efficiency: 1 }).error, "zero pressure refused");
  assert.ok(computeHydraulicDriveFlowLimit({ drive_hp: 10, psi: 1714, efficiency: 1.5 }).error, "efficiency over 1 refused");
});
