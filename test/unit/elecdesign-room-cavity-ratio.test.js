// Room cavity ratio (IES zonal-cavity): value-pin (calc-elecdesign.js).
//
// computeRoomCavityRatio: RCR = 5 x cavity height x (L + W) / (L x W), the cavity height being luminaire-to-
//   work-plane, not floor-to-ceiling. Only the generic sweeps drove it. The relation is authored here from
//   IES, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRoomCavityRatio as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 x 30 ft room, 8 ft cavity -> RCR 2.333", () => {
  const r = compute({ room_length_ft: 40, room_width_ft: 30, cavity_height_ft: 8 });
  assert.ok(near(r.room_cavity_ratio, 5 * 8 * (40 + 30) / (40 * 30)), "5 h (L+W)/(L W)");
  assert.ok(near(r.room_cavity_ratio, 2.3333333333333335), "pinned 2.33");
});

test("A taller cavity (narrow room) raises the RCR (more light to the walls)", () => {
  const low = compute({ room_length_ft: 40, room_width_ft: 30, cavity_height_ft: 8 }).room_cavity_ratio;
  const high = compute({ room_length_ft: 40, room_width_ft: 30, cavity_height_ft: 16 }).room_cavity_ratio;
  assert.ok(near(high, 2 * low), "double the cavity height doubles RCR");
});

test("Guards: non-positive dimensions", () => {
  assert.ok(compute({ room_length_ft: 0, room_width_ft: 30, cavity_height_ft: 8 }).error, "zero length refused");
  assert.ok(compute({ room_length_ft: 40, room_width_ft: 30, cavity_height_ft: 0 }).error, "zero cavity refused");
});
