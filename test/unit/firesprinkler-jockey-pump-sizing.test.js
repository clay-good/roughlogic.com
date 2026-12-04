// Jockey pump sizing (NFPA 20): value-pin (calc-firesprinkler.js).
//
// computeJockeyPumpSizing: jockey flow = max(1% of fire pump, 1 gpm); staggered switches: jockey stop
//   = churn + min static, jockey start = stop - 10, fire-pump start = jockey start - 5. Authored from
//   NFPA 20 practice, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeJockeyPumpSizing as compute } from "../../calc-firesprinkler.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("750 gpm fire pump, 120 psi churn, 50 psi min static", () => {
  const r = compute({ fire_pump_gpm: 750, churn_psi: 120, min_static_psi: 50 });
  assert.ok(near(r.jockey_gpm, 7.5), "1% of 750");
  assert.ok(near(r.jockey_stop_psi, 170), "churn + min static");
  assert.ok(near(r.jockey_start_psi, 160), "stop - 10");
  assert.ok(near(r.fire_pump_start_psi, 155), "jockey start - 5");
});

test("The 1 gpm floor applies to a tiny fire pump", () => {
  const r = compute({ fire_pump_gpm: 50, churn_psi: 120, min_static_psi: 50 });
  assert.ok(near(r.jockey_gpm, 1), "max(0.5, 1) = 1 gpm");
});

test("Guards: missing min static, nonpositive churn", () => {
  assert.ok(compute({ fire_pump_gpm: 750, churn_psi: 120, min_static_psi: 0 }).error, "min static required");
  assert.ok(compute({ fire_pump_gpm: 750, churn_psi: 0, min_static_psi: 50 }).error, "churn > 0");
});
