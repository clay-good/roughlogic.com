// Soil swell/shrink volume conversions: value-pin (calc-earthwork.js).
//
// computeSoilSwellShrink: loose = bank x (1 + swell/100); load factor = 1/(1 + swell/100) converts a
//   loose ticket back to bank; compacted = bank x (1 - shrink/100); fill shortage = bank - compacted;
//   borrow per compacted = 1/(1 - shrink/100). Only the generic sweeps drove it. The swell/shrink
//   conversions are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilSwellShrink } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 BCY, 25% swell, 15% shrink -> 1250 loose, 0.8 load factor, 850 compacted", () => {
  const r = computeSoilSwellShrink({ bank_cy: 1000, swell_pct: 25, shrink_pct: 15 });
  assert.equal(r.loose_cy, 1250, "loose = bank x (1 + swell/100)");
  assert.ok(near(r.load_factor, 1 / 1.25), "load factor = 1 / (1 + swell/100)");
  assert.equal(r.load_factor, 0.8);
  assert.equal(r.compacted_cy, 850, "compacted = bank x (1 - shrink/100)");
  assert.equal(r.fill_shortage_cy, 150, "bank - compacted");
  assert.ok(near(r.borrow_per_compacted, 1 / 0.85), "borrow per compacted = 1 / (1 - shrink/100)");
});

test("The load factor round-trips loose back to bank", () => {
  const r = computeSoilSwellShrink({ bank_cy: 1000, swell_pct: 25 });
  assert.ok(near(r.loose_cy * r.load_factor, 1000), "loose x load factor = bank");
});

test("More shrink means more borrow per compacted yard", () => {
  const light = computeSoilSwellShrink({ bank_cy: 1000, shrink_pct: 10 });
  const heavy = computeSoilSwellShrink({ bank_cy: 1000, shrink_pct: 20 });
  assert.ok(heavy.borrow_per_compacted > light.borrow_per_compacted, "heavier shrink, more borrow");
  assert.ok(heavy.compacted_cy < light.compacted_cy, "and less compacted from the same bank");
});

test("Guards: non-positive bank, negative swell, shrink outside [0,100)", () => {
  assert.ok(computeSoilSwellShrink({ bank_cy: 0 }).error, "zero bank refused");
  assert.ok(computeSoilSwellShrink({ bank_cy: 1000, swell_pct: -1 }).error, "negative swell refused");
  assert.ok(computeSoilSwellShrink({ bank_cy: 1000, shrink_pct: 100 }).error, "shrink at 100% refused");
});
