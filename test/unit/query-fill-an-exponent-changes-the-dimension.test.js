import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";
import { unitFamily } from "../../field-units.js";

// An exponent CHANGES the dimension, so the bare unit is never the answer once
// one is written. Only ft2 and ft3 declared the caret spelling, so "500 in^4"
// (a moment of inertia) fell back to 500 INCHES and "20 in^3" to 20 inches --
// wrong numbers in a depth box (2026-12-08). The caret forms are declared for
// the rest now, and an exponent the table does not know reads as no unit at
// all rather than as the bare one.
const DEPTH = [{ d: "d", l: "Depth (in)", k: "number", u: "in", r: 1 }];

test("an inches box refuses anything carrying an exponent", () => {
  for (const q of ["moment of inertia 500 in^4", "moment of inertia 500 in⁴",
                   "section modulus 20 in^3", "area 144 in^2", "area 144 in²"]) {
    assert.equal(queryFill(q, DEPTH).filled.d, undefined, q);
  }
});

test("the box that owns the dimension gets the value", () => {
  const cases = [
    ["in4", "moment of inertia 500 in^4", "500"],
    ["in4", "moment of inertia 500 in⁴", "500"],
    ["in3", "section modulus 20 in^3", "20"],
    ["in2", "area 144 in^2", "144"],
    ["yd3", "concrete 3 yd^3", "3"],
    ["yd2", "sod 40 yd^2", "40"],
  ];
  for (const [unit, q, want] of cases) {
    const rows = [{ d: "x", l: "Measured value", k: "number", u: unit, r: 1 }];
    assert.equal(queryFill(q, rows).filled.x, want, `${unit} <- ${q}`);
  }
});

// in4 carried spellings but no family, so unitsCompatible could never match it
// and 14 live moment-of-inertia fields were unreachable by any query.
test("every unit that has a spelling also has a family", () => {
  assert.equal(unitFamily("in4"), "inertia");
  for (const u of ["in2", "in3", "ft2", "ft3", "yd2", "yd3", "in", "ft"]) {
    assert.ok(unitFamily(u), `${u} must belong to a family`);
  }
});

test("a unit with no exponent still reads as it did", () => {
  assert.equal(queryFill("depth 12 in", DEPTH).filled.d, "12");
  assert.equal(queryFill("12 in diameter", DEPTH).filled.d, "12");
  assert.equal(queryFill("area 500 sq ft", [{ d: "a", l: "Area", k: "number", u: "ft2", r: 1 }]).filled.a, "500");
  assert.equal(queryFill("concrete 3 cu yd", [{ d: "v", l: "Volume", k: "number", u: "yd3", r: 1 }]).filled.v, "3");
});
