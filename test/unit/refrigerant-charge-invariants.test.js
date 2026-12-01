// Refrigerant line-charge table: structural invariants (calc-refrigerant.js).
//
// CHARGE_OZ_PER_FT gives the refrigerant charge (oz per ft of liquid line) by
// refrigerant and line diameter. The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test. The
// exact per-manufacturer figures are not independently verifiable here, but the
// charge is proportional to the line's cross-sectional area, so for a given
// refrigerant it must strictly increase with line diameter and stay in a
// physical range. Pinning that shape catches a transcription error that makes a
// larger line hold less (or a value non-physical) without claiming the absolute
// oz/ft figures are correct.

import { test } from "node:test";
import assert from "node:assert/strict";

import { CHARGE_OZ_PER_FT } from "../../calc-refrigerant.js";

// Line sizes in ascending diameter order.
const SIZES = ["1/4", "3/8", "1/2", "5/8", "3/4"];

test("CHARGE_OZ_PER_FT: charge rises strictly with line diameter for every refrigerant", () => {
  const refrigerants = Object.keys(CHARGE_OZ_PER_FT);
  assert.ok(refrigerants.length >= 2, "needs >= 2 refrigerants");
  for (const r of refrigerants) {
    const row = CHARGE_OZ_PER_FT[r];
    let prev = null;
    for (const size of SIZES) {
      const v = row[size];
      assert.ok(typeof v === "number" && v > 0 && v < 3, `${r} ${size}": charge ${v} not in (0, 3) oz/ft`);
      if (prev !== null) assert.ok(v > prev, `${r}: charge does not increase from a smaller line to ${size}" (${prev} -> ${v})`);
      prev = v;
    }
  }
});
