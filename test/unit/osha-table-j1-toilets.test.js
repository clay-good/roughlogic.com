// OSHA Table J-1 toilet facilities: value hold (calc-reliefwater.js).
//
// _J1 is OSHA 29 CFR 1910.141(c)(1)(i) Table J-1 -- the minimum number of water
// closets for a number of general-industry employees. The mutation screen
// (docs/table-mutation-screen.md) found 4 of its 12 numbers held by no test. Too
// few fixtures is a sanitation-code violation.
//
// The expected ladder is authored from OSHA Table J-1, not copied from the code:
// 1-15 -> 1, 16-35 -> 2, 36-55 -> 3, 56-80 -> 4, 81-110 -> 5, 111-150 -> 6, and
// over 150 one additional per 40. The table is internal, so it is driven through
// computeOshaToiletCount (general industry), which returns water_closets_min.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOshaToiletCount } from "../../calc-reliefwater.js";

const wcFor = (worker_count) =>
  computeOshaToiletCount({ industry: "general", worker_count, used_by_women: "no" }).water_closets_min;

// [worker count, required water closets] -- each band's low edge, high edge, and
// the step just past it.
const TABLE_J1 = [
  [1, 1], [15, 1], [16, 2], [35, 2], [36, 3], [55, 3], [56, 4], [80, 4],
  [81, 5], [110, 5], [111, 6], [150, 6],
];

test("OSHA Table J-1: the water-closet count matches the standard at every band edge", () => {
  for (const [n, wc] of TABLE_J1) {
    assert.equal(wcFor(n), wc, `${n} employees`);
  }
});

test("OSHA Table J-1: over 150 employees adds one water closet per 40", () => {
  // 151-190 -> 7, 191-230 -> 8, ...
  assert.equal(wcFor(151), 7, "151 employees");
  assert.equal(wcFor(190), 7, "190 employees");
  assert.equal(wcFor(191), 8, "191 employees");
  assert.equal(wcFor(230), 8, "230 employees");
});

test("OSHA Table J-1: the requirement never decreases as employees are added", () => {
  let prev = 0;
  for (let n = 1; n <= 300; n += 7) {
    const wc = wcFor(n);
    assert.ok(wc >= prev, `${n} employees: count ${wc} fell below ${prev}`);
    prev = wc;
  }
});
