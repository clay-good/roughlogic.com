// Required plastic section modulus (inverse of AISC F2): value-pin (calc-steel.js).
//
// computeRequiredSectionModulus is the design inverse of the compact-beam
// flexural check: LRFD Zx >= 12*Mu/(0.90*Fy); ASD Zx >= 12*1.67*Ma/Fy (the 12
// converts kip-ft to kip-in). Only the generic bounds sweeps drove it; no test
// pinned the values. They are the inverted AISC Chapter F relations, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRequiredSectionModulus, computeSteelBeamFlexure } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("LRFD Zx = 12*Mu/(0.90*Fy); ASD Zx = 12*1.67*Ma/Fy; ASD demands more", () => {
  const lrfd = computeRequiredSectionModulus({ fy: 50, moment_kipft: 200, method: "lrfd" });
  assert.ok(near(lrfd.zx_req, (12 * 200) / (0.90 * 50)), "LRFD formula");
  assert.ok(Math.abs(lrfd.zx_req - 53.333) < 1e-3, `~53.33 in^3, got ${lrfd.zx_req}`);
  const asd = computeRequiredSectionModulus({ fy: 50, moment_kipft: 200, method: "asd" });
  assert.ok(near(asd.zx_req, (12 * 1.67 * 200) / 50), "ASD formula");
  assert.ok(Math.abs(asd.zx_req - 80.16) < 1e-3, `~80.16 in^3, got ${asd.zx_req}`);
  assert.ok(asd.zx_req > lrfd.zx_req, "ASD is more conservative");
});

test("The LRFD required Zx round-trips: feeding it back gives phi*Mn = the demand", () => {
  const zx = computeRequiredSectionModulus({ fy: 50, moment_kipft: 200, method: "lrfd" }).zx_req;
  const fwd = computeSteelBeamFlexure({ fy: 50, zx, mu: 0 });
  assert.ok(Math.abs(fwd.phi_mn - 200) < 1e-6, `phi Mn back to 200 kip-ft, got ${fwd.phi_mn}`);
});

test("Required Zx is linear in the moment and inverse in Fy", () => {
  const b = computeRequiredSectionModulus({ fy: 50, moment_kipft: 200, method: "lrfd" });
  assert.ok(near(computeRequiredSectionModulus({ fy: 50, moment_kipft: 400, method: "lrfd" }).zx_req, 2 * b.zx_req), "2x moment -> 2x Zx");
  assert.ok(near(computeRequiredSectionModulus({ fy: 36, moment_kipft: 200, method: "lrfd" }).zx_req, b.zx_req * 50 / 36), "Zx scales as 1/Fy");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRequiredSectionModulus({ fy: 0, moment_kipft: 200, method: "lrfd" }).error, "Fy <= 0");
  assert.ok(computeRequiredSectionModulus({ fy: 50, moment_kipft: 0, method: "lrfd" }).error, "moment <= 0");
  assert.ok(computeRequiredSectionModulus({ fy: 50, moment_kipft: 200, method: "strength" }).error, "bad method");
});
