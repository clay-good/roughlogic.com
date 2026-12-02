// Coating coverage and DFT (AMPP/SSPC practice): value-pin (calc-construction.js).
//
// computeCoatingCoverageDft is the coating-coverage identity: theoretical coverage
// = 1604 * volume-solids fraction / DFT (ft^2/gal), practical = theoretical * (1 -
// loss), gallons = area / practical, and the wet-film thickness WFT = DFT / solids
// fraction. Thinning dilutes the solids (reduced solids = solids / (1 + reduction)),
// raising the WFT target, and a wet reading dries to reading * reduced-solids. Only
// the generic bounds sweeps drove it; no test pinned the values. The 1604 constant
// (231 in^3/gal / 0.144 in^3 per ft^2-mil) and the relations are authored, not read.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoatingCoverageDft } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { vol_solids_pct: 45, dft_mils: 2.0, area_ft2: 1000, loss_pct: 35 };

test("45% solids at 2 mil DFT: 360.9 theoretical, 234.6 practical, 4.44 mil WFT", () => {
  const r = computeCoatingCoverageDft(EX);
  assert.ok(near(r.theoretical_cov_ft2_gal, 1604 * 0.45 / 2.0), "theoretical = 1604 * solids / DFT");
  assert.ok(Math.abs(r.theoretical_cov_ft2_gal - 360.9) < 0.1, `~360.9 ft2/gal, got ${r.theoretical_cov_ft2_gal}`);
  assert.ok(near(r.practical_cov_ft2_gal, r.theoretical_cov_ft2_gal * (1 - 0.35)), "practical = theoretical * (1 - loss)");
  assert.ok(near(r.gallons, 1000 / r.practical_cov_ft2_gal), "gallons = area / practical coverage");
  assert.ok(near(r.wft_mils, 2.0 / 0.45), "WFT = DFT / solids fraction = 4.444 mils");
});

test("WFT is self-consistent: WFT * solids fraction = DFT", () => {
  const r = computeCoatingCoverageDft(EX);
  assert.ok(near(r.wft_mils * 0.45, 2.0), "a 4.444 mil wet film at 45% solids dries to the 2.0 mil DFT");
});

test("The 1604 anchor: 100% solids at 1 mil covers 1604 ft^2/gal", () => {
  const r = computeCoatingCoverageDft({ vol_solids_pct: 100, dft_mils: 1.0, area_ft2: 1000, loss_pct: 0 });
  assert.ok(near(r.theoretical_cov_ft2_gal, 1604), "1 gal spread 1 mil thick at 100% solids = 1604 ft^2");
  assert.ok(near(r.practical_cov_ft2_gal, 1604), "no loss -> practical = theoretical");
});

test("Thinning 25% takes 45% solids to 36% and raises the WFT to 5.56 mils", () => {
  // the note's own anchor: a 2.0 mil dry build's wet target rises 4.44 -> 5.56
  const r = computeCoatingCoverageDft({ ...EX, reduction_pct: 25 });
  assert.ok(near(r.reduced_solids_pct, 45 / 1.25), "reduced solids = 45 / 1.25 = 36%");
  assert.ok(near(r.reduced_wft_mils, 2.0 / 0.36), "reduced WFT = DFT / reduced solids = 5.556 mils");
  assert.ok(Math.abs(r.reduced_wft_mils - 5.556) < 0.01, `~5.56 mils, got ${r.reduced_wft_mils}`);
  assert.ok(r.has_reduction, "reduction flag set");
});

test("A wet-film reading dries to reading * reduced-solids, with the shortfall reported", () => {
  // 5.0 mils wet at 36% reduced solids -> 1.8 mil dry, 10% under the 2.0 target
  const r = computeCoatingCoverageDft({ ...EX, reduction_pct: 25, wet_reading_mils: 5.0 });
  assert.ok(near(r.wet_reading_dft_mils, 5.0 * 0.36), "dry build = 5.0 * 0.36 = 1.8 mils");
  assert.ok(near(r.wet_reading_shortfall_pct, (1 - 1.8 / 2.0) * 100), "10% under target");
  // round-trip: gauging to the reduced WFT lands exactly on the DFT
  const onTarget = computeCoatingCoverageDft({ ...EX, reduction_pct: 25, wet_reading_mils: r.reduced_wft_mils });
  assert.ok(near(onTarget.wet_reading_dft_mils, 2.0), "a wet reading at the reduced WFT dries to the DFT");
  assert.ok(Math.abs(onTarget.wet_reading_shortfall_pct) < 1e-9, "zero shortfall on target");
});

test("Out-of-range solids, loss, and non-positive DFT/area are refused", () => {
  assert.ok(computeCoatingCoverageDft({ ...EX, vol_solids_pct: 0 }).error, "0% solids refused");
  assert.ok(computeCoatingCoverageDft({ ...EX, vol_solids_pct: 120 }).error, "120% solids refused");
  assert.ok(computeCoatingCoverageDft({ ...EX, dft_mils: 0 }).error, "zero DFT refused");
  assert.ok(computeCoatingCoverageDft({ ...EX, loss_pct: 100 }).error, "100% loss refused");
});
