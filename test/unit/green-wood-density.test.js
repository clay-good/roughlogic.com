// Green wood density by species: bound + relationship hold (calc-arborist.js).
//
// GREEN_DENSITY gives the green (freshly cut) density (lb/ft^3) of each species,
// used to estimate the weight of a log or limb section for rigging. The mutation
// screen (docs/table-mutation-screen.md) found 6 of its 12 numbers held by no
// test. A green density that is too low under-states the static load a tree-
// rigging drop then multiplies.
//
// The values come from FPL Technical Note 218 (green column), which itself warns
// they can be off by ~20% for a given piece, so the exact figures are NOT value-
// pinned here; this test holds the relationships that must hold regardless of the
// edition/source, driven through computeLogLimbWeight (which returns density):
//   - every density sits in a plausible green-wood range;
//   - the dense hardwoods outweigh the light softwoods, and the generic hardwood
//     outweighs the generic softwood;
//   - section weight scales with density;
//   - a misspelled species is rejected rather than silently weighed as something
//     lighter (a documented past bug).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLogLimbWeight } from "../../calc-arborist.js";

const LOG = { butt_dia_in: 12, top_dia_in: 8, length_ft: 10 };
const densityOf = (species) => computeLogLimbWeight({ ...LOG, species }).density;
const weightOf = (species) => computeLogLimbWeight({ ...LOG, species }).weight_lb;

const SPECIES = [
  "red_oak", "white_oak", "sugar_maple", "ash", "elm", "hickory",
  "douglas_fir", "southern_pine", "eastern_white_pine", "cottonwood",
  "generic_hardwood", "generic_softwood",
];

test("green densities sit in a plausible range for fresh wood", () => {
  for (const s of SPECIES) {
    const d = densityOf(s);
    assert.ok(d >= 30 && d <= 70, `${s}: green density ${d} outside 30-70 lb/ft^3`);
  }
});

test("dense hardwoods outweigh light softwoods, generic hardwood over generic softwood", () => {
  const heavyHardwoods = ["hickory", "red_oak", "white_oak"];
  const lightSoftwoods = ["douglas_fir", "eastern_white_pine"];
  const minHard = Math.min(...heavyHardwoods.map(densityOf));
  const maxSoft = Math.max(...lightSoftwoods.map(densityOf));
  assert.ok(minHard > maxSoft, "dense hardwoods should be denser than the light softwoods");
  assert.ok(densityOf("generic_hardwood") > densityOf("generic_softwood"), "generic hardwood denser than generic softwood");
});

test("section weight scales with green density", () => {
  // Same log geometry: a denser species weighs more.
  assert.ok(weightOf("hickory") > weightOf("douglas_fir"), "hickory log heavier than douglas fir");
  // Weight is proportional to density, so the ratio of weights equals the ratio
  // of densities.
  const wr = weightOf("hickory") / weightOf("douglas_fir");
  const dr = densityOf("hickory") / densityOf("douglas_fir");
  assert.ok(Math.abs(wr - dr) < 1e-9, "weight ratio should equal density ratio");
});

test("a misspelled species is rejected, not silently weighed as something lighter", () => {
  const r = computeLogLimbWeight({ ...LOG, species: "red_oakk" });
  assert.ok(r.error && /Unknown species/.test(r.error), r.error || "expected an unknown-species error");
});
