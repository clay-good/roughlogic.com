// Steam-table (hotel) pan capacities: structural + relationship hold
// (calc-kitchen.js).
//
// PAN_CAPACITIES_QT gives the quart capacity of each standard steam-table pan by
// fractional size (full down to ninth) and depth (2.5 / 4 / 6 in). The mutation
// screen (docs/table-mutation-screen.md) found most of its 21 numbers held by no
// test. The exact capacities are manufacturer/NSF typical values rather than a
// single published table, so this holds the required structure (a deeper pan and
// a larger pan hold more) and the defining relationship (a fractional pan holds
// roughly its fraction of a full pan at the same depth), plus the behavior of
// computePanConversion that reads the table. The 2D ordering across 7 sizes x 3
// depths is a tight net: most single-cell transcription errors break a neighbor.

import { test } from "node:test";
import assert from "node:assert/strict";

import { PAN_CAPACITIES_QT, computePanConversion } from "../../calc-kitchen.js";

const DEPTHS = [2.5, 4, 6];
// Largest -> smallest, with each size's nominal fraction of a full pan.
const SIZES = [
  ["full", 1], ["two_thirds", 2 / 3], ["half", 1 / 2],
  ["third", 1 / 3], ["quarter", 1 / 4], ["sixth", 1 / 6], ["ninth", 1 / 9],
];

test("steam-table pans: for a fixed size, a deeper pan holds more", () => {
  for (const [size] of SIZES) {
    const row = PAN_CAPACITIES_QT[size];
    for (let i = 1; i < DEPTHS.length; i++) {
      assert.ok(row[DEPTHS[i]] > row[DEPTHS[i - 1]], `${size}: ${DEPTHS[i]} in not larger than ${DEPTHS[i - 1]} in`);
    }
  }
});

test("steam-table pans: for a fixed depth, a larger fractional pan holds more", () => {
  for (const depth of DEPTHS) {
    // SIZES is largest-first, so capacities should strictly decrease down the list.
    let prev = Infinity;
    for (const [size] of SIZES) {
      const cap = PAN_CAPACITIES_QT[size][depth];
      assert.ok(cap < prev, `at ${depth} in: ${size} (${cap} qt) not smaller than the next-larger pan`);
      prev = cap;
    }
  }
});

test("steam-table pans: each fractional pan holds roughly its fraction of a full pan", () => {
  for (const depth of DEPTHS) {
    const full = PAN_CAPACITIES_QT.full[depth];
    for (const [size, fraction] of SIZES) {
      const cap = PAN_CAPACITIES_QT[size][depth];
      const expected = full * fraction;
      // Pans round to usable sizes, so allow 25% off the exact fraction.
      assert.ok(Math.abs(cap - expected) <= 0.25 * expected + 0.5, `${size} @ ${depth} in: ${cap} qt not near ${expected.toFixed(1)} qt`);
    }
  }
});

test("steam-table pans: computePanConversion reads the capacity and sizes the pan count", () => {
  // Documented example: 120 servings x 6 oz = 720 oz = 22.5 qt; a full 4 in pan
  // holds 13.5 qt -> 2 pans, 72 servings per pan.
  const r = computePanConversion({ target_servings: 120, portion_oz: 6, pan_size: "full", pan_depth_in: 4 });
  assert.equal(r.capacity_qt, PAN_CAPACITIES_QT.full[4], "capacity comes from the table");
  assert.equal(r.total_qt, 22.5);
  assert.equal(r.pans_needed, 2);
  assert.equal(r.servings_per_pan, 72);
});

test("steam-table pans: more volume never needs fewer pans of the same size", () => {
  let prev = 0;
  for (const qt of [5, 10, 14, 20, 30, 45]) {
    const n = computePanConversion({ target_qt: qt, pan_size: "half", pan_depth_in: 4 }).pans_needed;
    assert.ok(n >= prev, `${qt} qt needs ${n} pans, fewer than a smaller batch`);
    prev = n;
  }
});

test("steam-table pans: an unknown size or depth is refused", () => {
  assert.ok(computePanConversion({ target_qt: 5, pan_size: "twelfth", pan_depth_in: 4 }).error, "unknown size");
  assert.ok(computePanConversion({ target_qt: 5, pan_size: "full", pan_depth_in: 3 }).error, "unknown depth");
});
