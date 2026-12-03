// Hydraulic jump (Belanger conjugate depths): value-pin (calc-plumbing.js).
//
// computeHydraulicJump: V1 = Q/(b y1); Fr1 = V1/sqrt(g y1) (must exceed 1); conjugate depth
//   y2 = (y1/2)(sqrt(1 + 8 Fr1^2) - 1); energy loss dE = (y2 - y1)^3 / (4 y1 y2); specific energy
//   E = y + V^2/(2g). Only the generic sweeps drove it. The Belanger equation and the energy terms
//   are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydraulicJump } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft wide, 200 cfs, 1 ft upstream -> supercritical jump", () => {
  const r = computeHydraulicJump({ b_ft: 10, q_cfs: 200, y1_ft: 1 });
  const v1 = 200 / (10 * 1);
  const fr1 = v1 / Math.sqrt(32.2 * 1);
  const y2 = (1 / 2) * (Math.sqrt(1 + 8 * fr1 * fr1) - 1);
  assert.ok(near(r.v1_fps, v1), "V1 = Q/(b y1)");
  assert.ok(near(r.fr1, fr1), "Fr1");
  assert.ok(near(r.y2_ft, y2), "Belanger conjugate depth");
  assert.ok(near(r.de_ft, (y2 - 1) ** 3 / (4 * 1 * y2)), "energy loss");
  assert.ok(near(r.e1, 1 + v1 * v1 / (2 * 32.2)), "upstream specific energy");
  assert.ok(r.fr2 < 1, "downstream is subcritical");
  assert.ok(near(r.height_ft, y2 - 1), "jump height");
});

test("A moderate Fr1 lands in the oscillating band", () => {
  const r = computeHydraulicJump({ b_ft: 10, q_cfs: 200, y1_ft: 1 });
  assert.ok(r.fr1 > 2.5 && r.fr1 < 4.5, "Fr1 ~3.5");
  assert.ok(/oscillating/.test(r.jump_type), "2.5-4.5 oscillating");
});

test("Guards: subcritical upstream cannot jump; non-positive inputs", () => {
  assert.ok(computeHydraulicJump({ b_ft: 10, q_cfs: 50, y1_ft: 3 }).error, "subcritical upstream refused");
  assert.ok(computeHydraulicJump({ b_ft: 0, q_cfs: 200, y1_ft: 1 }).error, "zero width refused");
});
