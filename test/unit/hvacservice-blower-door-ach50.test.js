// Blower-door ACH50 and natural-infiltration spread: value-pin (calc-hvacservice.js).
//
// computeBlowerDoorAch50: ACH50 = CFM50 x 60 / conditioned volume (air changes per hour at 50 Pa).
//   Natural air change = ACH50 / N (LBL N-factor, default 17); cfm_nat = ach_nat x volume / 60.
//   Over an N low/high range, cfm_nat = CFM50 / N and the spread = N_high / N_low. Seasonal
//   infiltration energy = 1.08 x cfm_nat x 24 x HDD. Only the generic sweeps drove it. The
//   normalization and the LBL division are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBlowerDoorAch50 } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1200 CFM50, 24,000 ft^3 -> 3.0 ACH50, passes the 3.0 target", () => {
  const r = computeBlowerDoorAch50({ cfm50: 1200, volume_ft3: 24000, target_ach50: 3 });
  assert.ok(near(r.ach50, 1200 * 60 / 24000), "ACH50 = CFM50 x 60 / volume");
  assert.equal(r.ach50, 3);
  assert.equal(r.pass, true);
  assert.ok(near(r.ach_nat, 3 / 17), "natural ACH = ACH50 / N (default 17)");
  assert.ok(near(r.cfm_nat, (3 / 17) * 24000 / 60), "cfm_nat = ach_nat x volume / 60");
});

test("A tighter target fails the same house, and the natural figure uses the stated N", () => {
  const r = computeBlowerDoorAch50({ cfm50: 1200, volume_ft3: 24000, target_ach50: 2.5, n_factor: 20 });
  assert.equal(r.pass, false, "3.0 ACH50 exceeds a 2.5 target");
  assert.ok(near(r.ach_nat, 3 / 20), "N = 20 lowers the natural air change");
});

test("The N-factor range spreads the natural-infiltration figure (CFM50 / N)", () => {
  const r = computeBlowerDoorAch50({ cfm50: 1200, volume_ft3: 24000, n_factor_low: 10, n_factor_high: 30 });
  assert.equal(r.has_range, true);
  assert.ok(near(r.cfm_nat_low_n, 1200 / 10), "cold/windy/exposed: CFM50 / 10");
  assert.ok(near(r.cfm_nat_high_n, 1200 / 30), "mild/sheltered: CFM50 / 30");
  assert.ok(near(r.spread_ratio, 30 / 10), "spread = N_high / N_low = 3x");
});

test("Heating degree days give the seasonal infiltration energy (1.08 x cfm x 24 x HDD)", () => {
  const r = computeBlowerDoorAch50({ cfm50: 1200, volume_ft3: 24000, heating_degree_days: 5000 });
  assert.equal(r.has_hdd, true);
  assert.ok(near(r.infiltration_btu_per_year, 1.08 * r.cfm_nat * 24 * 5000), "sensible seasonal energy");
});

test("Guards: non-positive CFM50/volume/N/target, negative N range or inverted range, negative HDD", () => {
  assert.ok(computeBlowerDoorAch50({ cfm50: 0, volume_ft3: 24000 }).error, "zero CFM50 refused");
  assert.ok(computeBlowerDoorAch50({ cfm50: 1200, volume_ft3: 0 }).error, "zero volume refused");
  assert.ok(computeBlowerDoorAch50({ cfm50: 1200, volume_ft3: 24000, n_factor_low: 30, n_factor_high: 10 }).error, "inverted N range refused");
  assert.ok(computeBlowerDoorAch50({ cfm50: 1200, volume_ft3: 24000, heating_degree_days: -1 }).error, "negative HDD refused");
});
