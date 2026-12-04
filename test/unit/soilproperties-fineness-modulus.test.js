// Fineness modulus: value-pin (calc-soilproperties.js).
//
// computeFinenessModulus: FM = (sum of cumulative percent retained on #4, #8, #16, #30, #50,
//   #100) / 100 (ASTM C136 / C125). ASTM C33 concrete-sand band is 2.3-3.1. Authored from the
//   C136 definition, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFinenessModulus as compute } from "../../calc-soilproperties.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("cumulative retained 2/11/32/57/79/91 -> FM 2.72", () => {
  const r = compute({ r4: 2, r8: 11, r16: 32, r30: 57, r50: 79, r100: 91 });
  assert.ok(near(r.fm, (2 + 11 + 32 + 57 + 79 + 91) / 100), "sum/100 = 2.72");
  assert.match(r.band, /within the ASTM C33/, "2.72 is in the 2.3-3.1 band");
});

test("a coarse sand reads above the band", () => {
  const r = compute({ r4: 10, r8: 40, r16: 70, r30: 90, r50: 98, r100: 100 });
  assert.ok(near(r.fm, (10 + 40 + 70 + 90 + 98 + 100) / 100), "FM = 4.08");
  assert.match(r.band, /coarse sand/, "above 3.1");
});

test("cumulative retained that decreases down the stack is rejected", () => {
  const r = compute({ r4: 50, r8: 40, r16: 60, r30: 70, r50: 80, r100: 90 });
  assert.ok(r.error, "percent retained must not decrease from coarse to fine");
});
