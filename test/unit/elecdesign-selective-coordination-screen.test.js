// Selective coordination screen (fuse ratio vs breaker instantaneous): value-pin (calc-elecdesign.js).
//
// computeSelectiveCoordinationScreen: fuses coordinate when upstream/downstream >= the family's published
//   ratio (then to the interrupting rating); a breaker coordinates only up to the low edge of the upstream
//   instantaneous pickup band, pickup_low = rating x multiplier x (1 - tolerance). Only the generic sweeps
//   drove it. The two behaviors are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSelectiveCoordinationScreen as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Fuses 400/100 A, published ratio 2 -> ratio 4:1 coordinates to the interrupting rating", () => {
  const r = compute({ device_type: "fuse", upstream_rating_a: 400, downstream_rating_a: 100, published_ratio: 2, available_fault_a: 5000 });
  assert.ok(near(r.ratio, 4), "400/100 = 4:1");
  assert.equal(r.coordinated, true, "4 >= 2");
  assert.equal(r.coordinated_to_a, null, "null = holds to the interrupting rating");
});

test("A fuse ratio below the published value does not coordinate", () => {
  const r = compute({ device_type: "fuse", upstream_rating_a: 150, downstream_rating_a: 100, published_ratio: 2, available_fault_a: 5000 });
  assert.ok(near(r.ratio, 1.5), "1.5 < 2");
  assert.equal(r.coordinated, false);
});

test("Breaker 400/100 A, 10x instantaneous, 25% band -> coordinates only to 3000 A (low edge)", () => {
  const r = compute({ device_type: "breaker", upstream_rating_a: 400, downstream_rating_a: 100, instantaneous_multiplier: 10, pickup_tolerance_pct: 25, available_fault_a: 1800 });
  assert.ok(near(r.pickup_a, 400 * 10), "nominal pickup 4000 A");
  assert.ok(near(r.pickup_low_a, 4000 * (1 - 0.25)), "low edge 3000 A");
  assert.equal(r.coordinated, true, "1800 <= 3000");
});

test("Above the low edge of the breaker pickup band, both devices open (ratio is irrelevant)", () => {
  const r = compute({ device_type: "breaker", upstream_rating_a: 400, downstream_rating_a: 100, instantaneous_multiplier: 10, pickup_tolerance_pct: 25, available_fault_a: 3500 });
  assert.equal(r.coordinated, false, "3500 > 3000");
  assert.ok(near(r.ratio, 4), "4:1 ratio does not help above pickup");
});

test("Guards: downstream over upstream, equal-rating breakers, non-positive fault", () => {
  assert.ok(compute({ device_type: "fuse", upstream_rating_a: 100, downstream_rating_a: 200, available_fault_a: 5000 }).error, "downstream>upstream refused");
  assert.ok(compute({ device_type: "breaker", upstream_rating_a: 100, downstream_rating_a: 100, available_fault_a: 5000 }).error, "equal breakers refused");
  assert.ok(compute({ device_type: "fuse", upstream_rating_a: 400, downstream_rating_a: 100, available_fault_a: 0 }).error, "zero fault refused");
});
