// Insulating glazing unit U-factor: value-pin (calc-specialtytrades.js).
//
// computeIguUFactor: everything in a glazing unit is in SERIES, so R_total = indoor film + outdoor film
//   + lites x R/lite + gaps x R/gap, U = 1/R_total, and the interior surface runs
//   T_surface = T_in - U x R_indoor_film x (T_in - T_out). Dew point by the Magnus relation (A=17.625,
//   B=243.04). Expected values authored from those published relations, not read from the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeIguUFactor as compute } from "../../calc-specialtytrades.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Magnus dew point, reproduced independently.
function dewPointF(tempF, rhPct) {
  const A = 17.625, B = 243.04;
  const tC = (tempF - 32) / 1.8;
  const g = Math.log(rhPct / 100) + A * tC / (B + tC);
  return (B * g / (A - g)) * 1.8 + 32;
}

test("clear double-glazed unit, 70 F in / 0 F out, 40% RH", () => {
  const r = compute({ lites: 2, r_per_lite: 0.03, r_gap: 1.02, r_indoor_film: 0.68, r_outdoor_film: 0.17, indoor_temp_f: 70, outdoor_temp_f: 0, indoor_rh_pct: 40 });
  const rTotal = 0.68 + 0.17 + 2 * 0.03 + 1 * 1.02;
  const u = 1 / rTotal;
  assert.equal(r.gaps, 1, "two lites make one gap");
  assert.ok(near(r.r_total, rTotal), "series sum = R-1.93");
  assert.ok(near(r.u_factor, u), "1 / R_total ~ U-0.518");
  assert.ok(near(r.surface_temp_f, 70 - u * 0.68 * 70), "T_in - U R_film dT ~ 45.3 F");
  assert.ok(near(r.dew_point_f, dewPointF(70, 40)), "Magnus dew point ~ 44.6 F");
  assert.ok(near(r.margin_f, (70 - u * 0.68 * 70) - dewPointF(70, 40)));
  assert.equal(r.condenses, false, "surface is ~0.8 F above the dew point");
});

test("a low-e argon unit runs warmer at the surface and keeps more margin", () => {
  const clear = compute({ lites: 2, r_per_lite: 0.03, r_gap: 1.02, r_indoor_film: 0.68, r_outdoor_film: 0.17, indoor_temp_f: 70, outdoor_temp_f: 0, indoor_rh_pct: 40 });
  const lowe = compute({ lites: 2, r_per_lite: 0.03, r_gap: 2.13, r_indoor_film: 0.68, r_outdoor_film: 0.17, indoor_temp_f: 70, outdoor_temp_f: 0, indoor_rh_pct: 40 });
  assert.ok(lowe.u_factor < clear.u_factor, "a better gap lowers U");
  assert.ok(lowe.surface_temp_f > clear.surface_temp_f, "and warms the interior glass");
  assert.ok(lowe.margin_f > clear.margin_f, "more degrees above the dew point");
});

test("raising indoor humidity to 55% condenses the clear unit", () => {
  const r = compute({ lites: 2, r_per_lite: 0.03, r_gap: 1.02, r_indoor_film: 0.68, r_outdoor_film: 0.17, indoor_temp_f: 70, outdoor_temp_f: 0, indoor_rh_pct: 55 });
  assert.ok(near(r.dew_point_f, dewPointF(70, 55)), "dew point climbs to ~53 F");
  assert.equal(r.condenses, true, "the clear unit's 45 F surface is now below the dew point");
});
