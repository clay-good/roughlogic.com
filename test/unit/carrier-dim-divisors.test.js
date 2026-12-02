// Carrier dimensional-weight divisors: value-pin + billing mechanics
// (calc-trucking.js).
//
// DIM_DIVISORS carries each carrier's published dimensional-weight divisor
// (in^3/lb): 139 for US domestic parcel (UPS, FedEx, USPS, DHL Express) and 250
// for LTL freight. The mutation screen (docs/table-mutation-screen.md) found
// several of its numbers held by no test. A wrong divisor mis-bills every
// oversized-but-light shipment, so the divisors are value-pinned to the carriers'
// published DIM factors.
//
// computeDIM exposes divisor, dim_lb = cube / divisor, the parcel rounding (each
// side up to the next inch, the charge up to the next pound), USPS's rule that
// dimensional weight applies only above one cubic foot, and the break-even cube
// (actual_weight * divisor). Those mechanics are pinned alongside the divisors.

import { test } from "node:test";
import assert from "node:assert/strict";

import { DIM_DIVISORS, computeDIM } from "../../calc-trucking.js";

const PARCEL = ["UPS_Daily", "UPS_Retail", "FedEx_Ground", "FedEx_Express", "USPS", "DHL_Express"];

test("DIM: every domestic parcel carrier uses the 139 in^3/lb divisor; LTL freight uses 250", () => {
  for (const carrier of PARCEL) {
    assert.equal(DIM_DIVISORS[carrier].divisor, 139, `${carrier} divisor`);
  }
  assert.equal(DIM_DIVISORS.freight.divisor, 250, "freight divisor");
});

test("DIM: dimensional weight is the rounded cube over the divisor", () => {
  // 13 x 11 x 9 in rounds to 13 x 11 x 9 (already whole) = 1287 in^3; 1287 / 139 = 9.26 lb.
  const r = computeDIM({ length_in: 13, width_in: 11, height_in: 9, actual_weight_lb: 1, carrier: "FedEx_Ground" });
  assert.equal(r.divisor, 139);
  assert.ok(Math.abs(r.dim_lb - 1287 / 139) < 1e-9, `dim_lb ${r.dim_lb}`);
});

test("DIM: a parcel carrier rounds each side up to the next inch and the charge up to the next pound", () => {
  // 10.1 x 10 x 10 -> 11 x 10 x 10 = 1100 in^3; dim 1100/139 = 7.91 -> billed 8 lb (actual 1 lb).
  const r = computeDIM({ length_in: 10.1, width_in: 10, height_in: 10, actual_weight_lb: 1, carrier: "UPS_Daily" });
  assert.equal(r.current_in3, 11 * 10 * 10, "each side rounds up to the next inch");
  assert.equal(r.billable_lb, 8, "the charge rounds up to the next pound");
});

test("DIM: USPS applies dimensional weight only above one cubic foot (1,728 in^3)", () => {
  // Exactly 1 ft^3: DIM does not apply, so a light box bills its actual weight.
  const at = computeDIM({ length_in: 12, width_in: 12, height_in: 12, actual_weight_lb: 2, carrier: "USPS" });
  assert.equal(at.dim_applies, false, "at 1,728 in^3 DIM does not apply");
  assert.equal(at.billable_lb, 2, "bills actual weight at 1 ft^3");
  // Just over 1 ft^3: DIM applies.
  const over = computeDIM({ length_in: 13, width_in: 12, height_in: 12, actual_weight_lb: 2, carrier: "USPS" });
  assert.equal(over.dim_applies, true, "above 1,728 in^3 DIM applies");
  assert.ok(over.billable_lb > 2, "a bigger light box bills its dimensional weight");
});

test("DIM: the break-even cube is the actual weight times the divisor", () => {
  const r = computeDIM({ length_in: 10, width_in: 10, height_in: 10, actual_weight_lb: 5, carrier: "UPS_Daily" });
  assert.equal(r.breakeven_in3, 5 * 139, "break-even cube = actual weight x divisor");
});

test("DIM: an unknown carrier and non-positive dimensions are refused", () => {
  assert.ok(computeDIM({ length_in: 10, width_in: 10, height_in: 10, carrier: "Pony_Express" }).error, "unknown carrier");
  assert.ok(computeDIM({ length_in: 0, width_in: 10, height_in: 10, carrier: "UPS_Daily" }).error, "zero dimension");
});
