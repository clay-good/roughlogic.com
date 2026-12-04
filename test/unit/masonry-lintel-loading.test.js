// Masonry lintel arching load (NCMA TEK 17-1): value-pin (calc-masonry.js).
//
// computeMasonryLintelLoading: with wall above >= span/2 + 8 in, the lintel carries the 45-degree
//   triangle W = 0.5 * span * (span/2) * psf and an equivalent UDL of 4W/(3 span); otherwise the full
//   rectangle. Only the generic sweeps drove it. Values authored from TEK 17-1, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryLintelLoading as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6 ft span, 60 psf, 5 ft of wall above -> arching triangle", () => {
  const r = compute({ span_ft: 6, wall_psf: 60, wall_h_above: 5 });
  assert.ok(near(r.tri_h_ft, 3), "triangle height span/2");
  assert.ok(near(r.arch_h_ft, 3 + 8 / 12), "arching needs span/2 + 8 in");
  assert.equal(r.arching, true, "5 ft >= 3.67 ft");
  assert.ok(near(r.W_lb, 0.5 * 6 * 3 * 60), "triangular dead load 540 lb");
  assert.ok(near(r.w_udl_plf, 4 * 540 / (3 * 6)), "moment-equivalent UDL 120 lb/ft");
});

test("Too little wall above: the full rectangle, not the triangle", () => {
  const r = compute({ span_ft: 6, wall_psf: 60, wall_h_above: 2 });
  assert.equal(r.arching, false, "2 ft < 3.67 ft");
  assert.ok(near(r.W_lb, 6 * 2 * 60), "span * height * psf");
  assert.ok(near(r.w_udl_plf, (6 * 2 * 60) / 6), "uniform rectangle UDL = W/span");
});

test("Guards: non-positive span, psf, wall above", () => {
  assert.ok(compute({ span_ft: 0, wall_psf: 60, wall_h_above: 5 }).error, "zero span");
  assert.ok(compute({ span_ft: 6, wall_psf: 0, wall_h_above: 5 }).error, "zero psf");
});
