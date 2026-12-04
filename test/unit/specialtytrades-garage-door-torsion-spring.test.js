// Garage door torsion spring: value-pin (calc-specialtytrades.js).
//
// computeGarageDoorTorsionSpring: the torsion-spring balance relation. Required torque = door weight x
//   cable drum radius; lift turns = door height / (2 pi x drum radius); total turns add ~1 to hold the
//   door open; required rate (IPPT) = torque / turns, shared across the springs. Expected values authored
//   from that relation, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGarageDoorTorsionSpring as compute } from "../../calc-specialtytrades.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("150 lb, 84 in tall door on a 2 in drum, pair of springs, +1 turn", () => {
  const r = compute({ door_weight_lb: 150, door_height_in: 84, drum_radius_in: 2, springs: 2, extra_turns: 1 });
  const torque = 150 * 2;
  const perTurn = 2 * Math.PI * 2;
  const lift = 84 / perTurn;
  const turns = lift + 1;
  assert.ok(near(r.required_torque_inlb, torque), "weight x drum radius = 300 in-lb");
  assert.ok(near(r.travel_per_turn_in, perTurn), "2 pi r ~ 12.57 in of cable per turn");
  assert.ok(near(r.lift_turns, lift), "height / circumference ~ 6.68 turns");
  assert.ok(near(r.turns, turns), "~ 7.68 turns including the open-hold turn");
  assert.ok(near(r.required_ippt, torque / turns), "torque / turns ~ 39.0 IPPT");
  assert.ok(near(r.ippt_per_spring, torque / turns / 2), "~ 19.5 IPPT each in a pair");
});

test("a taller door at the same weight needs a LOWER rate (same torque over more turns)", () => {
  const r7 = compute({ door_weight_lb: 150, door_height_in: 84, drum_radius_in: 2, springs: 1, extra_turns: 1 });
  const r8 = compute({ door_weight_lb: 150, door_height_in: 96, drum_radius_in: 2, springs: 1, extra_turns: 1 });
  assert.ok(r8.required_ippt < r7.required_ippt, "the 8 ft door's rate falls below the 7 ft door's");
});

test("a fractional spring count is rejected", () => {
  assert.ok(compute({ door_weight_lb: 150, door_height_in: 84, drum_radius_in: 2, springs: 1.5, extra_turns: 1 }).error);
});
