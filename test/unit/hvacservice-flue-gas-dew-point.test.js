// Natural-gas flue-gas water dew point: value-pin (calc-hvacservice.js).
//
// computeFlueGasDewPoint: methane combustion CH4 + 2(O2 + 3.76 N2) -> CO2 + 2 H2O + 7.52 N2 makes
//   2 mol water per 1 + 9.52 x lambda wet moles, lambda = 1 + excess_air/100, so the water fraction
//   = 2 / (1 + 9.52 lambda). Its partial pressure = fraction x 760 mmHg, and the Antoine relation
//   log10(P_mmHg) = 8.07131 - 1730.63/(233.426 + T_C) gives the dew point, converted to F. Only the
//   generic sweeps drove it. The combustion stoichiometry and the Antoine fit are authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlueGasDewPoint } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const dewF = (ea) => {
  const lambda = 1 + ea / 100;
  const wf = 2 / (1 + 9.52 * lambda);
  const p = wf * 760;
  const c = 1730.63 / (8.07131 - Math.log10(p)) - 233.426;
  return { wf, f: c * 9 / 5 + 32 };
};

test("15% excess air -> 16.7% water vapor, dew point about 134 F", () => {
  const r = computeFlueGasDewPoint({ excess_air_pct: 15 });
  const e = dewF(15);
  assert.ok(near(r.water_vapor_pct, e.wf * 100), "water fraction = 2 / (1 + 9.52 lambda)");
  assert.ok(r.water_vapor_pct > 16.5 && r.water_vapor_pct < 17, "~16.7% water vapor at 15% excess air");
  assert.ok(near(r.dew_point_f, e.f), "Antoine dew point converted to F");
  assert.ok(r.dew_point_f > 133 && r.dew_point_f < 135, "~134 F at 15% excess air");
});

test("Near-stoichiometric gives the highest dew point; more excess air lowers it", () => {
  const stoich = computeFlueGasDewPoint({ excess_air_pct: 0 });
  const lean = computeFlueGasDewPoint({ excess_air_pct: 100 });
  assert.ok(near(stoich.dew_point_f, dewF(0).f), "~139 F near stoichiometric");
  assert.ok(stoich.dew_point_f > lean.dew_point_f, "dilution lowers the water fraction and the dew point");
  assert.ok(stoich.water_vapor_pct > lean.water_vapor_pct);
});

test("Guards: negative excess air, and excess air past the fit's range", () => {
  assert.ok(computeFlueGasDewPoint({ excess_air_pct: -1 }).error, "negative excess air refused");
  assert.ok(computeFlueGasDewPoint({ excess_air_pct: 500 }).error, "excess air over 400% refused (likely a ppm entry)");
});
