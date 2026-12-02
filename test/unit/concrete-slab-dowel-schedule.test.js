// Slab load-transfer dowel schedule (ACI 302 detailing): value-pin (calc-concrete.js).
//
// computeSlabDowelSchedule counts smooth greased load-transfer dowels along a
// jointed slab-on-grade: dowels per joint = floor((joint_ft*12 - 2*edge_clearance)
// / spacing) + 1 (one every spacing, inset from each edge, plus the fencepost),
// total = per-joint * joints, and the advisory dowel diameter ~ slab_thickness/8.
// Only the generic bounds sweeps drove it; no test pinned the values. These are
// the ACI 302 detailing counts, derived from geometry, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSlabDowelSchedule } from "../../calc-concrete.js";

const EX = { joint_length_ft: 40, slab_thickness_in: 6, dowel_spacing_in: 12, edge_clearance_in: 6, num_joints: 5 };

test("Example schedule: 40 per joint, 200 total, 3/4 in dowels", () => {
  const r = computeSlabDowelSchedule(EX);
  // usable = 40*12 - 2*6 = 468; floor(468/12)=39; +1 fencepost = 40
  assert.equal(r.dowels_per_joint, 40, "40 dowels on a 40 ft joint at 12 in o.c.");
  assert.equal(r.total_dowels, 200, "five joints -> 200 dowels");
  assert.equal(r.dowel_diameter_in, 6 / 8, "diameter ~ t/8 = 0.75 in for a 6 in slab");
});

test("Dowels per joint = floor((L*12 - 2*clear)/spacing) + 1", () => {
  const r = computeSlabDowelSchedule({ joint_length_ft: 40, slab_thickness_in: 6, dowel_spacing_in: 10, edge_clearance_in: 6, num_joints: 3 });
  const usable = 40 * 12 - 2 * 6; // 468
  const perJoint = Math.floor(usable / 10) + 1; // 46 + 1 = 47
  assert.equal(r.dowels_per_joint, perJoint, "floor(468/10)+1 = 47");
  assert.equal(r.dowels_per_joint, 47, "47 at 10 in o.c.");
  assert.equal(r.total_dowels, 47 * 3, "total = per-joint * joints");
});

test("The +1 is a real fencepost: a joint of exactly N spacings gets N+1 dowels", () => {
  // usable exactly 10 spacings of 12 in: 120 in usable -> 0 clearance, 10 ft joint
  const r = computeSlabDowelSchedule({ joint_length_ft: 10, slab_thickness_in: 6, dowel_spacing_in: 12, edge_clearance_in: 0, num_joints: 1 });
  assert.equal(r.dowels_per_joint, 11, "10 full bays -> 11 dowels (both ends)");
});

test("Dowel diameter tracks t/8 across thicknesses", () => {
  assert.equal(computeSlabDowelSchedule({ ...EX, slab_thickness_in: 8 }).dowel_diameter_in, 1.0, "8 in slab -> 1 in dowel");
  assert.equal(computeSlabDowelSchedule({ ...EX, slab_thickness_in: 10 }).dowel_diameter_in, 1.25, "10 in slab -> 1-1/4 in dowel");
});

test("Total scales linearly with the joint count", () => {
  const one = computeSlabDowelSchedule({ ...EX, num_joints: 1 }).total_dowels;
  const seven = computeSlabDowelSchedule({ ...EX, num_joints: 7 }).total_dowels;
  assert.equal(seven, 7 * one, "seven joints = 7x one joint");
});

test("A fractional joint count and a joint consumed by its clearances are refused", () => {
  assert.ok(computeSlabDowelSchedule({ ...EX, num_joints: 2.5 }).error, "fractional joint count refused");
  assert.ok(computeSlabDowelSchedule({ ...EX, joint_length_ft: 0.5 }).error, "two 6 in clearances exceed a 6 in joint");
  assert.ok(computeSlabDowelSchedule({ ...EX, dowel_spacing_in: 0 }).error, "zero spacing refused");
  assert.ok(computeSlabDowelSchedule({ ...EX, edge_clearance_in: -1 }).error, "negative clearance refused");
});
