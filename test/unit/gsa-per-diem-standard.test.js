// GSA standard CONUS lodging rate: current-figure check (calc-cross.js).
//
// GSA_STANDARD_LODGING carries the standard CONUS per-diem lodging rate and the
// scheduled next-fiscal-year value, which computePerDiem rolls in on the
// effective date. A mutation screen (docs/table-mutation-screen.md) found its
// values held by no test. These are annual federal figures that go stale when
// GSA publishes a new rate, so this both pins them and documents the source.
//
// Verified against GSA Per Diem Bulletin FTR 27-01 (2026-12-01): the standard
// CONUS lodging rate is $110 for FY2026 and $113 for FY2027, effective
// 2026-10-01. Values authored from that bulletin, not copied from the code.
//
// A standard-rate state (one with no non-standard GSA rate) exercises the
// rollover: before the effective date it pays FY2026, on/after it pays FY2027.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePerDiem } from "../../calc-cross.js";

const FY2026_LODGING = 110;
const FY2027_LODGING = 113;
const FY2027_EFFECTIVE = "2026-10-01";
const STANDARD_STATE = "KS"; // Kansas uses the standard CONUS rate

const lodgingOn = (as_of) => computePerDiem({ state: STANDARD_STATE, type: "lodging", as_of }).rate_dollars;

test("GSA FTR 27-01: standard CONUS lodging is $110 (FY2026) then $113 (FY2027)", () => {
  // Day before the FY2027 effective date -> FY2026 rate.
  assert.equal(lodgingOn("2026-09-30"), FY2026_LODGING, "FY2026 standard lodging");
  // On and after the effective date -> FY2027 rate.
  assert.equal(lodgingOn(FY2027_EFFECTIVE), FY2027_LODGING, "FY2027 standard lodging on effective date");
  assert.equal(lodgingOn("2027-01-15"), FY2027_LODGING, "FY2027 standard lodging after effective date");
});
