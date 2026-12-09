import { test } from "node:test";
import assert from "node:assert/strict";
import { unitFromLabel } from "../../field-units.js";

// "Dry product rate per acre (in the unit above)" was read as INCHES, off the
// English word "in": the connective rule accepts a unit followed by "the", so a
// prose sentence became a unit declaration and a mass-per-acre box would take
// "2 ft" as 24 (2026-12-09). The unit there depends on a product-unit select,
// so no unit can be pinned at all.
test("a parenthetical that defers to another field declares no unit", () => {
  assert.equal(unitFromLabel("Dry product rate per acre (in the unit above)"), null);
  assert.equal(unitFromLabel("Liquid product rate per acre (in the unit above)"), null);
  assert.equal(unitFromLabel("Quantity of work (same unit as the rate below: sq ft, sheets, linear ft)"), null);
  assert.equal(unitFromLabel("Fuel used in a heating season (same unit as the fuel above: gal, therms or kWh)"), null);
});

// The connective rule this rides on is still wanted: a real unit leading a note
// reads as that unit.
test("a unit leading a note still reads", () => {
  assert.equal(unitFromLabel("Spacing (in o.c.)"), "in");
  assert.equal(unitFromLabel("Mounting height (in above the floor)"), "in");
});

// Only the deferral is refused. A unit with a short note beside it is NOT a
// list of alternatives, and an earlier attempt to tell those apart stripped the
// unit from 240 fields that read "(ft, plan)" or "(lb, LRFD)".
test("a unit with a short note keeps it", () => {
  assert.equal(unitFromLabel("Total eave length (ft, plan)"), "ft");
  assert.equal(unitFromLabel("Factored uplift Nua (lb, LRFD)"), "lb");
  assert.equal(unitFromLabel("ON potential (V, negative)"), "v");
  assert.equal(unitFromLabel("Breaker rating (A: 15, 20, 30...)"), "a");
});
