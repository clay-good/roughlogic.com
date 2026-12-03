// TDS from conductivity: value-pin (calc-treatment.js).
//
// computeTdsFromConductivity: total dissolved solids (mg/L) = k x EC (uS/cm), k 0.55-0.75 typical
//   (default 0.65); the plausible band is 0.55 EC to 0.75 EC. Only the generic sweeps drove it. The
//   TDS = k x EC relation and the 0.55/0.75 band are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTdsFromConductivity } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 uS/cm at k = 0.65 -> 650 mg/L, band 550 to 750", () => {
  const r = computeTdsFromConductivity({ conductivity_us_cm: 1000, k_factor: 0.65 });
  assert.ok(near(r.tds_mgl, 0.65 * 1000), "TDS = k x EC");
  assert.equal(r.tds_mgl, 650);
  assert.equal(r.tds_low, 550, "0.55 x EC");
  assert.equal(r.tds_high, 750, "0.75 x EC");
  assert.equal(r.k_outside_band, false);
});

test("TDS is linear in EC; a low k flags outside the 0.55-0.75 band", () => {
  const a = computeTdsFromConductivity({ conductivity_us_cm: 500, k_factor: 0.65 });
  const b = computeTdsFromConductivity({ conductivity_us_cm: 1000, k_factor: 0.65 });
  assert.ok(near(b.tds_mgl, a.tds_mgl * 2), "double EC, double TDS");
  assert.equal(computeTdsFromConductivity({ conductivity_us_cm: 1000, k_factor: 0.45 }).k_outside_band, true);
});

test("Guards: non-positive EC and k outside 0.4-0.9 refused", () => {
  assert.ok(computeTdsFromConductivity({ conductivity_us_cm: 0, k_factor: 0.65 }).error, "zero EC refused");
  assert.ok(computeTdsFromConductivity({ conductivity_us_cm: 1000, k_factor: 0.3 }).error, "k below 0.4 refused");
  assert.ok(computeTdsFromConductivity({ conductivity_us_cm: 1000, k_factor: 1.0 }).error, "k above 0.9 refused");
});
