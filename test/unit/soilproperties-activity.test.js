// Skempton soil activity: value-pin (calc-soilproperties.js).
//
// computeSoilActivity: A = PI / (percent clay finer than 2 microns), PI = LL - PL
//   (Skempton 1953). Bands: A < 0.75 inactive, 0.75-1.25 normal, > 1.25 active.
//   Authored from Skempton's definition, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilActivity as compute } from "../../calc-soilproperties.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("LL 60, PL 25, 35% clay -> A 1.0 (normal, illite-like)", () => {
  const r = compute({ ll: 60, pl: 25, clay_fraction_pct: 35 });
  assert.ok(near(r.pi, 35), "PI = LL - PL");
  assert.ok(near(r.activity, (60 - 25) / 35), "A = PI/clay = 1.0");
  assert.equal(r.activity_class, "normal");
});

test("same PI on less clay reads active (A 2.0)", () => {
  const r = compute({ ll: 70, pl: 20, clay_fraction_pct: 25 });
  assert.ok(near(r.activity, (70 - 20) / 25), "A = 50/25 = 2.0");
  assert.equal(r.activity_class, "active");
});

test("PL >= LL (nonplastic) is rejected", () => {
  const r = compute({ ll: 30, pl: 30, clay_fraction_pct: 25 });
  assert.ok(r.error, "LL must exceed PL");
});
