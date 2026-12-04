// Horizontal lifeline tension: value-pin (calc-safety.js).
//
// computeLifelineTension: a horizontal lifeline turns a vertical arrest force into axial cable tension, and the
//   flatter the line the larger the tension. T = W x sqrt((L/2)^2 + s^2) / (2 s); horizontal pull = W x (L/2) /
//   (2 s). OSHA 1926.502(d): engineered anchorage demand = T x safety factor (>= 2); the prescriptive path wants
//   5,000 lb per worker; the larger governs. Expected values authored from the geometry and the rule, not read
//   from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLifelineTension as compute } from "../../calc-safety.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1,800 lb arrest, 30 ft span, 1 ft sag: a near-flat line multiplies the force", () => {
  const r = compute({ span_ft: 30, sag_ft: 1, arrest_force_lb: 1800, workers: 1, safety_factor: 2 });
  const half = 15, slant = Math.sqrt(half * half + 1);
  assert.ok(near(r.slant_ft, slant), "half-span slant length");
  assert.ok(near(r.cable_tension_lb, 1800 * slant / (2 * 1)), "~13,530 lb in the cable");
  assert.ok(near(r.horizontal_pull_lb, 1800 * 15 / (2 * 1)), "13,500 lb horizontal at each anchor");
  assert.ok(near(r.tension_multiple, (1800 * slant / 2) / 1800), "~7.5x the arrest force");
  assert.ok(near(r.angle_deg, Math.atan2(1, 15) * 180 / Math.PI), "3.81 deg off horizontal");
  assert.ok(near(r.anchorage_demand_lb, (1800 * slant / 2) * 2), "T x safety factor 2");
  assert.ok(near(r.prescriptive_anchorage_lb, 5000 * 1), "5,000 lb per worker");
  assert.equal(r.engineered_governs, true, "the geometry demands more than 5,000 lb");
});

test("doubling the sag roughly halves the cable tension", () => {
  const r1 = compute({ span_ft: 30, sag_ft: 1, arrest_force_lb: 1800 });
  const r2 = compute({ span_ft: 30, sag_ft: 2, arrest_force_lb: 1800 });
  assert.ok(r2.cable_tension_lb < r1.cable_tension_lb, "more sag, less tension");
  assert.ok(near(r1.tension_at_double_sag_lb, r2.cable_tension_lb, 1e-6), "the predicted double-sag tension matches");
});

test("an arrest force over 1,800 lb fails on the harness limit", () => {
  const r = compute({ span_ft: 30, sag_ft: 2, arrest_force_lb: 2000 });
  assert.equal(r.arrest_over_harness, true, "1926.502(d)(16)(ii) caps harness arrest at 1,800 lb");
});
