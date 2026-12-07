// spec-v2012 compound-interest: value pins authored from the compound-interest
// identity and the Reg DD APY definition (12 CFR 1030 Appendix A), worked by
// hand -- not read back from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCompoundInterest as compute } from "../../calc-accounting.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("$10,000 at 5% compounded monthly for 10 years is $16,470.09", () => {
  const r = compute({ principal: 10000, rate_pct: 5, compounding: "monthly", years: 10 });
  near(r.future_value, 16470.09, 0.01, "FV");
  near(r.interest_earned, 6470.09, 0.01, "interest");
  near(r.apy_pct, 5.1162, 0.0001, "APY");
});

test("annual compounding is plain (1 + r)^t: $1,000 at 10% for 2 years is $1,210", () => {
  near(compute({ principal: 1000, rate_pct: 10, compounding: "annual", years: 2 }).future_value, 1210, 1e-9, "annual");
  near(compute({ principal: 1000, rate_pct: 10, compounding: "annual", years: 2 }).doubling_years, Math.log(2) / Math.log(1.1), 1e-12, "doubling");
});

test("monthly additions: $100 a month at 5% for 10 years adds $15,528.23", () => {
  const r = compute({ principal: 10000, rate_pct: 5, years: 10, monthly_contribution: 100 });
  near(r.contributions_fv, 15528.23, 0.01, "annuity");
  near(r.future_value, 31998.32, 0.01, "total");
  assert.equal(r.total_contributions, 22000);
  assert.equal(r.months, 120);
});

test("zero rate returns what was put in; quarterly additions use the monthly-equivalent rate", () => {
  const z = compute({ principal: 0, rate_pct: 0, years: 1, monthly_contribution: 50 });
  assert.equal(z.future_value, 600);
  assert.equal(z.doubling_years, null);
  // Annual compounding at 12%: monthly-equivalent i = 1.12^(1/12) - 1, so 12 deposits of 100
  // grow to 100 ((1.12) - 1) / i.
  const i = Math.pow(1.12, 1 / 12) - 1;
  near(compute({ principal: 0, rate_pct: 12, compounding: "annual", years: 1, monthly_contribution: 100 }).contributions_fv, 100 * 0.12 / i, 1e-9, "mixed");
});

test("guards", () => {
  for (const bad of [{ principal: -1 }, { principal: 0, monthly_contribution: 0 }, { rate_pct: -1 }, { rate_pct: 101 }, { years: 0 }, { years: 101 }, { compounding: "hourly" }, { monthly_contribution: -5 }]) {
    assert.ok("error" in compute(bad), JSON.stringify(bad));
  }
});
