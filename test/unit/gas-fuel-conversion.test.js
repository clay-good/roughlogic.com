// Gas fuel conversion orifice-area ratio: value-pin (calc-gas.js).
//
// computeGasFuelConversion: at fixed input, cfh = input / heating value, and orifice flow goes as
//   area x sqrt(pressure / SG), so the area ratio that holds input is (cfh_to/cfh_from) x
//   sqrt((p_from/sg_from)/(p_to/sg_to)). Authored from the orifice-flow relation, not the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasFuelConversion as compute } from "../../calc-gas.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("natural gas to propane needs a much smaller orifice", () => {
  const r = compute({ appliance_input_btuh: 100000, hv_from: 1030, hv_to: 2500, sg_from: 0.60, sg_to: 1.52, p_from: 3.5, p_to: 11.0 });
  assert.ok(near(r.cfh_from, 100000 / 1030), "97.09 cfh on NG");
  assert.ok(near(r.cfh_to, 40), "100000 / 2500");
  const expected = (40 / (100000 / 1030)) * Math.sqrt((3.5 / 0.60) / (11.0 / 1.52));
  assert.ok(near(r.area_ratio, expected), "0.3699: LP orifice ~37% of the NG area");
  assert.ok(r.area_ratio < 1, "smaller orifice");
  assert.ok(r.direction.includes("smaller"));
});

test("identical fuels at identical settings give an area ratio of 1", () => {
  const r = compute({ appliance_input_btuh: 80000, hv_from: 1030, hv_to: 1030, sg_from: 0.60, sg_to: 0.60, p_from: 3.5, p_to: 3.5 });
  assert.ok(near(r.area_ratio, 1), "same fuel, same pressure");
  assert.ok(r.direction.includes("same orifice area"));
});
