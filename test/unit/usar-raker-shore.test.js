// FEMA US&R raker shore: value-pin (calc-usar.js).
//
// computeUsrRakerShore: a raker braces a damaged wall by pushing back partway up. The guides design for 10% of
//   the tributary wall + roof weight where an aftershock is expected, 2% where none is. The geometry is a right
//   triangle: axial = design force / cos(angle), vertical kick = design force x tan(angle), base = insertion /
//   tan(angle). The field rule is 17 in per ft of insertion at 45 deg, 14 in at 60. Ratings: SOG 2021 4,000 lb
//   single / 8,000 lb pair, FOG 2006 2,500 lb. Collapse zone 1.25-1.5 x wall height. Expected values authored
//   from the published method and trigonometry, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeUsrRakerShore as compute } from "../../calc-usar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const DEG = Math.PI / 180;

test("125 psf wall, 14 ft tall, 8 ft spacing, 45 deg, aftershock expected", () => {
  const r = compute({ wall_psf: 125, wall_height_ft: 14, raker_spacing_ft: 8, roof_depth_ft: 10, roof_psf: 15, insertion_height_ft: 12, raker_angle_deg: 45, aftershock_expected: "yes" });
  assert.ok(near(r.wall_weight_lb, 125 * 14 * 8), "wall unit wt x height x spacing = 14,000 lb");
  assert.ok(near(r.roof_weight_lb, 15 * 10 * 8), "roof psf x depth x spacing = 1,200 lb");
  assert.ok(near(r.tributary_weight_lb, 14000 + 1200), "15,200 lb in the raker's tributary width");
  assert.ok(near(r.design_fraction, 0.10), "aftershock -> 10% of the weight");
  assert.ok(near(r.design_force_lb, 0.10 * 15200), "1,520 lb horizontal");
  assert.ok(near(r.axial_force_lb, 1520 / Math.cos(45 * DEG)), "axial = force / cos(45)");
  assert.ok(near(r.vertical_kick_lb, 1520 * Math.tan(45 * DEG)), "kick = force x tan(45) = 1,520 lb");
  assert.ok(near(r.base_distance_in, 12 * 12 / Math.tan(45 * DEG)), "base = insertion / tan(45) = 144 in");
  assert.ok(near(r.rule_in_per_ft, 17), "45 deg field rule is 17 in per ft");
  assert.ok(near(r.rule_length_in, 17 * 12), "204 in rule-of-thumb length");
  assert.equal(r.sog_single_ok, true, "1,520 lb within the 4,000 lb SOG rating");
  assert.ok(near(r.collapse_zone_max_ft, 1.5 * 14), "collapse zone out to 1.5 x wall height");
});

test("no aftershock drops the design fraction to 2%", () => {
  const r = compute({ wall_psf: 125, wall_height_ft: 14, raker_spacing_ft: 8, roof_depth_ft: 10, roof_psf: 15, insertion_height_ft: 12, raker_angle_deg: 45, aftershock_expected: "no" });
  assert.ok(near(r.design_fraction, 0.02), "2% floor where no aftershock is expected");
  assert.ok(near(r.design_force_lb, 0.02 * 15200), "304 lb");
});

test("the 60 deg field rule is 14 in per ft of insertion", () => {
  const r = compute({ wall_psf: 125, wall_height_ft: 14, raker_spacing_ft: 8, insertion_height_ft: 12, raker_angle_deg: 60 });
  assert.ok(near(r.rule_in_per_ft, 14), "60 deg rule is 14 in per ft");
});
