// spec-v2037 labor-hours-estimate, authored from the production-rate arithmetic, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeLaborHoursEstimate } from "../../calc-cross.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ": " + a + " vs " + b);

test("labor-hours-estimate: 2,000 sq ft of flooring", () => {
  // 25 x 0.85 = 21.25 effective units per worker-hour; 2,000 / 21.25 = 94.1176 worker-hours.
  // Crew of 2: 47.0588 crew-hours; / 8 = 5.882 days -> book 6. Cost 94.1176 x $45 = $4,235.29 ($2.1176 per unit).
  const r = computeLaborHoursEstimate({ units_per_worker_hour: 25 });
  near(r.worker_hours, 94.1176, 1e-4, "worker-hours");
  near(r.crew_hours, 47.0588, 1e-4, "crew-hours");
  near(r.work_days, 5.88235, 1e-5, "days");
  assert.equal(r.full_days, 6);
  near(r.labor_cost, 4235.2941, 1e-4, "cost");
  near(r.unit_labor_cost, 2.11765, 1e-5, "per unit");
});

test("labor-hours-estimate: more workers shorten the days, not the hours", () => {
  const two = computeLaborHoursEstimate({ units_per_worker_hour: 25, crew_size: 2 });
  const four = computeLaborHoursEstimate({ units_per_worker_hour: 25, crew_size: 4 });
  near(four.worker_hours, two.worker_hours, 1e-9, "same hours");
  near(four.work_days * 2, two.work_days, 1e-9, "half the days");
  assert.ok("error" in computeLaborHoursEstimate({ units_per_worker_hour: 25, crew_size: 1.5 }));
  // The rate is the crew's own: none is assumed (2026-12-12).
  assert.match(computeLaborHoursEstimate({}).error, /Enter the production rate/);
});
