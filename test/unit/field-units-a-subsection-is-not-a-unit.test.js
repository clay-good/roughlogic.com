import { test } from "node:test";
import assert from "node:assert/strict";
import { unitFromLabel } from "../../field-units.js";

// A field's unit is read off its label, and an electrical label routinely ends
// in the code subsection it came from: "RV demand factor from Table
// 551.73(A)". A bare "a" is a declared spelling for amps, so that demand
// factor resolved to AMPS and the box would have taken "20 amps". "(B)", "(C)"
// and "(J)" escaped only because they are not spellings of anything. Keyed on
// the citation rather than the letter (2026-12-08).
test("a trailing code subsection is not a unit", () => {
  for (const label of [
    "RV demand factor from Table 551.73(A)",
    "Demand factor per 220.42(A)",
    "Load per 220.14(A)",
    "Adjustment from Table 310.15(B)",
  ]) {
    assert.equal(unitFromLabel(label), null, label);
  }
});

// ...and a unit in a trailing parenthetical after a WORD still reads, which is
// what the overwhelming majority of these labels are.
test("a real unit in a trailing parenthetical still reads", () => {
  assert.equal(unitFromLabel("Phase current (A)"), "a");
  assert.equal(unitFromLabel("Line voltage (V)"), "v");
  assert.equal(unitFromLabel("Motor power (W)"), "w");
  assert.equal(unitFromLabel("Line inside diameter (in)"), "in");
  assert.equal(unitFromLabel("Wind span (ft) -- half the span"), "ft");
  assert.equal(unitFromLabel("Dry-bulb temp (F)"), "degf");
});

// The ambiguous single letters this file has always refused stay refused.
test("an ambiguous coefficient letter is still not a unit", () => {
  assert.equal(unitFromLabel("Hazen-Williams roughness (C)"), null);
  assert.equal(unitFromLabel("Coefficient (F)"), null);
});
