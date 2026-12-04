// Key-cut MACS (maximum adjacent cut specification): value-pin (calc-doorhardware.js).
//
// computeKeyCutMacs: the depth difference between each pair of adjacent cuts must not exceed MACS, or the angled
//   flats intersect below the top of the blade and the cut breaks through. The bitting is only the key's own
//   pin_count positions; a difference exactly equal to MACS sits "at the limit". Expected values authored from
//   the published rule, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeKeyCutMacs as compute } from "../../calc-doorhardware.js";

test("a compliant 6-pin bitting, MACS 7", () => {
  const r = compute({ depth_1: 3, depth_2: 5, depth_3: 2, depth_4: 6, depth_5: 4, depth_6: 1, macs: 7, min_depth: 0, max_depth: 9, pin_count: 6 });
  assert.equal(r.bitting, "3-5-2-6-4-1");
  assert.equal(r.differences, "2, 3, 4, 2, 3", "adjacent depth differences");
  assert.equal(r.max_difference, 4, "largest transition");
  assert.equal(r.pass, true, "every transition within MACS 7");
  assert.equal(r.failing_pairs, 0);
});

test("an 8-step transition fails MACS 7", () => {
  const r = compute({ depth_1: 1, depth_2: 9, depth_3: 1, depth_4: 9, depth_5: 1, depth_6: 1, macs: 7, min_depth: 0, max_depth: 9, pin_count: 6 });
  assert.equal(r.max_difference, 8, "|1-9| = 8 exceeds MACS");
  assert.equal(r.pass, false, "not cuttable");
  assert.ok(r.failing_pairs >= 1);
});

test("a difference exactly equal to MACS sits at the limit, still cuttable", () => {
  const r = compute({ depth_1: 0, depth_2: 7, depth_3: 0, macs: 7, min_depth: 0, max_depth: 9, pin_count: 3 });
  assert.equal(r.pass, true, "7 == MACS passes");
  assert.equal(r.at_limit, 2, "both transitions sit exactly at MACS");
});

test("only the key's own pin_count positions are checked", () => {
  const r = compute({ depth_1: 3, depth_2: 3, depth_3: 3, depth_4: 3, depth_5: 3, macs: 7, min_depth: 0, max_depth: 9, pin_count: 5 });
  assert.equal(r.bitting, "3-3-3-3-3", "no phantom 6th cut at depth 0");
  assert.equal(r.pass, true);
  assert.equal(r.longest_run, 5, "a long run of identical depths is flagged");
});
