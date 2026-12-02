// AISC I8.2a shear stud anchor strength: value-pin (calc-steel.js).
//
// computeShearStudStrength is the AISC 360-22 I8.2a nominal strength of one steel
// headed stud: Qn = 0.5*Asc*sqrt(f'c*Ec) but not more than Rg*Rp*Asc*Fu; the
// upper bound usually governs. The studs each side of the max-moment point is the
// horizontal shear V' / Qn rounded up. Only the generic bounds sweeps drove it;
// no test pinned the values. They are the AISC I8.2a relations, not read from the
// code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShearStudStrength } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { asc_in2: 0.442, fc_psi: 4000, ec_psi: 3644000, fu_ksi: 65, rg: 1.0, rp: 0.75, vprime_kip: 400 };

test("Qn = min(0.5 Asc sqrt(f'c Ec)/1000, Rg Rp Asc Fu); the cap usually governs", () => {
  const r = computeShearStudStrength(base);
  assert.ok(near(r.qn_calc_kip, 0.5 * 0.442 * Math.sqrt(4000 * 3644000) / 1000), "calc value");
  assert.ok(Math.abs(r.qn_calc_kip - 26.681) < 1e-3, `~26.68 kip, got ${r.qn_calc_kip}`);
  assert.ok(near(r.qn_cap_kip, 1.0 * 0.75 * 0.442 * 65), "cap = Rg Rp Asc Fu");
  assert.ok(Math.abs(r.qn_cap_kip - 21.5475) < 1e-4, `~21.55 kip, got ${r.qn_cap_kip}`);
  assert.ok(near(r.qn_kip, Math.min(r.qn_calc_kip, r.qn_cap_kip)), "Qn = min");
  assert.equal(r.cap_governs, true, "the Rg Rp Asc Fu cap governs here");
});

test("Studs each side = ceil(V' / Qn)", () => {
  const r = computeShearStudStrength(base);
  assert.equal(r.studs_each_side, Math.ceil(400 / r.qn_kip - 1e-9), "V'/Qn rounded up");
  assert.equal(r.studs_each_side, 19, "19 studs each side");
});

test("The strength calc scales with Asc and with sqrt(f'c Ec)", () => {
  const b = computeShearStudStrength(base);
  assert.ok(near(computeShearStudStrength({ ...base, asc_in2: 0.884 }).qn_calc_kip, 2 * b.qn_calc_kip), "2x Asc -> 2x calc");
  assert.ok(near(computeShearStudStrength({ ...base, fc_psi: 16000 }).qn_calc_kip, 2 * b.qn_calc_kip), "4x f'c -> 2x calc (sqrt)");
});

test("No demand means no stud count", () => {
  assert.equal(computeShearStudStrength({ ...base, vprime_kip: 0 }).studs_each_side, null, "V'=0 -> null");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeShearStudStrength({ ...base, asc_in2: 0 }).error, "Asc <= 0");
  assert.ok(computeShearStudStrength({ ...base, fc_psi: 0 }).error, "f'c <= 0");
  assert.ok(computeShearStudStrength({ ...base, ec_psi: 0 }).error, "Ec <= 0");
  assert.ok(computeShearStudStrength({ ...base, vprime_kip: -1 }).error, "V' < 0");
});
