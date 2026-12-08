// spec-v2039 faucet-drip-waste reference: USGS Water Science School drip
// calculator figures (1/4 mL per drip, 15,140 drips per gallon), worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeFaucetDripWaste } from "../../calc-plumbing.js";

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("faucet-drip-waste: 1 drip a minute is USGS's 34.7 gal a year", () => {
  near(computeFaucetDripWaste({ drips_per_min: 1, drip_ml: 0.25, leaks: 1, water_rate_per_kgal: 0 }).gal_per_year, 34.7, 0.05);
});

test("faucet-drip-waste: 10 drips a minute, two faucets, $10 per 1,000 gal", () => {
  const r = computeFaucetDripWaste({ drips_per_min: 10, drip_ml: 0.25, leaks: 2, water_rate_per_kgal: 10 });
  near(r.gal_per_day, 7200 / 3785.411784, 1e-9); // 10 x 0.25 x 1,440 x 2 = 7,200 mL
  near(r.gal_per_year, 694.24, 0.01);
  near(r.annual_cost, 6.94, 0.01);
});
