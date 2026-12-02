// AISC 360 Chapter D tension member: value-pin (calc-steel.js).
//
// computeSteelTensionMember is the AISC 360-22 Ch. D tension check: gross
// yielding Pn = Fy*Ag (Omega 1.67, phi 0.90) against net rupture Pn = Fu*Ae with
// Ae = U*An and U = 1 - xbar/L; the governing available strength is the smaller.
// Only the generic bounds sweeps drove it; no test pinned the values. They are
// the AISC Chapter D equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelTensionMember } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { ag_in2: 3.75, fy: 36, fu: 58, t_in: 0.5, dh_in: 0.875, nh: 1, xbar_in: 1.18, l_in: 6, u_in: 0 };

test("Net area deducts the holes; shear-lag U = 1 - xbar/L; Ae = U*An", () => {
  const r = computeSteelTensionMember(base);
  assert.ok(near(r.an_in2, 3.75 - 1 * 0.875 * 0.5), "An = Ag - nh dh t");
  assert.ok(near(r.an_in2, 3.3125), "An = 3.3125 in^2");
  assert.ok(near(r.u, 1 - 1.18 / 6), "U = 1 - xbar/L");
  assert.ok(Math.abs(r.u - 0.803333) < 1e-5, `U ~0.8033, got ${r.u}`);
  assert.ok(near(r.ae_in2, r.u * r.an_in2), "Ae = U An");
  assert.ok(Math.abs(r.ae_in2 - 2.66104) < 1e-4, `Ae ~2.661 in^2, got ${r.ae_in2}`);
});

test("Nominal yield Pn=Fy*Ag and rupture Pn=Fu*Ae; ASD and LRFD factors", () => {
  const r = computeSteelTensionMember(base);
  assert.ok(near(r.pn_yield_kip, 36 * 3.75), "Pn yield = Fy Ag = 135 kip");
  assert.ok(near(r.pn_rupt_kip, 58 * r.ae_in2), "Pn rupture = Fu Ae");
  assert.ok(near(r.asd_yield, r.pn_yield_kip / 1.67), "ASD yield Omega 1.67");
  assert.ok(near(r.asd_rupt, r.pn_rupt_kip / 2.0), "ASD rupture Omega 2.00");
  assert.ok(near(r.p_asd_kip, Math.min(r.asd_yield, r.asd_rupt)), "ASD governing = smaller");
  assert.ok(Math.abs(r.p_asd_kip - 77.17) < 0.1, `ASD ~77.2 kip, got ${r.p_asd_kip}`);
  assert.ok(near(r.p_lrfd_kip, Math.min(0.90 * r.pn_yield_kip, 0.75 * r.pn_rupt_kip)), "LRFD phi 0.90/0.75");
  assert.ok(Math.abs(r.p_lrfd_kip - 115.76) < 0.1, `LRFD ~115.8 kip, got ${r.p_lrfd_kip}`);
});

test("Net-section rupture governs this shear-lagged, holed member", () => {
  const r = computeSteelTensionMember(base);
  assert.ok(r.asd_rupt < r.asd_yield, "rupture is the smaller ASD strength");
  assert.ok(/rupture/i.test(r.governs), "rupture governs");
});

test("A compact welded member with no holes and no shear lag yields on the gross section", () => {
  const r = computeSteelTensionMember({ ag_in2: 3.75, fy: 36, fu: 58, nh: 0, u_in: 1.0 });
  assert.ok(near(r.an_in2, 3.75), "no holes -> An = Ag");
  assert.equal(r.u, 1.0, "U = 1 (no shear lag)");
  assert.ok(r.asd_yield < r.asd_rupt, "gross yielding is the smaller");
  assert.ok(/yielding/i.test(r.governs), "yielding governs");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelTensionMember({ ...base, ag_in2: 0 }).error, "Ag <= 0");
  assert.ok(computeSteelTensionMember({ ...base, u_in: 1.2 }).error, "U > 1");
  assert.ok(computeSteelTensionMember({ ...base, nh: 10 }).error, "holes consume the section");
  assert.ok(computeSteelTensionMember({ ...base, xbar_in: 6, l_in: 6 }).error, "xbar >= L");
});
