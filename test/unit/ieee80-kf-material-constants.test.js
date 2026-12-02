// IEEE Std 80 Table 10 material constant Kf: value + shape hold (calc-elecdesign.js).
//
// IEEE80_KF maps a grounding-conductor material and joint type to Kf, the
// constant in the IEEE 80 conductor-sizing relation A_kcmil = I_kA * Kf * sqrt(tc).
// The mutation screen (docs/table-mutation-screen.md) found 6 of 7 numbers held
// by no test. A wrong Kf undersizes the grounding-grid conductor, which then
// cannot carry the fault long enough for protection to clear it (a fault-clearing
// / thermal-damage defect).
//
// Three Kf values are independently verifiable from free reproductions of IEEE 80
// and are value-pinned here (authored from the standard, not copied from the code):
//   - annealed soft-drawn copper to its fusing temperature (Tm 1083 C): 7.00
//   - commercial hard-drawn copper to its fusing temperature (Tm 1084 C): 7.06
//   - steel 1020 (Tm 1510 C): 15.95
// The exact Kf for the remaining copper (250 C bolted) and copper-clad-steel rows
// needs the paywalled IEEE 80 Table 10 column, so those are held only by the
// required ordering: Kf rises as the material's usable thermal headroom shrinks,
// so copper worked to its fusing point is the lowest and plain steel is the
// highest, with every other material in between. A later pass with the standard
// should value-verify the four interior rows.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGroundingGridConductor } from "../../calc-elecdesign.js";

const kf = (material) =>
  computeGroundingGridConductor({ fault_current_ka: 12, clearing_time_s: 0.5, material }).kf;

// Authored from free reproductions of IEEE 80 (not copied from the code).
const CONFIRMED_KF = {
  copper_brazed: 7.00,       // soft-drawn copper, exothermic, to fusing
  copper_hard_brazed: 7.06,  // hard-drawn copper, to fusing
  steel: 15.95,              // steel 1020
};

test("IEEE 80: the three independently verifiable Kf values match the standard", () => {
  for (const [m, k] of Object.entries(CONFIRMED_KF)) assert.equal(kf(m), k, m);
});

test("IEEE 80: the Kf sizing relation A = I * Kf * sqrt(tc) holds at the documented anchor", () => {
  // 12 kA for 0.5 s: copper at its fusing limit needs 59.4 kcmil, steel 1020 135.3.
  const cu = computeGroundingGridConductor({ fault_current_ka: 12, clearing_time_s: 0.5, material: "copper_brazed" });
  const st = computeGroundingGridConductor({ fault_current_ka: 12, clearing_time_s: 0.5, material: "steel" });
  assert.ok(Math.abs(cu.area_kcmil - 59.40) < 0.05, `copper ${cu.area_kcmil} != 59.4`);
  assert.ok(Math.abs(st.area_kcmil - 135.33) < 0.05, `steel ${st.area_kcmil} != 135.3`);
  // Square-root-of-time scaling: a quarter of the duration needs half the copper.
  const cuQuarter = computeGroundingGridConductor({ fault_current_ka: 12, clearing_time_s: 0.125, material: "copper_brazed" });
  assert.ok(Math.abs(cuQuarter.area_kcmil - cu.area_kcmil / 2) < 1e-6, "sqrt(t) scaling");
});

test("IEEE 80: every Kf sits in the physical band with copper lowest and steel highest", () => {
  const materials = ["copper_brazed", "copper_hard_brazed", "copper_bolted",
    "copper_clad_steel", "copper_clad_steel_wire_40", "copper_clad_steel_wire_30", "steel"];
  const values = materials.map(kf);
  for (const [i, v] of values.entries()) {
    assert.ok(Number.isFinite(v) && v >= 7 && v <= 16, `${materials[i]} Kf ${v} outside [7, 16]`);
  }
  // Copper worked to its fusing temperature has the most thermal headroom (lowest Kf);
  // steel 1020 has the least (highest Kf). Every other material is in between.
  const minKf = Math.min(...values), maxKf = Math.max(...values);
  assert.equal(minKf, Math.min(kf("copper_brazed"), kf("copper_hard_brazed")), "copper at fusing is the lowest Kf");
  assert.equal(maxKf, kf("steel"), "steel 1020 is the highest Kf");
  // Copper limited to a 250 C bolted joint sits above copper worked to fusing (less headroom).
  assert.ok(kf("copper_bolted") > kf("copper_hard_brazed"), "250 C bolted copper > hard-drawn-to-fusing copper");
});
