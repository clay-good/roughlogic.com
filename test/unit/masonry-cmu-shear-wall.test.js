// Reinforced CMU shear wall in-plane shear (TMS 402-16 ASD): value-pin (calc-masonry.js).
//
// computeCmuShearWall: Fvm = c((4 - 1.75 M/Vdv)sqrt(f'm)) + 0.25 P/An (c = 1/2, 1/4 special),
//   Fvs = 0.5 Av Fs dv/(An s), Fv = (Fvm + Fvs)gamma_g, capped between 3 and 2 sqrt(f'm). Only the generic
//   sweeps drove it. Values authored from the TMS 402 shear relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCmuShearWall as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("f'm 1500, 7.625x96 wall, P 20000, M/Vdv 0.5, Av 0.20 at 48, fully grouted", () => {
  const r = compute({ fm_psi: 1500, b_in: 7.625, dv_in: 96, p_lb: 20000, mvd: 0.5, av_in2: 0.20, s_in: 48, fs_psi: 32000, grouting: "full", special: "no" });
  const an = 7.625 * 96;
  const root = Math.sqrt(1500);
  const fvm = 0.5 * ((4 - 1.75 * 0.5) * root) + 0.25 * (20000 / an);
  const fvs = 0.5 * (0.20 * 32000 * 96) / (an * 48);
  assert.ok(near(r.an_in2, an), "net area 732 in^2");
  assert.ok(near(r.fvm, fvm), "masonry term 67.3 psi");
  assert.ok(near(r.fvs, fvs), "reinforcement term 8.7 psi");
  assert.ok(near(r.fv, (fvm + fvs) * 1.0), "combined Fv, gamma_g 1.0");
  assert.ok(near(r.fv_max, (3 - (0.5 - 0.25) / 0.75) * root * 1.0), "cap grades 3->2 sqrt(f'm)");
  assert.ok(near(r.va_kip, Math.min(r.fv, r.fv_max) * an / 1000), "Va = governing Fv * An");
});

test("A special reinforced wall uses 1/4 in the masonry term, lowering Fvm", () => {
  const normal = compute({ fm_psi: 1500, b_in: 7.625, dv_in: 96, p_lb: 0, mvd: 0.5, av_in2: 0, s_in: 48, special: "no" });
  const special = compute({ fm_psi: 1500, b_in: 7.625, dv_in: 96, p_lb: 0, mvd: 0.5, av_in2: 0, s_in: 48, special: "yes" });
  const root = Math.sqrt(1500);
  assert.ok(near(special.fvm, 0.25 * ((4 - 1.75 * 0.5) * root)), "special uses 1/4");
  assert.ok(near(normal.fvm, 0.5 * ((4 - 1.75 * 0.5) * root)), "ordinary uses 1/2");
});

test("Guards: non-positive thickness, cleared M/Vdv", () => {
  assert.ok(compute({ fm_psi: 1500, b_in: 0, dv_in: 96, mvd: 0.5 }).error, "zero thickness");
  assert.ok(compute({ fm_psi: 1500, b_in: 7.625, dv_in: 96, mvd: "" }).error, "cleared M/Vdv");
});
