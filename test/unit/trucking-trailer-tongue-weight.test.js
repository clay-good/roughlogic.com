// Trailer tongue weight: value-pin (calc-trucking.js).
//
// computeTrailerTongueWeight: tongue% = tongue / gross x 100; the industry bands are 10-15% for a conventional
//   (bumper-pull) hitch and 15-25% for a gooseneck / fifth wheel. Below the band the trailer sways; above it
//   the hitch and rear axle overload. Only the generic sweeps drove it. The bands are authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTrailerTongueWeight as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb trailer, 1200 lb tongue, conventional -> 12%, in the 10-15% band, targets $1000-1500", () => {
  const r = compute({ trailer_gross_weight_lb: 10000, tongue_weight_lb: 1200, hitch_type: "conventional" });
  assert.ok(near(r.tongue_pct, 1200 / 10000 * 100), "12%");
  assert.ok(near(r.target_low_lb, 10000 * 10 / 100), "10% = 1000 lb");
  assert.ok(near(r.target_high_lb, 10000 * 15 / 100), "15% = 1500 lb");
  assert.equal(r.in_band, true, "12% sits inside 10-15%");
  assert.equal(r.band_label, "conventional (bumper-pull)");
});

test("A gooseneck uses the 15-25% band; 12% is too light there", () => {
  const r = compute({ trailer_gross_weight_lb: 10000, tongue_weight_lb: 1200, hitch_type: "gooseneck" });
  assert.ok(near(r.target_low_lb, 10000 * 15 / 100), "15% = 1500 lb");
  assert.ok(near(r.target_high_lb, 10000 * 25 / 100), "25% = 2500 lb");
  assert.equal(r.in_band, false, "12% is below the gooseneck band");
  assert.match(r.verdict, /TOO LIGHT/);
});

test("Over the hitch rating trips the over_rating flag", () => {
  const r = compute({ trailer_gross_weight_lb: 10000, tongue_weight_lb: 1200, hitch_type: "conventional", hitch_rating_lb: 1000 });
  assert.equal(r.over_rating, true, "1200 lb tongue over a 1000 lb hitch rating");
});

test("Guards: tongue not below gross, bad hitch type", () => {
  assert.ok(compute({ trailer_gross_weight_lb: 10000, tongue_weight_lb: 10000, hitch_type: "conventional" }).error, "tongue >= gross refused");
  assert.ok(compute({ trailer_gross_weight_lb: 10000, tongue_weight_lb: 1200, hitch_type: "pintle" }).error, "unknown hitch refused");
});
