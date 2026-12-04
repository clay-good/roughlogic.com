// AISC App. 8.2.2 sidesway (P-Delta) B2 amplifier: value-pin (calc-steel.js).
//
// computeSteelB2Amplifier: B2 = 1 / (1 - alpha Pstory / Pe,story) >= 1, Pe,story = RM H L / dH,
//   RM = 1 - 0.15 (Pmf/Pstory), alpha = 1.0 LRFD / 1.6 ASD. Only the generic sweeps drove it. The amplifier
//   is authored here from AISC 360, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelB2Amplifier as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Pstory 2000 (Pmf 1200), H 100 kip, 14 ft, 0.5 in drift, LRFD -> RM 0.91, Pe,story 30576, B2 1.070", () => {
  const r = compute({ pstory_kip: 2000, pmf_kip: 1200, h_kip: 100, l_ft: 14, drift_in: 0.5, method: "LRFD" });
  assert.ok(near(r.rm, 1 - 0.15 * (1200 / 2000)), "RM = 1 - 0.15 Pmf/Pstory = 0.91");
  assert.ok(near(r.pe_story_kip, 0.91 * 100 * (14 * 12) / 0.5), "RM H L / dH = 30,576 kip");
  assert.ok(near(r.b2, 1 / (1 - 1 * 2000 / 30576)), "1/(1 - alpha Pstory/Pe,story)");
  assert.ok(near(r.b2, 1.0700, 0.0001), "1.07x");
});

test("Doubling the drift halves Pe,story and raises B2", () => {
  const stiff = compute({ pstory_kip: 2000, pmf_kip: 1200, h_kip: 100, l_ft: 14, drift_in: 0.5 }).b2;
  const soft = compute({ pstory_kip: 2000, pmf_kip: 1200, h_kip: 100, l_ft: 14, drift_in: 1.0 }).b2;
  assert.ok(soft > stiff, "a more flexible story amplifies more");
});

test("A braced frame (Pmf = 0) has RM = 1.0", () => {
  const r = compute({ pstory_kip: 2000, pmf_kip: 0, h_kip: 100, l_ft: 14, drift_in: 0.5 });
  assert.ok(near(r.rm, 1.0), "no moment-frame load -> RM = 1");
});

test("Guards: alpha Pstory reaching Pe,story (unstable), Pmf over Pstory", () => {
  assert.ok(compute({ pstory_kip: 2000, pmf_kip: 1200, h_kip: 1, l_ft: 14, drift_in: 5 }).error, "story reaches sidesway buckling");
  assert.ok(compute({ pstory_kip: 2000, pmf_kip: 3000, h_kip: 100, l_ft: 14, drift_in: 0.5 }).error, "Pmf > Pstory refused");
});
