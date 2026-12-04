import test from "node:test";
import assert from "node:assert/strict";
import { computeEoqOrderQuantity as compute } from "../../calc-operations-finance.js";

// Expected values authored from the Wilson economic-order-quantity model:
// EOQ = sqrt(2 D S / H), where D is annual demand, S the per-order cost, and H the
// per-unit annual holding cost. Orders per year = D / EOQ; the minimized total
// annual ordering-plus-holding cost is sqrt(2 D S H), and at the EOQ the ordering
// and holding costs are equal.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("D=10,000, S=$50, H=$4/unit/yr gives a 500-unit EOQ", () => {
  const D = 10000, S = 50, H = 4;
  const r = compute({ annual_demand: 10000, order_cost: 50, holding_cost: 4 });
  assert.ok(near(r.eoq, Math.sqrt(2 * D * S / H))); // 500
  assert.equal(r.eoq, 500);
  assert.ok(near(r.orders_per_year, D / 500)); // 20
  assert.ok(near(r.cycle_days, 365 / 20)); // 18.25 days
  assert.ok(near(r.total_annual, Math.sqrt(2 * D * S * H))); // 2000
  assert.equal(r.total_annual, 2000);
  // At the EOQ, annual ordering cost = holding cost = half the total.
  assert.ok(near((D / 500) * S, (500 / 2) * H)); // 1000 == 1000
});
