// Dewatering pump rate (drawdown + inflow + safety): value-pin (calc-earthwork.js).
//
// computeDewateringRate: the water to draw down = pit length x width x drawdown x 7.48052 gal/cf
//   (1728/231); pump gpm = drawdown gallons / time + steady inflow; sized gpm = pump x (1 + safety/100).
//   Only the generic sweeps drove it. The 7.48 gal/cf (1728/231) conversion and the sizing margin are
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDewateringRate } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 x 10 ft pit, 5 ft drawdown in 60 min, 50 gpm inflow, 25% safety", () => {
  const r = computeDewateringRate({ pit_len_ft: 20, pit_wid_ft: 10, drawdown_ft: 5, drawdown_min: 60, inflow_gpm: 50, safety_pct: 25 });
  const gal = 20 * 10 * 5 * (1728 / 231);
  assert.ok(near(r.drawdown_gal, gal), "volume x 7.48 gal/cf (1728/231)");
  assert.ok(near(r.pump_gpm, gal / 60 + 50), "gpm = drawdown/time + inflow");
  assert.ok(near(r.sized_gpm, (gal / 60 + 50) * 1.25), "sized = pump x (1 + safety/100)");
});

test("Inflow dominates a slow drawdown; the safety margin scales the sized flow", () => {
  const r = computeDewateringRate({ pit_len_ft: 20, pit_wid_ft: 10, drawdown_ft: 5, drawdown_min: 600, inflow_gpm: 200, safety_pct: 0 });
  assert.ok(r.pump_gpm > 200 && r.pump_gpm < 220, "mostly the 200 gpm inflow over a 600 min drawdown");
  assert.ok(near(r.sized_gpm, r.pump_gpm), "no safety margin -> sized equals pump");
});

test("Guards: non-positive pit dims or time, negative drawdown/inflow/safety, fractional safety", () => {
  assert.ok(computeDewateringRate({ pit_len_ft: 0, pit_wid_ft: 10, drawdown_min: 60 }).error, "zero length refused");
  assert.ok(computeDewateringRate({ pit_len_ft: 20, pit_wid_ft: 10, drawdown_min: 0 }).error, "zero time refused");
  assert.ok(computeDewateringRate({ pit_len_ft: 20, pit_wid_ft: 10, drawdown_ft: 5, drawdown_min: 60, inflow_gpm: -1 }).error, "negative inflow refused");
  assert.ok(computeDewateringRate({ pit_len_ft: 20, pit_wid_ft: 10, drawdown_ft: 5, drawdown_min: 60, safety_pct: 0.25 }).error, "fractional safety refused");
});
