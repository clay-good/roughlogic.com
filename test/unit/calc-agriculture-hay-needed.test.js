// spec-v2013 hay-needed: value pins worked by hand from the dry-matter balance
// (intake share of body weight, bale dry matter, waste) -- not read from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeHayNeeded as compute } from "../../calc-agriculture.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("10 cows at 1,200 lb, 2.5%, 180 days: 54,000 lb dry matter, 61 bales", () => {
  const r = compute({ head: 10, body_weight_lb: 1200, intake_pct: 2.5, days: 180, bale_weight_lb: 1200, moisture_pct: 12, waste_pct: 15 });
  assert.equal(r.dm_per_head_day_lb, 30);
  assert.equal(r.total_dm_lb, 54000);
  near(r.bale_dm_lb, 1056, 1e-9, "bale DM");
  assert.equal(r.bales, 61); // 54,000 / (1,056 x 0.85) = 60.16
  near(r.tons_as_fed, 54000 / 0.88 / 0.85 / 2000, 1e-9, "tons");
});

test("an exact fit is not rounded up a bale; no waste and dry hay", () => {
  // 1 horse x 1,000 lb x 2% = 20 lb/day; 50 days = 1,000 lb = 1 bale of 1,000 lb DM.
  assert.equal(compute({ head: 1, body_weight_lb: 1000, intake_pct: 2, days: 50, bale_weight_lb: 1000, moisture_pct: 0, waste_pct: 0 }).bales, 1);
  near(compute({ head: 1, body_weight_lb: 1000, intake_pct: 2, days: 7, bale_weight_lb: 1000, moisture_pct: 0, waste_pct: 0 }).bales_per_week, 0.14, 1e-9, "per week");
});

test("waste raises the bale count by 1 / (1 - waste)", () => {
  const a = compute({ waste_pct: 0 }), b = compute({ waste_pct: 20 });
  near(b.tons_as_fed / a.tons_as_fed, 1 / 0.8, 1e-9, "ratio");
});

test("guards", () => {
  for (const bad of [{ head: 0 }, { body_weight_lb: -1 }, { intake_pct: 0 }, { intake_pct: 6 }, { days: 0 }, { bale_weight_lb: 0 }, { moisture_pct: 100 }, { waste_pct: 95 }]) {
    assert.ok("error" in compute(bad), JSON.stringify(bad));
  }
});
