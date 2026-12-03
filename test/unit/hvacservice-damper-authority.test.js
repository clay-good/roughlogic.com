// Control-damper authority and closed-damper leakage: value-pin (calc-hvacservice.js).
//
// computeDamperAuthority: authority = damper drop / branch total drop. JCI 268.1 bands: parallel
//   blades 0.20-0.25 of the system drop, opposed 0.08-0.10. Leakage scales as sqrt(pressure) like
//   any orifice: leakage_1in = class x face area, leakage_actual = leakage_1in x sqrt(closed_dp/1.0),
//   leakage_pct = leakage_actual / design_cfm x 100. Only the generic sweeps drove it. The authority
//   ratio, the JCI bands, and the sqrt-pressure leakage law are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDamperAuthority } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.15 in drop in a 0.60 in branch -> authority 0.25, parallel in-band; leaks 11.3 cfm of 2000", () => {
  const r = computeDamperAuthority({ damper_dp_inwg: 0.15, branch_dp_inwg: 0.60, face_area_sqft: 4, leakage_class_cfm_sqft: 4, closed_dp_inwg: 0.5, design_cfm: 2000, blade_type: "parallel" });
  assert.ok(near(r.authority, 0.15 / 0.60), "authority = damper / branch");
  assert.equal(r.authority, 0.25);
  assert.equal(r.in_band, true, "0.25 is the top of the 0.20-0.25 parallel band");
  assert.ok(near(r.leakage_1in_cfm, 4 * 4), "leakage at 1 in = class x area");
  assert.ok(near(r.leakage_actual_cfm, 16 * Math.sqrt(0.5)), "scales as sqrt(pressure)");
  assert.ok(near(r.leakage_actual_cfm, 11.313708498984761));
  assert.ok(near(r.leakage_pct, r.leakage_actual_cfm / 2000 * 100));
  assert.ok(near(r.dp_for_target, (0.20 + 0.25) / 2 * 0.60), "target drop = band midpoint x branch");
});

test("Opposed blades use the 0.08-0.10 band, so 0.25 authority is above it", () => {
  const r = computeDamperAuthority({ damper_dp_inwg: 0.15, branch_dp_inwg: 0.60, face_area_sqft: 4, leakage_class_cfm_sqft: 4, closed_dp_inwg: 0.5, design_cfm: 2000, blade_type: "opposed" });
  assert.equal(r.in_band, false, "0.25 exceeds the 0.08-0.10 opposed band");
  assert.ok(near(r.dp_for_target, (0.08 + 0.10) / 2 * 0.60), "opposed target midpoint");
});

test("A tiny damper drop gives low authority (parallel), below band", () => {
  const r = computeDamperAuthority({ damper_dp_inwg: 0.03, branch_dp_inwg: 0.60, face_area_sqft: 4, leakage_class_cfm_sqft: 4, closed_dp_inwg: 1.0, design_cfm: 2000, blade_type: "parallel" });
  assert.ok(near(r.authority, 0.05), "0.03 / 0.60 = 0.05");
  assert.equal(r.in_band, false);
  assert.ok(near(r.leakage_actual_cfm, 16 * Math.sqrt(1.0)), "at 1 in w.g. leakage equals the 1-in rating");
});

test("Guards: bad blade type, damper drop over branch total, non-positive areas/flows", () => {
  assert.ok(computeDamperAuthority({ damper_dp_inwg: 0.15, branch_dp_inwg: 0.60, face_area_sqft: 4, leakage_class_cfm_sqft: 4, closed_dp_inwg: 0.5, design_cfm: 2000, blade_type: "diagonal" }).error, "bad blade type refused");
  assert.ok(computeDamperAuthority({ damper_dp_inwg: 0.80, branch_dp_inwg: 0.60, face_area_sqft: 4, leakage_class_cfm_sqft: 4, closed_dp_inwg: 0.5, design_cfm: 2000 }).error, "damper drop over branch refused");
  assert.ok(computeDamperAuthority({ damper_dp_inwg: 0.15, branch_dp_inwg: 0.60, face_area_sqft: 0, leakage_class_cfm_sqft: 4, closed_dp_inwg: 0.5, design_cfm: 2000 }).error, "zero face area refused");
  assert.ok(computeDamperAuthority({ damper_dp_inwg: 0.15, branch_dp_inwg: 0.60, face_area_sqft: 4, leakage_class_cfm_sqft: 4, closed_dp_inwg: 0.5, design_cfm: 0 }).error, "zero design flow refused");
});
