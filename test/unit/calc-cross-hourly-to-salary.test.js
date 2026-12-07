// spec-v2015 hourly-to-salary: values worked by hand from pay-period
// arithmetic -- not read back from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeHourlyToSalary as compute } from "../../calc-cross.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("$25 an hour, 40 hours, 52 weeks: $52,000 a year, $2,000 biweekly", () => {
  const r = compute({ hourly_rate: 25, hours_per_week: 40, weeks_per_year: 52 });
  assert.equal(r.hours_per_year, 2080);
  assert.equal(r.annual, 52000);
  near(r.monthly, 4333.3333, 0.0001, "monthly");
  assert.equal(r.biweekly, 2000);
  assert.equal(r.weekly, 1000);
  assert.equal(r.direction, "hourly_to_salary");
});

test("a salary converts back: $60,000 / 2,080 = $28.85; part-time 30 x 50 = 1,500 h", () => {
  near(compute({ annual_salary: 60000 }).hourly, 28.846, 0.001, "salary");
  assert.equal(compute({ annual_salary: 60000 }).direction, "salary_to_hourly");
  assert.equal(compute({ hourly_rate: 20, hours_per_week: 30, weeks_per_year: 50 }).annual, 30000);
});

test("the federal 2,087-hour divisor (5 U.S.C. 5504(b)): OPM's GS-13/1 example, $89,033 -> $42.66", () => {
  // 2,087 / 40 = 52.175 paid weeks
  const r = compute({ annual_salary: 89033, hours_per_week: 40, weeks_per_year: 2087 / 40 });
  assert.equal(Math.round(r.hourly * 100) / 100, 42.66);
});

test("guards", () => {
  for (const bad of [{ hourly_rate: 0 }, { hours_per_week: 0 }, { hours_per_week: 200 }, { weeks_per_year: 60 }, { annual_salary: -1 }]) {
    assert.ok("error" in compute(bad), JSON.stringify(bad));
  }
});
