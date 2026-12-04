import test from "node:test";
import assert from "node:assert/strict";
import { computeMoistureDryGoal as compute } from "../../calc-demo.js";

// Expected values authored from the IICRC S500 drying-goal rule: the dry standard
// is the unaffected reference reading, and the affected material is dry when its
// reading is within the acceptable delta of the reference. delta = affected -
// reference; points to go = max(0, delta - allowance).
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("affected within the allowance is at the dry standard", () => {
  const r = compute({ reference_reading: 12, affected_reading: 15, acceptable_delta: 4 });
  assert.equal(r.delta, 3); // 15 - 12
  assert.equal(r.at_dry_standard, true); // 3 <= 4
  assert.equal(r.points_to_go, 0);
  assert.match(r.verdict, /at dry standard/);
});

test("affected beyond the allowance still needs drying", () => {
  const r = compute({ reference_reading: 12, affected_reading: 20, acceptable_delta: 4 });
  assert.equal(r.delta, 8); // 20 - 12
  assert.equal(r.at_dry_standard, false); // 8 > 4
  assert.equal(r.points_to_go, 8 - 4); // 4 points to go
  assert.match(r.verdict, /continue drying/);
});

test("a negative meter reading is rejected", () => {
  const r = compute({ reference_reading: 12, affected_reading: -35, acceptable_delta: 4 });
  assert.ok(r.error); // no meter reads below zero; must not clear the dry standard
});
