// Premium-motor upgrade energy savings: value-pin (calc-electricalanalysis.js).
//
// computeMotorEfficiencyUpgradeSavings: input kW = HP * 0.746 * load / efficiency; saving = (old - new
//   input) * hours * rate. Only the generic sweeps drove it. Values authored from the motor-power
//   relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorEfficiencyUpgradeSavings as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 hp, 75% load, 90% -> 94.5%, 4000 h, $0.12/kWh", () => {
  const r = compute({ hp: 50, load: 0.75, eff_standard: 0.90, eff_premium: 0.945, hours: 4000, rate_kwh: 0.12 });
  const ks = 50 * 0.746 * 0.75 / 0.90;
  const kp = 50 * 0.746 * 0.75 / 0.945;
  assert.ok(near(r.kw_standard, ks), "input kW at the old efficiency");
  assert.ok(near(r.kw_premium, kp), "input kW at the new efficiency");
  assert.ok(near(r.kw_saved, ks - kp), "kW saved");
  assert.ok(near(r.annual_kwh_saved, (ks - kp) * 4000), "annual kWh");
  assert.ok(near(r.annual_saving, (ks - kp) * 4000 * 0.12), "annual dollars");
});

test("Guards: premium not above standard, rate entered as cents", () => {
  assert.ok(compute({ hp: 50, load: 0.75, eff_standard: 0.945, eff_premium: 0.90, hours: 4000, rate_kwh: 0.12 }).error, "premium must exceed standard");
  assert.ok(compute({ hp: 50, load: 0.75, eff_standard: 0.90, eff_premium: 0.945, hours: 4000, rate_kwh: 12 }).error, "rate as cents");
});
