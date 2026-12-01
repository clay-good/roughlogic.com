// Sanitary drainage DFU-capacity tables: structural invariants (calc-plumbing.js).
//
// SANITARY_BRANCH_STACK_MAX_DFU (IPC Table 710.1(1)) and
// SANITARY_BUILDING_DRAIN_MAX_DFU (IPC Table 710.1(2)) give the maximum drainage
// fixture units a pipe carries, by size (and by slope for the building drain).
// The mutation screen (docs/table-mutation-screen.md) flagged most of their
// values as held by no test. The exact DFU figures come from the IPC, which is
// not freely verifiable here, but their SHAPE is physically required: a larger
// pipe never carries fewer fixture units, and a steeper building drain never
// carries fewer. Pinning that ordering catches a transcription error that makes
// a bigger pipe or a steeper slope carry less, without claiming the absolute
// DFU values are correct.

import { test } from "node:test";
import assert from "node:assert/strict";

import { SANITARY_BRANCH_STACK_MAX_DFU, SANITARY_BUILDING_DRAIN_MAX_DFU } from "../../calc-plumbing.js";

test("SANITARY_BRANCH_STACK_MAX_DFU: capacity never falls as pipe size rises", () => {
  const rows = SANITARY_BRANCH_STACK_MAX_DFU;
  const columns = ["branch", "stack3", "stack", "per_interval"];
  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i].size > rows[i - 1].size, `size not strictly increasing at ${rows[i].size}`);
    for (const c of columns) {
      // Larger sizes may drop a limit to null (no cap); only compare present values.
      if (rows[i][c] != null && rows[i - 1][c] != null) {
        assert.ok(rows[i][c] >= rows[i - 1][c], `${c} falls from size ${rows[i - 1].size} (${rows[i - 1][c]}) to ${rows[i].size} (${rows[i][c]})`);
      }
    }
  }
});

test("SANITARY_BUILDING_DRAIN_MAX_DFU: capacity rises with both pipe size and slope", () => {
  const bySlope = SANITARY_BUILDING_DRAIN_MAX_DFU;
  const slopes = Object.keys(bySlope).map(Number).sort((a, b) => a - b);
  // (1) Within each slope, DFU is non-decreasing with pipe size.
  for (const s of slopes) {
    const sizes = Object.keys(bySlope[String(s)]).map(Number).sort((a, b) => a - b);
    for (let i = 1; i < sizes.length; i++) {
      const prev = bySlope[String(s)][sizes[i - 1]], cur = bySlope[String(s)][sizes[i]];
      assert.ok(cur >= prev, `slope ${s}: DFU falls from size ${sizes[i - 1]} (${prev}) to ${sizes[i]} (${cur})`);
    }
  }
  // (2) For each pipe size, DFU is non-decreasing as the slope steepens.
  const allSizes = [...new Set(slopes.flatMap((s) => Object.keys(bySlope[String(s)])))].map(Number);
  for (const sz of allSizes) {
    let prev = null, prevSlope = null;
    for (const s of slopes) {
      const v = bySlope[String(s)][sz];
      if (v == null) continue;
      if (prev != null) assert.ok(v >= prev, `size ${sz}: DFU falls from slope ${prevSlope} (${prev}) to ${s} (${v})`);
      prev = v; prevSlope = s;
    }
  }
});
