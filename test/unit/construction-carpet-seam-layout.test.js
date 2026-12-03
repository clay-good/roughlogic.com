// Carpet seam layout (roll-goods geometry): value-pin (calc-construction.js).
//
// computeCarpetSeamLayout lays broadloom two ways and reports the better:
//   drops          = ceil(across / roll width)
//   fill strip     = (across - (drops-1) x roll width) x 12   (the last drop's width, in)
//   seams          = drops - 1 ; seam length = seams x run length
//   cut length     = run length, rounded UP to a whole pattern repeat when a repeat is set
//   running LF     = drops x cut length ; roll area = running LF x roll width
//   with waste     = roll area x (1 + waste/100) ; order LF = with waste / roll width
//   square yards   = with waste / 9              (9 sq ft per square yard)
// On equal material the layout with fewer seams wins. Only the generic sweeps drove it.
// The drop geometry, the SY conversion, and the repeat rounding are authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCarpetSeamLayout } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const IN = { room_length_ft: 30, room_width_ft: 20, roll_width_ft: 12, pattern_repeat_in: 0, waste_pct: 5, min_fill_strip_in: 6 };

test("Drops run lengthwise here: 2 drops across the 20 ft width from a 12 ft roll", () => {
  const r = computeCarpetSeamLayout(IN);
  // ceil(20/12) = 2 drops laying 30 ft lengths; the crosswise option is ceil(30/12) = 3.
  assert.equal(r.drops, Math.ceil(20 / 12 - 1e-9), "ceil(20/12) = 2 drops");
  assert.equal(r.drops, 2);
  assert.equal(r.lengthwise_better, true, "lengthwise: same 60 LF but fewer seams than crosswise");
});

test("Seams = drops - 1; seam length = seams x run length", () => {
  const r = computeCarpetSeamLayout(IN);
  assert.equal(r.seam_count, 2 - 1, "2 drops -> 1 seam");
  assert.ok(near(r.seam_length_ft, 1 * 30), "1 seam x 30 ft run = 30 ft of seam");
  assert.ok(near(r.seam_length_ft, 30));
});

test("Fill strip = width of the last drop = (across - (drops-1) x roll width) x 12", () => {
  const r = computeCarpetSeamLayout(IN);
  // (20 - 1 x 12) x 12 = 96 in. Wider than the 6 in minimum, so not flagged.
  assert.ok(near(r.fill_strip_in, (20 - 1 * 12) * 12), "8 ft last drop = 96 in fill strip");
  assert.ok(near(r.fill_strip_in, 96));
  assert.equal(r.narrow_fill, false, "96 in clears the 6 in minimum");
});

test("Running LF = drops x cut length; room and waste areas follow", () => {
  const r = computeCarpetSeamLayout(IN);
  assert.ok(near(r.running_ft, 2 * 30), "2 drops x 30 ft = 60 LF of roll");
  assert.ok(near(r.room_sf, 30 * 20), "room = 600 sq ft");
  assert.ok(near(r.roll_sf, 60 * 12), "60 LF x 12 ft roll = 720 sq ft of goods");
  assert.ok(near(r.with_waste_sf, 720 * 1.05), "x 1.05 waste = 756 sq ft");
});

test("Order LF and square yards: SY = with-waste area / 9", () => {
  const r = computeCarpetSeamLayout(IN);
  assert.ok(near(r.order_running_ft, 756 / 12), "756 sq ft / 12 ft roll = 63 LF to order");
  assert.ok(near(r.order_running_ft, 63));
  assert.ok(near(r.sy, 756 / 9), "756 sq ft / 9 = 84 SY");
  assert.ok(near(r.sy, 84));
  assert.ok(near(r.waste_sf, 756 - 600), "156 sq ft over the room");
  assert.ok(near(r.waste_actual_pct, 156 / 600 * 100), "26% actual waste once the drop geometry is counted");
});

test("A pattern repeat rounds the cut length UP to a whole repeat", () => {
  // A 25 x 20 room: lengthwise still wins (51 LF vs 63 crosswise). The 25 ft run = 300 in,
  // and an 18 in repeat needs ceil(300/18) = 17 repeats = 306 in = 25.5 ft.
  const r = computeCarpetSeamLayout({ ...IN, room_length_ft: 25, room_width_ft: 20, pattern_repeat_in: 18 });
  assert.equal(r.lengthwise_better, true, "lengthwise is still less material with the repeat");
  assert.ok(near(r.cut_length_ft, Math.ceil(300 / 18 - 1e-9) * 18 / 12), "ceil(300/18) x 18 / 12 = 25.5 ft");
  assert.ok(near(r.cut_length_ft, 25.5), "rounded up from the 25 ft run to a whole 18 in repeat");
  // No repeat cuts exactly to the room dimension.
  const plain = computeCarpetSeamLayout(IN);
  assert.ok(near(plain.cut_length_ft, 30), "plain carpet cuts to the 30 ft room length");
});

test("A single drop that covers the room is seamless", () => {
  // A 10 x 8 room from a 12 ft roll: ceil(8/12) = 1 drop, no seam.
  const r = computeCarpetSeamLayout({ ...IN, room_length_ft: 10, room_width_ft: 8 });
  assert.equal(r.drops, 1, "one drop covers an 8 ft width");
  assert.equal(r.seamless, true, "no seam");
  assert.equal(r.seam_count, 0, "zero seams");
});

test("Guards: non-positive room, roll, and out-of-range waste refused", () => {
  assert.ok(computeCarpetSeamLayout({ ...IN, room_length_ft: 0 }).error, "zero length refused");
  assert.ok(computeCarpetSeamLayout({ ...IN, roll_width_ft: 0 }).error, "zero roll width refused");
  assert.ok(computeCarpetSeamLayout({ ...IN, waste_pct: 60 }).error, "waste over 50% refused");
  assert.ok(computeCarpetSeamLayout({ ...IN, pattern_repeat_in: -1 }).error, "negative repeat refused");
});
