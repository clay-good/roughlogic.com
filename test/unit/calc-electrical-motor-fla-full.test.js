import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMotorFLA, MOTOR_FLA_TABLE } from "../../calc-electrical.js";

// Read from NEC 2023 Table 430.248 (single-phase) and Table 430.250 (three-phase).
test("spec-v2061: the motor FLC table is the whole of NEC 430.248 / 430.250", () => {
  const fla = (hp, voltage, phase) => computeMotorFLA({ hp, voltage, phase }).fla_A;
  assert.equal(fla(0.75, 230, "single"), 6.9);
  assert.equal(fla(1 / 3, 115, "single"), undefined); // the dropdown value is 0.3333, not 1/3
  assert.equal(fla(0.3333, 115, "single"), 7.2);
  assert.equal(fla(0.1667, 230, "single"), 2.2);
  assert.equal(fla(2, 115, "single"), 24);
  assert.equal(fla(10, 230, "single"), 50);
  // The 208 V single-phase column (230 V x 1.10, as the table is built).
  assert.equal(fla(0.5, 208, "single"), 5.4);
  assert.equal(fla(5, 208, "single"), 30.8);
  assert.equal(fla(10, 208, "single"), 55);
  // The 200 V columns (230 V x 1.15).
  assert.equal(fla(0.5, 200, "single"), 5.6);
  assert.equal(fla(10, 200, "single"), 57.5);
  assert.equal(fla(40, 200, "three"), 120);
  assert.equal(fla(100, 200, "three"), 285);
  assert.equal(fla(7.5, 208, "three"), 24.2);
  assert.equal(fla(15, 460, "three"), 21);
  assert.equal(fla(100, 460, "three"), 124);
  assert.equal(fla(100, 230, "three"), 248);
  // Single-phase stops at 10 hp, three-phase starts at 1/2 hp.
  assert.match(computeMotorFLA({ hp: 15, voltage: 230, phase: "single" }).error, /not in bundled table/);
  assert.match(computeMotorFLA({ hp: 0.25, voltage: 460, phase: "three" }).error, /not in bundled table/);
  assert.equal(Object.keys(MOTOR_FLA_TABLE).length, 21);
});
