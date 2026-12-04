// Belt feeder pull: value-pin (calc-mining.js).
//
// computeBeltFeederPull: Roberts feeder theory. Vertical load = q x density x slot_length x
//   (slot_width/12)^2 (the slot width is squared); pull to shear = load x 0.8 x sin(effective
//   angle of internal friction); shear power = pull x belt speed / 33,000; drive power = total /
//   efficiency. The initial (filled-onto-stopped-belt) surcharge is the design case. Only the
//   generic sweeps drove it. Values authored from the relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBeltFeederPull as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("36 in slot, 12 ft long, 100 pcf, phi 45 deg, q 2.5 initial / 1.0 flow, 60 fpm", () => {
  const r = compute({ slot_width_in: 36, slot_length_ft: 12, bulk_density_pcf: 100, internal_friction_deg: 45, surcharge_initial: 2.5, surcharge_flow: 1, belt_speed_fpm: 60, other_resistance_initial_lb: 0, other_resistance_flow_lb: 0, drive_efficiency: 0.9 });
  const unit = 100 * 12 * Math.pow(36 / 12, 2); // 10,800 lb at q = 1
  assert.ok(near(r.load_initial_lb, 2.5 * unit), "27,000 lb initial");
  assert.ok(near(r.load_flow_lb, 1 * unit), "10,800 lb flowing");
  assert.ok(near(r.shear_coefficient, 0.8 * Math.sin(45 * Math.PI / 180)), "0.566");
  assert.ok(near(r.pull_initial_lb, 0.8 * Math.sin(45 * Math.PI / 180) * 2.5 * unit), "15,274 lb");
  assert.ok(near(r.drive_power_initial_hp, r.pull_initial_lb * 60 / 33000 / 0.9), "30.9 hp at 0.9 eff");
});

test("Shear coefficient uses sine of the friction angle (phi 30 deg, sin != cos)", () => {
  const r = compute({ slot_width_in: 36, slot_length_ft: 12, bulk_density_pcf: 100, internal_friction_deg: 30, surcharge_initial: 2.5, surcharge_flow: 1, belt_speed_fpm: 60, other_resistance_initial_lb: 0, other_resistance_flow_lb: 0, drive_efficiency: 0.9 });
  assert.ok(near(r.shear_coefficient, 0.8 * Math.sin(30 * Math.PI / 180)), "0.4 = 0.8 x sin 30");
  const unit = 100 * 12 * Math.pow(36 / 12, 2);
  assert.ok(near(r.pull_initial_lb, 0.8 * Math.sin(30 * Math.PI / 180) * 2.5 * unit), "pull = coeff x load");
});

test("Slot width is squared: widening the outlet raises the load fast", () => {
  const a = compute({ slot_width_in: 24, slot_length_ft: 12, bulk_density_pcf: 100, internal_friction_deg: 45, surcharge_initial: 2.5, surcharge_flow: 1, belt_speed_fpm: 60, drive_efficiency: 0.9 });
  const b = compute({ slot_width_in: 48, slot_length_ft: 12, bulk_density_pcf: 100, internal_friction_deg: 45, surcharge_initial: 2.5, surcharge_flow: 1, belt_speed_fpm: 60, drive_efficiency: 0.9 });
  assert.ok(near(b.load_initial_lb / a.load_initial_lb, 4), "double the width, quadruple the load");
});

test("Guards: non-positive geometry, out-of-range friction", () => {
  assert.ok(compute({ slot_width_in: 0, slot_length_ft: 12, bulk_density_pcf: 100, internal_friction_deg: 45, surcharge_initial: 2.5, surcharge_flow: 1, belt_speed_fpm: 60 }).error, "slot width positive");
  assert.ok(compute({ slot_width_in: 36, slot_length_ft: 12, bulk_density_pcf: 100, internal_friction_deg: 90, surcharge_initial: 2.5, surcharge_flow: 1, belt_speed_fpm: 60 }).error, "friction below 90 deg");
});
