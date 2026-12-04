// Transformer loading efficiency and losses: value-pin (calc-electricalanalysis.js).
//
// computeTransformerLoadingEfficiency: output = kVA*load*PF; loss = (no-load + load^2*full-load loss)/1000;
//   efficiency = output/(output+loss); peak efficiency at load = sqrt(no-load/full-load loss). Only the
//   generic sweeps drove it. Values authored from the transformer-loss relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTransformerLoadingEfficiency as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("75 kVA, 200 W core, 1200 W copper, 75% load, unity PF", () => {
  const r = compute({ kva_rating: 75, noload_w: 200, loadloss_w: 1200, load: 0.75, pf: 1.0 });
  const out = 75 * 0.75 * 1.0;
  const loss = (200 + 0.75 * 0.75 * 1200) / 1000;
  assert.ok(near(r.output_kw, out), "output 56.25 kW");
  assert.ok(near(r.losses_kw, loss), "copper loss scales with load^2");
  assert.ok(near(r.efficiency, out / (out + loss) * 100), "efficiency %");
  assert.ok(near(r.max_eff_load, Math.sqrt(200 / 1200)), "peak eff where copper = core loss");
});

test("Copper loss is quadratic in the load fraction", () => {
  const half = compute({ kva_rating: 75, noload_w: 200, loadloss_w: 1200, load: 0.5, pf: 1.0 });
  const full = compute({ kva_rating: 75, noload_w: 200, loadloss_w: 1200, load: 1.0, pf: 1.0 });
  const copperHalf = half.losses_kw - 200 / 1000;
  const copperFull = full.losses_kw - 200 / 1000;
  assert.ok(near(copperFull, 4 * copperHalf), "double load -> 4x copper loss");
});

test("Guards: non-positive core loss, load out of range", () => {
  assert.ok(compute({ kva_rating: 75, noload_w: 0, loadloss_w: 1200, load: 0.75 }).error, "zero core loss");
  assert.ok(compute({ kva_rating: 75, noload_w: 200, loadloss_w: 1200, load: 1.5 }).error, "load > 1");
});
