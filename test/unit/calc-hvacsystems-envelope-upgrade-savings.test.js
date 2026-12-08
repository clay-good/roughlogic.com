// spec-v2033 envelope-upgrade-savings, authored from the degree-day method, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeEnvelopeUpgradeSavings } from "../../calc-hvacsystems.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ": " + a + " vs " + b);

test("envelope-upgrade-savings: single-pane to low-e windows", () => {
  // dU = 0.8. Heat 150 x 0.8 x 5,000 x 24 = 14,400,000 Btu = 14.4 MMBtu; / (0.8 x 100,000) = 180 therms x $1.40 = $252.
  // Cooling 150 x 0.8 x 1,000 x 24 = 2,880,000 Btu / 14 = 205,714 Wh = 205.714 kWh x $0.16 = $32.914.
  const r = computeEnvelopeUpgradeSavings({});
  near(r.heat_saved_mmbtu, 14.4, 1e-9, "MMBtu");
  near(r.fuel_units_saved, 180, 1e-9, "therms");
  near(r.heating_savings, 252, 1e-9, "heating $");
  near(r.cooling_kwh_saved, 205.7143, 1e-4, "kWh");
  near(r.cooling_savings, 32.9143, 1e-4, "cooling $");
  near(r.annual_savings, 284.9143, 1e-4, "total");
  // $9,000 / $284.914 = 31.588 years.
  near(r.payback_years, 31.5884, 1e-4, "payback");
});

test("envelope-upgrade-savings: a heat pump COP of 2.5 on electricity", () => {
  // 14.4e6 Btu / (2.5 x 3,412) = 1,688.16 kWh.
  const r = computeEnvelopeUpgradeSavings({ heating_eff: 2.5, btu_per_unit: 3412, fuel_price: 0.16 });
  near(r.fuel_units_saved, 1688.159, 0.001, "kWh heat");
});

test("envelope-upgrade-savings: no project cost means no payback, and a worse U is refused", () => {
  assert.equal(computeEnvelopeUpgradeSavings({ project_cost: 0 }).payback_years, null);
  assert.ok("error" in computeEnvelopeUpgradeSavings({ u_factor_new: 1.2 }));
});
