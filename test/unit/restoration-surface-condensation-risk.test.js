// Surface condensation risk via Magnus dew point (ANSI/IICRC S500): value-pin (calc-restoration.js).
//
// computeSurfaceCondensationRisk: tc = (air_F-32)x5/9; gamma = ln(RH/100) + 17.625 tc/(243.04+tc);
//   dew_C = 243.04 gamma/(17.625 - gamma); dew_F = dew_C x 9/5 + 32; margin = surface_F - dew_F;
//   condensing when margin <= 0.
// Only the generic sweeps drove it. The Magnus 17.625 / 243.04 constants and the F<->C
// conversions are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSurfaceCondensationRisk } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

function dewF(airF, rh) {
  const tc = (airF - 32) * 5 / 9;
  const g = Math.log(rh / 100) + (17.625 * tc) / (243.04 + tc);
  const dewC = (243.04 * g) / (17.625 - g);
  return dewC * 9 / 5 + 32;
}

test("80 F air, 50% RH, 50 F surface -> dew point 59.7 F, condensing", () => {
  const r = computeSurfaceCondensationRisk({ air_temp_f: 80, air_rh_pct: 50, surface_temp_f: 50 });
  assert.ok(near(r.dew_point_f, dewF(80, 50)), "matches the authored Magnus dew point");
  assert.ok(near(r.dew_point_f, 59.6987553977239));
  assert.ok(near(r.margin_f, 50 - r.dew_point_f), "margin = surface - dew point");
  assert.ok(near(r.margin_f, -9.6987553977239));
  assert.equal(r.condensing, 1, "a surface below the dew point is condensing");
});

test("Warming the surface above the dew point clears the risk", () => {
  const r = computeSurfaceCondensationRisk({ air_temp_f: 80, air_rh_pct: 50, surface_temp_f: 65 });
  assert.ok(near(r.dew_point_f, 59.6987553977239), "dew point unchanged by the surface temp");
  assert.ok(near(r.margin_f, 5.3012446022761));
  assert.equal(r.condensing, 0, "65 F surface is above the 59.7 F dew point");
});

test("Lower humidity lowers the dew point", () => {
  const damp = computeSurfaceCondensationRisk({ air_temp_f: 80, air_rh_pct: 60, surface_temp_f: 50 });
  const dry = computeSurfaceCondensationRisk({ air_temp_f: 80, air_rh_pct: 30, surface_temp_f: 50 });
  assert.ok(dry.dew_point_f < damp.dew_point_f, "drier air condenses only on a colder surface");
});

test("Guards: a blank air or surface temperature, and RH outside (0,100]", () => {
  assert.ok(computeSurfaceCondensationRisk({ air_temp_f: null, air_rh_pct: 50, surface_temp_f: 50 }).error, "blank air temp refused");
  assert.ok(computeSurfaceCondensationRisk({ air_temp_f: 80, air_rh_pct: 50, surface_temp_f: null }).error, "blank surface temp refused");
  assert.ok(computeSurfaceCondensationRisk({ air_temp_f: 80, air_rh_pct: 0, surface_temp_f: 50 }).error, "zero RH refused");
});
