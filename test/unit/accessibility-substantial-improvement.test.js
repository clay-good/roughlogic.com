// Substantial improvement: value-pin (calc-accessibility.js).
//
// computeSubstantialImprovement: 44 CFR 59.1 defines substantial improvement as work whose cost equals
//   or exceeds 50% of the market value of the STRUCTURE (not the property -- land is excluded) before
//   construction. Code-correction work identified by the official is excluded, and alteration of a
//   historic structure does not count. A lower local threshold or a cumulative period is permitted.
//   Only the generic sweeps drove it. The 50% rule, the structure-not-property denominator, and the
//   exclusions are authored here from the regulation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSubstantialImprovement } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$95k on a $180k structure = 52.8% -> triggers; land is not in the denominator", () => {
  const r = computeSubstantialImprovement({ market_value: 180000, improvement_cost: 95000, land_value: 220000, threshold_pct: 50, historic_structure: "no" });
  assert.ok(near(r.threshold, 90000), "50% of 180,000");
  assert.ok(near(r.ratio_pct, 95000 / 180000 * 100), "~52.8% of the structure");
  assert.ok(r.single_triggers && r.triggers);
  assert.ok(near(r.property_value, 400000), "structure + land");
  assert.ok(near(r.wrong_ratio_pct, 95000 / 400000 * 100), "~23.75% against the whole property");
  assert.ok(near(r.land_share_pct, 55), "220,000 / 400,000");
});

test("Code-correction exclusion lowers countable cost; a lower threshold is permitted", () => {
  const ex = computeSubstantialImprovement({ market_value: 180000, improvement_cost: 95000, excluded_code_cost: 10000, threshold_pct: 50 });
  assert.ok(near(ex.countable_cost, 85000), "95,000 - 10,000");
  assert.ok(!ex.single_triggers, "85,000 < 90,000");
  const low = computeSubstantialImprovement({ market_value: 180000, improvement_cost: 50000, threshold_pct: 25 });
  assert.ok(near(low.threshold, 45000), "25% of 180,000");
  assert.ok(low.triggers, "50,000 >= 45,000");
});

test("Cumulative prior work can trigger alone; a historic structure is excluded", () => {
  const cum = computeSubstantialImprovement({ market_value: 180000, improvement_cost: 40000, prior_costs: 60000, threshold_pct: 50 });
  assert.ok(!cum.single_triggers && cum.cumulative_triggers && cum.cumulative_only, "100,000 cumulative over 90,000");
  const hist = computeSubstantialImprovement({ market_value: 180000, improvement_cost: 95000, threshold_pct: 50, historic_structure: "yes" });
  assert.ok(hist.historic_excluded && !hist.triggers, "historic alteration does not count");
});

test("Guards: non-positive market value, threshold out of range, excluded over total", () => {
  assert.ok(computeSubstantialImprovement({ market_value: 0, improvement_cost: 50000 }).error, "zero structure value refused");
  assert.ok(computeSubstantialImprovement({ market_value: 180000, improvement_cost: 50000, threshold_pct: 150 }).error, "threshold over 100 refused");
  assert.ok(computeSubstantialImprovement({ market_value: 180000, improvement_cost: 50000, excluded_code_cost: 60000 }).error, "excluded over total refused");
});
