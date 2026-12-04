// AISC App. 8.2.1 beam-column B1 (nonsway) amplifier: value-pin (calc-steel.js).
//
// computeSteelB1Amplifier: B1 = Cm / (1 - alpha Pr / Pe1) >= 1, Pe1 = pi^2 E I / (K1 L)^2 (E = 29,000 ksi),
//   Cm = 0.6 - 0.4 (M1/M2) with no transverse load else 1.0, alpha = 1.0 LRFD / 1.6 ASD. Only the generic
//   sweeps drove it. The amplifier is authored here from AISC 360, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelB1Amplifier as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const E = 29000;

test("W10x49 (I 272), Pr 400 kip, 16 ft braced, transverse load, LRFD -> Pe1 2111.9 kip, B1 1.234", () => {
  const r = compute({ pr_kip: 400, i_in4: 272, lc1_ft: 16, transverse_load: "yes", method: "LRFD" });
  const Lin = 16 * 12;
  const pe1 = Math.PI ** 2 * E * 272 / (Lin * Lin);
  assert.ok(near(r.pe1_kip, pe1), "pi^2 E I / (K1 L)^2");
  assert.ok(near(r.cm, 1.0), "transverse load -> Cm = 1.0");
  assert.ok(near(r.b1, Math.max(1, 1.0 / (1 - 1 * 400 / pe1))), "Cm / (1 - alpha Pr/Pe1)");
  assert.ok(near(r.b1, 1.2337, 0.0001), "1.234x LRFD");
});

test("ASD (alpha 1.6) amplifies more than LRFD for the same member", () => {
  const lrfd = compute({ pr_kip: 400, i_in4: 272, lc1_ft: 16, transverse_load: "yes", method: "LRFD" }).b1;
  const asd = compute({ pr_kip: 400, i_in4: 272, lc1_ft: 16, transverse_load: "yes", method: "ASD" }).b1;
  assert.ok(asd > lrfd, "alpha 1.6 raises B1");
  assert.ok(near(asd, 1.4348, 0.0005), "1.43x on the ASD basis");
});

test("No transverse load uses Cm = 0.6 - 0.4 M1/M2 (single curvature raises Cm)", () => {
  const r = compute({ pr_kip: 400, i_in4: 272, lc1_ft: 16, transverse_load: "no", m1_m2: -1, method: "LRFD" });
  assert.ok(near(r.cm, 0.6 - 0.4 * -1), "Cm = 1.0 at M1/M2 = -1");
});

test("Guards: alpha Pr reaching Pe1 (unstable), M1/M2 out of range", () => {
  assert.ok(compute({ pr_kip: 5000, i_in4: 272, lc1_ft: 16, transverse_load: "yes" }).error, "Pr >= Pe1 refused");
  assert.ok(compute({ pr_kip: 400, i_in4: 272, lc1_ft: 16, transverse_load: "no", m1_m2: 2 }).error, "M1/M2 > 1 refused");
});
