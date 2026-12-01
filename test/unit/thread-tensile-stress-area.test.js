// Thread tensile-stress-area tables: value hold (calc-fab.js).
//
// _V26_UNC_TENSILE_AREA and _V26_8UN_TENSILE_AREA give the tensile stress area
// (in^2) of a bolt by nominal diameter, used to turn a target bolt stress into a
// preload and torque. The mutation screen (docs/table-mutation-screen.md) found
// 11 of 14 (UNC) and 7 of 9 (8UN) values held by no test. A wrong area mis-sizes
// the preload -- a joint-integrity defect.
//
// The expected areas are authored from the ASME B1.1 definition, not copied from
// the code:
//   A_t = 0.7854 * (D - 0.9743 / n)^2
// with D the nominal diameter and n the threads per inch. For UNC, each size's
// standard coarse pitch is used and the table value must match the formula to
// within its tabulation rounding. The 8UN series (8 tpi throughout) is tabulated
// in Machinery's Handbook to a coarser rounding, so its published values are
// pinned directly. The tables are internal, so each is read through
// computeFlangeBoltTorque, which returns tensile_area_in2.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlangeBoltTorque } from "../../calc-fab.js";

const areaFor = (bolt_diameter_in, thread_series) =>
  computeFlangeBoltTorque({ bolt_diameter_in, thread_series }).tensile_area_in2;

const asmeAt = (D, n) => 0.7854 * (D - 0.9743 / n) ** 2;

// UNC nominal diameter -> standard coarse threads per inch (ASME B1.1).
const UNC_TPI = {
  0.25: 20, 0.3125: 18, 0.375: 16, 0.4375: 14, 0.5: 13, 0.5625: 12, 0.625: 11,
  0.75: 10, 0.875: 9, 1: 8, 1.125: 7, 1.25: 7, 1.375: 6, 1.5: 6,
};

// 8UN (8 tpi) tensile stress areas as published in Machinery's Handbook.
const EIGHT_UN = {
  1: 0.606, 1.125: 0.79, 1.25: 1.0, 1.375: 1.233, 1.5: 1.492,
  1.625: 1.78, 1.75: 2.08, 1.875: 2.41, 2: 2.77,
};

test("UNC tensile areas follow the ASME B1.1 formula at the coarse pitch", () => {
  for (const [D, n] of Object.entries(UNC_TPI)) {
    const got = areaFor(Number(D), "UNC");
    const want = asmeAt(Number(D), n);
    assert.ok(Math.abs(got - want) <= 6e-4, `${D}-${n} UNC: table ${got} vs formula ${want.toFixed(5)}`);
  }
});

test("8UN tensile areas match the standard published table", () => {
  for (const [D, want] of Object.entries(EIGHT_UN)) {
    assert.equal(areaFor(Number(D), "8UN"), want, `${D}-8 UN`);
    // And stay consistent with the ASME B1.1 formula to tabulation rounding.
    assert.ok(Math.abs(want - asmeAt(Number(D), 8)) <= 6e-3, `${D}-8 UN off the formula`);
  }
});

test("tensile stress area increases with nominal diameter", () => {
  for (const series of ["UNC", "8UN"]) {
    const diams = series === "UNC"
      ? Object.keys(UNC_TPI).map(Number)
      : Object.keys(EIGHT_UN).map(Number);
    diams.sort((a, b) => a - b);
    let prev = 0;
    for (const D of diams) {
      const a = areaFor(D, series);
      assert.ok(a > prev, `${series} ${D} in: area ${a} not greater than the smaller size`);
      prev = a;
    }
  }
});
