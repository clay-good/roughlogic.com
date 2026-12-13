// Group R: Accounting, Tax, and Small-Business (utilities 234-245).
// See spec-v5.md section 2.1 / Step 58.
//
// Audience: small-business owner, freelancer, bookkeeper. The math is
// public; the data is bundled from IRS publications, SSA wage-base
// announcements, and Census/SBA medians. No live lookup, no account, no
// telemetry. Per-tool inline notice carries the v5 tax-law variant:
// "Estimate only. Tax law changes. Confirm with the current IRS
// publication or a licensed CPA before filing."

import {
  DEBOUNCE_MS, debounce, makeNumber, makeText, makeSelect, makeTextarea, makeCheckbox,
  makeOutputLine, attachExampleButton, fmt,
  stepsFor, usDateToIso,
} from "./ui-fields.js";
import { attachCsvExport, attachGlossaryTooltip } from "./v5-platform.js";

// v18 §7 contract guard: reject a non-finite numeric input. A renderer
// coerces an empty number field to 0 (Number("") === 0), so a NaN or
// Infinity reaching a solver is genuinely unusable (a pasted 1e999, a
// degenerate computed slot); per the spec-v18 §2 output contract the
// solver returns {error} rather than leaking a non-finite output field.
// Generic over the input object, so it needs no per-tile slot list, and
// it inspects only own numeric values (strings/arrays/null pass through).
// Non-exported, so it adds no v14 derivation-corpus row.
const _finiteGuard = (o) => {
  if (o && typeof o === "object" && !Array.isArray(o)) {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "number" && !Number.isFinite(v)) {
        return { error: "All numeric inputs must be finite numbers." };
      }
      // A temperature below absolute zero is a typo, not a reading (157 inputs answered one until 2026-11-15).
      if (typeof v === "number" && v < -459.67 && /(?:_f|_degf|temp_?f)$/i.test(k) && !/delta|_dt_|_dt$|rise|drop|diff|offset|range|toleran|margin|per_|gradient|change|cltd|_td_|_td$|swing|span/i.test(k)) {
        return { error: "A temperature cannot be below absolute zero (-459.67 F): " + k + "." };
      }
      if (typeof v === "number" && v < -273.15 && /(?:temp|temperature|ambient|amb|bulb|dew_point|record_low|record_high|rating|preheat)_c$|_degc$/i.test(k)) {
        return { error: "A temperature cannot be below absolute zero (-273.15 C): " + k + "." };
      }
    }
  }
  return null;
};


// --- Bundled IRS / SSA parameters ---

// Section 179 cap and phase-out threshold by tax year.
// Source: IRS annual revenue procedures (Rev. Proc. for inflation-adjusted
// items). Cite by year. To be refreshed annually each January.
// data/accounting/section-179-limits.json
// The One Big Beautiful Bill Act (July 2025) rewrote both halves of this table
// for 2025 onward: it raised the IRC 179 cap to $2,500,000 with the phase-out at
// $4,000,000, and made the IRC 168(k) bonus allowance a permanent 100% for
// qualified property ACQUIRED after 2025-01-19 (IRS Notice 2026-11). Until
// 2026-09-02 this table still carried the pre-OBBBA TCJA phase-down -- a 2025 cap
// of $1,250,000 with 40% bonus -- which understated a small business's allowable
// first-year deduction by more than half. The 2023 and 2024 rows are unaffected
// and were re-checked as correct.
export const SECTION_179_LIMITS = {
  2023: { cap: 1160000, phaseout_start: 2890000, bonus_pct: 80, verified_on: "2024-02-01" },
  2024: { cap: 1220000, phaseout_start: 3050000, bonus_pct: 60, verified_on: "2024-02-01" },
  2025: {
    cap: 2500000, phaseout_start: 4000000, bonus_pct: 100, verified_on: "2026-09-02",
    bonus_note: "100% applies to qualified property acquired after 2025-01-19. Property placed in service after 2024-12-31 but before 2025-01-20 takes 40% (60% for long-production-period property and certain aircraft); the page applies the default; pass bonus_pct to override.",
  },
  2026: { cap: 2560000, phaseout_start: 4090000, bonus_pct: 100, verified_on: "2026-09-02" },
  // Rev. Proc. 2026-35 section 3.26 (IR-2026-133, 2026-11-05): $2,640,000 cap, phase-out above $4,230,000.
  2027: { cap: 2640000, phaseout_start: 4230000, bonus_pct: 100, verified_on: "2026-11-07" },
};

// Self-employment tax parameters by year.
// Social Security wage base (SSA annual announcement) and Additional
// Medicare 0.9% threshold (IRC 3101(b)(2)) by filing status.
// data/accounting/se-tax-parameters.json
export const SE_TAX_PARAMETERS = {
  2023: { ss_wage_base: 160200, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 }, verified_on: "2024-02-01" },
  2024: { ss_wage_base: 168600, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 }, verified_on: "2024-02-01" },
  2025: { ss_wage_base: 176100, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 }, verified_on: "2025-02-01" },
  2026: { ss_wage_base: 184500, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 }, verified_on: "2026-10-14" },
  // SSA 2027 COLA fact sheet (announced 2026-10-14): $192,300. The 0.9% thresholds are statutory, not indexed.
  2027: { ss_wage_base: 192300, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 }, verified_on: "2026-10-14" },
};

// IRS standard mileage rate (business use) per year, cents/mile.
// Source: IRS annual standard-mileage-rate notice (e.g., Notice 2024-08).
// data/accounting/standard-mileage-rates.json
//
// A year is not always one rate. The IRS may revise mid-year when fuel prices
// move, and did for 2026: 72.5 cents/mi for Jan 1 - Jun 30 (Notice 2026-10),
// then 76 cents/mi from Jul 1 (IR-2026-29). A year that splits carries
// `periods`; `business` is the rate in effect at the end of that year, which is
// what a trip with no usable date is charged at. Miles are deducted at the rate
// for the date they were driven, which is why this tile reads the trip dates it
// was already collecting and printing.
export const STANDARD_MILEAGE_RATES = {
  2023: { business: 0.655, medical: 0.22, charitable: 0.14, verified_on: "2024-02-01" },
  2024: { business: 0.67,  medical: 0.21, charitable: 0.14, verified_on: "2024-02-01" },
  2025: { business: 0.70,  medical: 0.21, charitable: 0.14, verified_on: "2025-02-01" },
  2026: {
    business: 0.76, medical: 0.235, charitable: 0.14, verified_on: "2026-09-02",
    periods: [
      { from: "2026-01-01", business: 0.725, medical: 0.205, charitable: 0.14, notice: "Notice 2026-10" },
      { from: "2026-07-01", business: 0.76,  medical: 0.235, charitable: 0.14, notice: "IR-2026-29" },
    ],
  },
};

// The rate a given trip date is deducted at. A date outside the selected year,
// or no date at all, falls back to the year's end-of-year rate.
function mileageRateForDate(rate_row, isoDate) {
  if (!rate_row.periods) return rate_row.business;
  const d = String(isoDate || "");
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(d)) return rate_row.business;
  let rate = rate_row.periods[0].business;
  for (const p of rate_row.periods) {
    if (d >= p.from.slice(0, d.length)) rate = p.business;
  }
  return rate;
}

// IRS Form 1040-ES quarterly due dates per year (calendar shown is the
// statutory date; the user is responsible for weekend/holiday rollover
// per the IRS published schedule).
// data/accounting/estimated-tax-due-dates.json
export const ESTIMATED_TAX_DUE_DATES = {
  2024: ["2024-04-15", "2024-06-17", "2024-09-16", "2025-01-15"],
  2025: ["2025-04-15", "2025-06-16", "2025-09-15", "2026-01-15"],
  2026: ["2026-04-15", "2026-06-15", "2026-09-15", "2027-01-15"],
};

// Industry inventory-turnover benchmarks, derived from the U.S. Census
// Annual Retail Trade Survey 2022 (benchmarked tables, released 2026-08-31).
// data/accounting/inventory-benchmarks.json
//
// These used to read 8 / 14 / 4 / 5 under a `turnover_median` key attributed
// to Census, plus a manufacturing row citing the ASM and a restaurant row
// citing "SBA / NRA". None of it reproduced. Verified 2026-09-09:
//
//   - ARTS HAS NO 2023 DATA YEAR. Its last is 2022; the survey folded into
//     the Annual Integrated Economic Survey, which began collecting in March
//     2024. The ASM has no 2022 or 2023 data year at all -- years ending in 2
//     and 7 are covered by the Economic Census instead. Both rows were stamped
//     `year: 2023`.
//   - CENSUS PUBLISHES AGGREGATES, NOT MEDIANS. There is no median-across-firms
//     turnover in ARTS, so the key was a claim about the statistic itself.
//   - The values did not reproduce: turnover = COGS / average inventory comes
//     out 7.0 / 12.9 / 3.0 / 2.7, not 8 / 14 / 4 / 5. Auto parts was 87% high.
//   - ARTS never covered food services (NAICS 722), and the SBA publishes no
//     such figure, so the restaurant row had no publisher to check at all.
//     It and the manufacturing row are gone rather than left unbacked.
//
// COGS is derived two independent ways from Census's own tables and they agree
// to three significant figures: sales minus gross margin, and purchases plus
// the change in inventory. Average inventory is the mean of the 2021 and 2022
// end-of-year figures.
export const INVENTORY_BENCHMARKS = {
  // GM $2,169,450M at 31.1% of sales -> COGS $4,806,273M; inventories
  // $644,675M and $726,873M -> average $685,774M; 4806273 / 685774 = 7.01.
  retail_general: { turnover_aggregate: 7.0, source: "U.S. Census ARTS 2022 (benchmarked), retail trade total", year: 2022 },
  // NAICS 4451. COGS $607,940M / average inventory $46,992M = 12.94.
  grocery: { turnover_aggregate: 12.9, source: "U.S. Census ARTS 2022 (benchmarked), NAICS 4451", year: 2022 },
  // NAICS 448. COGS $141,648M / average inventory $47,463M = 2.98.
  apparel: { turnover_aggregate: 3.0, source: "U.S. Census ARTS 2022 (benchmarked), NAICS 448", year: 2022 },
  // NAICS 4413. COGS $62,737M / average inventory $23,472M = 2.67.
  auto_parts: { turnover_aggregate: 2.7, source: "U.S. Census ARTS 2022 (benchmarked), NAICS 4413", year: 2022 },
};

// MACRS percentage tables (IRS Pub 946 Tables A-1 / A-2).
// Half-year convention, 200% declining balance switching to straight
// line, percentages as published (already include the half-year
// convention in years 1 and last).
// data/accounting/macrs-tables.json
export const MACRS_TABLES = {
  // Pub 946 Table A-1: 200% DB, half-year convention.
  half_year: {
    3:  [33.33, 44.45, 14.81, 7.41],
    5:  [20.00, 32.00, 19.20, 11.52, 11.52, 5.76],
    7:  [14.29, 24.49, 17.49, 12.49,  8.93,  8.92, 8.93, 4.46],
    10: [10.00, 18.00, 14.40, 11.52,  9.22,  7.37, 6.55, 6.55, 6.56, 6.55, 3.28],
    // 15- and 20-year classes use 150% DB, half-year.
    15: [5.00,  9.50,  8.55,  7.70,  6.93,  6.23, 5.90, 5.90, 5.91, 5.90, 5.91, 5.90, 5.91, 5.90, 5.91, 2.95],
    20: [3.750, 7.219, 6.677, 6.177, 5.713, 5.285, 4.888, 4.522, 4.462, 4.461,
         4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 2.231],
  },
};

// --- 234: Straight-Line Depreciation ---
//
// Annual depreciation = (cost - salvage) / life. Even split, no convention.
// Cite IRS Publication 946 Chapter 1 (Straight-Line method) by name.

// dims: in { cost: dimensionless, salvage: dimensionless, life_years: T, year_of_interest: dimensionless }
//        out: { annual_depreciation: dimensionless, accumulated_depreciation: dimensionless, book_value: dimensionless, life_years: T, year_of_interest: dimensionless }
// (Monetary cost / salvage / book value are dimensionless dollar
//  aggregates per the §7.1 monetary convention. Useful life in
//  years is a calendar count (dimensionless integer per the §7.1
//  count convention); annual depreciation reduces to dollars per
//  count and remains dimensionless.)
export function computeStraightLine({ cost = 0, salvage = 0, life_years = 0, year_of_interest = 1 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(cost > 0)) return { error: "Asset cost must be positive." };
  if (!(salvage >= 0)) return { error: "Salvage value cannot be negative." };
  if (salvage > cost) return { error: "Salvage cannot exceed cost." };
  if (!(life_years > 0)) return { error: "Useful life must be positive." };
  const annual = (cost - salvage) / life_years;
  const y = Math.max(0, Math.min(life_years, Math.floor(year_of_interest)));
  const accumulated = annual * y;
  const book_value = cost - accumulated;
  return { annual_depreciation: annual, accumulated_depreciation: accumulated, book_value, life_years, year_of_interest: y };
}

export const straightLineExample = { inputs: { cost: 10000, salvage: 1000, life_years: 5, year_of_interest: 1 } };

// --- 235: MACRS Depreciation ---
//
// Pub 946 percentage tables. Inputs: cost, class life, convention,
// year-of-interest. Returns full schedule plus the year-of-interest
// snapshot.

// dims: in { cost: dimensionless, class_life: T, convention: dimensionless, year_of_interest: dimensionless }
//        out: { schedule: dimensionless, year_of_interest: dimensionless, year_depreciation: dimensionless, accumulated_depreciation: dimensionless, book_value: dimensionless }
// (Pure IRS Pub 946 percentage-table lookup. Cost and per-year
//  depreciation / accumulated / book-value entries are
//  dimensionless dollar aggregates; class-life year count and
//  half-year convention token are categorical (dimensionless).)
export function computeMacrs({ cost = 0, class_life = 5, convention = "half_year", year_of_interest = 1 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(cost > 0)) return { error: "Asset cost must be positive." };
  const conv = MACRS_TABLES[convention];
  if (!conv) return { error: "Convention not bundled (use half_year)." };
  const pct = conv[class_life];
  if (!pct) return { error: "Class life " + class_life + " not in MACRS table." };
  const schedule = pct.map((p, i) => {
    const dep = cost * (p / 100);
    return { year: i + 1, percent: p, depreciation: dep };
  });
  let accumulated = 0;
  for (const r of schedule) { accumulated += r.depreciation; r.accumulated = accumulated; r.book_value = cost - accumulated; }
  const yoi = Math.floor(Number(year_of_interest));
  if (!Number.isFinite(yoi)) return { error: "Year of interest must be a finite year." };
  // 3.5 was floored and year 50 of an 8-row schedule shown as its last row until 2026-11-15.
  if (!(Number.isInteger(Number(year_of_interest)) && yoi >= 1 && yoi <= schedule.length)) return { error: "Year of interest must be a whole year from 1 to " + schedule.length + " (the schedule for this class life and convention)." };
  const idx = Math.max(1, Math.min(schedule.length, yoi)) - 1;
  const snapshot = schedule[idx];
  return { schedule, year_of_interest: snapshot.year, year_depreciation: snapshot.depreciation, accumulated_depreciation: snapshot.accumulated, book_value: snapshot.book_value };
}

export const macrsExample = { inputs: { cost: 50000, class_life: 5, convention: "half_year", year_of_interest: 1 }, expected: { year_depreciation: 10000 } };

// --- 236: Section 179 and Bonus Depreciation Estimator ---

// dims: in { cost: dimensionless, business_use_pct: dimensionless, taxable_income: dimensionless, tax_year: dimensionless, bonus_pct: dimensionless }
//        out: { business_basis: dimensionless, dollar_cap: dimensionless, section_179_deduction: dimensionless, bonus_pct: dimensionless, bonus_depreciation: dimensionless, remaining_basis_for_macrs: dimensionless, phaseout_overage: dimensionless, parameters: dimensionless }
// (Section 179 cap and phase-out are dollar aggregates
//  (dimensionless); business-use and bonus percents are
//  dimensionless ratios. The tax-year shard lookup returns a
//  categorical parameters object (dimensionless).)
export function computeSection179({ cost = 0, business_use_pct = 100, taxable_income = 0, tax_year = 2026, bonus_pct = null }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // Section 179 is available only for property used MORE than half in business (IRC 179(d)(1), Pub 946).
  if (Number(business_use_pct) <= 50) return { error: "Section 179 requires more than 50% business use; at 50% or less the property is depreciated under ADS instead." };
  if (bonus_pct !== null && bonus_pct !== undefined && bonus_pct !== "" && !(Number(bonus_pct) >= 0 && Number(bonus_pct) <= 100)) return { error: "Bonus depreciation percent must be between 0 and 100." };
  if (!(cost > 0)) return { error: "Asset cost must be positive." };
  if (!(business_use_pct >= 0 && business_use_pct <= 100)) return { error: "Business-use percent must be 0-100." };
  const params = SECTION_179_LIMITS[tax_year];
  if (!params) return { error: "Tax year " + tax_year + " not bundled." };
  const business_basis = cost * (business_use_pct / 100);
  // Phase-out: cap reduces dollar-for-dollar on cost above threshold.
  const overage = Math.max(0, business_basis - params.phaseout_start);
  const dollar_cap = Math.max(0, params.cap - overage);
  // Section 179 deduction limited to cap, business basis, and taxable income.
  const sec179 = Math.max(0, Math.min(business_basis, dollar_cap, taxable_income));
  const after_179 = business_basis - sec179;
  const bonus_rate = bonus_pct == null ? params.bonus_pct : Number(bonus_pct);
  const bonus = after_179 * (bonus_rate / 100);
  const remaining_basis = after_179 - bonus;
  return {
    business_basis, dollar_cap, section_179_deduction: sec179,
    bonus_pct: bonus_rate, bonus_depreciation: bonus,
    remaining_basis_for_macrs: remaining_basis,
    bonus_note: params.bonus_note || null,
    phaseout_overage: overage, parameters: params,
  };
}

export const section179Example = { inputs: { cost: 50000, business_use_pct: 100, taxable_income: 200000, tax_year: 2025 } };

// --- 237: Self-Employment Tax (Schedule SE) ---
//
// 92.35% net earnings adjustment, SS portion 12.4% capped at the SS
// wage base (less W-2 wages already subject to SS), Medicare 2.9% with
// no cap, Additional Medicare 0.9% above the filing-status threshold,
// deductible half (employer share equivalent). Form 8959 Part II lowers the
// Additional Medicare threshold by W-2 Medicare wages (lines 9-11).

// dims: in { net_se_earnings: dimensionless, w2_ss_wages: dimensionless, w2_medicare_wages: dimensionless, tax_year: dimensionless, filing_status: dimensionless }
//        out: { net_earnings_adjusted: dimensionless, ss_taxable: dimensionless, ss_tax: dimensionless, medicare_tax: dimensionless, addl_medicare_tax: dimensionless, addl_medicare_threshold_left: dimensionless, w2_medicare_wages: dimensionless, se_tax: dimensionless, deductible_half: dimensionless, parameters: dimensionless }
// (Schedule SE: 92.35% adjustment, 12.4% SS up to wage base,
//  2.9% Medicare, 0.9% Additional Medicare above threshold. All
//  monetary inputs and outputs are dimensionless dollar aggregates
//  per the §7.1 monetary convention; filing status and tax year
//  are categorical tokens.)
export function computeSETax({ net_se_earnings = 0, w2_ss_wages = 0, w2_medicare_wages = null, tax_year = 2026, filing_status = "single" }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(net_se_earnings >= 0)) return { error: "Net SE earnings cannot be negative." };
  const params = SE_TAX_PARAMETERS[tax_year];
  if (!params) return { error: "Tax year " + tax_year + " not bundled." };
  const adj = net_se_earnings * 0.9235;
  if (adj < 400) return { se_tax: 0, message: "Below the $400 SE filing threshold.", net_earnings_adjusted: adj };
  const ss_remaining = Math.max(0, params.ss_wage_base - w2_ss_wages);
  const ss_taxable = Math.min(adj, ss_remaining);
  const ss_tax = ss_taxable * 0.124;
  const medicare_tax = adj * 0.029;
  const addl_threshold = params.addl_medicare_threshold[filing_status];
  if (addl_threshold === undefined) return { error: "Unknown filing status." };
  // Form 8959 line 10: W-2 Medicare wages (box 5) use up the threshold first.
  // Box 5 is uncapped; when it is left blank, the SS wages stand in.
  const med_wages = w2_medicare_wages === null || w2_medicare_wages === undefined || w2_medicare_wages === "" ? Number(w2_ss_wages) || 0 : Number(w2_medicare_wages);
  if (!(med_wages >= 0)) return { error: "W-2 Medicare wages cannot be negative." };
  const threshold_left = Math.max(0, addl_threshold - med_wages);
  const addl_medicare = Math.max(0, adj - threshold_left) * 0.009;
  const se_tax = ss_tax + medicare_tax + addl_medicare;
  const deductible_half = (ss_tax + medicare_tax) / 2;
  return {
    net_earnings_adjusted: adj, ss_taxable, ss_tax, medicare_tax,
    addl_medicare_tax: addl_medicare, addl_medicare_threshold_left: threshold_left, w2_medicare_wages: med_wages,
    se_tax, deductible_half, parameters: params,
  };
}

export const seTaxExample = { inputs: { net_se_earnings: 80000, w2_ss_wages: 0, tax_year: 2025, filing_status: "single" } };

// --- 238: Quarterly Estimated Tax Worksheet ---
//
// Safe harbor: required annual payment is the smaller of 90% of
// current-year tax or 100/110% of prior-year tax (110% if prior-year
// AGI > $150k; we expose the multiplier as an input).

// dims: in { projected_current_tax: dimensionless, prior_year_tax: dimensionless, current_withholding: dimensionless, prior_year_multiplier: dimensionless, tax_year: dimensionless }
//        out: { safe_harbor_90pct_current: dimensionless, safe_harbor_prior_year: dimensionless, required_annual_payment: dimensionless, after_withholding: dimensionless, per_quarter: dimensionless, due_dates: dimensionless, notice: dimensionless }
// (1040-ES safe-harbor math: smaller of 90% current-year tax or
//  100/110% of prior-year tax. All monetary inputs and outputs
//  are dimensionless dollar aggregates; ratios and due-date
//  arrays are categorical (dimensionless).)
export function computeEstimatedTax({
  projected_current_tax = 0, prior_year_tax = 0, current_withholding = 0,
  prior_year_multiplier = 1.0, tax_year = 2026,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (Number(current_withholding) < 0) return { error: "Withholding cannot be negative." };
  if (!(projected_current_tax >= 0)) return { error: "Projected tax cannot be negative." };
  if (!(prior_year_tax >= 0)) return { error: "Prior-year tax cannot be negative." };
  // IRC 6654(d)(1)(B): the prior-year safe harbor is 100%, or 110% above $150,000 AGI; the UI
  // offers only those, but the compute took any multiplier (0.5 halved the required payment).
  const mult = Number(prior_year_multiplier);
  if (!(Math.abs(mult - 1) < 1e-9 || Math.abs(mult - 1.1) < 1e-9)) return { error: "The prior-year multiplier is 1.0 (100%) or 1.1 (110% when prior-year AGI was over $150,000)." };
  const ninety_pct = projected_current_tax * 0.90;
  const prior_safe = prior_year_tax * prior_year_multiplier;
  const required = Math.min(ninety_pct, prior_safe);
  const owed_after_wh = Math.max(0, required - current_withholding);
  const per_quarter = owed_after_wh / 4;
  const dates = ESTIMATED_TAX_DUE_DATES[tax_year] || null;
  return {
    safe_harbor_90pct_current: ninety_pct,
    safe_harbor_prior_year: prior_safe,
    required_annual_payment: required,
    after_withholding: owed_after_wh,
    per_quarter,
    due_dates: dates,
    notice: "Smaller of 90% current or " + Math.round(prior_year_multiplier * 100) + "% prior. See IRS Form 1040-ES."
      + (prior_year_tax > 0 || !(projected_current_tax > 0) ? "" : " PRIOR-YEAR TAX IS $0, so the required payment reads $0: that exception holds only if last year was a full 12-month year with no tax liability (IRC 6654(e)(2)). If the field was simply left blank, enter last year's total tax; otherwise the figure to pay toward is the 90% leg, " + Math.round(ninety_pct) + "."),
  };
}

export const estimatedTaxExample = { inputs: { projected_current_tax: 20000, prior_year_tax: 18000, current_withholding: 4000, prior_year_multiplier: 1.0, tax_year: 2025 } };

// --- 239: Payroll Tax Withholding (Simplified, federal only) ---
//
// Pub 15-T annual percentage method, Worksheet 1A, single, 2020-or-later
// Form W-4 with no Step 2-4 entries: annualize gross, subtract the line 1g
// $8,600, apply the STANDARD rate schedule, divide by pay periods. The
// brackets below fold the $8,600 in (2025: $6,400 + $8,600 = $15,000).
// Until 2026-09-19 the "2025" table held the 2024 schedule for every year
// ($14,600 floor), so $39,000 withheld $2,696 where 2025 Pub 15-T gives
// $2,641.50.

const PUB_15T_BRACKETS = {
  // Pub 15-T (2024), Worksheet 1A standard schedule, single, + $8,600.
  2024: {
    single: [
      { up_to: 14600, rate: 0.00, base: 0 },
      { up_to: 26200, rate: 0.10, base: 0 },
      { up_to: 61750, rate: 0.12, base: 1160 },
      { up_to: 115125, rate: 0.22, base: 5426 },
      { up_to: 206550, rate: 0.24, base: 17168.50 },
      { up_to: 258325, rate: 0.32, base: 39110.50 },
      { up_to: 623950, rate: 0.35, base: 55678.50 },
      { up_to: Infinity, rate: 0.37, base: 183647.25 },
    ],
  },
  // Pub 15-T (2026), Worksheet 1A standard schedule, single ($7,500 /
  // $19,900 / $57,900 / $113,200 / $209,275 / $263,725 / $648,100), + $8,600.
  2026: {
    single: [
      { up_to: 16100, rate: 0.00, base: 0 },
      { up_to: 28500, rate: 0.10, base: 0 },
      { up_to: 66500, rate: 0.12, base: 1240 },
      { up_to: 121800, rate: 0.22, base: 5800 },
      { up_to: 217875, rate: 0.24, base: 17966 },
      { up_to: 272325, rate: 0.32, base: 41024 },
      { up_to: 656700, rate: 0.35, base: 58448 },
      { up_to: Infinity, rate: 0.37, base: 192979.25 },
    ],
  },
  // Pub 15-T (2025), Worksheet 1A standard schedule, single, + $8,600.
  2025: {
    single: [
      { up_to: 15000, rate: 0.00, base: 0 },
      { up_to: 26925, rate: 0.10, base: 0 },
      { up_to: 63475, rate: 0.12, base: 1192.50 },
      { up_to: 118350, rate: 0.22, base: 5578.50 },
      { up_to: 212300, rate: 0.24, base: 17651 },
      { up_to: 265525, rate: 0.32, base: 40199 },
      { up_to: 641350, rate: 0.35, base: 57231 },
      { up_to: Infinity, rate: 0.37, base: 188769.75 },
    ],
  },
};

const PAY_FREQ_PERIODS = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };

// dims: in { gross_per_period: dimensionless, pay_frequency: dimensionless, filing_status: dimensionless, tax_year: dimensionless, ytd_ss_wages: dimensionless }
//        out: { annual_gross: dimensionless, fed_income_tax_period: dimensionless, fed_income_tax_annual: dimensionless, ss_tax_period: dimensionless, medicare_period: dimensionless, addl_medicare_period: dimensionless, total_employee_period: dimensionless, parameters: dimensionless }
// (Pub 15-T percentage-method bracket walk plus FICA per period.
//  Gross / withholding / per-period amounts are dimensionless
//  dollar aggregates; the pay-frequency lookup (52/26/24/12) is a
//  dimensionless period count; bracket rates and Medicare /
//  additional-Medicare percentages are dimensionless ratios.)
export function computePayrollWithholding({
  gross_per_period = 0, pay_frequency = "biweekly", filing_status = "single",
  tax_year = 2026, ytd_ss_wages = 0,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(gross_per_period >= 0)) return { error: "Gross cannot be negative." };
  const periods = PAY_FREQ_PERIODS[pay_frequency];
  if (!periods) return { error: "Unknown pay frequency." };
  const annual_gross = gross_per_period * periods;
  // An unbundled year (2027, say) quietly ran on the 2025 brackets until 2026-11-15.
  if (!PUB_15T_BRACKETS[tax_year]) return { error: "Publication 15-T withholding tables for tax year " + tax_year + " are not bundled (bundled: " + Object.keys(PUB_15T_BRACKETS).sort().join(", ") + "). The IRS publishes each year's tables in December." };
  const brackets = (PUB_15T_BRACKETS[tax_year] || PUB_15T_BRACKETS[2025])[filing_status];
  if (!brackets) return { error: "Unsupported filing status (illustrative single only)." };
  let prev = 0, fed_annual = 0;
  for (const b of brackets) {
    if (annual_gross <= b.up_to) { fed_annual = b.base + (annual_gross - prev) * b.rate; break; }
    prev = b.up_to;
  }
  const fed_per_period = fed_annual / periods;
  // FICA per period.
  const params = SE_TAX_PARAMETERS[tax_year] || SE_TAX_PARAMETERS[2025];
  const ss_remaining = Math.max(0, params.ss_wage_base - ytd_ss_wages);
  const ss_this_period = Math.min(gross_per_period, ss_remaining) * 0.062;
  const medicare = gross_per_period * 0.0145;
  const addl_threshold = params.addl_medicare_threshold[filing_status] || 200000;
  const addl_medicare = ytd_ss_wages + gross_per_period > addl_threshold
    ? Math.max(0, gross_per_period - Math.max(0, addl_threshold - ytd_ss_wages)) * 0.009
    : 0;
  return {
    annual_gross, fed_income_tax_period: fed_per_period, fed_income_tax_annual: fed_annual,
    ss_tax_period: ss_this_period, medicare_period: medicare, addl_medicare_period: addl_medicare,
    total_employee_period: fed_per_period + ss_this_period + medicare + addl_medicare,
    parameters: params,
  };
}

export const payrollExample = { inputs: { gross_per_period: 1500, pay_frequency: "biweekly", filing_status: "single", tax_year: 2025 } };

// --- 240: Loan Amortization Schedule ---
//
// Standard formula: P = (r * PV) / (1 - (1+r)^-n).

// dims: in { principal: dimensionless, annual_rate_pct: dimensionless, term_months: T, extra_principal: dimensionless, first_payment_date: dimensionless }
//        out: { payment: dimensionless, schedule: dimensionless, total_interest: dimensionless, payoff_month: dimensionless }
// (Standard loan amortization P = (r*PV)/(1-(1+r)^-n). Principal,
//  payment, interest, and per-month rows are dimensionless dollar
//  aggregates per the §7.1 monetary convention; rate-percent is a
//  dimensionless ratio; term in months and payoff month are
//  dimensionless integer counts.)
export function computeAmortization({
  principal = 0, annual_rate_pct = 0, term_months = 0, extra_principal = 0,
  first_payment_date = null,
}) {
  first_payment_date = usDateToIso(first_payment_date);
  if (Number(arguments[0]?.extra_principal) < 0) return { error: "Extra principal cannot be negative." };
  if (!(principal > 0) || !Number.isFinite(principal)) return { error: "Principal must be a finite positive amount." };
  if (!(annual_rate_pct >= 0) || !Number.isFinite(annual_rate_pct)) return { error: "Rate must be a finite non-negative percent." };
  if (!(term_months > 0)) return { error: "Term must be positive." };
  // Bound the schedule length: term = Infinity (or an absurd magnitude)
  // would build an unbounded `rows` array and exhaust memory (v18 C-6/D-6).
  // 12,000 months = 1,000 years, far beyond any real amortization.
  if (!Number.isFinite(term_months) || term_months > 12000) return { error: "Term must be a realistic number of months." };
  const r = annual_rate_pct / 100 / 12;
  // 360.5 months was floored to 360 payments without a word until 2026-11-15.
  if (!Number.isInteger(Number(term_months))) return { error: "Term must be a whole number of months." };
  const n = Math.floor(term_months);
  // A term under one month floored to 0 payments and divided by zero.
  if (n < 1) return { error: "Term must be at least one month." };
  const pmt = r === 0 ? principal / n : (r * principal) / (1 - Math.pow(1 + r, -n));
  let balance = principal;
  const rows = [];
  let total_interest = 0;
  let payoff_month = null;
  // "2025-02-30" rolled over to a schedule starting March 2 until 2026-11-15.
  if (first_payment_date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(first_payment_date));
    const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
    if (!d || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return { error: "First payment date must be a real calendar date, YYYY-MM-DD." };
  }
  let date = first_payment_date ? new Date(first_payment_date + "T00:00:00Z") : null;
  // DR-10 (RC-3): a first payment on the 31st must keep the last-day-of-month
  // convention, not overflow through Date.UTC (Jan-31 -> Mar-03), which skips
  // February and permanently shifts every later payment day. Anchor on the
  // original day and clamp it to each target month's length.
  const anchorDay = date ? date.getUTCDate() : null;
  for (let i = 1; i <= n + 600 && balance > 0.005; i++) {
    const interest = balance * r;
    let principal_pmt = pmt - interest + Number(extra_principal || 0);
    if (principal_pmt > balance) principal_pmt = balance;
    balance -= principal_pmt;
    total_interest += interest;
    const row = {
      month: i, payment: interest + principal_pmt, principal: principal_pmt,
      interest, balance: Math.max(0, balance),
    };
    if (date) {
      row.date = date.toISOString().slice(0, 10);
      const y = date.getUTCFullYear();
      const m = date.getUTCMonth();
      const nextYear = m === 11 ? y + 1 : y;
      const nextMonth = (m + 1) % 12;
      // Last day of the target month (day 0 of the month after it).
      const daysInNext = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate();
      date = new Date(Date.UTC(nextYear, nextMonth, Math.min(anchorDay, daysInNext)));
    }
    rows.push(row);
    if (balance <= 0.005) { payoff_month = i; break; }
  }
  return { payment: pmt, schedule: rows, total_interest, payoff_month: payoff_month || rows.length };
}

export const amortizationExample = { inputs: { principal: 250000, annual_rate_pct: 6.5, term_months: 360 } };

// --- 241: Breakeven Analysis ---

// dims: in { fixed_costs: dimensionless, variable_cost_per_unit: dimensionless, sale_price_per_unit: dimensionless, target_units: dimensionless, margin_pct: dimensionless }
//        out: { contribution_margin: dimensionless, contribution_margin_ratio: dimensionless, breakeven_units: dimensionless, breakeven_revenue: dimensionless, margin_of_safety_units: dimensionless, margin_of_safety_pct: dimensionless }
// (Contribution-margin breakeven: BE_units = fixed / (price -
//  variable). All monetary aggregates and per-unit prices are
//  dimensionless dollars; unit counts and margin-of-safety ratios
//  are dimensionless integers / ratios.)
export function computeBreakeven({
  fixed_costs = 0, variable_cost_per_unit = 0, sale_price_per_unit = 0,
  target_units = 0, margin_pct = null,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(fixed_costs >= 0)) return { error: "Fixed costs cannot be negative." };
  // spec-v2065: with no price, the margin is the ratio: revenue = fixed / m.
  const m = margin_pct == null || margin_pct === "" ? null : Number(margin_pct);
  if (m != null && !(sale_price_per_unit > 0)) {
    if (!(m > 0 && m < 100)) return { error: "Margin must be between 0 and 100 percent." };
    return { contribution_margin_ratio: m / 100, breakeven_revenue: fixed_costs / (m / 100) };
  }
  if (!(variable_cost_per_unit >= 0)) return { error: "Variable cost cannot be negative." };
  if (!(sale_price_per_unit > 0)) return { error: "Sale price must be positive." };
  if (sale_price_per_unit <= variable_cost_per_unit) {
    return { error: "Sale price must exceed variable cost (no positive contribution margin)." };
  }
  const cm = sale_price_per_unit - variable_cost_per_unit;
  const cm_ratio = cm / sale_price_per_unit;
  const be_units = fixed_costs / cm;
  const be_revenue = be_units * sale_price_per_unit;
  const margin_of_safety_units = target_units > 0 ? Math.max(0, target_units - be_units) : null;
  const margin_of_safety_pct = target_units > 0 ? margin_of_safety_units / target_units : null;
  // A target under break-even has no margin of safety; say it is a loss instead of showing a bare 0.
  const below_breakeven = target_units > 0 && target_units < be_units - 1e-9 * be_units;
  return { contribution_margin: cm, contribution_margin_ratio: cm_ratio, breakeven_units: be_units, breakeven_revenue: be_revenue, margin_of_safety_units, margin_of_safety_pct, below_breakeven, loss_at_target: below_breakeven ? fixed_costs - target_units * cm : null };
}

export const breakevenExample = { inputs: { fixed_costs: 50000, variable_cost_per_unit: 8, sale_price_per_unit: 20, target_units: 6000 } };

// --- 242: Sales Tax Compounding and Reverse ---

// dims: in { pre_tax: dimensionless, post_tax: dimensionless, rate1_pct: dimensionless, rate2_pct: dimensionless }
//        out: { pre_tax: dimensionless, tax: dimensionless, post_tax: dimensionless, combined_rate_pct: dimensionless }
// (Sales-tax compounding / reverse: pre / post / tax monetary
//  aggregates are dimensionless dollars; the combined rate-percent
//  is a dimensionless ratio.)
export function computeSalesTaxCompound({
  pre_tax = 0, post_tax = 0, rate1_pct = 0, rate2_pct = 0,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A negative entry was accepted and changed the answer until 2026-11-15.
  if (["rate1_pct", "rate2_pct"].some((k) => Number(arguments[0]?.[k]) < 0)) return { error: "Tax rates cannot be negative (percent)." };
  const r = (Number(rate1_pct) + Number(rate2_pct)) / 100;
  if (!(r >= 0)) return { error: "Combined rate cannot be negative." };
  if (pre_tax > 0 && post_tax > 0) return { error: "Provide either pre-tax or post-tax, not both." };
  if (pre_tax > 0) {
    const tax = pre_tax * r;
    return { pre_tax, tax, post_tax: pre_tax + tax, combined_rate_pct: r * 100 };
  }
  if (post_tax > 0) {
    const pre = post_tax / (1 + r);
    return { pre_tax: pre, tax: post_tax - pre, post_tax, combined_rate_pct: r * 100 };
  }
  return { error: "Provide a pre-tax or post-tax amount." };
}

export const salesTaxExample = { inputs: { pre_tax: 100, rate1_pct: 6, rate2_pct: 1.5 } };

// --- 243: Inventory Turnover and Days Sales of Inventory ---

// dims: in { cogs: dimensionless, beginning_inventory: dimensionless, ending_inventory: dimensionless, period_days: T, industry_key: dimensionless }
//        out: { turnover: dimensionless, days_sales_of_inventory: dimensionless, average_inventory: dimensionless, comparison: dimensionless }
// (Inventory turnover = COGS / avg inventory; DSI = period days /
//  turnover. COGS and inventory balances are dimensionless dollar
//  aggregates; turnover is a dimensionless ratio of like-dim
//  dollar quantities; period in days and DSI are dimensionless
//  counts. Industry-benchmark comparison is a categorical lookup.)
export function computeInventoryTurnover({
  cogs = 0, beginning_inventory = 0, ending_inventory = 0, period_days = 365,
  industry_key = null,
}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(cogs >= 0)) return { error: "COGS cannot be negative." };
  if (!(beginning_inventory >= 0) || !(ending_inventory >= 0)) return { error: "Inventory cannot be negative." };
  const avg = (beginning_inventory + ending_inventory) / 2;
  if (!(avg > 0)) return { error: "Average inventory must be positive." };
  if (!(period_days > 0)) return { error: "Period days must be positive." };
  const turnover = cogs / avg;
  // DR-11 (RC-2-adjacent): zero COGS gives turnover 0 and DSI = period/0 =
  // Infinity. Represent the degenerate "no goods sold" case as null, not
  // Infinity, and flag it, matching the null pattern used elsewhere here.
  const dsi = turnover > 0 ? period_days / turnover : null;
  const dsi_note = turnover > 0 ? null : "No COGS in the period; days-sales-of-inventory is not defined.";
  let comparison = null;
  if (industry_key) {
    const bench = INVENTORY_BENCHMARKS[industry_key];
    if (bench) {
      // The benchmark is turns per YEAR; a quarter's turnover has to be annualized before it is compared.
      const delta = turnover * 365 / period_days - bench.turnover_aggregate;
      comparison = { industry: industry_key, industry_aggregate: bench.turnover_aggregate, delta, source: bench.source, year: bench.year };
    }
  }
  return { turnover, days_sales_of_inventory: dsi, dsi_note, average_inventory: avg, comparison };
}

export const inventoryTurnoverExample = { inputs: { cogs: 2000000, beginning_inventory: 250000, ending_inventory: 270000, period_days: 365, industry_key: "retail_general" } };

// --- 244: Cash Conversion Cycle ---

// dims: in { dso: T, dio: T, dpo: T }
//        out: { ccc_days: T, dso: T, dio: T, dpo: T, dio_contribution: T, dso_contribution: T, dpo_contribution: T }
// (CCC = DIO + DSO - DPO. All three inputs and the sum are
//  expressed as days (dimensionless count per the §7.1 count
//  convention); contributions are signed copies of the inputs.)
export function computeCashConversionCycle({ dso = 0, dio = 0, dpo = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  dso = Number(dso); dio = Number(dio); dpo = Number(dpo);
  if (!(dso >= 0) || !(dio >= 0) || !(dpo >= 0)) return { error: "Days values cannot be negative." };
  const ccc = dio + dso - dpo;
  return { ccc_days: ccc, dso, dio, dpo, dio_contribution: dio, dso_contribution: dso, dpo_contribution: -dpo };
}

export const cccExample = { inputs: { dso: 45, dio: 60, dpo: 30 } };

// --- 245: Mileage Log Roll-Up ---
//
// Sums business miles, applies the published IRS standard rate for the
// year. Companion to v3 utility 107.

// dims: in { trips: dimensionless, tax_year: dimensionless }
//        out: { trip_count: dimensionless, business_miles: L, deductible_amount: dimensionless, standard_rate: dimensionless, rate_split: dimensionless, tax_year: dimensionless, total_miles_implied: L, personal_miles_implied: L, parameters: dimensionless }
// (Trip records are caller-typed dimensionless arrays;
//  business / personal / total-implied miles surface as length `L`
//  (each odometer reading is a length, the difference is the same
//  length). The IRS published per-mile rate has units of dollars-
//  per-length (`L^-1` against monetary aggregates); deductible
//  amount = miles * rate stays a dimensionless dollar aggregate
//  per the §7.1 monetary convention.)
export function computeMileageRollup({ trips = [], tax_year = 2026 }) {
  if (!Array.isArray(trips)) return { error: "Trips must be an array." };
  // This guard read `t.miles` until 2026-11-26, and the loop below has always
  // read `t.business_miles` -- so it guarded a sub-key nothing in this project
  // produces or consumes, and its stated rule had never once fired. The
  // predicate collapsed to `!t`: only a null row was caught. A negative trip
  // came through and returned a NEGATIVE deductible (-$16.80 on the worked
  // example) while inflating implied personal miles from 1 to 85.
  //
  // Same shape as the truss-capacity defect check-list-inputs.mjs was written
  // for -- a key the compute never reads -- except on the GUARD rather than on
  // the data, where no reachability test was looking.
  if (trips.some((t) => !t || Number(t.business_miles) < 0 || !Number.isFinite(Number(t.business_miles ?? 0)))) return { error: "Each trip needs business miles of zero or more." };
  const rate_row = STANDARD_MILEAGE_RATES[tax_year];
  if (!rate_row) return { error: "Tax year " + tax_year + " not bundled." };
  const rate = rate_row.business;
  let business_miles = 0;
  let deductible = 0;
  let total_miles_implied = 0;
  let total_personal_implied = 0;
  for (const t of trips) {
    const m = Number(t.business_miles) || 0;
    business_miles += m;
    deductible += m * mileageRateForDate(rate_row, t.date);
    const start = Number(t.start_odometer);
    const end = Number(t.end_odometer);
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      const span = end - start;
      total_miles_implied += span;
      total_personal_implied += Math.max(0, span - m);
    }
  }
  // With one rate for the year the blend is that rate exactly; with a mid-year
  // revision it is the miles-weighted rate actually applied, which is the number
  // a reader checking the total against the miles needs to see.
  const applied_rate = business_miles > 0 ? deductible / business_miles : rate;
  return {
    trip_count: trips.length, business_miles, deductible_amount: deductible,
    standard_rate: applied_rate, tax_year,
    rate_split: rate_row.periods
      ? rate_row.periods.map((p) => "$" + p.business.toFixed(3) + "/mi from " + p.from + " (" + p.notice + ")").join("; ")
      : null,
    total_miles_implied: total_miles_implied || null,
    personal_miles_implied: total_personal_implied || null,
    parameters: rate_row,
  };
}

export const mileageRollupExample = {
  inputs: {
    tax_year: 2025,
    trips: [
      { date: "2025-03-01", business_miles: 42, purpose: "Client visit", start_odometer: 12300, end_odometer: 12342 },
      { date: "2025-03-04", business_miles: 18, purpose: "Supply run", start_odometer: 12342, end_odometer: 12361 },
    ],
  },
};

// --- spec-v17 R.3 Home office: simplified vs actual ---
//
// IRS Pub 587 / Form 8829. The simplified method is $5/ft^2 of the office
// up to a 300 ft^2 / $1,500 cap (Rev. Proc. 2013-13, unchanged since
// 2013). The actual method prorates total home expenses by the
// office-use percent (office ft^2 / home ft^2). The tile reports the
// higher of the two so the filer can pick the larger deduction.
const HOME_OFFICE_SIMPLIFIED_RATE = 5;   // $/ft^2
const HOME_OFFICE_SIMPLIFIED_MAX_FT2 = 300;
const HOME_OFFICE_SIMPLIFIED_CAP = 1500; // $5 x 300

// dims: in { office_ft2: L^2, home_ft2: L^2, total_home_expenses: dimensionless } out: { simplified_deduction: dimensionless, actual_deduction: dimensionless, recommended_deduction: dimensionless, office_use_pct: dimensionless, home_ft2: L^2, office_ft2: L^2, total_home_expenses: dimensionless }
export function computeHomeOffice({
  office_ft2 = 0,
  home_ft2 = 0,
  total_home_expenses = 0,
} = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const office = Number(office_ft2);
  const home = Number(home_ft2);
  const expenses = Number(total_home_expenses) || 0;
  if (!(office > 0)) return { error: "Enter a positive home-office area (ft^2)." };
  if (!(home > 0)) return { error: "Enter a positive total home area (ft^2)." };
  if (office > home) return { error: "Home-office area cannot exceed total home area." };
  if (!(expenses >= 0)) return { error: "Total home expenses cannot be negative." };

  // Simplified method: $5/ft^2 up to 300 ft^2 ($1,500 cap).
  const simplified_ft2 = Math.min(office, HOME_OFFICE_SIMPLIFIED_MAX_FT2);
  const simplified_deduction = Math.min(simplified_ft2 * HOME_OFFICE_SIMPLIFIED_RATE, HOME_OFFICE_SIMPLIFIED_CAP);

  // Actual method: office-use percent applied to total home expenses.
  const office_use_pct = (office / home) * 100;
  const actual_deduction = (office / home) * expenses;

  const recommended_deduction = Math.max(simplified_deduction, actual_deduction);
  const recommended_method = actual_deduction > simplified_deduction ? "actual" : "simplified";

  const warnings = [];
  if (office > HOME_OFFICE_SIMPLIFIED_MAX_FT2) warnings.push("Office exceeds the 300 ft^2 simplified-method cap; the simplified deduction is fixed at $1,500. The actual method has no area cap.");
  if (office_use_pct > 50) warnings.push("Office-use percent above 50% is unusual for a home office; verify the office is used regularly and exclusively for business.");
  if (recommended_method === "actual") warnings.push("The actual method requires Form 8829 and triggers depreciation recapture on the home's eventual sale; the simplified method does not.");

  return {
    office_ft2: office,
    home_ft2: home,
    total_home_expenses: expenses,
    office_use_pct,
    simplified_deduction,
    actual_deduction,
    recommended_deduction,
    recommended_method,
    warnings,
  };
}

export const homeOfficeExample = {
  // 200 ft^2 office in a 2,000 ft^2 home, $24,000 total home expenses.
  // Simplified = 200 x $5 = $1,000. Actual = (200/2000) x 24,000 = $2,400.
  // Higher = actual $2,400.
  inputs: { office_ft2: 200, home_ft2: 2000, total_home_expenses: 24000 },
};

// --- Inline notice (v5 tax-law variant) ---

const TAX_LAW_NOTICE = "Estimate only. Tax law changes. Confirm with the current IRS publication or a licensed CPA before filing.";

function makeNotice(text) {
  const p = document.createElement("p");
  p.className = "tool-notice";
  p.textContent = text;
  return p;
}

// --- Renderers ---
//
// Renderers are deliberately compact: live render with debounce, citation
// line, output rows. Tabular outputs (240, 245) emit a small table.

function renderStraightLine(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IRS Publication 946 Chapter 1, Straight-Line Method. Cited by name.";
  inputRegion.appendChild(makeNotice(TAX_LAW_NOTICE));
  const cost = makeNumber("Asset cost (USD)", "sl-cost", { step: "any", min: "0" });
  const salvage = makeNumber("Salvage value (USD)", "sl-salvage", { step: "any", min: "0" });
  const life = makeNumber("Useful life (years)", "sl-life", { step: "1", min: "1" });
  const yoi = makeNumber("Year of interest", "sl-yoi", { step: "1", min: "1" });
  for (const f of [cost, salvage, life, yoi]) inputRegion.appendChild(f.wrap);
  const annual = makeOutputLine(outputRegion, "Annual depreciation", "sl-out-annual");
  const accum = makeOutputLine(outputRegion, "Accumulated through year", "sl-out-accum");
  const book = makeOutputLine(outputRegion, "Remaining book value", "sl-out-book");
  const update = debounce(() => {
    const r = computeStraightLine({
      cost: Number(cost.input.value), salvage: Number(salvage.input.value),
      life_years: Number(life.input.value), year_of_interest: Number(yoi.input.value),
    }); stepsFor(outputRegion, inputRegion, ["cost", "salvage", "life_years", "year_of_interest"], r);
    if (r.error) { annual.textContent = r.error; accum.textContent = ""; book.textContent = ""; return; }
    annual.textContent = "$" + fmt(r.annual_depreciation, 2);
    accum.textContent = "$" + fmt(r.accumulated_depreciation, 2);
    book.textContent = "$" + fmt(r.book_value, 2);
  }, DEBOUNCE_MS);
  for (const f of [cost, salvage, life, yoi]) f.input.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    cost.input.value = 10000; salvage.input.value = 1000; life.input.value = 5; yoi.input.value = 1;
    update();
  });
}

function renderMacrs(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IRS Publication 946 Tables A-1 (200%/150% DB, half-year). Table by class life.";
  inputRegion.appendChild(makeNotice(TAX_LAW_NOTICE));
  const macrsLabel = document.createElement("span"); macrsLabel.textContent = "MACRS";
  inputRegion.appendChild(macrsLabel);
  attachGlossaryTooltip(macrsLabel, "MACRS");
  const cost = makeNumber("Asset cost (USD)", "mc-cost", { step: "any", min: "0" });
  const cls = makeSelect("Class life (years)", "mc-class",
    [3, 5, 7, 10, 15, 20].map((v) => ({ value: String(v), label: v + "-year" })));
  cls.select.value = "5";
  const yoi = makeNumber("Year of interest", "mc-yoi", { step: "1", min: "1" });
  yoi.input.value = "1";
  for (const f of [cost, cls, yoi]) inputRegion.appendChild(f.wrap);
  const yearOut = makeOutputLine(outputRegion, "Year depreciation", "mc-out-y");
  const accumOut = makeOutputLine(outputRegion, "Accumulated", "mc-out-acc");
  const bookOut = makeOutputLine(outputRegion, "Book value", "mc-out-bv");
  const tableWrap = document.createElement("div");
  tableWrap.id = "mc-out-schedule";
  // The 5-column MACRS schedule is wider than a 320px phone; the wrapper
  // owns the horizontal scroll so only the table scrolls and the page
  // never does (same contract as the loan-amortization schedule above).
  tableWrap.className = "tabular-tool";
  outputRegion.appendChild(tableWrap);
  const update = debounce(() => {
    const r = computeMacrs({
      cost: Number(cost.input.value), class_life: Number(cls.select.value),
      convention: "half_year", year_of_interest: Number(yoi.input.value),
    }); stepsFor(outputRegion, inputRegion, ["cost", "class_life", "convention", "year_of_interest"], r);
    while (tableWrap.firstChild) tableWrap.removeChild(tableWrap.firstChild);
    if (r.error) { yearOut.textContent = r.error; accumOut.textContent = ""; bookOut.textContent = ""; return; }
    yearOut.textContent = "$" + fmt(r.year_depreciation, 2);
    accumOut.textContent = "$" + fmt(r.accumulated_depreciation, 2);
    bookOut.textContent = "$" + fmt(r.book_value, 2);
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const trh = document.createElement("tr");
    for (const h of ["Year", "Percent", "Depreciation", "Accumulated", "Book value"]) {
      const th = document.createElement("th"); th.textContent = h; trh.appendChild(th);
    }
    thead.appendChild(trh); table.appendChild(thead);
    const tbody = document.createElement("tbody");
    for (const row of r.schedule) {
      const tr = document.createElement("tr");
      for (const v of [row.year, fmt(row.percent, 4), "$" + fmt(row.depreciation, 2), "$" + fmt(row.accumulated, 2), "$" + fmt(row.book_value, 2)]) {
        const td = document.createElement("td"); td.textContent = String(v); tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody); tableWrap.appendChild(table);
  }, DEBOUNCE_MS);
  for (const el of [cost.input, cls.select, yoi.input]) el.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    cost.input.value = 50000; cls.select.value = "5"; yoi.input.value = "1"; update();
  });
}

function renderSection179(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IRC 179 cap and phase-out from IRS annual revenue procedures (Pub 946); bonus depreciation per IRC 168(k). The One Big Beautiful Bill Act raised the 2025 cap to $2,500,000 / $4,000,000 phase-out and made bonus a permanent 100% for property acquired after 2025-01-19 (IRS Notice 2026-11); 2026 is $2,560,000 / $4,090,000. Per-year parameters bundled.";
  inputRegion.appendChild(makeNotice(TAX_LAW_NOTICE));
  const s179Term = document.createElement("span"); s179Term.textContent = "Section 179"; inputRegion.appendChild(s179Term); attachGlossaryTooltip(s179Term, "Section_179");
  const bonusTerm = document.createElement("span"); bonusTerm.textContent = "Bonus depreciation"; bonusTerm.style.marginLeft = "12px"; inputRegion.appendChild(bonusTerm); attachGlossaryTooltip(bonusTerm, "bonus_depreciation");
  const cost = makeNumber("Asset cost (USD)", "s179-cost", { step: "any", min: "0" });
  const buPct = makeNumber("Business-use percent (%)", "s179-bu", { step: "any", min: "0", max: "100" });
  buPct.input.value = "100";
  const ti = makeNumber("Taxable income before the deduction (USD)", "s179-ti", { step: "any", min: "0" });
  const yr = makeSelect("Tax year", "s179-yr",
    Object.keys(SECTION_179_LIMITS).map((y) => ({ value: y, label: y })));
  yr.select.value = "2026";
  for (const f of [cost, buPct, ti, yr]) inputRegion.appendChild(f.wrap);
  const s179Out = makeOutputLine(outputRegion, "Section 179 deduction", "s179-out-d");
  const bonusOut = makeOutputLine(outputRegion, "Bonus depreciation", "s179-out-b");
  const remOut = makeOutputLine(outputRegion, "Remaining basis (to MACRS)", "s179-out-r");
  const update = debounce(() => {
    const r = computeSection179({
      cost: Number(cost.input.value), business_use_pct: Number(buPct.input.value),
      taxable_income: Number(ti.input.value), tax_year: Number(yr.select.value),
    }); stepsFor(outputRegion, inputRegion, ["cost", "business_use_pct", "taxable_income", "tax_year"], r);
    if (r.error) { s179Out.textContent = r.error; bonusOut.textContent = ""; remOut.textContent = ""; return; }
    s179Out.textContent = "$" + fmt(r.section_179_deduction, 2);
    bonusOut.textContent = "$" + fmt(r.bonus_depreciation, 2) + " (" + r.bonus_pct + "%)" + (r.bonus_note ? " -- " + r.bonus_note : "");
    remOut.textContent = "$" + fmt(r.remaining_basis_for_macrs, 2);
  }, DEBOUNCE_MS);
  for (const el of [cost.input, buPct.input, ti.input, yr.select]) el.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    cost.input.value = 50000; buPct.input.value = 100; ti.input.value = 200000; yr.select.value = "2025"; update();
  });
}

function renderSeTax(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Schedule SE (Form 1040). Social Security wage base from SSA annual announcement; Additional Medicare 0.9% threshold from IRC 3101(b)(2), reduced by W-2 Medicare wages per Form 8959 Part II.";
  inputRegion.appendChild(makeNotice(TAX_LAW_NOTICE));
  const ne = makeNumber("Net SE earnings (USD)", "se-ne", { step: "any", min: "0" });
  const w2 = makeNumber("W-2 wages already subject to SS (USD)", "se-w2", { step: "any", min: "0" });
  const w2m = makeNumber("W-2 Medicare wages, box 5 (USD; blank = same as SS wages)", "se-w2m", { step: "any", min: "0" });
  const yr = makeSelect("Tax year", "se-yr",
    Object.keys(SE_TAX_PARAMETERS).map((y) => ({ value: y, label: y })));
  yr.select.value = "2026";
  const fs = makeSelect("Filing status", "se-fs", [
    { value: "single", label: "Single" }, { value: "mfj", label: "Married filing jointly" },
    { value: "mfs", label: "Married filing separately" }, { value: "hoh", label: "Head of household" },
  ]);
  for (const f of [ne, w2, w2m, yr, fs]) inputRegion.appendChild(f.wrap);
  const seTot = makeOutputLine(outputRegion, "Total SE tax", "se-out-t");
  const ssOut = makeOutputLine(outputRegion, "Social Security portion", "se-out-ss");
  const medOut = makeOutputLine(outputRegion, "Medicare portion", "se-out-m");
  const addlOut = makeOutputLine(outputRegion, "Additional Medicare", "se-out-am");
  const dedOut = makeOutputLine(outputRegion, "Deductible half", "se-out-d");
  const update = debounce(() => {
    const r = computeSETax({
      net_se_earnings: Number(ne.input.value), w2_ss_wages: Number(w2.input.value),
      w2_medicare_wages: w2m.input.value === "" ? null : Number(w2m.input.value),
      tax_year: Number(yr.select.value), filing_status: fs.select.value,
    }); stepsFor(outputRegion, inputRegion, ["net_se_earnings", "w2_ss_wages", "w2_medicare_wages", "tax_year", "filing_status"], r);
    if (r.error) { seTot.textContent = r.error; ssOut.textContent = medOut.textContent = addlOut.textContent = dedOut.textContent = ""; return; }
    if (r.message) { seTot.textContent = r.message; return; }
    seTot.textContent = "$" + fmt(r.se_tax, 2);
    ssOut.textContent = "$" + fmt(r.ss_tax, 2);
    medOut.textContent = "$" + fmt(r.medicare_tax, 2);
    addlOut.textContent = "$" + fmt(r.addl_medicare_tax, 2);
    dedOut.textContent = "$" + fmt(r.deductible_half, 2);
  }, DEBOUNCE_MS);
  for (const el of [ne.input, w2.input, w2m.input, yr.select, fs.select]) el.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    ne.input.value = 80000; w2.input.value = 0; yr.select.value = "2025"; fs.select.value = "single"; update();
  });
}

function renderEstimatedTax(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IRC 6654 safe harbor; IRS Form 1040-ES quarterly schedule.";
  inputRegion.appendChild(makeNotice(TAX_LAW_NOTICE));
  const proj = makeNumber("Projected current-year tax (USD)", "et-proj", { step: "any", min: "0" });
  const prior = makeNumber("Prior-year total tax (USD)", "et-prior", { step: "any", min: "0" });
  const wh = makeNumber("Current-year withholding to date (USD)", "et-wh", { step: "any", min: "0" });
  const mult = makeSelect("Prior-year safe harbor", "et-mult", [
    { value: "1.0", label: "100% of prior year (AGI <= $150k)" },
    { value: "1.1", label: "110% of prior year (AGI > $150k)" },
  ]);
  const yr = makeSelect("Tax year", "et-yr",
    Object.keys(ESTIMATED_TAX_DUE_DATES).map((y) => ({ value: y, label: y })));
  yr.select.value = "2026";
  for (const f of [proj, prior, wh, mult, yr]) inputRegion.appendChild(f.wrap);
  const reqOut = makeOutputLine(outputRegion, "Required annual payment", "et-out-r");
  const pqOut = makeOutputLine(outputRegion, "Per-quarter installment", "et-out-q");
  const ddOut = makeOutputLine(outputRegion, "Quarterly due dates", "et-out-d");
  const update = debounce(() => {
    const r = computeEstimatedTax({
      projected_current_tax: Number(proj.input.value), prior_year_tax: Number(prior.input.value),
      current_withholding: Number(wh.input.value), prior_year_multiplier: Number(mult.select.value),
      tax_year: Number(yr.select.value),
    }); stepsFor(outputRegion, inputRegion, ["projected_current_tax", "prior_year_tax", "current_withholding", "prior_year_multiplier", "tax_year"], r);
    if (r.error) { reqOut.textContent = r.error; pqOut.textContent = ddOut.textContent = ""; return; }
    reqOut.textContent = "$" + fmt(r.required_annual_payment, 2);
    pqOut.textContent = "$" + fmt(r.per_quarter, 2);
    ddOut.textContent = (r.due_dates || []).join(", ");
  }, DEBOUNCE_MS);
  for (const el of [proj.input, prior.input, wh.input, mult.select, yr.select]) el.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    proj.input.value = 20000; prior.input.value = 18000; wh.input.value = 4000; mult.select.value = "1.0"; yr.select.value = "2025"; update();
  });
}

function renderPayroll(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IRS Publication 15-T percentage method, Worksheet 1A (2024, 2025 and 2026 single-filer schedules bundled). FICA per FICA at 6.2% / 1.45% / 0.9% Additional.";
  inputRegion.appendChild(makeNotice(TAX_LAW_NOTICE));
  const ficaTerm = document.createElement("span"); ficaTerm.textContent = "FICA"; inputRegion.appendChild(ficaTerm); attachGlossaryTooltip(ficaTerm, "FICA");
  const gross = makeNumber("Gross wages this period (USD)", "pw-g", { step: "any", min: "0" });
  const freq = makeSelect("Pay frequency", "pw-f", [
    { value: "weekly", label: "Weekly" }, { value: "biweekly", label: "Biweekly" },
    { value: "semimonthly", label: "Semimonthly" }, { value: "monthly", label: "Monthly" },
  ]);
  freq.select.value = "biweekly";
  const fs = makeSelect("Filing status", "pw-fs", [{ value: "single", label: "Single (illustrative)" }]);
  // Until 2026-09-19 the page had no year, so every payroll ran on 2025
  // brackets and the 2025 Social Security wage base.
  const yr = makeSelect("Tax year", "pw-yr", [
    { value: "2026", label: "2026", selected: true }, { value: "2025", label: "2025" }, { value: "2024", label: "2024" },
  ]);
  const ytdSs = makeNumber("YTD wages before this period (USD)", "pw-ytd", { step: "any", min: "0" });
  for (const f of [gross, freq, fs, yr, ytdSs]) inputRegion.appendChild(f.wrap);
  const fedOut = makeOutputLine(outputRegion, "Federal income tax this period", "pw-out-f");
  const ssOut = makeOutputLine(outputRegion, "Social Security this period", "pw-out-ss");
  const medOut = makeOutputLine(outputRegion, "Medicare this period", "pw-out-m");
  // In the total since the tile shipped, but not printed until 2026-11-30, so
  // past $200,000 the lines above did not add up to the total.
  const addlOut = makeOutputLine(outputRegion, "Additional Medicare this period", "pw-out-am");
  const totOut = makeOutputLine(outputRegion, "Total employee deduction", "pw-out-t");
  const update = debounce(() => {
    const r = computePayrollWithholding({
      gross_per_period: Number(gross.input.value), pay_frequency: freq.select.value,
      filing_status: fs.select.value, ytd_ss_wages: Number(ytdSs.input.value), tax_year: Number(yr.select.value),
    }); stepsFor(outputRegion, inputRegion, ["gross_per_period", "pay_frequency", "filing_status", "ytd_ss_wages", "tax_year"], r);
    if (r.error) { fedOut.textContent = r.error; ssOut.textContent = medOut.textContent = addlOut.textContent = totOut.textContent = ""; return; }
    fedOut.textContent = "$" + fmt(r.fed_income_tax_period, 2);
    ssOut.textContent = "$" + fmt(r.ss_tax_period, 2);
    medOut.textContent = "$" + fmt(r.medicare_period, 2);
    addlOut.textContent = "$" + fmt(r.addl_medicare_period, 2);
    totOut.textContent = "$" + fmt(r.total_employee_period, 2);
  }, DEBOUNCE_MS);
  for (const el of [gross.input, freq.select, fs.select, yr.select, ytdSs.input]) el.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    gross.input.value = 1500; freq.select.value = "biweekly"; yr.select.value = "2025"; ytdSs.input.value = 0; update();
  });
}

function renderAmortization(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: standard amortization formula P = (r * PV) / (1 - (1+r)^-n). First principles.";
  const principal = makeNumber("Principal (USD)", "am-p", { step: "any", min: "0" });
  const rate = makeNumber("Annual rate (percent)", "am-r", { step: "any", min: "0" });
  const term = makeNumber("Term (months)", "am-t", { step: "1", min: "1" });
  const extra = makeNumber("Extra principal per month (USD, optional)", "am-x", { step: "any", min: "0" });
  const first = makeText("First payment date (YYYY-MM-DD or MM/DD/YYYY, optional; dates the schedule)", "am-d", { placeholder: "2026-01-01" });
  for (const f of [principal, rate, term, extra, first]) inputRegion.appendChild(f.wrap);
  const pmt = makeOutputLine(outputRegion, "Payment", "am-out-pmt");
  const ti = makeOutputLine(outputRegion, "Total interest", "am-out-ti");
  const po = makeOutputLine(outputRegion, "Payoff in (months)", "am-out-po");
  const tableWrap = document.createElement("div");
  tableWrap.id = "am-out-schedule";
  tableWrap.className = "tabular-tool";
  outputRegion.appendChild(tableWrap);
  const update = debounce(() => {
    const r = computeAmortization({
      principal: Number(principal.input.value), annual_rate_pct: Number(rate.input.value),
      term_months: Number(term.input.value), extra_principal: Number(extra.input.value || 0),
      first_payment_date: first.input.value.trim() || null,
    }); stepsFor(outputRegion, inputRegion, ["principal", "annual_rate_pct", "term_months", "extra_principal", "first_payment_date"], r);
    while (tableWrap.firstChild) tableWrap.removeChild(tableWrap.firstChild);
    if (r.error) { pmt.textContent = r.error; ti.textContent = po.textContent = ""; return; }
    pmt.textContent = "$" + fmt(r.payment, 2);
    ti.textContent = "$" + fmt(r.total_interest, 2);
    po.textContent = String(r.payoff_month);
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const trh = document.createElement("tr");
    const dated = r.schedule.length > 0 && r.schedule[0].date != null;
    for (const h of dated ? ["Month", "Date", "Payment", "Principal", "Interest", "Balance"] : ["Month", "Payment", "Principal", "Interest", "Balance"]) {
      const th = document.createElement("th"); th.textContent = h; trh.appendChild(th);
    }
    thead.appendChild(trh); table.appendChild(thead);
    const tbody = document.createElement("tbody");
    for (const row of r.schedule) {
      const tr = document.createElement("tr");
      for (const v of [row.month, ...(dated ? [row.date] : []), "$" + fmt(row.payment, 2), "$" + fmt(row.principal, 2), "$" + fmt(row.interest, 2), "$" + fmt(row.balance, 2)]) {
        const td = document.createElement("td"); td.textContent = String(v); tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody); tableWrap.appendChild(table);
    attachCsvExport({
      table, parent: tableWrap, toolId: "loan-amortization",
      inputProvider: () => principal.input.value + "|" + rate.input.value + "|" + term.input.value + "|" + extra.input.value + "|" + first.input.value,
    });
  }, DEBOUNCE_MS);
  for (const f of [principal, rate, term, extra, first]) f.input.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    principal.input.value = 250000; rate.input.value = 6.5; term.input.value = 360; update();
  });
}

function renderBreakeven(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: contribution-margin algebra. First principles.";
  const cmTerm = document.createElement("span"); cmTerm.textContent = "Contribution margin"; inputRegion.appendChild(cmTerm); attachGlossaryTooltip(cmTerm, "contribution_margin");
  const fc = makeNumber("Fixed costs (USD)", "be-fc", { step: "any", min: "0" });
  const vc = makeNumber("Variable cost per unit (USD)", "be-vc", { step: "any", min: "0" });
  const sp = makeNumber("Sale price per unit (USD)", "be-sp", { step: "any", min: "0" });
  const tu = makeNumber("Target sales volume (units, optional)", "be-tu", { step: "any", min: "0" });
  const mg = makeNumber("Gross margin (%, optional: with no unit price, break-even revenue)", "be-mg", { step: "any", min: "0" });
  for (const f of [fc, vc, sp, tu, mg]) inputRegion.appendChild(f.wrap);
  const beU = makeOutputLine(outputRegion, "Breakeven units", "be-out-u");
  const beR = makeOutputLine(outputRegion, "Breakeven revenue", "be-out-r");
  const cm = makeOutputLine(outputRegion, "Contribution margin per unit", "be-out-cm");
  const cmr = makeOutputLine(outputRegion, "Contribution margin ratio", "be-out-cmr");
  const mos = makeOutputLine(outputRegion, "Margin of safety", "be-out-mos");
  const update = debounce(() => {
    const r = computeBreakeven({
      fixed_costs: Number(fc.input.value), variable_cost_per_unit: Number(vc.input.value),
      sale_price_per_unit: Number(sp.input.value), target_units: Number(tu.input.value || 0),
      margin_pct: mg.input.value === "" ? null : Number(mg.input.value),
    }); stepsFor(outputRegion, inputRegion, ["fixed_costs", "variable_cost_per_unit", "sale_price_per_unit", "target_units", "margin_pct"], r);
    if (r.error) { beU.textContent = r.error; beR.textContent = cm.textContent = cmr.textContent = mos.textContent = ""; return; }
    const byM = r.breakeven_units === undefined;
    beU.textContent = byM ? "-" : fmt(r.breakeven_units, 2);
    beR.textContent = "$" + fmt(r.breakeven_revenue, 2);
    cm.textContent = byM ? "-" : "$" + fmt(r.contribution_margin, 2);
    cmr.textContent = fmt(r.contribution_margin_ratio * 100, 2) + "%";
    mos.textContent = byM ? "-" : r.margin_of_safety_units == null ? "-" : r.below_breakeven ? "none: the target is below break-even, a loss of $" + fmt(r.loss_at_target, 2) : fmt(r.margin_of_safety_units, 2) + " units (" + fmt(r.margin_of_safety_pct * 100, 2) + "%)";
  }, DEBOUNCE_MS);
  for (const f of [fc, vc, sp, tu, mg]) f.input.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    fc.input.value = 50000; vc.input.value = 8; sp.input.value = 20; tu.input.value = 6000; mg.input.value = ""; update();
  });
}

function renderSalesTaxCompound(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: arithmetic. State and local rates supplied by user.";
  const pre = makeNumber("Pre-tax amount (USD)", "stc-pre", { step: "any", min: "0" });
  const post = makeNumber("Post-tax amount (USD)", "stc-post", { step: "any", min: "0" });
  const r1 = makeNumber("Rate 1 (%, state)", "stc-r1", { step: "any", min: "0" });
  const r2 = makeNumber("Rate 2 (%, local)", "stc-r2", { step: "any", min: "0" });
  for (const f of [pre, post, r1, r2]) inputRegion.appendChild(f.wrap);
  const taxOut = makeOutputLine(outputRegion, "Tax", "stc-out-t");
  const totOut = makeOutputLine(outputRegion, "Pre / post-tax", "stc-out-p");
  const update = debounce(() => {
    const r = computeSalesTaxCompound({
      pre_tax: Number(pre.input.value || 0), post_tax: Number(post.input.value || 0),
      rate1_pct: Number(r1.input.value || 0), rate2_pct: Number(r2.input.value || 0),
    }); stepsFor(outputRegion, inputRegion, ["pre_tax", "post_tax", "rate1_pct", "rate2_pct"], r);
    if (r.error) { taxOut.textContent = r.error; totOut.textContent = ""; return; }
    taxOut.textContent = "$" + fmt(r.tax, 2);
    totOut.textContent = "$" + fmt(r.pre_tax, 2) + " / $" + fmt(r.post_tax, 2);
  }, DEBOUNCE_MS);
  for (const f of [pre, post, r1, r2]) f.input.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    pre.input.value = 1000; post.input.value = ""; r1.input.value = 6.25; r2.input.value = 1.5; update();
  });
}

function renderInventoryTurnover(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: turnover = COGS / avg inventory; DSI = period_days / turnover. The industry figures are Census ARTS 2022 (benchmarked) AGGREGATES, not medians across firms: COGS from that survey's own gross-margin and purchases tables over its average inventory.";
  const cogs = makeNumber("COGS (USD)", "it-cogs", { step: "any", min: "0" });
  const bi = makeNumber("Beginning inventory (USD)", "it-bi", { step: "any", min: "0" });
  const ei = makeNumber("Ending inventory (USD)", "it-ei", { step: "any", min: "0" });
  const days = makeNumber("Period days", "it-d", { step: "1", min: "1" });
  days.input.value = "365";
  const ind = makeSelect("Industry (for comparison)", "it-ind",
    [{ value: "", label: "(none)" }].concat(Object.entries(INVENTORY_BENCHMARKS).map(([k, v]) => ({ value: k, label: k.replace(/_/g, " ") + " (industry " + v.turnover_aggregate + ")" }))));
  for (const f of [cogs, bi, ei, days, ind]) inputRegion.appendChild(f.wrap);
  const tn = makeOutputLine(outputRegion, "Turnover", "it-out-t");
  const dsi = makeOutputLine(outputRegion, "Days sales of inventory", "it-out-dsi");
  const cmp = makeOutputLine(outputRegion, "Industry comparison", "it-out-c");
  const update = debounce(() => {
    const r = computeInventoryTurnover({
      cogs: Number(cogs.input.value), beginning_inventory: Number(bi.input.value),
      ending_inventory: Number(ei.input.value), period_days: Number(days.input.value),
      industry_key: ind.select.value || null,
    }); stepsFor(outputRegion, inputRegion, ["cogs", "beginning_inventory", "ending_inventory", "period_days", "industry_key"], r);
    if (r.error) { tn.textContent = r.error; dsi.textContent = cmp.textContent = ""; return; }
    tn.textContent = fmt(r.turnover, 2) + "x";
    dsi.textContent = r.days_sales_of_inventory === null ? "n/a (no COGS in period)" : fmt(r.days_sales_of_inventory, 1) + " days";
    cmp.textContent = r.comparison
      ? r.comparison.industry + ": industry aggregate " + fmt(r.comparison.industry_aggregate, 1) + "x a year (" + r.comparison.year + "); annualized delta " + (r.comparison.delta >= 0 ? "+" : "") + fmt(r.comparison.delta, 2) + "x"
      : "-";
  }, DEBOUNCE_MS);
  for (const el of [cogs.input, bi.input, ei.input, days.input, ind.select]) el.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    cogs.input.value = 2000000; bi.input.value = 250000; ei.input.value = 270000; days.input.value = 365; ind.select.value = "retail_general"; update();
  });
}

function renderCcc(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: CCC = DIO + DSO - DPO. Standard working-capital identity.";
  for (const k of ["DSO", "DIO", "DPO"]) {
    const t = document.createElement("span"); t.textContent = k; t.style.marginRight = "12px";
    inputRegion.appendChild(t); attachGlossaryTooltip(t, k);
  }
  const dso = makeNumber("DSO (days)", "ccc-dso", { step: "any", min: "0" });
  const dio = makeNumber("DIO (days)", "ccc-dio", { step: "any", min: "0" });
  const dpo = makeNumber("DPO (days)", "ccc-dpo", { step: "any", min: "0" });
  for (const f of [dso, dio, dpo]) inputRegion.appendChild(f.wrap);
  const out = makeOutputLine(outputRegion, "Cash conversion cycle", "ccc-out");
  const breakdown = makeOutputLine(outputRegion, "Breakdown", "ccc-out-b");
  const update = debounce(() => {
    const r = computeCashConversionCycle({
      dso: Number(dso.input.value), dio: Number(dio.input.value), dpo: Number(dpo.input.value),
    }); stepsFor(outputRegion, inputRegion, ["dso", "dio", "dpo"], r);
    if (r.error) { out.textContent = r.error; breakdown.textContent = ""; return; }
    out.textContent = fmt(r.ccc_days, 1) + " days";
    breakdown.textContent = "DIO " + fmt(r.dio, 1) + " + DSO " + fmt(r.dso, 1) + " - DPO " + fmt(r.dpo, 1);
  }, DEBOUNCE_MS);
  for (const f of [dso, dio, dpo]) f.input.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    dso.input.value = 45; dio.input.value = 60; dpo.input.value = 30; update();
  });
}

function renderMileageRollup(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: IRS standard mileage rate (annual notice). Per-year rate bundled.";
  inputRegion.appendChild(makeNotice(TAX_LAW_NOTICE));
  const yr = makeSelect("Tax year", "ml-yr",
    Object.keys(STANDARD_MILEAGE_RATES).map((y) => ({ value: y, label: y })));
  yr.select.value = "2026";
  inputRegion.appendChild(yr.wrap);
  // Optional start and end odometer readings let the tile check the personal miles the
  // compute already derives (the published example carries them; the box could not, until 2026-11-15).
  const ta = makeTextarea("Trips (date,miles,purpose[,start odometer,end odometer]; one per line)", "ml-trips", { rows: "4" });
  ta.input.placeholder = "2025-03-01,42,Client visit,12300,12342";
  inputRegion.appendChild(ta.wrap);
  const milesOut = makeOutputLine(outputRegion, "Total business miles", "ml-out-m");
  const dedOut = makeOutputLine(outputRegion, "Deductible amount", "ml-out-d");
  const rateOut = makeOutputLine(outputRegion, "Rate applied", "ml-out-r");
  const odoOut = makeOutputLine(outputRegion, "Odometer check", "ml-out-o");
  const tableWrap = document.createElement("div");
  tableWrap.id = "ml-out-schedule";
  tableWrap.className = "tabular-tool";
  outputRegion.appendChild(tableWrap);
  const update = debounce(() => {
    // A line whose miles are not a number was dropped without a word until 2026-11-15.
    const tripLines = String(ta.input.value || "").split("\n").map((l) => l.trim()).filter(Boolean);
    const badTrip = tripLines.findIndex((l) => { const m = (l.split(",")[1] || "").trim(); return m === "" || !Number.isFinite(Number(m)); });
    // A thousands comma ("1,250" miles, "12,345" odometer) split into two fields and read as 1 mile.
    // Refused since 2026-11-15: a 1-3 digit field followed by an exactly 3-digit one, from the miles on.
    const grouped = tripLines.findIndex((l) => { const p = l.split(",").map((s) => s.trim()); return p.some((x, i) => i >= 1 && i + 1 < p.length && /^\d{1,3}$/.test(x) && /^\d{3}$/.test(p[i + 1])); });
    if (grouped >= 0) { while (tableWrap.firstChild) tableWrap.removeChild(tableWrap.firstChild); milesOut.textContent = "Line " + (grouped + 1) + ": write 1250, not 1,250 -- commas separate the fields: " + tripLines[grouped].slice(0, 40); dedOut.textContent = rateOut.textContent = odoOut.textContent = ""; return; }
    if (badTrip >= 0) { while (tableWrap.firstChild) tableWrap.removeChild(tableWrap.firstChild); milesOut.textContent = "Line " + (badTrip + 1) + " needs date,miles,purpose: " + tripLines[badTrip].slice(0, 40); dedOut.textContent = rateOut.textContent = odoOut.textContent = ""; return; }
    const trips = String(ta.input.value || "").split("\n").map((line) => {
      const parts = line.split(",").map((s) => s.trim());
      const trip = { date: parts[0] || "", business_miles: Number(parts[1]) || 0, purpose: parts[2] || "" };
      if (parts[3] !== undefined && parts[3] !== "" && parts[4] !== undefined && parts[4] !== "") { trip.start_odometer = Number(parts[3]); trip.end_odometer = Number(parts[4]); }
      return trip;
    }).filter((t) => t.business_miles > 0);
    const r = computeMileageRollup({ trips, tax_year: Number(yr.select.value) }); stepsFor(outputRegion, inputRegion, ["trips", "tax_year"], r);
    while (tableWrap.firstChild) tableWrap.removeChild(tableWrap.firstChild);
    if (r.error) { milesOut.textContent = r.error; dedOut.textContent = rateOut.textContent = odoOut.textContent = ""; return; }
    milesOut.textContent = fmt(r.business_miles, 1);
    dedOut.textContent = "$" + fmt(r.deductible_amount, 2);
    rateOut.textContent = r.rate_split
      ? "$" + r.standard_rate.toFixed(3) + " / mile (blended: " + r.rate_split + ")"
      : "$" + r.standard_rate.toFixed(3) + " / mile";
    odoOut.textContent = r.total_miles_implied === null
      ? "(add start and end odometer readings to a line to check its personal miles)"
      : fmt(r.total_miles_implied, 1) + " mi on the odometer across the logged trips, " + fmt(r.personal_miles_implied || 0, 1) + " of them personal";
    if (trips.length === 0) return;
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const trh = document.createElement("tr");
    for (const h of ["Date", "Miles", "Purpose", "Deductible"]) {
      const th = document.createElement("th"); th.textContent = h; trh.appendChild(th);
    }
    thead.appendChild(trh); table.appendChild(thead);
    const tbody = document.createElement("tbody");
    for (const t of trips) {
      const tr = document.createElement("tr");
      const trip_rate = mileageRateForDate(STANDARD_MILEAGE_RATES[Number(yr.select.value)], t.date);
      for (const v of [t.date, fmt(t.business_miles, 1), t.purpose, "$" + fmt(t.business_miles * trip_rate, 2)]) {
        const td = document.createElement("td"); td.textContent = String(v); tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody); tableWrap.appendChild(table);
    attachCsvExport({
      table, parent: tableWrap, toolId: "mileage-rollup",
      inputProvider: () => yr.select.value + "|" + ta.input.value,
    });
  }, DEBOUNCE_MS);
  yr.select.addEventListener("input", update);
  ta.input.addEventListener("input", update);
  attachExampleButton(inputRegion, () => {
    yr.select.value = "2025";
    ta.input.value = "2025-03-01,42,Client visit,12300,12342\n2025-03-04,18,Supply run,12342,12361";
    update();
  });
}

function renderHomeOffice(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per IRS Publication 587 (Business Use of Your Home) and Form 8829. Simplified method: $5/ft^2 up to 300 ft^2 ($1,500 cap, Rev. Proc. 2013-13). Actual method: (office ft^2 / home ft^2) x total home expenses. The tile reports the higher of the two. Free at irs.gov.";
  inputRegion.appendChild(makeNotice(TAX_LAW_NOTICE));
  const office = makeNumber("Home-office area (ft²)", "ho-office", { step: "any", min: "0" });
  const home = makeNumber("Total home area (ft²)", "ho-home", { step: "any", min: "0" });
  const expenses = makeNumber("Total home expenses ($/yr)", "ho-exp", { step: "any", min: "0" });
  for (const f of [office, home, expenses]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => {
    office.input.value = "200"; home.input.value = "2000"; expenses.input.value = "24000"; update();
  });

  const oSimplified = makeOutputLine(outputRegion, "Simplified method", "ho-out-s");
  const oActual = makeOutputLine(outputRegion, "Actual method", "ho-out-a");
  const oRec = makeOutputLine(outputRegion, "Recommended (higher)", "ho-out-r");
  const oNote = makeOutputLine(outputRegion, "Notes", "ho-out-note");

  function readNum(input) { if (input.value === "") return null; const n = Number(input.value); return Number.isFinite(n) ? n : null; }
  const update = debounce(() => {
    const r = computeHomeOffice({
      office_ft2: readNum(office.input),
      home_ft2: readNum(home.input),
      total_home_expenses: readNum(expenses.input),
    }); stepsFor(outputRegion, inputRegion, ["office_ft2", "home_ft2", "total_home_expenses"], r);
    if (r.error) { oSimplified.textContent = r.error; oActual.textContent = "-"; oRec.textContent = "-"; oNote.textContent = ""; return; }
    oSimplified.textContent = "$" + fmt(r.simplified_deduction, 0) + " (" + fmt(Math.min(r.office_ft2, 300), 0) + " ft^2 x $5)";
    oActual.textContent = "$" + fmt(r.actual_deduction, 0) + " (" + fmt(r.office_use_pct, 1) + "% of $" + fmt(r.total_home_expenses, 0) + ")";
    oRec.textContent = "$" + fmt(r.recommended_deduction, 0) + " via the " + r.recommended_method + " method";
    oNote.textContent = r.warnings.length ? r.warnings.join(" ") : "Office must be used regularly and exclusively for business. Estimate only; a CPA governs the filed return.";
  }, DEBOUNCE_MS);
  for (const f of [office, home, expenses]) f.input.addEventListener("input", update);
}

export const ACCOUNTING_RENDERERS = {
  "straight-line-depreciation": renderStraightLine,
  "macrs-depreciation": renderMacrs,
  "section-179": renderSection179,
  "se-tax": renderSeTax,
  "estimated-tax": renderEstimatedTax,
  "payroll-withholding": renderPayroll,
  "loan-amortization": renderAmortization,
  "breakeven": renderBreakeven,
  "sales-tax-compound": renderSalesTaxCompound,
  "inventory-turnover": renderInventoryTurnover,
  "cash-conversion-cycle": renderCcc,
  "mileage-rollup": renderMileageRollup,
  "home-office": renderHomeOffice,
};

// ===========================================================================
// spec-v20 Phase R - three new accounting tiles (v18/v21 tile contract).
// ===========================================================================

// --- v20 R.1: Declining-balance depreciation (`declining-balance-depreciation`) ---
// DB_rate = factor*(1/life); dep = book_begin*DB_rate, floored so book never
// drops below salvage; optional straight-line crossover.
// dims: in { cost: dimensionless, salvage: dimensionless, life_yr: T, factor: dimensionless, year: dimensionless, sl_switch: dimensionless } out: { book_value: dimensionless, year_depreciation: dimensionless, accumulated_depreciation: dimensionless, db_rate: dimensionless }
export function computeDecliningBalanceDepreciation({ cost = 0, salvage = 0, life_yr = 0, factor = 2, year = 1, sl_switch = true } = {}) {
  if (!Number.isInteger(Number(year)) || Number(year) < 1) return { error: "Year is a whole number, 1 or more." };
  if (Number(year) > Math.round(Number(life_yr)) && Number(life_yr) > 0) return { error: "Year " + year + " is past the asset's " + Math.round(Number(life_yr)) + "-year life; depreciation is $0." };
  const C = Number(cost) || 0;
  const S = Number(salvage) || 0;
  const life = Math.round(Number(life_yr) || 0);
  const fac = Number(factor) || 0;
  const yr = Math.round(Number(year) || 0);
  if (!(C > 0 && Number.isFinite(C))) return { error: "Cost must be positive ($)." };
  if (S < 0 || !Number.isFinite(S)) return { error: "Salvage must be non-negative ($)." };
  if (S >= C) return { error: "Salvage must be below cost." };
  if (!(life >= 1)) return { error: "Useful life must be at least 1 year." };
  if (life > 100) return { error: "Useful life must be 100 years or fewer." };
  if (!(fac > 0 && Number.isFinite(fac))) return { error: "DB factor must be positive (1.5 or 2.0)." };
  const rate = fac / life;
  const schedule = [];
  let book = C, accumulated = 0;
  for (let y = 1; y <= life; y++) {
    const remaining = life - y + 1;
    let ddb = book * rate;
    const sl = (book - S) / remaining;
    let dep = sl_switch ? Math.max(ddb, sl) : ddb;
    if (dep > book - S) dep = book - S; // never below salvage
    if (dep < 0) dep = 0;
    accumulated += dep;
    book = book - dep;
    schedule.push({ year: y, depreciation: dep, accumulated, book_value: book });
  }
  const row = schedule[Math.min(Math.max(yr, 1), life) - 1];
  return {
    db_rate: rate,
    schedule,
    year_depreciation: row ? row.depreciation : null,
    accumulated_depreciation: row ? row.accumulated : null,
    book_value: row ? row.book_value : null,
    note: "Salvage is NOT subtracted before applying the DB rate (unlike straight-line). Pure DDB never reaches salvage without the SL switch or a final-year plug; the SL crossover is applied when enabled.",
  };
}
export const decliningBalanceDepreciationExample = { inputs: { cost: 50000, salvage: 5000, life_yr: 5, factor: 2, year: 1, sl_switch: true } };

function renderDecliningBalanceDepreciation(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: GAAP book depreciation - ASC 360 (Property, Plant, and Equipment), by name; distinct from the macrs-depreciation tile (IRS Pub 946 tax method). Accounting information, not advice; a CPA and current GAAP govern. Salvage is NOT subtracted before applying the DB rate.";
  const cost = makeNumber("Cost ($)", "dbd-cost", { step: "any", min: "0" });
  const salvage = makeNumber("Salvage ($)", "dbd-salv", { step: "any", min: "0" });
  const life = makeNumber("Useful life (yr)", "dbd-life", { step: "1", min: "1" });
  const factor = makeSelect("DB factor", "dbd-fac", [{ value: "2", label: "200% (double-declining)", selected: true }, { value: "1.5", label: "150%" }]);
  const year = makeNumber("Year of interest", "dbd-year", { step: "1", min: "1" });
  const sw = makeCheckbox("Switch to straight-line when advantageous", "dbd-sw", true);
  for (const f of [cost, salvage, life, factor, year, sw]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cost.input.value = "50000"; salvage.input.value = "5000"; life.input.value = "5"; factor.select.value = "2"; year.input.value = "1"; sw.input.checked = true; update(); });
  const oDep = makeOutputLine(outputRegion, "Year depreciation", "dbd-out-dep");
  const oBook = makeOutputLine(outputRegion, "Accumulated / book value", "dbd-out-book");
  const oNote = makeOutputLine(outputRegion, "Note", "dbd-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeDecliningBalanceDepreciation({ cost: readNum(cost.input), salvage: readNum(salvage.input), life_yr: readNum(life.input), factor: Number(factor.select.value), year: readNum(year.input), sl_switch: sw.input.checked }); stepsFor(outputRegion, inputRegion, ["cost", "salvage", "life_yr", "factor", "year", "sl_switch"], r);
    if (r.error) { oDep.textContent = r.error; oBook.textContent = ""; oNote.textContent = ""; return; }
    oDep.textContent = "$" + fmt(r.year_depreciation, 2);
    oBook.textContent = "$" + fmt(r.accumulated_depreciation, 2) + " accumulated, $" + fmt(r.book_value, 2) + " book";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [cost.input, salvage.input, life.input, factor.select, year.input, sw.input]) f.addEventListener("input", update);
}
ACCOUNTING_RENDERERS["declining-balance-depreciation"] = renderDecliningBalanceDepreciation;

// --- spec-v1231 R: Sum-of-the-years'-digits depreciation (`sum-of-years-digits-depreciation`) ---
// SYD = n(n+1)/2; year k depreciation = (cost - salvage) x (n - k + 1) / SYD. Accelerated time-based method.
// dims: in { cost: dimensionless, salvage: dimensionless, life_yr: T, year: dimensionless } out: { year_depreciation: dimensionless, accumulated_depreciation: dimensionless, book_value: dimensionless, syd_denominator: dimensionless }
export function computeSumOfYearsDigitsDepreciation({ cost = 0, salvage = 0, life_yr = 0, year = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!Number.isInteger(Number(year)) || Number(year) < 1) return { error: "Year is a whole number, 1 or more." };
  if (Number(year) > Math.round(Number(life_yr)) && Number(life_yr) > 0) return { error: "Year " + year + " is past the asset's " + Math.round(Number(life_yr)) + "-year life; depreciation is $0." };
  const C = Number(cost) || 0;
  const S = Number(salvage) || 0;
  const life = Math.round(Number(life_yr) || 0);
  const yr = Math.round(Number(year) || 0);
  if (!(C > 0 && Number.isFinite(C))) return { error: "Cost must be positive ($)." };
  if (S < 0 || !Number.isFinite(S)) return { error: "Salvage must be non-negative ($)." };
  if (S >= C) return { error: "Salvage must be below cost." };
  if (!(life >= 1)) return { error: "Useful life must be at least 1 year." };
  if (life > 100) return { error: "Useful life must be 100 years or fewer." };
  const base = C - S;
  const syd = (life * (life + 1)) / 2;
  const schedule = [];
  let accumulated = 0;
  for (let y = 1; y <= life; y++) {
    const dep = base * (life - y + 1) / syd;
    accumulated += dep;
    schedule.push({ year: y, depreciation: dep, accumulated, book_value: C - accumulated });
  }
  const row = schedule[Math.min(Math.max(yr, 1), life) - 1];
  return {
    syd_denominator: syd,
    schedule,
    year_depreciation: row ? row.depreciation : null,
    accumulated_depreciation: row ? row.accumulated : null,
    book_value: row ? row.book_value : null,
    note: "SYD subtracts salvage first (like straight-line, unlike declining-balance), so the schedule always lands exactly on salvage in the final year. The year 1 fraction is n/SYD, falling by 1/SYD each year. A GAAP/book accelerated method, not tax MACRS.",
  };
}
export const sumOfYearsDigitsDepreciationExample = { inputs: { cost: 50000, salvage: 5000, life_yr: 5, year: 1 } };

function renderSumOfYearsDigitsDepreciation(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: GAAP book depreciation - ASC 360 (Property, Plant, and Equipment), by name; sum-of-the-years'-digits accelerated method. Distinct from the macrs-depreciation tile (IRS Pub 946 tax method). Accounting information, not advice; a CPA and current GAAP govern.";
  const cost = makeNumber("Cost ($)", "syd-cost", { step: "any", min: "0" });
  const salvage = makeNumber("Salvage ($)", "syd-salv", { step: "any", min: "0" });
  const life = makeNumber("Useful life (yr)", "syd-life", { step: "1", min: "1" });
  const year = makeNumber("Year of interest", "syd-year", { step: "1", min: "1" });
  for (const f of [cost, salvage, life, year]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cost.input.value = "50000"; salvage.input.value = "5000"; life.input.value = "5"; year.input.value = "1"; update(); });
  const oDep = makeOutputLine(outputRegion, "Year depreciation", "syd-out-dep");
  const oBook = makeOutputLine(outputRegion, "Accumulated / book value", "syd-out-book");
  const oNote = makeOutputLine(outputRegion, "Note", "syd-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeSumOfYearsDigitsDepreciation({ cost: readNum(cost.input), salvage: readNum(salvage.input), life_yr: readNum(life.input), year: readNum(year.input) }); stepsFor(outputRegion, inputRegion, ["cost", "salvage", "life_yr", "year"], r);
    if (r.error) { oDep.textContent = r.error; oBook.textContent = ""; oNote.textContent = ""; return; }
    oDep.textContent = "$" + fmt(r.year_depreciation, 2);
    oBook.textContent = "$" + fmt(r.accumulated_depreciation, 2) + " accumulated, $" + fmt(r.book_value, 2) + " book";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [cost.input, salvage.input, life.input, year.input]) f.addEventListener("input", update);
}
ACCOUNTING_RENDERERS["sum-of-years-digits-depreciation"] = renderSumOfYearsDigitsDepreciation;

// --- spec-v1244 R: Future value of an annuity (`future-value-of-annuity`) ---
// The forward time-value-of-money primitive the finance set (amortization, ROI/NPV) lacks. Ordinary
// annuity FV = PMT [((1+i)^n - 1)/i], PV = PMT [(1-(1+i)^-n)/i]; annuity-due multiplies each by (1+i).
// At i = 0 both reduce to PMT n. i is the periodic rate (rate_pct/100), n the number of payments.
// dims: in { payment: dimensionless, rate_pct: dimensionless, periods: dimensionless, timing: dimensionless } out: { future_value: dimensionless, present_value: dimensionless, total_contributions: dimensionless, interest_earned: dimensionless }
export function computeFutureValueOfAnnuity({ payment = 0, rate_pct = 0, periods = 0, timing = "ordinary" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const PMT = Number(payment) || 0;
  const rate = Number(rate_pct);
  const n = Math.round(Number(periods) || 0);
  if (!(PMT > 0)) return { error: "Payment per period must be positive ($)." };
  if (!Number.isFinite(rate) || rate < 0) return { error: "Periodic interest rate must be zero or positive (%)." };
  if (!(n >= 1)) return { error: "Number of periods must be at least 1." };
  if (n > 100000) return { error: "Number of periods must be 100,000 or fewer." };
  if (timing !== "ordinary" && timing !== "due") return { error: "Timing must be ordinary (end of period) or due (start of period)." };
  const i = rate / 100;
  const dueFactor = timing === "due" ? 1 + i : 1;
  let future_value, present_value;
  if (i === 0) {
    future_value = PMT * n;
    present_value = PMT * n;
  } else {
    future_value = PMT * ((Math.pow(1 + i, n) - 1) / i) * dueFactor;
    present_value = PMT * ((1 - Math.pow(1 + i, -n)) / i) * dueFactor;
  }
  const total_contributions = PMT * n;
  const interest_earned = future_value - total_contributions;
  if (![future_value, present_value, total_contributions, interest_earned].every(Number.isFinite)) return { error: "Annuity math is not a finite value." };
  return {
    future_value, present_value, total_contributions, interest_earned,
    note: "The future and present value of a level annuity, the forward time-value-of-money primitive the finance set (loan-amortization, upgrade-roi) builds on but never states outright. For a payment PMT made every period at a periodic rate i (the annual rate divided by the number of periods per year) over n periods: the future value FV = PMT [((1+i)^n - 1)/i] is what a stream of equal deposits grows to (a sinking fund - saving toward equipment replacement, a bond, a goal), and the present value PV = PMT [(1-(1+i)^-n)/i] is the lump sum today worth that same stream (the basis of a loan balance or a lease). An 'annuity-due' (payments at the START of each period, like rent or a lease) multiplies both by (1+i); the default here is an ordinary annuity (end of period). Depositing $500 a month at 0.5%/month (6%/yr) for 120 months grows to $81,940, of which $60,000 is your own contributions and $21,940 is interest. The rate must be per PERIOD, not per year - divide an annual rate by the periods per year first. To find the deposit needed to reach a target (the sinking-fund payment), rearrange: PMT = FV i / ((1+i)^n - 1). A bookkeeping aid; the actual account terms, compounding convention, and taxes govern.",
  };
}
export const futureValueOfAnnuityExample = { inputs: { payment: 500, rate_pct: 0.5, periods: 120, timing: "ordinary" } };

function renderFutureValueOfAnnuity(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: time-value-of-money annuity identities - ordinary annuity FV = PMT [((1+i)^n - 1)/i], PV = PMT [(1-(1+i)^-n)/i], annuity-due x (1+i); i the periodic rate, n the number of payments (standard finance, public-domain; TILA/Reg Z compounding). The rate must be per period, not per year. Accounting information, not advice; the account terms and a CPA govern.";
  const pmt = makeNumber("Payment per period ($)", "fva-pmt", { step: "any", min: "0" });
  const rate = makeNumber("Interest rate PER PERIOD (%)", "fva-rate", { step: "any", min: "0" });
  const periods = makeNumber("Number of periods", "fva-n", { step: "1", min: "1" });
  const timing = makeSelect("Payment timing", "fva-timing", [{ value: "ordinary", label: "Ordinary (end of period)", selected: true }, { value: "due", label: "Annuity-due (start of period)" }]);
  for (const f of [pmt, rate, periods, timing]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { pmt.input.value = "500"; rate.input.value = "0.5"; periods.input.value = "120"; timing.select.value = "ordinary"; update(); });
  const oFv = makeOutputLine(outputRegion, "Future value", "fva-out-fv");
  const oPv = makeOutputLine(outputRegion, "Present value", "fva-out-pv");
  const oInt = makeOutputLine(outputRegion, "Contributions / interest", "fva-out-int");
  const oNote = makeOutputLine(outputRegion, "Note", "fva-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeFutureValueOfAnnuity({ payment: readNum(pmt.input), rate_pct: readNum(rate.input), periods: readNum(periods.input), timing: timing.select.value }); stepsFor(outputRegion, inputRegion, ["payment", "rate_pct", "periods", "timing"], r);
    if (r.error) { oFv.textContent = r.error; oPv.textContent = ""; oInt.textContent = ""; oNote.textContent = ""; return; }
    oFv.textContent = "$" + fmt(r.future_value, 2);
    oPv.textContent = "$" + fmt(r.present_value, 2);
    oInt.textContent = "$" + fmt(r.total_contributions, 2) + " contributed, $" + fmt(r.interest_earned, 2) + " interest";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [pmt.input, rate.input, periods.input, timing.select]) f.addEventListener("input", update);
}
ACCOUNTING_RENDERERS["future-value-of-annuity"] = renderFutureValueOfAnnuity;

// --- spec-v1245 R: Effective annual rate / APY (`effective-annual-rate`) ---
// Converts a nominal APR at m compounds/year to the effective annual rate: EAR = (1 + APR/m)^m - 1,
// or e^APR - 1 for continuous compounding. The finance set takes a rate as given but never converts
// compounding bases. Truth in Savings / Reg DD (12 CFR 1030.2(c), Appendix A) APY definition.
const _EAR_FREQ = { annual: 1, semiannual: 2, quarterly: 4, monthly: 12, daily: 365 };
// dims: in { apr_pct: dimensionless, compounding: dimensionless } out: { ear_pct: dimensionless, periodic_rate_pct: dimensionless, periods_per_year: T^-1 }
export function computeEffectiveAnnualRate({ apr_pct = 0, compounding = "monthly" } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const apr = Number(apr_pct);
  if (!Number.isFinite(apr) || apr < 0) return { error: "Nominal APR must be zero or positive (%)." };
  const isContinuous = compounding === "continuous";
  const m = _EAR_FREQ[compounding];
  if (!isContinuous && !(m >= 1)) return { error: "Compounding must be annual, semiannual, quarterly, monthly, daily, or continuous." };
  const r = apr / 100;
  const ear = isContinuous ? Math.exp(r) - 1 : Math.pow(1 + r / m, m) - 1;
  const ear_pct = ear * 100;
  const periodic_rate_pct = isContinuous ? null : apr / m;
  if (!Number.isFinite(ear_pct)) return { error: "Effective-rate math is not a finite value." };
  return {
    ear_pct, periodic_rate_pct, continuous: isContinuous, periods_per_year: isContinuous ? null : m,
    note: "The effective annual rate (EAR, the same thing as APY) from a nominal APR and its compounding frequency: EAR = (1 + APR/m)^m - 1 for m compounds per year, or e^APR - 1 in the continuous limit. A nominal rate only equals the effective rate when it compounds once a year; more frequent compounding earns (or costs) more, so a 12% APR is really 12.36% compounded semiannually, 12.68% monthly, 12.75% daily, and 12.75% continuously. This is the number that makes two loans or two savings accounts with different compounding actually comparable, and it is the APY a US deposit account must disclose under Truth in Savings / Reg DD. The periodic rate (APR/m) is what one compounding period actually applies -- 1% a month for a 12% monthly APR. To go the other way, the nominal rate from a stated EAR is APR = m [(1+EAR)^(1/m) - 1]. Simple interest and fees (which the APR itself may or may not fold in) are separate; a bookkeeping aid, the account disclosure and a CPA govern.",
  };
}
export const effectiveAnnualRateExample = { inputs: { apr_pct: 12, compounding: "monthly" } };

function renderEffectiveAnnualRate(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: effective annual rate / APY = (1 + APR/m)^m - 1 (or e^APR - 1 continuous), the compounding identity behind the Truth in Savings / Reg DD (12 CFR 1030) APY disclosure. Inverse nominal APR = m[(1+EAR)^(1/m) - 1]. Accounting information, not advice; the account disclosure and a CPA govern.";
  const apr = makeNumber("Nominal APR (%)", "ear-apr", { step: "any", min: "0" });
  const comp = makeSelect("Compounding", "ear-comp", [
    { value: "annual", label: "Annually" }, { value: "semiannual", label: "Semiannually" },
    { value: "quarterly", label: "Quarterly" }, { value: "monthly", label: "Monthly", selected: true },
    { value: "daily", label: "Daily (365)" }, { value: "continuous", label: "Continuous" },
  ]);
  for (const f of [apr, comp]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { apr.input.value = "12"; comp.select.value = "monthly"; update(); });
  const oEar = makeOutputLine(outputRegion, "Effective annual rate (APY)", "ear-out-ear");
  const oPer = makeOutputLine(outputRegion, "Periodic rate", "ear-out-per");
  const oNote = makeOutputLine(outputRegion, "Note", "ear-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeEffectiveAnnualRate({ apr_pct: readNum(apr.input), compounding: comp.select.value }); stepsFor(outputRegion, inputRegion, ["apr_pct", "compounding"], r);
    if (r.error) { oEar.textContent = r.error; oPer.textContent = ""; oNote.textContent = ""; return; }
    oEar.textContent = fmt(r.ear_pct, 4) + "%";
    oPer.textContent = r.continuous ? "continuous (no discrete period)" : fmt(r.periodic_rate_pct, 4) + "% per period (" + r.periods_per_year + "/yr)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [apr.input]) f.addEventListener("input", update);
  comp.select.addEventListener("change", update);
}
ACCOUNTING_RENDERERS["effective-annual-rate"] = renderEffectiveAnnualRate;

// --- spec-v2012 R: Compound interest on a lump sum, with monthly additions (`compound-interest`) ---
// FV = P (1 + r/m)^(m t) for the principal. Monthly additions at each month's
// end grow at the monthly-equivalent rate i = (1 + r/m)^(m/12) - 1, so the
// deposit schedule and the compounding schedule can differ:
// FV_add = C ((1 + i)^n - 1) / i over n = 12 t months (C n when i is 0).
// dims: in { principal: dimensionless, rate_pct: dimensionless, compounding: dimensionless, years: T, monthly_contribution: dimensionless } out: { future_value: dimensionless, principal_fv: dimensionless, contributions_fv: dimensionless, total_contributions: dimensionless, interest_earned: dimensionless, apy_pct: dimensionless, doubling_years: T, months: dimensionless }
export function computeCompoundInterest({ principal = 10000, rate_pct = 5, compounding = "monthly", years = 10, monthly_contribution = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(principal >= 0)) return { error: "Starting amount cannot be negative." };
  if (!(monthly_contribution >= 0)) return { error: "Monthly addition cannot be negative (enter 0 for none)." };
  if (!(principal > 0) && !(monthly_contribution > 0)) return { error: "Enter a starting amount, a monthly addition, or both." };
  if (!(rate_pct >= 0)) return { error: "Interest rate cannot be negative (%)." };
  if (rate_pct > 100) return { error: "An annual rate above 100% is outside this calculator." };
  if (!(years > 0)) return { error: "Years must be positive." };
  if (years > 100) return { error: "Years above 100 are outside this calculator." };
  const m = _EAR_FREQ[compounding];
  if (!(m >= 1)) return { error: "Compounding must be annual, semiannual, quarterly, monthly, or daily." };
  const r = rate_pct / 100;
  const growth = Math.pow(1 + r / m, m * years);
  const principal_fv = principal * growth;
  const i = Math.pow(1 + r / m, m / 12) - 1;
  const months = Math.floor(12 * years + 1e-9);
  const contributions_fv = i > 1e-12 ? monthly_contribution * (Math.pow(1 + i, months) - 1) / i : monthly_contribution * months;
  const total_contributions = principal + monthly_contribution * months;
  const future_value = principal_fv + contributions_fv;
  const interest_earned = future_value - total_contributions;
  const apy_pct = (Math.pow(1 + r / m, m) - 1) * 100;
  const doubling_years = apy_pct > 1e-9 ? Math.log(2) / Math.log(1 + apy_pct / 100) : null;
  if (![principal_fv, contributions_fv, future_value, interest_earned, apy_pct].every(Number.isFinite)) return { error: "Compound-interest math is not a finite value." };
  return {
    future_value, principal_fv, contributions_fv, total_contributions, interest_earned, apy_pct, doubling_years, months,
    note: "Compound interest earns interest on past interest: the balance grows by (1 + rate / periods per year) each compounding period, so " + fmt(rate_pct, 2) + "% compounded " + compounding + " is an effective " + fmt(apy_pct, 3) + "% a year (APY)"
      + (doubling_years === null ? ". " : ", which doubles money in about " + fmt(doubling_years, 1) + " years (the rule of 72 gives " + fmt(72 / rate_pct, 1) + "). ")
      + (monthly_contribution > 0 ? "Monthly additions are assumed at the end of each month and earn the monthly-equivalent rate. " : "")
      + "The rate is assumed constant and before taxes, fees, and inflation; a real account's terms govern.",
  };
}
export const compoundInterestExample = { inputs: { principal: 10000, rate_pct: 5, compounding: "monthly", years: 10, monthly_contribution: 100 } };

function renderCompoundInterest(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: compound interest FV = P (1 + r/m)^(m t), with end-of-month additions FV = C ((1 + i)^n - 1) / i at the monthly-equivalent rate i = (1 + r/m)^(m/12) - 1; APY = (1 + r/m)^m - 1, the Truth in Savings / Reg DD (12 CFR 1030, Appendix A) definition. Free at ecfr.gov.";
  const principal = makeNumber("Starting amount ($)", "ci-p", { step: "any", min: "0", value: "10000" });
  principal.input.value = "10000";
  const rate = makeNumber("Annual interest rate (%)", "ci-r", { step: "any", min: "0", max: "100", value: "5" });
  rate.input.value = "5";
  const comp = makeSelect("Compounding", "ci-comp", [
    { value: "annual", label: "Annually" }, { value: "semiannual", label: "Semiannually" },
    { value: "quarterly", label: "Quarterly" }, { value: "monthly", label: "Monthly", selected: true },
    { value: "daily", label: "Daily (365)" },
  ]);
  const years = makeNumber("Years", "ci-y", { step: "any", min: "0", max: "100", value: "10" });
  years.input.value = "10";
  const add = makeNumber("Monthly addition ($, 0 for none)", "ci-c", { step: "any", min: "0", value: "0" });
  add.input.value = "0";
  for (const f of [principal, rate, comp, years, add]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { principal.input.value = "10000"; rate.input.value = "5"; comp.select.value = "monthly"; years.input.value = "10"; add.input.value = "100"; update(); });
  const oFv = makeOutputLine(outputRegion, "Future value", "ci-out-fv");
  const oInt = makeOutputLine(outputRegion, "Interest earned", "ci-out-int");
  const oApy = makeOutputLine(outputRegion, "Effective annual rate (APY)", "ci-out-apy");
  const oNote = makeOutputLine(outputRegion, "Note", "ci-out-note");
  const update = debounce(() => {
    const r = computeCompoundInterest({
      principal: principal.input.value === "" ? undefined : Number(principal.input.value),
      rate_pct: rate.input.value === "" ? undefined : Number(rate.input.value),
      compounding: comp.select.value,
      years: years.input.value === "" ? undefined : Number(years.input.value),
      monthly_contribution: add.input.value === "" ? undefined : Number(add.input.value),
    }); stepsFor(outputRegion, inputRegion, ["principal", "rate_pct", "compounding", "years", "monthly_contribution"], r);
    if (r.error) { oFv.textContent = r.error; oInt.textContent = "-"; oApy.textContent = "-"; oNote.textContent = ""; return; }
    oFv.textContent = "$" + fmt(r.future_value, 2) + " after " + fmt(r.months, 0) + (fmt(r.months, 0) === "1" ? " month" : " months");
    oInt.textContent = "$" + fmt(r.interest_earned, 2) + " on $" + fmt(r.total_contributions, 2) + " put in";
    oApy.textContent = fmt(r.apy_pct, 3) + "%" + (r.doubling_years === null ? "" : " (doubles in about " + fmt(r.doubling_years, 1) + " years)");
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [principal.input, rate.input, years.input, add.input]) f.addEventListener("input", update);
  comp.select.addEventListener("change", update);
  update();
}
ACCOUNTING_RENDERERS["compound-interest"] = renderCompoundInterest;

// --- v20 R.2: Markup vs. margin converter (`markup-vs-margin`) ---
// markup% = (price-cost)/cost*100; margin% = (price-cost)/price*100.
// dims: in { cost: dimensionless, price: dimensionless, markup_pct: dimensionless, margin_pct: dimensionless, units: dimensionless } out: { markup_pct: dimensionless, margin_pct: dimensionless, cost: dimensionless, price: dimensionless, profit_per_unit: dimensionless }
export function computeMarkupVsMargin({ cost = 0, price = 0, markup_pct = 0, margin_pct = 0, units = 0 } = {}) {
  let C = Number(cost) || 0;
  let P = Number(price) || 0;
  let markup = Number(markup_pct) || 0;
  let margin = Number(margin_pct) || 0;
  const n = Number(units) || 0;
  if (![C, P, markup, margin, n].every(Number.isFinite)) return { error: "Inputs must be finite numbers." };
  // A DECLARED bound is not an enforced one: the page's number box stops a
  // negative, the agent door hands it straight to the compute, and the
  // sign-typo guard skips any field declaring min >= 0 -- so this one was
  // unguarded on both counts. Checks the SUPPLIED value, so a blank box
  // still takes its default.
  if (Number(arguments[0]?.cost) < 0 || Number(arguments[0]?.price) < 0) return { error: "Cost and price cannot be negative (USD)." };
  if (margin >= 100) return { error: "Gross margin cannot be 100% or more (price would be infinite)." };
  if (C > 0 && markup > 0) { P = C * (1 + markup / 100); }
  else if (C > 0 && margin > 0) { P = C / (1 - margin / 100); }
  else if (C > 0 && P > 0) { /* derive both below */ }
  else if (P > 0 && markup > 0) { C = P / (1 + markup / 100); }
  else if (P > 0 && margin > 0) { C = P * (1 - margin / 100); }
  else if (markup > 0) { margin = markup / (1 + markup / 100); return { markup_pct: markup, margin_pct: margin, note: "Markup and margin diverge (50% markup = 33.3% margin)." }; }
  else if (margin > 0) { markup = margin / (1 - margin / 100); return { markup_pct: markup, margin_pct: margin, note: "Markup and margin diverge (50% markup = 33.3% margin)." }; }
  else { return { error: "Enter any two of {cost, price, markup %, margin %}." }; }
  if (!(C > 0) || !(P > 0)) return { error: "Could not resolve cost and price from the inputs." };
  const profit = P - C;
  markup = profit / C * 100;
  margin = profit / P * 100;
  return {
    cost: C, price: P,
    markup_pct: Number.isFinite(markup) ? markup : null,
    margin_pct: Number.isFinite(margin) ? margin : null,
    profit_per_unit: Number.isFinite(profit) ? profit : null,
    total_profit: n > 0 && Number.isFinite(n) && Number.isFinite(profit) ? profit * n : null,
    loss: profit < -1e-9,
    note: "Markup and margin diverge sharply (50% markup = 33.3% margin). Selling below cost is allowed but flagged. Universal cost-volume-profit identity.",
  };
}
export const markupVsMarginExample = { inputs: { cost: 60, price: 0, markup_pct: 50, margin_pct: 0, units: 0 } };

function renderMarkupVsMargin(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Standard managerial-accounting pricing identity (cost-volume-profit), universal public formula; AICPA / introductory managerial-accounting texts, by name. Markup and margin diverge sharply (50% markup = 33.3% margin).";
  const cost = makeNumber("Cost ($)", "mvm-cost", { step: "any", min: "0" });
  const price = makeNumber("Selling price ($)", "mvm-price", { step: "any", min: "0" });
  const markup = makeNumber("Markup %", "mvm-markup", { min: "0", step: "any" });
  const margin = makeNumber("Gross margin %", "mvm-margin", { step: "any" });
  const units = makeNumber("Unit count (optional)", "mvm-units", { step: "any", min: "0" });
  for (const f of [cost, price, markup, margin, units]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { cost.input.value = "60"; price.input.value = ""; markup.input.value = "50"; margin.input.value = ""; units.input.value = ""; update(); });
  const oPrice = makeOutputLine(outputRegion, "Price / cost", "mvm-out-price");
  const oPct = makeOutputLine(outputRegion, "Markup / margin", "mvm-out-pct");
  const oProfit = makeOutputLine(outputRegion, "Gross profit", "mvm-out-profit");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeMarkupVsMargin({ cost: readNum(cost.input), price: readNum(price.input), markup_pct: readNum(markup.input), margin_pct: readNum(margin.input), units: readNum(units.input) }); stepsFor(outputRegion, inputRegion, ["cost", "price", "markup_pct", "margin_pct", "units"], r);
    if (r.error) { oPrice.textContent = r.error; oPct.textContent = ""; oProfit.textContent = ""; return; }
    oPrice.textContent = r.price != null ? "$" + fmt(r.price, 2) + " price, $" + fmt(r.cost, 2) + " cost" : "";
    oPct.textContent = fmt(r.markup_pct, 1) + "% markup, " + fmt(r.margin_pct, 1) + "% margin";
    oProfit.textContent = r.profit_per_unit != null ? "$" + fmt(r.profit_per_unit, 2) + "/unit" + (r.total_profit != null ? ", $" + fmt(r.total_profit, 2) + " total" : "") + (r.loss ? " (selling at a loss)" : "") : "";
  }, DEBOUNCE_MS);
  for (const f of [cost.input, price.input, markup.input, margin.input, units.input]) f.addEventListener("input", update);
}
ACCOUNTING_RENDERERS["markup-vs-margin"] = renderMarkupVsMargin;

// --- v20 R.3: Employer payroll tax (`employer-payroll-tax`) ---
// SS = min(wages, SS_base)*6.2%; Medicare = wages*1.45%; FUTA = min(wages,7000)*rate; SUTA = min(wages,state_base)*rate.
// dims: in { wages: dimensionless, ss_base: dimensionless, futa_base: dimensionless, futa_rate_pct: dimensionless, suta_rate_pct: dimensionless, suta_base: dimensionless } out: { total_employer_tax: dimensionless, loaded_cost: dimensionless, employer_medicare: dimensionless, employer_ss: dimensionless, futa: dimensionless, suta: dimensionless }
export function computeEmployerPayrollTax({ wages = 0, ss_base = 0, futa_base = 7000, futa_rate_pct = 0.6, suta_rate_pct = 0, suta_base = 0 } = {}) {
  if (Number(suta_rate_pct) > 0 && !(Number(suta_base) > 0)) return { error: "Enter the state unemployment wage base; with a SUTA rate and no base the tax read $0." };
  if (futa_rate_pct === null || futa_rate_pct === "") futa_rate_pct = 0.6;
  // Door-only until 2026-12-07: a negative FUTA base was quietly replaced with $7,000.
  if (Number(futa_base) < 0) return { error: "The FUTA wage base cannot be negative ($7,000 federal)." };
  const W = Number(wages) || 0;
  const ssBase = Number(ss_base) || 0;
  const futaBase = Number(futa_base) || 0;
  const futaRate = Number(futa_rate_pct) || 0;
  const sutaRate = Number(suta_rate_pct) || 0;
  const sutaBase = Number(suta_base) || 0;
  if (!(W > 0 && Number.isFinite(W))) return { error: "Gross annual wages must be positive ($)." };
  if (!(ssBase > 0 && Number.isFinite(ssBase))) return { error: "Social Security wage base must be positive (current-year, user-supplied)." };
  if (futaRate < 0 || sutaRate < 0 || !Number.isFinite(futaRate) || !Number.isFinite(sutaRate)) return { error: "Tax rates must be non-negative." };
  const ss = Math.min(W, ssBase) * 0.062;
  const medicare = W * 0.0145;
  const futa = Math.min(W, futaBase > 0 ? futaBase : 7000) * futaRate / 100;
  const suta = sutaBase > 0 ? Math.min(W, sutaBase) * sutaRate / 100 : 0;
  const total = ss + medicare + futa + suta;
  return {
    employer_ss: Number.isFinite(ss) ? ss : null,
    employer_medicare: Number.isFinite(medicare) ? medicare : null,
    futa: Number.isFinite(futa) ? futa : null,
    suta: Number.isFinite(suta) ? suta : null,
    total_employer_tax: Number.isFinite(total) ? total : null,
    loaded_cost: Number.isFinite(total) ? W + total : null,
    futa_credit_reduction: futaRate > 0.6,
    note: (futaRate > 0.6 ? "FUTA rate above 0.6% - a credit-reduction state. " : "")
      + "SS wage base is indexed annually (user-supplied). Employer pays no Additional Medicare match. FICA 6.2% SS / 1.45% Medicare per IRS Pub 15.",
  };
}
export const employerPayrollTaxExample = { inputs: { wages: 200000, ss_base: 168600, futa_base: 7000, futa_rate_pct: 0.6, suta_rate_pct: 2.7, suta_base: 7000 } };

function renderEmployerPayrollTax(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: FICA - 26 USC 3101/3111 and IRS Pub 15 (Circular E), rates 6.2% SS / 1.45% Medicare; FUTA - 26 USC 3301-3306, $7,000 wage base, 6.0% gross / 0.6% net with the state credit, IRS Form 940 - all by name. The SS wage base is indexed annually and user-supplied. Tax information, not advice. Free at irs.gov/forms-pubs and uscode.house.gov.";
  const wages = makeNumber("Gross annual wages ($)", "ept-wages", { step: "any", min: "0" });
  const ssBase = makeNumber("Social Security wage base ($, current year)", "ept-ssbase", { step: "any", min: "0" });
  const futaRate = makeNumber("FUTA effective rate (%)", "ept-futa", { step: "any", min: "0" });
  const sutaRate = makeNumber("State SUTA rate (%, optional)", "ept-suta", { step: "any", min: "0" });
  const sutaBase = makeNumber("SUTA wage base ($, optional)", "ept-sutabase", { step: "any", min: "0" });
  for (const f of [wages, ssBase, futaRate, sutaRate, sutaBase]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { wages.input.value = "200000"; ssBase.input.value = "168600"; futaRate.input.value = "0.6"; sutaRate.input.value = "2.7"; sutaBase.input.value = "7000"; update(); });
  const oTotal = makeOutputLine(outputRegion, "Total employer payroll tax", "ept-out-total");
  const oBreak = makeOutputLine(outputRegion, "SS / Medicare / FUTA / SUTA", "ept-out-break");
  const oNote = makeOutputLine(outputRegion, "Note", "ept-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const r = computeEmployerPayrollTax({ wages: readNum(wages.input), ss_base: readNum(ssBase.input), futa_rate_pct: readNum(futaRate.input), suta_rate_pct: readNum(sutaRate.input), suta_base: readNum(sutaBase.input) }); stepsFor(outputRegion, inputRegion, ["wages", "ss_base", "futa_rate_pct", "suta_rate_pct", "suta_base"], r);
    if (r.error) { oTotal.textContent = r.error; oBreak.textContent = ""; oNote.textContent = ""; return; }
    oTotal.textContent = "$" + fmt(r.total_employer_tax, 2) + " (loaded cost $" + fmt(r.loaded_cost, 0) + ")";
    oBreak.textContent = "$" + fmt(r.employer_ss, 0) + " / $" + fmt(r.employer_medicare, 0) + " / $" + fmt(r.futa, 0) + " / $" + fmt(r.suta, 0);
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [wages.input, ssBase.input, futaRate.input, sutaRate.input, sutaBase.input]) f.addEventListener("input", update);
}
ACCOUNTING_RENDERERS["employer-payroll-tax"] = renderEmployerPayrollTax;
