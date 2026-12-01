// EPA RTCR routine-monitoring frequency table (calc-reliefwater.js).
//
// _RTCR_TABLE is the EPA Revised Total Coliform Rule table (40 CFR 141.857(b))
// giving the minimum routine total-coliform samples per month for a community
// water system by population served. A mutation screen
// (docs/table-mutation-screen.md) found 57 of its ~65 values held by no test.
// A wrong value tells a utility to under-sample -- a public-health compliance
// failure.
//
// Values authored here from 40 CFR 141.857(b), not copied from the code. The
// eCFR page itself redirected to an unblock host from this environment, but the
// table's structure and representative bands (1001-2500 -> 2, 3301-4100 -> 4,
// 4101-4900 -> 5, ... , 3,960,001+ -> 480) were confirmed against 40 CFR
// 141.857(b) via accessible reproductions and the EPA RTCR guidance.
//
// The table is a list of [population upper bound, samples/month]; the compute
// picks the first row whose upper bound is >= the population served (for
// populations over 1,000). So for each band, the population at its upper bound
// yields that band's count, and one more yields the next band's.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRtcrColiformSamples } from "../../calc-reliefwater.js";

// 40 CFR 141.857(b): [population upper bound, minimum routine samples per month].
const RTCR = [
  [2500, 2], [3300, 3], [4100, 4], [4900, 5], [5800, 6], [6700, 7], [7600, 8], [8500, 9],
  [12900, 10], [17200, 15], [21500, 20], [25000, 25], [33000, 30], [41000, 40], [50000, 50],
  [59000, 60], [70000, 70], [83000, 80], [96000, 90], [130000, 100], [220000, 120],
  [320000, 150], [450000, 180], [600000, 210], [780000, 240], [970000, 270], [1230000, 300],
  [1520000, 330], [1850000, 360], [2270000, 390], [3020000, 420], [3960000, 450],
];
const TOP_SAMPLES = 480; // 3,960,001 and above

const samplesAt = (pop) => computeRtcrColiformSamples({ population_served: pop }).routine_samples_per_month;

test("40 CFR 141.857(b): computeRtcrColiformSamples pins every monitoring band", () => {
  RTCR.forEach(([upper, samples], i) => {
    assert.equal(samplesAt(upper), samples, `population ${upper} -> ${samples}/month`);
    // One person over this band's upper bound steps to the next band's count.
    const next = i + 1 < RTCR.length ? RTCR[i + 1][1] : TOP_SAMPLES;
    assert.equal(samplesAt(upper + 1), next, `population ${upper + 1} -> ${next}/month`);
  });
  // The open-ended top band.
  assert.equal(samplesAt(5000000), TOP_SAMPLES, `population 5,000,000 -> ${TOP_SAMPLES}/month`);
});
