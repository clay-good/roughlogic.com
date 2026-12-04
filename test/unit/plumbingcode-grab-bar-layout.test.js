// Grab bar layout screen (2010 ADA Standards 604.5 / 609): value-pin (calc-plumbingcode.js).
//
// computeGrabBarLayout: 609.4 sets the bar 33-36 in to the top of the gripping surface; 604.5.1 sets
//   the side bar >= 42 in long, <= 12 in from the rear wall, and reaching >= 54 in from the rear wall;
//   604.5.2 sets the rear bar >= 36 in, extending >= 12 in toward the side wall and >= 24 in toward the
//   open side (so the two extensions must fit on the bar); 609.8 requires the bar and mounting to carry
//   250 lbf, and a standoff turns that pull into a prying moment P*standoff resolved over the fastener
//   spacing. Authored from the ADA Standards, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGrabBarLayout as compute } from "../../calc-plumbingcode.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a textbook-compliant layout passes", () => {
  const r = compute({ bar_height_in: 34, side_bar_length_in: 42, side_bar_from_rear_in: 12, rear_bar_length_in: 36, rear_toward_side_in: 12, rear_toward_open_in: 24, load_lb: 250 });
  assert.equal(r.height_ok, true, "34 in is inside 33-36");
  assert.equal(r.side_length_ok, true, "42 >= 42");
  assert.equal(r.side_position_ok, true, "12 <= 12 from rear");
  assert.equal(r.side_reach_in, 54, "12 + 42");
  assert.equal(r.side_reach_ok, true, "54 >= 54");
  assert.equal(r.rear_length_ok, true, "36 >= 36");
  assert.equal(r.rear_side_ok, true, "12 >= 12");
  assert.equal(r.rear_open_ok, true, "24 >= 24");
  assert.equal(r.rear_span_ok, true, "36 >= 12 + 24");
  assert.equal(r.layout_ok, true);
});

test("609.4 height window is 33-36 in; 32 and 37 fall outside", () => {
  assert.equal(compute({ bar_height_in: 32, side_bar_length_in: 42, rear_bar_length_in: 36 }).height_ok, false, "32 < 33");
  assert.equal(compute({ bar_height_in: 37, side_bar_length_in: 42, rear_bar_length_in: 36 }).height_ok, false, "37 > 36");
});

test("604.5.1 side bar must reach 54 in from the rear wall", () => {
  const r = compute({ bar_height_in: 34, side_bar_length_in: 42, side_bar_from_rear_in: 6, rear_bar_length_in: 36, rear_toward_side_in: 12, rear_toward_open_in: 24 });
  assert.equal(r.side_length_ok, true, "42 >= 42");
  assert.equal(r.side_reach_in, 48, "6 + 42");
  assert.equal(r.side_reach_ok, false, "48 < 54 even though the bar is long enough");
  assert.equal(r.layout_ok, false);
});

test("the rear-bar extensions must fit on the bar", () => {
  const r = compute({ bar_height_in: 34, side_bar_length_in: 42, side_bar_from_rear_in: 12, rear_bar_length_in: 36, rear_toward_side_in: 18, rear_toward_open_in: 24 });
  assert.equal(r.rear_length_ok, true, "36 >= 36");
  assert.equal(r.rear_side_ok, true, "18 >= 12");
  assert.equal(r.rear_open_ok, true, "24 >= 24");
  assert.equal(r.rear_span_needed_in, 42, "18 + 24");
  assert.equal(r.rear_span_ok, false, "36 < 42: the bar must grow");
  assert.equal(r.layout_ok, false);
});

test("609.8 load path: a 2 in standoff over 4 in spacing multiplies a 250 lb pull", () => {
  const r = compute({ bar_height_in: 34, side_bar_length_in: 42, side_bar_from_rear_in: 12, rear_bar_length_in: 36, rear_toward_side_in: 12, rear_toward_open_in: 24, load_lb: 250, standoff_in: 2, fastener_spacing_in: 4 });
  assert.ok(near(r.pull_out_lb, 250), "straight pull");
  assert.ok(near(r.prying_moment_inlb, 500), "250 * 2");
  assert.ok(near(r.fastener_force_lb, 125), "500 / 4");
  assert.ok(near(r.force_multiplier, 0.5), "2 / 4");
});
