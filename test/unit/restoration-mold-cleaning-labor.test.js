// Mold source-removal cleaning labor (IICRC S520): value-pin (calc-restoration.js).
//
// computeMoldCleaningLabor: labor_hours = (affected_sf x passes) / production_sf_per_hr;
//   crew_hours = labor_hours / crew_size.
// Only the generic sweeps drove it. The area x passes / rate labor and the crew division are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMoldCleaningLabor } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500 sf, 100 sf/hr, 2 passes, crew of 2 -> 10 labor-hr, 5 crew-hr", () => {
  const r = computeMoldCleaningLabor({ affected_sf: 500, production_sf_per_hr: 100, passes: 2, crew_size: 2 });
  assert.ok(near(r.labor_hours, (500 * 2) / 100), "labor-hours = area x passes / rate");
  assert.equal(r.labor_hours, 10);
  assert.ok(near(r.crew_hours, 10 / 2), "crew-hours = labor-hours / crew");
  assert.equal(r.crew_hours, 5);
});

test("Labor scales with passes and inversely with the production rate", () => {
  const base = computeMoldCleaningLabor({ affected_sf: 500, production_sf_per_hr: 100, passes: 2, crew_size: 2 });
  const threePass = computeMoldCleaningLabor({ affected_sf: 500, production_sf_per_hr: 100, passes: 3, crew_size: 2 });
  const faster = computeMoldCleaningLabor({ affected_sf: 500, production_sf_per_hr: 200, passes: 2, crew_size: 2 });
  assert.ok(near(threePass.labor_hours / base.labor_hours, 3 / 2), "1.5x passes, 1.5x labor");
  assert.ok(near(faster.labor_hours, base.labor_hours / 2), "twice the rate, half the labor");
});

test("A bigger crew finishes the same labor in proportionally less time", () => {
  const two = computeMoldCleaningLabor({ affected_sf: 500, production_sf_per_hr: 100, passes: 2, crew_size: 2 });
  const four = computeMoldCleaningLabor({ affected_sf: 500, production_sf_per_hr: 100, passes: 2, crew_size: 4 });
  assert.equal(two.labor_hours, four.labor_hours, "same total labor-hours");
  assert.ok(near(four.crew_hours, two.crew_hours / 2), "twice the crew, half the elapsed time");
});

test("Guards: non-positive area/rate/crew, a pass count below 1, and a fractional crew", () => {
  assert.ok(computeMoldCleaningLabor({ affected_sf: 0, production_sf_per_hr: 100, passes: 2, crew_size: 2 }).error, "zero area refused");
  assert.ok(computeMoldCleaningLabor({ affected_sf: 500, production_sf_per_hr: 100, passes: 0, crew_size: 2 }).error, "zero passes refused");
  assert.ok(computeMoldCleaningLabor({ affected_sf: 500, production_sf_per_hr: 100, passes: 2, crew_size: 2.5 }).error, "fractional crew refused");
});
