// A260 nucleic-acid concentration factors: value hold (calc-labmolecular.js).
//
// NUCLEIC_ACID_FACTORS holds the empirical mass coefficient (ug/mL per A260=1,
// 1 cm path) used to turn an absorbance reading into a concentration. The
// mutation screen (docs/table-mutation-screen.md) found 2 of its 4 values held
// by no test. These are the universally published conversion factors:
//   dsDNA 50, ssRNA 40, ssDNA 33, oligonucleotide ~33 ug/mL per OD260.
// A wrong factor silently mis-reports every concentration from this tile.
//
// Expected values are authored from the standard spectrophotometry convention,
// not copied from the code. The table is internal, so each is driven through the
// public computeNucleicAcidA260, which returns the factor and the concentration
// (= A260 x factor x dilution).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNucleicAcidA260 } from "../../calc-labmolecular.js";

const EXPECTED = { dsDNA: 50, RNA: 40, ssDNA: 33, oligo: 33 };

test("A260 factors match the standard conversion coefficients", () => {
  for (const [na_type, factor] of Object.entries(EXPECTED)) {
    const r = computeNucleicAcidA260({ a260: 1, na_type, dilution_factor: 1 });
    assert.equal(r.factor, factor, `${na_type} factor`);
    // concentration = A260 x factor x dilution, so A260 = 1, dil = 1 returns the factor.
    assert.equal(r.concentration_ng_ul, factor, `${na_type} concentration at A260 = 1`);
  }
});

test("A260: dsDNA reads higher mass per OD than RNA, and RNA higher than ssDNA", () => {
  const f = (na_type) => computeNucleicAcidA260({ a260: 1, na_type, dilution_factor: 1 }).factor;
  assert.ok(f("dsDNA") > f("RNA"), "dsDNA factor should exceed RNA");
  assert.ok(f("RNA") > f("ssDNA"), "RNA factor should exceed ssDNA");
});

test("A260: concentration scales linearly with absorbance and dilution", () => {
  const base = computeNucleicAcidA260({ a260: 1, na_type: "dsDNA", dilution_factor: 1 }).concentration_ng_ul;
  const scaled = computeNucleicAcidA260({ a260: 2, na_type: "dsDNA", dilution_factor: 5 }).concentration_ng_ul;
  assert.equal(scaled, base * 2 * 5);
});
