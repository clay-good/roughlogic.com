// ACI 318-19 max span for a given thickness: value-pin (calc-concrete.js).
//
// computeRcSlabMaxSpanForThickness inverts the deflection-control minimum
// thickness (Table 7.3.1.1 / 9.3.1.1): with the depth fixed, the longest span
// that still waives a deflection check is max_span = h*denom/(12*kfy*klw). Only
// the generic bounds sweeps drove it; no test pinned the values. The round-trip
// feeds the forward computeRcSlabMinThickness, so the pin is anchored to the ACI
// table, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcSlabMaxSpanForThickness, computeRcSlabMinThickness } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Example: both-ends-continuous slab, h=10 in -> max span = h*28/12", () => {
  const r = computeRcSlabMaxSpanForThickness({ available_thickness_in: 10, support: "both-ends", member: "slab", fy_psi: 60000, wc_pcf: 145 });
  assert.equal(r.denom, 28, "slab both-ends l/28");
  assert.ok(near(r.kfy, 1.0), "Grade 60 kfy 1.0");
  assert.ok(near(r.klw, 1.0), "normalweight klw 1.0");
  assert.ok(near(r.max_span_ft, 10 * 28 / (12 * 1.0 * 1.0)), "max_span = h denom/(12 kfy klw)");
  assert.ok(Math.abs(r.max_span_ft - 23.333) < 0.01, `~23.33 ft, got ${r.max_span_ft}`);
});

test("Round-trips with the forward minimum-thickness tile", () => {
  const configs = [
    { support: "simply", member: "slab", fy_psi: 60000, wc_pcf: 145 },
    { support: "one-end", member: "beam", fy_psi: 80000, wc_pcf: 145 },
    { support: "cantilever", member: "slab", fy_psi: 60000, wc_pcf: 110 },
  ];
  for (const cfg of configs) {
    for (const L of [12, 20, 30]) {
      const hmin = computeRcSlabMinThickness({ l_ft: L, ...cfg }).hmin_in;
      const back = computeRcSlabMaxSpanForThickness({ available_thickness_in: hmin, ...cfg });
      assert.ok(Math.abs(back.max_span_ft - L) < 1e-6, `${cfg.support}/${cfg.member} L=${L} -> hmin ${hmin} -> ${back.max_span_ft}`);
    }
  }
});

test("A higher grade (larger kfy) shortens the span the depth covers", () => {
  const g60 = computeRcSlabMaxSpanForThickness({ available_thickness_in: 10, support: "simply", member: "slab", fy_psi: 60000 });
  const g80 = computeRcSlabMaxSpanForThickness({ available_thickness_in: 10, support: "simply", member: "slab", fy_psi: 80000 });
  assert.ok(g80.max_span_ft < g60.max_span_ft, "larger kfy -> shorter max span");
  assert.ok(near(g80.kfy, 0.4 + 80000 / 100000), "kfy 1.2 at Grade 80");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcSlabMaxSpanForThickness({ available_thickness_in: 0, support: "simply", member: "slab" }).error, "h <= 0");
  assert.ok(computeRcSlabMaxSpanForThickness({ available_thickness_in: 10, support: "bad", member: "slab" }).error, "bad support");
  assert.ok(computeRcSlabMaxSpanForThickness({ available_thickness_in: 10, support: "simply", member: "wall" }).error, "bad member");
});
