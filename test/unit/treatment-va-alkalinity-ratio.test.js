// Volatile-acids / alkalinity ratio (anaerobic digester health): value-pin (calc-treatment.js).
//
// computeVaAlkalinityRatio: ratio = volatile acids / alkalinity (both mg/L as CaCO3); below 0.1 stable,
//   0.1-0.25 acceptable, 0.25-0.4 corrective action, above 0.4 souring; buffer margin = alkalinity -
//   volatile acids. Only the generic sweeps drove it. The ratio, the health bands, and the buffer
//   margin are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVaAlkalinityRatio } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("VA 30, alkalinity 500 -> ratio 0.06, stable, buffer 470", () => {
  const r = computeVaAlkalinityRatio({ volatile_acids_mgl: 30, alkalinity_mgl: 500 });
  assert.ok(near(r.ratio, 30 / 500), "ratio = VA / alkalinity");
  assert.equal(r.ratio, 0.06);
  assert.equal(r.band, "stable");
  assert.equal(r.buffer_margin_mgl, 470, "alkalinity - VA");
});

test("The four health bands at 0.2 / 0.4 / 0.6", () => {
  assert.equal(computeVaAlkalinityRatio({ volatile_acids_mgl: 100, alkalinity_mgl: 500 }).band, "acceptable");
  assert.equal(computeVaAlkalinityRatio({ volatile_acids_mgl: 200, alkalinity_mgl: 500 }).band, "corrective action");
  assert.equal(computeVaAlkalinityRatio({ volatile_acids_mgl: 300, alkalinity_mgl: 500 }).band, "souring");
});

test("Guards: non-positive alkalinity and negative volatile acids refused", () => {
  assert.ok(computeVaAlkalinityRatio({ volatile_acids_mgl: 30, alkalinity_mgl: 0 }).error, "zero alkalinity refused");
  assert.ok(computeVaAlkalinityRatio({ volatile_acids_mgl: -1, alkalinity_mgl: 500 }).error, "negative VA refused");
});
