// Reference evapotranspiration ET0 (Hargreaves / FAO-56): value-pin (calc-farmproduction.js).
//
// computeReferenceEt0: ET0 = 0.0023 (Tmean + 17.8) sqrt(Tmax - Tmin) Ra, temperatures in C, Ra the
//   extraterrestrial radiation (equivalent evaporation, mm/day) from the FAO-56 Annex 2 astronomical
//   equations by latitude and mid-month day of year. Only the generic sweeps drove it. The Hargreaves
//   equation and the FAO-56 Ra chain are re-derived here from the published standard, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReferenceEt0 as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// FAO-56 Annex 2, re-implemented here independently of the module.
function faoEt0(lat, monthIndex, tmaxF, tminF) {
  const J = Math.floor(30.4 * (monthIndex + 1) - 15 + 1e-9);
  const tmaxC = (tmaxF - 32) * 5 / 9, tminC = (tminF - 32) * 5 / 9;
  const tmeanC = (tmaxC + tminC) / 2, dT = tmaxC - tminC;
  const phi = lat * Math.PI / 180;
  const dr = 1 + 0.033 * Math.cos(2 * Math.PI * J / 365);
  const dec = 0.409 * Math.sin(2 * Math.PI * J / 365 - 1.39);
  const ws = Math.acos(Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(dec))));
  const Ra = (24 * 60 / Math.PI) * 0.0820 * dr * (ws * Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.sin(ws));
  const et0mm = 0.0023 * (Ra / 2.45) * (tmeanC + 17.8) * Math.sqrt(dT);
  return { J, Ra, et0mm, et0in: et0mm / 25.4 };
}

test("Lat 45N, July, 86/59 F -> J 197, Ra 40.49 MJ/m2/day, ET0 0.2336 in/day", () => {
  const r = compute({ latitude_deg: 45, month: "jul", tmax_f: 86, tmin_f: 59 });
  const want = faoEt0(45, 6, 86, 59);
  assert.equal(r.day_of_year, want.J, "FAO-56 mid-month day of year = 197");
  assert.ok(near(r.ra_mj_m2_day, want.Ra, 1e-9), "extraterrestrial radiation Ra = 40.49");
  assert.ok(near(r.et0_mm_day, want.et0mm, 1e-9), "Hargreaves ET0 in mm/day");
  assert.ok(near(r.et0_in_day, want.et0in, 1e-9), "ET0 in in/day");
  assert.ok(near(r.et0_in_day, 0.23360, 1e-4), "~0.234 in/day at a hot mid-summer peak");
});

test("A wider day/night temperature range raises ET0 (stands in for clear, dry air)", () => {
  const narrow = compute({ latitude_deg: 45, month: "jul", tmax_f: 80, tmin_f: 70 });
  const wide = compute({ latitude_deg: 45, month: "jul", tmax_f: 90, tmin_f: 60 });
  assert.ok(wide.et0_in_day > narrow.et0_in_day, "bigger dT -> higher ET0 at the same mean");
});

test("Guards: missing temps, latitude beyond the polar circles, bad month, Tmax below Tmin", () => {
  assert.ok(compute({ latitude_deg: 45, month: "jul", tmin_f: 59 }).error, "missing Tmax refused");
  assert.ok(compute({ latitude_deg: 80, month: "jul", tmax_f: 86, tmin_f: 59 }).error, "latitude > 66.5 refused");
  assert.ok(compute({ latitude_deg: 45, month: "smarch", tmax_f: 86, tmin_f: 59 }).error, "bad month refused");
  assert.ok(compute({ latitude_deg: 45, month: "jul", tmax_f: 50, tmin_f: 59 }).error, "Tmax < Tmin refused");
});
