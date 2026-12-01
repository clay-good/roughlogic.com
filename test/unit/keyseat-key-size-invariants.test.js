// ANSI B17.1 key-size table: structural invariants (calc-machining.js).
//
// _B17_1_KEY_BANDS gives the standard square-key width by shaft-diameter band
// (ANSI B17.1). The mutation screen (docs/table-mutation-screen.md) found most
// of its values held by no test. The exact widths are the ANSI B17.1 standard,
// but the required shape is simple: a larger shaft takes at least as wide a
// key. The table is internal; the key width is exposed through
// computeKeyseatKeySize. Pinning that the key width is positive and never falls
// as the shaft grows catches a transcription error in a band breakpoint or a
// key width without reproducing the whole standard.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeKeyseatKeySize } from "../../calc-machining.js";

// Shaft diameters spanning the bands (ANSI B17.1 starts above 5/16 in).
const DIAMETERS = [0.4, 0.5, 0.7, 1, 1.3, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10, 11];

test("ANSI B17.1: key width is positive and never falls as shaft diameter grows", () => {
  let prev = null;
  for (const d of DIAMETERS) {
    // key_length_in = 0 selects the geometry-only path (no stress check).
    const r = computeKeyseatKeySize({ shaft_diameter_in: d, torque_in_lb: 0, key_length_in: 0 });
    assert.ok(!r.error, `${d} in: ${r.error || "ok"}`);
    assert.ok(r.key_width_in > 0, `${d} in: key width ${r.key_width_in} not positive`);
    if (prev !== null) assert.ok(r.key_width_in >= prev, `${d} in: key width falls (${prev} -> ${r.key_width_in})`);
    prev = r.key_width_in;
  }
});
