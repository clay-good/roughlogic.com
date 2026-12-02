// Fatigue notch sensitivity and Kf: value-pin (calc-machining.js).
//
// computeFatigueNotchSensitivity gives the fatigue stress-concentration factor
// Kf = 1 + q*(Kt - 1), where Neuber's notch sensitivity q = 1/(1 + sqrt(a)/sqrt(r))
// uses the strength-dependent Neuber constant sqrt(a) (bending/axial vs torsion
// fits). Only the generic bounds sweeps drove it; no test pinned the values. They
// are the Neuber/Shigley relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFatigueNotchSensitivity } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { kt: 1.65, notch_radius_in: 0.1181, ultimate_strength_psi: 100000, load_type: "bending" };

test("q = 1/(1 + a/sqrt(r)) and Kf = 1 + q(Kt-1), between 1 and Kt", () => {
  const r = computeFatigueNotchSensitivity(base);
  // bending Neuber fit at Sut = 100 kpsi
  const a = 0.246 - 3.08e-3 * 100 + 1.51e-5 * 100 * 100 - 2.67e-8 * 100 ** 3;
  assert.ok(near(r.neuber_constant, a), "Neuber constant (bending fit)");
  assert.ok(Math.abs(r.neuber_constant - 0.0623) < 1e-4, `~0.0623, got ${r.neuber_constant}`);
  assert.ok(near(r.notch_sensitivity_q, 1 / (1 + r.neuber_constant / Math.sqrt(0.1181))), "q formula");
  assert.ok(Math.abs(r.notch_sensitivity_q - 0.84653) < 1e-4, `q ~0.847, got ${r.notch_sensitivity_q}`);
  assert.ok(near(r.kf, 1 + r.notch_sensitivity_q * (1.65 - 1)), "Kf = 1 + q(Kt-1)");
  assert.ok(Math.abs(r.kf - 1.55024) < 1e-4, `Kf ~1.550, got ${r.kf}`);
  assert.ok(r.kf > 1 && r.kf < 1.65, "Kf between 1 and Kt");
});

test("A larger notch radius lifts q toward 1, pushing Kf toward the full Kt", () => {
  const sharp = computeFatigueNotchSensitivity({ ...base, notch_radius_in: 0.02 });
  const blunt = computeFatigueNotchSensitivity({ ...base, notch_radius_in: 0.5 });
  assert.ok(blunt.notch_sensitivity_q > sharp.notch_sensitivity_q, "blunter -> higher q");
  assert.ok(blunt.kf > sharp.kf && blunt.kf < 1.65, "Kf rises toward Kt but stays below it");
});

test("Torsion uses its own (smaller) Neuber constant, giving a higher q and Kf here", () => {
  const tors = computeFatigueNotchSensitivity({ ...base, load_type: "torsion" });
  const a_t = 0.190 - 2.51e-3 * 100 + 1.35e-5 * 100 * 100 - 2.67e-8 * 100 ** 3;
  assert.ok(near(tors.neuber_constant, a_t), "torsion Neuber fit");
  assert.ok(tors.neuber_constant < computeFatigueNotchSensitivity(base).neuber_constant, "torsion constant is smaller");
  assert.ok(tors.kf > computeFatigueNotchSensitivity(base).kf, "higher q -> higher Kf in torsion");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeFatigueNotchSensitivity({ ...base, kt: 0.9 }).error, "Kt < 1");
  assert.ok(computeFatigueNotchSensitivity({ ...base, notch_radius_in: 0 }).error, "r <= 0");
  assert.ok(computeFatigueNotchSensitivity({ ...base, ultimate_strength_psi: 100 }).error, "Sut in kpsi");
  assert.ok(computeFatigueNotchSensitivity({ ...base, ultimate_strength_psi: 300000 }).error, "Sut out of fit range");
  assert.ok(computeFatigueNotchSensitivity({ ...base, load_type: "shear" }).error, "unknown load type");
  assert.ok(computeFatigueNotchSensitivity({ ...base, load_type: "torsion", ultimate_strength_psi: 230000 }).error, "torsion Sut > 220 kpsi");
});
