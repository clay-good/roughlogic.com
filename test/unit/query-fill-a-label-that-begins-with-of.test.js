import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill, labelTerms } from "../../query-fill.js";

// "Of this number" is the box that "1 percent OF 250000" is talking about, and
// every word of that label was being discarded: "this" and "number" are both
// stopwords and "of" is under the four-character floor. The row had NO TERMS AT
// ALL, so nothing could ever name it -- the plainest phrasing of one of the
// simplest calculators in the catalogue filled the percent, then asked for the
// number the reader had just typed (2026-12-08).
const PCT = [
  { d: "percent", l: "Percent", k: "number", u: "pct", r: 1 },
  { d: "number", l: "Of this number", k: "number", r: 1 },
];

test("a label that begins with of is named by that word", () => {
  assert.deepEqual([...labelTerms("Of this number")], ["of"]);
});

test("the plainest percent question fills both boxes", () => {
  for (const q of ["1 percent of 250000", "5 percent of 1200", "what is 15 percent of 80"]) {
    const f = queryFill(q, PCT, { name: "Percent of a Number" }).filled;
    assert.equal(f.percent, q.match(/(\d+) percent/)[1], q);
    assert.equal(f.number, q.match(/of (\d+)/)[1], q);
  }
});

// The other three labels that begin with "of" are sub-counts of a figure
// already given, and they carried terms of their own; "of" only adds to them.
test("a sub-count label keeps its own terms", () => {
  const terms = [...labelTerms("Of those, van spaces provided")];
  assert.ok(terms.includes("of"), "of");
  assert.ok(terms.includes("provided"), "provided");
  const park = [
    { d: "total_spaces", l: "Total parking spaces provided", k: "number", r: 1 },
    { d: "provided_van", l: "Of those, van spaces provided", k: "number", r: 1 },
  ];
  assert.equal(queryFill("200 total spaces of those 4 van spaces", park, {}).filled.provided_van, "4");
});
