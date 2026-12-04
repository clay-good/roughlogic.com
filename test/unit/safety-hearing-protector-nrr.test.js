// Hearing-protector NRR derating: value-pin (calc-safety.js).
//
// computeHearingProtectorNrr: OSHA 29 CFR 1910.95 Appendix B applies the NRR directly to a C-weighted
//   measurement, but subtracts 7 dB first for an A-weighted (dosimeter) reading. OSHA field guidance halves the
//   adjusted value; NIOSH derates the labelled NRR by protector type (muff 0.75, formable 0.50, other 0.30) and
//   then subtracts the same 7 dB on an A-weighted exposure. Expected values authored from the published methods,
//   not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHearingProtectorNrr as compute } from "../../calc-safety.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Appendix B, A-weighted: NRR 29 becomes 22 dB (the 7 dB spectral step)", () => {
  const r = compute({ twa_db: 95, weighting: "A", nrr_db: 29, method: "appendix-b", target_db: 85 });
  assert.ok(near(r.appendix_b_attenuation_db, 29 - 7), "NRR - 7 = 22 dB");
  assert.ok(near(r.effective_attenuation_db, 22), "no derating, no dual bonus");
  assert.ok(near(r.protected_twa_db, 95 - 22), "73 dBA at the ear");
  assert.equal(r.meets_target, true, "73 <= 85");
  assert.ok(near(r.spectral_adjustment_db, 7));
});

test("a C-weighted measurement takes the NRR directly, worth 7 dB of paper", () => {
  const r = compute({ twa_db: 95, weighting: "C", nrr_db: 29, method: "appendix-b", target_db: 85 });
  assert.ok(near(r.appendix_b_attenuation_db, 29), "no 7 dB subtraction for dBC");
});

test("OSHA field guidance halves the adjusted value", () => {
  const r = compute({ twa_db: 95, weighting: "A", nrr_db: 29, method: "osha-50", target_db: 85 });
  assert.ok(near(r.base_attenuation_db, (29 - 7) / 2), "(NRR - 7)/2 = 11 dB");
  assert.ok(near(r.protected_twa_db, 95 - 11), "84 dBA");
});

test("NIOSH earmuff derate keeps 75% of the label, then subtracts 7 dB", () => {
  const r = compute({ twa_db: 95, weighting: "A", nrr_db: 29, method: "niosh-muff", target_db: 85 });
  assert.ok(near(r.derated_nrr_db, 29 * 0.75), "21.75 dB derated");
  assert.ok(near(r.base_attenuation_db, 29 * 0.75 - 7), "14.75 dB after the spectral step");
});
