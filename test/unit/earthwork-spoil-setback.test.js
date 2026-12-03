// Trench spoil setback (OSHA 1926.651 + failure wedge): value-pin (calc-earthwork.js).
//
// computeSpoilSetback: the spoil pile base half-width = height / tan(repose angle); the surcharge
//   setback is about one trench depth (the failure wedge reach), so setback = max(min, depth); the
//   total clear from the trench edge = setback + base half-width. Only the generic sweeps drove it.
//   The repose geometry and the one-depth wedge rule are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpoilSetback } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 ft trench, 4 ft spoil, 34 deg repose, 2 ft min -> base ~5.93, setback 8, total ~13.9", () => {
  const r = computeSpoilSetback({ trench_depth_ft: 8, spoil_height_ft: 4, repose_deg: 34, min_setback_ft: 2 });
  assert.ok(near(r.base_halfwidth_ft, 4 / Math.tan(34 * Math.PI / 180)), "base = height / tan(repose)");
  assert.equal(r.setback_ft, 8, "max(2, depth) -> the 8 ft wedge governs");
  assert.ok(near(r.total_clear_ft, 8 + 4 / Math.tan(34 * Math.PI / 180)), "total = setback + base half-width");
  assert.equal(r.surcharge_governs, true, "8 ft depth exceeds the 2 ft minimum");
});

test("A shallow trench falls back on the OSHA 2 ft minimum", () => {
  const r = computeSpoilSetback({ trench_depth_ft: 1, spoil_height_ft: 3, repose_deg: 34, min_setback_ft: 2 });
  assert.equal(r.setback_ft, 2, "1 ft depth < 2 ft minimum -> minimum governs");
  assert.equal(r.surcharge_governs, false);
});

test("A flatter repose spreads the pile base wider", () => {
  const steep = computeSpoilSetback({ trench_depth_ft: 8, spoil_height_ft: 4, repose_deg: 40 });
  const flat = computeSpoilSetback({ trench_depth_ft: 8, spoil_height_ft: 4, repose_deg: 28 });
  assert.ok(flat.base_halfwidth_ft > steep.base_halfwidth_ft, "a flatter angle, a wider base");
});

test("Guards: non-positive depth/height, repose out of (0,90), negative min", () => {
  assert.ok(computeSpoilSetback({ trench_depth_ft: 0, spoil_height_ft: 4 }).error, "zero depth refused");
  assert.ok(computeSpoilSetback({ trench_depth_ft: 8, spoil_height_ft: 0 }).error, "zero spoil refused");
  assert.ok(computeSpoilSetback({ trench_depth_ft: 8, spoil_height_ft: 4, repose_deg: 90 }).error, "repose at 90 refused");
  assert.ok(computeSpoilSetback({ trench_depth_ft: 8, spoil_height_ft: 4, min_setback_ft: -1 }).error, "negative min refused");
});
