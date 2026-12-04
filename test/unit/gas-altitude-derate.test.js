// Gas appliance altitude derate (NFPA 54 / IFGC): value-pin (calc-gas.js).
//
// computeGasAltitudeDerate: above the 2000 ft threshold, derate 4% per 1000 ft measured from SEA LEVEL;
//   factor = max(0, 1 - (derate%/100) x elevation/1000); at or below the threshold no derate. Authored
//   from the NFPA 54 / IFGC derate rule, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasAltitudeDerate as compute } from "../../calc-gas.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100,000 BTU/hr at 5000 ft derates 20% to 80,000", () => {
  const r = compute({ nameplate_input_btuh: 100000, elevation_ft: 5000, derate_pct_per_1000: 4, threshold_ft: 2000 });
  assert.ok(near(r.steps_1000, 5), "5000 / 1000, measured from sea level");
  assert.ok(near(r.factor, 0.8), "1 - 0.04 * 5");
  assert.ok(near(r.derated_input_btuh, 80000), "100000 * 0.8");
  assert.equal(r.needs_kit, true, "above 2000 ft");
});

test("at or below the 2000 ft threshold there is no derate", () => {
  const r = compute({ nameplate_input_btuh: 100000, elevation_ft: 1500, derate_pct_per_1000: 4, threshold_ft: 2000 });
  assert.ok(near(r.steps_1000, 0));
  assert.ok(near(r.factor, 1));
  assert.ok(near(r.derated_input_btuh, 100000), "no derate");
  assert.equal(r.needs_kit, false);
});

test("the factor is floored at zero", () => {
  const r = compute({ nameplate_input_btuh: 100000, elevation_ft: 30000, derate_pct_per_1000: 4, threshold_ft: 2000 });
  assert.ok(near(r.factor, 0), "1 - 0.04*30 = -0.2, floored to 0");
  assert.ok(near(r.derated_input_btuh, 0));
});
