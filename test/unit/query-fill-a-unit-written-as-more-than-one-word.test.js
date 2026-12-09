import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

// The quantity scanner hands back ONE word as the unit. Several units are
// written as more than that, and the unit table has always declared them -- it
// just had no reader, so each came back as its first word and filled whatever
// box that unit fits. 35 of the table's 296 spellings were unreadable on
// 2026-12-08, "feet per second" among them since the day fps was added.
//
// Three of them were worse than blanks. These are the wrong numbers.
const DEPTH = [{ d: "d", l: "Depth (in)", k: "number", u: "in", r: 1 }];
const LENGTH = [{ d: "d", l: "Length (ft)", k: "number", u: "ft", r: 1 }];
const VOLUME = [{ d: "d", l: "Volume (ft3)", k: "number", u: "ft3", r: 1 }];

test("a static pressure in inches of water is not a depth in inches", () => {
  for (const q of ["0.25 in w.c.", "0.25 in. w.c.", "0.25 in wg", "0.25 in. w.g."]) {
    assert.equal(queryFill(`static pressure ${q}`, DEPTH).filled.d, undefined, q);
  }
  const wc = [{ d: "d", l: "Static pressure (in. w.c.)", k: "number", u: "inwc", r: 1 }];
  assert.equal(queryFill("static pressure 0.25 in w.c.", wc).filled.d, "0.25");
  assert.equal(queryFill("static pressure 0.25 in. w.c.", wc).filled.d, "0.25");
});

test("an area written with an exponent is not a length", () => {
  assert.equal(queryFill("floor area 500 ft^2", LENGTH).filled.d, undefined);
  assert.equal(queryFill("floor area 500 ft²", LENGTH).filled.d, undefined);
  const area = [{ d: "d", l: "Floor area", k: "number", u: "ft2", r: 1 }];
  assert.equal(queryFill("floor area 500 ft^2", area).filled.d, "500");
  assert.equal(queryFill("floor area 500 ft²", area).filled.d, "500");
});

test("a specific volume is not a volume", () => {
  assert.equal(queryFill("specific volume 0.5 ft^3/lb", VOLUME).filled.d, undefined);
  assert.equal(queryFill("specific volume 0.5 cu ft/lb", VOLUME).filled.d, undefined);
  const sv = [{ d: "d", l: "Specific volume (ft^3/lb)", k: "number", u: "ft3lb", r: 1 }];
  assert.equal(queryFill("specific volume 0.5 ft^3/lb", sv).filled.d, "0.5");
});

// Only a spelling the table itself declares can win, which is what keeps the
// ordinary readings -- and the per-time rates -- exactly as they were.
test("an ordinary unit, and a per-time rate, still read as they did", () => {
  assert.equal(queryFill("length 40 ft", LENGTH).filled.d, "40");
  assert.equal(queryFill("12 in diameter", DEPTH).filled.d, "12");
  assert.equal(queryFill("12 in. deep", DEPTH).filled.d, "12");
  assert.equal(queryFill("floor area 500 sq ft", [{ d: "d", l: "Floor area", k: "number", u: "ft2", r: 1 }]).filled.d, "500");
  assert.equal(queryFill("concrete 3 cu yd", [{ d: "d", l: "Volume", k: "number", u: "yd3", r: 1 }]).filled.d, "3");

  const rate = [
    { d: "watts", l: "Power draw (W)", k: "number", u: "w", r: 1 },
    { d: "hours_per_day", l: "Hours used per day", k: "number", u: "hr", r: 1 },
  ];
  const r = queryFill("1500 watt heater for 8 hours per day", rate);
  assert.equal(r.filled.watts, "1500");
  assert.equal(r.filled.hours_per_day, "8");
});
