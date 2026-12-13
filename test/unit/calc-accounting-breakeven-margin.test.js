import { test } from "node:test";
import assert from "node:assert/strict";
import { computeBreakeven } from "../../calc-accounting.js";

// spec-v2065: break-even revenue from the overhead and the gross margin.
test("spec-v2065: break-even revenue = fixed costs / margin", () => {
  const a = computeBreakeven({ fixed_costs: 50000, margin_pct: 30 });
  assert.ok(Math.abs(a.breakeven_revenue - 166666.6667) < 0.01);
  assert.equal(a.contribution_margin_ratio, 0.3);
  assert.equal(a.breakeven_units, undefined);
  assert.equal(computeBreakeven({ fixed_costs: 120000, margin_pct: 25 }).breakeven_revenue, 480000);
  // The same answer the unit method gives at that ratio: $20 price, $14 variable = 30%.
  const units = computeBreakeven({ fixed_costs: 50000, variable_cost_per_unit: 14, sale_price_per_unit: 20 });
  assert.ok(Math.abs(units.breakeven_revenue - a.breakeven_revenue) < 1e-6);
  // A unit price governs; the margin is not read.
  const u = computeBreakeven({ fixed_costs: 50000, variable_cost_per_unit: 8, sale_price_per_unit: 20, margin_pct: 30 });
  assert.ok(Math.abs(u.breakeven_units - 4166.6667) < 0.001);
  for (const bad of [0, 100, -5]) assert.match(computeBreakeven({ fixed_costs: 50000, margin_pct: bad }).error, /between 0 and 100/);
});
