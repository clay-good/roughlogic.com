import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

// "12 inch tile" is a square item, and one size fills both of its sides. A
// duct is not: "a 6 inch duct" is round, because a rectangular one is always
// written as two numbers. Reading it as 6 by 6 gave the duct 0.25 sq ft of
// free area instead of 0.196, so 900 ft/min carried 225 CFM instead of 177,
// 27% more air than the duct holds (2026-12-08). Six duct tiles ask for a
// width and a height, and every one of them read it that way.
const DUCT = [
  { d: "vp_avg_inwc", l: "Average velocity pressure", k: "number", u: "inwc", r: 1 },
  { d: "w_in", l: "Duct width", k: "number", u: "in", r: 1 },
  { d: "h_in", l: "Duct height", k: "number", u: "in", r: 1 },
];

test("one size on a round thing is not two sides", () => {
  const r = queryFill("what is the cfm of a 6 inch duct at 900 feet per minute", DUCT);
  assert.equal(r.filled.w_in, undefined);
  assert.equal(r.filled.h_in, undefined);
});

test("two sizes still fill both sides of a duct", () => {
  const r = queryFill("cfm of a 6 by 12 duct", DUCT);
  assert.equal(r.filled.w_in, "6");
  assert.equal(r.filled.h_in, "12");
});

test("a square item still fills both of its sides from one size", () => {
  const rows = [
    { d: "tile_width_in", l: "Tile width", k: "number", u: "in", r: 1 },
    { d: "tile_height_in", l: "Tile height", k: "number", u: "in", r: 1 },
  ];
  const r = queryFill("how many 12 inch tiles do i need", rows);
  assert.equal(r.filled.tile_width_in, "12");
  assert.equal(r.filled.tile_height_in, "12");
});
