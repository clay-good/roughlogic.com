// FDA Food Code cooling curve: threshold value-pin + base-table shape
// (calc-kitchen.js).
//
// computeCoolingCurve projects a two-stage cooldown from COOLING_BASE_MIN (the
// base minutes from 135 F to 70 F by container and product medium) and checks it
// against FDA Food Code 3-501.14: stage one (135 F -> 70 F) within 2 hours, and
// 135 F -> 41 F within a total of 6 hours. The mutation screen (docs/table-
// mutation-screen.md) found most of the base minutes held by no test.
//
// The base minutes are the module's own engineering estimates, not a published
// table, so they are held by their required SHAPE (a faster container and a
// thinner product cool sooner; a warmer room lengthens the cooldown). The PASS
// thresholds, however, are the Food Code itself and are value-pinned: stage one
// passes iff it finishes within 120 min, and stage two passes only if stage one
// passed and the total is within 360 min. The latter pins the 2026-09-24
// regression, when stage two was wrongly a fixed 4 hours checked on its own.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoolingCurve } from "../../calc-kitchen.js";

const CONTAINERS = ["blast_chiller", "ice_bath", "half_pan_2in", "full_pan_4in"]; // fastest -> slowest
const PRODUCTS = ["thin_liquid", "thick_liquid", "dense_solid"]; // soonest -> latest

const run = (container, product_type, ambient_F = 70) =>
  computeCoolingCurve({ start_F: 135, ambient_F, container, product_type });

test("FDA 3-501.14: stage one passes exactly when it finishes within 120 minutes (the 2-hour rule)", () => {
  for (const c of CONTAINERS) {
    for (const p of PRODUCTS) {
      for (const ambient_F of [40, 55, 70, 80, 90, 100]) {
        const r = run(c, p, ambient_F);
        assert.equal(r.phase1_pass, r.phase1_minutes <= 120, `${c}/${p}@${ambient_F}F: stage-one pass vs the 120 min rule`);
      }
    }
  }
});

test("FDA 3-501.14: stage two passes only if stage one passed and the total is within 360 minutes (6-hour total)", () => {
  for (const c of CONTAINERS) {
    for (const p of PRODUCTS) {
      for (const ambient_F of [40, 55, 70, 80, 90, 100]) {
        const r = run(c, p, ambient_F);
        const expected = r.phase1_pass && r.phase1_minutes + r.phase2_minutes <= 360;
        assert.equal(r.phase2_pass, expected, `${c}/${p}@${ambient_F}F: stage-two pass vs the 6-hour total rule`);
      }
    }
  }
});

test("FDA 3-501.14 regression: a failed stage one cannot pass stage two even when the second stage alone is short", () => {
  // A full pan of dense solid at 70 F: stage one is 130 min (fails the 2-hour rule),
  // but the total is under 6 hours. The pre-2026-09-24 fixed-4-hour check would have
  // passed stage two; the total-based rule must fail it.
  const r = run("full_pan_4in", "dense_solid", 70);
  assert.ok(r.phase1_minutes > 120, `stage one ${r.phase1_minutes} min should exceed 120`);
  assert.ok(r.phase1_minutes + r.phase2_minutes <= 360, "the total is within 6 hours");
  assert.equal(r.phase1_pass, false, "stage one fails the 2-hour rule");
  assert.equal(r.phase2_pass, false, "stage two cannot pass once stage one has failed");
});

test("FDA 3-501.14: cooling in a space above 100 F is not creditable", () => {
  assert.ok(run("ice_bath", "thin_liquid", 101).error, "above 100 F ambient is refused");
});

test("cooling base table: a faster container cools sooner (blast chiller < ice bath < half pan < full pan)", () => {
  for (const p of PRODUCTS) {
    let prev = 0;
    for (const c of CONTAINERS) {
      const m = run(c, p).phase1_minutes;
      assert.ok(m > prev, `${c}/${p}: ${m} min not above the faster container's ${prev}`);
      prev = m;
    }
  }
});

test("cooling base table: a thicker product cools later (thin < thick < dense)", () => {
  for (const c of CONTAINERS) {
    let prev = 0;
    for (const p of PRODUCTS) {
      const m = run(c, p).phase1_minutes;
      assert.ok(m > prev, `${c}/${p}: ${m} min not above the thinner product's ${prev}`);
      prev = m;
    }
  }
});

test("cooling base table: a warmer room lengthens the cooldown, with the base time at a 70 F room", () => {
  for (const c of CONTAINERS) {
    for (const p of PRODUCTS) {
      const base = run(c, p, 70).phase1_minutes; // ambient factor is exactly 1.0 at 70 F
      assert.ok(run(c, p, 60).phase1_minutes < base, `${c}/${p}: a cooler room should be faster`);
      assert.ok(run(c, p, 90).phase1_minutes > base, `${c}/${p}: a warmer room should be slower`);
      // Stage two is the Food Code's longer 70 F -> 41 F leg, always above stage one.
      const r = run(c, p, 70);
      assert.ok(r.phase2_minutes > r.phase1_minutes, `${c}/${p}: stage two exceeds stage one`);
    }
  }
});
