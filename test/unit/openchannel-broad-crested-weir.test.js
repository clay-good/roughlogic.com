// Broad-crested (critical-flow) weir discharge: value-pin (calc-openchannel.js).
//
// computeBroadCrestedWeir is the free-flow critical-depth rating
// Q = Cd*(2/3)^1.5*sqrt(g)*L*H^1.5 with g = 32.2 ft/s^2; the theoretical
// coefficient (2/3)^1.5*sqrt(g) = 3.089 (below the 3.33 of a sharp-crested
// Francis weir) and Cd ~ 0.85-0.95 (default 0.90). Only the generic bounds
// sweeps drove it; no test pinned the values. They are the critical-flow
// hydraulics (USBR Water Measurement Manual), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBroadCrestedWeir } from "../../calc-openchannel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const K = Math.pow(2 / 3, 1.5) * Math.sqrt(32.2); // theoretical critical-flow coefficient

test("Theoretical coefficient (2/3)^1.5*sqrt(g) = 3.089; effective = Cd*K; default Cd 0.90", () => {
  const r = computeBroadCrestedWeir({ crest_length_ft: 10, head_ft: 1, discharge_coeff: 0 });
  assert.ok(Math.abs(K - 3.0888) < 0.0005, `K ~ 3.089, got ${K}`);
  assert.ok(near(r.effective_coeff, 0.9 * K), "effective = 0.9 * K (default Cd)");
  // Below the 3.33 of a sharp-crested Francis weir.
  assert.ok(K < 3.33, "broad crest passes less than sharp-crested");
});

test("Discharge Q = Cd*K*L*H^1.5 (free flow)", () => {
  const r = computeBroadCrestedWeir({ crest_length_ft: 10, head_ft: 1, discharge_coeff: 0 });
  assert.ok(near(r.flow_cfs, 0.9 * K * 10 * Math.pow(1, 1.5)), "Q = Cd K L H^1.5");
  // The documented example: 10 ft crest, 1 ft head, Cd 0.90 -> ~27.8 cfs.
  assert.ok(Math.abs(r.flow_cfs - 27.8) < 0.05, `~27.8 cfs, got ${r.flow_cfs}`);
});

test("Flow rises with H^1.5 and linearly with L", () => {
  const b = computeBroadCrestedWeir({ crest_length_ft: 10, head_ft: 1, discharge_coeff: 0.9 });
  const h2 = computeBroadCrestedWeir({ crest_length_ft: 10, head_ft: 2, discharge_coeff: 0.9 });
  const l2 = computeBroadCrestedWeir({ crest_length_ft: 20, head_ft: 1, discharge_coeff: 0.9 });
  assert.ok(near(h2.flow_cfs, b.flow_cfs * Math.pow(2, 1.5)), "double H -> 2^1.5 x flow");
  assert.ok(near(l2.flow_cfs, 2 * b.flow_cfs), "double L -> double flow");
});

test("Unit conversions: cfs -> GPM (x 448.83) and GPM -> MGD (x 0.00144)", () => {
  const r = computeBroadCrestedWeir({ crest_length_ft: 10, head_ft: 1, discharge_coeff: 0.9 });
  assert.ok(near(r.flow_gpm, r.flow_cfs * (60 * 1728 / 231)), "1 cfs = 448.83 gpm");
  assert.ok(near(r.flow_mgd, r.flow_gpm * 1440 / 1e6), "gpm * 1440/1e6 = mgd");
});

test("Discharge coefficient is clamped to (0, 1]; default fills in at 0", () => {
  assert.ok(computeBroadCrestedWeir({ crest_length_ft: 10, head_ft: 1, discharge_coeff: 1.2 }).error, "Cd > 1");
  // Cd exactly 1.0 is allowed.
  assert.ok(!computeBroadCrestedWeir({ crest_length_ft: 10, head_ft: 1, discharge_coeff: 1.0 }).error, "Cd = 1 ok");
  const def = computeBroadCrestedWeir({ crest_length_ft: 10, head_ft: 1, discharge_coeff: 0 });
  assert.ok(near(def.effective_coeff, 0.9 * K), "0 -> default 0.90");
});

test("Invalid geometry is refused", () => {
  assert.ok(computeBroadCrestedWeir({ crest_length_ft: 0, head_ft: 1 }).error, "L <= 0");
  assert.ok(computeBroadCrestedWeir({ crest_length_ft: 10, head_ft: 0 }).error, "H <= 0");
});
