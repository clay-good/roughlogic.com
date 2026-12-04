// Masonry lintel bearing (TMS 402 / MSJC): value-pin (calc-masonry.js).
//
// computeMasonryLintelBearing: effective span = clear span + depth (capped at support centers),
//   reaction = w * span/2, required bearing = reaction/(Fbr * width), governing = max(that, 4 in).
//   Only the generic sweeps drove it. Values authored from the TMS 402 bearing relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryLintelBearing as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6 ft clear span, 8 in depth, 500 lb/ft, 7.625 in wide, Fbr 500 psi", () => {
  const r = compute({ clear_span_ft: 6, lintel_depth_in: 8, support_center_ft: 0, udl_plf: 500, bearing_width_in: 7.625, allowable_bearing_psi: 500 });
  const span = 6 + 8 / 12;
  const rx = 500 * span / 2;
  const reqArea = rx / 500;
  const reqBearing = reqArea / 7.625;
  assert.ok(near(r.eff_span_ft, span), "clear span + depth = 6.667 ft");
  assert.ok(near(r.reaction_lb, rx), "end reaction 1667 lb");
  assert.ok(near(r.required_area_in2, reqArea), "3.33 in^2");
  assert.ok(near(r.required_bearing_in, reqBearing), "0.44 in by stress");
  assert.ok(near(r.governing_bearing_in, 4), "the 4 in code minimum governs");
  assert.equal(r.code_min_governs, true);
});

test("Support centers cap the effective span", () => {
  const r = compute({ clear_span_ft: 6, lintel_depth_in: 8, support_center_ft: 6.2, udl_plf: 500, bearing_width_in: 7.625, allowable_bearing_psi: 500 });
  assert.ok(near(r.eff_span_ft, 6.2), "capped at support centers");
  assert.equal(r.span_capped, true);
});

test("Guards: non-positive load, Fbr", () => {
  assert.ok(compute({ clear_span_ft: 6, lintel_depth_in: 8, udl_plf: 0, bearing_width_in: 7.625, allowable_bearing_psi: 500 }).error, "zero load");
  assert.ok(compute({ clear_span_ft: 6, lintel_depth_in: 8, udl_plf: 500, bearing_width_in: 7.625, allowable_bearing_psi: 0 }).error, "zero Fbr");
});
