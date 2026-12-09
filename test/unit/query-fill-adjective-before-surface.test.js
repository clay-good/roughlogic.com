// "A 4x8 raised bed" is a bed measuring four feet by eight. Both the reading
// that turns "AxB" into nominal lumber and the plan reader that fills an area
// looked only at the word immediately after the figures, so the adjective hid
// the noun: "4x8" became a 4-inch by 8-inch stick of wood and the 8 filled an
// eight-inch soil depth, which is a plausible-looking wrong answer rather than
// a blank (2026-12-08).
//
// Exactly one word is stepped over, so a stick of wood described by where it
// is going stays a stick of wood.
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

const SOIL_ROWS = [
  { d: "area_ft2", l: "Area", k: "number", u: "ft2", r: 1 },
  { d: "depth_in", l: "Depth", k: "number", u: "in", r: 1 },
];

test("an adjective does not hide the surface the figures measure", () => {
  const r = queryFill("how many bags of soil for a 4x8 raised bed", SOIL_ROWS);
  assert.equal(r.filled.area_ft2, "32");
  // The 8 is a foot of width, never an eight-inch depth.
  assert.equal(r.filled.depth_in, undefined);
});

test("the depth is still read when the question gives one", () => {
  const r = queryFill("how much soil for a 4 by 8 raised garden bed 10 inches deep", SOIL_ROWS);
  assert.equal(r.filled.area_ft2, "32");
  assert.equal(r.filled.depth_in, "10");
});

test("lumber described by where it is going is still read as lumber", () => {
  // Exactly one word is stepped over. "for a garden bed" puts two there, and
  // "pressure treated deck" likewise, so both stay sticks of wood: the
  // nominal-size rewrite still runs and hands its inches to a depth field.
  // That is the behaviour the narrower reading has to leave alone.
  for (const q of ["how much soil for a 2x6 for a garden bed", "how much soil for a 2x6 pressure treated deck"]) {
    assert.equal(queryFill(q, SOIL_ROWS).filled.depth_in, "6", q);
    assert.equal(queryFill(q, SOIL_ROWS).filled.area_ft2, undefined, q);
  }
});

test("a plan area named plainly is unchanged", () => {
  const rows = [{ d: "area_sf", l: "Area to sheathe", k: "number", u: "ft2", r: 1 }];
  assert.equal(queryFill("how many sheets of plywood for a 24 by 40 floor", rows).filled.area_sf, "960");
});
