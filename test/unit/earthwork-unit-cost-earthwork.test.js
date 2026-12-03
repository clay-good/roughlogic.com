// Earthwork unit cost from hourly cost / production: value-pin (calc-earthwork.js).
//
// computeUnitCostEarthwork: hourly cost = equipment + operator + support ($/hr); unit cost =
//   hourly cost / production (cy/hr); total = unit cost x total cy (null when no quantity given).
//   Only the generic sweeps drove it. The cost build-up and the per-cy division are authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeUnitCostEarthwork } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$150 equip + $65 operator, 656 cy/hr -> $215/hr, ~$0.328/cy, null total with no quantity", () => {
  const r = computeUnitCostEarthwork({ equipment_rate_per_hr: 150, operator_rate_per_hr: 65, support_rate_per_hr: 0, production_cy_per_hr: 656, total_cy: 0 });
  assert.equal(r.hourly_cost, 215, "equip + operator + support");
  assert.ok(near(r.unit_cost_per_cy, 215 / 656), "unit = hourly / production");
  assert.equal(r.total_cost, null, "no quantity -> null total");
});

test("A quantity gives the total cost; support rate adds to the hourly", () => {
  const r = computeUnitCostEarthwork({ equipment_rate_per_hr: 150, operator_rate_per_hr: 65, support_rate_per_hr: 40, production_cy_per_hr: 656, total_cy: 1000 });
  assert.equal(r.hourly_cost, 255, "support rolls into the hourly cost");
  assert.ok(near(r.total_cost, (255 / 656) * 1000), "total = unit x quantity");
});

test("Low production drives up the unit cost (the lever)", () => {
  const good = computeUnitCostEarthwork({ equipment_rate_per_hr: 150, operator_rate_per_hr: 65, production_cy_per_hr: 656 });
  const poor = computeUnitCostEarthwork({ equipment_rate_per_hr: 150, operator_rate_per_hr: 65, production_cy_per_hr: 328 });
  assert.ok(near(poor.unit_cost_per_cy, good.unit_cost_per_cy * 2), "half the production, double the unit cost");
});

test("Guards: non-positive production, negative rates or quantity", () => {
  assert.ok(computeUnitCostEarthwork({ production_cy_per_hr: 0 }).error, "zero production refused");
  assert.ok(computeUnitCostEarthwork({ equipment_rate_per_hr: -1, production_cy_per_hr: 656 }).error, "negative equip rate refused");
  assert.ok(computeUnitCostEarthwork({ production_cy_per_hr: 656, total_cy: -1 }).error, "negative quantity refused");
});
