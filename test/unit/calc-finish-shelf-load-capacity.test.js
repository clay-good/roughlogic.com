// spec-v2031 shelf-load-capacity, authored from the beam formulas, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeShelfLoadCapacity } from "../../calc-finish.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ": " + a + " vs " + b);

test("shelf-load-capacity: a 36 in 1x12 pine shelf is limited by sag", () => {
  // I = 11.25 x 0.75^3 / 12 = 0.395508 in^4; S = 11.25 x 0.75^2 / 6 = 1.054688 in^3.
  // Allowed sag 0.02 x 36 / 12 = 0.06 in. W = 0.06 x 384 x 1.4e6 x 0.395508 / (5 x 36^3 x 1.5) = 36.458 lb.
  // Bending W = 8 x 875 x 1.054688 / 36 = 205.078 lb, so sag governs.
  const r = computeShelfLoadCapacity({});
  near(r.I_in4, 0.395508, 1e-5, "I");
  near(r.S_in3, 1.054688, 1e-5, "S");
  near(r.sag_load_lb, 36.458, 0.001, "sag load");
  near(r.bending_load_lb, 205.078, 0.001, "bending load");
  near(r.max_load_lb, 36.458, 0.001, "capacity");
  assert.equal(r.governs, "sag");
  near(r.sag_at_max_in, 0.06, 1e-9, "sag at capacity");
  near(r.load_per_ft_lb, 12.153, 0.001, "per ft");
});

test("shelf-load-capacity: a 2x6 on edge over 10 ft, and a short thick board limited by bending", () => {
  // I = 1.5 x 5.5^3 / 12 = 20.7969; allowed 0.2 in; W = 0.2 x 384 x 1.4e6 x 20.7969 / (5 x 120^3 x 1.5) = 172.54 lb.
  near(computeShelfLoadCapacity({ span_in: 120, width_in: 1.5, thickness_in: 5.5 }).max_load_lb, 172.54, 0.01, "2x6");
  // A 12 in span of 2x6 on edge with a loose 0.1 in/ft sag limit: bending governs.
  const r = computeShelfLoadCapacity({ span_in: 12, width_in: 1.5, thickness_in: 5.5, sag_limit_in_per_ft: 0.1 });
  // Bending W = 8 x 875 x 7.5625 / 12 = 4,411.46 lb.
  assert.equal(r.governs, "bending");
  near(r.max_load_lb, 4411.46, 0.01, "bending capacity");
});

test("shelf-load-capacity: doubling the creep factor halves the sag-limited load", () => {
  const a = computeShelfLoadCapacity({ creep_factor: 1 }).sag_load_lb;
  const b = computeShelfLoadCapacity({ creep_factor: 2 }).sag_load_lb;
  near(a / b, 2, 1e-9, "ratio");
});
