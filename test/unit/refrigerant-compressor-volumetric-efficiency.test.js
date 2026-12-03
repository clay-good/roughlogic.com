// Reciprocating compressor volumetric efficiency: value-pin (calc-refrigerant.js).
//
// computeCompressorVolumetricEfficiency: VE = 100 (1 + c - c (CR)^(1/n)), c the clearance ratio, CR the
//   compression ratio (discharge/suction, absolute), n the polytropic exponent; the re-expanding clearance
//   gas cuts the fresh charge. Only the generic sweeps drove it. The clearance model is authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCompressorVolumetricEfficiency as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("clearance 0.045, 70 -> 300 psia, n 1.11 -> CR 4.29, VE 87.8%", () => {
  const r = compute({ clearance_ratio: 0.045, suction_pressure_psia: 70, discharge_pressure_psia: 300, polytropic_exponent: 1.11 });
  assert.ok(near(r.compression_ratio, 300 / 70), "CR = discharge/suction = 4.29");
  assert.ok(near(r.volumetric_efficiency_pct, 100 * (1 + 0.045 - 0.045 * Math.pow(300 / 70, 1 / 1.11))), "1 + c - c CR^(1/n)");
  assert.ok(near(r.volumetric_efficiency_pct, 87.8044, 1e-3), "~88% VE");
});

test("A higher compression ratio lowers VE (more clearance re-expansion)", () => {
  const low = compute({ clearance_ratio: 0.045, suction_pressure_psia: 70, discharge_pressure_psia: 200, polytropic_exponent: 1.11 }).volumetric_efficiency_pct;
  const high = compute({ clearance_ratio: 0.045, suction_pressure_psia: 70, discharge_pressure_psia: 400, polytropic_exponent: 1.11 }).volumetric_efficiency_pct;
  assert.ok(high < low, "bigger CR -> lower VE");
});

test("Guards: clearance given as percent, discharge not above suction, non-positive exponent", () => {
  assert.ok(compute({ clearance_ratio: 4.5, suction_pressure_psia: 70, discharge_pressure_psia: 300 }).error, "clearance 4.5 (a percent) refused");
  assert.ok(compute({ clearance_ratio: 0.045, suction_pressure_psia: 300, discharge_pressure_psia: 300 }).error, "CR=1 refused");
  assert.ok(compute({ clearance_ratio: 0.045, suction_pressure_psia: 70, discharge_pressure_psia: 300, polytropic_exponent: 0 }).error, "zero exponent refused");
});
