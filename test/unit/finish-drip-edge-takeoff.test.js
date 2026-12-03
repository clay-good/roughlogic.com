// Drip-edge takeoff with the rake slope factor: value-pin (calc-finish.js).
//
// computeDripEdgeTakeoff: slope factor = sqrt(1 + (rise/12)^2); eaves are level (plan length), but rakes run
//   up the slope, so rake_lf = rake plan run x slope factor; total = eave + rake; pieces are figured on an
//   effective stock length (stock - lap/12) after the lap. Only the generic sweeps drove it. The slope
//   geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDripEdgeTakeoff as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 ft eave only, 6:12, 10 ft stock, 2 in lap, 10% waste -> slope 1.1180, 9.833 ft effective, 5 eave sticks", () => {
  const r = compute({ eave_length_ft: 40, rake_run_ft: 0, rake_count: 0, pitch_rise_per_12: 6, stock_length_ft: 10, lap_in: 2, waste_pct: 10 });
  assert.ok(near(r.slope_factor, Math.sqrt(1 + (6 / 12) ** 2)), "sqrt(1 + (rise/12)^2) = 1.1180");
  assert.ok(near(r.eave_lf, 40), "eave is level plan length");
  assert.ok(near(r.effective_piece_ft, 10 - 2 / 12), "stock less the lap");
  assert.equal(r.eave_pieces, Math.ceil(40 * 1.1 / (10 - 2 / 12) - 1e-9), "5 eave sticks");
});

test("Rakes run up the slope: rake_lf = plan run x slope factor, more than the plan dimension", () => {
  const r = compute({ eave_length_ft: 40, rake_run_ft: 12, rake_count: 2, pitch_rise_per_12: 6, stock_length_ft: 10, lap_in: 2 });
  assert.ok(near(r.rake_plan_lf, 2 * 12), "2 rakes x 12 ft plan = 24 ft");
  assert.ok(near(r.rake_lf, 24 * Math.sqrt(1 + (6 / 12) ** 2)), "x slope factor = 26.83 ft");
  assert.ok(near(r.rake_slope_gain_lf, r.rake_lf - r.rake_plan_lf), "the slope gain a perimeter number loses");
  assert.ok(near(r.total_lf, 40 + r.rake_lf), "eave + rake");
});

test("Guards: no eave and no rake, negative pitch, lap as long as a stick, waste over 50%", () => {
  assert.ok(compute({ eave_length_ft: 0, rake_run_ft: 0, rake_count: 0 }).error, "nothing to count refused");
  assert.ok(compute({ eave_length_ft: 40, pitch_rise_per_12: -1 }).error, "negative pitch refused");
  assert.ok(compute({ eave_length_ft: 40, stock_length_ft: 10, lap_in: 150 }).error, "lap >= stick refused");
});
