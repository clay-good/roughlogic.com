// Buck-boost autotransformer sizing: value-pin (calc-electrical.js).
//
// computeBuckBoostSizing: boost/buck voltage = desired - supply; load kVA = desired x amps / 1000;
//   autotransformer kVA = |boost| x amps / 1000; ratio = xfmr/load x 100. Authored from the
//   autotransformer relation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBuckBoostSizing as compute } from "../../calc-electrical.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Boost 208 V to 240 V at 50 A: the xfmr is a fraction of the load kVA", () => {
  const r = compute({ supply_v: 208, desired_v: 240, load_a: 50 });
  assert.ok(near(r.boost_v, 32), "240 - 208");
  assert.equal(r.direction, "boost");
  assert.ok(near(r.load_kva, 240 * 50 / 1000), "12 kVA full load");
  assert.ok(near(r.xfmr_kva, 32 * 50 / 1000), "1.6 kVA autotransformer");
  assert.ok(near(r.ratio_pct, 1.6 / 12 * 100), "13.3%");
});

test("Buck 240 V to 208 V reverses the direction, same kVA", () => {
  const r = compute({ supply_v: 240, desired_v: 208, load_a: 50 });
  assert.ok(near(r.boost_v, -32), "208 - 240");
  assert.equal(r.direction, "buck");
  assert.ok(near(r.xfmr_kva, 1.6), "|−32| x 50 / 1000");
});

test("Guards: nonpositive supply, nonpositive load current", () => {
  assert.ok(compute({ supply_v: 0, desired_v: 240, load_a: 50 }).error, "supply > 0");
  assert.ok(compute({ supply_v: 208, desired_v: 240, load_a: 0 }).error, "amps > 0");
});
