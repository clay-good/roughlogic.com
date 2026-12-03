// Belt conveyor effective tension and drive power (CEMA): value-pin (calc-shop.js).
//
// computeBeltConveyorTensionPower is the simplified CEMA effective-tension form:
//   material load Wm = tph x 2000 / (speed_fpm x 60)
//   Te = f x L x (2 Wb + Wm + Wrot) + H x Wm   (belt counted on BOTH sides)
//   belt hp = Te x speed / 33,000 ; motor hp = belt hp / drive efficiency
// Only the generic sweeps drove it. The CEMA relation, the doubled belt weight, and the
// 33,000 ft-lb/min per horsepower are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBeltConveyorTensionPower } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 tph, 300 fpm, 100 ft up 20 ft -> 22.2 plf, Te 532.9 lb, 4.84 belt hp, lift dominates", () => {
  const r = computeBeltConveyorTensionPower({ tons_per_hour: 200, belt_speed_fpm: 300, length_ft: 100, lift_ft: 20, belt_weight_plf: 5, idler_weight_plf: 8, friction_factor: 0.022, drive_efficiency: 0.85 });
  assert.ok(near(r.material_load_plf, 200 * 2000 / (300 * 60)), "Wm = tph 2000 / (speed 60)");
  assert.ok(near(r.material_load_plf, 22.22222222222222));
  assert.ok(near(r.friction_term_lb, 0.022 * 100 * (2 * 5 + r.material_load_plf + 8)), "f L (2 Wb + Wm + Wrot)");
  assert.ok(near(r.friction_term_lb, 88.48888888888888));
  assert.ok(near(r.lift_term_lb, 20 * r.material_load_plf), "H x Wm");
  assert.ok(near(r.lift_term_lb, 444.44444444444446));
  assert.ok(near(r.effective_tension_lb, r.friction_term_lb + r.lift_term_lb));
  assert.ok(near(r.effective_tension_lb, 532.9333333333333));
  assert.ok(near(r.belt_hp, r.effective_tension_lb * 300 / 33000), "belt hp = Te speed / 33000");
  assert.ok(near(r.belt_hp, 4.844848484848485));
  assert.ok(near(r.motor_hp, r.belt_hp / 0.85), "motor = belt hp / efficiency");
  assert.ok(near(r.motor_hp, 5.699821746880571));
  assert.equal(r.dominant, "lift", "on a short steep run the lift term is five times the friction term");
});

test("The belt counts on both sides: doubling belt weight moves it by 2 Wb, not Wb", () => {
  const base = computeBeltConveyorTensionPower({ tons_per_hour: 200, belt_speed_fpm: 300, length_ft: 100, lift_ft: 0, belt_weight_plf: 5, idler_weight_plf: 8 });
  const heavy = computeBeltConveyorTensionPower({ tons_per_hour: 200, belt_speed_fpm: 300, length_ft: 100, lift_ft: 0, belt_weight_plf: 10, idler_weight_plf: 8 });
  // friction = f L (2 Wb + Wm + Wrot); +5 plf belt -> +2*5 in the bracket -> +0.022*100*10 lb.
  assert.ok(near(heavy.friction_term_lb - base.friction_term_lb, 0.022 * 100 * (2 * 5)), "+5 plf belt adds 2x5 to the bracket");
});

test("Reverse the geometry to a long flat run and friction becomes everything", () => {
  const r = computeBeltConveyorTensionPower({ tons_per_hour: 200, belt_speed_fpm: 300, length_ft: 500, lift_ft: 0, belt_weight_plf: 5, idler_weight_plf: 8 });
  assert.equal(r.lift_term_lb, 0, "flat run has no lift term");
  assert.ok(near(r.friction_term_lb, 0.022 * 500 * (2 * 5 + 200 * 2000 / (300 * 60) + 8)));
  assert.ok(near(r.friction_term_lb, 442.44444444444446), "442 lb of friction, all of Te");
  assert.equal(r.dominant, "friction");
});

test("Guards: lift above length, non-positive capacity/speed/length, and efficiency out of range", () => {
  assert.ok(computeBeltConveyorTensionPower({ tons_per_hour: 200, belt_speed_fpm: 300, length_ft: 100, lift_ft: 120, belt_weight_plf: 5 }).error, "lift > length refused");
  assert.ok(computeBeltConveyorTensionPower({ tons_per_hour: 0, belt_speed_fpm: 300, length_ft: 100, belt_weight_plf: 5 }).error, "zero capacity refused");
  assert.ok(computeBeltConveyorTensionPower({ tons_per_hour: 200, belt_speed_fpm: 0, length_ft: 100, belt_weight_plf: 5 }).error, "zero speed refused");
  assert.ok(computeBeltConveyorTensionPower({ tons_per_hour: 200, belt_speed_fpm: 300, length_ft: 100, belt_weight_plf: 5, drive_efficiency: 1.5 }).error, "efficiency > 1 refused");
});
