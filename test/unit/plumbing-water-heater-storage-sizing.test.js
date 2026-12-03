// Water heater storage sizing (first-hour rating): value-pin (calc-plumbing.js).
//
// computeWaterHeaterStorageSizing: recovery gph = (input x efficiency%/100) / (8.33 x rise); first-hour
//   rating = tank x usable fraction + recovery; it meets the peak-hour demand when FHR >= peak. Only
//   the generic sweeps drove it. The recovery relation and the first-hour rating are authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWaterHeaterStorageSizing } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 gal, 40,000 BTU/hr, 80%, 90 F rise, 0.70 usable, 80 gph peak -> short", () => {
  const r = computeWaterHeaterStorageSizing({ tank_gal: 50, input_btuh: 40000, efficiency_pct: 80, rise_F: 90, usable_fraction: 0.70, peak_hour_gal: 80 });
  assert.ok(near(r.recovery_gph, (40000 * 0.80) / (8.33 * 90)), "recovery = input x eff / (8.33 rise)");
  assert.ok(near(r.fhr_gph, 50 * 0.70 + r.recovery_gph), "FHR = tank x usable + recovery");
  assert.ok(near(r.short_by_gph, 80 - r.fhr_gph), "short by peak - FHR");
  assert.ok(/short/.test(r.verdict), "flagged short of peak");
});

test("A smaller peak is covered (adequate)", () => {
  const r = computeWaterHeaterStorageSizing({ tank_gal: 50, input_btuh: 40000, efficiency_pct: 80, rise_F: 90, usable_fraction: 0.70, peak_hour_gal: 70 });
  assert.ok(r.fhr_gph >= 70 && /adequate/.test(r.verdict), "covers the peak");
  assert.equal(r.short_by_gph, 0);
});

test("Guards: non-positive tank/input/rise, efficiency as fraction or over 100", () => {
  assert.ok(computeWaterHeaterStorageSizing({ tank_gal: 0, input_btuh: 40000, efficiency_pct: 80, rise_F: 90 }).error, "zero tank refused");
  assert.ok(computeWaterHeaterStorageSizing({ tank_gal: 50, input_btuh: 40000, efficiency_pct: 0.8, rise_F: 90 }).error, "fraction efficiency refused");
  assert.ok(computeWaterHeaterStorageSizing({ tank_gal: 50, input_btuh: 40000, efficiency_pct: 120, rise_F: 90 }).error, "efficiency over 100 refused");
});
