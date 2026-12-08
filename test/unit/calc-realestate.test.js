// Unit tests for calc-realestate.js (spec-v12 Group X starter:
// X.4 LTV, X.3 DTI, X.1 PITI). Pure deterministic math over agency
// underwriting conventions (FNMA / FHA / VA).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeLTV, ltvExample,
  computeDTI, dtiExample,
  computePITI, pitiExample,
  compute1031Timeline, exchangeTimelineExample,
  computeSection121, section121Example,
  computePropertyTax, propertyTaxExample,
  computeCapRateDSCR, capRateExample,
  computeCashOnCash, cashOnCashExample,
  computeCommissionSplit, commissionSplitExample,
  computeAmortizationSchedule, amortizationExample,
  computeCostOfWaiting, costOfWaitingExample,
  computeClosingCosts, closingCostsExample,
  computeRentalWorksheet, rentalWorksheetExample,
  computeLoanLimits, loanLimitsExample,
  computeHudFmr, hudFmrExample,
  computeMortgagePointBreakeven, mortgagePointBreakevenExample,
  computePerDiemInterest, perDiemInterestExample,
  computeMortgageReserves, mortgageReservesExample,
  computeRentVsBuy, rentVsBuyExample,
  REALESTATE_RENDERERS,
} from "../../calc-realestate.js";

// Inline minimal shards for the X.8 / X.10 unit tests.
const LOAN_LIMITS_SHARD = {
  year: 2026,
  baseline: { conforming_one_unit_usd: 832750, fha_floor_one_unit_usd: 541287, fha_ceiling_one_unit_usd: 1249125, ceiling_high_cost_one_unit_usd: 1249125 },
  va: { full_entitlement_cap_removed_since: "2020-01-01" },
  high_cost_counties_one_unit: [
    { state: "CA", county_name: "San Francisco", county_fips: "06075", conforming_usd: 1249125, fha_usd: 1249125 },
    { state: "NY", county_name: "New York",      county_fips: "36061", conforming_usd: 1249125, fha_usd: 1249125 },
  ],
  unknown_county_message: "Unknown county; consult lender.",
};
const HUD_FMR_SHARD = {
  fiscal_year: 2026,
  areas: [
    { name: "San Francisco, CA HUD Metro FMR Area",                  state: "CA", fips: "06075", fmr_0br: 2485, fmr_1br: 2977, fmr_2br: 3604, fmr_3br: 4604, fmr_4br: 4772 },
    { name: "New York, NY HUD Metro FMR Area",                       state: "NY", fips: "36061", fmr_0br: 2529, fmr_1br: 2655, fmr_2br: 2910, fmr_3br: 3644, fmr_4br: 3959 },
  ],
  unknown_area_message: "Unknown FMR area; look up at huduser.gov.",
};

// --- X.4 LTV ---

test("computeLTV: 320k loan on 400k value = 80 percent, no PMI", () => {
  const r = computeLTV(ltvExample.inputs);
  assert.equal(r.ltv_percent, 80);
  assert.equal(r.pmi_required, false);
  assert.match(r.band, /conforming/);
});

test("computeLTV: LTV > 80 triggers PMI flag", () => {
  const r = computeLTV({ loan_amount: 380000, value: 400000 });
  assert.equal(r.ltv_percent, 95);
  assert.equal(r.pmi_required, true);
});

test("computeLTV: value of zero or negative is rejected", () => {
  assert.ok(computeLTV({ loan_amount: 100, value: 0 }).error);
  assert.ok(computeLTV({ loan_amount: 100, value: -1 }).error);
});

test("computeLTV: full ownership (no loan) is 0%", () => {
  const r = computeLTV({ loan_amount: 0, value: 500000 });
  assert.equal(r.ltv_percent, 0);
  assert.equal(r.pmi_required, false);
});

// --- X.3 DTI ---

test("computeDTI: $7500/mo income, $2100 housing, $600 debts -> 28/36 (passes all)", () => {
  const r = computeDTI(dtiExample.inputs);
  assert.ok(Math.abs(r.front_end_dti_percent - 28) < 1e-9, "front " + r.front_end_dti_percent);
  assert.ok(Math.abs(r.back_end_dti_percent - 36) < 1e-9, "back " + r.back_end_dti_percent);
  assert.equal(r.conventional_pass, true);
  assert.equal(r.fha_pass, true);
  assert.equal(r.va_pass, true);
});

test("computeDTI: the largest housing payment each program allows ($7,500 income, $600 debts)", () => {
  const r = computeDTI(dtiExample.inputs);
  assert.ok(Math.abs(r.max_housing_conventional - 2775) < 1e-9); // 0.45 x 7,500 - 600
  assert.ok(Math.abs(r.max_housing_fha - 2325) < 1e-9);          // min(0.31 x 7,500, 0.43 x 7,500 - 600)
  assert.ok(Math.abs(r.max_housing_va_loan - 2475) < 1e-9);           // 0.41 x 7,500 - 600
  // Heavy other debt: FHA binds on the back-end ratio, and no program leaves room below 0.
  const h = computeDTI({ gross_monthly_income: 5000, housing_payment: 0, other_monthly_debts: 1000 });
  assert.ok(Math.abs(h.max_housing_fha - 1150) < 1e-9);          // 2,150 - 1,000 < 1,550
  assert.equal(computeDTI({ gross_monthly_income: 2000, housing_payment: 0, other_monthly_debts: 1500 }).max_housing_va_loan, 0);
  // A payment exactly at the computed maximum passes that program.
  assert.equal(computeDTI({ gross_monthly_income: 7500, housing_payment: r.max_housing_va_loan, other_monthly_debts: 600 }).va_pass, true);
});

test("computeDTI: high housing payment fails FHA but may pass conventional with compensating factors", () => {
  // Front 32%, back 42% -> FHA fails front (31), conventional passes (36).
  const r = computeDTI({ gross_monthly_income: 7500, housing_payment: 2400, other_monthly_debts: 750 });
  assert.ok(Math.abs(r.front_end_dti_percent - 32) < 0.01);
  assert.ok(Math.abs(r.back_end_dti_percent - 42) < 0.01);
  assert.equal(r.fha_pass, false);  // front 32 > 31
  assert.equal(r.conventional_pass, true);  // 32 < 36 and 42 < 45
});

test("computeDTI: income of zero rejected", () => {
  assert.ok(computeDTI({ gross_monthly_income: 0, housing_payment: 0, other_monthly_debts: 0 }).error);
});

test("computeDTI: missing 'other debts' defaults to zero", () => {
  const r = computeDTI({ gross_monthly_income: 10000, housing_payment: 2500 });
  assert.ok(Math.abs(r.front_end_dti_percent - 25) < 1e-9);
  assert.ok(Math.abs(r.back_end_dti_percent - 25) < 1e-9);
});

// --- X.1 PITI ---

test("computePITI: 320k @ 6.5% for 30y + 4800 tax + 1800 ins -> P&I ~2022.62, PITI ~2572.62", () => {
  const r = computePITI(pitiExample.inputs);
  assert.ok(Math.abs(r.monthly_principal_and_interest - 2022.62) < 0.5,
    "P&I " + r.monthly_principal_and_interest);
  assert.equal(r.monthly_tax, 400);
  assert.equal(r.monthly_insurance, 150);
  assert.ok(Math.abs(r.piti - 2572.62) < 0.5, "PITI " + r.piti);
  assert.equal(r.term_months, 360);
});

test("computePITI: zero interest rate uses straight-line P&I = P/n", () => {
  const r = computePITI({
    principal: 120000, apr_percent: 0, term_years: 10,
    annual_property_tax: 0, annual_insurance: 0, monthly_hoa: 0, monthly_pmi: 0,
  });
  // 120000 / 120 months = 1000/mo straight line.
  assert.ok(Math.abs(r.monthly_principal_and_interest - 1000) < 0.001);
});

test("computePITI: HOA and PMI pass-through into total", () => {
  const r = computePITI({
    principal: 320000, apr_percent: 6.5, term_years: 30,
    annual_property_tax: 4800, annual_insurance: 1800,
    monthly_hoa: 250, monthly_pmi: 175,
  });
  assert.equal(r.monthly_hoa, 250);
  assert.equal(r.monthly_pmi, 175);
  assert.ok(Math.abs(r.piti_plus_hoa - (r.piti + 250 + 175)) < 0.001);
  // Annual = monthly total * 12.
  assert.ok(Math.abs(r.annual_total - r.piti_plus_hoa * 12) < 0.001);
});

test("computePITI: invalid principal / apr / term rejected", () => {
  assert.ok(computePITI({ principal: 0, apr_percent: 6, term_years: 30 }).error);
  assert.ok(computePITI({ principal: 1000, apr_percent: -1, term_years: 30 }).error);
  assert.ok(computePITI({ principal: 1000, apr_percent: 6, term_years: 0 }).error);
});

test("computePITI: 15-year amortization is significantly higher P&I than 30-year", () => {
  const same = { principal: 320000, apr_percent: 6.5, annual_property_tax: 0, annual_insurance: 0, monthly_hoa: 0, monthly_pmi: 0 };
  const thirty = computePITI({ ...same, term_years: 30 });
  const fifteen = computePITI({ ...same, term_years: 15 });
  assert.ok(fifteen.monthly_principal_and_interest > thirty.monthly_principal_and_interest * 1.3,
    "15y vs 30y P&I ratio: " + (fifteen.monthly_principal_and_interest / thirty.monthly_principal_and_interest));
});

// --- X.6 1031 exchange timeline ---

test("compute1031Timeline: 2026-03-01 sale -> 2026-04-15 ID + 2026-08-28 exchange", () => {
  const r = compute1031Timeline(exchangeTimelineExample.inputs);
  assert.equal(r.identification_deadline_iso, "2026-04-15");
  assert.equal(r.exchange_deadline_iso, "2026-08-28");
});

test("compute1031Timeline: April 15 of next year governs when 180-day falls later", () => {
  // Sale 2026-11-01 -> 180-day = 2027-04-30; April 15 next year = 2027-04-15 (earlier).
  const r = compute1031Timeline({ sale_close_iso: "2026-11-01" });
  assert.equal(r.april_15_governs, true);
  assert.equal(r.earliest_replacement_deadline_iso, "2027-04-15");
});

test("compute1031Timeline: 180-day governs when sale-close is early in the year", () => {
  // Sale 2026-01-15 -> 180-day = 2026-07-14; April 15 next year = 2027-04-15 (later).
  const r = compute1031Timeline({ sale_close_iso: "2026-01-15" });
  assert.equal(r.april_15_governs, false);
  assert.equal(r.earliest_replacement_deadline_iso, r.exchange_deadline_iso);
});

test("compute1031Timeline: invalid date format rejected", () => {
  assert.ok(compute1031Timeline({ sale_close_iso: "not a date" }).error);
  assert.ok(compute1031Timeline({ sale_close_iso: "2026/03/01" }).error);
});

// --- X.7 Section 121 ---

test("computeSection121: MFJ $430k gain, fully excluded by $500k cap", () => {
  const r = computeSection121(section121Example.inputs);
  assert.equal(r.realized_gain, 430000);
  assert.equal(r.exclusion_applied, 430000);
  assert.equal(r.taxable_gain, 0);
});

test("computeSection121: gain exceeding cap produces taxable balance", () => {
  // MFJ, gain $700k, cap $500k -> $200k taxable.
  const r = computeSection121({
    filing_status: "mfj", sale_price: 1000000, selling_costs: 0,
    purchase_price: 300000, improvements: 0,
    meets_two_of_five: true, has_nonqualified_use: false,
  });
  assert.equal(r.realized_gain, 700000);
  assert.equal(r.exclusion_applied, 500000);
  assert.equal(r.taxable_gain, 200000);
});

test("computeSection121: single filer caps at $250k", () => {
  const r = computeSection121({
    filing_status: "single", sale_price: 600000, selling_costs: 0,
    purchase_price: 200000, improvements: 0,
    meets_two_of_five: true, has_nonqualified_use: false,
  });
  assert.equal(r.exclusion_cap, 250000);
  assert.equal(r.exclusion_applied, 250000);
  assert.equal(r.taxable_gain, 150000);
});

test("computeSection121: failing the two-of-five test zeroes the exclusion + flags partial-§121(c)", () => {
  const r = computeSection121({
    filing_status: "mfj", sale_price: 850000, selling_costs: 45000,
    purchase_price: 300000, improvements: 75000,
    meets_two_of_five: false, has_nonqualified_use: false,
  });
  assert.equal(r.exclusion_applied, 0);
  assert.equal(r.taxable_gain, 430000);
  assert.ok(r.flags.some((f) => /two-of-five/i.test(f)));
});

test("computeSection121: non-qualified-use flag fires when reported", () => {
  const r = computeSection121({
    filing_status: "mfj", sale_price: 850000, selling_costs: 45000,
    purchase_price: 300000, improvements: 75000,
    meets_two_of_five: true, has_nonqualified_use: true,
  });
  assert.ok(r.flags.some((f) => /non-qualified-use/i.test(f)));
});

test("computeSection121: negative inputs rejected", () => {
  assert.ok(computeSection121({
    filing_status: "single", sale_price: -1, selling_costs: 0,
    purchase_price: 100000, improvements: 0, meets_two_of_five: true,
  }).error);
  assert.ok(computeSection121({
    filing_status: "weird", sale_price: 100, selling_costs: 0,
    purchase_price: 50, improvements: 0, meets_two_of_five: true,
  }).error);
});

// --- X.9 Property tax ---

test("computePropertyTax: $400k assessed, 15 mills, $25k exemption -> $5,625 annual / $468.75 monthly", () => {
  const r = computePropertyTax(propertyTaxExample.inputs);
  assert.equal(r.taxable_value, 375000);
  assert.equal(r.annual_tax, 5625);
  assert.equal(r.monthly_tax, 468.75);
});

test("computePropertyTax: effective rate matches annual_tax / assessed", () => {
  const r = computePropertyTax(propertyTaxExample.inputs);
  assert.ok(Math.abs(r.effective_rate_percent - (5625 / 400000) * 100) < 1e-9);
});

test("computePropertyTax: exemption larger than assessed clips to zero (not negative)", () => {
  const r = computePropertyTax({ assessed_value: 50000, mill_rate: 20, homestead_exemption: 100000 });
  assert.equal(r.taxable_value, 0);
  assert.equal(r.annual_tax, 0);
});

test("computePropertyTax: invalid inputs rejected", () => {
  assert.ok(computePropertyTax({ assessed_value: 0, mill_rate: 15, homestead_exemption: 0 }).error);
  assert.ok(computePropertyTax({ assessed_value: 400000, mill_rate: -1, homestead_exemption: 0 }).error);
});

// --- X.5 Cap rate + DSCR ---

test("computeCapRateDSCR: NOI $84k / value $1.2M -> 7.0% cap; with $60k debt service -> DSCR 1.40", () => {
  const r = computeCapRateDSCR(capRateExample.inputs);
  assert.ok(Math.abs(r.cap_rate_percent - 7) < 1e-9);
  assert.ok(Math.abs(r.dscr - 1.4) < 1e-9);
  assert.match(r.cap_band, /typical/);
  assert.match(r.dscr_band, /agency-acceptable/);
});

test("computeCapRateDSCR: no debt service returns null DSCR", () => {
  const r = computeCapRateDSCR({ noi_annual: 50000, property_value: 1000000 });
  assert.equal(r.dscr, null);
  assert.equal(r.dscr_band, null);
});

test("computeCapRateDSCR: cap-rate bands at the boundaries", () => {
  assert.match(computeCapRateDSCR({ noi_annual: 30000, property_value: 1000000 }).cap_band, /prime/);
  assert.match(computeCapRateDSCR({ noi_annual: 50000, property_value: 1000000 }).cap_band, /strong/);
  assert.match(computeCapRateDSCR({ noi_annual: 70000, property_value: 1000000 }).cap_band, /typical/);
  assert.match(computeCapRateDSCR({ noi_annual: 100000, property_value: 1000000 }).cap_band, /secondary/);
});

test("computeCapRateDSCR: invalid inputs rejected", () => {
  assert.ok(computeCapRateDSCR({ noi_annual: 50000, property_value: 0 }).error);
  assert.ok(computeCapRateDSCR({ noi_annual: -1, property_value: 1000000 }).error);
});

// --- X.11 Cash-on-cash ---

test("computeCashOnCash: $75k invested, $6,750 annual flow -> 9.0% / ~11.1 yr payback", () => {
  const r = computeCashOnCash(cashOnCashExample.inputs);
  assert.ok(Math.abs(r.cash_on_cash_percent - 9) < 1e-9);
  assert.ok(Math.abs(r.payback_years - 11.111) < 0.01);
  assert.match(r.band, /typical/);
});

test("computeCashOnCash: negative cash flow has band 'negative' and null payback", () => {
  const r = computeCashOnCash({ cash_invested: 100000, annual_pretax_cashflow: -5000 });
  assert.ok(r.cash_on_cash_percent < 0);
  assert.match(r.band, /negative/);
  assert.equal(r.payback_years, null);
});

test("computeCashOnCash: bands at boundaries", () => {
  assert.match(computeCashOnCash({ cash_invested: 100000, annual_pretax_cashflow: 3000 }).band, /weak/);
  assert.match(computeCashOnCash({ cash_invested: 100000, annual_pretax_cashflow: 7000 }).band, /typical/);
  assert.match(computeCashOnCash({ cash_invested: 100000, annual_pretax_cashflow: 12000 }).band, /strong/);
  assert.match(computeCashOnCash({ cash_invested: 100000, annual_pretax_cashflow: 20000 }).band, /value-add/);
});

test("computeCashOnCash: invalid inputs rejected", () => {
  assert.ok(computeCashOnCash({ cash_invested: 0, annual_pretax_cashflow: 5000 }).error);
  assert.ok(computeCashOnCash({ cash_invested: 100000, annual_pretax_cashflow: "x" }).error);
});

// --- X.14 Commission split ---

test("computeCommissionSplit: $500k @ 5% / 50% side / 80% split / $250 flat -> $9,750 agent net", () => {
  const r = computeCommissionSplit(commissionSplitExample.inputs);
  assert.equal(r.gross_commission, 25000);
  assert.equal(r.this_side_share, 12500);
  assert.equal(r.other_side_share, 12500);
  assert.equal(r.agent_pre_fee_share, 10000);
  assert.equal(r.brokerage_split_share, 2500);
  assert.equal(r.agent_net, 9750);
});

test("computeCommissionSplit: 100% agent split returns full this-side share minus flat fee", () => {
  const r = computeCommissionSplit({
    sale_price: 500000, total_commission_percent: 5,
    side_share_percent: 50, brokerage_split_to_agent_percent: 100,
    brokerage_flat_fee: 0,
  });
  assert.equal(r.agent_pre_fee_share, 12500);
  assert.equal(r.brokerage_split_share, 0);
  assert.equal(r.agent_net, 12500);
});

test("computeCommissionSplit: brokerage flat fee floors at zero (cannot make net negative)", () => {
  const r = computeCommissionSplit({
    sale_price: 100000, total_commission_percent: 3,
    side_share_percent: 50, brokerage_split_to_agent_percent: 50,
    brokerage_flat_fee: 10000,
  });
  // gross 3000, this side 1500, pre-fee 750; flat 10000 -> floored to 0.
  assert.equal(r.agent_net, 0);
});

test("computeCommissionSplit: invalid inputs rejected", () => {
  assert.ok(computeCommissionSplit({ sale_price: -1, total_commission_percent: 5, side_share_percent: 50, brokerage_split_to_agent_percent: 80 }).error);
  assert.ok(computeCommissionSplit({ sale_price: 100000, total_commission_percent: 30, side_share_percent: 50, brokerage_split_to_agent_percent: 80 }).error);
  assert.ok(computeCommissionSplit({ sale_price: 100000, total_commission_percent: 5, side_share_percent: 150, brokerage_split_to_agent_percent: 80 }).error);
});

test("all nine Group X renderers exposed in REALESTATE_RENDERERS", () => {
  for (const key of ["ltv", "dti", "piti", "exchange-1031-timeline", "section-121-exclusion", "property-tax", "cap-rate-dscr", "cash-on-cash", "commission-split"]) {
    assert.ok(typeof REALESTATE_RENDERERS[key] === "function", key + " must be registered");
  }
});

// --- X.2 Amortization schedule ---

test("computeAmortizationSchedule: $320k / 6.5% / 30 yr matches PITI P&I and total-interest hand calc", () => {
  const r = computeAmortizationSchedule(amortizationExample.inputs);
  assert.ok(Math.abs(r.monthly_principal_and_interest - 2022.62) < 0.01);
  assert.equal(r.scheduled_term_months, 360);
  assert.equal(r.actual_term_months, 360);
  assert.ok(Math.abs(r.total_interest - 408142.36) < 1);
  assert.ok(r.final_balance < 0.01);
});

test("computeAmortizationSchedule: extra principal accelerates payoff and reduces total interest", () => {
  const base = computeAmortizationSchedule({ principal: 320000, apr_percent: 6.5, term_years: 30, extra_monthly_principal: 0 });
  const fast = computeAmortizationSchedule({ principal: 320000, apr_percent: 6.5, term_years: 30, extra_monthly_principal: 200 });
  assert.ok(fast.actual_term_months < base.actual_term_months);
  assert.ok(fast.total_interest < base.total_interest);
  assert.ok(fast.months_saved > 0);
});

test("computeAmortizationSchedule: zero-rate loan amortizes linearly", () => {
  const r = computeAmortizationSchedule({ principal: 12000, apr_percent: 0, term_years: 1, extra_monthly_principal: 0 });
  assert.equal(r.monthly_principal_and_interest, 1000);
  assert.equal(r.total_interest, 0);
  assert.ok(Math.abs(r.total_paid - 12000) < 0.01);
});

test("computeAmortizationSchedule: sample-rows contain first, mid, and last with strictly decreasing balance", () => {
  const r = computeAmortizationSchedule(amortizationExample.inputs);
  assert.equal(r.sample_rows.length, 3);
  assert.equal(r.sample_rows[0].period, 1);
  assert.ok(r.sample_rows[2].balance < r.sample_rows[0].balance);
});

test("computeAmortizationSchedule: invalid inputs rejected", () => {
  assert.ok(computeAmortizationSchedule({ principal: 0, apr_percent: 6, term_years: 30 }).error);
  assert.ok(computeAmortizationSchedule({ principal: 100, apr_percent: 50, term_years: 30 }).error);
  assert.ok(computeAmortizationSchedule({ principal: 100, apr_percent: 6, term_years: 100 }).error);
  assert.ok(computeAmortizationSchedule({ principal: 100, apr_percent: 6, term_years: 30, extra_monthly_principal: -50 }).error);
});

// --- X.13 Cost of waiting ---

test("computeCostOfWaiting: 6.5 -> 7.5 on $320k / 30 yr adds ~ $214.86/mo P&I", () => {
  const r = computeCostOfWaiting(costOfWaitingExample.inputs);
  assert.ok(Math.abs(r.monthly_pi_now - 2022.62) < 0.05);
  assert.ok(Math.abs(r.monthly_pi_future - 2237.48) < 0.05);
  assert.ok(Math.abs(r.monthly_delta - 214.86) < 0.05);
  assert.equal(r.rate_delta_pct, 1);
});

test("computeCostOfWaiting: rate delta zero yields zero monthly delta", () => {
  const r = computeCostOfWaiting({ principal: 320000, current_rate_percent: 6.5, future_rate_percent: 6.5, term_years: 30 });
  assert.equal(r.monthly_delta, 0);
  assert.equal(r.total_interest_delta, 0);
});

test("computeCostOfWaiting: negative-delta (rate falls) yields negative monthly delta", () => {
  const r = computeCostOfWaiting({ principal: 320000, current_rate_percent: 7.5, future_rate_percent: 6.5, term_years: 30 });
  assert.ok(r.monthly_delta < 0);
  assert.ok(r.total_interest_delta < 0);
});

test("computeCostOfWaiting: invalid inputs rejected", () => {
  assert.ok(computeCostOfWaiting({ principal: -1, current_rate_percent: 6, future_rate_percent: 7, term_years: 30 }).error);
  assert.ok(computeCostOfWaiting({ principal: 100000, current_rate_percent: 50, future_rate_percent: 7, term_years: 30 }).error);
});

// --- X.15 Closing-cost estimator ---

test("computeClosingCosts: $400k / $320k loan / 0.4% transfer / 6.5% note yields positive mid-total ~ $10-15k", () => {
  const r = computeClosingCosts(closingCostsExample.inputs);
  assert.equal(r.items.length, 13);
  assert.ok(r.total_mid > 8000 && r.total_mid < 16000);
  assert.ok(r.total_low < r.total_mid && r.total_mid < r.total_high);
});

test("computeClosingCosts: transfer-tax line scales linearly with rate", () => {
  const lo = computeClosingCosts({ purchase_price: 400000, loan_amount: 320000, transfer_tax_rate_pct: 0, note_rate_pct: 0 });
  const hi = computeClosingCosts({ purchase_price: 400000, loan_amount: 320000, transfer_tax_rate_pct: 1, note_rate_pct: 0 });
  const lo_tt = lo.items.find((i) => i.key === "transfer_tax_state").mid;
  const hi_tt = hi.items.find((i) => i.key === "transfer_tax_state").mid;
  assert.equal(lo_tt, 0);
  assert.ok(Math.abs(hi_tt - 4000) < 0.01); // 1% of $400k.
});

test("computeClosingCosts: prepaid interest is loan * rate / 365 * 15 days at mid", () => {
  const r = computeClosingCosts({ purchase_price: 400000, loan_amount: 365000, transfer_tax_rate_pct: 0, note_rate_pct: 5 });
  // daily = 365000 * 0.05 / 365 = 50. 15 days = 750.
  const pi = r.items.find((i) => i.key === "prepaid_interest").mid;
  assert.ok(Math.abs(pi - 750) < 0.01);
});

test("computeClosingCosts: mid as percent of price falls in the 2-5% common range for typical inputs", () => {
  const r = computeClosingCosts(closingCostsExample.inputs);
  assert.ok(r.total_pct_of_price_mid >= 1.5 && r.total_pct_of_price_mid <= 6.5);
});

test("computeClosingCosts: loan > price rejected", () => {
  assert.ok(computeClosingCosts({ purchase_price: 300000, loan_amount: 400000, transfer_tax_rate_pct: 0, note_rate_pct: 6 }).error);
});

test("computeClosingCosts: invalid inputs rejected", () => {
  assert.ok(computeClosingCosts({ purchase_price: 0, loan_amount: 0, transfer_tax_rate_pct: 0, note_rate_pct: 0 }).error);
  assert.ok(computeClosingCosts({ purchase_price: 400000, loan_amount: 320000, transfer_tax_rate_pct: 10, note_rate_pct: 6 }).error);
});

test("all twelve Group X renderers exposed in REALESTATE_RENDERERS after X.2 / X.13 / X.15", () => {
  for (const key of ["amortization-schedule", "cost-of-waiting", "closing-costs"]) {
    assert.ok(typeof REALESTATE_RENDERERS[key] === "function", key + " must be registered");
  }
});

// --- X.12 Rental worksheet ---

test("computeRentalWorksheet: $2200 monthly / 5% vacancy / $9,612 operating expenses -> NOI $15,468", () => {
  const r = computeRentalWorksheet(rentalWorksheetExample.inputs);
  assert.equal(r.gross_rent_annual, 26400);
  assert.ok(Math.abs(r.effective_gross_income - 25080) < 0.01);
  assert.ok(Math.abs(r.total_expenses - 19412) < 0.01);
  assert.ok(Math.abs(r.NOI - 15468) < 0.01);
});

test("computeRentalWorksheet: taxable income = EGI - all expenses - depreciation (passive loss when negative)", () => {
  const r = computeRentalWorksheet(rentalWorksheetExample.inputs);
  assert.ok(Math.abs(r.taxable_rental_income - (25080 - 19412 - 9200)) < 0.01);
  assert.ok(r.taxable_rental_income < 0);
});

test("computeRentalWorksheet: cap rate and CoC populated when property_value and cash_invested supplied", () => {
  const r = computeRentalWorksheet(rentalWorksheetExample.inputs);
  assert.ok(Math.abs(r.cap_rate_pct - 4.834) < 0.01);
  assert.ok(Math.abs(r.cash_on_cash_pct - 7.085) < 0.01);
});

test("computeRentalWorksheet: cap rate null when no property_value supplied", () => {
  const r = computeRentalWorksheet({ ...rentalWorksheetExample.inputs, property_value: 0 });
  assert.equal(r.cap_rate_pct, null);
});

// X.5 income-method valuation: gross rent multiplier + implied value.
test("computeRentalWorksheet: GRM = property_value / annual gross rent (320000 / 26400 = 12.121)", () => {
  const r = computeRentalWorksheet(rentalWorksheetExample.inputs);
  assert.ok(Math.abs(r.grm - 12.1212) < 0.001, "grm");
  // GRM is null without a property value (price-free worksheet still computes NOI).
  assert.equal(computeRentalWorksheet({ ...rentalWorksheetExample.inputs, property_value: 0 }).grm, null);
});

test("computeRentalWorksheet: value at a market GRM = market_grm x annual gross rent", () => {
  const r = computeRentalWorksheet({ ...rentalWorksheetExample.inputs, market_grm: 10 });
  // 10 x 26400 = 264000.
  assert.ok(Math.abs(r.value_at_market_grm - 264000) < 1e-6);
  // Null when no market GRM is supplied.
  assert.equal(computeRentalWorksheet(rentalWorksheetExample.inputs).value_at_market_grm, null);
});

test("computeRentalWorksheet: expense ratio = operating expenses / EGI", () => {
  const r = computeRentalWorksheet(rentalWorksheetExample.inputs);
  // 9612 / 25080 = 38.3% (interest is financing, not operating).
  assert.ok(Math.abs(r.expense_ratio_pct - 38.33) < 0.05);
});

test("computeRentalWorksheet: 15 expense rows enumerated even when many are zero", () => {
  const r = computeRentalWorksheet({ monthly_rent: 1000 });
  assert.equal(r.expense_rows.length, 15);
  assert.equal(r.total_expenses, 0);
});

test("computeRentalWorksheet: invalid (negative) inputs rejected", () => {
  assert.ok(computeRentalWorksheet({ monthly_rent: -100 }).error);
  assert.ok(computeRentalWorksheet({ monthly_rent: 1000, insurance: -50 }).error);
  assert.ok(computeRentalWorksheet({ monthly_rent: 1000, vacancy_pct: 150 }).error);
});

test("all thirteen Group X renderers exposed in REALESTATE_RENDERERS after X.12", () => {
  assert.ok(typeof REALESTATE_RENDERERS["rental-worksheet"] === "function");
});

// --- X.8 FHA / VA / conforming loan limits ---

test("computeLoanLimits: San Francisco by name returns the high-cost ceiling", () => {
  const r = computeLoanLimits({ ...loanLimitsExample.inputs, shard: LOAN_LIMITS_SHARD });
  assert.equal(r.kind, "high_cost");
  assert.equal(r.conforming_one_unit_usd, 1249125);
  assert.equal(r.county, "San Francisco");
});

test("computeLoanLimits: FIPS lookup wins over name", () => {
  const r = computeLoanLimits({ county_fips: "36061", shard: LOAN_LIMITS_SHARD });
  assert.equal(r.county, "New York");
  assert.equal(r.kind, "high_cost");
});

test("computeLoanLimits: unknown county falls back to baseline + advisory", () => {
  const r = computeLoanLimits({ state: "TX", county_name: "Some Rural County", shard: LOAN_LIMITS_SHARD });
  assert.equal(r.kind, "baseline");
  assert.equal(r.conforming_one_unit_usd, 832750);
  assert.equal(r.fha_one_unit_usd, 541287);
  assert.match(r.advisory, /consult lender/i);
});

// THE PROSE WAS RIGHT AND THE ARITHMETIC WAS NOT.
//
// Only a sample of high-cost counties is bundled, so an unbundled county falls
// back to the baseline -- and the baseline is not one figure. 12 U.S.C.
// 1454(a)(2) lets the limits "be increased by not to exceed 50 per centum" for
// Alaska, Guam, Hawaii and the Virgin Islands, and FHFA grants the full
// increase, which lands on the same figure as the high-cost ceiling. (The
// statute's own "150 percent" is a different clause -- a cap on the median-price
// increase available anywhere -- so it is the 50% increase that applies here;
// read on law.cornell.edu and the GPO 2023 edition on 2026-11-26.)
// Until 2026-11-26 every unbundled county in those four got
// the CONTIGUOUS figure: Kauai, Hawaii County, Fairbanks and Juneau answered
// $855,400 against a true $1,283,100, understating the limit by $427,700.
//
// THREE surfaces stated the rule while the code did something else -- the
// shard's `source` provenance, its `unknown_county_message` advisory, and the
// page citation. So the gate below reads the rule off the shipped shard's own
// prose rather than restating it, and a shard that stops claiming it stops
// demanding it.
test("computeLoanLimits: Alaska and Hawaii fall back to the 150% ceiling, not the contiguous baseline", () => {
  const ceiling = LOAN_LIMITS_SHARD.baseline.ceiling_high_cost_one_unit_usd;
  const national = LOAN_LIMITS_SHARD.baseline.conforming_one_unit_usd;
  assert.notEqual(ceiling, national, "the fixture must distinguish the two, or this test proves nothing");

  for (const state of ["AK", "HI", "GU", "VI"]) {
    const r = computeLoanLimits({ state, county_name: "Not A Bundled County", shard: LOAN_LIMITS_SHARD });
    assert.equal(r.kind, "baseline");
    assert.equal(r.special_area, true, `${state} is a 150% area`);
    assert.equal(r.conforming_one_unit_usd, ceiling, `${state} takes the ceiling as its conforming baseline`);
    assert.match(r.source, /50% increase/, "and the answer says why it is higher");
    assert.match(r.source, /Virgin Islands/, "naming the four areas the statute names");
  }

  // The contiguous states are untouched, which is the half that must not move.
  for (const state of ["TX", "FL", "OH", "PR"]) {
    const r = computeLoanLimits({ state, county_name: "Not A Bundled County", shard: LOAN_LIMITS_SHARD });
    assert.equal(r.special_area, false, `${state} is not a 150% area (Puerto Rico is contiguous-baseline)`);
    assert.equal(r.conforming_one_unit_usd, national);
    assert.doesNotMatch(r.source, /50% increase/, "and a contiguous answer does not claim the increase");
  }

  // FHA is deliberately NOT given the same treatment: HUD sets those county by
  // county in these areas, and the bundled Anchorage row carries the ordinary
  // floor. Asserted so a later "consistency" change has to argue with it.
  const ak = computeLoanLimits({ state: "AK", county_name: "Not A Bundled County", shard: LOAN_LIMITS_SHARD });
  assert.equal(ak.fha_one_unit_usd, LOAN_LIMITS_SHARD.baseline.fha_floor_one_unit_usd);
});

test("computeLoanLimits: a bundled special-area county keeps its OWN published value", async () => {
  const { readFileSync } = await import("node:fs");
  // Maui's published one-unit figure is above the ceiling, so the fallback must
  // never be allowed to overwrite a per-county match.
  const shard = JSON.parse(readFileSync(new URL("../../data/realestate/loan-limits.json", import.meta.url), "utf8"));
  const maui = shard.high_cost_counties_one_unit.find((c) => c.county_fips === "15009");
  assert.ok(maui, "Maui is bundled");
  const r = computeLoanLimits({ state: "HI", county_name: "Maui", shard });
  assert.equal(r.kind, "high_cost");
  assert.equal(r.conforming_one_unit_usd, maui.conforming_usd);
  assert.notEqual(r.conforming_one_unit_usd, shard.baseline.ceiling_high_cost_one_unit_usd);
});

test("computeLoanLimits: the shipped shard's own prose and its arithmetic agree", async () => {
  const { readFileSync } = await import("node:fs");
  const shard = JSON.parse(readFileSync(new URL("../../data/realestate/loan-limits.json", import.meta.url), "utf8"));
  // The rule is read off the shard, not restated here. Both prose fields have
  // carried it since the 2027 refresh; if a future shard drops the claim this
  // test stops demanding the behaviour, which is the point.
  const prose = String(shard.source || "") + " " + String(shard.unknown_county_message || "");
  const claimsRule = /Alaska/i.test(prose) && /ceiling/i.test(prose);
  assert.ok(claimsRule, "the shipped shard states the Alaska / Hawaii ceiling rule");

  const ceiling = shard.baseline.ceiling_high_cost_one_unit_usd;
  for (const state of ["AK", "HI"]) {
    const r = computeLoanLimits({ state, county_name: "No Such County", shard });
    assert.equal(
      r.conforming_one_unit_usd, ceiling,
      `the shard's prose says ${state} receives the ceiling as its conforming baseline, so the compute must return it`,
    );
  }
  // And the national figure is still what a contiguous county gets, so the two
  // branches are genuinely different numbers on the shipped data too.
  const tx = computeLoanLimits({ state: "TX", county_name: "No Such County", shard });
  assert.equal(tx.conforming_one_unit_usd, shard.baseline.conforming_one_unit_usd);
  assert.notEqual(tx.conforming_one_unit_usd, ceiling);
});

test("computeLoanLimits: VA note carries the 2020 cap-removal date", () => {
  const r = computeLoanLimits({ ...loanLimitsExample.inputs, shard: LOAN_LIMITS_SHARD });
  assert.match(r.va_note, /2020-01-01/);
});

test("computeLoanLimits: missing shard rejected", () => {
  assert.ok(computeLoanLimits({ state: "CA" }).error);
});

// --- X.10 HUD FMR ---

test("computeHudFmr: San Francisco area matches and returns 2BR FMR 3604", () => {
  // 3604 is HUD's published FY2026 two-bedroom FMR for the San Francisco, CA
  // HUD Metro FMR Area. It read 3553 under the OMB CBSA name
  // "San Francisco-Oakland-Berkeley", which HUD does not use as an FMR area --
  // see the pin in verified-on-ledger.test.js.
  const r = computeHudFmr({ ...hudFmrExample.inputs, shard: HUD_FMR_SHARD });
  assert.equal(r.kind, "matched");
  assert.equal(r.fmr_2br, 3604);
});

// The inline double above is a copy of two shipped rows. That copy is exactly
// why nobody ever checked the real numbers: both mirrors agreed with each other
// and with nothing HUD publishes. Pin the double to the shard so it cannot
// drift again.
test("computeHudFmr: the inline shard double matches the shipped shard", async () => {
  const { readFile } = await import("node:fs/promises");
  const { resolve, dirname } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const shipped = JSON.parse(await readFile(resolve(root, "data/realestate/hud-fmr.json"), "utf8"));
  assert.equal(HUD_FMR_SHARD.fiscal_year, shipped.fiscal_year);
  for (const row of HUD_FMR_SHARD.areas) {
    const real = shipped.areas.find((a) => a.fips === row.fips);
    assert.ok(real, row.fips + " is not in the shipped shard");
    for (const k of ["name", "state", "fmr_0br", "fmr_1br", "fmr_2br", "fmr_3br", "fmr_4br"]) {
      assert.equal(row[k], real[k], row.fips + " " + k);
    }
  }
});

test("computeHudFmr: the shipped FY2027 block takes over on its 2026-10-01 effective date", async () => {
  // HUD FY27_FMRs.xlsx (huduser.gov, read 2026-09-25): San Francisco 2BR $3,697; Chicago 2BR $2,011.
  const { readFile } = await import("node:fs/promises");
  const { resolve, dirname } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const shipped = JSON.parse(await readFile(resolve(root, "data/realestate/hud-fmr.json"), "utf8"));
  assert.equal(shipped.next.fiscal_year, 2027);
  assert.equal(shipped.next.effective, "2026-10-01");
  assert.equal(Object.keys(shipped.next.rents_0_to_4br).length, shipped.areas.length);
  const before = computeHudFmr({ shard: shipped, fips: "06075", as_of: "2026-09-30" });
  const after = computeHudFmr({ shard: shipped, fips: "06075", as_of: "2026-10-01" });
  assert.equal(before.fiscal_year, 2026); assert.equal(before.fmr_2br, 3604);
  assert.equal(after.fiscal_year, 2027); assert.equal(after.fmr_2br, 3697);
  assert.equal(computeHudFmr({ shard: shipped, fips: "17031", as_of: "2026-10-01" }).fmr_2br, 2011);
});

test("computeHudFmr: FIPS lookup wins over name", () => {
  const r = computeHudFmr({ fips: "36061", shard: HUD_FMR_SHARD });
  assert.equal(r.state, "NY");
  assert.equal(r.fmr_1br, 2655);
});

test("computeHudFmr: state-only fallback returns the first matched area in that state", () => {
  const r = computeHudFmr({ state: "CA", shard: HUD_FMR_SHARD });
  assert.equal(r.kind, "matched");
  assert.equal(r.state, "CA");
});

test("computeHudFmr: unknown state -> unknown area with advisory", () => {
  const r = computeHudFmr({ state: "ZZ", shard: HUD_FMR_SHARD });
  assert.equal(r.kind, "unknown");
  assert.match(r.advisory, /huduser\.gov/i);
});

test("computeHudFmr: missing shard rejected", () => {
  assert.ok(computeHudFmr({ state: "CA" }).error);
});

// --- X.1 Mortgage discount-point break-even ---

test("computeMortgagePointBreakeven: $300k 7.0->6.5 / 2 points -> ~60-mo break-even (worked example)", () => {
  const r = computeMortgagePointBreakeven(mortgagePointBreakevenExample.inputs);
  assert.ok(Math.abs(r.break_even_months - 60.178) < 0.05);
  assert.ok(Math.abs(r.point_cost - 6000) < 1e-9);
});

test("computeMortgagePointBreakeven: monthly savings is base payment minus points payment", () => {
  const r = computeMortgagePointBreakeven({ loan_amount: 300000, base_rate_pct: 7.0, points_rate_pct: 6.5, point_cost_pct: 2, term_years: 30 });
  assert.ok(Math.abs(r.monthly_savings - (r.payment_base - r.payment_points)) < 1e-9);
  assert.ok(r.payment_base > r.payment_points);
});

test("computeMortgagePointBreakeven: holding past break-even is worth it; before is not", () => {
  const inp = { loan_amount: 300000, base_rate_pct: 7.0, points_rate_pct: 6.5, point_cost_pct: 2, term_years: 30 };
  assert.match(computeMortgagePointBreakeven({ ...inp, holding_years: 7 }).verdict, /Worth it/);
  assert.match(computeMortgagePointBreakeven({ ...inp, holding_years: 3 }).verdict, /Not worth it/);
});

test("computeMortgagePointBreakeven: break-even scales with point cost", () => {
  const lo = computeMortgagePointBreakeven({ loan_amount: 300000, base_rate_pct: 7.0, points_rate_pct: 6.5, point_cost_pct: 1, term_years: 30 });
  const hi = computeMortgagePointBreakeven({ loan_amount: 300000, base_rate_pct: 7.0, points_rate_pct: 6.5, point_cost_pct: 2, term_years: 30 });
  assert.ok(Math.abs(hi.break_even_months - 2 * lo.break_even_months) < 1e-6);
});

test("computeMortgagePointBreakeven: rejects points rate not below base, non-positive loan, zero point cost", () => {
  assert.ok(computeMortgagePointBreakeven({ loan_amount: 300000, base_rate_pct: 6.5, points_rate_pct: 6.5, point_cost_pct: 1, term_years: 30 }).error);
  assert.ok(computeMortgagePointBreakeven({ loan_amount: -1, base_rate_pct: 7, points_rate_pct: 6, point_cost_pct: 1, term_years: 30 }).error);
  assert.ok(computeMortgagePointBreakeven({ loan_amount: 300000, base_rate_pct: 7, points_rate_pct: 6, point_cost_pct: 0, term_years: 30 }).error);
});

test("computeMortgagePointBreakeven: term above 30 years flags", () => {
  assert.ok(computeMortgagePointBreakeven({ loan_amount: 300000, base_rate_pct: 7, points_rate_pct: 6, point_cost_pct: 1, term_years: 40 }).flags.length >= 1);
});

// --- X.3 Per-diem prorated interest at closing ---

test("computePerDiemInterest: $300k @ 6.0%, close 2026-06-15, Actual/365 -> $789.04 (worked example)", () => {
  const r = computePerDiemInterest(perDiemInterestExample.inputs);
  assert.ok(Math.abs(r.prepaid_interest - 789.0410959) < 1e-3);
  assert.strictEqual(r.days_to_eom, 16);
});

test("computePerDiemInterest: daily interest = loan * rate / basis", () => {
  const r = computePerDiemInterest({ loan_amount: 300000, annual_rate_pct: 6.0, closing_date_iso: "2026-06-15", day_count: "actual365" });
  assert.ok(Math.abs(r.daily_interest - 300000 * 0.06 / 365) < 1e-9);
});

test("computePerDiemInterest: Actual/360 uses a 360-day basis", () => {
  const r = computePerDiemInterest({ loan_amount: 300000, annual_rate_pct: 6.0, closing_date_iso: "2026-06-15", day_count: "actual360" });
  assert.strictEqual(r.basis, 360);
  assert.ok(Math.abs(r.daily_interest - 300000 * 0.06 / 360) < 1e-9);
});

test("computePerDiemInterest: closing on the last day of the month is one prepaid day", () => {
  assert.strictEqual(computePerDiemInterest({ loan_amount: 300000, annual_rate_pct: 6.0, closing_date_iso: "2026-06-30" }).days_to_eom, 1);
  // February leap-year length handled by the calendar.
  assert.strictEqual(computePerDiemInterest({ loan_amount: 100000, annual_rate_pct: 5, closing_date_iso: "2024-02-01" }).days_to_eom, 29);
});

test("computePerDiemInterest: defaults to Actual/365 when no convention given", () => {
  assert.strictEqual(computePerDiemInterest({ loan_amount: 100000, annual_rate_pct: 5, closing_date_iso: "2026-06-15" }).basis, 365);
});

test("computePerDiemInterest: rejects malformed and out-of-range dates and non-positive loan", () => {
  // US order (06/15/2026) is accepted since 2026-12-08; a day-first date is an impossible month, and a two-digit year is not guessed.
  assert.ok(computePerDiemInterest({ loan_amount: 300000, annual_rate_pct: 6, closing_date_iso: "15/06/2026" }).error);
  assert.ok(computePerDiemInterest({ loan_amount: 300000, annual_rate_pct: 6, closing_date_iso: "06/15/26" }).error);
  assert.ok(computePerDiemInterest({ loan_amount: 300000, annual_rate_pct: 6, closing_date_iso: "2026-02-30" }).error);
  assert.ok(computePerDiemInterest({ loan_amount: 0, annual_rate_pct: 6, closing_date_iso: "2026-06-15" }).error);
});

// --- X.4 Reserves requirement (months of PITI) ---

test("computeMortgageReserves: $2,500 PITI x 6 mo, $20k liquid + 60% of $30k -> $23k surplus (worked example)", () => {
  const r = computeMortgageReserves(mortgageReservesExample.inputs);
  assert.ok(Math.abs(r.required - 15000) < 1e-9);
  assert.ok(Math.abs(r.eligible - 38000) < 1e-9);
  assert.ok(Math.abs(r.delta - 23000) < 1e-9 && r.meets === true);
});

test("computeMortgageReserves: required is PITI times months", () => {
  const r = computeMortgageReserves({ piti_monthly: 1800, reserves_months: 4, liquid_assets: 0 });
  assert.ok(Math.abs(r.required - 7200) < 1e-9);
});

test("computeMortgageReserves: retirement counted at the allowable percent", () => {
  const r = computeMortgageReserves({ piti_monthly: 1000, reserves_months: 2, liquid_assets: 0, retirement_balance: 50000, retirement_allowable_pct: 60 });
  assert.ok(Math.abs(r.eligible_retirement - 30000) < 1e-9);
  assert.ok(Math.abs(r.eligible - 30000) < 1e-9);
});

test("computeMortgageReserves: shortfall flips meets to false", () => {
  const r = computeMortgageReserves({ piti_monthly: 3000, reserves_months: 6, liquid_assets: 5000 });
  assert.ok(r.delta < 0 && r.meets === false);
});

test("computeMortgageReserves: above-24-month requirement flags", () => {
  assert.ok(computeMortgageReserves({ piti_monthly: 1000, reserves_months: 30, liquid_assets: 0 }).flags.length >= 1);
});

test("computeMortgageReserves: rejects non-positive PITI and out-of-range retirement percent", () => {
  assert.ok(computeMortgageReserves({ piti_monthly: 0, reserves_months: 6, liquid_assets: 1000 }).error);
  assert.ok(computeMortgageReserves({ piti_monthly: 2500, reserves_months: 6, liquid_assets: 1000, retirement_allowable_pct: 150 }).error);
});

test("all eighteen Group X renderers exposed in REALESTATE_RENDERERS (X.1 / X.3 / X.4 added)", () => {
  for (const key of ["loan-limits", "hud-fmr", "mortgage-point-breakeven", "per-diem-interest", "mortgage-reserves"]) {
    assert.ok(typeof REALESTATE_RENDERERS[key] === "function", key + " must be registered");
  }
});

// --- X.2 Rent vs buy NPV (spec-v17) ---

test("computeRentVsBuy: $400k/$80k down/6.5% worked example -> PV_buy 158759.65, PV_rent 166256.12, buying cheaper, break-even year 6", () => {
  const r = computeRentVsBuy(rentVsBuyExample.inputs);
  assert.ok(Math.abs(r.monthly_pi - 2022.6176751774892) < 1e-6);
  assert.ok(Math.abs(r.annual_ownership - 34871.41210212987) < 1e-6);
  assert.ok(Math.abs(r.npv_buy - 158759.65370416635) < 1e-3);
  assert.ok(Math.abs(r.npv_rent - 166256.11916440458) < 1e-3);
  assert.ok(Math.abs(r.difference - (r.npv_buy - r.npv_rent)) < 1e-9);
  assert.ok(r.difference < 0);
  assert.strictEqual(r.break_even_years, 6);
  assert.match(r.verdict, /Buying is cheaper/);
});

test("computeRentVsBuy: net-sale identity and the rate / appreciation defaults", () => {
  const r = computeRentVsBuy(rentVsBuyExample.inputs);
  assert.ok(Math.abs(r.home_value_N - 400000 * Math.pow(1.03, 7)) < 1e-6);
  assert.ok(Math.abs(r.net_sale - (r.home_value_N - 0.06 * r.home_value_N - r.loan_balance_N)) < 1e-6);
  // Blank optional rate fields fall back to the documented defaults.
  const def = computeRentVsBuy({ ...rentVsBuyExample.inputs, appreciation_pct: "", rent_inflation_pct: "", investment_return_pct: "", selling_cost_pct: "" });
  assert.ok(Math.abs(def.npv_buy - r.npv_buy) < 1e-6);
  assert.ok(Math.abs(def.npv_rent - r.npv_rent) < 1e-6);
});

test("computeRentVsBuy: a high-rent / low-appreciation market favors buying; a short hold favors renting", () => {
  // Short hold (1 yr) with high transaction cost: renting wins (selling
  // costs are not recovered over one year of small principal paydown).
  const shortHold = computeRentVsBuy({ ...rentVsBuyExample.inputs, holding_years: 1 });
  assert.ok(shortHold.difference > 0, "renting cheaper over a 1-yr hold");
  assert.match(shortHold.verdict, /Renting is cheaper/);
  // Zero-interest mortgage still produces a finite, ordered result.
  const zero = computeRentVsBuy({ ...rentVsBuyExample.inputs, mortgage_rate_pct: 0 });
  assert.ok(Number.isFinite(zero.npv_buy) && Number.isFinite(zero.npv_rent));
});

test("computeRentVsBuy: invalid inputs rejected", () => {
  assert.ok(computeRentVsBuy({ ...rentVsBuyExample.inputs, purchase_price: 0 }).error);
  assert.ok(computeRentVsBuy({ ...rentVsBuyExample.inputs, down_payment: 500000 }).error);
  assert.ok(computeRentVsBuy({ ...rentVsBuyExample.inputs, rent_monthly: 0 }).error);
  assert.ok(computeRentVsBuy({ ...rentVsBuyExample.inputs, holding_years: 0 }).error);
  assert.ok(computeRentVsBuy({ ...rentVsBuyExample.inputs, holding_years: 40 }).error);
  assert.ok(computeRentVsBuy({ ...rentVsBuyExample.inputs, mortgage_rate_pct: 35 }).error);
  assert.ok(computeRentVsBuy({ ...rentVsBuyExample.inputs, investment_return_pct: 40 }).error);
});

test("all nineteen Group X renderers exposed in REALESTATE_RENDERERS after X.2 rent-vs-buy (spec-v17)", () => {
  for (const key of ["mortgage-reserves", "rent-vs-buy", "cap-rate-dscr"]) {
    assert.ok(typeof REALESTATE_RENDERERS[key] === "function", key + " must be registered");
  }
});

// The shipped shard, not a fixture. The bundled file claimed year 2026 and
// verified_on 2026-05-16 while carrying the 2025 baseline throughout -- $806,500
// conforming, $524,225 FHA floor, a $1,209,750 ceiling. A stamped verification
// date is not evidence the values were checked, so pin the published 2026 ones.
test("loan-limits: the shipped shard carries the published 2027 FHFA conforming baseline", async () => {
  const { readFile } = await import("node:fs/promises");
  const { resolve, dirname } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const shard = JSON.parse(await readFile(resolve(root, "data/realestate/loan-limits.json"), "utf8"));
  // FHFA announced the 2027 values 2026-11-24; read 2026-11-25 from
  // fullcountyloanlimitlist2027_hera-based_final_flat.csv, where this tuple is
  // the modal value across 3,235 counties (3,071 of them).
  assert.equal(shard.year, 2027);
  assert.equal(shard.conforming_year, 2027);
  assert.equal(shard.baseline.conforming_one_unit_usd, 855400);
  assert.equal(shard.baseline.conforming_two_unit_usd, 1095250);
  assert.equal(shard.baseline.conforming_three_unit_usd, 1323900);
  assert.equal(shard.baseline.conforming_four_unit_usd, 1645350);
  assert.equal(
    shard.baseline.ceiling_high_cost_one_unit_usd,
    Math.round(shard.baseline.conforming_one_unit_usd * 1.5),
  );
  assert.equal(shard.baseline.ceiling_high_cost_one_unit_usd, 1283100);
  // HUD sets the FHA floor at 65% and the ceiling at 150% of the conforming
  // baseline, but it publishes its own per-county table in DECEMBER, a month
  // after FHFA. On 2026-11-25 the HUD lookup still offered CY2026 as its latest
  // cycle, so the FHA column is deliberately one cycle behind -- and the shard
  // must SAY so rather than let a 2027 label stand over 2026 money.
  assert.equal(shard.fha_year, 2026);
  assert.ok(shard.fha_year < shard.conforming_year, "FHA trails conforming, or this guard is obsolete");
  assert.equal(shard.baseline.fha_floor_one_unit_usd, 541287);
  assert.equal(shard.baseline.fha_ceiling_one_unit_usd, 1249125);
  assert.match(shard.edition, /CY2026/);
  assert.match(shard.edition, /2027/);
  // Each bundled county carries its OWN published limits: conforming from the
  // FHFA 2027 county list (read 2026-11-25), FHA from the HUD CY2026 lookup
  // (read 2026-09-24). The two columns differ county by county.
  const published = {
    "06055": [1017750, 1017750], // Napa (flat 2026 -> 2027)
    "36005": [1224750, 1249125], "36047": [1224750, 1249125], "36061": [1224750, 1249125],
    "36081": [1224750, 1249125], "36085": [1224750, 1249125], // NYC counties
    "08097": [1209750, 1249125], // Pitkin (flat 2026 -> 2027)
    "15009": [1299500, 1299500], // Maui (Hawaii may exceed the contiguous ceiling)
    "15003": [1283100, 828000], // Honolulu
    "02020": [1283100, 541287], // Anchorage
  };
  for (const c of shard.high_cost_counties_one_unit) {
    const want = published[c.county_fips] || [shard.baseline.ceiling_high_cost_one_unit_usd, shard.baseline.fha_ceiling_one_unit_usd];
    assert.equal(c.conforming_usd, want[0], c.county_name + " conforming");
    assert.equal(c.fha_usd, want[1], c.county_name + " FHA");
  }
  assert.match(shard.unknown_county_message, /between the baseline and the ceiling/);
});

// The two columns can sit in different annual cycles, so the answer must name
// the cycle each one came from. A single "year" would have let the 2027 label
// stand over HUD's 2026 money -- the exact shape of the 2025-under-a-2026-label
// defect this shard already shipped once.
test("loan-limits: every answer names the cycle the conforming and FHA figures came from", async () => {
  const { readFileSync } = await import("node:fs");
  const shard = JSON.parse(readFileSync(new URL("../../data/realestate/loan-limits.json", import.meta.url), "utf8"));
  for (const inputs of [{ state: "CA", county_name: "San Francisco" }, { state: "ZZ", county_name: "Nowhere" }]) {
    const r = computeLoanLimits({ shard, ...inputs });
    assert.equal(r.conforming_year, shard.conforming_year, inputs.county_name + " conforming_year");
    assert.equal(r.fha_year, shard.fha_year, inputs.county_name + " fha_year");
    assert.match(r.source, /FHFA 2027 conforming/, inputs.county_name + " source names the conforming cycle");
    assert.match(r.source, /HUD CY2026 FHA/, inputs.county_name + " source names the FHA cycle");
  }
  // A shard with no split stamp degrades to its single year rather than NaN.
  const flat = computeLoanLimits({ shard: { ...shard, conforming_year: undefined, fha_year: undefined }, state: "ZZ" });
  assert.equal(flat.conforming_year, shard.year);
  assert.equal(flat.fha_year, shard.year);
});

test("DTI: Fannie Mae B3-6-02 has no front-end ratio -- total DTI governs (45% manual ceiling)", () => {
  // Front 38 / back 40 was failed until 2026-09-24 by a front <= 36 test the guide does not have.
  const r = computeDTI({ gross_monthly_income: 10000, housing_payment: 3800, other_monthly_debts: 200 });
  assert.equal(r.conventional_pass, true);
  assert.equal(computeDTI({ gross_monthly_income: 10000, housing_payment: 3800, other_monthly_debts: 800 }).conventional_pass, false);
});

// The loan-limits worked example carries its own copy of the shard, and until
// 2026-11-15 that copy held the 2025 figures ($806,500 / $1,209,750) under a
// 2026 label: the agent door, which runs the example when called with no
// inputs, handed them out as 2026's. Every number an embedded example shard
// states must match the bundled shard it stands in for.
test("loan-limits / hud-fmr: the worked example's embedded shard matches the bundled shard", async () => {
  const { readFileSync } = await import("node:fs");
  const rows = JSON.parse(readFileSync(new URL("../fixtures/worked-examples.json", import.meta.url), "utf8")).rows;
  const ll = JSON.parse(readFileSync(new URL("../../data/realestate/loan-limits.json", import.meta.url), "utf8"));
  const fmr = JSON.parse(readFileSync(new URL("../../data/realestate/hud-fmr.json", import.meta.url), "utf8"));
  for (const r of rows.filter((x) => x.tile_id === "loan-limits" && x.inputs.shard)) {
    const s = r.inputs.shard;
    assert.equal(s.year, ll.year);
    for (const k of ["conforming_year", "fha_year"]) {
      if (k in s || k in ll) assert.equal(s[k], ll[k], k);
    }
    for (const [k, v] of Object.entries(s.baseline)) assert.equal(v, ll.baseline[k], "baseline." + k);
    for (const c of s.high_cost_counties_one_unit) {
      const b = ll.high_cost_counties_one_unit.find((x) => x.county_fips === c.county_fips);
      assert.ok(b, c.county_name + " is bundled");
      assert.equal(c.conforming_usd, b.conforming_usd, c.county_name + " conforming");
      assert.equal(c.fha_usd, b.fha_usd, c.county_name + " FHA");
    }
  }
  for (const r of rows.filter((x) => x.tile_id === "hud-fmr" && x.inputs.shard)) {
    for (const a of r.inputs.shard.areas) {
      const b = fmr.areas.find((x) => x.name === a.name);
      assert.ok(b, a.name + " is bundled");
      for (const k of Object.keys(a).filter((k) => k.startsWith("fmr_"))) assert.equal(a[k], b[k], a.name + " " + k);
    }
  }
});
