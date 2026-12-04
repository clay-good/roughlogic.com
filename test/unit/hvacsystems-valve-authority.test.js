// Control-valve authority: value-pin (calc-hvacsystems.js).
//
// computeValveAuthority: beta = valve open drop / (valve drop + controlled-circuit drop). Only the generic
//   sweeps drove it. Values authored from the valve-authority definition, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeValveAuthority as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 psi valve in series with a 3 psi coil -> beta 0.625 (good)", () => {
  const r = compute({ valve_pressure_drop_psi: 5, controlled_circuit_drop_psi: 3 });
  assert.ok(near(r.valve_authority, 5 / (5 + 3)), "valve drop / total variable-branch drop");
  assert.ok(r.verdict.startsWith("good"), ">= 0.5 is good");
});

test("An oversized valve dropping little pressure has poor authority", () => {
  const r = compute({ valve_pressure_drop_psi: 1, controlled_circuit_drop_psi: 9 });
  assert.ok(near(r.valve_authority, 0.1), "1/(1+9)");
  assert.ok(r.verdict.startsWith("poor"), "< 0.25 is poor");
});

test("Guards: non-positive valve drop, negative circuit drop", () => {
  assert.ok(compute({ valve_pressure_drop_psi: 0, controlled_circuit_drop_psi: 3 }).error, "zero valve drop");
  assert.ok(compute({ valve_pressure_drop_psi: 5, controlled_circuit_drop_psi: -1 }).error, "negative circuit drop");
});
