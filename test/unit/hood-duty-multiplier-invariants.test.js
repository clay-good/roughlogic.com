// Kitchen-hood exhaust-rate table: structural invariants (calc-hvac.js).
//
// HOOD_DUTY_MULTIPLIERS_CFM_PER_FT gives the Type I hood exhaust rate (cfm per
// ft of hood) by hood type and cooking duty (IMC 507.5). The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test. The
// exact rates come from the IMC, but the shape is required: for a given hood,
// heavier-duty cooking produces more grease-laden effluent, so the exhaust rate
// never falls as the duty rises (null means the duty is not allowed for that
// hood). Pinning that monotonicity catches a transcription error without
// reproducing the IMC table.

import { test } from "node:test";
import assert from "node:assert/strict";

import { HOOD_DUTY_MULTIPLIERS_CFM_PER_FT } from "../../calc-hvac.js";

const DUTY_ORDER = ["light", "medium", "heavy", "extra-heavy"];

test("HOOD_DUTY_MULTIPLIERS_CFM_PER_FT: exhaust rate never falls as cooking duty rises", () => {
  const hoods = Object.keys(HOOD_DUTY_MULTIPLIERS_CFM_PER_FT);
  assert.ok(hoods.length >= 2, "needs >= 2 hood types");
  for (const hood of hoods) {
    const row = HOOD_DUTY_MULTIPLIERS_CFM_PER_FT[hood];
    let prev = null;
    for (const duty of DUTY_ORDER) {
      const v = row[duty];
      if (v == null) continue; // duty not allowed for this hood type
      assert.ok(v > 0, `${hood} ${duty}: exhaust rate ${v} not positive`);
      if (prev !== null) assert.ok(v >= prev, `${hood}: exhaust rate falls at ${duty} (${prev} -> ${v})`);
      prev = v;
    }
  }
});
