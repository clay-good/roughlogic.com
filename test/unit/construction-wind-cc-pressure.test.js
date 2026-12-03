// ASCE 7-22 Ch. 30 components-and-cladding pressure: value-pin (calc-construction.js).
//
// computeWindCcPressure gives qh = 0.00256*Kz*Kzt*Kd*Ke*V^2, the two internal-
// pressure cases p = qh*(GCp -/+ GCpi), the larger-magnitude governing value,
// and the ASCE 7 30.2.2 16 psf C&C minimum. Only the generic sweeps drove it.
// The 0.00256 coefficient and the 16 psf floor are the ASCE 7 values, authored
// here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindCcPressure } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("115 mph, Kz 0.90, roof-corner GCp -1.8 matches the ASCE 7-22 recompute", () => {
  const r = computeWindCcPressure({ v_mph: 115, kz: 0.90, gcp: -1.8, kzt: 1.0, kd: 0.85, ke: 1.0, gcpi: 0.18 });
  const qh = 0.00256 * 0.90 * 1.0 * 0.85 * 1.0 * 115 * 115;
  assert.ok(near(r.qh_psf, qh), "qh = 0.00256*Kz*Kzt*Kd*Ke*V^2");
  assert.ok(near(r.qh_psf, 25.89984), "qh = 25.90 psf");
  assert.ok(near(r.p_a_psf, qh * (-1.8 - 0.18)), "p_a = qh*(GCp - GCpi)");
  assert.ok(near(r.p_b_psf, qh * (-1.8 + 0.18)), "p_b = qh*(GCp + GCpi)");
  // Suction: the -GCpi case is the larger magnitude, so p_a governs.
  assert.ok(near(r.p_gov_psf, qh * -1.98), "the worst suction governs");
  assert.ok(near(r.p_gov_psf, -51.2816832), "p_gov = -51.3 psf");
});

test("The larger-magnitude internal case governs", () => {
  const r = computeWindCcPressure({ v_mph: 115, kz: 0.90, gcp: -1.8, kzt: 1.0, kd: 0.85, ke: 1.0, gcpi: 0.18 });
  assert.ok(Math.abs(r.p_a_psf) > Math.abs(r.p_b_psf), "p_a is the larger magnitude here");
  assert.equal(r.p_gov_psf, r.p_a_psf, "so p_a governs");
});

test("The ASCE 7 30.2.2 16 psf C&C minimum floors a light suction", () => {
  // GCp -0.4: qh ~25.9, p_a = 25.9*(-0.58) ~ -15.0 psf, below the 16 psf magnitude floor.
  const r = computeWindCcPressure({ v_mph: 115, kz: 0.90, gcp: -0.4, kzt: 1.0, kd: 0.85, ke: 1.0, gcpi: 0.18 });
  assert.ok(Math.abs(r.p_a_psf) < 16, "the computed suction is under 16 psf");
  assert.equal(r.p_gov_psf, -16, "floored to -16 psf, keeping the suction sign");
});

test("A positive (inward) pressure under 16 psf floors to +16", () => {
  const r = computeWindCcPressure({ v_mph: 90, kz: 0.70, gcp: 0.5, kzt: 1.0, kd: 0.85, ke: 1.0, gcpi: 0.18 });
  // qh ~ 0.00256*0.70*0.85*8100 ~ 12.3 psf; p_b = qh*0.68 ~ 8.4 psf (< 16).
  assert.ok(Math.abs(r.p_gov_psf) >= 16, "floored up");
  assert.equal(r.p_gov_psf, 16, "a positive pressure floors to +16 psf");
});

test("qh carries the 0.00256 coefficient and scales with V^2", () => {
  const lo = computeWindCcPressure({ v_mph: 100, kz: 1.0, gcp: -1.0, kzt: 1.0, kd: 0.85, ke: 1.0, gcpi: 0.18 }).qh_psf;
  const hi = computeWindCcPressure({ v_mph: 200, kz: 1.0, gcp: -1.0, kzt: 1.0, kd: 0.85, ke: 1.0, gcpi: 0.18 }).qh_psf;
  assert.ok(near(lo, 0.00256 * 0.85 * 100 * 100), "qh at 100 mph");
  assert.ok(near(hi / lo, 4), "doubling V quadruples qh");
});

test("Non-positive wind, Kz, and a negative GCpi are refused", () => {
  assert.ok(computeWindCcPressure({ v_mph: 0, kz: 0.9, gcp: -1.8 }).error, "zero wind refused");
  assert.ok(computeWindCcPressure({ v_mph: 115, kz: 0, gcp: -1.8 }).error, "zero Kz refused");
  assert.ok(computeWindCcPressure({ v_mph: 115, kz: 0.9, gcp: -1.8, gcpi: -0.18 }).error, "negative GCpi refused");
});
