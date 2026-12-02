// AISC alignment-chart effective-length factor K: value-pin (calc-steel.js).
//
// computeSteelEffectiveLengthK gives the AISC effective-length factor K from the
// joint stiffness ratios GA, GB via the Dumonteil closed-form fits:
// sway K = sqrt((1.6 GA GB + 4(GA+GB) + 7.5)/(GA+GB+7.5)); braced
// K = (3 GA GB + 1.4(GA+GB) + 0.64)/(3 GA GB + 2(GA+GB) + 1.28). Only the generic
// bounds sweeps drove it; no test pinned the values. They are the Dumonteil
// equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelEffectiveLengthK } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const swayK = (ga, gb) => Math.sqrt((1.6 * ga * gb + 4 * (ga + gb) + 7.5) / (ga + gb + 7.5));
const bracedK = (ga, gb) => (3 * ga * gb + 1.4 * (ga + gb) + 0.64) / (3 * ga * gb + 2 * (ga + gb) + 1.28);

test("Sway frame: Dumonteil fit, K > 1", () => {
  const r = computeSteelEffectiveLengthK({ ga: 1.0, gb: 2.0, frame: "sway" });
  assert.ok(near(r.k_factor, swayK(1.0, 2.0)), "sway fit");
  assert.ok(Math.abs(r.k_factor - 1.4703) < 1e-4, `~1.470, got ${r.k_factor}`);
  assert.ok(r.k_factor > 1, "a sway column buckles at K > 1");
});

test("Braced frame: Dumonteil fit, K < 1", () => {
  const r = computeSteelEffectiveLengthK({ ga: 1.0, gb: 2.0, frame: "braced" });
  assert.ok(near(r.k_factor, bracedK(1.0, 2.0)), "braced fit");
  assert.ok(Math.abs(r.k_factor - 0.8163) < 1e-4, `~0.816, got ${r.k_factor}`);
  assert.ok(r.k_factor < 1, "a braced column buckles at K < 1");
});

test("A sway frame gives a larger K than a braced frame for the same joints", () => {
  const sway = computeSteelEffectiveLengthK({ ga: 1.0, gb: 2.0, frame: "sway" }).k_factor;
  const braced = computeSteelEffectiveLengthK({ ga: 1.0, gb: 2.0, frame: "braced" }).k_factor;
  assert.ok(sway > braced, "sway nearly doubles the effective length");
});

test("Stiffer joints (lower G) shorten the effective length", () => {
  const stiff = computeSteelEffectiveLengthK({ ga: 1.0, gb: 1.0, frame: "braced" }).k_factor;
  const soft = computeSteelEffectiveLengthK({ ga: 10, gb: 10, frame: "braced" }).k_factor;
  assert.ok(stiff < soft, "lower G -> lower K");
  assert.ok(near(stiff, bracedK(1, 1)), "fixed-ish braced value");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelEffectiveLengthK({ ga: 0, gb: 2, frame: "sway" }).error, "GA <= 0");
  assert.ok(computeSteelEffectiveLengthK({ ga: 1, gb: 0, frame: "sway" }).error, "GB <= 0");
  assert.ok(computeSteelEffectiveLengthK({ ga: 1, gb: 2, frame: "cantilever" }).error, "bad frame");
});
