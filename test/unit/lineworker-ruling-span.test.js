// Ruling span: value-pin (calc-lineworker.js).
//
// computeRulingSpan: the equivalent span RS = sqrt(sum L^3 / sum L) -- a cube-weighted mean, so
//   long spans dominate; the sag in an individual span scales as sag_RS x (L/RS)^2; field
//   approximation = average + (2/3)(longest - average). Only the generic sweeps drove it. Values
//   authored from the ruling-span relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRulingSpan as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300/450/380/520 ft section sagged to 12 ft at the ruling span", () => {
  const r = compute({ span_1_ft: 300, span_2_ft: 450, span_3_ft: 380, span_4_ft: 520, ruling_span_sag_ft: 12 });
  const sumL = 300 + 450 + 380 + 520;
  const sumL3 = 300 ** 3 + 450 ** 3 + 380 ** 3 + 520 ** 3;
  assert.ok(near(r.ruling_span_ft, Math.sqrt(sumL3 / sumL)), "435.96 ft");
  assert.ok(near(r.average_span_ft, sumL / 4), "412.5 ft average");
  assert.ok(near(r.field_approximation_ft, 412.5 + (2 / 3) * (520 - 412.5)), "484.2 ft tailboard");
});

test("Sag in a span scales as the square of its length over the ruling span", () => {
  const r = compute({ span_1_ft: 300, span_2_ft: 450, span_3_ft: 380, span_4_ft: 520, ruling_span_sag_ft: 12 });
  const rs = Math.sqrt((300 ** 3 + 450 ** 3 + 380 ** 3 + 520 ** 3) / 1650);
  assert.ok(near(r.longest_span_sag_ft, 12 * (520 / rs) ** 2), "17.07 ft in the 520 ft span");
  assert.ok(near(r.shortest_span_sag_ft, 12 * (300 / rs) ** 2), "5.68 ft in the 300 ft span");
  assert.ok(near(r.sag_spread_ratio, (520 / 300) ** 2), "3.0x spread, same tension");
});

test("Guards: negative span, no spans entered", () => {
  assert.ok(compute({ span_1_ft: -300 }).error, "negative span");
  assert.ok(compute({ span_1_ft: 0, span_2_ft: 0 }).error, "at least one span");
});
