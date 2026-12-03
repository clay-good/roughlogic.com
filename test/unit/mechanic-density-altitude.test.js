// Density altitude (FAA / ICAO Standard Atmosphere): value-pin (calc-mechanic.js).
//
// computeDensityAltitude is the FAA PHAK method:
//   PA = elevation + 145366.45 x (1 - (altimeter/29.92)^0.190284)
//   ISA temp = 15 - 2 x (PA/1000) degC ; DA = PA + 120 x (OAT_C - ISA_C)
//   humidity replaces OAT with the virtual temperature Tv = T/(1 - 0.378 e/p), raising DA
// Only the generic sweeps drove it. The standard-atmosphere PA conversion, the 2 degC/1000 ft
// lapse, and the 120 ft/degC DA factor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDensityAltitude } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5,000 ft, standard altimeter, 95F dry -> PA 5,000, ISA 5C, DA 8,600 ft", () => {
  const r = computeDensityAltitude({ field_elevation_ft: 5000, altimeter_in_hg: 29.92, oat_f: 95 });
  assert.ok(near(r.oat_c, (95 - 32) * 5 / 9), "F to C");
  assert.equal(r.oat_c, 35);
  assert.ok(near(r.pa_ft, 5000 + 145366.45 * (1 - Math.pow(29.92 / 29.92, 0.190284))), "standard altimeter -> PA = elevation");
  assert.ok(near(r.pa_ft, 5000));
  assert.ok(near(r.isa_c, 15 - 2 * (r.pa_ft / 1000)), "ISA = 15 - 2 PA/1000");
  assert.equal(r.isa_c, 5);
  assert.ok(near(r.da_ft, r.pa_ft + 120 * (r.oat_c - r.isa_c)), "DA = PA + 120 (OAT - ISA)");
  assert.equal(r.da_ft, 8600);
  assert.equal(r.humidity_add_ft, 0, "dry air adds nothing");
});

test("A non-standard altimeter shifts the pressure altitude off the field elevation", () => {
  const low = computeDensityAltitude({ field_elevation_ft: 5000, altimeter_in_hg: 29.42, oat_f: 59 });
  // Below 29.92, PA rises above the field elevation (the 145,366 standard-atmosphere conversion).
  assert.ok(low.pa_ft > 5000, "29.42 in Hg -> pressure altitude above the field");
  assert.ok(near(low.pa_ft, 5000 + 145366.45 * (1 - Math.pow(29.42 / 29.92, 0.190284))));
});

test("Humidity lowers density and raises DA: the dry answer under-predicts", () => {
  const dry = computeDensityAltitude({ field_elevation_ft: 5000, oat_f: 95 });
  const humid = computeDensityAltitude({ field_elevation_ft: 5000, oat_f: 95, relative_humidity_pct: 50 });
  assert.ok(humid.da_ft > dry.da_ft, "50% RH flies higher than dry air at the same temperature");
  assert.ok(near(humid.humidity_add_ft, humid.da_ft - dry.da_ft));
  assert.ok(near(humid.da_ft, 9072.796419305248), "the Bolton/virtual-temperature path, pinned");
  assert.ok(humid.virtual_temp_c > humid.oat_c, "virtual temp exceeds the dry-bulb");
});

test("Guards: altimeter out of the 25-32 inHg band, missing OAT, and RH over 100 are refused", () => {
  assert.ok(computeDensityAltitude({ field_elevation_ft: 5000, altimeter_in_hg: 1013, oat_f: 59 }).error, "hPa in the inHg box refused");
  assert.ok(computeDensityAltitude({ field_elevation_ft: 5000, altimeter_in_hg: 29.92, oat_f: null }).error, "blank OAT refused (0 F is a real reading)");
  assert.ok(computeDensityAltitude({ field_elevation_ft: 5000, oat_f: 59, relative_humidity_pct: 150 }).error, "RH > 100 refused");
});
