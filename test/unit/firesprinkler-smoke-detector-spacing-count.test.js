// Smoke detector spacing/count (NFPA 72): value-pin (calc-firesprinkler.js).
//
// computeSmokeDetectorSpacingCount: fewest detectors whose cells fit the listed S x S square or keep
//   every point within 0.7 S of a detector (17.7.4.2.3.1), so a long narrow corridor beats the square
//   grid; first detector within S/2 of each wall. Authored from the NFPA 72 rule, not the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSmokeDetectorSpacingCount as compute } from "../../calc-firesprinkler.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60 x 40 room at 30 ft listed spacing needs a 2x2 grid", () => {
  const r = compute({ room_length_ft: 60, room_width_ft: 40, listed_spacing_ft: 30 });
  assert.equal(r.rows, 2);
  assert.equal(r.cols, 2);
  assert.equal(r.detectors, 4);
  assert.ok(near(r.wall_max_ft, 15), "S/2");
});

test("A 41 x 10 corridor fits one detector by the 0.7 S circle rule, not the square grid", () => {
  const r = compute({ room_length_ft: 41, room_width_ft: 10, listed_spacing_ft: 30 });
  assert.equal(r.detectors, 1, "0.7 x 30 = 21; 41 within the allowed rounded length at 10 ft width");
});

test("Guards: nonpositive dimension, nonpositive listed spacing", () => {
  assert.ok(compute({ room_length_ft: 0, room_width_ft: 40, listed_spacing_ft: 30 }).error, "length > 0");
  assert.ok(compute({ room_length_ft: 60, room_width_ft: 40, listed_spacing_ft: 0 }).error, "spacing > 0");
});
