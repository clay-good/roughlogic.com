// ACI 318-19 flexural crack-control bar spacing: value-pin (calc-concrete.js).
//
// computeConcreteCrackControlSpacing is ACI 318-19 24.3.2:
// s = min(15*(40000/fs) - 2.5*cc, 12*(40000/fs)), with fs the service-load
// steel stress (2/3 fy permitted) and cc the clear cover. Only the generic
// bounds sweeps drove it; no test pinned the values. These are the ACI 24.3.2
// equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteCrackControlSpacing } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Example fs=40,000, cc=2: the cover term s1 governs", () => {
  const r = computeConcreteCrackControlSpacing({ fs_psi: 40000, cc_in: 2 });
  assert.ok(near(r.s1_in, 15 * (40000 / 40000) - 2.5 * 2), "s1 = 15(40000/fs) - 2.5 cc");
  assert.ok(near(r.s1_in, 10), `s1 = 10 in, got ${r.s1_in}`);
  assert.ok(near(r.s2_in, 12 * (40000 / 40000)), "s2 = 12(40000/fs)");
  assert.ok(near(r.s2_in, 12), "s2 = 12 in");
  assert.ok(near(r.s_max_in, 10), "min governs = 10 in");
  assert.equal(r.governs, "s1 (cover term)", "cover term governs");
});

test("Small cover lets the 12(40000/fs) cap govern", () => {
  const r = computeConcreteCrackControlSpacing({ fs_psi: 40000, cc_in: 0.5 });
  // s1 = 15 - 1.25 = 13.75, s2 = 12 -> cap governs
  assert.ok(near(r.s1_in, 13.75), "s1 = 13.75 in");
  assert.ok(near(r.s_max_in, 12), "s2 cap governs at 12 in");
  assert.equal(r.governs, "s2 (12 x 40000/fs cap)", "cap governs");
});

test("Higher service stress tightens the spacing", () => {
  const lo = computeConcreteCrackControlSpacing({ fs_psi: 40000, cc_in: 2 });
  const hi = computeConcreteCrackControlSpacing({ fs_psi: 60000, cc_in: 2 });
  // fs=60000: s1 = 15*(2/3) - 5 = 5, s2 = 8 -> 5 in
  assert.ok(near(hi.s1_in, 15 * (40000 / 60000) - 2.5 * 2), "s1 scales with 40000/fs");
  assert.ok(near(hi.s_max_in, 5), `~5 in at fs=60000, got ${hi.s_max_in}`);
  assert.ok(hi.s_max_in < lo.s_max_in, "higher fs -> tighter spacing");
});

test("A blank cover is refused (it must not default to 0)", () => {
  assert.ok(computeConcreteCrackControlSpacing({ fs_psi: 40000, cc_in: null }).error, "null cover");
  assert.ok(computeConcreteCrackControlSpacing({ fs_psi: 40000, cc_in: "" }).error, "empty cover");
});

test("Degenerate and invalid inputs are refused", () => {
  assert.ok(computeConcreteCrackControlSpacing({ fs_psi: 0, cc_in: 2 }).error, "fs <= 0");
  assert.ok(computeConcreteCrackControlSpacing({ fs_psi: 40000, cc_in: -1 }).error, "cover < 0");
  // very high stress + deep cover drives the required spacing non-positive
  assert.ok(computeConcreteCrackControlSpacing({ fs_psi: 240000, cc_in: 10 }).error, "spacing not positive");
});
