// spec-v2045 boat-persons-capacity reference: 33 CFR 183.41(a)(1) and (b) as
// read on eCFR 2026-12-08, worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeBoatPersonsCapacity } from "../../calc-mechanic.js";

test("183.41: 1,100 lb plate, 250 lb motor, 50 lb battery -> 800 lb, (832 / 141 = 5.90) 6 persons", () => {
  const r = computeBoatPersonsCapacity({ max_weight_capacity_lb: 1100, motor_weight_lb: 250, battery_weight_lb: 50, fuel_tank_lb: 0 });
  assert.equal(r.persons_capacity_lb, 800);
  assert.equal(r.persons, 6);
});

test("183.41(b): exactly one-half rounds up, just under rounds down", () => {
  // (lb + 32) / 141 = 5.5 at lb = 743.5; 5.4929 at lb = 742.5.
  assert.equal(computeBoatPersonsCapacity({ max_weight_capacity_lb: 743.5, motor_weight_lb: 0, battery_weight_lb: 0, fuel_tank_lb: 0 }).persons, 6);
  assert.equal(computeBoatPersonsCapacity({ max_weight_capacity_lb: 742.5, motor_weight_lb: 0, battery_weight_lb: 0, fuel_tank_lb: 0 }).persons, 5);
});

test("183.41(a)(1): a full portable tank comes off the persons weight", () => {
  const r = computeBoatPersonsCapacity({ max_weight_capacity_lb: 600, motor_weight_lb: 100, battery_weight_lb: 0, fuel_tank_lb: 40 });
  assert.equal(r.persons_capacity_lb, 460);
  assert.equal(r.persons, 3); // 492 / 141 = 3.49
});
