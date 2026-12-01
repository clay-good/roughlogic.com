// NEC Chapter 9 Table 8 conductor circular-mil areas (kcmil ladder): value hold.
//
// _STD_SIZE_CMILS (calc-electrical.js) carries the standard conductor sizes and
// their circular-mil areas, from 14 AWG to 2000 kcmil, used to round a required
// area up to the next standard size. The mutation screen
// (docs/table-mutation-screen.md) found 25 of its 28 numbers held by no test.
//
// The AWG rows (14 .. 3/0) repeat the ASTM B258 circular-mil areas already held
// by test/unit/awg-circular-mils-table.test.js; the kcmil rows (250 .. 2000) are
// the part this copy adds, and they are what the screen's survivors are. This
// test pins the whole kcmil ladder, including 4/0 (the AWG rung just below it).
//
// The only code path that reads _STD_SIZE_CMILS is computeBondingJumper's NEC
// 250.102(C)(1) 12.5% rule: for service phase conductors above 1100 kcmil
// copper, the supply-side jumper is at least 0.125 x the phase area, rounded UP
// to a standard size. Driving service_kcmil sweeps 0.125 x that area across the
// ladder, so each rung is the unique round-up answer for an area just below it.
//
// The kcmil areas are definitional (K kcmil = K x 1000 circular mils) and 4/0 =
// 211,600 cmil is NEC Chapter 9 Table 8; the expected values are authored here
// from that definition and the table, never read from the code (free read-only
// at nfpa.org/freeaccess).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBondingJumper } from "../../calc-electrical.js";

// [size label, circular mils]; kcmil rows are K * 1000 by definition.
const NEC_CH9_T8_UPPER = [
  ["4/0", 211600], ["250", 250000], ["300", 300000], ["350", 350000],
  ["400", 400000], ["500", 500000], ["600", 600000], ["700", 700000],
  ["750", 750000], ["800", 800000], ["900", 900000], ["1000", 1000000],
  ["1250", 1250000], ["1500", 1500000], ["1750", 1750000], ["2000", 2000000],
];
// The base below 4/0 on this path is the Table 250.66 copper ceiling, 3/0 =
// 167,800 cmil, so the 12.5% branch starts rounding up at 4/0.
const BASE_BELOW = 167800;

// required_jumper = roundUp(0.125 * service_kcmil * 1000) = roundUp(125 * skc).
// To make the required area land in (prev, area], drive service_kcmil there.
const jumperFor = (service_kcmil) =>
  computeBondingJumper({ mode: "supply-side", material: "copper", service_kcmil }).required_jumper;

test("NEC Ch9 T8: the kcmil ladder rounds up to the right standard size at every rung", () => {
  NEC_CH9_T8_UPPER.forEach(([label, area], i) => {
    const prev = i > 0 ? NEC_CH9_T8_UPPER[i - 1][1] : BASE_BELOW;
    const mid = ((prev / 125) + (area / 125)) / 2; // 125 * mid is mid-gap below `area`
    assert.equal(jumperFor(mid), label, `mid-gap below ${label} (${area} cmil)`);
    assert.equal(jumperFor(area / 125), label, `at the ${label} boundary (${area} cmil)`);
  });
});

test("NEC Ch9 T8: circular-mil areas strictly increase up the ladder", () => {
  let prev = BASE_BELOW;
  for (const [, area] of NEC_CH9_T8_UPPER) {
    assert.ok(area > prev, `area ${area} not greater than the smaller size (${prev})`);
    prev = area;
  }
});
