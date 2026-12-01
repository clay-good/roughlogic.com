// Rigging angular-pull derate curves: standard anchor points (calc-rigging.js).
//
// SHACKLE_DERATE and EYEBOLT_DERATE derate a shackle's or shoulder eyebolt's
// rated load by the angle of pull in computeShackleEyeboltWll. A mutation
// screen (docs/table-mutation-screen.md) found their values held by no test.
// Over-stating a derate factor over-states the hardware's angular capacity -- a
// rigging-failure hazard.
//
// This test holds the externally-standard anchor points, authored here from the
// Crosby / ASME B30.26 angular-pull reductions: in-line 100%, and the published
// side-load / shoulder-eyebolt reductions at 45 and 90 degrees. The eyebolt 15
// and 30 degree points are the tile's own documented interpolation choices (no
// external standard), so they are not asserted here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShackleEyeboltWll } from "../../calc-rigging.js";

const derateAt = (hardware, angle_deg) =>
  computeShackleEyeboltWll({ leg_load_lb: 1000, rated_wll_lb: 10000, angle_deg, hardware }).derate;

test("Crosby/ASME: shackle side-load derate anchors (100/70/50% at 0/45/90 deg)", () => {
  assert.equal(derateAt("shackle", 0), 1.0, "shackle in-line");
  assert.equal(derateAt("shackle", 45), 0.7, "shackle 45 deg");
  assert.equal(derateAt("shackle", 90), 0.5, "shackle 90 deg");
});

test("Crosby: shoulder-eyebolt derate anchors (100/30/25% at 0/45/90 deg)", () => {
  assert.equal(derateAt("shoulder_eyebolt", 0), 1.0, "eyebolt in-line");
  assert.equal(derateAt("shoulder_eyebolt", 45), 0.3, "eyebolt 45 deg");
  assert.equal(derateAt("shoulder_eyebolt", 90), 0.25, "eyebolt 90 deg");
});
