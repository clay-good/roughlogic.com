// "A ROOF THAT RISES 6 INCHES IN 12" HAS A RUN (2026-12-08).
//
// The pitch rule read "6/12", "6 in 12" and "6:12", but a rise written with
// its unit -- "rises 6 inches in 12", "4 inches per 12 inches", "5 inches per
// foot" -- filled the rise and left the run empty. These are now rise per 12.
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

const rows = [{ d: "rise", l: "Rise", k: "number", u: "in" }, { d: "run", l: "Run", k: "number", u: "in" }];

test("a rise written with its unit, per 12 or per foot, fills rise and run", () => {
  for (const [q, rise] of [
    ["what pitch is a roof that rises 6 inches in 12", "6"],
    ["roof rises 4 inches per 12 inches", "4"],
    ["roof that rises 6 inches for every 12", "6"],
    ["roof rises 5 inches per foot", "5"],
    ["roof pitch 6/12", "6"],
  ]) {
    const f = queryFill(q, rows).filled;
    assert.equal(f.rise, rise, q);
    assert.equal(f.run, "12", q);
  }
});
