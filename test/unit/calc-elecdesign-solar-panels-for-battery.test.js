// spec-v2052 solar-panels-for-battery: reference suite. Values worked by hand
// from the stand-alone PV daily energy balance (IEEE 1562 by name), not from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSolarPanelsForBattery } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("solar-panels-for-battery: 100 Ah, 12 V, half drained, 100 W panels at 4 sun-hours", () => {
  const r = computeSolarPanelsForBattery({ amp_hours: 100 });
  near(r.energy_wh, 705.8823529); // 1200 Wh x 0.5 / 0.85
  near(r.array_w, 229.1825821);   // 705.88 / (4 x 0.77)
  assert.equal(r.panels, 3); near(r.installed_w, 300); near(r.controller_a, 25);
});

test("solar-panels-for-battery: a 200 Ah lithium bank at 80% over two days on 400 W panels", () => {
  const r = computeSolarPanelsForBattery({ amp_hours: 200, battery_v: 24, dod_percent: 80, charge_efficiency: 0.95, module_w: 400, psh: 5, recharge_days: 2 });
  near(r.energy_wh, 4042.1052632); // 4800 x 0.8 / 0.95
  near(r.array_w, 524.9487355);    // 4042.1 / (2 x 5 x 0.77)
  assert.equal(r.panels, 2); near(r.controller_a, 800 / 24);
});

test("solar-panels-for-battery: an array that is an exact multiple of the panel does not round up", () => {
  // 77 Ah x 10 V = 770 Wh; 770 / (5 x 0.77) = 200 W exactly.
  const r = computeSolarPanelsForBattery({ amp_hours: 77, battery_v: 10, dod_percent: 100, charge_efficiency: 1, module_w: 100, psh: 5, perf_ratio: 0.77 });
  near(r.array_w, 200);
  assert.equal(r.panels, 2);
});

test("solar-panels-for-battery: a missing capacity is refused", () => {
  assert.ok("error" in computeSolarPanelsForBattery({}));
});
