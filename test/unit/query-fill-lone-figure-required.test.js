// Two rules that work together, landed 2026-12-08.
//
// 1. A LONE figure among several boxes measured the same way is the box the
//    tile cannot answer without. "The superheat at 118 psig and 55 degrees"
//    read the 55 as degF and then dropped it, because four degF boxes tied.
//
// 2. ...but only a lone figure. Two figures in one unit are a pair and must be
//    matched in the order written, so the rule stands down. Without that guard
//    it swapped 111 values across the corpus (a suction for a discharge, an
//    indoor for an outdoor, a start state of charge for a target).
//
// 3. "Heat it BY 20 degrees" is a difference, like "a 20 degree rise", but the
//    word that says so comes before the number. Without this the 20 landed in
//    an outdoor design temperature.
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

// Four degF boxes; only the line temperature is one the tile must have.
const SUPERHEAT_ROWS = [
  { d: "refrigerant", l: "Refrigerant", k: "select", o: ["R-410A", "R-22"], r: 1 },
  { d: "system_pressure_psig", l: "System pressure", k: "number", u: "psig", r: 1 },
  { d: "line_temperature_F", l: "Line temperature", k: "number", u: "degf", n: 1 },
  { d: "indoor_wet_bulb_F", l: "Indoor wet-bulb", k: "number", u: "degf" },
  { d: "outdoor_dry_bulb_F", l: "Outdoor dry-bulb", k: "number", u: "degf" },
  { d: "target_subcool_F", l: "Target subcool", k: "number", u: "degf" },
];

test("a lone temperature fills the only box the tile must have", () => {
  const r = queryFill("what is the superheat at 118 psig and 55 degrees on r-410a", SUPERHEAT_ROWS);
  assert.equal(r.filled.line_temperature_F, "55");
  assert.equal(r.filled.system_pressure_psig, "118");
  // It did not also land in one of the optional boxes.
  assert.equal(r.filled.indoor_wet_bulb_F, undefined);
  assert.equal(r.filled.outdoor_dry_bulb_F, undefined);
  assert.equal(r.filled.target_subcool_F, undefined);
  assert.deepEqual(r.unmatched, []);
});

// A genuine pair: both boxes take the same unit and the question gives both.
const PAIR_ROWS = [
  { d: "indoor_temp_f", l: "Indoor temperature", k: "number", u: "degf", r: 1 },
  { d: "outdoor_temp_f", l: "Outdoor temperature", k: "number", u: "degf" },
];

test("two temperatures stay in the order they were written", () => {
  const r = queryFill("70 degrees and 10 degrees", PAIR_ROWS);
  // Whatever it fills, it must not put the second figure in the first box.
  if ("indoor_temp_f" in r.filled) assert.equal(r.filled.indoor_temp_f, "70");
  if ("outdoor_temp_f" in r.filled) assert.equal(r.filled.outdoor_temp_f, "10");
});

test("a difference written with by fills a difference box", () => {
  const rows = [
    { d: "gallons", l: "Gallons", k: "number", u: "gal", r: 1 },
    { d: "dT_F", l: "Temperature rise", k: "number", u: "degf", r: 1 },
  ];
  const r = queryFill("how many btu to heat 20000 gallons by 10 degrees", rows);
  assert.equal(r.filled.gallons, "20000");
  assert.equal(r.filled.dT_F, "10");
});

test("a difference written with by never fills a plain temperature box", () => {
  const rows = [
    { d: "floor_area_ft2", l: "Floor area", k: "number", u: "ft2", r: 1 },
    { d: "outdoor_design_F", l: "Outdoor temperature", k: "number", u: "degf", r: 1 },
  ];
  const r = queryFill("how many btu to heat a 300 gallon hot tub by 20 degrees", rows);
  assert.equal(r.filled.outdoor_design_F, undefined);
});
