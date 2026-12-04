// Reinforced CMU wall axial compression (TMS 402-16 ASD): value-pin (calc-masonry.js).
//
// computeCmuWallAxial: Pa = (0.25 f'm An + 0.65 Ast Fs) * R, R = 1 - (h/140r)^2 for h/r <= 99, else
//   (70r/h)^2. Only the generic sweeps drove it. Values authored from the TMS 402 axial relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCmuWallAxial as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("f'm 2000, An 91.5, Ast 0.155, h 144, r 2.201 (short/intermediate branch)", () => {
  const r = compute({ fm_psi: 2000, an_in2: 91.5, ast_in2: 0.155, h_in: 144, r_in: 2.201, fs_psi: 32000 });
  const hr = 144 / 2.201;
  const p0 = 0.25 * 2000 * 91.5 + 0.65 * 0.155 * 32000;
  const rf = 1 - (144 / (140 * 2.201)) ** 2;
  assert.ok(near(r.hr, hr), "slenderness 65.4 <= 99");
  assert.ok(near(r.p0_lb, p0), "material capacity 48974 lb");
  assert.ok(near(r.r_factor, rf), "slenderness factor 0.7816");
  assert.ok(near(r.pa_kip, p0 * rf / 1000), "allowable 38.3 kip");
  assert.equal(r.slender, false);
});

test("The slender branch (70r/h)^2 takes over above h/r = 99", () => {
  const r = compute({ fm_psi: 2000, an_in2: 91.5, ast_in2: 0, h_in: 260, r_in: 2.201, fs_psi: 32000 });
  assert.equal(r.slender, true, "h/r = 118 > 99");
  assert.ok(near(r.r_factor, (70 * 2.201 / 260) ** 2), "slender factor");
});

test("Guards: non-positive An, h, r", () => {
  assert.ok(compute({ fm_psi: 2000, an_in2: 0, h_in: 144, r_in: 2.201 }).error, "zero An");
  assert.ok(compute({ fm_psi: 2000, an_in2: 91.5, h_in: 144, r_in: 0 }).error, "zero r");
});
