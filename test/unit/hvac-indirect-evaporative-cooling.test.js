// Indirect-evaporative cooler leaving dry-bulb (sensible, no moisture added): value-pin (calc-hvac.js).
//
// computeIndirectEvaporativeCooling: T_out = T_ent - indirect_effectiveness x (T_ent - T_wb,secondary); the
//   product air is cooled SENSIBLY toward the secondary stream's wet-bulb, with no moisture added. Only the
//   generic sweeps drove it. The depression and effectiveness x depression drop are authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeIndirectEvaporativeCooling } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("95 F product air, 65 F secondary wet-bulb, 0.65 eff -> 19.5 F drop to 75.5 F", () => {
  const r = computeIndirectEvaporativeCooling({ dry_bulb_F: 95, secondary_wet_bulb_F: 65, effectiveness: 0.65 });
  assert.equal(r.wet_bulb_depression_F, 95 - 65, "depression = db - secondary wb");
  assert.equal(r.wet_bulb_depression_F, 30);
  assert.ok(near(r.temp_drop_F, 0.65 * 30), "drop = effectiveness x depression");
  assert.equal(r.temp_drop_F, 19.5);
  assert.ok(near(r.leaving_db_F, 95 - 19.5), "leaving = db - drop");
  assert.equal(r.leaving_db_F, 75.5);
});

test("Indirect cools less than a 100%-effective direct stage but adds no moisture (lower eff, smaller drop)", () => {
  const indirect = computeIndirectEvaporativeCooling({ dry_bulb_F: 95, secondary_wet_bulb_F: 65, effectiveness: 0.65 });
  const perfect = computeIndirectEvaporativeCooling({ dry_bulb_F: 95, secondary_wet_bulb_F: 65, effectiveness: 1.0 });
  assert.equal(perfect.leaving_db_F, 65, "a 100%-effective exchanger reaches the secondary wet-bulb");
  assert.ok(indirect.leaving_db_F > perfect.leaving_db_F, "at 0.65 it leaves warmer");
});

test("Guards: dry-bulb not above the secondary wet-bulb, effectiveness outside (0,1], blank temp", () => {
  assert.ok(computeIndirectEvaporativeCooling({ dry_bulb_F: 65, secondary_wet_bulb_F: 65, effectiveness: 0.65 }).error, "db = wb refused");
  assert.ok(computeIndirectEvaporativeCooling({ dry_bulb_F: 95, secondary_wet_bulb_F: 65, effectiveness: 1.5 }).error, "effectiveness over 1 refused");
  assert.ok(computeIndirectEvaporativeCooling({ dry_bulb_F: null, secondary_wet_bulb_F: 65, effectiveness: 0.65 }).error, "blank dry-bulb refused");
});
