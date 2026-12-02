// Fluid properties for water-hammer surge: physical-constant value-pin + Joukowsky
// link (calc-plumbing.js).
//
// FLUID_PROPERTIES carries the bulk modulus (K_psi) and density (rho_slug_ft3)
// that computeWaterHammerSurge uses for the Joukowsky wave speed and surge. The
// mutation screen (docs/table-mutation-screen.md) found these held by no test
// (pipe-dimension-tables.test.js reads only d_over_t with fluid fixed). Water's
// density is a definitional constant and its K/rho fixes the acoustic speed of
// water, both verifiable; the glycol rows are mixture data that vary, so those
// are shape-held. A wrong fluid constant mis-states a water-hammer surge.

import { test } from "node:test";
import assert from "node:assert/strict";

import { FLUID_PROPERTIES, computeWaterHammerSurge } from "../../calc-plumbing.js";

test("water density is 1.940 slug/ft^3 (62.43 lb/ft^3 / 32.174)", () => {
  assert.equal(FLUID_PROPERTIES.water.rho_slug_ft3, 1.940);
});

test("the water bulk modulus and density give the acoustic speed of water (~4860 fps)", () => {
  // Unrestricted Joukowsky celerity a = sqrt(K/rho). Speed of sound in fresh
  // water at ~60 F is about 1481 m/s = 4860 fps; this fixes K given rho.
  const w = FLUID_PROPERTIES.water;
  const a = Math.sqrt((w.K_psi * 144) / w.rho_slug_ft3);
  assert.ok(a > 4850 && a < 4870, `water acoustic speed ${a.toFixed(1)} fps should match ~4860`);
});

test("the glycol mixtures are denser and no less stiff than water, rising with concentration", () => {
  const { water, glycol_30, glycol_50 } = FLUID_PROPERTIES;
  assert.ok(glycol_30.rho_slug_ft3 > water.rho_slug_ft3, "30% glycol denser than water");
  assert.ok(glycol_50.rho_slug_ft3 > glycol_30.rho_slug_ft3, "50% glycol denser than 30%");
  assert.ok(glycol_30.K_psi >= water.K_psi && glycol_50.K_psi >= glycol_30.K_psi, "bulk modulus non-decreasing with concentration");
});

test("computeWaterHammerSurge builds the surge from the fluid density (Joukowsky dP = rho*a*v/144)", () => {
  // At 1 fps closure, the surge is exactly rho * celerity / 144 with the
  // exported water density -- this pins that the table drives the surge.
  const r = computeWaterHammerSurge({ material: "steel", pipe_size: "2", velocity_fps: 1, closure_time_s: 0, run_length_ft: 100, fluid: "water" });
  assert.ok(!r.error, r.error);
  const expected = (FLUID_PROPERTIES.water.rho_slug_ft3 * r.celerity_fps * 1) / 144;
  assert.ok(Math.abs(r.surge_psi - expected) < 1e-9, `${r.surge_psi} vs ${expected}`);
  // A steel pipe is stiff, so the in-pipe celerity stays close to (and below) the
  // unrestricted acoustic speed of water.
  const aFree = Math.sqrt((FLUID_PROPERTIES.water.K_psi * 144) / FLUID_PROPERTIES.water.rho_slug_ft3);
  assert.ok(r.celerity_fps > 0 && r.celerity_fps <= aFree, "in-pipe celerity does not exceed the unrestricted wave speed");
});

test("a denser fluid at the same celerity and velocity gives a larger surge", () => {
  // Compare surge for water vs 50% glycol in the same pipe at the same velocity:
  // the Joukowsky surge scales with rho*a, and glycol is denser.
  const args = { material: "steel", pipe_size: "2", velocity_fps: 5, closure_time_s: 0, run_length_ft: 100 };
  const w = computeWaterHammerSurge({ ...args, fluid: "water" });
  const g = computeWaterHammerSurge({ ...args, fluid: "glycol_50" });
  assert.ok(g.surge_psi > w.surge_psi, "denser/stiffer glycol yields a higher surge");
});

test("an unknown fluid is refused", () => {
  assert.ok(computeWaterHammerSurge({ material: "steel", pipe_size: "2", velocity_fps: 1, closure_time_s: 0, run_length_ft: 100, fluid: "mercury" }).error);
});
