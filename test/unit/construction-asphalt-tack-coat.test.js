// Asphalt tack coat quantity: value-pin (calc-construction.js).
//
// computeAsphaltTackCoatQuantity converts area to square yards (area/9), grosses
// the residual application rate up by the emulsion residue fraction
// (rate / (residue%/100)) to get the undiluted emulsion rate, and multiplies
// through to the emulsion and residual gallons. Only the generic sweeps drove
// it. The 9 sf/sy conversion and the residue gross-up are the standard coverage
// identity, authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAsphaltTackCoatQuantity } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 sf at 0.04 gal/sy residual, 60% residue, matches the identity", () => {
  const r = computeAsphaltTackCoatQuantity({ area_sf: 10000, residual_rate_gal_sy: 0.04, residue_pct: 60 });
  assert.ok(near(r.area_sy, 10000 / 9), "area in square yards = sf / 9");
  assert.ok(near(r.area_sy, 1111.1111111111111), "1111.11 sy");
  assert.ok(near(r.undiluted_gal_sy, 0.04 / 0.6), "undiluted = residual / residue fraction");
  assert.ok(near(r.undiluted_gal_sy, 0.06666666666666667), "0.0667 gal/sy");
  assert.ok(near(r.residual_gallons, 0.04 * (10000 / 9)), "residual = rate * area_sy");
  assert.ok(near(r.residual_gallons, 44.44444444444444), "44.44 gal of residual asphalt");
  assert.ok(near(r.emulsion_gallons, (0.04 / 0.6) * (10000 / 9)), "emulsion = undiluted * area_sy");
  assert.ok(near(r.emulsion_gallons, 74.07407407407408), "74.07 gal of emulsion to order");
});

test("Self-consistency: emulsion/residual equals 100/residue%", () => {
  const r = computeAsphaltTackCoatQuantity({ area_sf: 10000, residual_rate_gal_sy: 0.04, residue_pct: 60 });
  assert.ok(near(r.emulsion_gallons / r.residual_gallons, 100 / 60), "the gross-up is exactly 1/residue fraction");
  assert.ok(near(r.emulsion_gallons / r.residual_gallons, 1.6666666666666667), "1.667x for 60% residue");
});

test("At 100% residue there is no gross-up: emulsion equals residual", () => {
  const r = computeAsphaltTackCoatQuantity({ area_sf: 9000, residual_rate_gal_sy: 0.05, residue_pct: 100 });
  assert.ok(near(r.undiluted_gal_sy, 0.05), "undiluted = residual rate when residue is 100%");
  assert.ok(near(r.emulsion_gallons, r.residual_gallons), "nothing to gross up");
  assert.ok(near(r.residual_gallons, 0.05 * (9000 / 9)), "0.05 * 1000 sy = 50 gal");
  assert.ok(near(r.residual_gallons, 50), "50 gal");
});

test("Gallons scale linearly with area and with the residual rate", () => {
  const base = computeAsphaltTackCoatQuantity({ area_sf: 10000, residual_rate_gal_sy: 0.04, residue_pct: 60 });
  const dblArea = computeAsphaltTackCoatQuantity({ area_sf: 20000, residual_rate_gal_sy: 0.04, residue_pct: 60 });
  const dblRate = computeAsphaltTackCoatQuantity({ area_sf: 10000, residual_rate_gal_sy: 0.08, residue_pct: 60 });
  assert.ok(near(dblArea.emulsion_gallons, 2 * base.emulsion_gallons), "double the area, double the gallons");
  assert.ok(near(dblRate.emulsion_gallons, 2 * base.emulsion_gallons), "double the rate, double the gallons");
});

test("A fraction entered for residue, and out-of-range inputs, are refused", () => {
  assert.ok(computeAsphaltTackCoatQuantity({ area_sf: 10000, residual_rate_gal_sy: 0.04, residue_pct: 0.6 }).error, "0.6 looks like a fraction, not 60%");
  assert.ok(computeAsphaltTackCoatQuantity({ area_sf: 0, residual_rate_gal_sy: 0.04, residue_pct: 60 }).error, "zero area refused");
  assert.ok(computeAsphaltTackCoatQuantity({ area_sf: 10000, residual_rate_gal_sy: 0.04, residue_pct: 120 }).error, "residue over 100% refused");
});
