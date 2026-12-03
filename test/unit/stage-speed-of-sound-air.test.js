// Speed of sound in dry air: value-pin (calc-stage.js).
//
// computeSpeedOfSoundAir: c = 331.3 sqrt(1 + T_C/273.15) m/s (from c = sqrt(gamma R T / M), gamma 1.4),
//   converted to ft/s at 3.28084 ft/m; propagation delay = 1000/c ms per foot. Only the generic sweeps
//   drove it. The formula is re-derived here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpeedOfSoundAir as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const cMps = (tf) => 331.3 * Math.sqrt(1 + ((tf - 32) / 1.8) / 273.15);

test("68 F (20 C) -> 343.2 m/s = 1126 ft/s, 0.888 ms/ft", () => {
  const r = compute({ temperature_f: 68 });
  assert.ok(near(r.speed_mps, cMps(68)), "331.3 sqrt(1+T/273.15) = 343.2 m/s");
  assert.ok(near(r.speed_ftps, cMps(68) * 3.28084), "-> 1126 ft/s");
  assert.ok(near(r.delay_ms_per_ft, 1000 / (cMps(68) * 3.28084)), "1000/c ms per ft");
  assert.ok(near(r.temperature_c, 20), "68 F = 20 C");
  assert.ok(near(r.speed_ftps, 1126.03, 1e-4), "~1126 ft/s at room temperature");
});

test("Freezing 32 F -> ~1087 ft/s, hot 95 F -> ~1154 ft/s (the ~6% daily swing)", () => {
  assert.ok(near(compute({ temperature_f: 32 }).speed_ftps, cMps(32) * 3.28084), "0 C = 331.3 m/s");
  assert.ok(near(compute({ temperature_f: 32 }).speed_ftps, 1086.94, 1e-4), "~1087 ft/s at 32 F");
  assert.ok(near(compute({ temperature_f: 95 }).speed_ftps, 1154.48, 1e-4), "~1154 ft/s at 95 F");
  assert.ok(compute({ temperature_f: 95 }).speed_ftps > compute({ temperature_f: 32 }).speed_ftps, "warmer air is faster");
});

test("Guards: blank temperature, below absolute zero", () => {
  assert.ok(compute({ temperature_f: "" }).error, "blank refused");
  assert.ok(compute({ temperature_f: -500 }).error, "below -459.67 F refused");
});
