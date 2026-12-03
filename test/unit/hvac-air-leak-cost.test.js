// Compressed-air leak cost from a load/unload test (US DOE Compressed Air Challenge): value-pin (calc-hvac.js).
//
// computeAirLeakCost: leak_fraction = t_load / (t_load + t_unload); leak_cfm = fraction x compressor cfm;
//   leak_kw = leak_cfm x specific_power / 100 (specific power is kW per 100 cfm); annual_kwh = leak_kw x hours;
//   annual_cost = annual_kwh x rate. Only the generic sweeps drove it. The DOE load/unload leak formula is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAirLeakCost } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 cfm, 3 min loaded of a 10 min cycle, 22 kW/100cfm, 8760 h at $0.10 -> $5,781.60/yr", () => {
  const r = computeAirLeakCost({ compressor_cfm: 100, load_min: 3, unload_min: 7, specific_power: 22, run_hours: 8760, rate_kwh: 0.10 });
  assert.ok(near(r.leak_fraction, 3 / (3 + 7)), "leak fraction = loaded / total cycle");
  assert.equal(r.leak_fraction, 0.3);
  assert.ok(near(r.leak_cfm, 100 * 0.3), "leak cfm = fraction x capacity");
  assert.equal(r.leak_cfm, 30);
  assert.ok(near(r.leak_kw, 30 * 22 / 100), "leak kW = cfm x (kW/100cfm) / 100");
  assert.equal(r.leak_kw, 6.6);
  assert.ok(near(r.annual_kwh, 6.6 * 8760), "annual kWh = kW x hours");
  assert.equal(r.annual_kwh, 57816);
  assert.ok(near(r.annual_cost, 57816 * 0.10), "annual cost = kWh x rate");
  assert.ok(near(r.annual_cost, 5781.6));
});

test("Leak flow scales with loaded fraction and with capacity", () => {
  const base = computeAirLeakCost({ compressor_cfm: 100, load_min: 3, unload_min: 7, specific_power: 22, run_hours: 8760, rate_kwh: 0.10 });
  const halfLoaded = computeAirLeakCost({ compressor_cfm: 100, load_min: 1.5, unload_min: 8.5, specific_power: 22, run_hours: 8760, rate_kwh: 0.10 });
  const bigger = computeAirLeakCost({ compressor_cfm: 200, load_min: 3, unload_min: 7, specific_power: 22, run_hours: 8760, rate_kwh: 0.10 });
  assert.ok(near(halfLoaded.leak_fraction, 0.15), "half the loaded time, half the leak fraction");
  assert.ok(near(bigger.leak_cfm, base.leak_cfm * 2), "twice the capacity, twice the leak cfm");
});

test("Guards: non-positive capacity, specific power, hours, and a zero cycle", () => {
  assert.ok(computeAirLeakCost({ compressor_cfm: 0, load_min: 3, unload_min: 7 }).error, "zero capacity refused");
  assert.ok(computeAirLeakCost({ compressor_cfm: 100, load_min: 3, unload_min: 7, specific_power: 0 }).error, "zero specific power refused");
  assert.ok(computeAirLeakCost({ compressor_cfm: 100, load_min: 3, unload_min: 7, run_hours: 0 }).error, "zero run hours refused");
  assert.ok(computeAirLeakCost({ compressor_cfm: 100, load_min: 0, unload_min: 0 }).error, "zero cycle time refused");
});
