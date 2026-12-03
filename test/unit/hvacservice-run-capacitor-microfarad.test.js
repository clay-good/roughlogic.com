// Run-capacitor in-circuit microfarad from volts/amps: value-pin (calc-hvacservice.js).
//
// computeRunCapacitorMicrofarad: in-circuit C = I / (2 pi f V) at 60 Hz, i.e. measured_uf =
//   1e6/(2 pi 60) x amps / volts (the ~2652 x A/V field rule). Tolerance band = rated x (1 -/+ tol/100);
//   pct_of_rated = measured / rated x 100. Only the generic sweeps drove it. The capacitive-reactance
//   constant is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRunCapacitorMicrofarad } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const K = 1e6 / (2 * Math.PI * 60); // ~2652.58 uF-V/A at 60 Hz

test("45 uF rated, 370 V, 6.28 A, +/-6% -> measured ~45 uF, within tolerance", () => {
  const r = computeRunCapacitorMicrofarad({ rated_uf: 45, measured_volts_V: 370, measured_amps_A: 6.28, tolerance_pct: 6 });
  assert.ok(near(r.measured_uf, K * 6.28 / 370), "measured = 2652 x A / V");
  assert.ok(near(r.low_uf, 45 * (1 - 6 / 100)), "low band = rated x 0.94");
  assert.ok(near(r.high_uf, 45 * (1 + 6 / 100)), "high band = rated x 1.06");
  assert.ok(near(r.pct_of_rated, r.measured_uf / 45 * 100));
  assert.match(r.verdict, /within tolerance/);
});

test("A weak capacitor (low current) reads below tolerance", () => {
  const r = computeRunCapacitorMicrofarad({ rated_uf: 45, measured_volts_V: 370, measured_amps_A: 5.0, tolerance_pct: 6 });
  assert.ok(near(r.measured_uf, K * 5.0 / 370), "measured microfarad");
  assert.ok(r.measured_uf < r.low_uf, "below the 0.94 band");
  assert.match(r.verdict, /below tolerance/);
});

test("Measured uF is linear in amps and inverse in volts", () => {
  const base = computeRunCapacitorMicrofarad({ rated_uf: 45, measured_volts_V: 370, measured_amps_A: 6 });
  const moreA = computeRunCapacitorMicrofarad({ rated_uf: 45, measured_volts_V: 370, measured_amps_A: 12 });
  const moreV = computeRunCapacitorMicrofarad({ rated_uf: 45, measured_volts_V: 740, measured_amps_A: 6 });
  assert.ok(near(moreA.measured_uf, base.measured_uf * 2), "twice the current, twice the uF");
  assert.ok(near(moreV.measured_uf, base.measured_uf / 2), "twice the voltage, half the uF");
});

test("Guards: non-positive rated/volts/amps, tolerance outside [0,100)", () => {
  assert.ok(computeRunCapacitorMicrofarad({ rated_uf: 0, measured_volts_V: 370, measured_amps_A: 6 }).error, "zero rated refused");
  assert.ok(computeRunCapacitorMicrofarad({ rated_uf: 45, measured_volts_V: 0, measured_amps_A: 6 }).error, "zero volts refused");
  assert.ok(computeRunCapacitorMicrofarad({ rated_uf: 45, measured_volts_V: 370, measured_amps_A: 0 }).error, "zero amps refused");
  assert.ok(computeRunCapacitorMicrofarad({ rated_uf: 45, measured_volts_V: 370, measured_amps_A: 6, tolerance_pct: 100 }).error, "tolerance at 100% refused");
});
