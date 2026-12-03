// Fryer oil turnover: value-pin (calc-kitchen.js).
//
// computeFryerOilTurnover: daily oil loss = daily product x absorption fraction; turnover days = vat
//   capacity / daily loss; annual oil = daily loss x operating days; annual cost = annual oil x price;
//   vat charges per year = annual oil / vat capacity. Only the generic sweeps drove it. The absorption
//   loss and the turnover/charge ratios are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFryerOilTurnover } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 lb vat, 200 lb/day product, 12% absorption, 360 days, $0.80/lb", () => {
  const r = computeFryerOilTurnover({ vat_capacity_lb: 100, daily_product_lb: 200, absorption_fraction: 0.12, operating_days: 360, oil_price_per_lb: 0.80 });
  assert.ok(near(r.daily_oil_loss_lb, 200 * 0.12), "loss = product x absorption");
  assert.equal(r.daily_oil_loss_lb, 24);
  assert.ok(near(r.turnover_days, 100 / 24), "vat / daily loss");
  assert.ok(near(r.annual_oil_lb, 24 * 360), "daily loss x days");
  assert.ok(near(r.annual_cost, 24 * 360 * 0.80), "annual oil x price");
  assert.ok(near(r.vat_charges_per_year, (24 * 360) / 100), "annual oil / vat");
});

test("More throughput shortens turnover and raises annual oil", () => {
  const a = computeFryerOilTurnover({ vat_capacity_lb: 100, daily_product_lb: 200, absorption_fraction: 0.12 });
  const b = computeFryerOilTurnover({ vat_capacity_lb: 100, daily_product_lb: 400, absorption_fraction: 0.12 });
  assert.ok(b.turnover_days < a.turnover_days, "more product, faster turnover");
  assert.ok(near(b.annual_oil_lb, a.annual_oil_lb * 2), "double product, double oil");
});

test("Guards: non-positive vat/product, absorption outside (0,1]", () => {
  assert.ok(computeFryerOilTurnover({ vat_capacity_lb: 0, daily_product_lb: 200, absorption_fraction: 0.12 }).error, "zero vat refused");
  assert.ok(computeFryerOilTurnover({ vat_capacity_lb: 100, daily_product_lb: 0, absorption_fraction: 0.12 }).error, "zero product refused");
  assert.ok(computeFryerOilTurnover({ vat_capacity_lb: 100, daily_product_lb: 200, absorption_fraction: 1.5 }).error, "absorption over 1 refused");
});
