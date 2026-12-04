// Motor running-overload sizing (NEC 430.32): value-pin (calc-motor.js).
//
// computeMotorOverloadSizing: 125% of nameplate FLA for a marked SF >= 1.15 or rise <= 40 C, else 115%;
//   430.32(C) ceiling 140%/130%. Only the generic sweeps drove it. Values authored from NEC 430.32, not
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorOverloadSizing as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("26 A FLA, SF 1.15, rise 40 C -> higher class 125%", () => {
  const r = compute({ fla_A: 26, sf: 1.15, rise_C: 40 });
  assert.equal(r.hi_class, true, "SF 1.15 qualifies for the higher class");
  assert.ok(near(r.mult, 1.25), "125% base");
  assert.ok(near(r.ol_A, 26 * 1.25), "32.5 A setting");
  assert.ok(near(r.ol_max_A, 26 * 1.40), "36.4 A at the 430.32(C) 140% ceiling");
});

test("Unmarked SF and rise fall to the 115% lower class", () => {
  const r = compute({ fla_A: 26, sf: 0, rise_C: 0 });
  assert.equal(r.hi_class, false, "unmarked -> lower class");
  assert.ok(near(r.mult, 1.15), "115% base");
});

test("Guards: non-positive FLA, bad protection", () => {
  assert.ok(compute({ fla_A: 0, sf: 1.15 }).error, "FLA positive");
  assert.ok(compute({ fla_A: 26, protection: "nope" }).error, "known protection");
});
