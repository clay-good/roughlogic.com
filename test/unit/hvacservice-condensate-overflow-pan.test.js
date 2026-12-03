// Auxiliary condensate overflow pan sizing (IRC M1411.3.1): value-pin (calc-hvacservice.js).
//
// computeCondensateOverflowPan: for the pan methods, the pan is not less than 3 in larger than the
//   unit/coil in WIDTH and LENGTH (3 in on the overall dimension, not 3 in per side), so
//   required = dimension + 3; minimum depth 1.5 in. pan_area = width x length / 144. The common
//   misreading (3 in of clearance per side) would demand dimension + 6. Only the generic sweeps
//   drove it. The IRC "3 in larger" rule and the depth minimum are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCondensateOverflowPan } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 x 20 in unit, 34 x 24 x 2 in pan -> required 33 x 23, passes", () => {
  const r = computeCondensateOverflowPan({ unit_width_in: 30, unit_length_in: 20, pan_width_in: 34, pan_length_in: 24, pan_depth_in: 2, method: "pan-with-drain" });
  assert.equal(r.needs_pan, true);
  assert.equal(r.required_width_in, 33, "unit width + 3 in");
  assert.equal(r.required_length_in, 23, "unit length + 3 in");
  assert.equal(r.width_ok, true);
  assert.equal(r.length_ok, true);
  assert.equal(r.depth_ok, true, "2 in >= 1.5 in minimum");
  assert.ok(near(r.pan_area_sf, 34 * 24 / 144), "area = w x l / 144");
  assert.equal(r.misread_width_in, 36, "the per-side misreading would ask for unit + 6");
  assert.equal(r.passes, true);
});

test("A pan short in one dimension or too shallow reports the deficit and fails", () => {
  const r = computeCondensateOverflowPan({ unit_width_in: 30, unit_length_in: 20, pan_width_in: 32, pan_length_in: 24, pan_depth_in: 1, method: "pan-with-drain" });
  assert.equal(r.width_ok, false, "32 in < 33 in required");
  assert.ok(near(r.width_deficit_in, 1), "short by 1 in on width");
  assert.equal(r.depth_ok, false, "1 in < 1.5 in minimum");
  assert.ok(near(r.depth_deficit_in, 0.5), "short by 0.5 in on depth");
  assert.equal(r.passes, false);
});

test("The no-pan methods skip the dimension check", () => {
  const r = computeCondensateOverflowPan({ method: "device-only" });
  assert.equal(r.needs_pan, false);
  assert.equal(r.required_width_in, null, "no pan dimension required");
  assert.equal(r.passes, true);
});

test("Guards: unknown method, pan method with missing unit or pan dimensions", () => {
  assert.ok(computeCondensateOverflowPan({ method: "sump" }).error, "unknown method refused");
  assert.ok(computeCondensateOverflowPan({ method: "pan-with-drain", unit_width_in: 0, unit_length_in: 20, pan_width_in: 34, pan_length_in: 24, pan_depth_in: 2 }).error, "missing unit dimension refused");
  assert.ok(computeCondensateOverflowPan({ method: "pan-with-drain", unit_width_in: 30, unit_length_in: 20, pan_width_in: 0, pan_length_in: 24, pan_depth_in: 2 }).error, "missing pan dimension refused");
});
