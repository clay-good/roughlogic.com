// Soil three-phase relations: value-pin (calc-soilproperties.js).
//
// computeSoilPhaseRelations: from total unit weight gamma, water content w, and Gs --
//   dry unit weight gamma_d = gamma/(1 + w), void ratio e = Gs gamma_w/gamma_d - 1,
//   porosity n = e/(1 + e), saturation S = w Gs / e. gamma_w = 62.4 pcf. Authored from the
//   phase-diagram identities (Das, Principles of Geotechnical Engineering), not the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilPhaseRelations as compute } from "../../calc-soilproperties.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const GAMMA_W = 62.4; // pcf, fresh water

test("gamma 120 pcf, w 15%, Gs 2.70", () => {
  const r = compute({ gamma_pcf: 120, w_pct: 15, gs: 2.70 });
  const gd = 120 / (1 + 15 / 100);
  const e = (2.70 * GAMMA_W) / gd - 1;
  const n = e / (1 + e);
  const s = ((15 / 100) * 2.70) / e * 100;
  assert.ok(near(r.gamma_d_pcf, gd), "gamma_d = gamma/(1+w) ~ 104.35 pcf");
  assert.ok(near(r.e_ratio, e), "e = Gs gamma_w/gamma_d - 1 ~ 0.6146");
  assert.ok(near(r.n_porosity, n), "n = e/(1+e) ~ 0.3807");
  assert.ok(near(r.s_pct, s), "S = w Gs/e ~ 65.9%");
});

test("inconsistent inputs (too much water) are rejected", () => {
  // Saturated-and-then-some: this unit weight leaves only enough voids for ~94% water, so
  // 30% water content computes to S ~ 108% -- the three inputs contradict each other.
  const r = compute({ gamma_pcf: 125, w_pct: 30, gs: 2.70 });
  assert.ok(r.error, "S > 100.5% is flagged, not returned");
});
