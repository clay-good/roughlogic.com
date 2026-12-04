// Battery series/parallel bank sizing: value-pin (calc-solarfield.js).
//
// computeBatterySeriesParallel: modules in series add voltage (series count = round(bus/module V)),
//   modules in parallel add amp-hours; usable energy = series x parallel x module V x module Ah x DoD
//   / 1000. Authored from the series/parallel definition, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBatterySeriesParallel as compute } from "../../calc-solarfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4S2P 12.8 V / 100 Ah LFP at 80% DoD on a 48 V bus", () => {
  const r = compute({ target_bus_v: 48, module_v: 12.8, module_ah: 100, parallel_strings: 2, depth_of_discharge: 0.8 });
  assert.equal(r.series_count, 4, "round(48 / 12.8) = round(3.75)");
  assert.equal(r.parallel_count, 2);
  assert.ok(near(r.actual_bus_v, 51.2), "4 * 12.8, lands on nominal not the 48 V label");
  assert.ok(near(r.total_ah, 200), "2 strings * 100 Ah");
  assert.ok(near(r.usable_kwh, 4 * 2 * 12.8 * 100 * 0.8 / 1000), "8.192 kWh usable");
});

test("series count rounds to the nearest whole module", () => {
  const r = compute({ target_bus_v: 24, module_v: 12.8, module_ah: 100, parallel_strings: 1, depth_of_discharge: 0.5 });
  assert.equal(r.series_count, 2, "round(24 / 12.8) = round(1.875)");
  assert.ok(near(r.actual_bus_v, 25.6));
});
