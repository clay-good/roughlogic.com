// Ramp detail check: value-pin (calc-accessibility.js).
//
// computeRampDetailCheck: 2010 ADA 405. Cross slope 1:48 maximum (405.3). Clear width 36 in minimum,
//   measured BETWEEN handrails where provided, so rail intrusion comes off the slab (405.5). Landings
//   are 60 in long minimum and as wide as the widest run (405.7); a direction change needs 60 x 60 in.
//   Edge protection is required on each side (405.9). Only the generic sweeps drove it. The 1:48 cross
//   slope, the between-rails width, the landing rule, and the edge requirement are authored here from
//   the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRampDetailCheck } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Cross slope 1:48 passes (~2.08%); 1:40 is too steep", () => {
  const ok = computeRampDetailCheck({ cross_slope_ratio: 48, clear_width_in: 48, handrails: "no", landing_length_in: 60, landing_width_in: 60, run_width_in: 48, changes_direction: "no", edge_protection: "curb-or-barrier" });
  assert.ok(ok.cross_slope_ok, "1:48 is the maximum");
  assert.ok(near(ok.cross_slope_pct, 100 / 48), "about 2.08%");
  assert.ok(ok.passes);
  const steep = computeRampDetailCheck({ cross_slope_ratio: 40, clear_width_in: 48, handrails: "no", landing_length_in: 60, landing_width_in: 48, run_width_in: 48, changes_direction: "no", edge_protection: "curb-or-barrier" });
  assert.ok(!steep.cross_slope_ok, "1:40 is steeper than 1:48");
});

test("Handrails are measured between them: a 36 in ramp with 6 in of rail nets 30 in", () => {
  const r = computeRampDetailCheck({ cross_slope_ratio: 48, clear_width_in: 36, handrails: "yes", handrail_intrusion_in: 6, landing_length_in: 60, landing_width_in: 60, run_width_in: 36, changes_direction: "no", edge_protection: "curb-or-barrier" });
  assert.ok(near(r.effective_width_in, 30), "36 - 6");
  assert.ok(!r.width_ok && near(r.width_deficit_in, 6), "30 < 36");
  assert.ok(r.handrails_cost_compliance, "the ramp is >= 36 but the rails took it under");
  assert.ok(near(r.width_needed_between_rails_in, 42), "36 + 6 of slab");
});

test("A direction-change landing must be 60 x 60", () => {
  const r = computeRampDetailCheck({ cross_slope_ratio: 48, clear_width_in: 48, handrails: "no", landing_length_in: 60, landing_width_in: 48, run_width_in: 36, changes_direction: "yes", edge_protection: "curb-or-barrier" });
  assert.equal(r.required_landing_length_in, 60);
  assert.equal(r.required_landing_width_in, 60, "turn forces 60 in over the 36 in run width");
  assert.ok(r.turn_drives_width && !r.landing_width_ok, "48 < 60");
});

test("Edge protection: 'none' fails; a curb or barrier satisfies it", () => {
  const none = computeRampDetailCheck({ cross_slope_ratio: 48, clear_width_in: 48, handrails: "no", landing_length_in: 60, landing_width_in: 48, run_width_in: 48, changes_direction: "no", edge_protection: "none" });
  assert.ok(!none.edge_ok && !none.passes, "a handrail is not edge protection");
  assert.ok(computeRampDetailCheck({ cross_slope_ratio: 0, clear_width_in: 48, handrails: "no", landing_length_in: 60, landing_width_in: 48, run_width_in: 48, edge_protection: "none" }).error, "zero cross-slope ratio refused");
  assert.ok(computeRampDetailCheck({ cross_slope_ratio: 48, clear_width_in: 0, handrails: "no", landing_length_in: 60, landing_width_in: 48, run_width_in: 48, edge_protection: "none" }).error, "zero width refused");
});
