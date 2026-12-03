// Refrigerant mass flow from capacity and refrigeration effect: value-pin (calc-refrigerant.js).
//
// computeRefrigerantMassFlow: RE = h1 - h4; capacity in Btu/min (tons x 200, since 1 ton = 200 Btu/min);
//   m_dot = Btu/min / RE lb/min, x60 for lb/hr. Only the generic sweeps drove it. The relation is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRefrigerantMassFlow as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 tons, RE 66 Btu/lb -> 15.15 lb/min, 909 lb/hr", () => {
  const r = compute({ q: 5, unit_tons: 1, h1_btulb: 104, h4_btulb: 38 });
  assert.ok(near(r.re_btulb, 104 - 38), "RE = h1 - h4 = 66");
  assert.ok(near(r.m_dot_lbmin, (5 * 200) / 66), "1 ton = 200 Btu/min -> 1000 / 66");
  assert.ok(near(r.m_dot_lbh, r.m_dot_lbmin * 60), "lb/hr = 60 x lb/min");
  assert.ok(near(r.m_dot_lbmin, 15.1515, 1e-4), "~15.2 lb/min");
});

test("Btu/h capacity (unit_tons 0) divides by 60 for Btu/min", () => {
  const r = compute({ q: 60000, unit_tons: 0, h1_btulb: 104, h4_btulb: 38 });
  assert.ok(near(r.m_dot_lbmin, (60000 / 60) / 66), "Btu/h / 60 / RE");
});

test("Guards: non-positive capacity, non-positive refrigeration effect", () => {
  assert.ok(compute({ q: 0, unit_tons: 1, h1_btulb: 104, h4_btulb: 38 }).error, "zero capacity refused");
  assert.ok(compute({ q: 5, unit_tons: 1, h1_btulb: 38, h4_btulb: 104 }).error, "non-positive RE refused");
});
