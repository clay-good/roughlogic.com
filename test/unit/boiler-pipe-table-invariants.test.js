// Boiler-loop pipe table: structural invariants (calc-hvacsystems.js).
//
// BOILER_PIPE_TABLE holds, per material, a Hazen-Williams C and a list of pipe
// sizes with their inside diameters. The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test. The
// exact IDs come from the pipe standards, but the shape is required: a larger
// nominal size has a larger inside diameter, and the Hazen-Williams C of these
// smooth boiler-loop pipes sits in a known range. Pinning the monotonic IDs and
// the C range catches a transcription error without reproducing every diameter.

import { test } from "node:test";
import assert from "node:assert/strict";

import { BOILER_PIPE_TABLE } from "../../calc-hvacsystems.js";

test("BOILER_PIPE_TABLE: inside diameter rises with pipe size, and C is a smooth-pipe value", () => {
  const materials = Object.keys(BOILER_PIPE_TABLE);
  assert.ok(materials.length >= 2, "needs >= 2 materials");
  for (const m of materials) {
    const entry = BOILER_PIPE_TABLE[m];
    assert.ok(entry.c >= 100 && entry.c <= 150, `${m}: Hazen-Williams C ${entry.c} outside 100-150`);
    const sizes = entry.sizes;
    assert.ok(Array.isArray(sizes) && sizes.length >= 2, `${m}: needs >= 2 sizes`);
    for (let i = 0; i < sizes.length; i++) {
      assert.ok(sizes[i].id_in > 0, `${m} ${sizes[i].size}: inside diameter ${sizes[i].id_in} not positive`);
      if (i > 0) assert.ok(sizes[i].id_in > sizes[i - 1].id_in, `${m}: inside diameter not strictly increasing at ${sizes[i].size}`);
    }
  }
});
