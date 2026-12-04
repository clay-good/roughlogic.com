// AASHTO 93 pavement structural number: value-pin (calc-civil.js).
//
// computePavementStructuralNumber: SN = a1 D1 + a2 D2 m2 + a3 D3 m3 (surface carries no drainage coefficient);
//   the AC-equivalent of a base inch = a_ac / (a_base m_base). Only the generic sweeps drove it. The weighted
//   sum is authored here from AASHTO 93, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePavementStructuralNumber as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6.5 in AC (0.44) + 8 in base (0.14, m 1.0), required 3.5 -> SN 3.98, meets by 0.48", () => {
  const r = compute({ ac_thickness_in: 6.5, ac_coefficient: 0.44, base_thickness_in: 8, base_coefficient: 0.14, base_drainage: 1.0, required_sn: 3.5 });
  assert.ok(near(r.sn_surface, 0.44 * 6.5), "a1 D1 = 2.86");
  assert.ok(near(r.sn_base, 0.14 * 8 * 1.0), "a2 D2 m2 = 1.12");
  assert.ok(near(r.sn_total, 0.44 * 6.5 + 0.14 * 8 * 1.0), "SN = 3.98");
  assert.ok(near(r.sn_margin, 3.98 - 3.5), "0.48 to spare");
  assert.equal(r.meets_required, true);
  assert.ok(near(r.base_per_inch_of_ac_in, 0.44 / (0.14 * 1.0)), "one AC inch = 3.14 base inches");
});

test("A poor base drainage coefficient drops the structural number without losing material", () => {
  const good = compute({ ac_thickness_in: 6.5, base_thickness_in: 8, base_drainage: 1.0 }).sn_total;
  const wet = compute({ ac_thickness_in: 6.5, base_thickness_in: 8, base_drainage: 0.8 }).sn_total;
  assert.ok(near(good - wet, 0.14 * 8 * (1.0 - 0.8)), "0.8 drainage gives up 0.224");
});

test("Guards: non-positive AC, drainage out of 0.4-1.4", () => {
  assert.ok(compute({ ac_thickness_in: 0, base_thickness_in: 8 }).error, "zero AC refused");
  assert.ok(compute({ ac_thickness_in: 6.5, base_thickness_in: 8, base_drainage: 1.5 }).error, "drainage>1.4 refused");
});
