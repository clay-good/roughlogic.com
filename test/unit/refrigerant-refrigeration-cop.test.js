// Refrigeration cycle COP / EER / second-law efficiency: value-pin (calc-refrigerant.js).
//
// computeRefrigerationCop: refrigeration effect RE = h1 - h4, compressor work W = h2 - h1, COP = RE/W,
//   EER = 3.412 x COP, Carnot COP = T_evap / (T_cond - T_evap) in Rankine, second-law eff = COP/COP_carnot.
//   Only the generic sweeps drove it. The cycle relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRefrigerationCop as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("h1 104, h2 124, h4 38; 20/120 F -> COP 3.3, EER 11.26, Carnot 4.80", () => {
  const r = compute({ h1_btulb: 104, h2_btulb: 124, h4_btulb: 38, tevap_f: 20, tcond_f: 120 });
  assert.ok(near(r.cop, (104 - 38) / (124 - 104)), "RE/W = 66/20 = 3.3");
  assert.ok(near(r.eer, 3.412 * (66 / 20)), "EER = 3.412 COP");
  assert.ok(near(r.cop_carnot, (20 + 459.67) / ((120 + 459.67) - (20 + 459.67))), "T_evap_R / (T_cond_R - T_evap_R)");
  assert.ok(near(r.cop_carnot, 4.7967, 1e-4), "~4.80 Carnot ceiling");
  assert.ok(near(r.eta_2nd, r.cop / r.cop_carnot), "second-law efficiency");
});

test("A COP above the Carnot limit for the temperatures is rejected as inconsistent", () => {
  assert.ok(compute({ h1_btulb: 104, h2_btulb: 105, h4_btulb: 38, tevap_f: 20, tcond_f: 120 }).error, "W=1 gives COP 66 > Carnot 4.8");
});

test("Guards: missing temps, non-positive RE or W, cond not above evap", () => {
  assert.ok(compute({ h1_btulb: 104, h2_btulb: 124, h4_btulb: 38, tevap_f: 20 }).error, "missing tcond refused");
  assert.ok(compute({ h1_btulb: 38, h2_btulb: 124, h4_btulb: 104, tevap_f: 20, tcond_f: 120 }).error, "non-positive RE refused");
  assert.ok(compute({ h1_btulb: 104, h2_btulb: 104, h4_btulb: 38, tevap_f: 20, tcond_f: 120 }).error, "zero work refused");
  assert.ok(compute({ h1_btulb: 104, h2_btulb: 124, h4_btulb: 38, tevap_f: 120, tcond_f: 20 }).error, "cond below evap refused");
});
