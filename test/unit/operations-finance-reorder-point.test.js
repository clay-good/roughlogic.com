import test from "node:test";
import assert from "node:assert/strict";
import { computeReorderPoint as compute } from "../../calc-operations-finance.js";

// Expected values authored from the service-level reorder-point model:
// reorder_point = avg_daily_demand x lead_time + safety_stock, where
// safety_stock = z x demand_sd x sqrt(lead_time) and z is the inverse-normal
// z-score of the service level (95% -> 1.645, 99% -> 2.326). The buffer scales
// with sqrt(lead_time) and with z.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100/day, 9-day lead, sd 20, 95% service", () => {
  const r = compute({ avg_daily_demand: 100, lead_time_days: 9, demand_sd: 20, service_level_pct: 95 });
  assert.ok(Math.abs(r.z - 1.645) < 1e-3); // standard 95% z-score
  assert.ok(near(r.safety_stock, r.z * 20 * Math.sqrt(9))); // z * sd * sqrt(lt) ~ 98.69
  assert.ok(near(r.reorder_point, 100 * 9 + r.safety_stock)); // 900 + buffer ~ 998.69
});

test("raising service from 95% to 99% grows the buffer by the z ratio (~40%)", () => {
  const r95 = compute({ avg_daily_demand: 100, lead_time_days: 9, demand_sd: 20, service_level_pct: 95 });
  const r99 = compute({ avg_daily_demand: 100, lead_time_days: 9, demand_sd: 20, service_level_pct: 99 });
  assert.ok(Math.abs(r99.z - 2.326) < 1e-3); // standard 99% z-score
  // Safety stock ratio equals the z ratio (same sd and lead time).
  assert.ok(near(r99.safety_stock / r95.safety_stock, r99.z / r95.z));
  assert.ok(Math.abs(r99.safety_stock / r95.safety_stock - 1) > 0.4); // ~41% more
});
