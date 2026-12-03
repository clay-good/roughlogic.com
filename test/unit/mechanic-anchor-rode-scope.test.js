// Anchor rode scope and swing radius: value-pin (calc-mechanic.js).
//
// computeAnchorRodeScope is the seamanship scope relation (Chapman / US Sailing / ABYC):
//   vertical = depth + bow-roller height (at high tide)
//   rode = scope x vertical ; swing radius = sqrt(rode^2 - vertical^2) + boat length
// Only the generic sweeps drove it. The vertical = depth + bow rule and the swing-circle
// geometry are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAnchorRodeScope } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("15 ft of water, 3 ft bow, 7:1, 30 ft boat -> 18 ft vertical, 126 ft rode, 154.7 ft swing", () => {
  const r = computeAnchorRodeScope({ water_depth_ft: 15, bow_height_ft: 3, scope_ratio: 7, boat_loa_ft: 30 });
  assert.ok(near(r.vertical_ft, 15 + 3), "vertical = depth + bow height, NOT the sounder depth");
  assert.ok(near(r.rode_ft, 7 * 18), "rode = scope x vertical");
  assert.ok(near(r.actual_scope, 126 / 18), "actual scope recovered from rode/vertical");
  assert.ok(near(r.swing_radius_ft, Math.sqrt(126 * 126 - 18 * 18) + 30), "sqrt(rode^2 - vertical^2) + LOA");
  assert.ok(near(r.swing_radius_ft, 154.70765814495917));
});

test("The bow-roller height is counted: skipping it shortens the true vertical and the rode", () => {
  const withBow = computeAnchorRodeScope({ water_depth_ft: 15, bow_height_ft: 3, scope_ratio: 7 });
  const noBow = computeAnchorRodeScope({ water_depth_ft: 15, bow_height_ft: 0, scope_ratio: 7 });
  assert.ok(near(withBow.rode_ft - noBow.rode_ft, 7 * 3), "+3 ft bow -> +scope*3 ft of rode");
});

test("All-chain holds at a lower ratio: 5:1 pays out less rode than 7:1 for the same depth", () => {
  const chain = computeAnchorRodeScope({ water_depth_ft: 20, bow_height_ft: 4, scope_ratio: 5 });
  const rope = computeAnchorRodeScope({ water_depth_ft: 20, bow_height_ft: 4, scope_ratio: 7 });
  assert.ok(near(chain.rode_ft, 5 * 24));
  assert.ok(near(rope.rode_ft / chain.rode_ft, 7 / 5), "the rode scales directly with the chosen scope");
});

test("Guards: non-positive depth, negative bow/boat, and a scope below 1 are refused", () => {
  assert.ok(computeAnchorRodeScope({ water_depth_ft: 0, scope_ratio: 7 }).error, "zero depth refused");
  assert.ok(computeAnchorRodeScope({ water_depth_ft: 15, bow_height_ft: -1, scope_ratio: 7 }).error, "negative bow refused");
  assert.ok(computeAnchorRodeScope({ water_depth_ft: 15, scope_ratio: 0.5 }).error, "scope < 1 refused");
});
