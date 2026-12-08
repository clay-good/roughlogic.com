// spec-v2042 solar-payback reference: PVWatts-style year-one kWh and a
// geometric cash-flow series, worked independently of the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSolarPayback } from "../../calc-cross.js";

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("solar-payback: 7 kW, 4.5 sun hours, $3/W, $0.16/kWh", () => {
  const r = computeSolarPayback({ dc_kw: 7, psh: 4.5, perf_ratio: 0.77, cost_per_watt: 3, incentive_pct: 0, rate_kwh: 0.16, rate_escalation_pct: 2.5, degradation_pct: 0.5, years: 25 });
  near(r.year1_kwh, 7 * 4.5 * 365 * 0.77, 1e-9); // 8,853.075
  near(r.year1_savings, 8853.075 * 0.16, 1e-9);
  near(r.simple_payback_years, 21000 / 1416.492, 1e-9);
  const f = 1.025 * 0.995; // closed-form geometric sum of 25 years
  near(r.lifetime_savings, 1416.492 * (Math.pow(f, 25) - 1) / (f - 1), 1e-6);
  near(r.payback_years, 13.121, 0.001);
});

test("solar-payback: flat rates and no degradation reduce payback to cost / savings", () => {
  const r = computeSolarPayback({ dc_kw: 5, psh: 5, perf_ratio: 0.8, cost_per_watt: 2, incentive_pct: 30, rate_kwh: 0.2, rate_escalation_pct: 0, degradation_pct: 0, years: 25 });
  near(r.net_cost, 7000, 1e-9); // 10,000 x 0.7
  near(r.year1_savings, 7300 * 0.2, 1e-9); // 5 x 5 x 365 x 0.8 = 7,300 kWh
  near(r.payback_years, 7000 / 1460, 1e-9);
});
