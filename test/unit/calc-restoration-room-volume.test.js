// spec-v2048 room-volume: reference suite. Values worked by hand from the
// definitions, not from the code: 1 cubic yd = 27 cubic ft, 1 US gal = 231
// cubic in (NIST Handbook 44 App. C), 1 ft = 0.3048 m (NIST SP 811), so
// 1 cubic ft = 28.316846592 L.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeRoomVolume } from "../../calc-restoration.js";

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("room-volume: a 12 x 10 ft room with an 8 ft ceiling", () => {
  const r = computeRoomVolume({ length_ft: 12, width_ft: 10, height_ft: 8 });
  assert.equal(r.cubic_feet, 960);
  near(r.cubic_yards, 35.5556, 1e-4);
  near(r.gallons, 7181.2987, 1e-3);
  near(r.liters, 27184.1727, 1e-3);
  near(r.cubic_meters, 27.1842, 1e-4);
  assert.equal(r.floor_area_ft2, 120);
});

test("room-volume: a 3 x 3 x 3 ft box is exactly one cubic yard", () => {
  const r = computeRoomVolume({ length_ft: 3, width_ft: 3, height_ft: 3 });
  assert.equal(r.cubic_feet, 27);
  near(r.cubic_yards, 1, 1e-12);
  near(r.gallons, 201.974, 1e-3);
});

test("room-volume: zero or negative sides are refused", () => {
  const ok = { length_ft: 12, width_ft: 10, height_ft: 8 };
  for (const bad of [{ length_ft: 0 }, { width_ft: -2 }, { height_ft: 0 }]) assert.ok("error" in computeRoomVolume({ ...ok, ...bad }));
  assert.ok("error" in computeRoomVolume({ length_ft: 12, width_ft: 10 }), "a missing height is refused, never defaulted");
});
