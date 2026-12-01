// Fitting equivalent-length table: structural invariants (calc-hvac.js).
//
// FITTING_EQUIVALENT_LENGTH_FT gives the equivalent straight-pipe length (ft)
// of a fitting by type and pipe size. The mutation screen
// (docs/table-mutation-screen.md) found most of its 48 values held by no test.
// The exact figures come from fitting loss data, but a given fitting's
// equivalent length grows with pipe size (a larger fitting has a longer
// equivalent run). Pinning that per-fitting monotonicity, and positivity,
// catches a transcription error without claiming the absolute lengths.

import { test } from "node:test";
import assert from "node:assert/strict";

import { FITTING_EQUIVALENT_LENGTH_FT } from "../../calc-hvac.js";

const SIZES = ["0.5", "0.75", "1", "1.25", "1.5", "2"]; // ascending pipe size (in)

test("FITTING_EQUIVALENT_LENGTH_FT: equivalent length rises with pipe size for every fitting", () => {
  const fittings = Object.keys(FITTING_EQUIVALENT_LENGTH_FT);
  assert.ok(fittings.length >= 2, "needs >= 2 fittings");
  for (const f of fittings) {
    const row = FITTING_EQUIVALENT_LENGTH_FT[f];
    let prev = null;
    for (const s of SIZES) {
      const v = row[s];
      assert.ok(typeof v === "number" && v > 0, `${f} ${s}": equivalent length ${v} not positive`);
      if (prev !== null) assert.ok(v > prev, `${f}: equivalent length does not increase at ${s}" (${prev} -> ${v})`);
      prev = v;
    }
  }
});
