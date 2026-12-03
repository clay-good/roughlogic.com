// Turbocharger pressure ratio and charge-air temperature: value-pin (calc-mechanic.js).
//
// computeTurboPressureRatio is the ideal-gas adiabatic-compression model:
//   PR = (ambient_abs + boost) / ambient_abs  (boost is GAUGE)
//   T_out = T_in x [1 + (PR^0.2857 - 1)/eff], temperatures absolute (Rankine)
//   0.2857 = (gamma-1)/gamma for gamma = 1.4
// Only the generic sweeps drove it. The gauge-to-PR conversion and the PR^0.2857 heat term
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTurboPressureRatio } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const EXP = (1.4 - 1) / 1.4; // 0.2857...

test("15 psi boost at 14.7 psia, 80F inlet, 70% eff -> PR 2.02, 252F outlet", () => {
  const r = computeTurboPressureRatio({ boost_psi: 15, ambient_psia: 14.7, inlet_temp_f: 80, compressor_eff_pct: 70 });
  assert.ok(near(r.pr, (14.7 + 15) / 14.7), "PR = (ambient + boost) / ambient");
  assert.ok(near(r.pr, 2.0204081632653064));
  const tinR = 80 + 459.67;
  const toutR = tinR * (1 + (Math.pow(r.pr, EXP) - 1) / 0.70);
  assert.ok(near(r.t_out_f, toutR - 459.67), "T_out = T_in[1 + (PR^0.2857 - 1)/eff], absolute");
  assert.ok(near(r.t_out_f, 251.58017655464977));
  assert.ok(near(r.temp_rise_f, r.t_out_f - 80));
});

test("Boost is gauge: the same boost needs a higher PR at altitude (lower ambient)", () => {
  const sea = computeTurboPressureRatio({ boost_psi: 15, ambient_psia: 14.7, inlet_temp_f: 80 });
  const alt = computeTurboPressureRatio({ boost_psi: 15, ambient_psia: 12.0, inlet_temp_f: 80 });
  assert.ok(alt.pr > sea.pr, "15 psi over 12.0 psia is a higher ratio than over 14.7");
  assert.ok(near(alt.pr, (12.0 + 15) / 12.0));
});

test("A less efficient compressor heats the charge more for the same PR", () => {
  const good = computeTurboPressureRatio({ boost_psi: 15, ambient_psia: 14.7, inlet_temp_f: 80, compressor_eff_pct: 78 });
  const poor = computeTurboPressureRatio({ boost_psi: 15, ambient_psia: 14.7, inlet_temp_f: 80, compressor_eff_pct: 60 });
  assert.ok(poor.t_out_f > good.t_out_f, "lower efficiency -> hotter outlet");
});

test("Guards: missing inlet temp, non-positive ambient, efficiency out of range", () => {
  assert.ok(computeTurboPressureRatio({ boost_psi: 15, ambient_psia: 14.7, inlet_temp_f: null }).error, "blank inlet temp refused");
  assert.ok(computeTurboPressureRatio({ boost_psi: 15, ambient_psia: 0, inlet_temp_f: 80 }).error, "zero ambient refused");
  assert.ok(computeTurboPressureRatio({ boost_psi: 15, ambient_psia: 14.7, inlet_temp_f: 80, compressor_eff_pct: 150 }).error, "eff > 100 refused");
});
