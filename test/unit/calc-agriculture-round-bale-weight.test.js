// spec-v2027 round-bale-weight, authored from the extension method, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeRoundBaleWeight } from "../../calc-agriculture.js";

test("round-bale-weight: cylinder volume x dry-matter density", () => {
  // A 5 ft wide x 4 ft diameter bale: (4/2)^2 x 3.14159 x 5 = 62.83 ft^3; at 12 lb DM/ft^3, 754 lb DM.
  const r = computeRoundBaleWeight({ width_ft: 5, diameter_ft: 4, dm_density_pcf: 12, moisture_pct: 0 });
  assert.ok(Math.abs(r.volume_ft3 - 4 * Math.PI * 5) < 1e-9);
  assert.ok(Math.abs(r.bale_dm_lb - 753.98) < 0.01);
  // At 0% moisture the as-fed weight is the dry matter.
  assert.ok(Math.abs(r.bale_as_fed_lb - r.bale_dm_lb) < 1e-9);
});

test("round-bale-weight: as fed = dry matter / (1 - moisture), and totals scale with bales", () => {
  // Penn State: 1,080 lb DM at 15% moisture is 1,270 lb as fed.
  const D = 1080 / (Math.PI * 6.25 * 4); // density giving 1,080 lb DM in a 4 x 5 bale (pi x 2.5^2 x 4 ft^3)
  const r = computeRoundBaleWeight({ width_ft: 4, diameter_ft: 5, dm_density_pcf: D, moisture_pct: 15, bales: 10 });
  assert.ok(Math.abs(r.bale_dm_lb - 1080) < 1e-9);
  assert.ok(Math.abs(r.bale_as_fed_lb - 1270.6) < 0.1);
  assert.ok(Math.abs(r.total_as_fed_lb - 10 * r.bale_as_fed_lb) < 1e-9);
  assert.ok(Math.abs(r.total_tons - r.total_as_fed_lb / 2000) < 1e-12);
});
