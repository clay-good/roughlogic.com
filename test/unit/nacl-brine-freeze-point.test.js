// NaCl brine freeze-point curve: value + eutectic hold (calc-winterops.js).
//
// _NACL_FREEZE_F is the sodium-chloride brine freezing point (degF) by weight
// percent, used to tell an operator how cold a given brine stays liquid. The
// mutation screen (docs/table-mutation-screen.md) found 4 of its 14 numbers held
// by no test. A freeze point stated too low leaves ice on the road.
//
// The expected points are authored from the NaCl-water phase diagram, not copied
// from the code: pure water 32 degF, the curve falling to the eutectic at 23.3 %
// / -6 degF (about -21 degC), then rising on the hydrohalite branch. The table is
// internal, so it is driven through computeBrineBatchSalinity, which returns
// freeze_point_f (linearly interpolated, so a small float tolerance applies).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBrineBatchSalinity } from "../../calc-winterops.js";

const freezeAt = (target_pct) => computeBrineBatchSalinity({ batch_gal: 1000, target_pct }).freeze_point_f;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

// NaCl-water phase diagram, [wt %, freeze degF].
const CURVE = [[5, 26.6], [10, 20.1], [15, 12.2], [20, 1.9], [23.3, -6.0], [26.3, 32.2]];

test("NaCl brine freeze points match the phase diagram", () => {
  for (const [pct, f] of CURVE) {
    near(freezeAt(pct), f, `${pct}% NaCl`);
  }
  // Pure water (approached from just above 0 %) freezes at ~32 degF.
  near(freezeAt(0.01), 32.0 + 0.01 * (26.6 - 32.0) / 5, "near-zero concentration");
});

test("NaCl brine: the curve falls to the 23.3% eutectic, then rises (hydrohalite branch)", () => {
  // Descending limb: more salt depresses the freeze point down to the eutectic.
  const descending = [5, 10, 15, 20, 23.3];
  let prev = Infinity;
  for (const pct of descending) {
    const f = freezeAt(pct);
    assert.ok(f < prev, `${pct}%: freeze point ${f} did not fall below the weaker brine (${prev})`);
    prev = f;
  }
  // The eutectic (23.3%) is the minimum of the curve -- below both neighbors.
  const eutectic = freezeAt(23.3);
  assert.ok(eutectic < freezeAt(20), "eutectic below the 20% point");
  assert.ok(eutectic < freezeAt(26.3), "eutectic below the 26.3% hydrohalite point");
  near(eutectic, -6.0, "eutectic freeze point");
});
