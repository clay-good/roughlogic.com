// Livestock feed conversion ratio and average daily gain: value-pin (calc-agriculture.js).
//
// computeFeedConversionRatio: ADG = (final - initial weight) / days, FCR = total feed / total gain
//   (standard USDA / land-grant animal-science definitions). Only the generic sweeps drove it. Both
//   metrics are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFeedConversionRatio as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("650 -> 1250 lb over 200 days on 3900 lb feed -> 600 lb gain, 3.0 ADG, 6.5 FCR", () => {
  const r = compute({ initial_weight_lb: 650, final_weight_lb: 1250, days_on_feed: 200, total_feed_lb: 3900 });
  assert.ok(near(r.total_gain_lb, 1250 - 650), "gain = 600 lb");
  assert.ok(near(r.average_daily_gain_lb, 600 / 200), "ADG = gain / days = 3.0");
  assert.ok(near(r.feed_conversion_ratio, 3900 / 600), "FCR = feed / gain = 6.5");
});

test("More feed for the same gain is a higher (worse) FCR", () => {
  const lean = compute({ initial_weight_lb: 650, final_weight_lb: 1250, days_on_feed: 200, total_feed_lb: 3600 });
  const fat = compute({ initial_weight_lb: 650, final_weight_lb: 1250, days_on_feed: 200, total_feed_lb: 4800 });
  assert.ok(near(lean.feed_conversion_ratio, 6), "3600/600 = 6.0");
  assert.ok(near(fat.feed_conversion_ratio, 8), "4800/600 = 8.0");
  assert.ok(fat.feed_conversion_ratio > lean.feed_conversion_ratio, "more feed per lb of gain is worse");
});

test("Guards: non-positive initial weight, no gain, non-positive days or feed", () => {
  assert.ok(compute({ initial_weight_lb: 0, final_weight_lb: 1250, days_on_feed: 200, total_feed_lb: 3900 }).error, "zero initial refused");
  assert.ok(compute({ initial_weight_lb: 650, final_weight_lb: 650, days_on_feed: 200, total_feed_lb: 3900 }).error, "no gain refused");
  assert.ok(compute({ initial_weight_lb: 650, final_weight_lb: 1250, days_on_feed: 0, total_feed_lb: 3900 }).error, "zero days refused");
  assert.ok(compute({ initial_weight_lb: 650, final_weight_lb: 1250, days_on_feed: 200, total_feed_lb: 0 }).error, "zero feed refused");
});
