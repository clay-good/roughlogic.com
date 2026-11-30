// Rows of published tables (and definitions) that no pinned example touched,
// each found 2026-09-19 by re-deriving worked examples: NEC 220.55 / 220.54
// past their bundled counts, three-phase line current, NOI without interest,
// a paid-off mortgage, the 2025 Pub 15-T schedule, and OSHA's 4:1 rule.
// The tax rows at the end were added 2026-11-30, after changing each number in
// the accounting tables showed most of them could move with every test green.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { computeRangeDemand22055, computeDryerDemand22054, computeCommercialLightingLoad } from "../../calc-service.js";
import { computeRentalWorksheet, computeRentVsBuy, rentVsBuyExample } from "../../calc-realestate.js";
import {
  computePayrollWithholding, computeSETax, computeSection179, computeEffectiveAnnualRate,
  INVENTORY_BENCHMARKS, SECTION_179_LIMITS, SE_TAX_PARAMETERS, STANDARD_MILEAGE_RATES,
} from "../../calc-accounting.js";
import { computeLadderAngle } from "../../calc-cross.js";

test("NEC Table 220.55 Column C continues past 16 ranges", () => {
  const col = (n) => computeRangeDemand22055({ num_ranges: n, nameplate_kw: 12 }).col_c_kw;
  assert.deepEqual([1, 5, 6, 16, 17, 25, 26, 40].map(col), [8, 20, 21, 31, 32, 40, 41, 55]);
  assert.equal(col(41), 25 + 0.75 * 41);
  assert.equal(col(50), 62.5);
});

test("NEC Table 220.54 dryer factors: 47% - 1%/dryer over 11, 35% - 0.5%/dryer over 23, 25% at 43+", () => {
  const f = (n) => computeDryerDemand22054({ num_dryers: n, nameplate_w: 5000 }).demand_factor;
  assert.equal(f(11), 0.47);
  assert.equal(f(12), 0.46);
  assert.equal(f(15), 0.43);
  assert.equal(f(23), 0.35);
  assert.ok(Math.abs(f(24) - 0.345) < 1e-12);
  assert.ok(Math.abs(f(42) - 0.255) < 1e-12);
  assert.equal(f(43), 0.25);
  assert.equal(f(100), 0.25);
});

test("commercial lighting: 208 V three-phase line current carries sqrt(3); single-phase does not", () => {
  const base = { floor_area_ft2: 5000, unit_load_va_ft2: 3, receptacle_count: 60, supply_v: 208 };
  const three = computeCommercialLightingLoad(base);
  assert.ok(Math.abs(three.total_a - 25400 / (Math.sqrt(3) * 208)) < 1e-9);
  const one = computeCommercialLightingLoad({ ...base, supply_v: 240, phases: 1 });
  assert.ok(Math.abs(one.total_a - 25400 / 240) < 1e-9);
});

test("rental worksheet: NOI excludes interest; taxable income deducts it; other_expenses is read", () => {
  const r = computeRentalWorksheet({ monthly_rent: 2000, vacancy_pct: 0, insurance: 1000, mortgage_interest: 6000, other_expenses: 500, property_value: 300000, cash_invested: 60000 });
  assert.equal(r.total_expenses, 7500);
  assert.equal(r.NOI, 24000 - 1500);
  assert.equal(r.taxable_rental_income, 24000 - 7500);
  assert.ok(Math.abs(r.cap_rate_pct - 22500 / 300000 * 100) < 1e-12);
  assert.ok(Math.abs(r.cash_on_cash_pct - 16500 / 60000 * 100) < 1e-12);
  assert.ok(Math.abs(r.expense_ratio_pct - 1500 / 24000 * 100) < 1e-12);
});

test("rent-vs-buy: no P&I after the loan is paid off", () => {
  const base = { ...rentVsBuyExample.inputs, term_years: 15 };
  const at15 = computeRentVsBuy({ ...base, holding_years: 15 });
  const at20 = computeRentVsBuy({ ...base, holding_years: 20 });
  // Years 16-20 add only tax / insurance / HOA / maintenance, never P&I.
  const i = Number(base.investment_return_pct ?? 5) / 100;
  const nonPI = at15.annual_ownership - at15.monthly_pi * 12;
  let extra = 0;
  for (let t = 16; t <= 20; t++) extra += nonPI / Math.pow(1 + i, t);
  const saleDelta = at20.net_sale / Math.pow(1 + i, 20) - at15.net_sale / Math.pow(1 + i, 15);
  assert.ok(Math.abs(at20.npv_buy - (at15.npv_buy + extra - saleDelta)) < 1e-6);
});

test("Pub 15-T: 2025 Worksheet 1A single schedule, 2024 kept by tax_year", () => {
  const y25 = computePayrollWithholding({ gross_per_period: 1500, pay_frequency: "biweekly", filing_status: "single", tax_year: 2025 });
  assert.ok(Math.abs(y25.fed_income_tax_annual - 2641.5) < 1e-9);
  const y24 = computePayrollWithholding({ gross_per_period: 1500, pay_frequency: "biweekly", filing_status: "single", tax_year: 2024 });
  assert.ok(Math.abs(y24.fed_income_tax_annual - (1160 + (39000 - 26200) * 0.12)) < 1e-9);
  // Below the $15,000 (2025) floor nothing is withheld.
  assert.equal(computePayrollWithholding({ gross_per_period: 1250, pay_frequency: "monthly", filing_status: "single", tax_year: 2025 }).fed_income_tax_annual, 0);
});

test("OSHA 1926.1053(b)(5)(i): the foot sits a quarter of the working length out", () => {
  assert.equal(computeLadderAngle({ ladder_length_ft: 16, working_height_ft: 12 }).base_distance_ft, 4);
  assert.equal(computeLadderAngle({ ladder_length_ft: 28, working_height_ft: 27 }).base_distance_ft, 7);
});

test("range-demand-220-55: under 8.75 kW takes Column A/B (80% for one), never Column C's 8 kW", async () => {
  const { computeRangeDemand22055 } = await import("../../calc-service.js");
  assert.ok(Math.abs(computeRangeDemand22055({ num_ranges: 1, nameplate_kw: 3 }).demand_kw - 2.4) < 1e-9);
  assert.ok(Math.abs(computeRangeDemand22055({ num_ranges: 1, nameplate_kw: 7 }).demand_kw - 5.6) < 1e-9);
  assert.equal(computeRangeDemand22055({ num_ranges: 1, nameplate_kw: 12 }).demand_kw, 8);
  // Several appliances under 8.75 kW take Column A/B's percentage for the count (added 2026-10-09):
  // 2 x 7 kW in Column B at 65% = 9.1 kW; 10 x 3 kW in Column A at 49% = 14.7 kW.
  assert.ok(Math.abs(computeRangeDemand22055({ num_ranges: 2, nameplate_kw: 7 }).demand_kw - 9.1) < 1e-9);
  assert.ok(Math.abs(computeRangeDemand22055({ num_ranges: 10, nameplate_kw: 3 }).demand_kw - 14.7) < 1e-9);
  assert.equal(computeRangeDemand22055({ num_ranges: 10, nameplate_kw: 6 }).column_pct, 34);
  assert.equal(computeRangeDemand22055({ num_ranges: 9, nameplate_kw: 8 }).column_pct, 35);
  assert.equal(computeRangeDemand22055({ num_ranges: 4, nameplate_kw: 6 }).column_pct, 50);
  assert.equal(computeRangeDemand22055({ num_ranges: 61, nameplate_kw: 6 }).column_pct, 16);
  assert.equal(computeRangeDemand22055({ num_ranges: 61, nameplate_kw: 3 }).column_pct, 30);
  assert.ok(computeRangeDemand22055({ num_ranges: 2, nameplate_kw: 1 }).error);
});

test("structured-cabling-channel: Table G.2 ends at 60 C; a hotter space is not given the 60 C row", async () => {
  const { computeStructuredCablingChannel } = await import("../../calc-lowvoltage.js");
  assert.equal(computeStructuredCablingChannel({ permanent_link_m: 75, cords_m: 5, temp_c: 60 }).max_pl_m, 75);
  assert.ok(computeStructuredCablingChannel({ permanent_link_m: 75, cords_m: 5, temp_c: 65 }).error);
  assert.ok(computeStructuredCablingChannel({ permanent_link_m: 75, cords_m: 5, temp_c: 80, derate_per_c: 0.002 }).error);
});

test("blast-burden-spacing stemming meets blast-stemming-length's 20-diameter floor; rock-bolt flags spans past the table", async () => {
  const m = await import("../../calc-mining.js");
  const b = m.computeBlastBurdenSpacing({ hole_diameter_in: 6, bench_height_ft: 40 });
  assert.equal(b.stemming_ft, 10);
  const s = m.computeBlastStemmingLength({ hole_diameter_in: 6, burden_ft: b.burden_ft, proposed_stemming_ft: b.stemming_ft });
  assert.equal(s.meets_governing, true);
  const bolt = { bolt_capacity_lb: 12000, spacing_1_ft: 4, spacing_2_ft: 4, rock_unit_weight_pcf: 165, loosened_zone_ft: 6, target_support_psf: 990 };
  assert.equal(m.computeRockBoltSupportPressure({ ...bolt, span_ft: 100 }).span_beyond_table, false);
  assert.equal(m.computeRockBoltSupportPressure({ ...bolt, span_ft: 150 }).span_beyond_table, true);
});

test("greenhouse-vent-area reports the floor-area rule beside one air change per minute; they meet at 8 ft", async () => {
  const { computeGreenhouseVentArea } = await import("../../calc-greenhouse.js");
  const base = { house_width_ft: 30, house_length_ft: 96, roof_vent_pct: 15, side_vent_pct: 15, design_temp_difference_f: 10, mild_temp_difference_f: 5, discharge_coefficient: 0.6 };
  const flat = computeGreenhouseVentArea({ ...base, gutter_height_ft: 6, ridge_height_ft: 10 });
  assert.equal(flat.floor_rule_cfm, 8 * 2880);
  assert.ok(Math.abs(flat.target_airflow_cfm - flat.floor_rule_cfm) < 1e-9);
  const tall = computeGreenhouseVentArea({ ...base, gutter_height_ft: 12, ridge_height_ft: 18 });
  assert.ok(tall.target_airflow_cfm > tall.floor_rule_cfm);
});

test("welder-arc-circuit-conductor: NEC Table 630.11(A) motor-generator column, higher than the nonmotor one", async () => {
  const { computeWelderArcCircuitConductor: w } = await import("../../calc-electricalfield.js");
  const mg = (d) => w({ primary_current_a: 40, duty_pct: d, welder_type: "motor_generator" }).duty_multiplier;
  for (const [d, m] of [[100, 1.0], [90, 0.96], [80, 0.91], [70, 0.86], [60, 0.81], [50, 0.75], [40, 0.69], [30, 0.62], [20, 0.55], [10, 0.55]]) assert.ok(Math.abs(mg(d) - m) < 1e-12, `${d}%`);
  assert.ok(Math.abs(mg(55) - 0.78) < 1e-12);
  assert.equal(w({ primary_current_a: 40, duty_pct: 50, welder_type: "motor_generator" }).effective_current_a, 30);
  assert.ok(Math.abs(w({ primary_current_a: 40, duty_pct: 50 }).effective_current_a - 28.4) < 1e-9);
  assert.ok(w({ primary_current_a: 40, duty_pct: 50, welder_type: "engine" }).error);
});

test("asme-head-thickness: Appendix 1-4 K and M factors for non-standard heads; standard heads keep UG-32", async () => {
  const { computeAsmeHeadThickness: h } = await import("../../calc-steampressure.js");
  const b = { design_pressure_psi: 150, inside_diameter_in: 48, allowable_stress_psi: 17500, joint_efficiency: 0.85, corrosion_allowance_in: 0.0625 };
  const std = h({ ...b, head_type: "ellipsoidal" }).t_required_in;
  assert.equal(h({ ...b, head_type: "ellipsoidal", ellipse_ratio: 2 }).t_required_in, std);
  // Table 1-4.1 lists K = 1.37 at D/2h = 2.5; the formula gives 1.375.
  assert.ok(Math.abs(h({ ...b, head_type: "ellipsoidal", ellipse_ratio: 2.5 }).t_required_in / std - 1.375) < 1e-12);
  // The standard F&D 0.885 form and Appendix 1-4 at r = 0.06 L agree to within 0.05%.
  const fd = h({ ...b, head_type: "torispherical" }).t_required_in;
  assert.ok(Math.abs(h({ ...b, head_type: "torispherical", knuckle_ratio: 0.06000001 }).t_required_in / fd - 1) < 5e-4);
  // A larger knuckle thins the head; the 6% floor and the 1-to-3 ellipse range are enforced.
  assert.ok(h({ ...b, head_type: "torispherical", knuckle_ratio: 0.1 }).t_required_in < fd);
  assert.ok(h({ ...b, head_type: "torispherical", knuckle_ratio: 0.03 }).error);
  assert.ok(h({ ...b, head_type: "ellipsoidal", ellipse_ratio: 3.5 }).error);
});

// IRS Pub 15-T, "STANDARD Withholding Rate Schedules", Single or Married Filing
// Separately, as printed: [A at least, C tentative amount, D percent]. Read
// 2026-11-30 from the 2026 page and the 2024 and 2025 PDFs. Column A is before
// the line 1g $8,600, which the tile folds into its bracket starts.
const PUB_15T_SINGLE = {
  2024: [[0, 0, 0], [6000, 0, 10], [17600, 1160, 12], [53150, 5426, 22], [106525, 17168.5, 24], [197950, 39110.5, 32], [249725, 55678.5, 35], [615350, 183647.25, 37]],
  2025: [[0, 0, 0], [6400, 0, 10], [18325, 1192.5, 12], [54875, 5578.5, 22], [109750, 17651, 24], [203700, 40199, 32], [256925, 57231, 35], [632750, 188769.75, 37]],
  2026: [[0, 0, 0], [7500, 0, 10], [19900, 1240, 12], [57900, 5800, 22], [113200, 17966, 24], [209275, 41024, 32], [263725, 58448, 35], [648100, 192979.25, 37]],
};
const accountingShard = async (name) =>
  JSON.parse(await readFile(new URL("../../data/accounting/" + name + ".json", import.meta.url), "utf8"));

test("Pub 15-T: every row of the 2024, 2025 and 2026 single schedules, just inside both ends", () => {
  for (const [year, rows] of Object.entries(PUB_15T_SINGLE)) {
    rows.forEach(([from, tentative, pct], i) => {
      const to = rows[i + 1] ? rows[i + 1][0] : from + 100000;
      for (const adjusted of [from + 12, to - 12]) {
        const r = computePayrollWithholding({ gross_per_period: (adjusted + 8600) / 12, pay_frequency: "monthly", tax_year: Number(year) });
        const want = tentative + (adjusted - from) * pct / 100;
        assert.ok(Math.abs(r.fed_income_tax_annual - want) < 1e-6, year + " at $" + adjusted + ": " + r.fed_income_tax_annual + ", Pub 15-T gives " + want);
      }
    });
  }
});

test("Pub 15-T: the bundled 2025 shard carries the same printed schedule", async () => {
  const rows = (await accountingShard("pub-15-t-tables")).annualized_brackets_single;
  const printed = PUB_15T_SINGLE[2025];
  assert.equal(rows.length, printed.length);
  rows.forEach((row, i) => {
    assert.equal(row.base, printed[i][1]);
    assert.ok(Math.abs(row.rate * 100 - printed[i][2]) < 1e-9);
    if (printed[i + 1]) assert.equal(row.up_to, printed[i + 1][0] + 8600);
  });
});

test("payroll: each pay frequency annualizes on its own number of periods", () => {
  for (const [pay_frequency, periods] of [["weekly", 52], ["biweekly", 26], ["semimonthly", 24], ["monthly", 12]]) {
    assert.equal(computePayrollWithholding({ gross_per_period: 1000, pay_frequency }).annual_gross, 1000 * periods);
  }
});

// Pub 15 (2026): an employer withholds 0.9% on wages past $200,000 in the
// calendar year. $190,000 + $20,000 leaves $10,000 over it.
test("payroll: Additional Medicare starts at $200,000 in every bundled year, and the lines add up", () => {
  for (const tax_year of [2024, 2025, 2026]) {
    const r = computePayrollWithholding({ gross_per_period: 20000, tax_year, ytd_ss_wages: 190000 });
    assert.ok(Math.abs(r.addl_medicare_period - 90) < 1e-9, tax_year + ": " + r.addl_medicare_period);
    const lines = r.fed_income_tax_period + r.ss_tax_period + r.medicare_period + r.addl_medicare_period;
    assert.ok(Math.abs(lines - r.total_employee_period) < 1e-9);
  }
});

// SSA's contribution and benefit base, and IRC 3101(b)(2): $250,000 joint,
// $125,000 married filing separately, $200,000 otherwise. The thresholds are
// statutory and not indexed, so every year carries the same four.
test("SE tax: the wage base by year and the Additional Medicare threshold by filing status", () => {
  const wageBase = { 2023: 160200, 2024: 168600, 2025: 176100, 2026: 184500, 2027: 192300 };
  const threshold = { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 };
  assert.deepEqual(Object.keys(SE_TAX_PARAMETERS), Object.keys(wageBase));
  for (const [year, base] of Object.entries(wageBase)) {
    for (const [filing_status, limit] of Object.entries(threshold)) {
      const r = computeSETax({ net_se_earnings: 1000000, tax_year: Number(year), filing_status });
      assert.equal(r.ss_taxable, base, year + " wage base");
      assert.equal(r.addl_medicare_threshold_left, limit, year + " " + filing_status);
    }
  }
});

// Rev. Proc. 2022-38 (2023) and Rev. Proc. 2023-34 (2024).
test("Section 179: the 2023 and 2024 phase-outs start at $2,890,000 and $3,050,000", () => {
  for (const [tax_year, start] of [[2023, 2890000], [2024, 3050000]]) {
    const r = computeSection179({ cost: start + 10000, business_use_pct: 100, taxable_income: 9000000, tax_year });
    assert.equal(r.phaseout_overage, 10000, String(tax_year));
  }
});

test("the accounting tables agree with the data shards that ship beside them", async () => {
  const se = (await accountingShard("se-tax-parameters")).by_year;
  assert.deepEqual(Object.keys(SE_TAX_PARAMETERS), Object.keys(se));
  for (const [year, row] of Object.entries(SE_TAX_PARAMETERS)) {
    assert.equal(row.ss_wage_base, se[year].ss_wage_base_usd, year);
    assert.deepEqual(row.addl_medicare_threshold, se[year].addl_medicare_threshold, year);
  }
  const s179 = (await accountingShard("section-179-limits")).by_year;
  assert.deepEqual(Object.keys(SECTION_179_LIMITS), Object.keys(s179));
  for (const [year, row] of Object.entries(SECTION_179_LIMITS)) {
    assert.deepEqual([row.cap, row.phaseout_start, row.bonus_pct], [s179[year].cap_usd, s179[year].phaseout_start_usd, s179[year].bonus_pct], year);
  }
  const mileage = (await accountingShard("standard-mileage-rates")).rates_per_mile_usd;
  for (const [year, row] of Object.entries(STANDARD_MILEAGE_RATES)) assert.deepEqual(row.periods, mileage[year].periods, year);
  const benchmarks = (await accountingShard("inventory-benchmarks")).benchmarks;
  for (const [key, row] of Object.entries(INVENTORY_BENCHMARKS)) assert.equal(row.year, benchmarks[key].year, key);
});

// The tile's own note prints the 12% APR figures, so they are held to the
// same compounding counts the compute uses.
test("effective annual rate: each compounding count, and the 12% APR figures the note prints", () => {
  for (const [compounding, m] of [["annual", 1], ["semiannual", 2], ["quarterly", 4], ["monthly", 12], ["daily", 365]]) {
    assert.equal(computeEffectiveAnnualRate({ apr_pct: 12, compounding }).periods_per_year, m);
  }
  const at12 = (compounding) => computeEffectiveAnnualRate({ apr_pct: 12, compounding });
  for (const [compounding, words] of [["semiannual", "semiannually"], ["monthly", "monthly"], ["daily", "daily"]]) {
    const r = at12(compounding);
    assert.ok(r.note.includes(r.ear_pct.toFixed(2) + "% " + (compounding === "semiannual" ? "compounded " : "") + words), compounding + ": " + r.ear_pct);
  }
});

// The total has always included Additional Medicare, but the page did not print
// it until 2026-11-30, so past $200,000 its lines did not add up.
test("payroll page: the printed lines add up to the printed total past $200,000", async () => {
  const fake = await import("../fixtures/fake-dom.js");
  fake.installTimers();
  fake.installFetch();
  const doc = fake.installDocument();
  const { ACCOUNTING_RENDERERS } = await import("../../calc-accounting.js");
  const inputs = doc.createElement("div"), outputs = doc.createElement("div"), cite = doc.createElement("p");
  doc.body.append(inputs, outputs, cite);
  await ACCOUNTING_RENDERERS["payroll-withholding"](inputs, outputs, cite);
  fake.flushTimers();
  const set = (id, v) => {
    const el = inputs.querySelector("#" + id);
    el.value = v;
    el.dispatchEvent({ type: "input", target: el });
  };
  set("pw-g", "20000");
  set("pw-ytd", "250000");
  fake.flushTimers();
  const dollars = (id) => Number(outputs.querySelector("#" + id).textContent.replace(/[$,]/g, ""));
  assert.equal(dollars("pw-out-am"), 180);
  const lines = ["pw-out-f", "pw-out-ss", "pw-out-m", "pw-out-am"].reduce((sum, id) => sum + dollars(id), 0);
  assert.ok(Math.abs(lines - dollars("pw-out-t")) < 0.02, lines + " vs " + dollars("pw-out-t"));
});

// 40 CFR 141.74(b)(3) Tables 1.1 to 1.6. The fixture was built from the eCFR
// text on 2026-11-30, with each table's captioned temperature and pH headings
// checked, and without reading calc-water.js. A CT that reads low lets a water
// system claim Giardia protection it does not have.
test("disinfection CT: all 588 cells of the federal 3-log Giardia tables", async () => {
  const { computeDisinfectionCT } = await import("../../calc-water.js");
  const cfr = JSON.parse(await readFile(new URL("../fixtures/cfr-141-74-giardia-ct.json", import.meta.url), "utf8"));
  let cells = 0;
  for (const [temp, { table, ct }] of Object.entries(cfr.by_temperature_c)) {
    cfr.residual_mg_l.forEach((chlorine_mg_l, i) => cfr.ph.forEach((pH, j) => {
      const r = computeDisinfectionCT({ chlorine_mg_l, t10_minutes: 1, temperature_C: Number(temp), pH });
      const where = "Table " + table + ", " + chlorine_mg_l + " mg/L, pH " + pH;
      assert.ok(Math.abs(r.CT_required_3log_Giardia - ct[i][j]) < 1e-9, where + ": " + r.CT_required_3log_Giardia + ", 40 CFR gives " + ct[i][j]);
      cells += 1;
    }));
  }
  assert.equal(cells, 588);
  // A residual at or below the first step reads the first row, so the grid
  // points alone cannot hold that step at 0.4. Halfway to the 0.6 step can.
  const [first, second] = cfr.by_temperature_c["5"].ct;
  cfr.ph.forEach((pH, j) => {
    const between = computeDisinfectionCT({ chlorine_mg_l: 0.5, t10_minutes: 1, temperature_C: 5, pH });
    assert.ok(Math.abs(between.CT_required_3log_Giardia - (first[j] + second[j]) / 2) < 1e-9, "0.5 mg/L, pH " + pH);
    assert.equal(computeDisinfectionCT({ chlorine_mg_l: 0.3, t10_minutes: 1, temperature_C: 5, pH }).CT_required_3log_Giardia, first[j]);
  });
});
