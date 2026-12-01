// Pipe dimension tables: completeness (calc-plumbing.js).
//
// SCH40_DIMS_IN (ASME B36.10M Schedule 40 steel OD + wall), _COPPER_L_WALL_IN
// (ASTM B88 Type L), and _SCH80_WALL_IN (ASTM D1785 Schedule 80 PVC) set the
// pipe geometry in the water-hammer surge calc. A mutation screen
// (docs/table-mutation-screen.md) found most of their values held by no test.
//
// The only compute consumer, computeWaterHammerSurge, exposes the geometry as
// d_over_t = (D - 2t)/t -- a ratio, so it pins the ratio rather than D and t
// separately. That is enough to catch the screen's single-literal mutations:
// changing either D or t moves the ratio. Expected ratios are computed here
// from the published dimensions (ASME B36.10M, ASTM B88, ASTM D1785), not from
// the code. The copper/PVC/steel material paths together exercise the steel OD
// and wall, the Type L copper wall, the Schedule 80 PVC wall, and the nominal
// copper-tube OD.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWaterHammerSurge } from "../../calc-plumbing.js";

const SIZES = ["1/2", "3/4", "1", "1.25", "1.5", "2", "3", "4"];
// ASME B36.10M Schedule 40 steel: outside diameter and wall, in.
const SCH40 = { "1/2": [0.840, 0.109], "3/4": [1.050, 0.113], "1": [1.315, 0.133], "1.25": [1.660, 0.140], "1.5": [1.900, 0.145], "2": [2.375, 0.154], "3": [3.500, 0.216], "4": [4.500, 0.237] };
// Copper-tube-size outside diameter = nominal + 1/8 in; ASTM B88 Type L wall.
const NOMINAL = { "1/2": 0.5, "3/4": 0.75, "1": 1, "1.25": 1.25, "1.5": 1.5, "2": 2, "3": 3, "4": 4 };
const COPPER_L = { "1/2": 0.040, "3/4": 0.045, "1": 0.050, "1.25": 0.055, "1.5": 0.060, "2": 0.070, "3": 0.090, "4": 0.110 };
// ASTM D1785 Schedule 80 PVC wall (OD as Schedule 40).
const SCH80 = { "1/2": 0.147, "3/4": 0.154, "1": 0.179, "1.25": 0.191, "1.5": 0.200, "2": 0.218, "3": 0.300, "4": 0.337 };

const ratio = (D, t) => (D - 2 * t) / t;
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const dOverT = (material, pipe_size) =>
  computeWaterHammerSurge({ material, pipe_size, velocity_fps: 1, closure_time_s: 0, run_length_ft: 100, fluid: "water" }).d_over_t;

test("ASME B36.10M: Schedule 40 steel OD and wall pin d/t at every size", () => {
  for (const s of SIZES) {
    const [D, t] = SCH40[s];
    assert.ok(near(dOverT("steel", s), ratio(D, t)), `steel ${s}"`);
  }
});

test("ASTM B88: Type L copper wall and CTS OD pin d/t at every size", () => {
  for (const s of SIZES) {
    assert.ok(near(dOverT("copper", s), ratio(NOMINAL[s] + 0.125, COPPER_L[s])), `copper ${s}"`);
  }
});

test("ASTM D1785: Schedule 80 PVC wall (on Schedule 40 OD) pins d/t at every size", () => {
  for (const s of SIZES) {
    assert.ok(near(dOverT("pvc", s), ratio(SCH40[s][0], SCH80[s])), `pvc ${s}"`);
  }
});
