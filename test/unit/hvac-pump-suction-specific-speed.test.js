// Pump suction specific speed Nss (US customary form): value-pin (calc-hvac.js).
//
// computePumpSuctionSpecificSpeed: Nss = N x sqrt(Q) / NPSHr^(3/4) (N rpm, Q gpm at BEP, NPSHr ft);
//   the Hydraulic Institute guideline caps Nss near 8,500, with ~11,000 a reliability concern. Only
//   the generic sweeps drove it. The Nss formula and the band thresholds are authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePumpSuctionSpecificSpeed } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1750 rpm, 1000 gpm, 15 ft NPSHr -> Nss ~7261, within the 8,500 guideline", () => {
  const r = computePumpSuctionSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, npshr_ft: 15 });
  assert.ok(near(r.nss, 1750 * Math.sqrt(1000) / Math.pow(15, 0.75)), "Nss = N sqrt(Q) / NPSHr^0.75");
  assert.ok(near(r.nss, 7260.551401698914));
  assert.match(r.band, /within the traditional Hydraulic Institute 8,500/, "under 8,500 is in guideline");
});

test("The bands: under 8,500 in guideline; 8,500-11,000 manage; above ~11,000 a reliability concern", () => {
  const high = computePumpSuctionSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, npshr_ft: 10 }); // ~9841
  assert.ok(high.nss > 8500 && high.nss < 11000);
  assert.match(high.band, /above 8,500/);
  const danger = computePumpSuctionSpecificSpeed({ n_rpm: 3500, q_gpm: 1000, npshr_ft: 10 }); // ~19682
  assert.ok(danger.nss > 11000);
  assert.match(danger.band, /11,000/);
});

test("Lower required NPSH (same duty) drives Nss up by the 3/4 power", () => {
  const a = computePumpSuctionSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, npshr_ft: 15 });
  const b = computePumpSuctionSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, npshr_ft: 10 });
  assert.ok(near(b.nss / a.nss, Math.pow(15 / 10, 0.75)), "Nss scales as (NPSHr ratio)^0.75");
});

test("Guards: non-positive speed, flow, required NPSH", () => {
  assert.ok(computePumpSuctionSpecificSpeed({ n_rpm: 0, q_gpm: 1000, npshr_ft: 15 }).error, "zero rpm refused");
  assert.ok(computePumpSuctionSpecificSpeed({ n_rpm: 1750, q_gpm: 0, npshr_ft: 15 }).error, "zero flow refused");
  assert.ok(computePumpSuctionSpecificSpeed({ n_rpm: 1750, q_gpm: 1000, npshr_ft: 0 }).error, "zero NPSHr refused");
});
