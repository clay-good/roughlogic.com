// Combustion-chamber cc for a target compression ratio: value-pin (calc-mechanic.js).
//
// computeChamberCcForCr is the inverse of the static-CR relation CR = (cyl + TDC)/TDC:
//   cyl_cc = (pi/4) bore^2 stroke x 16.387  (1 in^3 = 16.387 cc)
//   TDC = cyl_cc / (CR - 1) ; chamber = TDC - gasket - deck + dome
//   a dome (negative dish) subtracts volume; deck above the deck (negative clearance) subtracts
// Only the generic sweeps drove it. The 16.387 cc/in^3, the TDC = cyl/(CR-1) inversion, and the
// signed gasket/deck/dome bookkeeping are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChamberCcForCr } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const CC = 16.387;

test("4.00 bore x 3.48 stroke, target 10:1, 4.1 gasket x 0.040, 0.005 deck -> 69.94 cc chamber", () => {
  const r = computeChamberCcForCr({ bore_in: 4.0, stroke_in: 3.48, target_cr: 10, gasket_bore_in: 4.1, gasket_thickness_in: 0.040, deck_clearance_in: 0.005, dome_dish_cc: 0 });
  assert.ok(near(r.cyl_cc, Math.PI * 0.25 * 16 * 3.48 * CC), "cyl cc = (pi/4) bore^2 stroke x 16.387");
  assert.ok(near(r.cyl_cc, 716.6194010961132));
  assert.ok(near(r.tdc_volume_cc, r.cyl_cc / (10 - 1)), "TDC = cyl / (CR - 1)");
  assert.ok(near(r.gasket_cc, Math.PI * 0.25 * 4.1 * 4.1 * 0.040 * CC), "gasket cc from its own bore");
  assert.ok(near(r.deck_cc, 0.005 * Math.PI * 0.25 * 16 * CC), "deck cc over the cylinder bore");
  assert.ok(near(r.chamber_cc, r.tdc_volume_cc - r.gasket_cc - r.deck_cc + 0), "chamber = TDC - gasket - deck + dome");
  assert.ok(near(r.chamber_cc, 69.94074935458403));
});

test("A dished piston (positive dish cc) adds chamber volume for the same target CR", () => {
  const flat = computeChamberCcForCr({ bore_in: 4.0, stroke_in: 3.48, target_cr: 10, dome_dish_cc: 0 });
  const dished = computeChamberCcForCr({ bore_in: 4.0, stroke_in: 3.48, target_cr: 10, dome_dish_cc: 6 });
  assert.ok(near(dished.chamber_cc - flat.chamber_cc, 6), "+6 cc of dish -> +6 cc of allowable chamber");
});

test("A higher target CR needs a smaller chamber", () => {
  const cr10 = computeChamberCcForCr({ bore_in: 4.0, stroke_in: 3.48, target_cr: 10 });
  const cr11 = computeChamberCcForCr({ bore_in: 4.0, stroke_in: 3.48, target_cr: 11 });
  assert.ok(cr11.chamber_cc < cr10.chamber_cc, "11:1 wants less chamber than 10:1");
  assert.ok(near(cr11.tdc_volume_cc, cr10.cyl_cc / (11 - 1)));
});

test("Guards: non-positive bore/stroke, CR at or below 1, and a CR too high for the geometry", () => {
  assert.ok(computeChamberCcForCr({ bore_in: 0, stroke_in: 3.48, target_cr: 10 }).error, "zero bore refused");
  assert.ok(computeChamberCcForCr({ bore_in: 4.0, stroke_in: 3.48, target_cr: 1 }).error, "CR = 1 refused");
  assert.ok(computeChamberCcForCr({ bore_in: 4.0, stroke_in: 3.48, target_cr: 1000, gasket_bore_in: 4.1, gasket_thickness_in: 0.040 }).error, "CR too high -> chamber would be <= 0, refused");
});
