// spec-v2034 shower-hot-water-time, authored from the mixing energy balance, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeShowerHotWaterTime } from "../../calc-plumbing.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ": " + a + " vs " + b);

test("shower-hot-water-time: 50 gal tank, no recovery", () => {
  // Hot share (105 - 50) / (120 - 50) = 55 / 70 = 0.785714; 2 gpm x 0.785714 = 1.571429 gpm from the tank.
  // 70% of 50 gal = 35 gal; 35 / 1.571429 = 22.2727 min; / 8 min = 2.784 -> 2 full showers.
  const r = computeShowerHotWaterTime({});
  near(r.hot_fraction, 55 / 70, 1e-12, "hot share");
  near(r.hot_gpm, 1.571429, 1e-6, "hot gpm");
  assert.equal(r.usable_gal, 35);
  near(r.hot_minutes, 22.2727, 1e-4, "minutes");
  near(r.showers_possible, 2.78409, 1e-5, "showers");
  assert.equal(r.full_showers, 2);
});

test("shower-hot-water-time: recovery stretches the supply, and can keep up", () => {
  // 20 gph = 0.333 gpm: net 1.571429 - 0.333333 = 1.238095 gpm; 35 / 1.238095 = 28.2692 min.
  near(computeShowerHotWaterTime({ recovery_gph: 20 }).hot_minutes, 28.2692, 1e-4, "with recovery");
  const r = computeShowerHotWaterTime({ recovery_gph: 200 });
  assert.equal(r.hot_minutes, null);
  assert.match(r.verdict, /Recovery keeps up/);
});

test("shower-hot-water-time: a shower hotter than the tank is refused", () => {
  assert.ok("error" in computeShowerHotWaterTime({ tank_temp_f: 100 }));
});
