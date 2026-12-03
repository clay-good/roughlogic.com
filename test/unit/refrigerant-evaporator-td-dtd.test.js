// Evaporator TD / design TD and coil capacity: value-pin (calc-refrigerant.js).
//
// computeEvaporatorTdDtd: TD = box temp - saturated suction temp; coil capacity at that TD = UA x TD; the
//   capacity ratio vs the rating TD is TD / rating_TD; the load is met when UA x TD >= design load. Only the
//   generic sweeps drove it. The coil relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEvaporatorTdDtd as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("35 F box, 25 F SST, UA 1000, rating TD 10, load 8000 -> TD 10, 10000 Btu/hr, ratio 1.0, load met", () => {
  const r = compute({ box_temp_f: 35, sst_f: 25, design_load_btuh: 8000, coil_ua_btuh_f: 1000, rating_td_f: 10 });
  assert.ok(near(r.dtd, 35 - 25), "TD = box - SST = 10 F");
  assert.ok(near(r.capacity_at_dtd_btuh, 1000 * 10), "UA x TD = 10000 Btu/hr");
  assert.ok(near(r.capacity_at_rating_btuh, 1000 * 10), "UA x rating TD");
  assert.ok(near(r.capacity_ratio, 10 / 10), "TD / rating TD = 1.0");
  assert.equal(r.load_met, true, "10000 >= 8000 design load");
});

test("A smaller TD (SST closer to the box) falls short of the design load", () => {
  const r = compute({ box_temp_f: 35, sst_f: 32, design_load_btuh: 8000, coil_ua_btuh_f: 1000, rating_td_f: 10 });
  assert.ok(near(r.dtd, 3), "TD = 3 F");
  assert.equal(r.load_met, false, "3000 < 8000");
});

test("Guards: missing temps, SST not below box (non-positive TD)", () => {
  assert.ok(compute({ box_temp_f: 35, design_load_btuh: 8000, coil_ua_btuh_f: 1000 }).error, "missing SST refused");
  assert.ok(compute({ box_temp_f: 35, sst_f: 35, coil_ua_btuh_f: 1000 }).error, "zero TD refused");
  assert.ok(compute({ box_temp_f: 25, sst_f: 35, coil_ua_btuh_f: 1000 }).error, "SST above box refused");
});
