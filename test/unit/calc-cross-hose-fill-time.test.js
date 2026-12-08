// spec-v2019 hose-fill-time: timed-collection flow and volume / flow.
// Expected values are worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeHoseFillTime as compute } from "../../calc-cross.js";

test("5 gal in 30 s is 10 gpm; 20,000 gal takes 2,000 min (33.3 h)", () => {
  const r = compute({ volume_gal: 20000, bucket_gal: 5, bucket_seconds: 30 });
  assert.equal(r.flow_gpm, 10);
  assert.equal(r.minutes, 2000);
  assert.ok(Math.abs(r.hours - 33.3333333) < 1e-6);
});

test("a 400-gallon hot tub at 6 gpm (5 gal in 50 s) fills in 66.7 minutes", () => {
  const r = compute({ volume_gal: 400, bucket_gal: 5, bucket_seconds: 50 });
  assert.equal(r.flow_gpm, 6);
  assert.ok(Math.abs(r.minutes - 400 / 6) < 1e-9);
});

test("two hoses halve the time; water cost is volume / 1,000 x rate", () => {
  const one = compute({});
  const two = compute({ hoses: 2, water_cost_per_1000_gal: 6.5 });
  assert.equal(two.minutes, one.minutes / 2);
  assert.ok(Math.abs(two.water_cost - 130) < 1e-9);
  assert.equal(one.water_cost, 0);
});

test("guards", () => {
  assert.ok(compute({ volume_gal: 0 }).error);
  assert.ok(compute({ hoses: 2.5 }).error);
  assert.match(compute({ bucket_seconds: 0.5 }).error, /500 gpm/);
});

test("a known flow replaces the bucket test: 20,000 gal at 10 gpm is 2,000 min", () => {
  // time = volume / flow; the bucket fields are not needed and not checked.
  const r = compute({ volume_gal: 20000, known_gpm: 10, bucket_gal: 0, bucket_seconds: 0, hoses: 0 });
  assert.equal(r.flow_gpm, 10);
  assert.equal(r.minutes, 2000);
  assert.ok(Math.abs(r.hours - 2000 / 60) < 1e-9);
  assert.match(r.note, /known 10\.00 gpm/);
  // 0 skips it: the bucket test governs again.
  assert.equal(compute({ known_gpm: 0 }).flow_gpm, 10);
  assert.ok(compute({ known_gpm: -1 }).error);
  assert.match(compute({ known_gpm: 600 }).error, /known flow/);
});
