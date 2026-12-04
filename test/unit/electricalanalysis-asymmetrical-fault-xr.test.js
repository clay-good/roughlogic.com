// First-cycle fault asymmetry from X/R (IEEE C37 / NEMA AB-4): value-pin (calc-electricalanalysis.js).
//
// computeAsymmetricalFaultXr: I_peak = sqrt(2) I_sym (1 + e^(-(phi+pi/2)/(X/R))), phi = atan(X/R);
//   asymmetrical RMS multiplier MF = sqrt(1 + 2 e^(-2 pi/(X/R))). Only the generic sweeps drove it.
//   Values authored from the DC-offset relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAsymmetricalFaultXr as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 kA symmetrical at X/R 15", () => {
  const r = compute({ isym_ka: 20, x_over_r: 15 });
  const phi = Math.atan(15);
  const ipeak = Math.SQRT2 * 20 * (1 + Math.exp(-(phi + Math.PI / 2) / 15));
  const mf = Math.sqrt(1 + 2 * Math.exp(-2 * Math.PI / 15));
  assert.ok(near(r.i_peak_ka, ipeak), "first peak 51.3 kA");
  assert.ok(near(r.mf_rms, mf), "RMS multiplier 1.52");
  assert.ok(near(r.i_asym_ka, 20 * mf), "asymmetrical RMS");
  assert.ok(near(r.peak_factor, ipeak / 20), "peak factor 2.57x");
});

test("Peak factor reproduces the NEMA Mp table at X/R 14.25 (2.554)", () => {
  const r = compute({ isym_ka: 1, x_over_r: 14.25 });
  assert.ok(Math.abs(r.peak_factor - 2.554) < 0.002, "NEMA AB-1 Mp 2.554");
});

test("Both multipliers rise with X/R", () => {
  const lo = compute({ isym_ka: 20, x_over_r: 5 });
  const hi = compute({ isym_ka: 20, x_over_r: 25 });
  assert.ok(hi.peak_factor > lo.peak_factor);
  assert.ok(hi.mf_rms > lo.mf_rms);
});

test("Guards: non-positive symmetrical current, X/R", () => {
  assert.ok(compute({ isym_ka: 0, x_over_r: 15 }).error, "zero current");
  assert.ok(compute({ isym_ka: 20, x_over_r: 0 }).error, "zero X/R");
});
