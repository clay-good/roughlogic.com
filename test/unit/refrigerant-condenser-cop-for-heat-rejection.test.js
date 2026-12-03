// COP implied by a target heat of rejection: value-pin (calc-refrigerant.js).
//
// computeCondenserCopForHeatRejection: inverse of the rejection balance -- compressor work = THR - Q_evap;
//   COP = Q_evap / work; factor = THR / Q_evap. Only the generic sweeps drove it. The inverse is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCondenserCopForHeatRejection as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60000 Btu/hr evaporator, 100000 THR -> 40000 work, COP 1.5, factor 1.667", () => {
  const r = compute({ q_evap: 60000, target_thr: 100000, unit_tons: 0 });
  assert.ok(near(r.cop, 60000 / (100000 - 60000)), "Q / (THR - Q) = 1.5");
  assert.ok(near(r.factor, 100000 / 60000), "THR / Q = 1.667");
  assert.ok(near(r.cop, 1.5, 1e-9), "COP 1.5");
});

test("Round-trips the heat-rejection tile", async () => {
  const { computeCondenserHeatRejection } = await import("../../calc-refrigerant.js");
  const fwd = computeCondenserHeatRejection({ q_evap: 60000, unit_tons: 0, cop: 1.5 });
  const back = compute({ q_evap: 60000, target_thr: fwd.thr_btuh, unit_tons: 0 });
  assert.ok(near(back.cop, 1.5), "recovers COP 1.5 from the THR it produced");
});

test("Guards: non-positive capacity/THR, THR not above capacity", () => {
  assert.ok(compute({ q_evap: 0, target_thr: 100000 }).error, "zero capacity refused");
  assert.ok(compute({ q_evap: 60000, target_thr: 0 }).error, "zero THR refused");
  assert.ok(compute({ q_evap: 60000, target_thr: 50000 }).error, "THR below capacity refused");
});
