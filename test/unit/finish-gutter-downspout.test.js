// Gutter and downspout sizing: value-pin (calc-finish.js).
//
// computeGutterDownspout: adjusted area = roof area x pitch factor x (rainfall / 5); total downspout
//   cross-section = adjusted area / 100 sq in; downspouts = ceil(total / per-downspout area). Gutter size
//   is set by roof area x pitch x rainfall against the 5,520 / 7,960 sq ft capacities. Only the generic
//   sweeps drove it. The sizing is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGutterDownspout as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1200 sqft roof, 1.10 pitch, 5 in/hr, 12 sqin downspouts -> 1320 adj, 13.2 sqin, 2 downspouts, 6 in gutter", () => {
  const r = compute({ roof_area_sqft: 1200, pitch_factor: "1.10", rainfall_in_hr: 5, downspout_sqin: 12 });
  assert.ok(near(r.adjusted_area, 1200 * 1.1 * (5 / 5)), "area x pitch x rainfall/5 = 1320");
  assert.ok(near(r.downspout_total_sqin, 1320 / 100), "1 sq in per 100 sq ft adjusted = 13.2");
  assert.equal(r.downspouts, Math.ceil(13.2 / 12 - 1e-9), "2 downspouts");
  assert.ok(near(r.gutter_design_area, 1200 * 1.1 * 5), "design area 6600 sq ft -> over the 5520 so 6 in");
  assert.ok(/6 in K-style/.test(r.gutter_size), "6600 design area calls a 6 in gutter");
});

test("A steeper pitch factor raises the design area and downspout count", () => {
  const flat = compute({ roof_area_sqft: 1200, pitch_factor: "1.00", rainfall_in_hr: 5 }).downspout_total_sqin;
  const steep = compute({ roof_area_sqft: 1200, pitch_factor: "1.30", rainfall_in_hr: 5 }).downspout_total_sqin;
  assert.ok(steep > flat, "steeper roof catches more wind-driven rain");
});

test("Guards: non-positive roof area, bad pitch factor, non-positive rainfall/downspout", () => {
  assert.ok(compute({ roof_area_sqft: 0, pitch_factor: "1.00", rainfall_in_hr: 5 }).error, "zero area refused");
  assert.ok(compute({ roof_area_sqft: 1200, pitch_factor: "0", rainfall_in_hr: 5 }).error, "zero pitch factor refused");
  assert.ok(compute({ roof_area_sqft: 1200, pitch_factor: "1.00", rainfall_in_hr: 0 }).error, "zero rainfall refused");
});
