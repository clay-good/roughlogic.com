// Condenser total heat of rejection: value-pin (calc-refrigerant.js).
//
// computeCondenserHeatRejection: compressor work = Q_evap / COP; total heat of rejection THR = Q_evap + work;
//   heat-rejection factor = 1 + 1/COP = THR / Q_evap. Only the generic sweeps drove it. The energy balance is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCondenserHeatRejection as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 tons at COP 2.4 -> 25000 Btu/hr work, 85000 THR, factor 1.417", () => {
  const r = compute({ q_evap: 5, unit_tons: 1, cop: 2.4 });
  assert.ok(near(r.w_comp_btuh, 60000 / 2.4), "Q/COP = 25000 Btu/hr (5 tons = 60000)");
  assert.ok(near(r.thr_btuh, 60000 + 60000 / 2.4), "Q + work = 85000");
  assert.ok(near(r.factor, 1 + 1 / 2.4), "1 + 1/COP = 1.4167");
  assert.ok(near(r.thr_tons, r.thr_btuh / 12000), "THR in tons");
  assert.ok(near(r.thr_btuh, 85000, 1e-9), "85000 Btu/hr rejected");
});

test("A lower COP rejects more heat (more compressor work)", () => {
  const good = compute({ q_evap: 60000, unit_tons: 0, cop: 3.5 }).thr_btuh;
  const poor = compute({ q_evap: 60000, unit_tons: 0, cop: 2.0 }).thr_btuh;
  assert.ok(poor > good, "lower COP -> higher THR");
});

test("Guards: non-positive evaporator capacity or COP", () => {
  assert.ok(compute({ q_evap: 0, cop: 2.4 }).error, "zero capacity refused");
  assert.ok(compute({ q_evap: 5, unit_tons: 1, cop: 0 }).error, "zero COP refused");
});
