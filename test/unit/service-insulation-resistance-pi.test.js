// Insulation-resistance PI / DAR (IEEE 43): value-pin (calc-service.js).
//
// computeInsulationResistancePi: DAR = IR(60s)/IR(30s); PI = IR(10min)/IR(1min). IEEE 43 verdict bands
//   (PI <1 dangerous, 1-2 questionable, 2-4 good, >=4 excellent; DAR <1.25 questionable, >=1.4 good).
//   Authored from IEEE 43, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeInsulationResistancePi as compute } from "../../calc-service.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("800 -> 1040 -> 4160 Mohm gives DAR 1.30 and PI 4.0", () => {
  const r = compute({ ir_30s_mohm: 800, ir_1min_mohm: 1040, ir_10min_mohm: 4160 });
  assert.ok(near(r.dar, 1.3), "1040/800");
  assert.ok(near(r.polarization_index, 4), "4160/1040");
  assert.equal(r.pi_verdict, "excellent", "PI >= 4");
  assert.equal(r.dar_verdict, "acceptable", "DAR 1.3 in [1.25, 1.4)");
});

test("Guards: nonpositive readings", () => {
  assert.ok(compute({ ir_30s_mohm: 0, ir_1min_mohm: 1040, ir_10min_mohm: 4160 }).error, "30s > 0");
  assert.ok(compute({ ir_30s_mohm: 800, ir_1min_mohm: 0, ir_10min_mohm: 4160 }).error, "1min > 0");
});
