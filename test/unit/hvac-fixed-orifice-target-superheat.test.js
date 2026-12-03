// Fixed-orifice target superheat (EPA 608 / manufacturer-chart charging regression): value-pin (calc-hvac.js).
//
// computeFixedOrificeTargetSuperheat: Target SH = (3 x IDWB - 80 - ODT) / 2, with IDWB the indoor return-air
//   wet-bulb and ODT the outdoor dry-bulb (F). A piston/cap-tube system's correct charge shifts with the load,
//   so the target is a function of conditions, not a fixed number. Only the generic sweeps drove it. The
//   charging regression is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFixedOrificeTargetSuperheat } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Hot day (63 F IDWB, 95 F ODT) -> 7 F target", () => {
  const r = computeFixedOrificeTargetSuperheat({ indoor_wetbulb_f: 63, outdoor_drybulb_f: 95 });
  assert.ok(near(r.target_superheat_f, (3 * 63 - 80 - 95) / 2), "SH = (3 IDWB - 80 - ODT)/2");
  assert.equal(r.target_superheat_f, 7);
  assert.equal(r.low_ambient, false, "95 F is not low-ambient");
  assert.equal(r.out_of_range, false);
});

test("Mild day (63 F IDWB, 75 F ODT) -> 17 F target: the same system wants far more superheat", () => {
  const r = computeFixedOrificeTargetSuperheat({ indoor_wetbulb_f: 63, outdoor_drybulb_f: 75 });
  assert.equal(r.target_superheat_f, 17);
  const hot = computeFixedOrificeTargetSuperheat({ indoor_wetbulb_f: 63, outdoor_drybulb_f: 95 });
  assert.ok(r.target_superheat_f > hot.target_superheat_f, "a cooler outdoor temp raises the target");
});

test("Below 55 F outdoors the low-ambient flag is set; a non-positive target is flagged out of range", () => {
  const cold = computeFixedOrificeTargetSuperheat({ indoor_wetbulb_f: 63, outdoor_drybulb_f: 50 });
  assert.equal(cold.low_ambient, true, "outdoor under 55 F");
  const oor = computeFixedOrificeTargetSuperheat({ indoor_wetbulb_f: 50, outdoor_drybulb_f: 95 });
  assert.ok(oor.target_superheat_f <= 0, "(3x50 - 80 - 95)/2 is negative");
  assert.equal(oor.out_of_range, true, "do not charge by superheat here");
});

test("Guards: non-numeric wet-bulb or dry-bulb", () => {
  assert.ok(computeFixedOrificeTargetSuperheat({ indoor_wetbulb_f: NaN, outdoor_drybulb_f: 95 }).error, "NaN IDWB refused");
  assert.ok(computeFixedOrificeTargetSuperheat({ indoor_wetbulb_f: 63, outdoor_drybulb_f: NaN }).error, "NaN ODT refused");
});
