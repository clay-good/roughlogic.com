// Oil-burner nozzle firing rate (GPH) for a target output: value-pin (calc-hvacservice.js).
//
// computeOilBurnerFiringRate: fuel input = output / (efficiency/100); firing rate GPH = input /
//   heating value (BTU/gal, ~138,500 for No. 2 oil). Only the generic sweeps drove it. The
//   input-from-efficiency and the per-gallon division are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOilBurnerFiringRate } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("88,000 BTU/hr out at 85% on 138,500 BTU/gal -> 103,529 input, 0.75 GPH", () => {
  const r = computeOilBurnerFiringRate({ output_btu_hr: 88000, steady_state_efficiency_pct: 85, heating_value_btu_gal: 138500 });
  assert.ok(near(r.input_btu_hr, 88000 / 0.85), "input = output / efficiency");
  assert.ok(near(r.input_btu_hr, 103529.41176470589));
  assert.ok(near(r.firing_rate_gph, (88000 / 0.85) / 138500), "GPH = input / heating value");
  assert.ok(r.firing_rate_gph > 0.74 && r.firing_rate_gph < 0.76, "~0.75 GPH nozzle");
});

test("A 1.00 GPH nozzle at 84% fires 138,500 input, ~116,300 output (going the other way)", () => {
  // output such that input = 138,500 BTU/hr (1 GPH): output = 138500 x 0.84
  const r = computeOilBurnerFiringRate({ output_btu_hr: 138500 * 0.84, steady_state_efficiency_pct: 84, heating_value_btu_gal: 138500 });
  assert.ok(near(r.input_btu_hr, 138500), "input is one gallon's worth");
  assert.ok(near(r.firing_rate_gph, 1.0), "1.00 GPH");
});

test("Lower efficiency needs a higher firing rate for the same output", () => {
  const good = computeOilBurnerFiringRate({ output_btu_hr: 88000, steady_state_efficiency_pct: 85 });
  const poor = computeOilBurnerFiringRate({ output_btu_hr: 88000, steady_state_efficiency_pct: 70 });
  assert.ok(poor.firing_rate_gph > good.firing_rate_gph, "a poorer burner burns more oil");
});

test("Guards: non-positive output, efficiency outside (0,100], non-positive heating value, fraction eff", () => {
  assert.ok(computeOilBurnerFiringRate({ output_btu_hr: 0 }).error, "zero output refused");
  assert.ok(computeOilBurnerFiringRate({ output_btu_hr: 88000, steady_state_efficiency_pct: 120 }).error, "eff over 100 refused");
  assert.ok(computeOilBurnerFiringRate({ output_btu_hr: 88000, steady_state_efficiency_pct: 0.85 }).error, "fraction efficiency refused");
  assert.ok(computeOilBurnerFiringRate({ output_btu_hr: 88000, steady_state_efficiency_pct: 85, heating_value_btu_gal: 0 }).error, "zero heating value refused");
});
