// Fire department connection supply pressure: value-pin (calc-fire.js).
//
// computeFdcSupplyCheck: engine pressure = FDC pressure + friction loss + elevation (0.434 psi/ft).
//   Friction loss per line = C x (flow_per_line/100)^2 x (length/100), and because loss goes as the
//   SQUARE of flow, one line carrying the full flow loses 4x what two lines each carrying half lose.
//   Authored from the Hazen-Williams friction relation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFdcSupplyCheck as compute } from "../../calc-fire.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 psi FDC, 500 gpm, two 200 ft lines, C=0.677", () => {
  const r = compute({ fdc_pressure_psi: 100, total_flow_gpm: 500, lines: 2, line_length_ft: 200, friction_coefficient: 0.677, elevation_ft: 0 });
  assert.ok(near(r.flow_per_line_gpm, 250), "500 / 2");
  assert.ok(near(r.friction_loss_psi, 0.677 * 2.5 ** 2 * 2), "8.4625 psi");
  assert.ok(near(r.engine_pressure_psi, 108.4625), "100 + 8.4625");
  assert.ok(near(r.elevation_psi, 0));
});

test("one line quadruples the friction loss (square of flow)", () => {
  const r = compute({ fdc_pressure_psi: 100, total_flow_gpm: 500, lines: 2, line_length_ft: 200, friction_coefficient: 0.677, elevation_ft: 0 });
  assert.ok(near(r.single_line_friction_psi, 0.677 * 5 ** 2 * 2), "33.85 psi, 4x the per-line split");
  assert.ok(near(r.single_line_engine_psi, 133.85));
  assert.ok(near(r.single_line_cost_psi, 133.85 - 108.4625), "25.39 psi spent on the one-line choice");
  assert.ok(near(r.single_line_friction_psi, 4 * r.friction_loss_psi), "exactly 4x");
});

test("elevation adds 0.434 psi per foot", () => {
  const r = compute({ fdc_pressure_psi: 100, total_flow_gpm: 500, lines: 2, line_length_ft: 200, friction_coefficient: 0.677, elevation_ft: 40 });
  assert.ok(near(r.elevation_psi, 0.434 * 40), "17.36 psi for 40 ft");
  assert.ok(near(r.engine_pressure_psi, 100 + 0.677 * 2.5 ** 2 * 2 + 0.434 * 40));
});
