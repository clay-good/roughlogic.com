// HDD bend radius and setback: value-pin (calc-trenchless.js).
//
// computeHddBendRadius: pipe min radius = radius-per-inch x diameter; the governing radius is
//   the larger of pipe and rod minimums; a sag bend from the entry angle to horizontal consumes
//   R sin(theta) of run and gains R(1 - cos(theta)) of depth; any shortfall is made up on the
//   entry tangent at run = shortfall / tan(theta). Authored from the bend geometry, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHddBendRadius as compute } from "../../calc-trenchless.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12 in pipe at 100 ft/in, 150 ft rod radius, 12 deg entry, 20 ft depth, 300 ft setback", () => {
  const r = compute({ pipe_diameter_in: 12, radius_per_inch_ft: 100, rod_min_radius_ft: 150, entry_angle_deg: 12, required_depth_ft: 20, available_setback_ft: 300 });
  const th = 12 * Math.PI / 180;
  assert.ok(near(r.pipe_min_radius_ft, 100 * 12), "1200 ft");
  assert.ok(near(r.governing_radius_ft, 1200), "the pipe wants more than the rod");
  assert.equal(r.governs, "the product pipe");
  assert.ok(near(r.sag_run_ft, 1200 * Math.sin(th)), "R sin(theta) ~ 249.5 ft");
  assert.ok(near(r.sag_depth_ft, 1200 * (1 - Math.cos(th))), "R(1-cos) ~ 26.2 ft");
  assert.equal(r.depth_short_ft, 0, "the sag bend already passes 20 ft");
  assert.ok(near(r.run_to_depth_ft, 1200 * Math.sin(th)));
  assert.equal(r.setback_ok, true, "300 ft reaches it");
  assert.ok(near(r.rod_ratio, 1200 / 150), "8x");
});

test("laid out on the rod radius the pipe would govern anyway", () => {
  const r = compute({ pipe_diameter_in: 12, radius_per_inch_ft: 100, rod_min_radius_ft: 2000, entry_angle_deg: 12, required_depth_ft: 20, available_setback_ft: 300 });
  assert.equal(r.governs, "the drill rod", "2000 > 1200, so the rod governs here");
});
