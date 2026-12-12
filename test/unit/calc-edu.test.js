// Unit tests for calc-edu.js (spec-v12 Group Y). The readability math
// is the exact published formula; the syllable counter is a deterministic vowel-cluster
// heuristic that admits ~5 percent edge-case variance against a
// dictionary count. Tests assert the formula directly and bound
// the syllable count within the known range.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  countSentences,
  countWords,
  countSyllablesInWord,
  countSyllables,
  computeStatistics,
  statisticsExample,
  computeQuadratic,
  quadraticExample,
  computeScientificNotation,
  scientificNotationExample,
  countSigFigs,
  roundToSigFigs,
  computeSigFigs,
  sigFigsExample,
  computeCodonTable,
  codonExample,
  computeBaseConvert,
  baseConvertExample,
  computeConfidenceInterval,
  confidenceIntervalExample,
  computeLinearSystem2x2,
  linearSystem2x2Example,
  computeAlternateReadability,
  alternateReadabilityExample,
  computePeriodicElement,
  periodicExample,
  EDU_RENDERERS,
} from "../../calc-edu.js";

test("countSentences: terminal punctuation only", () => {
  assert.equal(countSentences("Hello. World."), 2);
  assert.equal(countSentences("One. Two! Three?"), 3);
  assert.equal(countSentences("No terminator"), 1);
  assert.equal(countSentences(""), 0);
  assert.equal(countSentences("   "), 0);
});

test("countSentences: tolerates duplicate terminators", () => {
  // "Wait!! What?!" is counted as a single segmentation event per
  // terminator-run, yielding two sentences.
  assert.equal(countSentences("Wait!! What?!"), 2);
});

test("countWords: letters only, apostrophes preserved", () => {
  assert.equal(countWords("Hello, world."), 2);
  assert.equal(countWords("It's a test."), 3);
  assert.equal(countWords("3.14 is pi"), 2); // digits excluded
  assert.equal(countWords(""), 0);
});

test("countSyllablesInWord: vowel-cluster heuristic", () => {
  // Single-syllable: cat, dog, run.
  assert.equal(countSyllablesInWord("cat"), 1);
  assert.equal(countSyllablesInWord("dog"), 1);
  assert.equal(countSyllablesInWord("run"), 1);
  // Two-syllable: running (run-ning), happy (hap-py).
  assert.equal(countSyllablesInWord("running"), 2);
  assert.equal(countSyllablesInWord("happy"), 2);
  // Silent-e: rate -> 1, mate -> 1, mode -> 1.
  assert.equal(countSyllablesInWord("rate"), 1);
  assert.equal(countSyllablesInWord("mode"), 1);
  // -le after consonant keeps the e (table -> ta-ble = 2).
  assert.equal(countSyllablesInWord("table"), 2);
  // Floor at 1 even for short edge cases.
  assert.equal(countSyllablesInWord("a"), 1);
  assert.equal(countSyllablesInWord("I"), 1);
  // Empty / non-string is 0.
  assert.equal(countSyllablesInWord(""), 0);
  assert.equal(countSyllablesInWord(null), 0);
});

test("countSyllables: sums across words", () => {
  assert.equal(countSyllables("cat dog"), 2);
  assert.equal(countSyllables("running quickly"), 4); // run-ning quick-ly
});

// --- Y.5 Statistics quick-read ---

test("computeStatistics: Wikipedia worked example 2,4,4,4,5,5,7,9", () => {
  const r = computeStatistics(statisticsExample.inputs);
  assert.equal(r.count, 8);
  assert.equal(r.sum, 40);
  assert.equal(r.mean, 5);
  assert.equal(r.median, 4.5);
  assert.deepEqual(r.mode, [4]);
  assert.equal(r.min, 2);
  assert.equal(r.max, 9);
  assert.equal(r.range, 7);
  assert.ok(Math.abs(r.sd_sample - 2.138) < 0.005, "sample SD " + r.sd_sample);
  assert.ok(Math.abs(r.sd_population - 2.0) < 0.005, "population SD " + r.sd_population);
});

test("computeStatistics: empty input rejected", () => {
  const r = computeStatistics({ values: "" });
  assert.ok(r.error);
});

test("computeStatistics: tokenizer skips non-numeric, accepts whitespace + comma separators", () => {
  const r = computeStatistics({ values: "1, 2  3\tfoo 4" });
  assert.equal(r.count, 4);
  assert.equal(r.sum, 10);
});

test("computeStatistics: no mode when every value is unique", () => {
  const r = computeStatistics({ values: "1, 2, 3, 4, 5" });
  assert.deepEqual(r.mode, []);
});

test("computeStatistics: even-length median is midpoint of the two middle sorted values", () => {
  const r = computeStatistics({ values: "1, 3, 5, 8" });
  assert.equal(r.median, 4);
});

test("computeStatistics: sample SD is undefined for n=1 and returns null (no Bessel correction available)", () => {
  const r = computeStatistics({ values: "42" });
  assert.equal(r.count, 1);
  assert.equal(r.sd_sample, null);
  assert.equal(r.sd_population, 0);
});

// --- Y.7 Quadratic formula ---

test("computeQuadratic: real distinct roots for x^2 - 3x + 2 = 0", () => {
  const r = computeQuadratic(quadraticExample.inputs);
  assert.equal(r.kind, "real-distinct");
  assert.equal(r.discriminant, 1);
  assert.deepEqual(r.roots.sort((a, b) => a - b), [1, 2]);
  assert.equal(r.vertex_x, 1.5);
  assert.equal(r.vertex_y, -0.25);
});

test("computeQuadratic: real double root when discriminant is zero", () => {
  // x^2 - 2x + 1 = 0 -> (x-1)^2 -> x = 1 (double)
  const r = computeQuadratic({ a: 1, b: -2, c: 1 });
  assert.equal(r.kind, "real-double");
  assert.equal(r.discriminant, 0);
  assert.deepEqual(r.roots, [1]);
});

test("computeQuadratic: complex conjugate pair when discriminant is negative", () => {
  // x^2 + 1 = 0 -> x = +-i
  const r = computeQuadratic({ a: 1, b: 0, c: 1 });
  assert.equal(r.kind, "complex");
  assert.equal(r.discriminant, -4);
  assert.equal(r.roots.length, 2);
  // Real parts are zero (allow +-0 since JS distinguishes them).
  for (const z of r.roots) assert.ok(Math.abs(z.real) < 1e-9, "real part " + z.real);
  assert.ok(Math.abs(Math.abs(r.roots[0].imag) - 1) < 1e-9);
  assert.ok(Math.abs(Math.abs(r.roots[1].imag) - 1) < 1e-9);
  // The two roots are complex conjugates.
  assert.ok(r.roots[0].imag === -r.roots[1].imag);
});

test("computeQuadratic: a=0 degenerates to linear; b=c=0 reports infinite/none", () => {
  const lin = computeQuadratic({ a: 0, b: 2, c: -4 });
  assert.equal(lin.kind, "linear");
  assert.deepEqual(lin.roots, [2]);
  const inf = computeQuadratic({ a: 0, b: 0, c: 0 });
  assert.equal(inf.kind, "infinite");
  const none = computeQuadratic({ a: 0, b: 0, c: 1 });
  assert.equal(none.kind, "none");
});

test("computeQuadratic: non-numeric input rejected", () => {
  const r = computeQuadratic({ a: "bad", b: 0, c: 0 });
  assert.ok(r.error);
});

// --- Y.10 Scientific notation ---

test("computeScientificNotation: 0.00347 -> 3.47e-3 with 3 sig figs", () => {
  const r = computeScientificNotation(scientificNotationExample.inputs);
  assert.ok(Math.abs(r.mantissa - 3.47) < 1e-9);
  assert.equal(r.exponent, -3);
  assert.equal(r.sig_figs, 3);
});

test("computeScientificNotation: round-trip preserves the value", () => {
  for (const v of ["12345", "0.0001", "1.5e10", "-42.7", "1"]) {
    const r = computeScientificNotation({ value: v });
    const reconstructed = r.mantissa * Math.pow(10, r.exponent);
    assert.ok(Math.abs(reconstructed - Number(v)) / Math.abs(Number(v) || 1) < 1e-9, v);
  }
});

test("computeScientificNotation: zero handled specially", () => {
  const r = computeScientificNotation({ value: "0" });
  assert.equal(r.mantissa, 0);
  assert.equal(r.exponent, 0);
  assert.equal(r.sig_figs, 1);
});

test("computeScientificNotation: leading zeros are not significant; trailing zeros after a decimal are", () => {
  const r1 = computeScientificNotation({ value: "0.00100" });
  assert.equal(r1.sig_figs, 3);
  const r2 = computeScientificNotation({ value: "1.500" });
  assert.equal(r2.sig_figs, 4);
});

test("computeScientificNotation: agrees with countSigFigs on trailing integer zeros and prints to that precision", () => {
  assert.equal(computeScientificNotation({ value: "100" }).sig_figs, 1);
  assert.equal(computeScientificNotation({ value: "1200" }).sig_figs, 2);
  assert.equal(computeScientificNotation({ value: "100." }).sig_figs, 3);
  assert.match(computeScientificNotation({ value: "0.00347" }).rendered, /^3\.47 \* 10\^-3$/);
});

test("computeScientificNotation: non-finite input rejected", () => {
  const r = computeScientificNotation({ value: "not a number" });
  assert.ok(r.error);
});

// --- Y.9 Significant figures ---

test("countSigFigs: leading zeros not significant; trailing zeros after decimal are", () => {
  assert.equal(countSigFigs("0.00347"), 3);
  assert.equal(countSigFigs("3.47"), 3);
  assert.equal(countSigFigs("0.00100"), 3);
  assert.equal(countSigFigs("1.500"), 4);
  assert.equal(countSigFigs("1500"), 2);  // trailing-zero-in-integer ambiguity: not counted
  assert.equal(countSigFigs("12345"), 5);
  assert.equal(countSigFigs("0"), 1);
});

test("countSigFigs: scientific notation uses the mantissa digits", () => {
  assert.equal(countSigFigs("3.47e-3"), 3);
  assert.equal(countSigFigs("1.500e3"), 4);
});

test("roundToSigFigs: standard cases", () => {
  assert.equal(roundToSigFigs(0.00347, 2), 0.0035);
  assert.equal(roundToSigFigs(12345, 3), 12300);
  assert.equal(roundToSigFigs(1.4999, 2), 1.5);
  assert.equal(roundToSigFigs(0, 3), 0);
});

test("computeSigFigs: worked example 0.00347 -> 3 sig figs, rounded to 2 = 0.0035", () => {
  const r = computeSigFigs(sigFigsExample.inputs);
  assert.equal(r.input_sig_figs, 3);
  assert.ok(Math.abs(r.rounded_value - 0.0035) < 1e-9);
});

test("computeSigFigs: no target sig figs returns null rounded_value (count only)", () => {
  const r = computeSigFigs({ value: "1.500" });
  assert.equal(r.input_sig_figs, 4);
  assert.equal(r.rounded_value, null);
});

test("computeSigFigs: invalid input or out-of-range target rejected", () => {
  assert.ok(computeSigFigs({ value: "" }).error);
  assert.ok(computeSigFigs({ value: "not a number" }).error);
  assert.ok(computeSigFigs({ value: "100", target_sig_figs: 0 }).error);
  assert.ok(computeSigFigs({ value: "100", target_sig_figs: 20 }).error);
});

// --- Y.11 Codon table ---

test("computeCodonTable: AUGGCCUAA -> Met/START, Ala, STOP", () => {
  const r = computeCodonTable(codonExample.inputs);
  assert.equal(r.amino_acid_sequence.length, 3);
  assert.match(r.amino_acid_sequence[0].amino_acid, /Met|START/);
  assert.match(r.amino_acid_sequence[1].amino_acid, /Ala/);
  assert.equal(r.amino_acid_sequence[2].amino_acid, "STOP");
});

test("computeCodonTable: DNA input is translated T->U before lookup", () => {
  const r = computeCodonTable({ sequence: "ATGGCCTAA", sequence_type: "dna" });
  assert.equal(r.rna_sequence, "AUGGCCUAA");
  assert.equal(r.amino_acid_sequence.length, 3);
});

test("computeCodonTable: trailing 1-2 partial-codon bases ignored", () => {
  const r = computeCodonTable({ sequence: "AUGGC", sequence_type: "rna" });
  assert.equal(r.amino_acid_sequence.length, 1);  // only AUG translates; GC dropped
});

test("computeCodonTable: invalid character rejected", () => {
  assert.ok(computeCodonTable({ sequence: "AUGZ", sequence_type: "rna" }).error);
});

test("computeCodonTable: empty input returns full reference table", () => {
  const r = computeCodonTable({ sequence: "", sequence_type: "rna" });
  assert.equal(r.amino_acid_sequence.length, 0);
  assert.ok(r.full_table && Object.keys(r.full_table).length === 64);
});

// --- Y.15 Base converter ---

test("computeBaseConvert: hex FF -> binary 11111111 (= decimal 255)", () => {
  const r = computeBaseConvert(baseConvertExample.inputs);
  assert.equal(r.decimal_value, 255);
  assert.equal(r.converted, "11111111");
});

test("computeBaseConvert: round-trip preserves the value across base pairs", () => {
  // 12345 in base 10 -> base 7 -> base 10 round-trip.
  const r1 = computeBaseConvert({ value: "12345", from_base: 10, to_base: 7 });
  const r2 = computeBaseConvert({ value: r1.converted, from_base: 7, to_base: 10 });
  assert.equal(r2.decimal_value, 12345);
});

test("computeBaseConvert: shows binary / octal / hex side cross-checks", () => {
  const r = computeBaseConvert({ value: "255", from_base: 10, to_base: 16 });
  assert.equal(r.binary, "11111111");
  assert.equal(r.octal, "377");
  assert.equal(r.hex, "FF");
});

test("computeBaseConvert: invalid digit-for-base / out-of-range base rejected", () => {
  assert.ok(computeBaseConvert({ value: "FF", from_base: 10, to_base: 2 }).error);
  assert.ok(computeBaseConvert({ value: "12", from_base: 1, to_base: 10 }).error);
  assert.ok(computeBaseConvert({ value: "12", from_base: 10, to_base: 40 }).error);
});

// --- Y.4 GPA calculator ---

// --- Y.6 Confidence interval ---

test("computeConfidenceInterval: 95% Wald proportion worked example phat=0.6 n=100 -> [0.504, 0.696]", () => {
  const r = computeConfidenceInterval(confidenceIntervalExample.inputs);
  assert.equal(r.z_critical, 1.96);
  assert.ok(Math.abs(r.standard_error - 0.04899) < 1e-4);
  assert.ok(Math.abs(r.margin_of_error - 0.0960) < 5e-4);
  assert.ok(Math.abs(r.lower_bound - 0.5040) < 5e-4);
  assert.ok(Math.abs(r.upper_bound - 0.6960) < 5e-4);
  assert.equal(r.flag, null);
});

test("computeConfidenceInterval: small-n proportion flagged for Wilson / Clopper-Pearson", () => {
  const r = computeConfidenceInterval({ mode: "proportion", n: 20, proportion: 0.2, confidence_pct: 95 });
  assert.ok(r.flag);
  assert.match(r.flag, /Wilson|Clopper/);
});

test("computeConfidenceInterval: proportion bounds clipped to [0, 1]", () => {
  const r = computeConfidenceInterval({ mode: "proportion", n: 30, proportion: 0.98, confidence_pct: 99 });
  assert.ok(r.upper_bound <= 1);
  assert.ok(r.lower_bound >= 0);
});

test("computeConfidenceInterval: mean mode z-interval", () => {
  // xbar 100, sd 15, n 36, 95% -> SE = 15/6 = 2.5; MOE = 4.9; CI [95.1, 104.9].
  const r = computeConfidenceInterval({ mode: "mean", n: 36, mean: 100, sd: 15, confidence_pct: 95 });
  assert.ok(Math.abs(r.margin_of_error - 4.9) < 0.05);
  assert.ok(Math.abs(r.lower_bound - 95.1) < 0.05);
  assert.ok(Math.abs(r.upper_bound - 104.9) < 0.05);
  assert.equal(r.flag, null);
});

test("computeConfidenceInterval: small-n mean flagged for t-interval", () => {
  const r = computeConfidenceInterval({ mode: "mean", n: 10, mean: 50, sd: 5, confidence_pct: 95 });
  assert.ok(r.flag);
  assert.match(r.flag, /t-interval/);
});

test("computeConfidenceInterval: invalid inputs rejected", () => {
  assert.ok(computeConfidenceInterval({ mode: "proportion", n: 0, proportion: 0.5, confidence_pct: 95 }).error);
  assert.ok(computeConfidenceInterval({ mode: "proportion", n: 100, proportion: 1.2, confidence_pct: 95 }).error);
  assert.ok(computeConfidenceInterval({ mode: "proportion", n: 100, proportion: 0.5, confidence_pct: 92 }).error);
  assert.ok(computeConfidenceInterval({ mode: "bogus", n: 100, proportion: 0.5, confidence_pct: 95 }).error);
});

// --- Y.8 System of two linear equations ---

test("computeLinearSystem2x2: worked example 2x+3y=8, x-y=1 -> (2.2, 1.2), det -5", () => {
  const r = computeLinearSystem2x2(linearSystem2x2Example.inputs);
  assert.equal(r.kind, "unique");
  assert.ok(Math.abs(r.x - 2.2) < 1e-9, "x " + r.x);
  assert.ok(Math.abs(r.y - 1.2) < 1e-9, "y " + r.y);
  assert.equal(r.determinant, -5);
});

test("computeLinearSystem2x2: identity 1*x + 0*y = 5; 0*x + 1*y = 7 -> (5, 7)", () => {
  const r = computeLinearSystem2x2({ a1: 1, b1: 0, c1: 5, a2: 0, b2: 1, c2: 7 });
  assert.equal(r.kind, "unique");
  assert.equal(r.x, 5);
  assert.equal(r.y, 7);
});

test("computeLinearSystem2x2: parallel inconsistent lines -> no solution", () => {
  // 2x + 4y = 8; x + 2y = 5. det = 4 - 4 = 0; constants not proportional (8/5 != 1).
  const r = computeLinearSystem2x2({ a1: 2, b1: 4, c1: 8, a2: 1, b2: 2, c2: 5 });
  assert.equal(r.kind, "none");
});

test("computeLinearSystem2x2: same line twice -> infinite solutions", () => {
  // 2x + 4y = 8; x + 2y = 4 (the second equation is the first divided by 2).
  const r = computeLinearSystem2x2({ a1: 2, b1: 4, c1: 8, a2: 1, b2: 2, c2: 4 });
  assert.equal(r.kind, "infinite");
});

test("computeLinearSystem2x2: degenerate / non-numeric rows rejected", () => {
  assert.ok(computeLinearSystem2x2({ a1: 0, b1: 0, c1: 1, a2: 1, b2: 1, c2: 2 }).error);
  assert.ok(computeLinearSystem2x2({ a1: "abc", b1: 1, c1: 2, a2: 3, b2: 4, c2: 5 }).error);
});

test("all eight Group Y renderers exposed in EDU_RENDERERS", () => {
  for (const key of [
    "statistics-quickread", "quadratic-formula",
    "scientific-notation", "significant-figures", "codon-table",
    "base-converter",
    "confidence-interval", "linear-system-2x2",
  ]) {
    assert.ok(typeof EDU_RENDERERS[key] === "function", key + " must be registered");
  }
});

// --- Y.3 Lexile band by grade ---

// --- Y.13 Standards-based grade ---

// --- Y.14 Bell curve / z-score ---

// --- Y.2 Alternate readability ---

test("computeAlternateReadability: sample paragraph -> 7 sentences, all four formulas finite", () => {
  const r = computeAlternateReadability(alternateReadabilityExample.inputs);
  assert.equal(r.sentences, 7);
  assert.ok(Number.isFinite(r.smog));
  assert.ok(Number.isFinite(r.coleman_liau));
  assert.ok(Number.isFinite(r.gunning_fog));
  assert.ok(Number.isFinite(r.ari));
});

test("computeAlternateReadability: zero-sentence / zero-word input returns null scores with note", () => {
  const r = computeAlternateReadability({ text: "" });
  assert.equal(r.smog, null);
  assert.equal(r.reliable, false);
  assert.match(r.note, /Need at least one/);
});

test("computeAlternateReadability: SMOG hand-verified on synthetic 30-sentence / 90-polysyllable input", () => {
  // 30 sentences each with 3 polysyllabic words (Establishment, provides, transparency
  // are all 3+ syllables under the deterministic counter). Total polysyllables = 90.
  // SMOG = 1.043 * sqrt(90 * (30/30)) + 3.1291 = 1.043 * sqrt(90) + 3.1291
  //      = 1.043 * 9.4868 + 3.1291 = 13.024.
  const sentence = "Establishment provides transparency. ";
  const text = sentence.repeat(30);
  const r = computeAlternateReadability({ text });
  assert.equal(r.sentences, 30);
  assert.equal(r.polysyllables, 90);
  assert.ok(Math.abs(r.smog - 13.024) < 0.05);
});

test("computeAlternateReadability: complex text scores higher than simple text", () => {
  const simple = computeAlternateReadability({ text: "The cat sat. The dog ran. The bird flew. The fish swam. The fox hid. The cow walked. The mouse hid in the box." });
  const complex = computeAlternateReadability({ text: "The juxtaposition demonstrates extraordinary linguistic complexity. Philosophical considerations necessitate methodical investigation. Furthermore, articulate paragraphs containing polysyllabic vocabulary illustrate intellectualism." });
  assert.ok(complex.smog > simple.smog);
  assert.ok(complex.gunning_fog > simple.gunning_fog);
});

test("computeAlternateReadability: non-string input rejected", () => {
  assert.ok(computeAlternateReadability({ text: null }).error);
});

// --- Y.12 Periodic element ---

test("computePeriodicElement: Fe -> Z=26, EN 1.83, [Ar] 3d6 4s2, +2/+3", () => {
  const r = computePeriodicElement(periodicExample.inputs);
  assert.equal(r.atomic_number, 26);
  assert.equal(r.symbol, "Fe");
  assert.equal(r.name, "Iron");
  assert.ok(Math.abs(r.electronegativity_pauling - 1.83) < 0.001);
  assert.match(r.electron_configuration, /3d6 4s2/);
  assert.deepEqual(r.oxidation_states, [2, 3]);
});

test("computePeriodicElement: lookup by atomic number returns same result as by symbol", () => {
  const byZ = computePeriodicElement({ query: "8" });
  const bySym = computePeriodicElement({ query: "O" });
  const byName = computePeriodicElement({ query: "oxygen" });
  assert.equal(byZ.symbol, "O");
  assert.equal(bySym.atomic_number, 8);
  assert.equal(byName.atomic_number, 8);
});

test("computePeriodicElement: noble gas Ne returns null electronegativity (not defined)", () => {
  const r = computePeriodicElement({ query: "Ne" });
  assert.equal(r.electronegativity_pauling, null);
  assert.equal(r.group, 18);
});

test("computePeriodicElement: out-of-set atomic number rejected with explicit note", () => {
  assert.match(computePeriodicElement({ query: "92" }).error, /outside the bundled set/);
});

test("computePeriodicElement: empty / nonsense input rejected", () => {
  assert.ok(computePeriodicElement({ query: "" }).error);
  assert.ok(computePeriodicElement({ query: "Unobtainium" }).error);
});

test("all fifteen Group Y renderers exposed in EDU_RENDERERS after Y.2 / Y.12", () => {
  for (const key of ["alternate-readability", "periodic-element"]) {
    assert.ok(typeof EDU_RENDERERS[key] === "function", key + " must be registered");
  }
});

test("number text: thousands separators and written-out powers of ten read as numbers (scientific notation, sig figs)", async () => {
  // Until 2026-12-08 both tiles refused "1,200" and "1.2 x 10^3" -- the latter
  // being the scientific-notation tile's own printed form.
  const { computeScientificNotation, computeSigFigs } = await import("../../calc-edu.js");
  for (const v of ["1,200", "1.2 x 10^3", "1.2 X 10^3", "1.2×10^3", "1.2 * 10^3", "1.2·10^3", "1.2 x 10^+3"]) {
    const r = computeScientificNotation({ value: v });
    assert.equal(r.value, 1200, v);
    assert.equal(r.exponent, 3, v);
  }
  assert.equal(computeScientificNotation({ value: "-4.5 x 10^-4" }).value, -0.00045);
  assert.equal(computeScientificNotation({ value: "1,234,567.5" }).value, 1234567.5);
  // Sig figs follow the digits typed: "1,200" is 1200 (2 figures), "1.20 x 10^3" keeps 3.
  assert.equal(computeSigFigs({ value: "1,200" }).input_sig_figs, 2);
  assert.equal(computeSigFigs({ value: "1.20 x 10^3" }).input_sig_figs, 3);
  assert.equal(computeSigFigs({ value: "1.20 x 10^3" }).input_value, 1200);
  // A comma that is not a thousands grouping is still refused, and so is hex.
  for (const bad of ["1,20", "12,00,000", "1.2 x 10", "x 10^3", "0x1F", "1.2 x 10^3.5"]) {
    assert.ok("error" in computeScientificNotation({ value: bad }), bad);
  }
  assert.ok("error" in computeSigFigs({ value: "1,20" }));
});

test("base converter: a 0x / 0b / 0o prefix that matches the source base is read, not refused", async () => {
  const { computeBaseConvert } = await import("../../calc-edu.js");
  assert.equal(computeBaseConvert({ value: "0xFF", from_base: 16, to_base: 10 }).converted, "255");
  assert.equal(computeBaseConvert({ value: "0XFF", from_base: 16, to_base: 2 }).converted, "11111111");
  assert.equal(computeBaseConvert({ value: "0b1010", from_base: 2, to_base: 10 }).converted, "10");
  assert.equal(computeBaseConvert({ value: "-0o17", from_base: 8, to_base: 10 }).converted, "-15");
  // A prefix for another base is still a bad digit: 0x in base 2 is not stripped.
  assert.ok("error" in computeBaseConvert({ value: "0x101", from_base: 2, to_base: 10 }));
  // In base 16, 0b1 is the hex number 0B1 (177), not a binary prefix.
  assert.equal(computeBaseConvert({ value: "0b1", from_base: 16, to_base: 10 }).converted, "177");
});
