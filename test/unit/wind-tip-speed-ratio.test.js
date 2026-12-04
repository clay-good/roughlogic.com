// Rotor tip speed ratio: value-pin (calc-wind.js).
//
// computeTipSpeedRatio: tip speed = pi D rpm / 60 (ft/s); TSR = tip speed / wind speed; rpm for a design
//   TSR = TSR x wind / (pi D / 60); rpm at the tip cap = cap x 60 / (pi D). Authored from the kinematic
//   definition, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTipSpeedRatio as compute } from "../../calc-wind.js";

const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const FPS = 22 / 15;

test("300 ft rotor at 15 rpm in 20 mph wind", () => {
  const r = compute({ rotor_diameter_ft: 300, rotor_rpm: 15, wind_speed_mph: 20, design_tsr: 7, tip_speed_cap_fps: 280 });
  assert.ok(near(r.tip_speed_fps, Math.PI * 300 * 15 / 60), "235.62 ft/s");
  assert.ok(near(r.tip_speed_ratio, (Math.PI * 300 * 15 / 60) / (20 * FPS)), "~8.03");
  assert.ok(near(r.deviation, r.tip_speed_ratio - 7), "vs design 7");
  assert.equal(r.over_tip_cap, false, "235.6 < 280 ft/s");
});

test("the reverse checks: rpm to hold design TSR and rpm at the acoustic cap", () => {
  const r = compute({ rotor_diameter_ft: 300, rotor_rpm: 15, wind_speed_mph: 20, design_tsr: 7, tip_speed_cap_fps: 280 });
  assert.ok(near(r.rpm_for_design_tsr, 7 * (20 * FPS) * 60 / (Math.PI * 300)), "~13.07 rpm");
  assert.ok(near(r.rpm_at_tip_cap, 280 * 60 / (Math.PI * 300)), "~17.83 rpm");
  assert.ok(near(r.wind_at_cap_mph, 280 / 7 / FPS), "wind beyond which the cap forces a lower TSR");
});

test("a tip speed over the cap is flagged (acoustics/erosion, not aerodynamics)", () => {
  const r = compute({ rotor_diameter_ft: 300, rotor_rpm: 20, wind_speed_mph: 20, design_tsr: 7, tip_speed_cap_fps: 280 });
  assert.ok(r.tip_speed_fps > 280, "pi*300*20/60 = 314.2");
  assert.equal(r.over_tip_cap, true);
});
