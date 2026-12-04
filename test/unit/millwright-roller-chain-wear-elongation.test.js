// Roller-chain wear elongation: value-pin (calc-millwright.js).
//
// computeRollerChainWearElongation: nominal = pitch * pitches, elongation% = (measured - nominal)/nominal,
//   allowable = nominal*(1 + limit/100); above 67 teeth the limit falls to 200/N %. Only the generic
//   sweeps drove it. Values authored from the chain wear-elongation check, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRollerChainWearElongation as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("#50 chain, 0.625 in pitch, 7.66 in over 12 pitches -> 2.13%", () => {
  const r = compute({ chain_pitch_in: 0.625, pitches_measured: 12, measured_length_in: 7.66, elongation_limit_pct: 1.5, sprocket_teeth: 19 });
  assert.ok(near(r.nominal_length_in, 0.625 * 12), "nominal 7.5 in");
  assert.ok(near(r.elongation_in, 7.66 - 7.5), "0.16 in over the span");
  assert.ok(near(r.elongation_pct, (7.66 - 7.5) / 7.5 * 100), "2.133%");
  assert.ok(near(r.allowable_length_in, 7.5 * 1.015), "allowable at 1.5% limit");
  assert.ok(near(r.per_pitch_wear_in, (7.66 - 7.5) / 12), "one pitch would read 13.3 thousandths");
  assert.equal(r.replace, true, "2.13% past the 1.5% limit");
});

test("Above 67 teeth the limit falls to 200/N percent", () => {
  const r = compute({ chain_pitch_in: 0.625, pitches_measured: 12, measured_length_in: 7.62, elongation_limit_pct: 3, sprocket_teeth: 100 });
  assert.ok(near(r.elongation_limit_pct, 200 / 100), "limit clamped to 2% for a 100-tooth sprocket");
});

test("Guards: non-positive pitch, under-nominal measurement", () => {
  assert.ok(compute({ chain_pitch_in: 0, pitches_measured: 12, measured_length_in: 7.66 }).error, "zero pitch");
  assert.ok(compute({ chain_pitch_in: 0.625, pitches_measured: 12, measured_length_in: 5 }).error, "far below nominal");
});
