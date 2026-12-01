// NIOSH lifting Frequency Multiplier table: structural invariants (calc-cross.js).
//
// NIOSH_FM_TABLE is the NIOSH Lifting Equation frequency multiplier (FM) by
// lift frequency, duration band, and lift height (NIOSH 94-110 Table 5). The
// mutation screen (docs/table-mutation-screen.md) flagged 107 of its 119 values
// as held by no test and noted the source could not be fetched here. The exact
// multipliers need that table, but FM has a required shape: it is a multiplier
// in [0, 1], and lifting more often only lowers the allowed weight, so FM never
// increases as the frequency rises within a given duration/height column.
// Pinning that shape catches a transcription error that makes FM rise with
// frequency or leave [0, 1], without verifying the absolute multipliers.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNIOSHLifting } from "../../calc-cross.js";

const FREQS = [0.2, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
// The six columns = duration band (<=1 h / <=2 h / >2 h) x lift height (V<30 / V>=30).
const COLUMNS = [
  { duration_hr: 0.5, V_in: 20 }, { duration_hr: 0.5, V_in: 30 },
  { duration_hr: 1.5, V_in: 20 }, { duration_hr: 1.5, V_in: 30 },
  { duration_hr: 3, V_in: 20 }, { duration_hr: 3, V_in: 30 },
];

const fmAt = (frequency_per_min, col) =>
  computeNIOSHLifting({ weight_lb: 30, H_in: 12, V_in: col.V_in, D_in: 20, asymmetry_deg: 0, frequency_per_min, duration_hr: col.duration_hr, coupling: "good" }).multipliers.FM;

test("NIOSH_FM_TABLE: FM is a [0,1] multiplier that never rises as lift frequency rises", () => {
  for (const col of COLUMNS) {
    let prev = null;
    for (const f of FREQS) {
      const fm = fmAt(f, col);
      assert.ok(fm >= 0 && fm <= 1, `dur ${col.duration_hr}h V ${col.V_in}: FM ${fm} out of [0,1] at ${f}/min`);
      if (prev !== null) assert.ok(fm <= prev, `dur ${col.duration_hr}h V ${col.V_in}: FM rises from ${prev} to ${fm} at ${f}/min`);
      prev = fm;
    }
  }
});
