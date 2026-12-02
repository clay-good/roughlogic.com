// ANSI B17.1 square-key size vs shaft diameter: boundary + anchor + shape hold
// (calc-machining.js).
//
// _B17_1_KEY_BANDS maps a shaft-diameter band (upper bound, in) to the standard
// square-key width (ANSI B17.1-1967 R1998 Table 1 / Machinery's Handbook). The
// mutation screen (docs/table-mutation-screen.md) found 33 of 42 numbers held by
// no test. Too narrow a key shears under torque; the table was truncated at a
// 6.5 in shaft until 2026-09-25, silently giving a 40%-narrow key at 10 in.
//
// The shaft-diameter band boundaries are value-pinned (authored from the ANSI
// B17.1 ranges, confirmed against a published reproduction of Table 1). The exact
// width column was not freely fetchable (it ships as a table image), so the widths
// are held by their required shape and the one universally cited anchor: a 1 in
// shaft takes a 1/4 in square key. computeKeyseatKeySize exposes the width.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeKeyseatKeySize } from "../../calc-machining.js";

const width = (shaft_diameter_in) => computeKeyseatKeySize({ shaft_diameter_in }).key_width_in;

// ANSI B17.1-1967 (R1998) Table 1 shaft-diameter band upper bounds (in), through
// the 11 in shaft the module covers. Confirmed against a published reproduction.
const BOUNDARIES = [7 / 16, 9 / 16, 7 / 8, 1.25, 1 + 3 / 8, 1.75, 2.25, 2.75, 3.25, 3.75, 4.5, 5.5, 6.5, 7.5, 9, 11];

test("ANSI B17.1: the key width changes exactly at each standard shaft-diameter boundary", () => {
  for (const b of BOUNDARIES) {
    if (b >= 11) continue; // 11 in is the last band; nothing above it to compare
    const atB = width(b);
    const justBelow = width(b - 0.01);
    const justAbove = width(b + 0.01);
    assert.equal(atB, justBelow, `boundary ${b}: width should be unchanged just below it`);
    assert.ok(justAbove > atB, `boundary ${b}: width should step up just above it`);
  }
});

test("ANSI B17.1: the 1 in shaft takes a 1/4 in square key (the standard anchor)", () => {
  assert.equal(width(1.0), 0.25);
});

test("ANSI B17.1: the key width rises with shaft diameter and stays near a quarter of it", () => {
  const samples = [0.4, 0.5, 0.75, 1.0, 1.3, 1.6, 2.0, 2.5, 3.0, 3.6, 4.0, 5.0, 6.0, 7.0, 8.0, 10.0];
  let prev = 0;
  for (const d of samples) {
    const w = width(d);
    assert.ok(w > prev, `shaft ${d} in: width ${w} not above the smaller shaft's ${prev}`);
    assert.ok(w >= 0.15 * d && w <= 0.4 * d, `shaft ${d} in: width ${w} outside [0.15d, 0.4d]`);
    prev = w;
  }
});

test("ANSI B17.1: a large shaft gets a proportionally large key, not the truncated 1.5 in cap", () => {
  // The 2026-09 regression capped every shaft over 6.5 in at a 1.5 in key.
  assert.ok(width(10) > 1.5, `a 10 in shaft needs more than a 1.5 in key, got ${width(10)}`);
  assert.ok(width(11) > width(6.5), "the 11 in band is wider than the 6.5 in band, not capped");
  assert.ok(width(11) >= 0.15 * 11 && width(11) <= 0.4 * 11, "the 11 in key stays near a quarter of the shaft");
  // Past the table's 11 in limit the tool refuses rather than mis-sizing.
  assert.ok(computeKeyseatKeySize({ shaft_diameter_in: 12 }).error, "over 11 in is refused");
});
