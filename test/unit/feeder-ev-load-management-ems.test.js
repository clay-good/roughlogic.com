// EV load-management (EVEMS) diversified load: value-pin (calc-feeder.js).
//
// computeEvLoadManagementEms: NEC 625.42(A) with the 2026 625.48 continuous factor. Un-managed demand =
//   1.25 x per-charger x count; a listed EVEMS lets the demand be its enforced aggregate limit (x 1.25 when
//   the continuous setpoint factor applies), capped at the un-managed sum; freed headroom is the difference.
//   Expected values authored from that method, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEvLoadManagementEms as compute } from "../../calc-feeder.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4 chargers x 40 A, 80 A EVEMS limit, 125% setpoint factor", () => {
  const r = compute({ charger_count: 4, per_charger_a: 40, evems_limit_a: 80, apply_125_setpoint: true });
  assert.ok(near(r.unmanaged_sum_a, 1.25 * 40 * 4), "200 A un-managed");
  assert.ok(near(r.managed_demand_a, 1.25 * 80), "1.25 x 80 = 100 A managed");
  assert.ok(near(r.freed_headroom_a, 200 - 100), "100 A freed");
});

test("the 100% setpoint uses the limit directly", () => {
  const r = compute({ charger_count: 4, per_charger_a: 40, evems_limit_a: 80, apply_125_setpoint: false });
  assert.ok(near(r.managed_demand_a, 80), "no 1.25 factor");
  assert.ok(near(r.freed_headroom_a, 120));
});

test("a fractional charger count is rejected", () => {
  assert.ok(compute({ charger_count: 3.5, per_charger_a: 40, evems_limit_a: 80 }).error);
});
