// Draft-hood dilution ratio from flue O2 before and after: value-pin (calc-hvacservice.js).
//
// computeDraftHoodDilution: dilution with room air (20.9% O2) raises the measured O2. The dilution
//   ratio = (20.9 - O2_appliance) / (20.9 - O2_diluted); the dilution-air fraction =
//   (O2_diluted - O2_appliance) / (20.9 - O2_appliance) x 100; a CO/efficiency reading in the diluted
//   stream reads 1/ratio of the true value. Only the generic sweeps drove it. The oxygen balance is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDraftHoodDilution } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5% at the appliance, 13% diluted -> ratio (20.9-5)/(20.9-13)", () => {
  const r = computeDraftHoodDilution({ appliance_o2_pct: 5, diluted_o2_pct: 13 });
  assert.ok(near(r.dilution_ratio, (20.9 - 5) / (20.9 - 13)), "ratio = (20.9 - Oa) / (20.9 - Od)");
  assert.ok(near(r.dilution_air_fraction_pct, (13 - 5) / (20.9 - 5) * 100), "dilution-air fraction");
  assert.ok(near(r.co_read_fraction_pct, 1 / r.dilution_ratio * 100), "diluted reading = 1/ratio of true");
});

test("More dilution raises the ratio and lowers the read-back fraction", () => {
  const light = computeDraftHoodDilution({ appliance_o2_pct: 5, diluted_o2_pct: 10 });
  const heavy = computeDraftHoodDilution({ appliance_o2_pct: 5, diluted_o2_pct: 16 });
  assert.ok(heavy.dilution_ratio > light.dilution_ratio, "more room air, larger ratio");
  assert.ok(heavy.co_read_fraction_pct < light.co_read_fraction_pct, "and the diluted CO reads a smaller fraction of true");
});

test("Guards: O2 out of [0,20.9), diluted not above appliance (swapped sample points)", () => {
  assert.ok(computeDraftHoodDilution({ appliance_o2_pct: 21, diluted_o2_pct: 13 }).error, "appliance O2 >= 20.9 refused");
  assert.ok(computeDraftHoodDilution({ appliance_o2_pct: 5, diluted_o2_pct: 20.9 }).error, "diluted O2 >= 20.9 refused");
  assert.ok(computeDraftHoodDilution({ appliance_o2_pct: 13, diluted_o2_pct: 5 }).error, "diluted not above appliance refused");
  assert.ok(computeDraftHoodDilution({ appliance_o2_pct: -1, diluted_o2_pct: 13 }).error, "negative O2 refused");
});
