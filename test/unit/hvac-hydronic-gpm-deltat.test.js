// Hydronic design flow GPM = Q/(factor*dT): value-pin (calc-hvac.js).
//
// computeHydronicGpmDeltat rearranges the water-side transport Q = 500*GPM*dT
// (500 = 8.33 lb/gal * 60 min/h * 1.0 Btu/lb-degF) to GPM = Q/(500*dT); the
// chilled-water shortcut is GPM = 24*tons/dT (12,000/500 = 24), and a glycol
// factor below 500 raises the flow. Only the generic bounds sweeps drove it; no
// test pinned the values. They are the heat-transport relation, not read from
// the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydronicGpmDeltat } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Tons convert at 12,000 Btu/h; Btu/h pass through", () => {
  assert.equal(computeHydronicGpmDeltat({ load: 10, unit_tons: 1, dt_f: 10, factor: 500 }).q_btuh, 120000, "10 tons -> 120,000 Btu/h");
  assert.equal(computeHydronicGpmDeltat({ load: 120000, unit_tons: 0, dt_f: 10, factor: 500 }).q_btuh, 120000, "Btu/h unchanged");
});

test("Design flow GPM = Q/(factor*dT); the chilled-water shortcut is 24*tons/dT", () => {
  const r = computeHydronicGpmDeltat({ load: 10, unit_tons: 1, dt_f: 10, factor: 500 });
  assert.ok(near(r.gpm, 120000 / (500 * 10)), "GPM = Q/(500 dT)");
  // 10 tons at 10 degF -> 24 gpm (the 24*tons/dT rule).
  assert.equal(r.gpm, 24, "24 * tons/dT");
});

test("The delta-T is the lever: doubling dT halves the flow", () => {
  const a = computeHydronicGpmDeltat({ load: 120000, unit_tons: 0, dt_f: 10, factor: 500 });
  const b = computeHydronicGpmDeltat({ load: 120000, unit_tons: 0, dt_f: 20, factor: 500 });
  assert.ok(near(b.gpm, a.gpm / 2), "double dT -> half GPM");
});

test("A glycol factor below 500 raises the required flow", () => {
  const water = computeHydronicGpmDeltat({ load: 120000, unit_tons: 0, dt_f: 10, factor: 500 });
  const glycol = computeHydronicGpmDeltat({ load: 120000, unit_tons: 0, dt_f: 10, factor: 470 });
  assert.ok(near(glycol.gpm, water.gpm * 500 / 470), "GPM scales as 1/factor");
  assert.ok(glycol.gpm > water.gpm, "lower factor -> more flow");
});

test("Invalid inputs and the unit flag are refused", () => {
  assert.ok(computeHydronicGpmDeltat({ load: 0, unit_tons: 1, dt_f: 10 }).error, "load <= 0");
  assert.ok(computeHydronicGpmDeltat({ load: 10, unit_tons: 1, dt_f: 0 }).error, "dT <= 0");
  assert.ok(computeHydronicGpmDeltat({ load: 10, unit_tons: 1, dt_f: 10, factor: 0 }).error, "factor <= 0");
  assert.ok(computeHydronicGpmDeltat({ load: 10, unit_tons: 2, dt_f: 10 }).error, "unit flag must be 0 or 1");
});
