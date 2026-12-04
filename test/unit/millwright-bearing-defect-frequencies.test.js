// Rolling-element bearing defect frequencies: value-pin (calc-millwright.js).
//
// computeBearingDefectFrequencies: FTF = (fr/2)(1 - r), BPFO = (n/2)(1 - r)fr, BPFI = (n/2)(1 + r)fr,
//   BSF = (D/2d)(1 - r^2)fr, with r = (d/D)cos(a); FTF * n = BPFO exactly. Only the generic sweeps drove
//   it. Values authored from the standard bearing-defect relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBearingDefectFrequencies as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6311 bearing: 9 balls, d 0.5906, D 2.8346, deep-groove at 1780 rpm", () => {
  const r = compute({ rpm: 1780, ball_count: 9, ball_diameter_in: 0.5906, pitch_diameter_in: 2.8346, contact_angle_deg: 0 });
  const fr = 1780 / 60;
  const ratio = (0.5906 / 2.8346) * Math.cos(0);
  assert.ok(near(r.shaft_hz, fr), "shaft 29.667 Hz");
  assert.ok(near(r.diameter_ratio, ratio), "(d/D)cos a");
  assert.ok(near(r.bpfo_hz, (9 / 2) * (1 - ratio) * fr), "BPFO 105.68 Hz");
  assert.ok(near(r.bpfi_hz, (9 / 2) * (1 + ratio) * fr), "BPFI 161.32 Hz");
  assert.ok(near(r.bsf_hz, (2.8346 / (2 * 0.5906)) * (1 - ratio * ratio) * fr), "BSF 68.10 Hz");
  assert.ok(near(r.ftf_hz, (fr / 2) * (1 - ratio)), "cage FTF 11.74 Hz");
});

test("Cage frequency times the ball count equals BPFO exactly", () => {
  const r = compute({ rpm: 1780, ball_count: 9, ball_diameter_in: 0.5906, pitch_diameter_in: 2.8346, contact_angle_deg: 0 });
  assert.ok(near(r.cage_identity_hz, r.bpfo_hz), "FTF * n = BPFO is the arithmetic check");
  assert.ok(near(r.ftf_hz * 9, r.bpfo_hz));
});

test("BPFI exceeds BPFO: the inner race is struck at a higher rate", () => {
  const r = compute({ rpm: 1780, ball_count: 9, ball_diameter_in: 0.5906, pitch_diameter_in: 2.8346, contact_angle_deg: 0 });
  assert.ok(r.bpfi_hz > r.bpfo_hz);
});

test("Guards: pitch must exceed ball, contact angle under 90", () => {
  assert.ok(compute({ rpm: 1780, ball_count: 9, ball_diameter_in: 3, pitch_diameter_in: 2.8346 }).error, "pitch must exceed ball");
  assert.ok(compute({ rpm: 1780, ball_count: 9, ball_diameter_in: 0.5906, pitch_diameter_in: 2.8346, contact_angle_deg: 90 }).error, "angle under 90");
});
