// Dust deflagration vent area: value-pin (calc-mining.js).
//
// computeDustDeflagrationVentArea: NFPA 68 (2007+) Eq. 8.2.2, in bar-g and m:
//   A = 1e-4 (1 + 1.54 Pstat^(4/3)) Kst V^(3/4) sqrt(Pmax/Pred - 1), with the standard elongation
//   correction above an L/D of 2. Kst class: St1 <=200, St2 <=300, else St3. Only the generic
//   sweeps drove it. Values authored from the NFPA 68 relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDustDeflagrationVentArea as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const BAR_PER_PSI = 14.5037738 ** -1; // 0.0689476 bar/psi
const M3_PER_FT3 = 0.0283168466;
const M2_PER_FT2 = 0.09290304;

function nfpa68SqFt({ V_cuft, kst, pmax, pred_psig, pstat_psig, ld }) {
  const Vm3 = V_cuft * M3_PER_FT3;
  const predBar = pred_psig * BAR_PER_PSI;
  const pstatBar = pstat_psig * BAR_PER_PSI;
  let a = 1e-4 * (1 + 1.54 * Math.pow(pstatBar, 4 / 3)) * kst * Math.pow(Vm3, 0.75) * Math.sqrt(pmax / predBar - 1);
  if (ld > 2) a *= 1 + 0.6 * Math.pow(ld - 2, 0.75) * Math.exp(-0.95 * predBar * predBar);
  return a / M2_PER_FT2;
}

test("3500 cu ft, Kst 150, Pmax 8, Pred 1.5 psig, Pstat 0.5 psig, L/D 2", () => {
  const r = compute({ volume_cuft: 3500, kst_bar_m_s: 150, pmax_bar: 8, p_red_psig: 1.5, p_stat_psig: 0.5, length_to_diameter: 2, stronger_p_red_psig: 5, available_vent_area_sqft: 12 });
  assert.equal(r.dust_class, "St1", "Kst 150 is St1");
  assert.ok(near(r.vent_area_sqft, nfpa68SqFt({ V_cuft: 3500, kst: 150, pmax: 8, pred_psig: 1.5, pstat_psig: 0.5, ld: 2 })), "45.1 sq ft");
  assert.ok(near(r.vent_area_at_stronger_sqft, nfpa68SqFt({ V_cuft: 3500, kst: 150, pmax: 8, pred_psig: 5, pstat_psig: 0.5, ld: 2 })), "24.3 sq ft at the stronger enclosure");
  assert.equal(r.fits, false, "12 sq ft is short of 45");
});

test("A stronger enclosure cuts the requirement sharply", () => {
  const r = compute({ volume_cuft: 3500, kst_bar_m_s: 150, pmax_bar: 8, p_red_psig: 1.5, p_stat_psig: 0.5, length_to_diameter: 2, stronger_p_red_psig: 5, available_vent_area_sqft: 12 });
  assert.ok(r.stronger_saving_pct > 40, "~46% less vent at Pred 5 psig");
  assert.ok(near(r.stronger_saving_pct, (1 - r.vent_area_at_stronger_sqft / r.vent_area_sqft) * 100), "saving matches areas");
});

test("Guards: L/D ceiling at 6, Pstat ceiling at 0.75 bar", () => {
  assert.ok(compute({ volume_cuft: 3500, kst_bar_m_s: 150, p_red_psig: 1.5, p_stat_psig: 0.5, length_to_diameter: 8, stronger_p_red_psig: 5, available_vent_area_sqft: 12 }).error, "L/D over 6 rejected");
  assert.ok(compute({ volume_cuft: 3500, kst_bar_m_s: 150, p_red_psig: 1.5, p_stat_psig: 20, length_to_diameter: 2, stronger_p_red_psig: 5, available_vent_area_sqft: 12 }).error, "Pstat over 0.75 bar rejected");
});
