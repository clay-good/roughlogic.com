// Flexible-pipe deflection (Modified Iowa / Spangler-Watkins): value-pin (calc-earthwork.js).
//
// computeFlexiblePipeDeflection: soil prism load = cover x density / 144 (psi); the Modified Iowa
//   formula gives deflection % = (lag x bedding x load) / (0.149 x PS + 0.061 x E') x 100, PS the pipe
//   stiffness and E' the modulus of soil reaction. Pass if <= allowable %. Only the generic sweeps
//   drove it. The public-domain Modified Iowa formula is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlexiblePipeDeflection } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12 ft cover, 120 pcf, lag 1.5, K 0.1, PS 46, E' 1000, 5% allowable -> 10 psi load, ~2.2%, pass", () => {
  const r = computeFlexiblePipeDeflection({ cover_ft: 12, soil_density_pcf: 120, deflection_lag: 1.5, bedding_constant: 0.1, pipe_stiffness_psi: 46, soil_modulus_psi: 1000, allowable_pct: 5 });
  assert.ok(near(r.soil_load_psi, 12 * 120 / 144), "prism load = cover x density / 144");
  assert.equal(r.soil_load_psi, 10);
  const expected = (1.5 * 0.1 * 10) / (0.149 * 46 + 0.061 * 1000) * 100;
  assert.ok(near(r.deflection_pct, expected), "Modified Iowa formula");
  assert.ok(r.deflection_pct > 2.2 && r.deflection_pct < 2.3, "~2.2%");
  assert.equal(r.pass, true, "under the 5% allowable");
});

test("A stiffer soil support (higher E') cuts the deflection", () => {
  const soft = computeFlexiblePipeDeflection({ cover_ft: 12, soil_density_pcf: 120, soil_modulus_psi: 500 });
  const firm = computeFlexiblePipeDeflection({ cover_ft: 12, soil_density_pcf: 120, soil_modulus_psi: 2000 });
  assert.ok(firm.deflection_pct < soft.deflection_pct, "better bedding compaction, less deflection");
});

test("Deep cover can exceed the allowable and fail", () => {
  const r = computeFlexiblePipeDeflection({ cover_ft: 40, soil_density_pcf: 120, pipe_stiffness_psi: 46, soil_modulus_psi: 500, allowable_pct: 5 });
  assert.ok(r.deflection_pct > 5, "deep cover over soft soil overshoots");
  assert.equal(r.pass, false);
});

test("Guards: non-positive cover/density/lag/bedding/PS/E'/allowable", () => {
  assert.ok(computeFlexiblePipeDeflection({ cover_ft: 0 }).error, "zero cover refused");
  assert.ok(computeFlexiblePipeDeflection({ cover_ft: 12, soil_density_pcf: 0 }).error, "zero density refused");
  assert.ok(computeFlexiblePipeDeflection({ cover_ft: 12, pipe_stiffness_psi: 0 }).error, "zero pipe stiffness refused");
  assert.ok(computeFlexiblePipeDeflection({ cover_ft: 12, allowable_pct: 0 }).error, "zero allowable refused");
});
