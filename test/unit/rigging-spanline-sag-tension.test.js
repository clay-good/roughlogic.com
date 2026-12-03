// Spanline (shallow-cable parabola) tension from sag: value-pin (calc-rigging.js).
//
// computeSpanlineSagTension: for a uniform load w over a span L sagging d, horizontal tension H = w L^2/(8 d)
//   (with a midspan point load P: H = (w L^2/8 + P L/4)/d); support vertical = w L/2 + P/2; support (anchor)
//   tension T = sqrt(H^2 + support_vertical^2) = H sqrt(1 + (4d/L)^2); developed length = L + 8 d^2/(3 L).
//   Only the generic sweeps drove it. The parabola relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpanlineSagTension } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 ft span, 10 lb/ft, 5 ft sag -> H 2500, support 2549.5, length 100.667 ft", () => {
  const r = computeSpanlineSagTension({ span_ft: 100, load_lb_per_ft: 10, sag_ft: 5 });
  assert.ok(near(r.horizontal_tension_lb, 10 * 100 * 100 / (8 * 5)), "H = w L^2 / (8 d)");
  assert.equal(r.horizontal_tension_lb, 2500);
  const supportVertical = 10 * 100 / 2;
  assert.ok(near(r.support_tension_lb, Math.sqrt(2500 * 2500 + supportVertical * supportVertical)), "T = sqrt(H^2 + (wL/2)^2)");
  assert.ok(near(r.support_tension_lb, 2549.5097567963926));
  assert.ok(near(r.slack_ft, 8 * 5 * 5 / (3 * 100)), "developed length adds 8 d^2 / (3 L)");
  assert.ok(near(r.cable_length_ft, 100 + 8 * 25 / 300));
  assert.ok(near(r.sag_ratio, 5 / 100));
  assert.equal(r.shallow, true, "0.05 is under the 0.1 shallow limit");
});

test("Tension is inverse in the sag: halve the sag, double the tension", () => {
  const d5 = computeSpanlineSagTension({ span_ft: 100, load_lb_per_ft: 10, sag_ft: 5 });
  const d2p5 = computeSpanlineSagTension({ span_ft: 100, load_lb_per_ft: 10, sag_ft: 2.5 });
  assert.ok(near(d2p5.horizontal_tension_lb, d5.horizontal_tension_lb * 2), "half the sag, twice H");
  assert.equal(d2p5.shallow, true);
  const deep = computeSpanlineSagTension({ span_ft: 100, load_lb_per_ft: 10, sag_ft: 15 });
  assert.equal(deep.shallow, false, "a 0.15 sag ratio drops the shallow flag");
});

test("A midspan point load adds by superposition", () => {
  const r = computeSpanlineSagTension({ span_ft: 100, load_lb_per_ft: 10, sag_ft: 5, point_load_lb: 400 });
  assert.ok(near(r.horizontal_tension_lb, (10 * 100 * 100 / 8 + 400 * 100 / 4) / 5), "H = (wL^2/8 + PL/4)/d");
});

test("Guards: non-positive span, sag, and a zero-load span", () => {
  assert.ok(computeSpanlineSagTension({ span_ft: 0, load_lb_per_ft: 10, sag_ft: 5 }).error, "zero span refused");
  assert.ok(computeSpanlineSagTension({ span_ft: 100, load_lb_per_ft: 10, sag_ft: 0 }).error, "zero sag (infinite-tension limit) refused");
  assert.ok(computeSpanlineSagTension({ span_ft: 100, load_lb_per_ft: 0, sag_ft: 5 }).error, "no load at all refused");
});
