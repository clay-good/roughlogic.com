// Steel beam camber from dead-load deflection: value-pin (calc-steel.js).
//
// computeSteelCamber: delta = 5 w L^4 / (384 E I) at midspan; camber = fraction x delta rounded DOWN to the
//   1/4 in (AISC); fabricators do not camber below ~3/4 in. Only the generic sweeps drove it. The relation is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelCamber as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1.0 kip/ft dead, 30 ft, I 272, 80% -> 2.310 in deflection, 1.848 raw, 1.75 in specified", () => {
  const r = compute({ w_kip_ft: 1.0, span_ft: 30, moi_in4: 272, e_ksi: 29000, fraction: 0.80 });
  const L = 30 * 12;
  const defl = 5 * (1.0 / 12) * Math.pow(L, 4) / (384 * 29000 * 272);
  assert.ok(near(r.defl_in, defl), "5 w L^4 / (384 E I)");
  assert.ok(near(r.camber_raw, 0.80 * defl), "80% of the dead-load sag");
  assert.ok(near(r.camber_in, Math.floor(0.80 * defl / 0.25 + 1e-9) * 0.25), "rounded DOWN to 1/4 in = 1.75 in");
  assert.equal(r.cambered, true, "1.75 in >= 3/4 in");
});

test("A stiff/short beam whose raw camber is below 3/4 in is left flat", () => {
  const r = compute({ w_kip_ft: 0.3, span_ft: 20, moi_in4: 272, e_ksi: 29000, fraction: 0.80 });
  assert.ok(r.camber_raw < 0.75, "raw camber under the 3/4 in floor");
  assert.equal(r.cambered, false, "not cambered");
});

test("Guards: non-positive load/span/I, fraction out of (0,1]", () => {
  assert.ok(compute({ w_kip_ft: 0, span_ft: 30, moi_in4: 272 }).error, "zero load refused");
  assert.ok(compute({ w_kip_ft: 1, span_ft: 30, moi_in4: 272, fraction: 1.5 }).error, "fraction>1 refused");
});
