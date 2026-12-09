import { test } from "node:test";
import assert from "node:assert/strict";
import { unitFromLabel } from "../../field-units.js";
import { queryFill } from "../../query-fill.js";

// A bare "(M)" on a chemistry label means MOLAR, and the field-unit reader
// resolves a bare M to METRES, so the box was declared a length. "c1 2 ft"
// filled a concentration with 0.6096 and reported a tidy unit conversion
// (2026-12-09). Three fields on two tiles said it; every "(L)" beside them was
// correctly litres, and every lowercase "(m)" correctly metres.
test("molarity is written as mol/L, which is no unit at all here", () => {
  assert.equal(unitFromLabel("C1 (mol/L, leave 0 to solve)"), null);
  assert.equal(unitFromLabel("Total buffer concentration (mol/L)"), null);
});

// The reading that caused it, kept as the reason this matters: a bare M still
// means metres, which is right everywhere it is actually a length.
test("a bare M is still metres", () => {
  assert.equal(unitFromLabel("Easting (m)"), "m");
  assert.equal(unitFromLabel("Link length (m)"), "m");
});

// The volumes on the same screens keep their litres.
test("the litres beside them are untouched", () => {
  assert.equal(unitFromLabel("V1 (L, leave 0 to solve)"), "l");
  assert.equal(unitFromLabel("Total volume (L)"), "l");
});

// With no unit declared, no length can convert into the box.
test("a length no longer converts into a concentration", () => {
  const rows = [
    { d: "c1", l: "C1", k: "number", r: 1 },
    { d: "v1", l: "V1", k: "number", u: "l", r: 1 },
  ];
  const r = queryFill("c1 2 ft", rows, { name: "Molarity Dilution" });
  assert.notEqual(r.filled.c1, "0.609600000622");
  assert.deepEqual(r.converted || [], []);
  assert.equal(queryFill("c1 0.5", rows, {}).filled.c1, "0.5");
});
