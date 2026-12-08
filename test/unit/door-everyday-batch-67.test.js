// EVERYDAY QUESTIONS, BATCH 67 (2026-12-08): "a 5 minute shower" fills the
// one unitless box whose label opens with minutes and names the shower.
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

const ROWS = [
  { d: "people", l: "People in the household", k: "number", r: 1, n: 0 },
  { d: "shower_min", l: "Minutes per shower", k: "number", r: 1, n: 0 },
  { d: "showers_per_day", l: "Showers per person a day", k: "number", r: 1, n: 0 },
];

test("fill: '8 minute showers' is minutes per shower, not showers a day", () => {
  const f = queryFill("water use for 4 people with 8 minute showers", ROWS).filled;
  assert.deepEqual([f.people, f.shower_min, f.showers_per_day], ["4", "8", undefined]);
});

test("fill: a day count beside a different noun is left alone", () => {
  const rows = [{ d: "days", l: "Days since application", k: "number" }, { d: "rei", l: "Re-entry interval", k: "number", u: "hr" }];
  assert.equal(queryFill("12 hour rei 7 day phi", rows).filled.days, undefined);
});
