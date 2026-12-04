// Existing-facility load by metered peak: value-pin (calc-feeder.js).
//
// computeExistingLoad22087: NEC 220.87. basis = 125% of the utility-metered peak demand; total = basis +
//   new load; headroom = service rating - total; it fits only if headroom >= 0 AND the data is free of PV /
//   peak-shaving (which would hide the true peak). Expected values authored from that method, not read from
//   the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeExistingLoad22087 as compute } from "../../calc-feeder.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("120 A metered peak, 40 A new load, 200 A service", () => {
  const r = compute({ recorded_peak_a: 120, new_load_a: 40, service_rating_a: 200 });
  assert.ok(near(r.basis_a, 1.25 * 120), "125% of metered peak = 150 A");
  assert.ok(near(r.total_a, 1.25 * 120 + 40), "190 A");
  assert.ok(near(r.headroom_a, 200 - (1.25 * 120 + 40)), "10 A headroom");
  assert.equal(r.fits, true, "fits under the 200 A service");
});

test("220.87 does not apply when the data reflects PV / peak-shaving (fits is false even with headroom)", () => {
  const r = compute({ recorded_peak_a: 120, new_load_a: 40, service_rating_a: 200, pv_or_peakshave: true });
  assert.ok(near(r.headroom_a, 10), "the arithmetic still shows headroom");
  assert.equal(r.fits, false, "but the method is void");
});
