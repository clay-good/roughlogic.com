// Boil-water time and boiling point at altitude: value-pin (calc-reliefwater.js).
//
// computeBoilWaterAltitude: air pressure from the U.S. Standard Atmosphere 1976,
//   P = 101.325 (1 - 6.87535e-6 h)^5.25588 kPa; boiling point from the NIST Antoine fit for water,
//   T_K = 1663.125 / (5.08354 - log10(P_bar)) + 45.622; EPA lengthens the boil to 3 min above 5,000 ft,
//   CDC above 6,500 ft. Expected values authored from those published relations, not read from the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoilWaterAltitude as compute } from "../../calc-reliefwater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const pressureKpa = (h) => 101.325 * Math.pow(1 - 6.87535e-6 * h, 5.25588);
const boilK = (kpa) => 1663.125 / (5.08354 - Math.log10(kpa / 100)) + 45.622;
const boilF = (kpa) => (boilK(kpa) - 273.15) * 9 / 5 + 32;

test("6,000 ft -- EPA and CDC disagree, and the longer 3-minute boil wins", () => {
  const r = compute({ elevation: 6000, elevation_unit: "ft" });
  assert.ok(near(r.pressure_kpa, pressureKpa(6000)), "USSA 1976 ~ 81.20 kPa");
  assert.ok(near(r.boiling_point_f, boilF(pressureKpa(6000))), "Antoine ~ 201.0 F");
  assert.ok(near(r.drop_from_sea_level_f, boilF(pressureKpa(0)) - boilF(pressureKpa(6000))), "~ 11.0 F below sea level");
  assert.equal(r.epa_boil_min, 3, "above the EPA's 5,000 ft threshold");
  assert.equal(r.cdc_boil_min, 1, "below the CDC's 6,500 ft threshold");
  assert.equal(r.recommended_boil_min, 3, "recommend the longer boil");
  assert.equal(r.agencies_disagree, true);
});

test("metres convert to feet before the thresholds are applied", () => {
  const r = compute({ elevation: 2134, elevation_unit: "m" }); // ~7,000 ft, above both thresholds
  assert.equal(r.epa_boil_min, 3);
  assert.equal(r.cdc_boil_min, 3);
  assert.equal(r.agencies_disagree, false);
});

test("an elevation beyond the standard-atmosphere fit range is rejected", () => {
  assert.ok(compute({ elevation: 25000, elevation_unit: "ft" }).error);
});
