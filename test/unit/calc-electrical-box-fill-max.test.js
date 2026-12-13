import { test } from "node:test";
import assert from "node:assert/strict";
import { computeBoxFill, NEC_314_16A_BOX_IN3 } from "../../calc-electrical.js";

// spec-v2069: the most conductors that fit, against NEC Table 314.16(A)'s own
// maximum-number columns (volume / per-conductor allowance, rounded down).
test("spec-v2069: most that fit matches Table 314.16(A)", () => {
  const max = (box, awg, extra = {}) => computeBoxFill({ standard_box: box, largest_awg_for_clamp_and_device: awg, ...extra }).max_conductors;
  assert.equal(max("square_4x1.25", "14"), 9);
  assert.equal(max("square_4x1.5", "12"), 9);
  assert.equal(max("square_4x2.125", "12"), 13);
  assert.equal(max("square_4x2.125", "14"), 15);
  assert.equal(max("round_4x1.5", "14"), 7); // 15.5 / 2.0
  // One device (two allowances) and clamps (one): (21.0 - 3 x 2.25) / 2.25 = 6.
  assert.equal(max("square_4x1.5", "12", { devices: 1, internal_clamps: true }), 6);
  // Five grounding conductors: 1.25 allowances.
  assert.equal(max("square_4x2.125", "12", { grounding_conductors: 5 }), Math.floor((30.3 - 1.25 * 2.25) / 2.25));
  assert.equal(NEC_314_16A_BOX_IN3["square_4x1.5"], 21.0);
});

test("spec-v2069: a flat count checks the same fill as the list", () => {
  const flat = computeBoxFill({ box_volume_in3: 22.5, largest_awg_for_clamp_and_device: "12", count: 6, devices: 1, internal_clamps: true });
  const list = computeBoxFill({ box_volume_in3: 22.5, conductors_by_size: { "12": 6 }, devices: 1, internal_clamps: true, largest_awg_for_clamp_and_device: "12" });
  assert.deepEqual(flat, list);
  assert.equal(flat.fill_in3, 20.25);
  assert.match(computeBoxFill({ box_volume_in3: 22.5 }).error, /conductor AWG/);
  assert.equal(computeBoxFill({ box_volume_in3: 1, largest_awg_for_clamp_and_device: "6" }).max_conductors, 0);
});

// 2026-12-13: with no box, the fill is the smallest box allowed (NEC 314.16(B)).
test("box fill: a blank box with a conductor count sizes the box", () => {
  const r = computeBoxFill({ count: 4, largest_awg_for_clamp_and_device: "12", devices: 1 });
  assert.equal(r.fill_in3, 4 * 2.25 + 2 * 2.25);
  assert.equal(r.box_volume_in3, null);
  assert.equal(r.pass, null);
  assert.match(r.note, /13\.50 in\^3/);
  assert.match(r.note, /\(14 in\^3\)/); // 3 x 2 x 2-3/4 device box, Table 314.16(A)
  // The most-that-fit question still needs a box.
  assert.match(computeBoxFill({ largest_awg_for_clamp_and_device: "12" }).error, /Box volume/);
});
