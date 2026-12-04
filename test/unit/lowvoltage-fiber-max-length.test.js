// Fiber maximum length: value-pin (calc-lowvoltage.js).
//
// computeFiberMaxLength: the optical loss budget solved for length (TIA-568 / IEEE 802.3). Fixed
//   loss = connectors x per-connector + splices x per-splice; fiber budget = max channel loss -
//   fixed; len_max(m) = 1000 x fiber budget / attenuation. Only the generic sweeps drove it.
//   Values authored from the loss-budget inverse, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFiberMaxLength as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.6 dB budget, 3.0 dB/km, 2 connectors at 0.75 dB", () => {
  const r = compute({ max_channel_loss_db: 2.6, attenuation_db_km: 3.0, connector_count: 2, loss_per_connector_db: 0.75, splice_count: 0, loss_per_splice_db: 0.3 });
  assert.ok(near(r.fixed_loss_db, 2 * 0.75), "1.5 dB of connector loss");
  assert.ok(near(r.fiber_budget_db, 2.6 - 1.5), "1.1 dB left for fiber");
  assert.ok(near(r.max_length_m, 1000 * 1.1 / 3.0), "366.7 m");
  assert.ok(near(r.max_length_ft, (1000 * 1.1 / 3.0) * 3.280839895013123), "1203 ft");
});

test("Adding a splice shortens the reachable length", () => {
  const r = compute({ max_channel_loss_db: 2.6, attenuation_db_km: 3.0, connector_count: 2, loss_per_connector_db: 0.75, splice_count: 1, loss_per_splice_db: 0.3 });
  assert.ok(near(r.fixed_loss_db, 2 * 0.75 + 0.3), "1.8 dB fixed");
  assert.ok(near(r.max_length_m, 1000 * (2.6 - 1.8) / 3.0), "266.7 m");
});

test("Guards: connectors alone exceed the budget, non-positive attenuation", () => {
  assert.ok(compute({ max_channel_loss_db: 1.0, attenuation_db_km: 3.0, connector_count: 2, loss_per_connector_db: 0.75 }).error, "fixed loss exceeds budget");
  assert.ok(compute({ max_channel_loss_db: 2.6, attenuation_db_km: 0 }).error, "attenuation positive");
});
