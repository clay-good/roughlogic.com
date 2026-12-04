// Fix-and-flip 70% rule max allowable offer: value-pin (calc-realestate.js).
//
// computeMaxOffer70Rule: MAO = ARV x rule% - repairs - fee; spread = ARV - MAO - repairs. Only the
//   generic sweeps drove it. Values authored from the 70% rule, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMaxOffer70Rule as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300k ARV, 40k repairs, 70% rule, no fee", () => {
  const r = compute({ arv: 300000, repairs: 40000, rule_pct: 70, fee: 0 });
  assert.ok(near(r.mao, 300000 * 0.7 - 40000), "170k max offer");
  assert.ok(near(r.spread, 300000 - 170000 - 40000), "90k gross spread");
  assert.equal(r.no_deal, false, "the numbers support a deal");
});

test("Guards: fraction rule, non-positive ARV", () => {
  assert.ok(compute({ arv: 300000, repairs: 40000, rule_pct: 0.7 }).error, "percent not fraction");
  assert.ok(compute({ arv: 0, repairs: 40000, rule_pct: 70 }).error, "ARV positive");
});
