// Atterberg indices + USCS fine-grained classification: value-pin (calc-soilproperties.js).
//
// computeAtterbergIndices returns the plasticity index PI = LL - PL, the USCS
// A-line PI = 0.73*(LL - 20), the liquidity index LI = (w - PL)/PI, and the
// fine-grained USCS group (CL/CH/ML/MH/CL-ML) from the A-line and the LL = 50
// low/high split (ASTM D2487). Only the generic bounds sweeps drove it; no test
// pinned the formulas or the group boundaries. A misclassified soil misinforms a
// foundation decision, so each is pinned here, authored from ASTM D2487/D4318,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAtterbergIndices } from "../../calc-soilproperties.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("PI = LL - PL, the A-line is 0.73*(LL - 20), and LI = (w - PL)/PI", () => {
  const r = computeAtterbergIndices({ ll: 45, pl: 22, w_pct: 30 });
  assert.ok(near(r.pi, 45 - 22), "PI = 23");
  assert.ok(near(r.aline, 0.73 * (45 - 20)), "A-line = 0.73*25 = 18.25");
  assert.equal(r.above_a, r.pi >= r.aline, "above-A flag");
  assert.ok(near(r.li, (30 - 22) / (45 - 22)), "LI = (w - PL)/PI");
  // No water content -> no liquidity index.
  assert.equal(computeAtterbergIndices({ ll: 45, pl: 22 }).li, null, "LI null without w");
});

test("USCS group: the A-line and the LL = 50 split assign CL / CH / ML / MH", () => {
  // High plasticity (LL >= 50): above A-line = CH, below = MH.
  assert.equal(computeAtterbergIndices({ ll: 60, pl: 25 }).group, "CH (fat clay)", "PI 35 above A-line");
  assert.equal(computeAtterbergIndices({ ll: 60, pl: 45 }).group, "MH (elastic silt)", "PI 15 below A-line");
  // Low plasticity (LL < 50): above A-line with PI > 7 = CL, below the line = ML.
  assert.equal(computeAtterbergIndices({ ll: 40, pl: 20 }).group, "CL (lean clay)", "PI 20 above, >7");
  assert.equal(computeAtterbergIndices({ ll: 30, pl: 27 }).group, "ML (silt)", "PI 3 below A-line");
});

test("USCS: the dual CL-ML band is PI 4-7 on or above the A-line (the 2026-09 fix)", () => {
  // LL 23, PL 18 -> PI 5, A-line 0.73*3 = 2.19: above the line but PI in 4-7 -> CL-ML,
  // not CL (a PI-5 silty clay was mislabeled lean clay until this was fixed).
  assert.equal(computeAtterbergIndices({ ll: 23, pl: 18 }).group, "CL-ML (silty clay)", "PI 5 above line");
  // A PI below 4 is ML even above the A-line.
  assert.equal(computeAtterbergIndices({ ll: 22, pl: 19 }).group, "ML (silt)", "PI 3 above line but <4");
  // The CL/CL-ML split is exactly PI = 7: PI 8 above the line is CL, PI 7 is CL-ML.
  assert.equal(computeAtterbergIndices({ ll: 30, pl: 22 }).group, "CL (lean clay)", "PI 8 above line -> CL");
  assert.equal(computeAtterbergIndices({ ll: 29, pl: 22 }).group, "CL-ML (silty clay)", "PI 7 above line -> CL-ML");
});

test("A higher liquid limit raises the A-line threshold", () => {
  assert.ok(computeAtterbergIndices({ ll: 60, pl: 25 }).aline > computeAtterbergIndices({ ll: 40, pl: 25 }).aline, "A-line rises with LL");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeAtterbergIndices({ ll: 0, pl: 20 }).error, "LL <= 0");
  assert.ok(computeAtterbergIndices({ ll: 40, pl: 0 }).error, "PL <= 0");
  assert.ok(computeAtterbergIndices({ ll: 20, pl: 25 }).error, "PL >= LL is nonplastic");
  assert.ok(computeAtterbergIndices({ ll: 30, pl: 30 }).error, "LL == PL");
});
