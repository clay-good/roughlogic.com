// Raceway bends between pull points (NEC 358.26): value-pin (calc-electrical.js).
//
// computeBendsBetweenPulls: sum the bend angles; equivalent quarter bends = total/90; within the limit
//   when total <= 360. Authored from NEC 358.26, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBendsBetweenPulls as compute } from "../../calc-electrical.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Four quarter bends total exactly 360 degrees and pass", () => {
  const r = compute({ bend1_deg: 90, bend2_deg: 90, bend3_deg: 90, bend4_deg: 90 });
  assert.ok(near(r.total_deg, 360), "sum");
  assert.ok(near(r.quarter_bends_eq, 4), "360/90");
  assert.equal(r.within_limit, true);
});

test("A fifth 90-degree bend passes 360 and requires a pull point", () => {
  const r = compute({ bend1_deg: 90, bend2_deg: 90, bend3_deg: 90, bend4_deg: 90, bend5_deg: 90 });
  assert.ok(near(r.total_deg, 450), "sum");
  assert.equal(r.within_limit, false);
});

test("Guard: a negative bend angle", () => {
  assert.ok(compute({ bend1_deg: -10 }).error, "angles >= 0");
});
