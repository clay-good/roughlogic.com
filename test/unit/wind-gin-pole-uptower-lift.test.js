// Gin-pole / davit uptower lift statics: value-pin (calc-wind.js).
//
// computeGinPoleUptowerLift: a sheave at the pole head carries the vector sum of two line tensions, each
//   equal to the weight, so the resultant = 2 W cos(beta/2) (exactly 2 W with a vertical haul line);
//   head horizontal = W sin(beta), head vertical = W (1 + cos(beta)); hauling directly at angle theta
//   pulls W / cos(theta). Authored from statics, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGinPoleUptowerLift as compute } from "../../calc-wind.js";

const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a vertical haul line doubles the load at the head", () => {
  const r = compute({ component_weight_lb: 2000, haul_angle_deg: 0, pole_length_ft: 10, mount_rated_lb: 5000, hauled_line_angle_deg: 30 });
  assert.ok(near(r.head_resultant_lb, 4000), "2 W cos(0)");
  assert.ok(near(r.resultant_multiple, 2), "twice the part weight");
  assert.ok(near(r.head_horizontal_lb, 0), "W sin(0)");
  assert.ok(near(r.max_component_lb, 5000 / 2), "mount_rated / (2 cos(0))");
});

test("opening the haul line to 60 deg lowers the resultant but raises the base moment", () => {
  const r = compute({ component_weight_lb: 2000, haul_angle_deg: 60, pole_length_ft: 10, mount_rated_lb: 5000, hauled_line_angle_deg: 30 });
  assert.ok(near(r.head_resultant_lb, 2 * 2000 * Math.cos(30 * Math.PI / 180)), "~3464 lb, below the 4000 vertical case");
  assert.ok(near(r.head_horizontal_lb, 2000 * Math.sin(60 * Math.PI / 180)), "~1732 lb");
  assert.ok(near(r.head_vertical_lb, 2000 * (1 + Math.cos(60 * Math.PI / 180))), "3000 lb");
  assert.ok(near(r.mount_moment_ftlb, 2000 * Math.sin(60 * Math.PI / 180) * 10), "horizontal x pole length");
});

test("the direct-haul configuration pulls W / cos(theta)", () => {
  const r = compute({ component_weight_lb: 2000, haul_angle_deg: 0, pole_length_ft: 10, mount_rated_lb: 5000, hauled_line_angle_deg: 30 });
  assert.ok(near(r.direct_line_pull_lb, 2000 / Math.cos(30 * Math.PI / 180)), "~2309 lb");
  assert.ok(near(r.direct_side_load_lb, (2000 / Math.cos(30 * Math.PI / 180)) * Math.sin(30 * Math.PI / 180)));
  assert.ok(near(r.angle_premium_lb, 2000 / Math.cos(30 * Math.PI / 180) - 2000), "the one-over-cosine premium");
});
