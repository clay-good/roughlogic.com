// A tile whose Mode select opens on one option must answer the same way when
// a caller names no mode at all. The mode words are jargon nobody types, so a
// compute that refuses without one cannot be reached from the agent door: the
// door would have to ask for "markup_percent" or "power-ratio" by name.
//
// Landed 2026-12-08 after "the diagonal of a 3 by 4 rectangle" turned out to be
// refused for exactly this reason (computeLayoutSquaring, spec-v1993).
import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMarkup } from "../../calc-cross.js";
import { computeDecibelConverter } from "../../calc-stage.js";
import { computeSuperheatSubcool } from "../../calc-refrigerant.js";
import { computeLayoutSquaring } from "../../calc-construction.js";

test("markup answers with no mode, as its page opens on Markup percent", () => {
  const r = computeMarkup({ cost: 100, value: 25 });
  assert.equal(r.error, undefined);
  // $100 at 25% markup sells for $125; that profit is 20% of the selling price.
  assert.equal(r.selling_price, 125);
  assert.equal(r.markup_percent, 25);
  assert.equal(r.margin_percent, 20);
  // The default is the page's own first option, not a quietly different one.
  assert.deepEqual(computeMarkup({ cost: 100, value: 25 }), computeMarkup({ cost: 100, value: 25, mode: "markup_percent" }));
});

test("the decibel converter answers with no mode, as its page marks Power ratio selected", () => {
  const r = computeDecibelConverter({ p1: 1, p2: 100 });
  assert.equal(r.error, undefined);
  // 10 log10(100 / 1) = 20 dB.
  assert.equal(r.db, 20);
  assert.deepEqual(computeDecibelConverter({ p1: 1, p2: 100 }), computeDecibelConverter({ p1: 1, p2: 100, mode: "power-ratio" }));
});

test("superheat answers with no mode, as its page opens on Superheat", () => {
  const r = computeSuperheatSubcool({ refrigerant: "R-410A", system_pressure_psig: 118, line_temperature_F: 55 });
  assert.equal(r.error, undefined);
  // R-410A saturates at 40 degF around 118 psig, so a 55 degF line is 15 degF superheated.
  assert.equal(r.saturated_temperature_F, 40);
  assert.equal(r.superheat_F, 15);
  assert.equal(r.band, "in-range");
});

test("layout squaring answers with no mode, as its page opens on Find diagonal", () => {
  const r = computeLayoutSquaring({ side_a: 3, side_b: 4 });
  assert.equal(r.error, undefined);
  assert.equal(r.ideal_diagonal, 5);
});

test("a mode that is named but unknown is still refused", () => {
  assert.match(computeMarkup({ cost: 100, value: 25, mode: "nonsense" }).error, /mode/i);
  assert.match(computeDecibelConverter({ p1: 1, p2: 100, mode: "nonsense" }).error, /Mode must be/);
  assert.match(computeSuperheatSubcool({ refrigerant: "R-410A", system_pressure_psig: 118, line_temperature_F: 55, mode: "nonsense" }).error, /Mode must be/);
  assert.match(computeLayoutSquaring({ side_a: 3, side_b: 4, mode: "nonsense" }).error, /Mode must be/);
});
