// ACI 318-19 minimum flexural reinforcement: value-pin (calc-concrete.js).
//
// computeConcreteBeamMinFlexuralSteel is ACI 318-19 9.6.1.2:
// As,min = max(3*sqrt(f'c)/fy, 200/fy) * bw * d, with fy taken as no more than
// 80,000 psi. The 200/fy floor governs up to about f'c = 4444 psi; the sqrt term
// controls above. Only the generic bounds sweeps drove it; no test pinned the
// values. These are the ACI 9.6.1.2 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteBeamMinFlexuralSteel } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("At f'c = 4000 the 200/fy floor governs", () => {
  const r = computeConcreteBeamMinFlexuralSteel({ fc_psi: 4000, fy_psi: 60000, bw_in: 12, d_in: 20 });
  // 200/60000 = 0.003333 > 3*sqrt(4000)/60000 = 0.003162
  assert.equal(r.governs, "200/fy", "flat floor controls below ~4444 psi");
  assert.ok(near(r.ratio, 200 / 60000), "ratio = 200/fy");
  assert.ok(near(r.as_min_in2, (200 / 60000) * 12 * 20), "As,min formula");
  assert.ok(near(r.as_min_in2, 0.8), `As,min = 0.80 in^2, got ${r.as_min_in2}`);
  assert.ok(near(r.fy_used_psi, 60000), "fy under the 80 ksi cap unchanged");
});

test("At high f'c the 3*sqrt(f'c)/fy term governs", () => {
  const r = computeConcreteBeamMinFlexuralSteel({ fc_psi: 6000, fy_psi: 60000, bw_in: 12, d_in: 20 });
  // 3*sqrt(6000)/60000 = 0.003873 > 200/60000 = 0.003333
  assert.equal(r.governs, "3 sqrt(f'c)/fy", "sqrt term controls above ~4444 psi");
  assert.ok(near(r.ratio, 3 * Math.sqrt(6000) / 60000), "ratio = 3 sqrt(f'c)/fy");
  assert.ok(near(r.as_min_in2, (3 * Math.sqrt(6000) / 60000) * 12 * 20), "As,min formula");
  assert.ok(Math.abs(r.as_min_in2 - 0.9295) < 0.001, `As,min ~0.930 in^2, got ${r.as_min_in2}`);
});

test("fy is capped at 80,000 psi (Grade 100 gets no further reduction)", () => {
  const r = computeConcreteBeamMinFlexuralSteel({ fc_psi: 4000, fy_psi: 100000, bw_in: 12, d_in: 20 });
  assert.ok(near(r.fy_used_psi, 80000), "fy clamped to 80 ksi");
  assert.ok(near(r.ratio, 200 / 80000), "200/80000 governs");
  assert.ok(near(r.as_min_in2, (200 / 80000) * 12 * 20), "As,min with capped fy");
  assert.ok(near(r.as_min_in2, 0.6), `As,min = 0.60 in^2 (not 0.48), got ${r.as_min_in2}`);
});

test("As,min scales linearly with bw and d", () => {
  const b = computeConcreteBeamMinFlexuralSteel({ fc_psi: 4000, fy_psi: 60000, bw_in: 12, d_in: 20 });
  const w = computeConcreteBeamMinFlexuralSteel({ fc_psi: 4000, fy_psi: 60000, bw_in: 24, d_in: 20 });
  assert.ok(near(w.as_min_in2, 2 * b.as_min_in2), "2x bw -> 2x As,min");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteBeamMinFlexuralSteel({ fc_psi: 0, fy_psi: 60000, bw_in: 12, d_in: 20 }).error, "f'c <= 0");
  assert.ok(computeConcreteBeamMinFlexuralSteel({ fc_psi: 4000, fy_psi: 0, bw_in: 12, d_in: 20 }).error, "fy <= 0");
  assert.ok(computeConcreteBeamMinFlexuralSteel({ fc_psi: 4000, fy_psi: 60000, bw_in: 0, d_in: 20 }).error, "bw <= 0");
  assert.ok(computeConcreteBeamMinFlexuralSteel({ fc_psi: 4000, fy_psi: 60000, bw_in: 12, d_in: 0 }).error, "d <= 0");
});
