// IEEE 519-2022 total-demand-distortion limit: value-pin (calc-powerquality.js).
//
// computeTddIeee519: IEEE 519-2022 Table 2 current-distortion limits at the PCC. ratio = Isc/IL; the
//   TDD limit loosens with a stiffer supply -- 5% (ratio < 20), 8% (20-50), 12% (50-100), 15% (100-1000),
//   20% (> 1000); pass if measured TDD <= limit. Expected values authored from that table, not read from
//   the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTddIeee519 as compute } from "../../calc-powerquality.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10000 A / 400 A -> ratio 25 (20-50 band, 8% limit), 6% TDD passes", () => {
  const r = compute({ isc_a: 10000, il_a: 400, measured_tdd_pct: 6 });
  assert.ok(near(r.ratio, 25));
  assert.ok(near(r.limit_pct, 8), "20-50 band = 8%");
  assert.equal(r.pass, true, "6% <= 8%");
});

test("the Table 2 bands land on the published breakpoints", () => {
  assert.ok(near(compute({ isc_a: 190, il_a: 10 }).limit_pct, 5), "ratio 19 (<20) -> 5%");
  assert.ok(near(compute({ isc_a: 750, il_a: 10 }).limit_pct, 12), "ratio 75 (50-100) -> 12%");
  assert.ok(near(compute({ isc_a: 5000, il_a: 10 }).limit_pct, 15), "ratio 500 (100-1000) -> 15%");
  assert.ok(near(compute({ isc_a: 20000, il_a: 10 }).limit_pct, 20), "ratio 2000 (>1000) -> 20%");
});

test("no measured TDD is no verdict (pass is null, not a default compliant)", () => {
  const r = compute({ isc_a: 10000, il_a: 400, measured_tdd_pct: null });
  assert.equal(r.pass, null);
  assert.ok(near(r.limit_pct, 8), "the limit is still reported");
});
