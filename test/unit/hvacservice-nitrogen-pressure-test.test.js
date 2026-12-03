// Nitrogen pressure test, temperature-corrected (Gay-Lussac): value-pin (calc-hvacservice.js).
//
// computeNitrogenPressureTest: at fixed volume P/T is constant in ABSOLUTE units, so a leak-free line
//   reads P1_abs x T2/T1 after the temperature moves (psia = psig + atm, Rankine = F + 459.67). The
//   leak = temperature-corrected expected_psig - measured end. The verdict bands at +/- tolerance.
//   Only the generic sweeps drove it. Gay-Lussac's law is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNitrogenPressureTest } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("No temperature change, pressure held -> expected = start, no leak drop, holds", () => {
  const r = computeNitrogenPressureTest({ start_psig: 300, start_temp_F: 70, end_temp_F: 70, end_psig: 300, atm_psi: 14.7, tolerance_psi: 1 });
  assert.ok(near(r.expected_psig, 300), "same temperature -> expected equals start");
  assert.ok(near(r.leak_drop_psi, 0), "no loss below the corrected value");
  assert.match(r.verdict, /holds/);
});

test("A temperature drop with no leak lands exactly on the corrected expected pressure", () => {
  const atm = 14.7, start = 300, t1 = 70 + 459.67, t2 = 50 + 459.67;
  const expectedAbs = (start + atm) * (t2 / t1);
  const expectedPsig = expectedAbs - atm;
  const r = computeNitrogenPressureTest({ start_psig: start, start_temp_F: 70, end_temp_F: 50, end_psig: expectedPsig, atm_psi: atm, tolerance_psi: 1 });
  assert.ok(near(r.expected_psig, expectedPsig), "expected = P1_abs x T2/T1 - atm");
  assert.ok(near(r.leak_drop_psi, 0, 1e-6), "a reading on the corrected value is leak-free");
  assert.match(r.verdict, /holds/);
});

test("A pressure well below the corrected expected is flagged as a leak", () => {
  const r = computeNitrogenPressureTest({ start_psig: 300, start_temp_F: 70, end_temp_F: 70, end_psig: 290, atm_psi: 14.7, tolerance_psi: 1 });
  assert.ok(near(r.expected_psig, 300));
  assert.ok(near(r.leak_drop_psi, 10), "lost 10 psi below the corrected value");
  assert.match(r.verdict, /leak/);
});

test("Guards: missing temps, non-positive start, negative atm or tolerance", () => {
  assert.ok(computeNitrogenPressureTest({ start_psig: 300, start_temp_F: null, end_temp_F: 70, end_psig: 300 }).error, "missing start temp refused");
  assert.ok(computeNitrogenPressureTest({ start_psig: 0, start_temp_F: 70, end_temp_F: 70, end_psig: 0 }).error, "zero start pressure refused");
  assert.ok(computeNitrogenPressureTest({ start_psig: 300, start_temp_F: 70, end_temp_F: 70, end_psig: 300, atm_psi: 0 }).error, "zero atmospheric refused");
  assert.ok(computeNitrogenPressureTest({ start_psig: 300, start_temp_F: 70, end_temp_F: 70, end_psig: 300, tolerance_psi: -1 }).error, "negative tolerance refused");
});
