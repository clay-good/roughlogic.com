// Equivalent gas-leak orifice diameter: value-pin (calc-gas.js).
//
// computeGasLeakHoleDiameter: from Q = K c A sqrt(dP / SG) with A = pi d^2 / 4, so
//   A = Q / (K c sqrt(dP/SG)) and d = sqrt(4A/pi). K = 25 sqrt(2 x 144 x 32.174 / 0.0764) ~ 8706.5
//   (the low-pressure incompressible orifice coefficient). Authored from the orifice-flow relation and
//   the physical K derivation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasLeakHoleDiameter as compute } from "../../calc-gas.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const K = 25 * Math.sqrt(2 * 144 * 32.174 / 0.0764);

test("100 cfh natural gas leak at 1 psi, c=0.7", () => {
  const r = compute({ leak_rate_cfh: 100, upstream_psi: 1, gas: "natural_gas", c: 0.7 });
  assert.ok(near(r.specific_gravity, 0.60), "natural gas SG");
  const A = 100 / (K * 0.7 * Math.sqrt(1 / 0.60));
  assert.ok(near(r.orifice_area_in2, A), "Q / (K c sqrt(dP/SG))");
  assert.ok(near(r.orifice_diameter_in, Math.sqrt(4 * A / Math.PI)), "~0.127 in");
});

test("propane at the same leak rate gives a larger hole (denser gas, less volume flow)", () => {
  const ng = compute({ leak_rate_cfh: 100, upstream_psi: 1, gas: "natural_gas", c: 0.7 });
  const lp = compute({ leak_rate_cfh: 100, upstream_psi: 1, gas: "propane", c: 0.7 });
  assert.ok(near(lp.specific_gravity, 1.52), "propane SG");
  assert.ok(lp.orifice_diameter_in > ng.orifice_diameter_in, "higher SG -> larger equivalent hole for the same cfh");
});
