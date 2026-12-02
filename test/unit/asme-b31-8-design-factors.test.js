// ASME B31.8 pipeline design factors: value hold (calc-oilgas.js).
//
// _OG_CLASS_DESIGN_FACTOR holds the ASME B31.8 design factor F by class location,
// the dominant term in a gas pipeline's maximum allowable operating pressure. The
// mutation screen (docs/table-mutation-screen.md) found 1 of its 4 numbers held
// by no test. An over-stated factor over-pressures the line -- a rupture risk.
//
// The expected factors are authored from ASME B31.8 Table 841.1.6-1 (Class 1 =
// 0.72, Class 2 = 0.60, Class 3 = 0.50, Class 4 = 0.40), not copied from the
// code. The table is internal, so each factor is driven through
// computePipelineMaoBarlow, which returns the selected class's design_factor and
// a MAOP per class whose ratio to the Barlow yield pressure is the factor.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePipelineMaoBarlow } from "../../calc-oilgas.js";

// ASME B31.8 Table 841.1.6-1.
const B31_8 = { class_1: 0.72, class_2: 0.6, class_3: 0.5, class_4: 0.4 };

const BASE = { od_in: 12.75, wall_in: 0.25, smys_psi: 52000, joint_factor: 1, temperature_factor: 1 };

test("ASME B31.8: each class location maps to the standard design factor", () => {
  for (const [cls, f] of Object.entries(B31_8)) {
    assert.equal(computePipelineMaoBarlow({ ...BASE, class_location: cls }).design_factor, f, cls);
  }
});

test("ASME B31.8: the per-class MAOP equals the Barlow yield times the class factor", () => {
  const r = computePipelineMaoBarlow({ ...BASE, class_location: "class_1" });
  const y = r.barlow_yield_psi;
  // joint and temperature factors are 1 here, so MAOP = yield * F.
  assert.ok(Math.abs(r.maop_class_1 - y * 0.72) < 1e-6, "class 1 MAOP");
  assert.ok(Math.abs(r.maop_class_2 - y * 0.6) < 1e-6, "class 2 MAOP");
  assert.ok(Math.abs(r.maop_class_3 - y * 0.5) < 1e-6, "class 3 MAOP");
  assert.ok(Math.abs(r.maop_class_4 - y * 0.4) < 1e-6, "class 4 MAOP");
});

test("ASME B31.8: the design factor falls as the class location develops", () => {
  const order = ["class_1", "class_2", "class_3", "class_4"];
  let prev = Infinity;
  for (const cls of order) {
    const f = computePipelineMaoBarlow({ ...BASE, class_location: cls }).design_factor;
    assert.ok(f > 0 && f < prev, `${cls}: factor ${f} did not fall below the less-developed class (${prev})`);
    prev = f;
  }
});
