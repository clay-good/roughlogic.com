// Weibull capacity factor and AEP: value-pin (calc-wind.js).
//
// computeWeibullCapacityFactor: mean speed = c x gamma(1 + 1/k); energy pattern factor = gamma(1 + 3/k)
//   / gamma(1 + 1/k)^3 (~1.91 at k=2); hours below cut-in = 8760 x CDF(cut-in); rated annual = rated x
//   8760 / 1000 MWh; net AEP = gross x (1 - loss). Authored from the Weibull moments and the energy
//   balance, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeibullCapacityFactor as compute } from "../../calc-wind.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const HOURS = 8760;
const G = (z) => z === 1.5 ? 0.5 * Math.sqrt(Math.PI) : 0.75 * Math.sqrt(Math.PI); // gamma(1.5), gamma(2.5)

test("k=2, c=18 mph: Weibull moments and the energy pattern factor", () => {
  const r = compute({ weibull_k: 2, weibull_c_mph: 18, rated_power_kw: 2000, cut_in_mph: 7, rated_speed_mph: 30, cut_out_mph: 55, loss_factor_pct: 15 });
  assert.ok(near(r.mean_speed_mph, 18 * G(1.5), 1e-3), "c x gamma(1.5) ~ 15.95");
  assert.ok(near(r.energy_pattern_factor, G(2.5) / Math.pow(G(1.5), 3), 1e-3), "~1.91: mean of cubes / cube of mean");
});

test("operating hours come from the Weibull CDF", () => {
  const r = compute({ weibull_k: 2, weibull_c_mph: 18, rated_power_kw: 2000, cut_in_mph: 7, rated_speed_mph: 30, cut_out_mph: 55, loss_factor_pct: 15 });
  const cdf = (v) => 1 - Math.exp(-Math.pow(v / 18, 2));
  assert.ok(near(r.hours_below_cut_in, HOURS * cdf(7), 1e-6), "~1230 h making nothing");
  assert.ok(near(r.hours_above_cut_out, HOURS * (1 - cdf(55)), 1e-6));
  assert.ok(near(r.hours_operating, HOURS - r.hours_below_cut_in - r.hours_above_cut_out, 1e-6));
});

test("the loss factor and capacity-factor normalization", () => {
  const r = compute({ weibull_k: 2, weibull_c_mph: 18, rated_power_kw: 2000, cut_in_mph: 7, rated_speed_mph: 30, cut_out_mph: 55, loss_factor_pct: 15 });
  assert.ok(near(r.rated_annual_mwh, 2000 * HOURS / 1000), "17520 MWh at 100% CF");
  assert.ok(near(r.net_aep_mwh, r.gross_aep_mwh * 0.85), "15% losses removed");
  assert.ok(near(r.capacity_factor, r.net_aep_mwh / r.rated_annual_mwh), "net / rated annual");
  assert.ok(near(r.gross_capacity_factor, r.gross_aep_mwh / r.rated_annual_mwh));
  assert.ok(r.capacity_factor > 0 && r.capacity_factor < 1, "a physical capacity factor");
});
