// Pitch diameter from a three-wire measurement (inverse of thread-measure-wire): value-pin.
//
// computeThreadPitchDiaFromWires inverts the three-wire method for a 60-degree thread:
//   E = M - 3W + 0.86603 P   (best wire W = 0.57735 P by default)
// Only the generic sweeps drove it. The inverse formula is authored here, and the round-trip
// against computeThreadMeasureWire confirms the pairing, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThreadPitchDiaFromWires, computeThreadMeasureWire } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const BEST = 1 / (2 * Math.cos(Math.PI / 6));
const K = Math.cos(Math.PI / 6);

test("1/2-13, best wire, M measured -> E = M - 3W + 0.86603 P", () => {
  const P = 1 / 13, W = BEST * P, M = 0.5166173387526491; // the forward tile's M at E = 0.45
  const r = computeThreadPitchDiaFromWires({ thread_standard: "inch", tpi: 13, measurement_over_wires_in: M });
  assert.ok(near(r.pitch_diameter_in, M - 3 * W + K * P), "E = M - 3W + 0.86603 P");
  assert.ok(near(r.pitch_diameter_in, 0.45, 1e-5), "recovers the 0.45 in pitch diameter");
});

test("Round-trip: forward M then inverse E returns the pitch diameter exactly", () => {
  const fwd = computeThreadMeasureWire({ thread_standard: "inch", tpi: 13, pitch_diameter_in: 0.45 });
  const inv = computeThreadPitchDiaFromWires({ thread_standard: "inch", tpi: 13, measurement_over_wires_in: fwd.measurement_over_wires_in });
  assert.ok(near(inv.pitch_diameter_in, 0.45), "inverse of the forward measurement = 0.45 in E");
  assert.ok(near(inv.best_wire_in, fwd.best_wire_in), "same best wire both directions");
});

test("Metric round-trip through pitch_mm", () => {
  const E0 = 10.863 / 25.4;
  const fwd = computeThreadMeasureWire({ thread_standard: "metric", pitch_mm: 1.75, pitch_diameter_in: E0 });
  const inv = computeThreadPitchDiaFromWires({ thread_standard: "metric", pitch_mm: 1.75, measurement_over_wires_in: fwd.measurement_over_wires_in });
  assert.ok(near(inv.pitch_diameter_in, E0), "metric inverse recovers E");
});

test("Guards: bad standard, non-positive M, and an E driven non-positive are refused", () => {
  assert.ok(computeThreadPitchDiaFromWires({ thread_standard: "pipe", tpi: 13, measurement_over_wires_in: 0.5 }).error, "bad standard refused");
  assert.ok(computeThreadPitchDiaFromWires({ thread_standard: "inch", tpi: 13, measurement_over_wires_in: 0 }).error, "zero M refused");
  assert.ok(computeThreadPitchDiaFromWires({ thread_standard: "inch", tpi: 13, measurement_over_wires_in: 0.001 }).error, "tiny M -> non-positive E refused");
});
