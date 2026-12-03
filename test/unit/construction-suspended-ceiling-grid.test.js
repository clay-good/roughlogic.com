// Suspended ceiling grid takeoff (2x4 lay-in): value-pin (calc-construction.js).
//
// computeSuspendedCeilingGrid gives the material takeoff for a standard 2x4 ft
// lay-in grid: panels = ceil(area / 8) (a 2x4 panel is 8 sf), main tee = area / 4
// (mains at 4 ft o.c.), cross tee = area / 2 (4-ft cross tees every 2 ft), wall
// angle = the room perimeter, and hangers = ceil(area / 16) (on the mains at 4 ft
// o.c.). Only the generic sweeps drove it. Every ratio is the standard 2x4 grid
// geometry, authored here from first principles, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSuspendedCeilingGrid } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Area = length x width; panels = ceil(area / 8) (a 2x4 panel is 8 sf)", () => {
  const r = computeSuspendedCeilingGrid({ room_length_ft: 24, room_width_ft: 40 });
  assert.ok(near(r.area_sf, 24 * 40), "960 sf");
  assert.equal(r.panels, Math.ceil(960 / 8), "ceil(960/8) = 120 panels");
  assert.equal(r.panels, 120, "120 panels");
});

test("Main tee = area / 4 (mains at 4 ft o.c.)", () => {
  const r = computeSuspendedCeilingGrid({ room_length_ft: 24, room_width_ft: 40 });
  assert.ok(near(r.main_tee_lf, 960 / 4), "960 / 4 = 240 LF");
  assert.ok(near(r.main_tee_lf, 240), "240 LF main tee");
});

test("Cross tee = area / 2, which is exactly twice the main-tee run", () => {
  const r = computeSuspendedCeilingGrid({ room_length_ft: 24, room_width_ft: 40 });
  assert.ok(near(r.cross_tee_lf, 960 / 2), "960 / 2 = 480 LF");
  assert.ok(near(r.cross_tee_lf, 480), "480 LF cross tee");
  assert.ok(near(r.cross_tee_lf, 2 * r.main_tee_lf), "cross tee = 2 x main tee");
});

test("Wall angle = the room perimeter", () => {
  const r = computeSuspendedCeilingGrid({ room_length_ft: 24, room_width_ft: 40 });
  assert.ok(near(r.wall_angle_lf, 2 * (24 + 40)), "2 x (24 + 40) = 128 LF");
  assert.ok(near(r.wall_angle_lf, 128), "128 LF wall angle");
});

test("Hangers = ceil(area / 16) (mains at 4 ft, hangers at 4 ft -> one per 16 sf)", () => {
  const r = computeSuspendedCeilingGrid({ room_length_ft: 24, room_width_ft: 40 });
  assert.equal(r.hangers, Math.ceil(960 / 16), "ceil(960/16) = 60 hangers");
  assert.equal(r.hangers, 60, "60 hangers");
});

test("Partial panels and hangers round up", () => {
  const r = computeSuspendedCeilingGrid({ room_length_ft: 10, room_width_ft: 10 });
  assert.ok(near(r.area_sf, 100), "100 sf");
  assert.equal(r.panels, Math.ceil(100 / 8), "ceil(12.5) = 13 panels");
  assert.equal(r.panels, 13, "13 panels");
  assert.equal(r.hangers, Math.ceil(100 / 16), "ceil(6.25) = 7 hangers");
  assert.equal(r.hangers, 7, "7 hangers");
});

test("All takeoffs scale with the floor area", () => {
  const base = computeSuspendedCeilingGrid({ room_length_ft: 24, room_width_ft: 40 });
  const dbl = computeSuspendedCeilingGrid({ room_length_ft: 48, room_width_ft: 40 });
  assert.ok(near(dbl.main_tee_lf, 2 * base.main_tee_lf), "double area doubles the main-tee run");
  assert.ok(near(dbl.cross_tee_lf, 2 * base.cross_tee_lf), "and the cross-tee run");
});

test("Non-positive room dimensions are refused", () => {
  assert.ok(computeSuspendedCeilingGrid({ room_length_ft: 0, room_width_ft: 40 }).error, "zero length refused");
  assert.ok(computeSuspendedCeilingGrid({ room_length_ft: 24, room_width_ft: 0 }).error, "zero width refused");
});
