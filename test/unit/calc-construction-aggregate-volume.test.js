import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAggregate } from "../../calc-construction.js";

// Worked by hand: tons = yd3 x 27 ft3/yd3 x density (lb/ft3) / 2000 lb/ton.
test("spec-v2058: a volume in cubic yards replaces the area and depth", () => {
  assert.ok(Math.abs(computeAggregate({ volume_yd3: 1, material: "crushed_stone" }).tons - 1.35) < 1e-9);
  assert.ok(Math.abs(computeAggregate({ volume_yd3: 2, material: "road_base" }).tons - 3.51) < 1e-9);
  assert.ok(Math.abs(computeAggregate({ volume_yd3: 1, material: "pea_gravel" }).tons - 1.485) < 1e-9);
  // The volume wins over an area and depth also entered.
  assert.equal(computeAggregate({ volume_yd3: 3, area_ft2: 1000, depth_in: 4 }).cubic_yards, 3);
  // The area-and-depth path is unchanged: 1000 ft2 x 4 in = 333.3 ft3 = 16.67 tons.
  assert.ok(Math.abs(computeAggregate({ area_ft2: 1000, depth_in: 4 }).tons - 50 / 3) < 1e-9);
  assert.match(computeAggregate({}).error, /area and depth, or the volume/);
  assert.match(computeAggregate({ volume_yd3: -1 }).error, /negative/);
});
