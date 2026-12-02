// ASTM A615 rebar nominal diameters and unit weights: value-pin + physical
// cross-check (calc-construction.js).
//
// REBAR_BAR_DIAMETERS_IN and REBAR_UNIT_WEIGHTS carry the ASTM A615 Table 1
// nominal diameter (in) and nominal weight (lb/ft) for bar sizes #3 through #11.
// The mutation screen (docs/table-mutation-screen.md) found 7 of 9 diameters and
// 6 of 9 weights held by no test. These are life-safety structural constants --
// the weight drives every rebar take-off, the diameter every bend allowance, lap
// splice and development length -- and they are among the most universally
// published values in construction, so they are value-pinned to the ASTM table.
//
// The two also obey three physical facts the test pins: the #3-#8 diameter is
// the bar number in eighths of an inch; the #9 bar is the soft-metric transition
// where the nominal area becomes exactly 1.00 in^2; and the nominal weight is the
// nominal area times the unit weight of steel. computeRebarSchedule exposes the
// weight (a 1 ft bar weighs its lb/ft) and the diameter (a 6 d_b bend allowance).

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  REBAR_BAR_DIAMETERS_IN,
  REBAR_UNIT_WEIGHTS,
  computeRebarSchedule,
} from "../../calc-construction.js";

// ASTM A615/A615M-20 Table 1, inch-pound bar sizes.
const ASTM = {
  "#3": { d: 0.375, w: 0.376 },
  "#4": { d: 0.5, w: 0.668 },
  "#5": { d: 0.625, w: 1.043 },
  "#6": { d: 0.75, w: 1.502 },
  "#7": { d: 0.875, w: 2.044 },
  "#8": { d: 1.0, w: 2.67 },
  "#9": { d: 1.128, w: 3.4 },
  "#10": { d: 1.27, w: 4.303 },
  "#11": { d: 1.41, w: 5.313 },
};

test("ASTM A615: every nominal diameter and unit weight matches the standard table", () => {
  assert.deepEqual(Object.keys(REBAR_BAR_DIAMETERS_IN), Object.keys(ASTM));
  assert.deepEqual(Object.keys(REBAR_UNIT_WEIGHTS), Object.keys(ASTM));
  for (const [size, { d, w }] of Object.entries(ASTM)) {
    assert.equal(REBAR_BAR_DIAMETERS_IN[size], d, `${size} nominal diameter`);
    assert.equal(REBAR_UNIT_WEIGHTS[size], w, `${size} unit weight`);
  }
});

test("ASTM A615: #3 through #8 diameters are the bar number in eighths of an inch", () => {
  for (let n = 3; n <= 8; n++) {
    assert.equal(REBAR_BAR_DIAMETERS_IN[`#${n}`], n / 8, `#${n} is ${n}/8 in`);
  }
});

test("ASTM A615: the #9 bar is the soft-metric transition at a 1.00 in^2 nominal area", () => {
  const area = (Math.PI / 4) * REBAR_BAR_DIAMETERS_IN["#9"] ** 2;
  assert.ok(Math.abs(area - 1.0) < 5e-3, `#9 nominal area ${area} is ~1.00 in^2`);
});

test("ASTM A615: each nominal weight is the nominal area times the unit weight of steel", () => {
  // Steel: 490 lb/ft^3 = 490 / 1728 lb/in^3; weight (lb/ft) = area(in^2) * 12 * rho.
  const rho_lb_in3 = 490 / 1728;
  for (const size of Object.keys(ASTM)) {
    const area = (Math.PI / 4) * REBAR_BAR_DIAMETERS_IN[size] ** 2;
    const predicted = area * 12 * rho_lb_in3;
    const actual = REBAR_UNIT_WEIGHTS[size];
    assert.ok(Math.abs(predicted - actual) / actual < 0.01, `${size}: ${actual} lb/ft within 1% of ${predicted.toFixed(3)}`);
  }
});

test("ASTM A615: both diameter and weight rise strictly with bar size", () => {
  const sizes = Object.keys(ASTM);
  for (let i = 1; i < sizes.length; i++) {
    assert.ok(REBAR_BAR_DIAMETERS_IN[sizes[i]] > REBAR_BAR_DIAMETERS_IN[sizes[i - 1]], `${sizes[i]} diameter > ${sizes[i - 1]}`);
    assert.ok(REBAR_UNIT_WEIGHTS[sizes[i]] > REBAR_UNIT_WEIGHTS[sizes[i - 1]], `${sizes[i]} weight > ${sizes[i - 1]}`);
  }
});

test("ASTM A615: the take-off exposes the weight (a 1 ft straight bar weighs its lb/ft)", () => {
  for (const size of Object.keys(ASTM)) {
    const r = computeRebarSchedule({ rows: [{ size, straight_ft: 1, bends: [], pieces: 1 }] });
    assert.ok(Math.abs(r.total_weight_lb - REBAR_UNIT_WEIGHTS[size]) < 1e-9, `${size}: 1 ft bar weighs ${REBAR_UNIT_WEIGHTS[size]} lb`);
  }
});

test("ASTM A615: the take-off exposes the diameter (a 6 d_b 90-degree bend allowance)", () => {
  // bend_90 adds 6 * d_in of bend allowance; a 0 ft straight bar isolates it.
  for (const size of Object.keys(ASTM)) {
    const r = computeRebarSchedule({ rows: [{ size, straight_ft: 0, bends: ["bend_90"], pieces: 1 }] });
    assert.ok(Math.abs(r.detailed[0].bend_allowance_in - 6 * REBAR_BAR_DIAMETERS_IN[size]) < 1e-9, `${size}: 6 d_b bend`);
  }
});
