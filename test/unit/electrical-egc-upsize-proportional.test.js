// Proportional EGC upsize (NEC 250.122(B)): value-pin (calc-electrical.js).
//
// computeEgcUpsizeProportional: ratio = max(1, installed phase / base phase); upsized EGC =
//   min(base EGC x ratio, installed phase); capped when base EGC x ratio exceeds the phase conductor.
//   Authored from NEC 250.122(B)/(A), not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEgcUpsizeProportional as compute } from "../../calc-electrical.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Phase doubled in area: EGC scales by the same ratio", () => {
  const r = compute({ base_egc_cmil: 10000, base_phase_cmil: 20000, installed_phase_cmil: 40000 });
  assert.ok(near(r.ratio, 2), "40000/20000");
  assert.ok(near(r.upsized_egc_cmil, 20000), "10000 x 2, below the phase cap");
  assert.equal(r.capped_at_phase, false);
});

test("250.122(A): the EGC is never required larger than the phase conductor", () => {
  const r = compute({ base_egc_cmil: 30000, base_phase_cmil: 20000, installed_phase_cmil: 40000 });
  assert.ok(near(r.upsized_egc_cmil, 40000), "capped at the installed phase area");
  assert.equal(r.capped_at_phase, true);
});

test("Guards: nonpositive base EGC, nonpositive installed phase", () => {
  assert.ok(compute({ base_egc_cmil: 0, base_phase_cmil: 20000, installed_phase_cmil: 40000 }).error, "base EGC > 0");
  assert.ok(compute({ base_egc_cmil: 10000, base_phase_cmil: 20000, installed_phase_cmil: 0 }).error, "installed > 0");
});
