// NEC 210.52 wall receptacle count: value-pin (calc-electricalfield.js).
//
// computeWallReceptacleCount: a room wall space >=2 ft needs ceil(L/12); a hallway >=10 ft gets 1; a foyer
//   wall >=3 ft gets 1. Only the generic sweeps drove it. Values authored from NEC 210.52(A)/(H)/(I), not
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWallReceptacleCount as compute } from "../../calc-electricalfield.js";

test("A 24 ft room wall needs ceil(24/12) = 2", () => {
  const r = compute({ spaces: [{ length_ft: 24 }], space_type: "room" });
  assert.equal(r.total_receptacles, 2);
});

test("A wall space under 2 ft is not counted", () => {
  const r = compute({ spaces: [{ length_ft: 1.5 }], space_type: "room" });
  assert.equal(r.total_receptacles, 0);
  assert.equal(r.narrow_count, 1);
});

test("Hallway: >=10 ft gets 1, shorter gets 0", () => {
  const r = compute({ spaces: [{ length_ft: 10 }, { length_ft: 8 }], space_type: "hallway" });
  assert.equal(r.total_receptacles, 1);
});

test("Foyer: a wall space >=3 ft gets 1", () => {
  const r = compute({ spaces: [{ length_ft: 3 }, { length_ft: 2 }], space_type: "foyer" });
  assert.equal(r.total_receptacles, 1);
});

test("Guard: bad space type", () => {
  assert.ok(compute({ spaces: [{ length_ft: 10 }], space_type: "garage" }).error);
});
