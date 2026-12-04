// Random-search track spacing and POD: value-pin (calc-rescue.js).
//
// computeSearchTrackSpacing: coverage C = sweep width / track spacing; single-pass POD =
//   1 - e^-C (the exponential random-search model); spacing for a target POD =
//   W / (-ln(1 - POD)). Authored from the random-search detection model (NSS / Koopman),
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSearchTrackSpacing as compute } from "../../calc-rescue.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 m sweep width, 50 m track spacing -> C 2, POD 0.865", () => {
  const r = compute({ sweep_width_m: 100, track_spacing_m: 50 });
  assert.ok(near(r.coverage, 100 / 50), "C = W/S = 2");
  assert.ok(near(r.pod, 1 - Math.exp(-2)), "POD = 1 - e^-2 ~ 0.8647");
});

test("solving the spacing for a target 80% POD", () => {
  const r = compute({ sweep_width_m: 100, target_pod: 0.80 });
  assert.ok(near(r.spacing_for_pod_m, 100 / (-Math.log(1 - 0.80))), "W/(-ln 0.2) ~ 62.13 m");
});

test("a target POD outside 0-1 is rejected", () => {
  const r = compute({ sweep_width_m: 100, target_pod: 1.2 });
  assert.ok(r.error, "POD must be 0 to 1");
});
