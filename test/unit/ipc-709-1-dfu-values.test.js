// IPC Table 709.1 drainage fixture units: value hold (calc-plumbing.js).
//
// SANITARY_DFU_VALUES maps each fixture type to its drainage fixture unit (DFU)
// load, used to size sanitary branches, stacks, and building drains. The
// mutation screen (docs/table-mutation-screen.md) found 5 of its 15 numbers held
// by no test. A wrong DFU under- or over-sizes the drain.
//
// The expected DFU are authored from IPC Table 709.1, not copied from the code.
// The drinking fountain is 0 DFU in IPC 2027 Table 709.1 (it was 1/2 in 2021 and
// 2024) -- the code documents this edition basis, so it is checked through the
// zero-load path, not as a positive value. The table is internal, so each is
// driven through computeSanitaryDfu (count 1 -> total_dfu). Confirm against the
// adopted edition.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSanitaryDfu } from "../../calc-plumbing.js";

// Fixture -> DFU, IPC Table 709.1 (positive-load fixtures).
const IPC_709_1 = {
  water_closet_private: 3,
  water_closet_public: 4,
  lavatory: 1,
  bathtub: 2,
  shower: 2,
  kitchen_sink: 2,
  dishwasher: 2,
  clothes_washer: 2,
  clothes_washer_commercial: 3,
  laundry_tub: 2,
  floor_drain: 2,
  urinal: 4,
  bar_sink: 2,
  bidet: 1,
};

const dfuOf = (type) => computeSanitaryDfu({ fixtures: { [type]: 1 } }).total_dfu;

test("IPC 709.1: each fixture's DFU matches the standard", () => {
  for (const [type, dfu] of Object.entries(IPC_709_1)) {
    assert.equal(dfuOf(type), dfu, `${type}`);
  }
});

test("IPC 2027 709.1: a drinking fountain alone carries 0 DFU", () => {
  const r = computeSanitaryDfu({ fixtures: { drinking_fountain: 1 } });
  // 0 DFU -> no drainage load, so the tile reports that rather than a total.
  assert.ok(r.error && /0 drainage fixture units/.test(r.error), r.error || "expected the 0-DFU message");
});

test("IPC 709.1: public/commercial fixtures carry at least their private/residential load", () => {
  assert.ok(dfuOf("water_closet_public") > dfuOf("water_closet_private"), "public WC > private WC");
  assert.ok(dfuOf("clothes_washer_commercial") > dfuOf("clothes_washer"), "commercial washer > residential");
});

test("IPC 709.1: the total DFU is the linear sum of count x unit load", () => {
  const r = computeSanitaryDfu({ fixtures: { water_closet_private: 2, lavatory: 3, bathtub: 1 } });
  assert.equal(r.total_dfu, 2 * 3 + 3 * 1 + 1 * 2); // 11
});
