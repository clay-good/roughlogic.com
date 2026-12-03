// Loader production (bucket payload -> daily LCY): value-pin (calc-earthwork.js).
//
// computeLoaderProduction: bucket payload = capacity x fill factor; cycles/hr = working minutes /
//   cycle; production = payload x cycles/hr (LCY/hr); daily = production x hours. Only the generic
//   sweeps drove it. The payload and cycle build-up are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLoaderProduction } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4 LCY bucket, 0.95 fill, 0.5 min cycle, 50 min/hr, 8 hr -> 3.8 payload, 100 cyc/hr, 380 LCY/hr, 3040/day", () => {
  const r = computeLoaderProduction({ bucket_cap_lcy: 4, fill_factor: 0.95, cycle_min: 0.5, eff_min_per_hr: 50, hours_per_day: 8 });
  assert.ok(near(r.bucket_payload_lcy, 4 * 0.95), "payload = capacity x fill");
  assert.equal(r.bucket_payload_lcy, 3.8);
  assert.ok(near(r.cycles_per_hour, 50 / 0.5), "cycles = working min / cycle");
  assert.equal(r.cycles_per_hour, 100);
  assert.ok(near(r.production_lcy_hr, 3.8 * 100), "production = payload x cycles");
  assert.equal(r.production_lcy_hr, 380);
  assert.equal(r.daily_lcy, 3040, "production x hours");
});

test("A longer cycle cuts production; daily scales with hours", () => {
  const fast = computeLoaderProduction({ bucket_cap_lcy: 4, cycle_min: 0.5 });
  const slow = computeLoaderProduction({ bucket_cap_lcy: 4, cycle_min: 1.0 });
  assert.ok(near(slow.production_lcy_hr, fast.production_lcy_hr / 2), "double the cycle, half the production");
  const long = computeLoaderProduction({ bucket_cap_lcy: 4, cycle_min: 0.5, hours_per_day: 16 });
  assert.ok(near(long.daily_lcy, fast.daily_lcy * 2), "twice the hours, twice the daily");
});

test("Guards: non-positive capacity/fill/cycle/eff/hours, eff over 60", () => {
  assert.ok(computeLoaderProduction({ bucket_cap_lcy: 0, cycle_min: 0.5 }).error, "zero capacity refused");
  assert.ok(computeLoaderProduction({ bucket_cap_lcy: 4, fill_factor: 0, cycle_min: 0.5 }).error, "zero fill refused");
  assert.ok(computeLoaderProduction({ bucket_cap_lcy: 4, cycle_min: 0 }).error, "zero cycle refused");
  assert.ok(computeLoaderProduction({ bucket_cap_lcy: 4, cycle_min: 0.5, eff_min_per_hr: 70 }).error, "eff over 60 refused");
});
