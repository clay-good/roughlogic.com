// Compressor energy saved by lowering the setpoint (isentropic power ratio): value-pin (calc-hvac.js).
//
// computeAirPressureSetpointSavings: with k = 1.4 and exp = (k-1)/k, the specific compression work at a
//   discharge P is proportional to (P_abs/P1)^exp - 1. saved_fraction = 1 - work_reduced/work_current;
//   pct_saved = fraction x 100; kw_saved = input_kw x fraction; annual_kwh = kw_saved x hours; savings = x rate.
//   Only the generic sweeps drove it. The isentropic work ratio is authored here from k = 1.4, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAirPressureSetpointSavings } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("110 -> 100 psig at 14.7 psia inlet, 100 kW, 6000 h at $0.10 -> 5.16% saved", () => {
  const r = computeAirPressureSetpointSavings({ current_psig: 110, reduced_psig: 100, inlet_psia: 14.7, input_kw: 100, run_hours: 6000, rate_kwh: 0.10 });
  const exp = (1.4 - 1) / 1.4;
  const wc = Math.pow((110 + 14.7) / 14.7, exp) - 1;
  const wr = Math.pow((100 + 14.7) / 14.7, exp) - 1;
  const frac = 1 - wr / wc;
  assert.ok(near(r.pct_saved, frac * 100), "pct = isentropic work ratio x 100");
  assert.ok(near(r.pct_saved, 5.162740215448403));
  assert.ok(near(r.kw_saved, 100 * frac), "kW saved = input x fraction");
  assert.ok(near(r.annual_kwh, 100 * frac * 6000), "annual kWh = kW saved x hours");
  assert.ok(near(r.annual_savings, 100 * frac * 6000 * 0.10), "savings = kWh x rate");
  assert.ok(near(r.annual_savings, 3097.6441292690415));
});

test("Roughly the DOE rule of thumb: about 0.5% of compressor energy per psi of reduction", () => {
  const r = computeAirPressureSetpointSavings({ current_psig: 110, reduced_psig: 100, inlet_psia: 14.7, input_kw: 100, run_hours: 6000, rate_kwh: 0.10 });
  // 10 psi drop -> 5.16%, i.e. ~0.52%/psi
  assert.ok(r.pct_saved / 10 > 0.45 && r.pct_saved / 10 < 0.6, "about half a percent per psi");
  const bigger = computeAirPressureSetpointSavings({ current_psig: 120, reduced_psig: 100, inlet_psia: 14.7, input_kw: 100, run_hours: 6000, rate_kwh: 0.10 });
  assert.ok(bigger.pct_saved > r.pct_saved, "a larger reduction saves more");
});

test("Guards: reduced must be positive and below current; positive power, hours, inlet", () => {
  assert.ok(computeAirPressureSetpointSavings({ current_psig: 100, reduced_psig: 110, input_kw: 100 }).error, "reduced above current refused");
  assert.ok(computeAirPressureSetpointSavings({ current_psig: 110, reduced_psig: 0, input_kw: 100 }).error, "zero-gauge reduced refused");
  assert.ok(computeAirPressureSetpointSavings({ current_psig: 110, reduced_psig: 100, input_kw: 0 }).error, "zero input power refused");
  assert.ok(computeAirPressureSetpointSavings({ current_psig: 110, reduced_psig: 100, input_kw: 100, run_hours: 0 }).error, "zero run hours refused");
});
