// IBC §2902 / IPC Table 403.1 minimum plumbing fixture count: value-pin
// (calc-construction.js).
//
// computePlumbingFixtureCount splits the occupant load in half between the sexes
// (§2902.1.1, overridable) and takes ceil(occupants-per-sex / ratio) per sex,
// rounded up. Water closets and lavatories use an optional two-tier schedule
// (ratio for the first tier occupants, a second ratio beyond); tier = 0 means a
// single ratio throughout. Drinking fountains = ceil(load / ratio); one service
// sink minimum. Only the generic bounds sweeps drove it; no test pinned the
// values. These relations are from the IBC, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePlumbingFixtureCount } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Business example (100 occupants, even split): 4 WC, 4 lav, 1 fountain", () => {
  const r = computePlumbingFixtureCount({ occupant_load: 100, wc_ratio: 25, wc_ratio_over: 50, wc_tier: 50, lav_ratio: 40, lav_ratio_over: 80, lav_tier: 80, fountain_ratio: 100, distribution: 0.5 });
  assert.equal(r.per_sex_a, 50, "half of 100 per sex");
  assert.equal(r.per_sex_b, 50);
  assert.equal(r.wc_a, 2, "50/25 = 2 WC per sex (within the first tier)");
  assert.equal(r.wc_total, 4, "4 water closets");
  assert.equal(r.lav_a, 2, "ceil(50/40) = 2 lav per sex");
  assert.equal(r.lav_total, 4, "4 lavatories");
  assert.equal(r.fountains, 1, "ceil(100/100) = 1 fountain");
  assert.equal(r.service_sinks, 1, "one service sink minimum");
});

test("Two-tier water closet: first 50 at 1:25, the rest at 1:50", () => {
  // 300 occupants, even split -> 150 per sex. ceil(50/25) + ceil(100/50) = 2 + 2 = 4 per sex.
  const r = computePlumbingFixtureCount({ occupant_load: 300, wc_ratio: 25, wc_ratio_over: 50, wc_tier: 50, lav_ratio: 40, lav_ratio_over: 80, lav_tier: 80, fountain_ratio: 100, distribution: 0.5 });
  assert.equal(r.per_sex_a, 150);
  assert.equal(r.wc_a, 4, "ceil(50/25) + ceil(100/50) = 4 per sex");
  assert.equal(r.wc_total, 8, "8 water closets");
  // Lavatory two-tier: ceil(80/40) + ceil(70/80) = 2 + 1 = 3 per sex.
  assert.equal(r.lav_a, 3, "ceil(80/40) + ceil(70/80) = 3 per sex");
  assert.equal(r.lav_total, 6, "6 lavatories");
});

test("Single-tier ratio (tier = 0) applies the first ratio throughout", () => {
  // A-2 restaurant 1:75, 300 occupants even split -> ceil(150/75) = 2 per sex = 4 total.
  const r = computePlumbingFixtureCount({ occupant_load: 300, wc_ratio: 75, wc_ratio_over: 0, wc_tier: 0, lav_ratio: 200, lav_ratio_over: 0, lav_tier: 0, fountain_ratio: 500, distribution: 0.5 });
  assert.equal(r.wc_total, 4, "1:75 throughout gives 4, not 0");
  assert.equal(r.lav_total, 2, "ceil(150/200) = 1 per sex = 2 lavatories");
  assert.equal(r.fountains, 1, "ceil(300/500) = 1");
});

test("Counts round up per sex and respect an uneven distribution", () => {
  // 70% one sex: 70 and 30 of 100. WC 1:25 single tier: ceil(70/25)=3, ceil(30/25)=2.
  const r = computePlumbingFixtureCount({ occupant_load: 100, wc_ratio: 25, wc_ratio_over: 0, wc_tier: 0, lav_ratio: 40, lav_ratio_over: 0, lav_tier: 0, fountain_ratio: 100, distribution: 0.7 });
  assert.ok(near(r.per_sex_a, 70), "70 of 100");
  assert.ok(near(r.per_sex_b, 30), "30 of 100");
  assert.equal(r.wc_a, 3, "ceil(70/25) = 3");
  assert.equal(r.wc_b, 2, "ceil(30/25) = 2");
  assert.equal(r.wc_total, 5, "rounding each sex before summing gives 5");
});

test("Non-positive load/ratios and an out-of-range distribution are refused", () => {
  assert.ok(computePlumbingFixtureCount({ occupant_load: 0 }).error, "zero load refused");
  assert.ok(computePlumbingFixtureCount({ occupant_load: 100, wc_ratio: 0 }).error, "zero WC ratio refused");
  assert.ok(computePlumbingFixtureCount({ occupant_load: 100, lav_ratio: 0 }).error, "zero lav ratio refused");
  assert.ok(computePlumbingFixtureCount({ occupant_load: 100, distribution: 1.5 }).error, "distribution over 1 refused");
});
