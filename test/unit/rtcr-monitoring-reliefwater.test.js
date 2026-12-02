// EPA RTCR routine coliform monitoring (relief-water copy): shape + anchor hold.
//
// _RTCR_TABLE (calc-reliefwater.js) is the EPA Revised Total Coliform Rule
// routine-monitoring schedule (40 CFR 141.857): the number of coliform samples
// per month by population served. The mutation screen
// (docs/table-mutation-screen.md) found 57 of its 65 numbers held by no test.
// This is a separate copy from the calc-water RTCR table, so it can drift on its
// own; too few samples is a monitoring-compliance failure.
//
// The exact per-bracket counts are the 40 CFR 141.857(a) values; this test holds
// the structure that the rule requires through computeRtcrColiformSamples: more
// people never means fewer samples, the schedule runs from the 2-per-month floor
// (for systems serving over 1,000) to the 480-per-month cap, and systems serving
// 1,000 or fewer use a different rule (0 here).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRtcrColiformSamples } from "../../calc-reliefwater.js";

const samplesFor = (population_served) =>
  computeRtcrColiformSamples({ population_served }).routine_samples_per_month;

test("RTCR: samples per month never decrease as population served rises", () => {
  const pops = [1500, 2500, 3300, 5800, 12900, 25000, 50000, 96000, 130000, 320000, 600000, 1230000, 1850000, 3020000, 3960000, 5000000];
  let prev = -1;
  for (const p of pops) {
    const s = samplesFor(p);
    assert.ok(s >= prev, `${p} served: ${s} samples/month fell below the smaller system (${prev})`);
    assert.ok(s > 0 && s <= 480, `${p} served: ${s} outside the (0, 480] schedule`);
    prev = s;
  }
});

test("RTCR: the schedule runs from the 2-per-month floor to the 480 cap", () => {
  assert.equal(samplesFor(1500), 2, "smallest applicable system is 2 samples/month");
  assert.equal(samplesFor(5000000), 480, "the largest systems cap at 480 samples/month");
  assert.equal(samplesFor(50000000), 480, "beyond the table the cap still holds");
});

test("RTCR: systems serving 1,000 or fewer are outside this routine table", () => {
  assert.equal(samplesFor(800), 0, "800 served: this routine table does not apply");
  assert.equal(samplesFor(1000), 0, "1,000 served: still below the applicability threshold");
});
