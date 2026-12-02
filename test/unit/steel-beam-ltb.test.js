// AISC F2 lateral-torsional buckling: value-pin (calc-steel.js).
//
// computeSteelBeamLtb is AISC 360-22 F2 for a doubly-symmetric compact I-shape:
// Lp = 1.76*ry*sqrt(E/Fy); Lr from the F2-6 closed form; plastic Mn = Mp for
// Lb <= Lp; inelastic Mn = Cb[Mp - (Mp - 0.7 Fy Sx)(Lb-Lp)/(Lr-Lp)] <= Mp; and
// elastic Fcr = Cb*pi^2*E/(Lb/rts)^2*sqrt(1 + 0.078*Jc/(Sx ho)(Lb/rts)^2) beyond
// Lr. Only the generic bounds sweeps drove it; no test pinned the values. They
// are the AISC F2 equations (E = 29,000 ksi), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelBeamLtb } from "../../calc-steel.js";

const E = 29000;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { fy: 50, zx: 101, sx: 88.9, ry: 1.65, rts: 1.98, j: 1.24, ho: 17.4, lb_ft: 10, cb: 1.0 };

const lpFt = (p) => 1.76 * p.ry * Math.sqrt(E / p.fy) / 12;
const lrFt = (p) => {
  const t1 = (p.j * 1) / (p.sx * p.ho);
  return (1.95 * p.rts / 12) * (E / (0.7 * p.fy)) * Math.sqrt(t1) *
    Math.sqrt(1 + Math.sqrt(1 + 6.76 * Math.pow((0.7 * p.fy / E) / t1, 2)));
};

test("Mp, Lp, Lr and the inelastic-LTB zone for a 10 ft unbraced length", () => {
  const r = computeSteelBeamLtb(base);
  assert.ok(near(r.mp_kipft, 50 * 101 / 12), "Mp = Fy Zx / 12");
  assert.ok(Math.abs(r.mp_kipft - 420.833) < 1e-3, `~420.8 kip-ft, got ${r.mp_kipft}`);
  assert.ok(near(r.lp_ft, lpFt(base)), "Lp = 1.76 ry sqrt(E/Fy)/12");
  assert.ok(Math.abs(r.lp_ft - 5.8281) < 1e-3, `~5.83 ft, got ${r.lp_ft}`);
  assert.ok(near(r.lr_ft, lrFt(base)), "Lr F2-6 closed form");
  assert.ok(Math.abs(r.lr_ft - 16.93) < 0.05, `~16.9 ft, got ${r.lr_ft}`);
  assert.ok(/inelastic LTB/i.test(r.zone), "Lp < 10 ft <= Lr");
});

test("Inelastic Mn follows the F2-2 interpolation, capped at Mp", () => {
  const r = computeSteelBeamLtb(base);
  const mp = 50 * 101, mr = 0.7 * 50 * 88.9;
  const mnExpected = Math.min(1.0 * (mp - (mp - mr) * (base.lb_ft - r.lp_ft) / (r.lr_ft - r.lp_ft)), mp) / 12;
  assert.ok(near(r.mn_kipft, mnExpected), "F2-2 interpolation");
  assert.ok(r.mn_kipft < r.mp_kipft, "LTB reduces below Mp");
  assert.ok(near(r.ma_kipft, r.mn_kipft / 1.67), "ASD Omega 1.67");
  assert.ok(near(r.phi_mn, 0.90 * r.mn_kipft), "LRFD phi 0.90");
});

test("Short unbraced length reaches the full plastic moment", () => {
  const r = computeSteelBeamLtb({ ...base, lb_ft: 4 });
  assert.ok(/plastic/i.test(r.zone), "Lb <= Lp");
  assert.ok(near(r.mn_kipft, r.mp_kipft), "Mn = Mp, no reduction");
  assert.equal(r.fcr_ksi, null, "no Fcr in the plastic zone");
});

test("Long unbraced length: elastic Fcr governs", () => {
  const r = computeSteelBeamLtb({ ...base, lb_ft: 30 });
  assert.ok(/elastic LTB/i.test(r.zone), "Lb > Lr");
  const t1 = (base.j * 1) / (base.sx * base.ho);
  const slr = (12 * 30) / base.rts;
  const fcr = (1.0 * Math.PI ** 2 * E) / (slr * slr) * Math.sqrt(1 + 0.078 * t1 * slr * slr);
  assert.ok(near(r.fcr_ksi, fcr), "Fcr F2-4");
  assert.ok(near(r.mn_kipft, Math.min(fcr * base.sx, 50 * 101) / 12), "Mn = min(Fcr Sx, Mp)/12");
});

test("A higher Cb raises the inelastic Mn, up to the Mp cap", () => {
  const low = computeSteelBeamLtb({ ...base, cb: 1.0 });
  const high = computeSteelBeamLtb({ ...base, cb: 1.3 });
  assert.ok(high.mn_kipft > low.mn_kipft, "more Cb, more Mn");
  assert.ok(high.mn_kipft <= high.mp_kipft + 1e-9, "never above Mp");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelBeamLtb({ ...base, fy: 0 }).error, "Fy <= 0");
  assert.ok(computeSteelBeamLtb({ ...base, sx: 0 }).error, "Sx <= 0");
  assert.ok(computeSteelBeamLtb({ ...base, lb_ft: 0 }).error, "Lb <= 0");
  assert.ok(computeSteelBeamLtb({ ...base, cb: 0 }).error, "Cb <= 0");
});
