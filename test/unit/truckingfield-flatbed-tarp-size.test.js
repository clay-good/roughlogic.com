// Flatbed tarp sizing: value-pin (calc-truckingfield.js).
//
// computeFlatbedTarpSize: width needed = load width + 2 x height + 2 x tuck (a tarp comes down
//   both sides); tarps for the length = ceil((load - overlap)/(tarp - overlap)); covered =
//   tarps x length - (tarps-1) x overlap; weight = tarps x each. Authored from the tarp
//   geometry, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlatbedTarpSize as compute } from "../../calc-truckingfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 ft load, 8 ft wide, 6 ft high; 27x20 ft tarps, 4 ft overlap, 1 ft tuck, 65 lb", () => {
  const r = compute({ load_length_ft: 40, load_width_ft: 8, load_height_ft: 6, tarp_length_ft: 20, tarp_width_ft: 27, overlap_ft: 4, tuck_ft: 1, tarp_weight_lb: 65 });
  assert.ok(near(r.width_needed_ft, 8 + 2 * 6 + 2 * 1), "width + 2 height + 2 tuck = 22 ft");
  assert.equal(r.width_ok, true, "27 >= 22");
  assert.ok(near(r.width_spare_ft, 27 - 22), "5 ft spare");
  assert.equal(r.tarps_needed, 3, "ceil((40-4)/(20-4)) = 3");
  assert.ok(near(r.covered_length_ft, 3 * 20 - 2 * 4), "3x20 - 2x4 = 52 ft");
  assert.ok(near(r.total_weight_lb, 3 * 65), "195 lb");
});

test("a tarp sized to the deck width is too narrow (it is a lid)", () => {
  const r = compute({ load_length_ft: 40, load_width_ft: 8, load_height_ft: 6, tarp_length_ft: 20, tarp_width_ft: 8, overlap_ft: 4, tuck_ft: 1, tarp_weight_lb: 65 });
  assert.equal(r.width_ok, false, "8 ft will not reach down both sides of a 6 ft-tall load");
});
