// spec-v2053 ac-energy-use: reference suite. Values worked by hand from the
// definitions (1 ton = 12,000 Btu/hr; SEER2 in Btu/Wh), not from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAcEnergyUse } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("ac-energy-use: 3 tons at 13.4 SEER2, 8 hours, 17 cents", () => {
  const r = computeAcEnergyUse({ tons: 3, seer2: 13.4, hours_per_day: 8, rate_cents_per_kwh: 17 });
  near(r.kw, 2.6865672); near(r.kwh_per_day, 21.4925373); near(r.kwh_per_month, 644.7761194);
  near(r.cost_per_day, 3.6537313); near(r.cost_per_month, 109.6119403);
});

test("ac-energy-use: 2 tons at 16 SEER2 for 10 hours is 15 kWh", () => {
  const r = computeAcEnergyUse({ tons: 2, seer2: 16, hours_per_day: 10 });
  near(r.kw, 1.5); near(r.kwh_per_day, 15); assert.equal(r.cost_per_day, null);
});

test("ac-energy-use: a missing size is refused", () => {
  assert.ok("error" in computeAcEnergyUse({}));
});
