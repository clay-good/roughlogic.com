// Rainwater first-flush diverter: value-pin (calc-reliefwater.js).
//
// computeFirstFlushDiverter: Texas Water Development Board manual -- divert 1 to 2 gal per 100 sq ft of
//   roof footprint (10 gal per 1,000 sq ft minimum); standpipe length per gallon = 231 in^3 / (pi/4 d^2).
//   Expected values authored from the TWDB rule and the exact 231 in^3/gal conversion, not read from the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFirstFlushDiverter as compute } from "../../calc-reliefwater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1,500 sq ft roof, 1 gal/100 sq ft, 6 in standpipe", () => {
  const r = compute({ roof_footprint_sqft: 1500, diversion_rate_gal_per_100sqft: 1, standpipe_diameter_in: 6 });
  assert.ok(near(r.diversion_gal, 1500 / 100 * 1), "15 gal");
  assert.ok(near(r.minimum_rule_gal, 10 * 1500 / 1000), "10 gal per 1,000 sq ft = 15 gal");
  assert.ok(near(r.rain_depth_in, 15 * 231 / (1500 * 144)), "~ 0.016 in of rain");
  assert.ok(near(r.in_per_gal, 231 / (Math.PI / 4 * 36)), "231 / (pi/4 d^2) ~ 8.17 in/gal");
  assert.ok(near(r.standpipe_length_in, 15 * 231 / (Math.PI / 4 * 36)), "~ 122.5 in");
  assert.ok(near(r.standpipe_length_ft, 15 * 231 / (Math.PI / 4 * 36) / 12), "~ 10.2 ft");
  assert.equal(r.in_range, true, "1 gal/100 sq ft is within the TWDB 1-2 range");
});

test("a 3 in standpipe holds far less per foot than a 6 in (a gallon is taller)", () => {
  const three = compute({ roof_footprint_sqft: 1500, diversion_rate_gal_per_100sqft: 1, standpipe_diameter_in: 3 });
  const six = compute({ roof_footprint_sqft: 1500, diversion_rate_gal_per_100sqft: 1, standpipe_diameter_in: 6 });
  assert.ok(near(three.in_per_gal, 4 * six.in_per_gal), "halving the diameter quadruples in/gal");
});
