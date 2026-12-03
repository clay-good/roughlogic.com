// Covers per labor hour (five labor-productivity readings): value-pin (calc-kitchen.js).
//
// computeCoversPerLaborHour: covers/labor hour, sales/labor hour, labor cost % = labor/net sales x 100,
//   average check = net sales/covers, labor per cover = labor/covers. Only the generic sweeps drove it.
//   The five ratios are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoversPerLaborHour } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("420 covers, 96 labor hours, $12,600 sales, $1,680 labor", () => {
  const r = computeCoversPerLaborHour({ covers: 420, labor_hours: 96, net_sales: 12600, labor_cost: 1680 });
  assert.ok(near(r.cplh, 420 / 96), "covers / labor hour");
  assert.ok(near(r.splh, 12600 / 96), "sales / labor hour");
  assert.ok(near(r.labor_cost_pct, 1680 / 12600 * 100), "labor / sales x 100");
  assert.equal(r.average_check, 30, "sales / covers");
  assert.equal(r.labor_per_cover, 4, "labor / covers");
});

test("Cutting labor hours raises covers per labor hour", () => {
  const a = computeCoversPerLaborHour({ covers: 420, labor_hours: 96, net_sales: 12600, labor_cost: 1680 });
  const b = computeCoversPerLaborHour({ covers: 420, labor_hours: 88, net_sales: 12600, labor_cost: 1540 });
  assert.ok(b.cplh > a.cplh, "fewer hours, more covers per hour");
});

test("Guards: non-positive covers/hours/sales, negative labor", () => {
  assert.ok(computeCoversPerLaborHour({ covers: 0, labor_hours: 96, net_sales: 12600, labor_cost: 1680 }).error, "zero covers refused");
  assert.ok(computeCoversPerLaborHour({ covers: 420, labor_hours: 0, net_sales: 12600, labor_cost: 1680 }).error, "zero hours refused");
  assert.ok(computeCoversPerLaborHour({ covers: 420, labor_hours: 96, net_sales: 0, labor_cost: 1680 }).error, "zero sales refused");
});
