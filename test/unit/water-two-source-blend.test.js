// Flow-weighted two-source blend: value-pin (calc-water.js).
//
// computeTwoSourceBlend: the blend is the flow-weighted average (Q1 C1 + Q2 C2) / (Q1 + Q2); to hit a
//   target between the two source concentrations, the lower-source fraction = (Chigh - target) /
//   (Chigh - Clow). A target outside the two concentrations is unreachable by blending. Only the
//   generic sweeps drove it. The mass balance and the split are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTwoSourceBlend } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500 gpm at 4, 300 gpm at 12 -> 7.0 mg/L; 8 mg/L target needs 50% low source", () => {
  const r = computeTwoSourceBlend({ flow1_gpm: 500, conc1: 4, flow2_gpm: 300, conc2: 12, target_conc: 8 });
  assert.ok(near(r.blended_conc, 7.0), "(2000 + 3600) / 800");
  assert.ok(near(r.required_low_source_pct, 50), "(12 - 8) / (12 - 4) x 100");
});

test("A target outside the two concentrations is unreachable; equal concentrations cannot change", () => {
  const outside = computeTwoSourceBlend({ flow1_gpm: 500, conc1: 4, flow2_gpm: 300, conc2: 12, target_conc: 2 });
  assert.equal(outside.required_low_source_pct, null, "2 mg/L is below both sources");
  assert.ok(/outside/.test(outside.target_note));
  const same = computeTwoSourceBlend({ flow1_gpm: 500, conc1: 6, flow2_gpm: 300, conc2: 6, target_conc: 6 });
  assert.ok(near(same.blended_conc, 6), "blending equal sources stays 6");
  assert.equal(same.required_low_source_pct, null, "cannot change a single concentration");
});

test("Guards: non-positive flows, negative concentrations/target", () => {
  assert.ok(computeTwoSourceBlend({ flow1_gpm: 0, conc1: 4, flow2_gpm: 300, conc2: 12 }).error, "zero flow1 refused");
  assert.ok(computeTwoSourceBlend({ flow1_gpm: 500, conc1: -1, flow2_gpm: 300, conc2: 12 }).error, "negative conc refused");
  assert.ok(computeTwoSourceBlend({ flow1_gpm: 500, conc1: 4, flow2_gpm: 300, conc2: 12, target_conc: -1 }).error, "negative target refused");
});
