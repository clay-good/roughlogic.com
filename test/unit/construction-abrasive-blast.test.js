// Abrasive blast estimate: value-pin (calc-construction.js).
//
// computeAbrasiveBlast scales a nozzle's 100 psi air and abrasive rates linearly
// with pressure (scale = pressure/100), sizes the compressor at cfm/4 hp, and
// takes the abrasive quantity as area*lb_per_ft2 (tons = lb/2000). The bundled
// nozzle CFM/lb-hr table is representative (not a crisp standard), so this pins
// the DEFINITIONAL arithmetic and the nozzle matching, not the raw table values.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAbrasiveBlast } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Compressor hp is cfm/4 and abrasive tons is lb/2000", () => {
  const r = computeAbrasiveBlast({ nozzle_bore_in: 0.375, pressure_psi: 100, area_ft2: 500, lb_per_ft2: 8 });
  assert.ok(near(r.compressor_hp, r.cfm / 4), "hp = cfm / 4 (about 4 cfm per hp)");
  assert.ok(near(r.abrasive_lb, 500 * 8), "abrasive lb = area * lb/ft^2");
  assert.ok(near(r.abrasive_lb, 4000), "4000 lb");
  assert.ok(near(r.abrasive_tons, 4000 / 2000), "tons = lb / 2000");
  assert.ok(near(r.abrasive_tons, 2), "2 tons");
});

test("Air and abrasive rates scale linearly with pressure", () => {
  const at100 = computeAbrasiveBlast({ nozzle_bore_in: 0.375, pressure_psi: 100, area_ft2: 500 });
  const at200 = computeAbrasiveBlast({ nozzle_bore_in: 0.375, pressure_psi: 200, area_ft2: 500 });
  assert.ok(near(at200.cfm, 2 * at100.cfm), "double the pressure, double the cfm");
  assert.ok(near(at200.abrasive_lb_hr, 2 * at100.abrasive_lb_hr), "and double the abrasive rate");
  const at50 = computeAbrasiveBlast({ nozzle_bore_in: 0.375, pressure_psi: 50, area_ft2: 500 });
  assert.ok(near(at50.cfm, 0.5 * at100.cfm), "half the pressure, half the cfm (scale = pressure/100)");
  // 100 psi is the reference (scale = 1 there), so the output equals the tile's
  // declared 3/8 nozzle figures. These are REPRESENTATIVE values, not an external
  // standard - the pin anchors the 100 psi reference point, not their truth.
  assert.ok(near(at100.cfm, 283), "the 3/8 nozzle's declared 100 psi reference cfm");
  assert.ok(near(at100.abrasive_lb_hr, 768), "and its 100 psi abrasive rate");
});

test("The abrasive quantity is independent of pressure (it is area-driven)", () => {
  const lo = computeAbrasiveBlast({ nozzle_bore_in: 0.375, pressure_psi: 80, area_ft2: 500, lb_per_ft2: 8 });
  const hi = computeAbrasiveBlast({ nozzle_bore_in: 0.375, pressure_psi: 120, area_ft2: 500, lb_per_ft2: 8 });
  assert.ok(near(lo.abrasive_lb, hi.abrasive_lb), "total abrasive depends only on area and rate, not pressure");
  assert.ok(near(lo.abrasive_lb, 4000), "4000 lb either way");
});

test("The nozzle bore snaps to the nearest table size", () => {
  const exact = computeAbrasiveBlast({ nozzle_bore_in: 0.375, pressure_psi: 100, area_ft2: 100 });
  assert.ok(near(exact.matched_bore_in, 0.375), "3/8 in matches itself");
  // 0.37 is within tolerance of the 3/8 table size and snaps to it.
  const nearBore = computeAbrasiveBlast({ nozzle_bore_in: 0.373, pressure_psi: 100, area_ft2: 100 });
  assert.ok(near(nearBore.matched_bore_in, 0.375), "0.373 snaps to 3/8");
  assert.ok(near(nearBore.cfm, exact.cfm), "same nozzle, same cfm");
});

test("A bigger bore moves more air at the same pressure", () => {
  const small = computeAbrasiveBlast({ nozzle_bore_in: 0.1875, pressure_psi: 100, area_ft2: 100 }).cfm;
  const big = computeAbrasiveBlast({ nozzle_bore_in: 0.5, pressure_psi: 100, area_ft2: 100 }).cfm;
  assert.ok(big > small, "a 1/2 in nozzle draws more cfm than a 3/16 in");
});

test("An off-table bore and non-positive inputs are refused", () => {
  assert.ok(computeAbrasiveBlast({ nozzle_bore_in: 0.6, pressure_psi: 100, area_ft2: 100 }).error, "0.6 in is not a table size");
  assert.ok(computeAbrasiveBlast({ nozzle_bore_in: 0.375, pressure_psi: 0, area_ft2: 100 }).error, "zero pressure refused");
  assert.ok(computeAbrasiveBlast({ nozzle_bore_in: 0.375, pressure_psi: 100, area_ft2: 0 }).error, "zero area refused");
});
