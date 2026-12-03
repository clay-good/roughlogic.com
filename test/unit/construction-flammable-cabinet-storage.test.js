// Flammable liquid cabinet storage (NFPA 30 / OSHA 1926.152): value-pin (calc-construction.js).
//
// computeFlammableCabinetStorage applies the storage-cabinet limits: not more than
// 60 gal of Category 1-3 flammable liquid OR 120 gal of Category 4 in any one
// cabinet, with the NFPA 30 9.5.3 blend (the 120 gal figure is the cabinet TOTAL,
// of which no more than 60 gal may be Category 1-3), and not more than 3 such
// cabinets in a single storage area (a hard area ceiling of 180 gal Cat 1-3 /
// 360 gal Cat 4). Only the generic sweeps drove it. Every limit is the NFPA 30 /
// OSHA value, authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlammableCabinetStorage } from "../../calc-construction.js";

test("Default per-cabinet limits: 60 gal Cat 1-3, 120 gal Cat 4", () => {
  const c123 = computeFlammableCabinetStorage({ cat123_gallons: 60 });
  assert.equal(c123.cabinets_needed, 1, "60 gal Cat 1-3 fits one cabinet");
  const over = computeFlammableCabinetStorage({ cat123_gallons: 61 });
  assert.equal(over.cabinets_needed, 2, "61 gal needs a second cabinet (60 gal limit)");
  const c4 = computeFlammableCabinetStorage({ cat4_gallons: 120 });
  assert.equal(c4.cabinets_needed, 1, "120 gal Cat 4 fits one cabinet");
  const over4 = computeFlammableCabinetStorage({ cat4_gallons: 121 });
  assert.equal(over4.cabinets_needed, 2, "121 gal Cat 4 needs a second (120 gal limit)");
});

test("Cabinet count for Cat 1-3 rounds up at 60 gal each", () => {
  const r = computeFlammableCabinetStorage({ cat123_gallons: 100 });
  assert.equal(r.cabinets_needed, Math.ceil(100 / 60), "ceil(100/60) = 2 cabinets");
  assert.equal(r.cabinets_needed, 2, "2 cabinets");
});

test("NFPA 30 blend: the 120 gal is the cabinet TOTAL, so 60 Cat1-3 + 120 Cat4 needs 2", () => {
  const r = computeFlammableCabinetStorage({ cat123_gallons: 60, cat4_gallons: 120 });
  // The blend counts against the 120 gal TOTAL: 60 + 120 = 180 gal -> ceil(180/120) = 2.
  assert.equal(r.cabinets_needed, Math.ceil((60 + 120) / 120), "180 gal total / 120 = 2 cabinets");
  assert.equal(r.cabinets_needed, 2, "2 cabinets, not 1");
  // Were the Cat 4 counted alone (120/120 = 1) the blend would be missed.
});

test("The area ceiling is 3 cabinets = 180 gal Cat 1-3 / 360 gal Cat 4", () => {
  const ok = computeFlammableCabinetStorage({ cat123_gallons: 180 });
  assert.equal(ok.cabinets_needed, 3, "180 gal = exactly 3 cabinets");
  assert.equal(ok.room_required, false, "3 cabinets is within the single-area ceiling");
  const over = computeFlammableCabinetStorage({ cat123_gallons: 181 });
  assert.equal(over.cabinets_needed, 4, "181 gal needs a 4th cabinet");
  assert.equal(over.room_required, true, "a 4th cabinet exceeds the 3-per-area ceiling -> a second room");
});

test("Available-cabinet check: short, enough, and too-many-for-one-area", () => {
  const short = computeFlammableCabinetStorage({ cat123_gallons: 100, cabinets_available: 1 });
  assert.equal(short.cabinets_ok, false, "1 available, 2 needed");
  assert.equal(short.cabinets_short, 1, "short by 1");
  const enough = computeFlammableCabinetStorage({ cat123_gallons: 100, cabinets_available: 2 });
  assert.equal(enough.cabinets_ok, true, "2 available meets the need");
  const tooMany = computeFlammableCabinetStorage({ cat123_gallons: 240, cabinets_available: 4 });
  assert.equal(tooMany.too_many_cabinets, true, "4 cabinets in one area exceeds the limit of 3");
  assert.equal(tooMany.passes, false, "and so it fails");
});

test("Custom per-cabinet and per-area limits are honored", () => {
  const r = computeFlammableCabinetStorage({ cat123_gallons: 100, per_cabinet_cat123_gal: 25, max_cabinets_per_area: 2 });
  assert.equal(r.cabinets_needed, Math.ceil(100 / 25), "ceil(100/25) = 4 cabinets at a 25 gal cabinet");
  assert.equal(r.room_required, true, "4 cabinets exceeds the 2-per-area custom ceiling");
});

test("Negative quantities, an empty entry, and a bad cabinet count are refused", () => {
  assert.ok(computeFlammableCabinetStorage({ cat123_gallons: -5 }).error, "negative quantity refused");
  assert.ok(computeFlammableCabinetStorage({ cat123_gallons: 0, cat4_gallons: 0 }).error, "no quantity refused");
  assert.ok(computeFlammableCabinetStorage({ cat123_gallons: 60, max_cabinets_per_area: 0 }).error, "zero cabinets-per-area refused");
});
