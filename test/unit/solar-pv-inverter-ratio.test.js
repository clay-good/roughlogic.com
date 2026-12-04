// PV inverter loading ratio: value-pin (calc-solar.js).
//
// computePvInverterRatio: ILR = DC nameplate / AC rating; clipping-onset DC = AC / inverter
//   efficiency; clip fraction = that DC / nameplate. The cost-optimal band is 1.1-1.3. Authored from
//   the ILR definition and the band, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePvInverterRatio as compute } from "../../calc-solar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12 kW DC on a 10 kW inverter at 96% efficiency", () => {
  const r = compute({ dc_kw: 12, ac_kw: 10, inv_eff: 0.96 });
  assert.ok(near(r.ilr, 1.2), "12 / 10 = 1.2");
  assert.ok(near(r.clip_dc_kw, 10 / 0.96), "10 / 0.96 = 10.417 kW clipping onset");
  assert.ok(near(r.clip_fraction, (10 / 0.96) / 12), "10.417 / 12 = 0.868");
  assert.equal(r.verdict, "In the typical cost-optimal 1.1-1.3 band");
});

test("Below 1.1 reads oversized; above 1.3 reads undersized", () => {
  assert.match(compute({ dc_kw: 10, ac_kw: 10, inv_eff: 0.96 }).verdict, /oversized/, "ILR 1.0");
  assert.match(compute({ dc_kw: 14, ac_kw: 10, inv_eff: 0.96 }).verdict, /undersized/, "ILR 1.4");
});

test("Guards: nonpositive AC rating, efficiency over 1", () => {
  assert.ok(compute({ dc_kw: 12, ac_kw: 0, inv_eff: 0.96 }).error, "AC > 0");
  assert.ok(compute({ dc_kw: 12, ac_kw: 10, inv_eff: 1.2 }).error, "eff in (0,1]");
});
