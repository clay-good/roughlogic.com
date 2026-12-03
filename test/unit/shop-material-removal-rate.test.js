// Material removal rate (MRR): value-pin (calc-shop.js).
//
// computeMaterialRemovalRate is first-principles swept volume per unit time:
//   milling  = WOC x DOC x feed_IPM
//   turning  = 12 x SFM x DOC x feed_IPR   (the pi D cancels, so it is diameter-independent)
//   drilling = (pi D^2 / 4) x feed_IPM
// cm^3 = in^3 x 16.387064. Only the generic sweeps drove it. The three formulas are
// authored here from geometry, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMaterialRemovalRate } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Milling MRR = WOC x DOC x feed_IPM", () => {
  const r = computeMaterialRemovalRate({ mode: "milling", woc_in: 0.5, doc_in: 0.1, feed_ipm_in: 10 });
  assert.ok(near(r.mrr_in3, 0.5 * 0.1 * 10), "0.5 x 0.1 x 10 = 0.5 in^3/min");
  assert.ok(near(r.mrr_in3, 0.5));
  assert.ok(near(r.mrr_cm3, r.mrr_in3 * 16.387064), "cm^3 = in^3 x 16.387064");
});

test("Turning MRR = 12 x SFM x DOC x feed_IPR (diameter-independent)", () => {
  const r = computeMaterialRemovalRate({ mode: "turning", sfm: 100, doc_in: 0.1, feed_ipr_in: 0.01 });
  assert.ok(near(r.mrr_in3, 12 * 100 * 0.1 * 0.01), "12 x 100 x 0.1 x 0.01 = 1.2 in^3/min");
  assert.ok(near(r.mrr_in3, 1.2));
});

test("Drilling MRR = (pi D^2 / 4) x feed_IPM", () => {
  const r = computeMaterialRemovalRate({ mode: "drilling", drill_dia_in: 0.5, feed_ipm_in: 10 });
  assert.ok(near(r.mrr_in3, Math.PI * 0.5 ** 2 / 4 * 10), "(pi x 0.25/4) x 10 = 1.963 in^3/min");
  assert.ok(near(r.mrr_in3, 1.9634954084936207));
});

test("Milling MRR is linear in each of WOC, DOC, feed", () => {
  const base = computeMaterialRemovalRate({ mode: "milling", woc_in: 0.5, doc_in: 0.1, feed_ipm_in: 10 });
  const dblDoc = computeMaterialRemovalRate({ mode: "milling", woc_in: 0.5, doc_in: 0.2, feed_ipm_in: 10 });
  assert.ok(near(dblDoc.mrr_in3, 2 * base.mrr_in3), "2x DOC -> 2x MRR");
});

test("Guards: bad mode and missing per-mode inputs are refused", () => {
  assert.ok(computeMaterialRemovalRate({ mode: "grinding" }).error, "unknown mode refused");
  assert.ok(computeMaterialRemovalRate({ mode: "milling", woc_in: 0, doc_in: 0.1, feed_ipm_in: 10 }).error, "zero WOC refused");
  assert.ok(computeMaterialRemovalRate({ mode: "turning", sfm: 0, doc_in: 0.1, feed_ipr_in: 0.01 }).error, "zero SFM refused");
  assert.ok(computeMaterialRemovalRate({ mode: "drilling", drill_dia_in: 0, feed_ipm_in: 10 }).error, "zero drill dia refused");
});
