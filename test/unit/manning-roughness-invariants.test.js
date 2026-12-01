// Manning roughness coefficients: physical-bound invariants (calc-drainage.js).
//
// MANNING_ROUGHNESS gives Manning's n by pipe material. The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test.
// Manning's n is a per-material coefficient (not monotonic in any single
// variable), and sources vary at the third decimal, so this does not value-
// verify it. But each value has a hard physical range for these pipe materials,
// and the ordering of the extremes is fixed: smooth PVC has the lowest n and
// corrugated metal the highest. Pinning the range and those two anchors catches
// a gross transcription error (a value out of range, or one that makes a
// material smoother than PVC or rougher than corrugated metal).

import { test } from "node:test";
import assert from "node:assert/strict";

import { MANNING_ROUGHNESS } from "../../calc-drainage.js";

test("MANNING_ROUGHNESS: every n is physical, with PVC smoothest and corrugated metal roughest", () => {
  const entries = Object.entries(MANNING_ROUGHNESS);
  assert.ok(entries.length >= 2, "needs >= 2 materials");
  for (const [material, n] of entries) {
    assert.ok(typeof n === "number" && n >= 0.008 && n <= 0.03, `${material}: Manning n ${n} outside the physical range 0.008-0.03`);
  }
  const values = entries.map(([, n]) => n);
  // Smooth PVC is the least rough; corrugated metal the most.
  assert.equal(MANNING_ROUGHNESS.pvc, Math.min(...values), "PVC should have the smallest Manning n");
  assert.equal(MANNING_ROUGHNESS.corrugated_metal, Math.max(...values), "corrugated metal should have the largest Manning n");
});
