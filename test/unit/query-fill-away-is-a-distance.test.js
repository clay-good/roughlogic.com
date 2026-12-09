// "5 ft from the wall" is an offset, and may fill only a field about a
// distance, offset or setback -- never a ladder's length. The words that mark
// one all name the thing measured from: "from", "off", "away from".
//
// A bare "away" names nothing. "A sub panel 100 feet away" is how long the run
// is, and that one word used to drop the 100 on the way in, so the door asked
// for a run length the question had already given (2026-12-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

const RUN_ROWS = [
  { d: "current_A", l: "Load current", k: "number", u: "a", r: 1 },
  { d: "length_ft", l: "One-way run length", k: "number", u: "ft", r: 1 },
];

test("a bare away is a distance and fills a run length", () => {
  const r = queryFill("what size wire for a 50 amp sub panel 100 feet away", RUN_ROWS);
  assert.equal(r.filled.current_A, "50");
  assert.equal(r.filled.length_ft, "100");
});

// A length field that is not about a distance from anything: the case the
// offset reading exists to protect.
const LADDER_ROWS = [{ d: "ladder_length_ft", l: "Ladder length", k: "number", u: "ft", r: 1 }];

test("a distance measured from something still fills no plain length", () => {
  for (const q of [
    "a ladder 5 feet from the wall",
    "a ladder 5 feet away from the wall",
    "a ladder 5 feet off the wall",
  ]) {
    assert.deepEqual(queryFill(q, LADDER_ROWS).filled, {}, q);
  }
});
