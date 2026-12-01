// Wire-rope clip table: structural invariants (calc-riggingfield.js).
//
// WIRE_ROPE_CLIP_ROWS gives the number of U-bolt clips and the turnback (tail)
// length for a wire-rope termination, by rope diameter. The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test. The
// exact figures come from the clip manufacturer / federal tables, but the shape
// is a safety requirement: a bigger rope needs at least as many clips and at
// least as long a turnback, and never fewer than two clips. The table is
// internal; its outputs are exposed through computeWireRopeClips. Pinning the
// monotonicity and the 2-clip floor catches a non-conservative transcription
// error without verifying the absolute counts.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWireRopeClips } from "../../calc-riggingfield.js";

const DIAMETERS = [0.125, 0.1875, 0.25, 0.3125, 0.375, 0.4375, 0.5, 0.5625, 0.625, 0.75, 0.875, 1.0, 1.125, 1.25, 1.375, 1.5];

test("WIRE_ROPE_CLIP_ROWS: clip count and turnback never fall as rope diameter grows", () => {
  let prevClips = null, prevTail = null;
  for (const d of DIAMETERS) {
    const r = computeWireRopeClips({ rope_diameter_in: d, clip_material: "drop_forged" });
    assert.ok(!r.error, `${d} in: ${r.error || "ok"}`);
    assert.ok(r.clip_count >= 2, `${d} in: clip count ${r.clip_count} below the 2-clip minimum`);
    assert.ok(r.minimum_tail_in > 0, `${d} in: turnback ${r.minimum_tail_in} not positive`);
    if (prevClips !== null) {
      assert.ok(r.clip_count >= prevClips, `${d} in: clip count falls (${prevClips} -> ${r.clip_count})`);
      assert.ok(r.minimum_tail_in >= prevTail, `${d} in: turnback falls (${prevTail} -> ${r.minimum_tail_in})`);
    }
    prevClips = r.clip_count; prevTail = r.minimum_tail_in;
  }
});
