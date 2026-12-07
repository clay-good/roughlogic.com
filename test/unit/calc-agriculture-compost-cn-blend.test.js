// spec-v2014 compost-cn-blend: value pins worked by hand from the Cornell
// two-ingredient mass balance -- not read back from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCompostCnBlend as compute } from "../../calc-agriculture.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("grass clippings (3.4% N, C:N 17, 82%) with dry leaves (0.9%, 54, 38%) to C:N 30", () => {
  const r = compute({ n1_pct: 3.4, cn1: 17, moisture1_pct: 82, n2_pct: 0.9, cn2: 54, moisture2_pct: 38, target_cn: 30, amount1_lb: 100 });
  // 3.4 x 13 x 18 / (0.9 x 24 x 62) = 795.6 / 1,339.2
  near(r.ratio_2_per_1, 795.6 / 1339.2, 1e-12, "ratio");
  near(r.amount2_lb, 59.409, 0.001, "leaves");
  near(r.mix_moisture_pct, (8200 + 59.40860215 * 38) / 159.40860215, 1e-6, "moisture");
  near(r.mix_cn, 30, 1e-9, "the blend recomputes to the target");
  assert.match(r.moisture_verdict, /wetter/);
});

test("dry ingredients at equal N: the ratio is the lever-rule distance", () => {
  // N equal, moisture 0: Q2/Q1 = (R - R1) / (R2 - R) = (30 - 20) / (60 - 30) = 1/3
  near(compute({ n1_pct: 1, cn1: 20, moisture1_pct: 0, n2_pct: 1, cn2: 60, moisture2_pct: 0, target_cn: 30 }).ratio_2_per_1, 1 / 3, 1e-12, "lever");
  // the ingredients may be entered either way round
  near(compute({ n1_pct: 1, cn1: 60, moisture1_pct: 0, n2_pct: 1, cn2: 20, moisture2_pct: 0, target_cn: 30 }).ratio_2_per_1, 3, 1e-12, "reversed");
});

test("guards: a target outside the two ratios has no blend", () => {
  for (const bad of [{ target_cn: 60 }, { target_cn: 17 }, { target_cn: 10 }, { n1_pct: 0 }, { n2_pct: 25 }, { moisture1_pct: 100 }, { amount1_lb: 0 }, { cn2: -1 }]) {
    assert.ok("error" in compute(bad), JSON.stringify(bad));
  }
});
