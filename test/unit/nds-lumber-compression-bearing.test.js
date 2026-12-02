// NDS lumber compression and bearing design values: value-pin
// (calc-construction.js).
//
// Three exported NDS tables set the compression-perpendicular (F_c-perp, bearing),
// compression-parallel (F_c, columns) and minimum modulus (E_min, stability)
// design values by species. The mutation screen (docs/table-mutation-screen.md)
// found all three held by no test. They size header jack-stud bearing and deck
// posts, so each value is pinned to the NDS Supplement -- authored from the
// standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { LUMBER_FC_PERP_PSI, LUMBER_FC_PSI, LUMBER_EMIN_PSI, computeHeaderSizing } from "../../calc-construction.js";

// NDS Supplement, by species (psi).
const FC_PERP = { "DF-L": 625, "SPF": 425, "SYP": 565, "Hem-Fir": 405 };
const FC = { "DF-L": 1350, "SPF": 1150, "SYP": 1450, "Hem-Fir": 1300 };
const EMIN = { "DF-L": 580000, "SPF": 510000, "SYP": 510000, "Hem-Fir": 470000 };

test("NDS: compression-perpendicular (F_c-perp) bearing values match the Supplement", () => {
  for (const [sp, v] of Object.entries(FC_PERP)) assert.equal(LUMBER_FC_PERP_PSI[sp], v, `${sp} F_c-perp`);
});

test("NDS: compression-parallel (F_c) values match the Supplement", () => {
  for (const [sp, v] of Object.entries(FC)) assert.equal(LUMBER_FC_PSI[sp], v, `${sp} F_c`);
});

test("NDS: minimum modulus (E_min) values match the Supplement", () => {
  for (const [sp, v] of Object.entries(EMIN)) assert.equal(LUMBER_EMIN_PSI[sp], v, `${sp} E_min`);
});

test("NDS: compression parallel to grain far exceeds perpendicular for every species", () => {
  for (const sp of Object.keys(FC)) {
    assert.ok(LUMBER_FC_PSI[sp] > LUMBER_FC_PERP_PSI[sp], `${sp}: F_c > F_c-perp`);
  }
});

test("NDS: a higher F_c-perp species needs no more jack studs at the same reaction", () => {
  // Jack studs each end = ceil(reaction / (F_c-perp * 5.25 in^2)); the reaction
  // is set by span and load, not species, so a stiffer-in-bearing species (DF-L
  // 625) never needs more studs than a weaker one (Hem-Fir 405).
  const cfg = { header_span_ft: 4, tributary_width_ft: 12, floors_above: 1, ground_snow_psf: 40 };
  const dfl = computeHeaderSizing({ ...cfg, species_grade: "DF-L_No2" });
  const hf = computeHeaderSizing({ ...cfg, species_grade: "Hem-Fir_No2" });
  assert.ok(!dfl.error && !hf.error, dfl.error || hf.error);
  assert.equal(dfl.reaction_lb, hf.reaction_lb, "reaction is set by load/span, not species");
  // DF-L (F_c-perp 625) carries the reaction on one jack stud; Hem-Fir (405) needs two.
  assert.ok(dfl.jack_studs_each_end <= hf.jack_studs_each_end, "higher F_c-perp -> no more jack studs");
  assert.ok(dfl.jack_studs_each_end < hf.jack_studs_each_end, "and here strictly fewer, confirming F_c-perp drives the count");
});

test("NDS: every compression/modulus value sits in the physical softwood range", () => {
  for (const sp of Object.keys(FC_PERP)) {
    assert.ok(LUMBER_FC_PERP_PSI[sp] >= 300 && LUMBER_FC_PERP_PSI[sp] <= 800, `${sp} F_c-perp range`);
    assert.ok(LUMBER_FC_PSI[sp] >= 1000 && LUMBER_FC_PSI[sp] <= 1600, `${sp} F_c range`);
    assert.ok(LUMBER_EMIN_PSI[sp] >= 450000 && LUMBER_EMIN_PSI[sp] <= 600000, `${sp} E_min range`);
  }
});
