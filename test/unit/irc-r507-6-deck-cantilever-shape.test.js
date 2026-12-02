// IRC Table R507.6 deck-joist cantilever: shape + anchor hold (calc-construction.js).
//
// _R507_6_CANTILEVER gives the maximum deck-joist cantilever (ft) by species,
// nominal joist size and back-span (IRC Table R507.6, 40 psf live load). The
// mutation screen (docs/table-mutation-screen.md) found 74 of 80 numbers held by
// no test. Too long a cantilever puts the joist past its limit -- a deck-collapse
// hazard -- so this is a life-safety table.
//
// The full cell values need the IRC table (ICC/up.codes refused the fetch here),
// so the interior cells are not value-verified. But the table has strong required
// structure, and computeJoistCantileverCheck exposes each cell as table_limit_ft
// (null = NP). The test pins that structure plus the two anchors the code
// documents (a widely cited pair): at a 10 ft back-span, 2x10 southern pine allows
// 2.5 ft and 2x6 southern pine is not permitted.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeJoistCantileverCheck } from "../../calc-construction.js";

const BACKSPANS = [4, 6, 8, 10, 12, 14, 16, 18];
const SIZES = ["2x6", "2x8", "2x10", "2x12"];
// Weakest -> strongest bending group.
const SPECIES_WEAK_TO_STRONG = ["redwood_cedar_pine", "df_hf_spf", "southern_pine"];

const cell = (species, joist_size, backspan_ft) =>
  computeJoistCantileverCheck({ backspan_ft, overhang_ft: 0, joist_size, species }).table_limit_ft;

test("IRC R507.6: a permitted cantilever is positive and never exceeds back-span / 4", () => {
  for (const species of SPECIES_WEAK_TO_STRONG) {
    for (const joist_size of SIZES) {
      for (const backspan_ft of BACKSPANS) {
        const v = cell(species, joist_size, backspan_ft);
        if (v === null) continue; // NP
        assert.ok(v > 0, `${species}/${joist_size}/${backspan_ft}ft: non-positive`);
        assert.ok(v <= backspan_ft / 4 + 1e-9, `${species}/${joist_size}/${backspan_ft}ft: ${v} exceeds backspan/4`);
      }
    }
  }
});

test("IRC R507.6: a deeper joist is never NP where a shallower one is permitted, and allows at least as much", () => {
  for (const species of SPECIES_WEAK_TO_STRONG) {
    for (const backspan_ft of BACKSPANS) {
      for (let i = 1; i < SIZES.length; i++) {
        const shallow = cell(species, SIZES[i - 1], backspan_ft);
        const deep = cell(species, SIZES[i], backspan_ft);
        if (shallow === null) continue;
        assert.ok(deep !== null, `${species}/${backspan_ft}ft: ${SIZES[i]} NP while ${SIZES[i - 1]} permitted`);
        assert.ok(deep >= shallow - 1e-9, `${species}/${backspan_ft}ft: ${SIZES[i]} < ${SIZES[i - 1]}`);
      }
    }
  }
});

test("IRC R507.6: a stronger species is never NP where a weaker one is permitted, and allows at least as much", () => {
  for (const joist_size of SIZES) {
    for (const backspan_ft of BACKSPANS) {
      for (let i = 1; i < SPECIES_WEAK_TO_STRONG.length; i++) {
        const weak = cell(SPECIES_WEAK_TO_STRONG[i - 1], joist_size, backspan_ft);
        const strong = cell(SPECIES_WEAK_TO_STRONG[i], joist_size, backspan_ft);
        if (weak === null) continue;
        assert.ok(strong !== null, `${joist_size}/${backspan_ft}ft: stronger species NP while weaker permitted`);
        assert.ok(strong >= weak - 1e-9, `${joist_size}/${backspan_ft}ft: stronger species allows less`);
      }
    }
  }
});

test("IRC R507.6: once a cell is NP it stays NP at a longer back-span (permitted cells are a prefix)", () => {
  for (const species of SPECIES_WEAK_TO_STRONG) {
    for (const joist_size of SIZES) {
      let seenNP = false;
      for (const backspan_ft of BACKSPANS) {
        const v = cell(species, joist_size, backspan_ft);
        if (v === null) seenNP = true;
        else assert.ok(!seenNP, `${species}/${joist_size}: permitted at ${backspan_ft}ft after an NP at a shorter back-span`);
      }
    }
  }
});

test("IRC R507.6: the documented anchors hold (10 ft back-span)", () => {
  assert.equal(cell("southern_pine", "2x10", 10), 2.5, "2x10 SP at 10 ft allows 2.5 ft");
  assert.equal(cell("southern_pine", "2x6", 10), null, "2x6 SP at 10 ft is NP");
});
