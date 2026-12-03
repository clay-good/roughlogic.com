// True airspeed from CAS and density altitude: value-pin (calc-mechanic.js).
//
// computeTrueAirspeed is the ISA density-ratio conversion (FAA PHAK / ICAO ISA):
//   sigma = (1 - 6.87535e-6 h)^4.2559  (h = density altitude, ft, troposphere)
//   TAS = CAS / sqrt(sigma) ; rule of thumb = CAS x (1 + 0.02 x h/1000)
// Only the generic sweeps drove it. The ISA density-ratio exponent and the +2%/1000 ft
// rule are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTrueAirspeed } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("120 KCAS at 8,000 ft density altitude -> 135.4 KTAS, sigma 0.786", () => {
  const r = computeTrueAirspeed({ cas_kt: 120, density_altitude_ft: 8000 });
  const sigma = Math.pow(1 - 6.87535e-6 * 8000, 4.2559);
  assert.ok(near(r.density_ratio, sigma), "sigma = (1 - 6.87535e-6 h)^4.2559");
  assert.ok(near(r.density_ratio, 0.7860221007134316));
  assert.ok(near(r.tas_kt, 120 / Math.sqrt(sigma)), "TAS = CAS / sqrt(sigma)");
  assert.ok(near(r.tas_kt, 135.3517475446164));
  assert.ok(near(r.rule_of_thumb_kt, 120 * (1 + 0.02 * 8000 / 1000)), "+2% per 1,000 ft");
  assert.ok(near(r.rule_of_thumb_kt, 139.2));
});

test("Sea level is unity: sigma = 1, TAS = CAS", () => {
  const r = computeTrueAirspeed({ cas_kt: 120, density_altitude_ft: 0 });
  assert.ok(near(r.density_ratio, 1));
  assert.ok(near(r.tas_kt, 120));
});

test("The rule of thumb reads a few knots HIGH against the exact density ratio", () => {
  const r = computeTrueAirspeed({ cas_kt: 120, density_altitude_ft: 8000 });
  assert.ok(r.rule_of_thumb_kt > r.tas_kt, "139.2 > 135.4");
  assert.ok(r.rule_of_thumb_kt - r.tas_kt < 5, "but only by a few knots at this altitude");
});

test("Guards: non-positive CAS and a density altitude above the troposphere are refused", () => {
  assert.ok(computeTrueAirspeed({ cas_kt: 0, density_altitude_ft: 8000 }).error, "zero CAS refused");
  assert.ok(computeTrueAirspeed({ cas_kt: 120, density_altitude_ft: 40000 }).error, "above 36,089 ft refused (tropopause)");
});
