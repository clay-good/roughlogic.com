import test from "node:test";
import assert from "node:assert/strict";
import { computeTrainResistanceDavis as compute } from "../../calc-rail.js";

// Expected values authored from the published Davis-family rolling-resistance
// formulas (lb per ton on level tangent track, steady speed). w = tons per axle,
// n = axles per car, V = mph, K = air coefficient.
//   Modified Davis (1970):  R = 0.6 + 20/w + 0.01 V + K V^2/(w n)
//   AAR RP-548 (4-axle):    R = 1.3 + 72.5/(w n) + 0.015 V + 0.055 V^2/(w n)
//   Davis (1926) freight:   R = 1.3 + 29/w + 0.045 V + 0.0005 (110) V^2/(w n)
// Grade resistance is 20 lb per ton per percent.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 100-ton four-axle car at 60 mph, conventional K=0.07", () => {
  const W = 100, n = 4, V = 60, K = 0.07;
  const w = W / n; // 25 tons per axle
  const vv = V * V / W; // V^2/(w n) = 36
  const R = 0.6 + 20 / w + 0.01 * V + K * vv;
  const r = compute({ car_weight_tons: 100, axles_per_car: 4, speed_mph: 60, air_coefficient: 0.07, cars: 50 });
  assert.equal(r.axle_load_tons, 25);
  assert.ok(near(r.axle_term_lb_per_ton, 20 / w)); // 0.8
  assert.ok(near(r.speed_term_lb_per_ton, 0.01 * V)); // 0.6
  assert.ok(near(r.air_term_lb_per_ton, K * vv)); // 2.52
  assert.ok(near(r.resistance_lb_per_ton, R)); // 4.52
  assert.ok(near(r.resistance_lb_per_ton, 4.52));
  // Pounds for the car and the 50-car train, and the drawbar horsepower.
  assert.ok(near(r.car_resistance_lb, R * 100)); // 452 lb
  assert.ok(near(r.train_resistance_lb, R * 100 * 50)); // 22,600 lb
  assert.ok(near(r.power_hp, R * 100 * 50 * V / 375)); // 3616 hp
  // Equivalent grade: 4.52 / 20 lb-per-ton-per-percent.
  assert.ok(near(r.equivalent_grade_pct, R / 20)); // 0.226%
});

test("the RP-548 and 1926 forms are reported beside the modified form", () => {
  const W = 100, n = 4, V = 60;
  const w = W / n, vv = V * V / W;
  const r = compute({ car_weight_tons: 100, axles_per_car: 4, speed_mph: 60, air_coefficient: 0.07, cars: 50 });
  assert.ok(near(r.rp548_lb_per_ton, 1.3 + (72.5 / 4) / w + 0.015 * V + 0.055 * vv)); // 4.905
  assert.ok(near(r.davis_1926_lb_per_ton, 1.3 + 29 / w + 0.045 * V + 0.0005 * 110 * vv)); // 7.14
  // The 1926 journal-bearing fit runs well above the modern roller-bearing form.
  assert.ok(r.davis_1926_lb_per_ton > r.resistance_lb_per_ton);
});
