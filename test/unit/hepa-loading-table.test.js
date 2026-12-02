// HEPA filter loading rates: bound + monotonic hold (calc-restoration.js).
//
// HEPA_LOADING holds the particulate loading rate (grams per CFM-hour) by
// category and a default filter capacity, used to estimate HEPA filter life on a
// restoration job. The mutation screen (docs/table-mutation-screen.md) found 2 of
// its 4 numbers held by no test. The code labels these "typical engineering
// values", so they are a convention rather than a single standard; the exact
// values are NOT value-pinned here. This test holds the structure through
// computeHEPALife: the rate rises with the particulate category, every value is
// positive and plausible, and a dirtier category shortens the filter's life.

import { test } from "node:test";
import assert from "node:assert/strict";

import { HEPA_LOADING, computeHEPALife } from "../../calc-restoration.js";

const CFM = 500, HOURS = 8;
// Recover the loading rate from grams_per_day = cfm * hours * rate.
const rateOf = (category) =>
  computeHEPALife({ cfm: CFM, hours_per_day: HOURS, particulate_category: category, job_days: 10 }).grams_per_day / (CFM * HOURS);
const lifeDays = (category) =>
  computeHEPALife({ cfm: CFM, hours_per_day: HOURS, particulate_category: category, job_days: 10 }).days;

test("HEPA loading rate rises low -> medium -> high, and is positive/plausible", () => {
  const low = rateOf("low"), med = rateOf("medium"), high = rateOf("high");
  assert.ok(low < med && med < high, `loading rate should rise with category (${low}, ${med}, ${high})`);
  for (const r of [low, med, high]) {
    assert.ok(r > 0 && r < 1, `loading rate ${r} outside (0, 1) g/CFM-hr`);
  }
});

test("HEPA default capacity is positive and in a plausible range", () => {
  assert.ok(HEPA_LOADING.default_capacity_grams > 100 && HEPA_LOADING.default_capacity_grams < 10000,
    `default capacity ${HEPA_LOADING.default_capacity_grams} g outside 100-10000`);
});

test("a dirtier particulate category shortens HEPA filter life", () => {
  assert.ok(lifeDays("low") > lifeDays("medium"), "low category lasts longer than medium");
  assert.ok(lifeDays("medium") > lifeDays("high"), "medium category lasts longer than high");
});
