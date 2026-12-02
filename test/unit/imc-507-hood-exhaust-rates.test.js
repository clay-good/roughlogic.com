// IMC Type I hood exhaust flow rates: value hold (calc-hvac.js).
//
// HOOD_DUTY_MULTIPLIERS_CFM_PER_FT holds the minimum net exhaust flow rate (cfm
// per linear foot of hood) for a Type I grease hood, by hood type and cooking
// duty (IMC 507.5.1-507.5.4 / Table 507.2.1.1). The mutation screen
// (docs/table-mutation-screen.md) found 14 of 23 numbers held by no test. Too low
// an exhaust rate lets grease-laden vapor escape the hood (a grease-fire and IAQ
// hazard), so this is a life-safety table.
//
// The expected rates are authored from the IMC (confirmed verbatim against IMC
// 2021 Sections 507.5.1-507.5.4), not copied from the code, and driven through
// computeHoodExhaust (returns cfm_per_ft). The IMC lists the double-island rate
// PER SIDE, and the code doubles it (both faces open), so the test accounts for
// that. Cells the IMC forbids (null) must be refused, not silently exhausted.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHoodExhaust } from "../../calc-hvac.js";

// IMC 507.5.1-507.5.4 net exhaust (cfm per linear foot), as tabulated.
// null = duty not permitted for that hood type.
const IMC = {
  "wall-canopy":   { light: 200, medium: 300, heavy: 400, "extra-heavy": 550 },
  "single-island": { light: 400, medium: 500, heavy: 600, "extra-heavy": 700 },
  "double-island": { light: 250, medium: 300, heavy: 400, "extra-heavy": 550 },
  "backshelf":     { light: 250, medium: 300, heavy: 400, "extra-heavy": null },
  "pass-over":     { light: 250, medium: 300, heavy: 400, "extra-heavy": null },
  "eyebrow":       { light: 250, medium: 250, heavy: null, "extra-heavy": null },
};

// Per 1 ft of hood: cfm_per_ft = tabulated * (double-island exhausts both sides).
const perFt = (hood_type, duty) =>
  computeHoodExhaust({ hood_class: "I", hood_type, duty, length_ft: 1 });

test("IMC 507.5: Type I hood exhaust rates match the code table", () => {
  for (const [hood_type, row] of Object.entries(IMC)) {
    const sides = hood_type === "double-island" ? 2 : 1;
    for (const [duty, rate] of Object.entries(row)) {
      const r = perFt(hood_type, duty);
      if (rate === null) {
        assert.ok(r.error, `${hood_type}/${duty} should be refused as not permitted`);
      } else {
        assert.equal(r.cfm_per_ft, rate * sides, `${hood_type}/${duty}`);
      }
    }
  }
});

test("IMC 507.5: exhaust is non-decreasing with duty, and an exposed island exceeds a wall canopy", () => {
  const duties = ["light", "medium", "heavy", "extra-heavy"];
  for (const hood_type of Object.keys(IMC)) {
    let prev = 0;
    for (const duty of duties) {
      const r = perFt(hood_type, duty);
      if (r.error) continue; // skip forbidden cells
      assert.ok(r.cfm_per_ft >= prev, `${hood_type} ${duty} not below the lighter duty`);
      prev = r.cfm_per_ft;
    }
  }
  // A single-island canopy (open on all sides) always exhausts more than a wall
  // canopy of the same duty, per the IMC rates.
  for (const duty of duties) {
    assert.ok(perFt("single-island", duty).cfm_per_ft > perFt("wall-canopy", duty).cfm_per_ft,
      `single island > wall canopy at ${duty}`);
  }
});
