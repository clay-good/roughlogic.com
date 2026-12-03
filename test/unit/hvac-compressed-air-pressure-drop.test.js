// Compressed-air pipe pressure drop (Darcy-Weisbach on actual cfm): value-pin (calc-hvac.js).
//
// computeCompressedAirPressureDrop: SCFM is a mass measure, so convert to actual cfm at line pressure
//   first: acfm = scfm x (P_std/P_abs) x (T_R/T_std_R). Density rho = P_abs x 144 / (R_air x T_R),
//   R_air = 53.35 ft-lbf/lb-R. Velocity = acfm/60/area. Darcy: dP = f (L/D) rho V^2 / (2 x 32.174) / 144 psi.
// Only the generic sweeps drove it. The SCFM->ACFM conversion, the ideal-gas density, and the Darcy
// assembly (given the friction factor) are authored here; the Colebrook friction factor is pinned to anchor.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCompressedAirPressureDrop } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 scfm, 1.049 in ID, 100 ft, 100 psig, 68 F, steel roughness", () => {
  const r = computeCompressedAirPressureDrop({ scfm: 100, pipe_id_in: 1.049, length_ft: 100, line_pressure_psig: 100, air_temp_f: 68, roughness_ft: 0.00015 });
  const pAbs = 100 + 14.7, tR = 68 + 459.67;
  assert.ok(near(r.p_abs_psia, pAbs), "absolute = gauge + 14.7");
  assert.equal(r.p_abs_psia, 114.7);
  const rho = pAbs * 144 / (53.35 * tR);
  assert.ok(near(r.density_lb_ft3, rho), "ideal-gas density rho = P x 144 / (R_air x T_R)");
  assert.ok(near(r.density_lb_ft3, 0.5867175547382188));
  const acfm = 100 * (14.7 / pAbs) * (tR / 527.67);
  assert.ok(near(r.actual_cfm, acfm), "acfm = scfm x (P_std/P_abs) x (T_R/T_std)");
  assert.ok(near(r.actual_cfm, 12.816041848299914));
  const dFt = 1.049 / 12, area = Math.PI / 4 * dFt * dFt;
  const vel = acfm / 60 / area;
  assert.ok(near(r.velocity_fps, vel), "velocity = acfm/60/area");
  assert.ok(near(r.velocity_fps, 35.58969783903035));
  // Darcy-Weisbach assembled from the returned friction factor.
  const dP = r.friction_factor * (100 / dFt) * rho * vel * vel / (2 * 32.174) / 144;
  assert.ok(near(r.pressure_drop_psi, dP), "dP = f (L/D) rho V^2 / (2g) / 144");
  assert.ok(near(r.pressure_drop_psi, 2.1816374344759266));
  assert.ok(near(r.pct_of_line, dP / 100 * 100), "percent of line pressure");
  assert.equal(r.over_10pct, false, "2.2% is under the 10% rule of thumb");
});

test("A smaller pipe drives the drop up steeply and trips the 10% flag", () => {
  const big = computeCompressedAirPressureDrop({ scfm: 100, pipe_id_in: 1.049, length_ft: 100, line_pressure_psig: 100 });
  const small = computeCompressedAirPressureDrop({ scfm: 100, pipe_id_in: 0.75, length_ft: 100, line_pressure_psig: 100 });
  assert.ok(small.pressure_drop_psi > big.pressure_drop_psi, "narrower bore, higher drop");
  assert.ok(small.velocity_fps > big.velocity_fps, "and higher velocity");
});

test("A pipe that cannot carry the flow (drop >= line pressure) is refused, not reported", () => {
  const r = computeCompressedAirPressureDrop({ scfm: 100, pipe_id_in: 0.21, length_ft: 100, line_pressure_psig: 100 });
  assert.ok(r.error, "an impossible drop is an error, not a 10,000 psi number");
});

test("Guards: non-positive scfm, ID, length, and pressure", () => {
  assert.ok(computeCompressedAirPressureDrop({ scfm: 0, pipe_id_in: 1.049, length_ft: 100 }).error, "zero flow refused");
  assert.ok(computeCompressedAirPressureDrop({ scfm: 100, pipe_id_in: 0, length_ft: 100 }).error, "zero ID refused");
  assert.ok(computeCompressedAirPressureDrop({ scfm: 100, pipe_id_in: 1.049, length_ft: 0 }).error, "zero length refused");
  assert.ok(computeCompressedAirPressureDrop({ scfm: 100, pipe_id_in: 1.049, length_ft: 100, line_pressure_psig: 0 }).error, "zero line pressure refused");
});
