// Reinforced CMU wall flexure (TMS 402-16 ASD): value-pin (calc-masonry.js).
//
// computeCmuWallFlexure: n = Es/Em (Es 29e6, Em 900 f'm), rho = As/(bd), k = sqrt(2rn + rn^2) - rn,
//   j = 1 - k/3, Ms = As Fs j d, Mm = 0.5 Fb k j b d^2 with Fb = 0.45 f'm. Only the generic sweeps drove
//   it. Values authored from the TMS 402 cracked-transformed-section relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCmuWallFlexure as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("f'm 2000, As 0.155, d 3.81, b 12, Fs 32000", () => {
  const r = compute({ fm_psi: 2000, as_in2: 0.155, d_in: 3.81, b_in: 12, fs_psi: 32000 });
  const n = 29000000 / (900 * 2000);
  const rho = 0.155 / (12 * 3.81);
  const rn = rho * n;
  const k = Math.sqrt(2 * rn + rn * rn) - rn;
  const j = 1 - k / 3;
  const fb = 0.45 * 2000;
  const ms = 0.155 * 32000 * j * 3.81;
  const mm = 0.5 * fb * k * j * 12 * 3.81 * 3.81;
  assert.ok(near(r.n_ratio, n), "n = Es/Em = 16.11");
  assert.ok(near(r.k, k), "k = 0.2804");
  assert.ok(near(r.j, j), "j = 1 - k/3");
  assert.ok(near(r.ms_ftlb, ms / 12), "steel-governed 1428 lb-ft");
  assert.ok(near(r.mm_ftlb, mm / 12), "masonry-governed 1660 lb-ft");
  assert.ok(near(r.ma_ftlb, Math.min(ms, mm) / 12), "allowable is the lesser");
  assert.equal(r.steel_governs, true);
});

test("Guards: non-positive As, d", () => {
  assert.ok(compute({ fm_psi: 2000, as_in2: 0, d_in: 3.81 }).error, "zero As");
  assert.ok(compute({ fm_psi: 2000, as_in2: 0.155, d_in: 0 }).error, "zero d");
});
