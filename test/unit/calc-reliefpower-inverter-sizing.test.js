// spec-v2038 inverter-sizing reference: values worked by hand from the power
// balance, not read back from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeInverterSizing } from "../../calc-reliefpower.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("inverter-sizing: 1,350 W running with a 150/600 W fridge on 12 V at 90%", () => {
  const r = computeInverterSizing({ running_load_w: 1350, largest_running_w: 150, largest_starting_w: 600, headroom_pct: 25, battery_v: 12, inverter_efficiency_pct: 90 });
  near(r.min_continuous_w, 1687.5); // 1,350 x 1.25
  near(r.peak_w, 1800); // 1,350 - 150 + 600
  near(r.dc_current_a, 125); // 1,350 / 10.8
  near(r.dc_peak_current_a, 166.6666667, 1e-6); // 1,800 / 10.8
});

test("inverter-sizing: a 48 V bank draws a quarter of the 12 V current", () => {
  const r = computeInverterSizing({ running_load_w: 3000, largest_running_w: 1500, largest_starting_w: 4500, headroom_pct: 0, battery_v: 48, inverter_efficiency_pct: 100 });
  near(r.min_continuous_w, 3000);
  near(r.peak_w, 6000); // 3,000 - 1,500 + 4,500
  near(r.dc_current_a, 62.5); // 3,000 / 48
});
