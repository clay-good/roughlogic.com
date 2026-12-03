// Direct-evaporative cooler leaving dry-bulb (ASHRAE saturation effectiveness): value-pin (calc-hvac.js).
//
// computeEvaporativeCoolerEffectiveness: depression = Tdb - Twb (the max possible drop);
//   temp_drop = effectiveness x depression; leaving_db = Tdb - temp_drop. Cooling is floored at Twb.
// Only the generic sweeps drove it. The wet-bulb depression and the effectiveness x depression
// drop are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEvaporativeCoolerEffectiveness } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("95 F db, 65 F wb, 0.85 pad -> 25.5 F drop to 69.5 F", () => {
  const r = computeEvaporativeCoolerEffectiveness({ dry_bulb_F: 95, wet_bulb_F: 65, effectiveness: 0.85 });
  assert.equal(r.wet_bulb_depression_F, 95 - 65, "depression = db - wb");
  assert.equal(r.wet_bulb_depression_F, 30);
  assert.ok(near(r.temp_drop_F, 0.85 * 30), "drop = effectiveness x depression");
  assert.equal(r.temp_drop_F, 25.5);
  assert.ok(near(r.leaving_db_F, 95 - 25.5), "leaving = db - drop");
  assert.equal(r.leaving_db_F, 69.5);
});

test("A 100%-effective pad cools all the way to the wet-bulb; a dry climate cools more", () => {
  const perfect = computeEvaporativeCoolerEffectiveness({ dry_bulb_F: 95, wet_bulb_F: 65, effectiveness: 1.0 });
  assert.equal(perfect.leaving_db_F, 65, "effectiveness 1.0 reaches the wet-bulb floor");
  const dry = computeEvaporativeCoolerEffectiveness({ dry_bulb_F: 95, wet_bulb_F: 55, effectiveness: 0.85 });
  const humid = computeEvaporativeCoolerEffectiveness({ dry_bulb_F: 95, wet_bulb_F: 80, effectiveness: 0.85 });
  assert.ok(dry.temp_drop_F > humid.temp_drop_F, "a larger wet-bulb depression cools more");
});

test("Guards: wet-bulb not below dry-bulb, and an effectiveness outside (0,1]", () => {
  assert.ok(computeEvaporativeCoolerEffectiveness({ dry_bulb_F: 65, wet_bulb_F: 65, effectiveness: 0.85 }).error, "db = wb refused");
  assert.ok(computeEvaporativeCoolerEffectiveness({ dry_bulb_F: 95, wet_bulb_F: 65, effectiveness: 1.5 }).error, "effectiveness over 1 refused");
  assert.ok(computeEvaporativeCoolerEffectiveness({ dry_bulb_F: null, wet_bulb_F: 65, effectiveness: 0.85 }).error, "blank dry-bulb refused");
});
