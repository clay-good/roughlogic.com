// IBC §1004.5 building occupant load: value-pin (calc-construction.js).
//
// computeOccupantLoad sums the occupant load over spaces: each space contributes
// ceil(area / occupant-load factor), rounded up to a whole person (conservative
// practice), and the building total is their sum. The occupant-load factors
// themselves are entered per space (from the AHJ-adopted table), so the pinned
// logic is the per-space ceil division and the summation. Only the generic
// bounds sweeps drove it; no test pinned the values. These relations are from the
// IBC, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOccupantLoad } from "../../calc-construction.js";

test("Total = sum over spaces of ceil(area/olf); example = 60", () => {
  // Business 3000 ft2 / 150 = 20; assembly tables-and-chairs 600 / 15 = 40.
  const r = computeOccupantLoad({ spaces: [{ area: 3000, olf: 150 }, { area: 600, olf: 15 }] });
  assert.equal(r.per_space[0].load, 20, "3000/150 = 20 occupants");
  assert.equal(r.per_space[1].load, 40, "600/15 = 40 occupants");
  assert.equal(r.total_load, 60, "20 + 40 = 60");
  assert.equal(r.space_count, 2);
});

test("A fractional occupant rounds UP to a whole person", () => {
  // 3050/150 = 20.33 -> 21.
  const r = computeOccupantLoad({ spaces: [{ area: 3050, olf: 150 }] });
  assert.equal(r.per_space[0].load, 21, "20.33 rounds up to 21");
  // Even the smallest fraction rounds up.
  const tiny = computeOccupantLoad({ spaces: [{ area: 3001, olf: 150 }] });
  assert.equal(tiny.per_space[0].load, 21, "20.007 still rounds up to 21");
});

test("An exact division counts no extra person (epsilon guard)", () => {
  // 3000/150 = 20.0 exactly -> 20, not 21.
  const r = computeOccupantLoad({ spaces: [{ area: 3000, olf: 150 }] });
  assert.equal(r.per_space[0].load, 20, "exactly 20 stays 20");
  const r2 = computeOccupantLoad({ spaces: [{ area: 300, olf: 100 }] });
  assert.equal(r2.per_space[0].load, 3, "300/100 = 3 exactly");
});

test("Each space rounds independently before summing", () => {
  // 10/7 = 1.43 -> 2; 10/7 -> 2; summed = 4 (not ceil(20/7)=3).
  const r = computeOccupantLoad({ spaces: [{ area: 10, olf: 7 }, { area: 10, olf: 7 }] });
  assert.equal(r.per_space[0].load, 2, "10/7 rounds to 2");
  assert.equal(r.total_load, 4, "2 + 2 = 4, each rounded before the sum");
});

test("Empty, non-positive, and non-finite inputs are refused", () => {
  assert.ok(computeOccupantLoad({ spaces: [] }).error, "no spaces refused");
  assert.ok(computeOccupantLoad({ spaces: [{ area: 0, olf: 150 }] }).error, "zero area refused");
  assert.ok(computeOccupantLoad({ spaces: [{ area: 3000, olf: 0 }] }).error, "zero factor refused");
  assert.ok(computeOccupantLoad({ spaces: [{ area: 3000, olf: NaN }] }).error, "non-finite factor refused");
});
