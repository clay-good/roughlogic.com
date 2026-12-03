// Dehumidification balance vs evaporation load (IICRC S500): value-pin (calc-restoration.js).
//
// computeDryingBalance: balance = installed - evap; ratio = installed/evap; the margin is a
//   multiplier (1.2 = 20% over). Balanced when ratio >= margin; meeting-no-margin when
//   1 <= ratio < margin; deficit when ratio < 1. When short, add_ppd = margin x evap - installed.
// Only the generic sweeps drove it. The ratio-vs-margin verdict bands and the add-capacity
// figure are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDryingBalance } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 ppd load, 150 installed, 1.2 margin -> balanced, ratio 1.5, no add", () => {
  const r = computeDryingBalance({ evap_load_ppd: 100, installed_ppd: 150, target_margin: 1.2 });
  assert.equal(r.balance_ppd, 150 - 100, "balance = installed - evap");
  assert.equal(r.balance_ppd, 50);
  assert.ok(near(r.ratio, 150 / 100), "ratio = installed / evap");
  assert.equal(r.ratio, 1.5);
  assert.match(r.verdict, /Balanced/);
  assert.equal(r.add_ppd, 0, "no capacity to add when balanced");
});

test("Meeting the load with no margin (ratio 1.1 < 1.2) names the capacity to add", () => {
  const r = computeDryingBalance({ evap_load_ppd: 100, installed_ppd: 110, target_margin: 1.2 });
  assert.equal(r.ratio, 1.1);
  assert.match(r.verdict, /no margin/);
  assert.ok(near(r.add_ppd, 1.2 * 100 - 110), "add = margin x evap - installed");
  assert.equal(r.add_ppd, 10);
});

test("A deficit (ratio < 1) reports a negative balance and the capacity to add", () => {
  const r = computeDryingBalance({ evap_load_ppd: 100, installed_ppd: 80, target_margin: 1.2 });
  assert.equal(r.ratio, 0.8);
  assert.equal(r.balance_ppd, -20);
  assert.match(r.verdict, /Deficit/);
  assert.ok(near(r.add_ppd, 1.2 * 100 - 80), "add = 120 - 80");
  assert.equal(r.add_ppd, 40);
});

test("Guards: non-positive load or installed capacity, and a margin outside 1-5", () => {
  assert.ok(computeDryingBalance({ evap_load_ppd: 0, installed_ppd: 150 }).error, "zero load refused");
  assert.ok(computeDryingBalance({ evap_load_ppd: 100, installed_ppd: 0 }).error, "zero installed refused");
  assert.ok(computeDryingBalance({ evap_load_ppd: 100, installed_ppd: 150, target_margin: 120 }).error, "a percent typed as a multiplier refused");
});
