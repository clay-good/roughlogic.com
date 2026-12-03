// Pavement striping paint quantity: value-pin (calc-construction.js).
//
// computeStripingPaintQuantity converts a stripe to area (length_ft*width_in/12),
// divides by the coverage (sf/gal) for paint gallons, and multiplies by the bead
// drop rate (lb/gal) for glass beads. Only the generic sweeps drove it. The
// width/12 in->ft conversion and the WYDOT 17.6 gal/mile-of-4in-line anchor are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStripingPaintQuantity } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("One mile of 4 in line at 100 sf/gal is 17.6 gal (WYDOT)", () => {
  const r = computeStripingPaintQuantity({ length_ft: 5280, width_in: 4, coverage_sf_per_gal: 100, bead_rate_lb_per_gal: 6 });
  assert.ok(near(r.stripe_sf, (5280 * 4) / 12), "area = length * width / 12");
  assert.ok(near(r.stripe_sf, 1760), "a mile of 4 in line = 1760 sq ft");
  assert.ok(near(r.paint_gal, 1760 / 100), "paint = area / coverage");
  assert.ok(near(r.paint_gal, 17.6), "17.6 gal per mile at 16 mil (WYDOT)");
  assert.ok(near(r.beads_lb, 17.6 * 6), "beads = gallons * drop rate");
  assert.ok(near(r.beads_lb, 105.6), "105.6 lb of glass beads");
});

test("The width is converted in to ft by /12", () => {
  // 12 ft of a 12 in wide line = exactly 12 sq ft.
  const r = computeStripingPaintQuantity({ length_ft: 12, width_in: 12, coverage_sf_per_gal: 100, bead_rate_lb_per_gal: 6 });
  assert.ok(near(r.stripe_sf, 12), "12 ft * 12 in / 12 = 12 sq ft");
});

test("Paint and beads scale linearly with length and width", () => {
  const base = computeStripingPaintQuantity({ length_ft: 5280, width_in: 4, coverage_sf_per_gal: 100, bead_rate_lb_per_gal: 6 });
  const dblLen = computeStripingPaintQuantity({ length_ft: 10560, width_in: 4, coverage_sf_per_gal: 100, bead_rate_lb_per_gal: 6 });
  const dblWid = computeStripingPaintQuantity({ length_ft: 5280, width_in: 8, coverage_sf_per_gal: 100, bead_rate_lb_per_gal: 6 });
  assert.ok(near(dblLen.paint_gal, 2 * base.paint_gal), "double the length, double the paint");
  assert.ok(near(dblWid.paint_gal, 2 * base.paint_gal), "a 8 in line is twice a 4 in line");
});

test("A thicker film (lower sf/gal coverage) uses more paint", () => {
  const thin = computeStripingPaintQuantity({ length_ft: 5280, width_in: 4, coverage_sf_per_gal: 107, bead_rate_lb_per_gal: 6 }).paint_gal;
  const thick = computeStripingPaintQuantity({ length_ft: 5280, width_in: 4, coverage_sf_per_gal: 100, bead_rate_lb_per_gal: 6 }).paint_gal;
  assert.ok(thick > thin, "16 mil (100 sf/gal) uses more than 15 mil (107 sf/gal)");
  assert.ok(near(thin, 1760 / 107), "1760 / 107 sf/gal");
});

test("The bead rate drives the glass-bead weight independently of coverage", () => {
  const r = computeStripingPaintQuantity({ length_ft: 5280, width_in: 4, coverage_sf_per_gal: 100, bead_rate_lb_per_gal: 8 });
  assert.ok(near(r.beads_lb, 17.6 * 8), "8 lb/gal drop rate -> 140.8 lb");
  assert.ok(near(r.beads_lb, 140.8), "140.8 lb");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeStripingPaintQuantity({ length_ft: 0, width_in: 4 }).error, "zero length refused");
  assert.ok(computeStripingPaintQuantity({ length_ft: 5280, width_in: 0 }).error, "zero width refused");
  assert.ok(computeStripingPaintQuantity({ length_ft: 5280, width_in: 4, coverage_sf_per_gal: 0 }).error, "zero coverage refused");
  assert.ok(computeStripingPaintQuantity({ length_ft: 5280, width_in: 4, bead_rate_lb_per_gal: 0 }).error, "zero bead rate refused");
});
