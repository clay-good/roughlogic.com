// Antimicrobial dilution and tank fills (FIFRA label math): value-pin (calc-restoration.js).
//
// computeAntimicrobialDilution: finished_gal = area/coverage; concentrate_oz = finished x oz/gal;
//   water_gal = finished - concentrate/128 (128 fl oz per US gallon); tanks = ceil(finished/tank);
//   per_tank_conc_oz = oz/gal x tank. Ratio 1:N mode -> oz/gal = 128/(N+1).
// Only the generic sweeps drove it. The 128 fl oz/gal and the 1:N ratio conversion are authored
// here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAntimicrobialDilution } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 ft^2 at 200 ft^2/gal, 4 oz/gal, 1.5 gal tanks", () => {
  const r = computeAntimicrobialDilution({ affected_area_ft2: 400, coverage_ft2_per_gal: 200, tank_size_gal: 1.5, mode: "oz_per_gal", oz_per_gal: 4 });
  assert.equal(r.finished_gal, 400 / 200, "finished = area / coverage");
  assert.equal(r.finished_gal, 2);
  assert.equal(r.concentrate_oz, 2 * 4, "concentrate = finished gal x oz/gal");
  assert.equal(r.concentrate_oz, 8);
  assert.ok(near(r.water_gal, 2 - 8 / 128), "water = finished - concentrate/128");
  assert.equal(r.water_gal, 1.9375);
  assert.equal(r.per_tank_conc_oz, 4 * 1.5, "per tank = oz/gal x tank size");
  assert.equal(r.tanks_needed, 2, "ceil(2 / 1.5) = 2 fills");
});

test("Ratio 1:15 mode gives 8 oz per gallon (128 / (15+1))", () => {
  const r = computeAntimicrobialDilution({ affected_area_ft2: 400, coverage_ft2_per_gal: 200, tank_size_gal: 1.5, mode: "ratio", ratio_N: 15 });
  assert.ok(near(r.conc_oz_per_gal, 128 / (15 + 1)), "oz/gal = 128 / (N+1)");
  assert.equal(r.conc_oz_per_gal, 8);
  assert.equal(r.concentrate_oz, 16, "2 finished gal x 8 oz/gal");
});

test("Concentrate scales with the finished volume (bigger area, more concentrate)", () => {
  const small = computeAntimicrobialDilution({ affected_area_ft2: 400, coverage_ft2_per_gal: 200, tank_size_gal: 1.5, oz_per_gal: 4 });
  const big = computeAntimicrobialDilution({ affected_area_ft2: 800, coverage_ft2_per_gal: 200, tank_size_gal: 1.5, oz_per_gal: 4 });
  assert.ok(near(big.concentrate_oz / small.concentrate_oz, 2), "twice the area, twice the concentrate");
});

test("Guards: non-positive area/coverage/tank, a bad mode, and an over-strength label rate", () => {
  assert.ok(computeAntimicrobialDilution({ affected_area_ft2: 0, coverage_ft2_per_gal: 200, tank_size_gal: 1.5, oz_per_gal: 4 }).error, "zero area refused");
  assert.ok(computeAntimicrobialDilution({ affected_area_ft2: 400, coverage_ft2_per_gal: 200, tank_size_gal: 1.5, mode: "bogus", oz_per_gal: 4 }).error, "unknown mode refused");
  assert.ok(computeAntimicrobialDilution({ affected_area_ft2: 400, coverage_ft2_per_gal: 200, tank_size_gal: 1.5, oz_per_gal: 200 }).error, "more than 128 oz/gal refused");
});
