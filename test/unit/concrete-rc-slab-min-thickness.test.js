// ACI 318-19 deflection-control minimum thickness: value-pin (calc-concrete.js).
//
// computeRcSlabMinThickness is ACI 318-19 Table 7.3.1.1 (one-way slabs) and
// 9.3.1.1 (beams): hmin = (l/denom) * kfy * klw, where denom is 20/24/28/10 for
// a slab and 16/18.5/21/8 for a beam (simply / one-end / both-ends / cantilever),
// kfy = 1.0 at fy=60,000 else 0.4 + fy/100,000, and klw = 1.0 for wc>=145 else
// max(1.65 - 0.005*wc, 1.09). Only the generic bounds sweeps drove it; no test
// pinned the values. These are the ACI Table 7.3.1.1/9.3.1.1 rows, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcSlabMinThickness } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Simply-supported one-way slab example: hmin = l/20", () => {
  const r = computeRcSlabMinThickness({ l_ft: 12, support: "simply", member: "slab", fy_psi: 60000, wc_pcf: 145 });
  assert.equal(r.denom, 20, "slab simply denominator l/20");
  assert.ok(near(r.base_in, 12 * 12 / 20), "base = l*12/denom = 7.2 in");
  assert.ok(near(r.kfy, 1.0), "kfy = 1.0 at Grade 60");
  assert.ok(near(r.klw, 1.0), "klw = 1.0 for normalweight");
  assert.ok(near(r.hmin_in, 7.2), `hmin = 7.2 in, got ${r.hmin_in}`);
});

test("The four one-way slab support denominators are 20/24/28/10", () => {
  const cases = [["simply", 20], ["one-end", 24], ["both-ends", 28], ["cantilever", 10]];
  for (const [support, denom] of cases) {
    const r = computeRcSlabMinThickness({ l_ft: 12, support, member: "slab" });
    assert.equal(r.denom, denom, `slab ${support} -> l/${denom}`);
    assert.ok(near(r.base_in, 12 * 12 / denom), `base for ${support}`);
  }
});

test("Beam rows use 16/18.5/21/8", () => {
  assert.equal(computeRcSlabMinThickness({ l_ft: 20, support: "simply", member: "beam" }).denom, 16, "beam simply l/16");
  assert.equal(computeRcSlabMinThickness({ l_ft: 20, support: "one-end", member: "beam" }).denom, 18.5, "beam one-end l/18.5");
  assert.equal(computeRcSlabMinThickness({ l_ft: 20, support: "cantilever", member: "beam" }).denom, 8, "beam cantilever l/8");
  const r = computeRcSlabMinThickness({ l_ft: 20, support: "simply", member: "beam" });
  assert.ok(near(r.hmin_in, 20 * 12 / 16), "beam simply hmin = 15.0 in");
});

test("Grade other than 60 ksi applies the 0.4 + fy/100,000 modifier", () => {
  const r = computeRcSlabMinThickness({ l_ft: 12, support: "simply", member: "slab", fy_psi: 80000 });
  assert.ok(near(r.kfy, 0.4 + 80000 / 100000), "kfy = 1.2 at Grade 80");
  assert.ok(near(r.hmin_in, 7.2 * 1.2), "hmin scaled by kfy");
});

test("Lightweight factor klw = max(1.65 - 0.005 wc, 1.09)", () => {
  const w110 = computeRcSlabMinThickness({ l_ft: 12, support: "simply", member: "slab", wc_pcf: 110 });
  assert.ok(near(w110.klw, 1.10), "wc=110 -> klw 1.10");
  const w120 = computeRcSlabMinThickness({ l_ft: 12, support: "simply", member: "slab", wc_pcf: 120 });
  assert.ok(near(w120.klw, 1.09), "wc=120 floored at klw 1.09");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcSlabMinThickness({ l_ft: 0, support: "simply", member: "slab" }).error, "span <= 0");
  assert.ok(computeRcSlabMinThickness({ l_ft: 12, support: "simply", member: "slab", wc_pcf: 80 }).error, "wc < 90");
  assert.ok(computeRcSlabMinThickness({ l_ft: 12, support: "bad", member: "slab" }).error, "bad support");
  assert.ok(computeRcSlabMinThickness({ l_ft: 12, support: "simply", member: "wall" }).error, "bad member");
});
