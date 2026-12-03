// Accessible parking space geometry: value-pin (calc-accessibility.js).
//
// computeAccessibleParkingGeometry: 2010 ADA 502. A car space is 96 in wide with a 60 in aisle. A van
//   space is 132 in with a 60 in aisle, OR 96 in where the aisle is widened to 96 in -- two legal
//   layouts both totaling 192 in. The aisle runs the full length of the space; an angled van aisle
//   must be on the passenger side; a van space, its aisle, and the route need 98 in of vertical
//   clearance; surface slope 1:48 maximum. Only the generic sweeps drove it. The widths, the two van
//   layouts, and the 98 in clearance are authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAccessibleParkingGeometry } from "../../calc-accessibility.js";

test("Two legal van layouts: 132 + 60 and 96 + 96, both 192 in", () => {
  const wide = computeAccessibleParkingGeometry({ space_type: "van", space_width_in: 132, aisle_width_in: 60, space_length_in: 216, aisle_length_in: 216, vertical_clearance_in: 98, surface_slope_ratio: 48 });
  assert.ok(wide.wide_van_path && wide.width_ok && wide.passes, "132 + 60");
  assert.equal(wide.min_pair_width_in, 192, "132 + 60");
  assert.ok(wide.both_van_layouts_equal, "132+60 equals 96+96");
  const alt = computeAccessibleParkingGeometry({ space_type: "van", space_width_in: 96, aisle_width_in: 96, space_length_in: 216, aisle_length_in: 216, vertical_clearance_in: 98, surface_slope_ratio: 48 });
  assert.ok(alt.wide_aisle_path && alt.width_ok, "96 + 96 is the other legal layout");
  assert.equal(alt.pair_width_in, 192);
});

test("A 96 in van space with only a 60 in aisle fails; it needs a 96 in aisle", () => {
  const r = computeAccessibleParkingGeometry({ space_type: "van", space_width_in: 96, aisle_width_in: 60, space_length_in: 216, aisle_length_in: 216, vertical_clearance_in: 98, surface_slope_ratio: 48 });
  assert.ok(!r.width_ok, "neither van path is satisfied");
  assert.equal(r.required_space_width_in, 132, "at a 60 in aisle the space must be 132 in");
  assert.equal(r.required_aisle_width_in, 96, "a 96 in space demands a 96 in aisle");
});

test("Car space 96 + 60; angled van aisle must be passenger side; van needs 98 in clearance", () => {
  const car = computeAccessibleParkingGeometry({ space_type: "car", space_width_in: 96, aisle_width_in: 60, space_length_in: 216, aisle_length_in: 216, vertical_clearance_in: 60, surface_slope_ratio: 48 });
  assert.ok(car.width_ok && car.clearance_applies === false, "car has no 98 in requirement");
  assert.ok(car.passes);
  const driver = computeAccessibleParkingGeometry({ space_type: "van", space_width_in: 132, aisle_width_in: 60, space_length_in: 216, aisle_length_in: 216, angled: "yes", aisle_side: "driver", vertical_clearance_in: 98, surface_slope_ratio: 48 });
  assert.ok(driver.side_applies && !driver.side_ok && !driver.passes, "angled van aisle on the driver side fails");
  const lowClear = computeAccessibleParkingGeometry({ space_type: "van", space_width_in: 132, aisle_width_in: 60, space_length_in: 216, aisle_length_in: 216, vertical_clearance_in: 90, surface_slope_ratio: 48 });
  assert.ok(!lowClear.clearance_ok && Math.abs(lowClear.clearance_deficit_in - 8) < 1e-9, "98 - 90");
});

test("Guards: bad type, non-positive widths/lengths, non-positive clearance", () => {
  assert.ok(computeAccessibleParkingGeometry({ space_type: "truck", space_width_in: 132, aisle_width_in: 60, space_length_in: 216, aisle_length_in: 216, vertical_clearance_in: 98 }).error, "bad type refused");
  assert.ok(computeAccessibleParkingGeometry({ space_type: "van", space_width_in: 0, aisle_width_in: 60, space_length_in: 216, aisle_length_in: 216, vertical_clearance_in: 98 }).error, "zero width refused");
  assert.ok(computeAccessibleParkingGeometry({ space_type: "van", space_width_in: 132, aisle_width_in: 60, space_length_in: 216, aisle_length_in: 216, vertical_clearance_in: 0 }).error, "zero clearance refused");
});
