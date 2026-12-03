// Spur gear identification from teeth + outside diameter: value-pin (calc-machining.js).
//
// computeGearIdentification: inverse of OD = (N+2)/Pd, so Pd = (N+2)/OD (teeth per inch), pitch dia =
//   N/Pd, metric module = 25.4/Pd; the measured Pd is snapped to the nearest standard diametral pitch.
//   Only the generic sweeps drove it. The inverse relation and the 25.4 module conversion are authored
//   here from the diametral-pitch system, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGearIdentification as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 teeth, 4.2 in OD -> Pd 10, pitch 4.0 in, module 2.54 mm, exactly a standard Pd", () => {
  const r = compute({ teeth: 40, outside_dia_in: 4.2 });
  assert.ok(near(r.pd, (40 + 2) / 4.2), "(N+2)/OD = 10");
  assert.ok(near(r.pitch_dia_in, 40 / 10), "N/Pd = 4.0");
  assert.ok(near(r.module_mm, 25.4 / 10), "25.4/Pd = 2.54");
  assert.ok(near(r.nearest_std_pd, 10), "snaps to Pd 10");
  assert.ok(near(r.pct_off, 0, 1e-9), "exact standard pitch");
});

test("A slightly-off caliper reading still snaps to the nearest standard Pd", () => {
  const r = compute({ teeth: 40, outside_dia_in: 4.15 });
  assert.ok(Math.abs(r.pd - 10) < 0.2, "~10.12 teeth/in");
  assert.equal(r.nearest_std_pd, 10, "still identifies Pd 10");
  assert.ok(r.pct_off > 0, "non-zero percent off");
});

test("Guards: fractional or non-positive teeth, non-positive OD", () => {
  assert.ok(compute({ teeth: 40.5, outside_dia_in: 4.2 }).error, "fractional teeth refused");
  assert.ok(compute({ teeth: 0, outside_dia_in: 4.2 }).error, "zero teeth refused");
  assert.ok(compute({ teeth: 40, outside_dia_in: 0 }).error, "zero OD refused");
});
