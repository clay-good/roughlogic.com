// Extension ladder overlap and working length: value-pin (calc-cross.js).
//
// computeExtensionLadderOverlap: OSHA/ANSI overlap 3 ft up to 36 ft nominal, 4 ft at 40 ft+;
//   working length = nominal - overlap x joints (joints = sections - 1); at a 4:1 setup the
//   working length is the hypotenuse, top support = L / sqrt(1 + 1/16), base = top/4, and a ladder
//   must extend 3 ft above a landing. Only the generic sweeps drove it. Values authored from the
//   geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeExtensionLadderOverlap as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 ft two-section ladder", () => {
  const r = compute({ nominal_length_ft: 24, sections: 2, overlap_override_ft: 0 });
  assert.equal(r.rule_overlap_ft, 3, "3 ft overlap up to 36 ft");
  assert.equal(r.joints, 1, "two sections, one joint");
  assert.ok(near(r.working_length_ft, 24 - 3 * 1), "21 ft working length");
  const hyp = Math.sqrt(1 + 1 / 16);
  assert.ok(near(r.top_support_ft, 21 / hyp), "20.37 ft up at 4:1");
  assert.ok(near(r.base_offset_ft, (21 / hyp) / 4), "5.09 ft base offset");
  assert.ok(near(r.max_landing_ft, 21 / hyp - 3), "17.37 ft highest landing");
});

test("Three sections lose overlap at two joints; 40 ft gets the 4 ft rule", () => {
  const r3 = compute({ nominal_length_ft: 36, sections: 3 });
  assert.equal(r3.joints, 2, "three sections, two joints");
  assert.ok(near(r3.working_length_ft, 36 - 3 * 2), "30 ft working length");
  const r40 = compute({ nominal_length_ft: 40, sections: 2 });
  assert.equal(r40.rule_overlap_ft, 4, "4 ft overlap at 40 ft");
});

test("Guards: single section, negative override", () => {
  assert.ok(compute({ nominal_length_ft: 24, sections: 1 }).error, "at least 2 sections");
  assert.ok(compute({ nominal_length_ft: 24, sections: 2, overlap_override_ft: -1 }).error, "override non-negative");
});
