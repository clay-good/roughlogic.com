// ABV from gravity: value-pin (calc-kitchen.js).
//
// computeAbvFromGravity: the common brewer's estimate ABV% = (OG - FG) x 131.25; apparent attenuation
//   = (OG - FG)/(OG - 1) x 100. Only the generic sweeps drove it. The 131.25 factor and the
//   attenuation ratio are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAbvFromGravity } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("OG 1.055, FG 1.012 -> 5.64% ABV, ~78% apparent attenuation", () => {
  const r = computeAbvFromGravity({ original_gravity: 1.055, final_gravity: 1.012 });
  assert.ok(near(r.abv_pct, (1.055 - 1.012) * 131.25), "ABV = (OG - FG) x 131.25");
  assert.ok(near(r.apparent_attenuation_pct, (1.055 - 1.012) / (1.055 - 1) * 100), "attenuation = drop / excess");
  assert.ok(r.abv_pct > 5.6 && r.abv_pct < 5.7, "~5.6% ABV");
  assert.ok(r.apparent_attenuation_pct > 78 && r.apparent_attenuation_pct < 78.2, "~78%");
});

test("A bigger gravity drop is a stronger beer", () => {
  const a = computeAbvFromGravity({ original_gravity: 1.055, final_gravity: 1.012 });
  const b = computeAbvFromGravity({ original_gravity: 1.065, final_gravity: 1.010 });
  assert.ok(b.abv_pct > a.abv_pct, "larger drop, higher ABV");
});

test("Guards: FG must be below OG; gravities in the hydrometer range", () => {
  assert.ok(computeAbvFromGravity({ original_gravity: 1.012, final_gravity: 1.055 }).error, "FG above OG refused");
  assert.ok(computeAbvFromGravity({ original_gravity: 1.000, final_gravity: 0.998 }).error, "OG not above 1 refused");
});
