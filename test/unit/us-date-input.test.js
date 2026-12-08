// US-order dates (MM/DD/YYYY) typed into the four date text boxes read the same
// as YYYY-MM-DD (added 2026-12-08; until then all four refused 12/08/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { usDateToIso } from "../../ui-fields.js";
import { computePerDiemInterest, compute1031Timeline } from "../../calc-realestate.js";
import { computeAmortization } from "../../calc-accounting.js";
import { computeSolarTimes } from "../../calc-field.js";

test("usDateToIso: M/D/YYYY becomes YYYY-MM-DD; anything else passes through untouched", () => {
  assert.equal(usDateToIso("12/8/2026"), "2026-12-08");
  assert.equal(usDateToIso(" 01/02/2027 "), "2027-01-02");
  assert.equal(usDateToIso("2026-12-08"), "2026-12-08");
  assert.equal(usDateToIso(null), null);
  assert.equal(usDateToIso("8/12/26"), "8/12/26", "a two-digit year is not guessed");
});

test("the four date boxes answer the same for 12/08/2026 and 2026-12-08", () => {
  const same = (f, a, b) => assert.deepEqual(f(a), f(b));
  same((d) => computePerDiemInterest({ loan_amount: 300000, annual_rate_pct: 6.5, closing_date_iso: d, day_count: "actual365" }), "12/08/2026", "2026-12-08");
  same((d) => compute1031Timeline({ sale_close_iso: d }), "12/08/2026", "2026-12-08");
  same((d) => computeAmortization({ principal: 200000, annual_rate_pct: 6, term_months: 360, first_payment_date: d }), "1/1/2027", "2027-01-01");
  same((d) => computeSolarTimes({ lat_deg: 40, lon_deg: -105, date_iso: d, tz_offset_hours: -7 }), "6/21/2026", "2026-06-21");
  assert.ok("error" in compute1031Timeline({ sale_close_iso: "13/45/2026" }), "an impossible US date is still refused");
});

test("magnetic declination's date reads MM/DD/YYYY the same as ISO", async () => {
  const { decimalYearFromIso } = await import("../../calc-field.js");
  assert.equal(decimalYearFromIso("7/2/2026"), decimalYearFromIso("2026-07-02"));
  assert.ok(Number.isNaN(decimalYearFromIso("2/30/2026")), "an impossible US date is still refused");
});
