import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

// A reader naming what they WANT computed is not labelling the figure they
// HAVE. "What is the daily rate for a 95000 salary" put 95000 into HOURLY
// RATE, because "rate" names that box and the adjacent "salary" was never
// consulted -- the calculator then answered $197,600,000 a year (2026-12-08).
// The word right after a figure names the box it belongs in, and it outranks a
// label term anywhere else in the sentence.
const PAY = [
  { d: "hourly_rate", l: "Hourly rate", k: "number", u: "usd", r: 1, n: 0 },
  { d: "hours_per_week", l: "Hours per week", k: "number", r: 1, n: 0 },
  { d: "weeks_per_year", l: "Paid weeks per year", k: "number", r: 1, n: 0 },
  { d: "annual_salary", l: "Annual salary", k: "number", u: "usd" },
];

test("a salary does not become an hourly rate", () => {
  for (const q of ["what is the daily rate for a 95000 salary",
                   "hourly rate for a 95000 salary",
                   "95000 salary"]) {
    assert.equal(queryFill(q, PAY).filled.hourly_rate, undefined, q);
  }
});

test("the reader's own labelling still reads", () => {
  assert.equal(queryFill("annual salary 95000", PAY).filled.annual_salary, "95000");
  assert.equal(queryFill("hourly rate 45", PAY).filled.hourly_rate, "45");
  assert.equal(queryFill("45 dollars an hour", PAY).filled.hourly_rate, "45");
});

// The word only counts when it names exactly ONE box and is not itself a
// unit, so an ordinary measurement is untouched.
test("a unit after a figure is still a unit, not a box name", () => {
  const area = [{ d: "a", l: "Floor area", k: "number", u: "ft2", r: 1 }];
  assert.equal(queryFill("floor area 500 sq ft", area).filled.a, "500");
  const duct = [
    { d: "diameter_in", l: "Duct inside diameter (in)", k: "number", u: "in", r: 1 },
    { d: "velocity_fpm", l: "Air velocity (fpm)", k: "number", u: "fpm", r: 1 },
  ];
  const r = queryFill("6 inch duct at 900 feet per minute", duct);
  assert.equal(r.filled.diameter_in, "6");
  assert.equal(r.filled.velocity_fpm, "900");
});
