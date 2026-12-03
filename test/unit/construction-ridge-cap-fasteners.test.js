// Ridge cap shingle and fastener takeoff: value-pin (calc-construction.js).
//
// computeRidgeCapFasteners counts cap bundles (ceil(cap_lf/per_bundle)), cap
// pieces by exposure (ceil(cap_lf*12/exposure_in)), two nails per cap piece,
// field nails (squares*shingles_per_sq*nails_per_shingle), and the total nail
// weight (ceil(total/nails_per_lb)). Only the generic sweeps drove it. The
// 12 in/ft, two-nails-per-cap, and the IRC 2-to-8 nails/shingle band are
// authored here from the roofing takeoff convention, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRidgeCapFasteners } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 ft ridge + 20 field squares matches the takeoff", () => {
  const r = computeRidgeCapFasteners({ ridge_lf: 40, hip_lf: 0, squares: 20, cap_lf_per_bundle: 20, cap_exposure_in: 5, shingles_per_sq: 64, nails_per_shingle: 4, nails_per_lb: 150 });
  assert.ok(near(r.cap_len_lf, 40), "cap length = ridge + hip");
  assert.equal(r.cap_bundles, 2, "ceil(40/20) = 2 cap bundles");
  assert.equal(r.field_nails, 20 * 64 * 4, "field nails = squares * shingles/sq * nails/shingle");
  assert.equal(r.field_nails, 5120, "5120 field nails");
  assert.equal(r.cap_pieces, 96, "ceil(40*12/5) = 96 cap pieces");
  assert.equal(r.cap_nails, 96 * 2, "two nails per cap piece");
  assert.equal(r.cap_nails, 192, "192 cap nails");
  assert.equal(r.total_nails, 5120 + 192, "total = field + cap");
  assert.equal(r.nail_lbs, 36, "ceil(5312/150) = 36 lb");
});

test("Ridge and hip add into the cap length", () => {
  const r = computeRidgeCapFasteners({ ridge_lf: 30, hip_lf: 25, squares: 0, cap_lf_per_bundle: 20, cap_exposure_in: 5 });
  assert.ok(near(r.cap_len_lf, 55), "30 + 25 = 55 lf of cap");
  assert.equal(r.cap_bundles, 3, "ceil(55/20) = 3 bundles");
});

test("Cap bundles divide the cap length by the per-bundle coverage", () => {
  // 42 lf at 20 lf/bundle = 2.1 -> 3 bundles (sensitive to the 20 lf divisor).
  const r = computeRidgeCapFasteners({ ridge_lf: 42, hip_lf: 0, squares: 0, cap_lf_per_bundle: 20, cap_exposure_in: 5 });
  assert.equal(r.cap_bundles, 3, "ceil(42/20) = 3 bundles");
  const bigger = computeRidgeCapFasteners({ ridge_lf: 42, hip_lf: 0, squares: 0, cap_lf_per_bundle: 25, cap_exposure_in: 5 });
  assert.equal(bigger.cap_bundles, 2, "ceil(42/25) = 2 bundles at a larger bundle");
});

test("Cap pieces use the exposure and the exact-fit epsilon", () => {
  // 50 ft * 12 / 6 in = exactly 100 pieces; the epsilon keeps it from becoming 101.
  const exact = computeRidgeCapFasteners({ ridge_lf: 50, hip_lf: 0, squares: 0, cap_exposure_in: 6 });
  assert.equal(exact.cap_pieces, 100, "exactly 100, not 101");
  // A tighter exposure packs more pieces.
  const tight = computeRidgeCapFasteners({ ridge_lf: 50, hip_lf: 0, squares: 0, cap_exposure_in: 5 });
  assert.equal(tight.cap_pieces, 120, "50*12/5 = 120 pieces");
});

test("Field nails scale with the nails-per-shingle choice (IRC vs high-wind)", () => {
  const four = computeRidgeCapFasteners({ ridge_lf: 0, hip_lf: 0, squares: 20, nails_per_shingle: 4 }).field_nails;
  const six = computeRidgeCapFasteners({ ridge_lf: 0, hip_lf: 0, squares: 20, nails_per_shingle: 6 }).field_nails;
  assert.ok(near(six / four, 6 / 4), "six nails per shingle is 1.5x the four-nail field");
});

test("Nail weight rounds up from the total at nails-per-pound", () => {
  const r = computeRidgeCapFasteners({ ridge_lf: 0, hip_lf: 0, squares: 10, cap_exposure_in: 5, shingles_per_sq: 64, nails_per_shingle: 4, nails_per_lb: 150 });
  // 10*64*4 = 2560 field nails, no cap; 2560/150 = 17.07 -> 18 lb.
  assert.equal(r.total_nails, 2560, "field only");
  assert.equal(r.nail_lbs, 18, "ceil(2560/150) = 18 lb");
});

test("Out-of-band nails-per-shingle and an empty order are refused", () => {
  assert.ok(computeRidgeCapFasteners({ ridge_lf: 40, squares: 20, nails_per_shingle: 1 }).error, "under 2 nails refused");
  assert.ok(computeRidgeCapFasteners({ ridge_lf: 40, squares: 20, nails_per_shingle: 9 }).error, "over 8 nails refused");
  assert.ok(computeRidgeCapFasteners({ ridge_lf: 0, hip_lf: 0, squares: 0 }).error, "nothing to order refused");
});
