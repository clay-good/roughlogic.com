// Sliding snow load on a lower roof (ASCE 7 §7.9): value-pin (calc-construction.js).
//
// computeSlidingSnowLoad gives the total sliding surcharge per foot of shared
// eave as 0.4 x the upper roof's flat snow load Pf x its eave-to-ridge length W,
// distributed over 15 ft of the lower roof; a lower roof narrower than 15 ft
// catches only total x (width/15), so the surcharge in psf is unchanged while the
// total drops. Only the generic sweeps drove it. The 0.4 factor and the 15-ft
// distribution width are the ASCE 7 §7.9 values, authored here from the standard,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSlidingSnowLoad } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Wide lower roof: total = 0.4 Pf W over 15 ft", () => {
  const r = computeSlidingSnowLoad({ pf_upper_psf: 25, eave_ridge_ft: 50, lower_width_ft: 20 });
  assert.ok(near(r.total_lb_ft, 0.4 * 25 * 50), "total = 0.4 x Pf x W = 500 lb/ft");
  assert.ok(near(r.total_lb_ft, 500), "500 lb/ft");
  assert.ok(near(r.dist_width, 15), "distributed over the full 15 ft");
  assert.ok(near(r.surcharge_psf, 500 / 15), "surcharge = total / 15");
  assert.ok(near(r.surcharge_psf, 33.333333333333336), "33.3 psf");
  assert.equal(r.narrow, false, "a 20-ft roof is not narrow");
});

test("Narrow lower roof catches only its share: total x (width/15)", () => {
  const r = computeSlidingSnowLoad({ pf_upper_psf: 25, eave_ridge_ft: 50, lower_width_ft: 12 });
  assert.ok(near(r.total_lb_ft, 0.4 * 25 * 50 * (12 / 15)), "total reduced to 400 lb/ft");
  assert.ok(near(r.total_lb_ft, 400), "400 lb/ft");
  assert.ok(near(r.dist_width, 12), "spread over the 12-ft width, not 15");
  assert.equal(r.narrow, true, "flagged narrow");
});

test("Surcharge (psf) is invariant with lower-roof width; only the total falls", () => {
  const wide = computeSlidingSnowLoad({ pf_upper_psf: 25, eave_ridge_ft: 50, lower_width_ft: 20 });
  const narrow = computeSlidingSnowLoad({ pf_upper_psf: 25, eave_ridge_ft: 50, lower_width_ft: 12 });
  assert.ok(near(wide.surcharge_psf, narrow.surcharge_psf), "psf surcharge the same at 20 ft and 12 ft");
  assert.ok(narrow.total_lb_ft < wide.total_lb_ft, "the total per foot drops on the narrow roof");
  assert.ok(near(narrow.surcharge_psf, 33.333333333333336), "still 33.3 psf");
});

test("Linear in both Pf and W", () => {
  const base = computeSlidingSnowLoad({ pf_upper_psf: 20, eave_ridge_ft: 40 });
  const dblPf = computeSlidingSnowLoad({ pf_upper_psf: 40, eave_ridge_ft: 40 });
  const dblW = computeSlidingSnowLoad({ pf_upper_psf: 20, eave_ridge_ft: 80 });
  assert.ok(near(dblPf.total_lb_ft, 2 * base.total_lb_ft), "double Pf doubles the load");
  assert.ok(near(dblW.total_lb_ft, 2 * base.total_lb_ft), "double W doubles the load");
  assert.ok(near(base.total_lb_ft, 0.4 * 20 * 40), "example: 0.4 x 20 x 40 = 320 lb/ft");
});

test("At exactly 15 ft the roof is full width (not narrow)", () => {
  const r = computeSlidingSnowLoad({ pf_upper_psf: 25, eave_ridge_ft: 50, lower_width_ft: 15 });
  assert.ok(near(r.dist_width, 15), "15 ft is the full distribution width");
  assert.ok(near(r.total_lb_ft, 0.4 * 25 * 50), "no reduction at 15 ft");
  assert.equal(r.narrow, false, "15 ft is not narrow");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeSlidingSnowLoad({ pf_upper_psf: 0, eave_ridge_ft: 50, lower_width_ft: 15 }).error, "zero Pf refused");
  assert.ok(computeSlidingSnowLoad({ pf_upper_psf: 25, eave_ridge_ft: 0, lower_width_ft: 15 }).error, "zero W refused");
  assert.ok(computeSlidingSnowLoad({ pf_upper_psf: 25, eave_ridge_ft: 50, lower_width_ft: 0 }).error, "zero lower width refused");
});
