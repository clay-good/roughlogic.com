// Room RT60 and the three axial modes: value-pin (calc-stage.js).
//
// computeRoomAcoustics: Sabine RT60 = k V / A (k 0.049); the first axial mode per dimension is c/(2 x dim)
//   with c the speed of sound (1130 ft/s default). Modes depend only on geometry, not absorption. Only the
//   generic sweeps drove it. Both relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRoomAcoustics as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5000 ft^3 / 500 sabins / 20x15x10 ft -> RT60 0.49 s, modes 28.25 / 37.67 / 56.5 Hz", () => {
  const r = compute({ volume_ft3: 5000, total_sabins: 500, length_ft: 20, width_ft: 15, height_ft: 10 });
  assert.ok(near(r.rt60_s, 0.049 * 5000 / 500), "Sabine k V / A");
  assert.ok(near(r.mode_L_hz, 1130 / (2 * 20)), "c / (2 L)");
  assert.ok(near(r.mode_W_hz, 1130 / (2 * 15)), "c / (2 W)");
  assert.ok(near(r.mode_H_hz, 1130 / (2 * 10)), "c / (2 H)");
  assert.ok(near(r.rt60_s, 0.49, 1e-9), "0.49 s");
  assert.ok(near(r.mode_H_hz, 56.5, 1e-9), "shortest dimension -> highest first mode");
});

test("A supplied speed of sound rescales every axial mode linearly, RT60 unchanged", () => {
  const base = compute({ volume_ft3: 5000, total_sabins: 500, length_ft: 20, width_ft: 15, height_ft: 10 });
  const hot = compute({ volume_ft3: 5000, total_sabins: 500, length_ft: 20, width_ft: 15, height_ft: 10, speed_of_sound_fts: 1155 });
  assert.ok(near(hot.mode_L_hz, base.mode_L_hz * 1155 / 1130), "modes scale with c");
  assert.ok(near(hot.rt60_s, base.rt60_s), "RT60 is independent of c");
});

test("Guards: non-positive volume, absorption, or any dimension", () => {
  assert.ok(compute({ volume_ft3: 0, total_sabins: 500, length_ft: 20, width_ft: 15, height_ft: 10 }).error, "zero volume refused");
  assert.ok(compute({ volume_ft3: 5000, total_sabins: 0, length_ft: 20, width_ft: 15, height_ft: 10 }).error, "zero absorption refused");
  assert.ok(compute({ volume_ft3: 5000, total_sabins: 500, length_ft: 0, width_ft: 15, height_ft: 10 }).error, "zero length refused");
});
