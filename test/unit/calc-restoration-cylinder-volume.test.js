// spec-v2049 cylinder-volume: reference suite. Values worked by hand from the
// definitions, not from the code: V = pi r^2 h, 1 cubic yd = 27 cubic ft,
// 1 US gal = 231 cubic in (NIST Handbook 44 App. C), 1 ft = 0.3048 m
// (NIST SP 811), so 1 cubic ft = 28.316846592 L.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCylinderVolume } from "../../calc-restoration.js";

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("cylinder-volume: a 2 ft wide, 4 ft tall drum", () => {
  const r = computeCylinderVolume({ diameter_ft: 2, height_ft: 4 });
  near(r.cubic_feet, 12.5664, 1e-4);
  near(r.cubic_yards, 0.4654, 1e-4);
  near(r.gallons, 94.0030, 1e-3);
  near(r.liters, 355.8400, 1e-3);
  near(r.base_area_ft2, 3.1416, 1e-4);
});

test("cylinder-volume: a 10 ft round pond 2 ft deep", () => {
  // pi x 25 x 2 = 157.0796 cubic ft; x 7.48052 = 1,175.04 gal.
  const r = computeCylinderVolume({ diameter_ft: 10, height_ft: 2 });
  near(r.cubic_feet, 157.0796, 1e-4);
  near(r.gallons, 1175.04, 1e-2);
});

test("cylinder-volume: zero, negative and missing sides are refused", () => {
  const ok = { diameter_ft: 2, height_ft: 4 };
  for (const bad of [{ diameter_ft: 0 }, { diameter_ft: -2 }, { height_ft: 0 }]) assert.ok("error" in computeCylinderVolume({ ...ok, ...bad }));
  assert.ok("error" in computeCylinderVolume({ diameter_ft: 2 }), "a missing height is refused, never defaulted");
});
