// SAE J429 / ASTM bolt-strength tables: completeness.
//
// Two tables carry fastener strengths used to size preload and torque:
// _J429_GRADES (calc-cross.js) and BOLT_PROOF_LOADS_PSI (calc-construction.js).
// A mutation screen (docs/table-mutation-screen.md) found most of their values
// held by no test. Over-torquing to a wrong proof load yields or snaps a bolt,
// so an error here is a safety defect -- the construction table's diameter
// step-down was itself a 2026-09-19 bug fix.
//
// Values authored here from SAE J429 and ASTM A325/A490 (proof / yield /
// tensile strengths), not copied from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoltProofLoad } from "../../calc-cross.js";
import { computeBoltTorque } from "../../calc-construction.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// --- SAE J429 grades (calc-cross), proof/yield/tensile in psi ---
const J429 = {
  "2": { proof: 55000, yld: 57000, tensile: 74000 },
  "5": { proof: 85000, yld: 92000, tensile: 120000 },
  "8": { proof: 120000, yld: 130000, tensile: 150000 },
};

test("SAE J429: computeBoltProofLoad pins every grade's proof/yield/tensile stress", () => {
  for (const [grade, s] of Object.entries(J429)) {
    const r = computeBoltProofLoad({ nominal_diameter_in: 0.5, threads_per_inch: 13, grade });
    const At = r.at_in2; // tensile stress area the fn computed
    assert.ok(near(r.proof_load_lb, s.proof * At), `grade ${grade} proof`);
    assert.ok(near(r.yield_load_lb, s.yld * At), `grade ${grade} yield`);
    assert.ok(near(r.tensile_load_lb, s.tensile * At), `grade ${grade} tensile`);
  }
});

// --- BOLT_PROOF_LOADS_PSI (calc-construction) via computeBoltTorque ---
// F_lb = proofPsi(grade, d) * At(d) * preload_fraction. With preload 1, F == proofPsi*At.
// At authored from ASME B1.1 UNC tensile stress areas (as the tile carries them).
const AT = { 0.5: 0.1419, 0.875: 0.4620, 1.25: 0.9690 };
// Expected proof stress by grade and diameter (J429/ASTM, incl. the step-downs).
const PROOF_CASES = [
  ["SAE_2", 0.5, 55000], ["SAE_2", 0.875, 33000], // Grade 2 steps to 33 ksi above 3/4 in
  ["SAE_5", 0.5, 85000], ["SAE_5", 1.25, 74000],   // Grade 5 steps to 74 ksi above 1 in
  ["SAE_8", 0.5, 120000],
  ["ASTM_A325", 0.5, 85000], ["ASTM_A325", 1.25, 74000],
  ["ASTM_A490", 0.5, 120000],
  // A307 is a low-carbon bolt with no J429/ASTM proof load; 36 ksi is the tile's
  // conventional working stress. Pinned at the shipped value, not a standard.
  ["ASTM_A307", 0.5, 36000],
];

test("Bolt proof loads: computeBoltTorque pins every grade and the diameter step-downs", () => {
  for (const [grade, d, proofPsi] of PROOF_CASES) {
    const r = computeBoltTorque({ grade, diameter_in: d, lubrication: "dry", preload_fraction: 1 });
    assert.ok(!r.error, `${grade} @ ${d} in: ${r.error || "ok"}`);
    assert.ok(near(r.F_lb, proofPsi * AT[d], 1e-9), `${grade} @ ${d} in proof load (${r.F_lb} vs ${proofPsi * AT[d]})`);
  }
});

// --- ANSI/ASME B1.1 UNC tensile stress areas (calc-construction) ---
// computeBoltTorque multiplies the per-diameter tensile stress area into the
// preload (F = proofPsi * At * preload). The existing cases above exercise only
// three diameters, so the other nine areas were held by no test. Area values are
// authored here from the ASME B1.1 short form At = 0.7854*(D - 0.9743/n)^2 for
// unified-coarse threads, not read from the code. A wrong area mis-states the
// torque for every bolt of that size. SAE Grade 8 carries a flat 120 ksi proof
// stress with no diameter step-down, so F/120000 isolates the area at each size.
const UNC_TENSILE_AREA_IN2 = {
  0.25: 0.0318, 0.3125: 0.0524, 0.375: 0.0775, 0.4375: 0.1063, 0.5: 0.1419,
  0.5625: 0.1820, 0.625: 0.2260, 0.75: 0.3340, 0.875: 0.4620, 1: 0.6060,
  1.25: 0.9690, 1.5: 1.405,
};

test("ASME B1.1: computeBoltTorque pins every UNC tensile stress area", () => {
  for (const [d, At] of Object.entries(UNC_TENSILE_AREA_IN2)) {
    const r = computeBoltTorque({ grade: "SAE_8", diameter_in: Number(d), lubrication: "dry", preload_fraction: 1 });
    assert.ok(!r.error, `${d} in: ${r.error || "ok"}`);
    // SAE_8 proof stress is a flat 120 ksi, so F == 120000 * At(d).
    assert.ok(near(r.F_lb, 120000 * At, 1e-9), `${d} in tensile area (${r.F_lb / 120000} vs ${At})`);
  }
});
