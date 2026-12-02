// NDS reference design values for dimension lumber: value-pin (calc-construction.js).
//
// LUMBER_SPECIES_GRADES holds the bending design value (F_b) and modulus of
// elasticity (E) for each stocked species/grade, from the NDS Supplement
// (Design Values for Wood Construction). The mutation screen
// (docs/table-mutation-screen.md) found these held by no test. F_b and E drive
// every allowable span, so each value is pinned to the NDS, authored from the
// standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { LUMBER_SPECIES_GRADES, computeLumberSpan } from "../../calc-construction.js";

// NDS Supplement reference design values (psi). F_b is the 2x4 value for Southern
// Pine (tabulated per width); E is the No.2 (not No.2 Dense) row.
const NDS = {
  "DF-L_No2":    { F_b_psi: 900, E_psi: 1600000 },
  "DF-L_No1":    { F_b_psi: 1000, E_psi: 1700000 },
  "SPF_No2":     { F_b_psi: 875, E_psi: 1400000 },
  "SYP_No2":     { F_b_psi: 1100, E_psi: 1400000 },
  "Hem-Fir_No2": { F_b_psi: 850, E_psi: 1300000 },
};

test("NDS: each species/grade's F_b and E match the Supplement reference design values", () => {
  for (const [key, { F_b_psi, E_psi }] of Object.entries(NDS)) {
    assert.ok(LUMBER_SPECIES_GRADES[key], `${key} present`);
    assert.equal(LUMBER_SPECIES_GRADES[key].F_b_psi, F_b_psi, `${key} F_b`);
    assert.equal(LUMBER_SPECIES_GRADES[key].E_psi, E_psi, `${key} E`);
  }
});

test("NDS: computeLumberSpan reports the species F_b and E back from the table", () => {
  for (const [key, { F_b_psi, E_psi }] of Object.entries(NDS)) {
    const r = computeLumberSpan({ species_grade: key, nominal_size: "2x8", total_load_psf: 40 });
    assert.ok(!r.error, `${key}: ${r.error || "ok"}`);
    assert.equal(r.F_b_psi, F_b_psi, `${key} F_b in output`);
    assert.equal(r.E_psi, E_psi, `${key} E in output`);
  }
});

test("NDS: the published grade relationships hold (No.1 stiffer/stronger than No.2 DF-L)", () => {
  assert.ok(LUMBER_SPECIES_GRADES["DF-L_No1"].F_b_psi > LUMBER_SPECIES_GRADES["DF-L_No2"].F_b_psi, "DF-L No.1 F_b > No.2");
  assert.ok(LUMBER_SPECIES_GRADES["DF-L_No1"].E_psi > LUMBER_SPECIES_GRADES["DF-L_No2"].E_psi, "DF-L No.1 E > No.2");
  // Every value sits in the physical range for visually-graded softwood dimension lumber.
  for (const [key, v] of Object.entries(LUMBER_SPECIES_GRADES)) {
    assert.ok(v.F_b_psi >= 800 && v.F_b_psi <= 1200, `${key} F_b in range`);
    assert.ok(v.E_psi >= 1300000 && v.E_psi <= 1700000, `${key} E in range`);
  }
});

test("NDS: an unknown species/grade is refused", () => {
  assert.ok(computeLumberSpan({ species_grade: "Balsa_SelectStruct", nominal_size: "2x8", total_load_psf: 40 }).error);
});
