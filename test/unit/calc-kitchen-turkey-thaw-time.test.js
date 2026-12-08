// spec-v2051 turkey-thaw-time: reference suite. Values worked by hand from the
// USDA FSIS thawing guidance (refrigerator, about 24 hours per 4 to 5 pounds;
// cold water, about 30 minutes per pound), not from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTurkeyThawTime } from "../../calc-kitchen.js";

const near = (a, b) => assert.ok(Math.abs(a - b) <= 1e-9, `${a} vs ${b}`);

test("turkey-thaw-time: a 20 lb turkey takes 4 to 5 days in the refrigerator, 10 hours in cold water", () => {
  const r = computeTurkeyThawTime({ weight_lb: 20 });
  near(r.fridge_days_low, 4); near(r.fridge_days_high, 5); near(r.fridge_hours, 120);
  assert.equal(r.plan_days, 5); near(r.cold_water_hours, 10);
});

test("turkey-thaw-time: a 15 lb turkey rounds its start up to 4 whole days", () => {
  const r = computeTurkeyThawTime({ weight_lb: 15 });
  near(r.fridge_days_low, 3); near(r.fridge_days_high, 3.75); near(r.fridge_hours, 90);
  assert.equal(r.plan_days, 4); near(r.cold_water_hours, 7.5);
});

test("turkey-thaw-time: an exact multiple of 4 lb does not round up a day", () => {
  assert.equal(computeTurkeyThawTime({ weight_lb: 12 }).plan_days, 3);
  assert.equal(computeTurkeyThawTime({ weight_lb: 4 }).plan_days, 1);
});

test("turkey-thaw-time: a missing or impossible weight is refused", () => {
  assert.ok("error" in computeTurkeyThawTime({}));
  assert.ok("error" in computeTurkeyThawTime({ weight_lb: 0 }));
  assert.ok("error" in computeTurkeyThawTime({ weight_lb: 75 }));
});
