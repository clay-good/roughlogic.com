// Three-wire thread measurement over wires: value-pin (calc-shop.js).
//
// computeThreadMeasureWire is first-principles 60-degree thread geometry:
//   best wire W = P / (2 cos30) = 0.57735 P   (usable 0.505P .. 1.010P)
//   measurement over 3 wires M = E + 3W - 0.86603 P   (0.86603 = cos30 = sqrt3/2)
// with E the pitch diameter and P = 1/TPI (inch) or pitch_mm/25.4 (metric). Only the
// generic sweeps drove it. The 0.57735 and 0.86603 constants are authored here, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThreadMeasureWire } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const BEST = 1 / (2 * Math.cos(Math.PI / 6));   // 0.57735
const K = Math.cos(Math.PI / 6);                // 0.86603

test("1/2-13 UNC, E=0.45, best wire -> M = E + 3W - 0.86603 P", () => {
  const r = computeThreadMeasureWire({ thread_standard: "inch", tpi: 13, pitch_diameter_in: 0.45 });
  const P = 1 / 13;
  assert.ok(near(r.pitch_in, P), "P = 1 / TPI");
  assert.ok(near(r.best_wire_in, BEST * P), "best wire = 0.57735 P");
  assert.ok(near(r.best_wire_in, 0.04441155916843275));
  assert.ok(near(r.measurement_over_wires_in, 0.45 + 3 * (BEST * P) - K * P), "M = E + 3W - 0.86603 P");
  assert.ok(near(r.measurement_over_wires_in, 0.5166173387526491));
  assert.ok(near(r.measurement_over_wires_mm, r.measurement_over_wires_in * 25.4), "mm = in x 25.4");
  assert.equal(r.wire_out_of_range, false, "best wire is within 0.505P..1.010P");
});

test("The usable wire band is 0.505P to 1.010P", () => {
  const r = computeThreadMeasureWire({ thread_standard: "inch", tpi: 13, pitch_diameter_in: 0.45 });
  const P = 1 / 13;
  assert.ok(near(r.wire_min_in, 0.505182 * P), "min = 0.505182 P");
  assert.ok(near(r.wire_max_in, 1.010362 * P), "max = 1.010362 P");
  // A wire far too small is flagged out of range.
  const tiny = computeThreadMeasureWire({ thread_standard: "inch", tpi: 13, pitch_diameter_in: 0.45, wire_dia_in: 0.01 });
  assert.equal(tiny.wire_out_of_range, true, "a 0.01 in wire bottoms in the root");
});

test("Metric uses P = pitch_mm / 25.4", () => {
  // M12x1.75, E = 10.863 mm = 0.42768 in. P = 1.75/25.4.
  const r = computeThreadMeasureWire({ thread_standard: "metric", pitch_mm: 1.75, pitch_diameter_in: 10.863 / 25.4 });
  assert.ok(near(r.pitch_in, 1.75 / 25.4), "P from metric pitch");
  assert.ok(near(r.best_wire_in, BEST * (1.75 / 25.4)), "best wire from metric P");
});

test("Guards: bad standard, non-positive pitch/E are refused", () => {
  assert.ok(computeThreadMeasureWire({ thread_standard: "pipe", tpi: 13, pitch_diameter_in: 0.45 }).error, "bad standard refused");
  assert.ok(computeThreadMeasureWire({ thread_standard: "inch", tpi: 0, pitch_diameter_in: 0.45 }).error, "zero TPI refused");
  assert.ok(computeThreadMeasureWire({ thread_standard: "inch", tpi: 13, pitch_diameter_in: 0 }).error, "zero E refused");
});
