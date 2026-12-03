// Water closet location: value-pin (calc-accessibility.js).
//
// computeWaterClosetLocation: 2010 ADA 604. The centerline is 16-18 in from the side wall (17-19 in an
//   ambulatory compartment, 604.8.2); the plumbing code's 15 in minimum is NOT inside that window. Seat
//   height 17-19 in to the top of the seat (604.4). Clearance 60 in from the side wall, 56 in from the
//   rear (604.3.1). Flush controls on the open side except in an ambulatory compartment (604.6). Only
//   the generic sweeps drove it. The centerline/seat windows, the clearances, and the flush rule are
//   authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWaterClosetLocation } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Centerline 17 / seat 18 / 60 x 56 / open flush passes; required floor is 23.33 sq ft", () => {
  const r = computeWaterClosetLocation({ centerline_in: 17, seat_height_in: 18, clear_side_in: 60, clear_rear_in: 56, flush_side: "open", ambulatory: "no" });
  assert.ok(r.centerline_ok && r.seat_ok && r.clearance_ok && r.flush_ok && r.passes);
  assert.ok(near(r.required_area_sf, 60 * 56 / 144), "23.33 sq ft");
});

test("The IPC 15 in rough-in is a code-compliant ADA failure; 20 in is too far", () => {
  const ipc = computeWaterClosetLocation({ centerline_in: 15, seat_height_in: 18, clear_side_in: 60, clear_rear_in: 56, flush_side: "open" });
  assert.ok(ipc.centerline_too_close && near(ipc.centerline_deficit_in, 1), "16 - 15");
  assert.ok(ipc.meets_ipc_only, "satisfies the plumbing code's 15 in but not the ADA 16 in");
  const far = computeWaterClosetLocation({ centerline_in: 20, seat_height_in: 18, clear_side_in: 60, clear_rear_in: 56, flush_side: "open" });
  assert.ok(!far.centerline_ok && !far.centerline_too_close && near(far.centerline_deficit_in, 2), "20 - 18");
});

test("Seat 16.5 in is too low; wall-side flush fails; an ambulatory window is 17-19 in", () => {
  const low = computeWaterClosetLocation({ centerline_in: 17, seat_height_in: 16.5, clear_side_in: 60, clear_rear_in: 56, flush_side: "open" });
  assert.ok(low.seat_too_low && near(low.seat_deficit_in, 0.5), "17 - 16.5");
  const wall = computeWaterClosetLocation({ centerline_in: 17, seat_height_in: 18, clear_side_in: 60, clear_rear_in: 56, flush_side: "wall", ambulatory: "no" });
  assert.ok(!wall.flush_ok && !wall.passes, "wall-side flush is not reachable");
  const amb = computeWaterClosetLocation({ centerline_in: 19, seat_height_in: 18, clear_side_in: 60, clear_rear_in: 56, flush_side: "wall", ambulatory: "yes" });
  assert.ok(amb.centerline_ok, "17-19 in window in an ambulatory compartment");
  assert.ok(amb.flush_ok === null, "the open-side flush rule does not apply in an ambulatory compartment");
});

test("Guards: non-positive centerline/seat, bad flush side", () => {
  assert.ok(computeWaterClosetLocation({ centerline_in: 0, seat_height_in: 18 }).error, "zero centerline refused");
  assert.ok(computeWaterClosetLocation({ centerline_in: 17, seat_height_in: 0 }).error, "zero seat refused");
  assert.ok(computeWaterClosetLocation({ centerline_in: 17, seat_height_in: 18, flush_side: "ceiling" }).error, "flush side must be open/wall");
});
