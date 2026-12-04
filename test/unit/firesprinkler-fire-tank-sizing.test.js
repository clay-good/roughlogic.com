// Fire-protection tank sizing (NFPA 22): value-pin (calc-firesprinkler.js).
//
// computeFireTankSizing: net = (sprinkler + hose) x duration; gross = net/(1 - unusable); refill hours
//   = gross/refill/60; hose share = (net - sprinkler-only)/net x 100. Authored from the NFPA 22
//   net-usable method, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFireTankSizing as compute } from "../../calc-firesprinkler.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("750 gpm sprinkler + 250 gpm hose, 60 min, 8% unusable, 60 gpm refill", () => {
  const r = compute({ sprinkler_demand_gpm: 750, hose_allowance_gpm: 250, duration_min: 60, unusable_fraction: 0.08, refill_gpm: 60 });
  assert.ok(near(r.total_demand_gpm, 1000), "750 + 250");
  assert.ok(near(r.net_volume_gal, 60000), "1000 x 60");
  assert.ok(near(r.gross_volume_gal, 60000 / 0.92), "65,217 gal gross");
  assert.ok(near(r.refill_hours, (60000 / 0.92) / 60 / 60), "18.1 h");
  assert.ok(near(r.volume_without_hose_gal, 45000), "sprinkler-only would be 45,000");
  assert.ok(near(r.hose_share_pct, 25), "hose is a quarter of the net");
});

test("Guards: nonpositive demand, unusable fraction at/above 1", () => {
  assert.ok(compute({ sprinkler_demand_gpm: 0, hose_allowance_gpm: 250, refill_gpm: 60 }).error, "demand > 0");
  assert.ok(compute({ sprinkler_demand_gpm: 750, unusable_fraction: 1, refill_gpm: 60 }).error, "fraction < 1");
});
