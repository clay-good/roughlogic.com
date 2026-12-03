// Pump specific speed Ns (US customary form): value-pin (calc-hvac.js).
//
// computePumpSpecificSpeed: Ns = N x sqrt(Q) / H^(3/4) (N rpm, Q gpm at BEP, H ft per stage); the
//   impeller family is radial below ~2,000, mixed flow ~2,000-4,500, axial above ~4,500. Only the
//   generic sweeps drove it. The Ns formula and the band thresholds are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePumpSpecificSpeed } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1750 rpm, 1000 gpm, 100 ft/stage -> Ns 1750, radial", () => {
  const r = computePumpSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, h_ft: 100 });
  assert.ok(near(r.ns, 1750 * Math.sqrt(1000) / Math.pow(100, 0.75)), "Ns = N sqrt(Q) / H^0.75");
  assert.ok(near(r.ns, 1750));
  assert.match(r.impeller, /radial/, "Ns < 2000 is a radial impeller");
});

test("The band thresholds: radial < 2000 <= mixed flow <= 4500 < axial", () => {
  const radial = computePumpSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, h_ft: 100 }); // 1750
  const mixed = computePumpSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, h_ft: 40 });   // ~3478
  const axial = computePumpSpecificSpeed({ n_rpm: 1750, q_gpm: 10000, h_ft: 20 });  // ~18504
  assert.ok(mixed.ns > 2000 && mixed.ns <= 4500, "the mixed example lands in band");
  assert.match(mixed.impeller, /mixed flow/);
  assert.ok(axial.ns > 4500);
  assert.match(axial.impeller, /axial/);
  assert.match(radial.impeller, /radial/);
});

test("The H^(3/4) denominator makes a low-head duty jump families: half the head, higher Ns", () => {
  const high = computePumpSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, h_ft: 100 });
  const low = computePumpSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, h_ft: 50 });
  assert.ok(near(low.ns / high.ns, Math.pow(100 / 50, 0.75)), "Ns scales as (H ratio)^0.75");
});

test("Guards: non-positive speed, flow, head", () => {
  assert.ok(computePumpSpecificSpeed({ n_rpm: 0, q_gpm: 1000, h_ft: 100 }).error, "zero rpm refused");
  assert.ok(computePumpSpecificSpeed({ n_rpm: 1750, q_gpm: 0, h_ft: 100 }).error, "zero flow refused");
  assert.ok(computePumpSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, h_ft: 0 }).error, "zero head refused");
});
