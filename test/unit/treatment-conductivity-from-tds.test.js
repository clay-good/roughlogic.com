// Electrical conductivity from TDS (inverse correlation): value-pin (calc-treatment.js).
//
// computeConductivityFromTds: EC (uS/cm at 25 C) = TDS (mg/L) / k, k the correlation factor
//   (0.55-0.75, default 0.65); the band EC = TDS/0.75 to TDS/0.55 shows the spread. Only the generic
//   sweeps drove it. The TDS/EC inverse is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConductivityFromTds } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("650 mg/L TDS at k 0.65 -> 1000 uS/cm, band 866.7 to 1181.8", () => {
  const r = computeConductivityFromTds({ tds_mgl: 650, k_factor: 0.65 });
  assert.ok(near(r.conductivity_us_cm, 650 / 0.65), "EC = TDS / k");
  assert.equal(r.conductivity_us_cm, 1000);
  assert.ok(near(r.ec_low, 650 / 0.75), "low end at k 0.75");
  assert.ok(near(r.ec_high, 650 / 0.55), "high end at k 0.55");
});

test("A smaller k gives a higher conductivity; EC is linear in TDS", () => {
  const k65 = computeConductivityFromTds({ tds_mgl: 650, k_factor: 0.65 });
  const k55 = computeConductivityFromTds({ tds_mgl: 650, k_factor: 0.55 });
  assert.ok(k55.conductivity_us_cm > k65.conductivity_us_cm, "smaller k, higher EC");
  const dbl = computeConductivityFromTds({ tds_mgl: 1300, k_factor: 0.65 });
  assert.ok(near(dbl.conductivity_us_cm, k65.conductivity_us_cm * 2), "twice the TDS, twice the EC");
});

test("Guards: non-positive TDS, k outside [0.4, 0.9]", () => {
  assert.ok(computeConductivityFromTds({ tds_mgl: 0, k_factor: 0.65 }).error, "zero TDS refused");
  assert.ok(computeConductivityFromTds({ tds_mgl: 650, k_factor: 0.3 }).error, "k below 0.4 refused");
  assert.ok(computeConductivityFromTds({ tds_mgl: 650, k_factor: 1.0 }).error, "k above 0.9 refused");
});
