// Coolant flow for a heat load: value-pin (calc-mechanic.js).
//
// computeCoolingSystemFlow is the sensible-heat flow identity:
//   gpm = Q / (c x deltaT)
// where c folds density and specific heat into Btu/hr per (gpm x deg F):
//   water     c = 500  (8.33 lb/gal x 60 min/hr x 1.0 Btu/lb-F)
//   50/50 glycol c = 427 (denser but lower specific heat -> ~17% more flow for the same duty)
// Only the generic sweeps drove it. The 500 and 427 constants and the Q/(c dT)
// relation are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoolingSystemFlow } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Water: gpm = Q / (500 x deltaT)", () => {
  const r = computeCoolingSystemFlow({ q_btuh: 150000, dt_f: 20, coolant: "water" });
  assert.equal(r.c, 500, "water constant is 500");
  assert.ok(near(r.gpm, 150000 / (500 * 20)), "150,000 / (500 x 20) = 15 gpm");
  assert.ok(near(r.gpm, 15));
});

test("Water c = 500 is 8.33 lb/gal x 60 min/hr x 1.0 Btu/lb-F", () => {
  const r = computeCoolingSystemFlow({ q_btuh: 150000, dt_f: 20, coolant: "water" });
  assert.ok(near(r.c, 8.33 * 60 * 1.0, 1e-3), "8.33 x 60 x 1.0 = 500 (rounded)");
});

test("50/50 glycol uses c = 427 and so needs more flow for the same duty", () => {
  const water = computeCoolingSystemFlow({ q_btuh: 150000, dt_f: 20, coolant: "water" });
  const glycol = computeCoolingSystemFlow({ q_btuh: 150000, dt_f: 20, coolant: "glycol50" });
  assert.equal(glycol.c, 427, "glycol constant is 427");
  assert.ok(near(glycol.gpm, 150000 / (427 * 20)), "150,000 / (427 x 20)");
  assert.ok(glycol.gpm > water.gpm, "lower c -> more flow for the same Q and dT");
  assert.ok(near(glycol.gpm / water.gpm, 500 / 427), "the flow ratio is exactly 500/427");
});

test("A tighter allowed rise raises the flow proportionally", () => {
  const wide = computeCoolingSystemFlow({ q_btuh: 150000, dt_f: 20, coolant: "water" });
  const tight = computeCoolingSystemFlow({ q_btuh: 150000, dt_f: 10, coolant: "water" });
  assert.ok(near(tight.gpm, 2 * wide.gpm), "half the dT -> twice the flow");
});

test("Bad heat load, rise, and coolant are refused", () => {
  assert.ok(computeCoolingSystemFlow({ q_btuh: 0, dt_f: 20 }).error, "zero load refused");
  assert.ok(computeCoolingSystemFlow({ q_btuh: 150000, dt_f: 0 }).error, "zero rise refused");
  assert.ok(computeCoolingSystemFlow({ q_btuh: 150000, dt_f: 20, coolant: "oil" }).error, "unknown coolant refused");
});
