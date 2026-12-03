// Single-panel mass-law transmission loss: value-pin (calc-stage.js).
//
// computeMassLawTL: TL = 20 log10(m f) - 47 dB at random (field) incidence, - 42 at normal, with m the
//   surface mass in kg/m^2 (entered lb/ft^2 at 1 lb/ft^2 = 4.88243 kg/m^2) and f in Hz; +6 dB per doubling
//   of mass or frequency. Only the generic sweeps drove it. The mass law is authored here, not read.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMassLawTL as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const KG_PER_PSF = 0.45359237 / (0.3048 * 0.3048);

test("2 lb/ft^2 at 500 Hz, field -> 26.8 dB; normal is +5 dB", () => {
  const r = compute({ surface_mass_psf: 2, frequency_hz: 500, incidence: "field" });
  assert.ok(near(r.surface_mass_kgm2, 2 * KG_PER_PSF), "1 lb/ft^2 = 4.882 kg/m^2");
  assert.ok(near(r.transmission_loss_db, 20 * Math.log10(2 * KG_PER_PSF * 500) - 47), "field constant 47");
  assert.ok(near(r.transmission_loss_db, 26.773, 1e-3), "~27 dB for 1/2-in gypsum at 500 Hz");
  const n = compute({ surface_mass_psf: 2, frequency_hz: 500, incidence: "normal" });
  assert.ok(near(n.transmission_loss_db, r.transmission_loss_db + 5), "normal (42) is 5 dB above field (47)");
});

test("The +6 dB-per-doubling mass law: double the mass or the frequency", () => {
  const base = compute({ surface_mass_psf: 2, frequency_hz: 500 }).transmission_loss_db;
  const dm = compute({ surface_mass_psf: 4, frequency_hz: 500 }).transmission_loss_db;
  const df = compute({ surface_mass_psf: 2, frequency_hz: 1000 }).transmission_loss_db;
  assert.ok(near(dm - base, 20 * Math.log10(2)), "double mass -> +6.02 dB");
  assert.ok(near(df - base, 20 * Math.log10(2)), "double frequency -> +6.02 dB");
});

test("Guards: non-positive mass or frequency, unknown incidence", () => {
  assert.ok(compute({ surface_mass_psf: 0, frequency_hz: 500 }).error, "zero mass refused");
  assert.ok(compute({ surface_mass_psf: 2, frequency_hz: 0 }).error, "zero frequency refused");
  assert.ok(compute({ surface_mass_psf: 2, frequency_hz: 500, incidence: "grazing" }).error, "bad incidence refused");
});
