// Fire-char depth and residual bending section (AWC NDS 16.2.1): value-pin (calc-restoration.js).
//
// computeCharDepthCapacity: char_depth = beta_n (t_hr)^0.813 (nonlinear in time, beta_n ~1.5 in/hr);
//   effective = 1.2 x char_depth + zero_strength_layer (the heat-degraded zone adds 20%);
//   residual width = b - effective x faces_w, residual depth = d - effective x faces_d;
//   section_modulus_ratio = (res_w x res_d^2)/(b x d^2).
// Only the generic sweeps drove it. The t^0.813 char law, the 1.2 zero-strength factor, and the
// b d^2 section modulus are authored here from the NDS, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCharDepthCapacity } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60 min at 1.5 in/hr on a 5.5 x 9.5 beam charred 2 width / 1 depth face", () => {
  const r = computeCharDepthCapacity({ exposure_min: 60, nominal_width_in: 5.5, nominal_depth_in: 9.5, faces_across_width: 2, faces_across_depth: 1, char_rate_in_hr: 1.5 });
  assert.ok(near(r.char_depth_in, 1.5 * Math.pow(60 / 60, 0.813)), "char = rate x (t_hr)^0.813");
  assert.equal(r.char_depth_in, 1.5, "1.5 in at exactly one hour");
  assert.ok(near(r.effective_char_in, 1.2 * 1.5), "effective = 1.2 x char (NDS Table 16.2.1A = 1.8 in at 1 hr)");
  assert.ok(near(r.effective_char_in, 1.8));
  assert.ok(near(r.residual_width_in, 5.5 - 1.8 * 2), "width loses the effective char on 2 faces");
  assert.ok(near(r.residual_width_in, 1.9));
  assert.ok(near(r.residual_depth_in, 9.5 - 1.8 * 1));
  assert.ok(near(r.section_modulus_ratio, (1.9 * 7.7 * 7.7) / (5.5 * 9.5 * 9.5)), "S ratio = res_w res_d^2 / (b d^2)");
  assert.ok(near(r.section_modulus_ratio, 0.22694736842105268));
  assert.equal(r.consumed, false);
});

test("Char is NONLINEAR in time (t^0.813): 30 min is more than half the 60 min char", () => {
  const half = computeCharDepthCapacity({ exposure_min: 30, nominal_width_in: 5.5, nominal_depth_in: 9.5, char_rate_in_hr: 1.5 });
  const full = computeCharDepthCapacity({ exposure_min: 60, nominal_width_in: 5.5, nominal_depth_in: 9.5, char_rate_in_hr: 1.5 });
  assert.ok(near(half.char_depth_in, 1.5 * Math.pow(0.5, 0.813)));
  assert.ok(half.char_depth_in > full.char_depth_in / 2, "the 0.813 exponent makes early charring faster than linear");
});

test("A long enough exposure consumes the section", () => {
  const r = computeCharDepthCapacity({ exposure_min: 180, nominal_width_in: 3.5, nominal_depth_in: 3.5, faces_across_width: 2, faces_across_depth: 2, char_rate_in_hr: 1.5 });
  assert.equal(r.consumed, true, "nothing sound left");
  assert.equal(r.section_modulus_ratio, 0, "no residual capacity");
});

test("Guards: non-positive time, member dimensions, or char rate", () => {
  assert.ok(computeCharDepthCapacity({ exposure_min: 0, nominal_width_in: 5.5, nominal_depth_in: 9.5 }).error, "zero exposure refused");
  assert.ok(computeCharDepthCapacity({ exposure_min: 60, nominal_width_in: 0, nominal_depth_in: 9.5 }).error, "zero width refused");
  assert.ok(computeCharDepthCapacity({ exposure_min: 60, nominal_width_in: 5.5, nominal_depth_in: 9.5, char_rate_in_hr: 0 }).error, "zero char rate refused");
});
