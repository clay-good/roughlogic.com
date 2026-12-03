// Annulus (ring) area: value-pin (calc-shop.js).
//
// computeAnnulusArea is the plane-geometry identity ring = (pi/4)(D^2 - d^2) = outer
// circle - bore, with wall thickness (D - d)/2. Only the generic sweeps drove it. The
// circle areas and the wall are authored here from geometry, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAnnulusArea } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Ring area = (pi/4)(D^2 - d^2) = outer - bore", () => {
  const r = computeAnnulusArea({ outer_diameter: 6.625, inner_diameter: 6.065 });
  assert.ok(near(r.outer_area, Math.PI / 4 * 6.625 ** 2), "outer = (pi/4) D^2");
  assert.ok(near(r.bore_area, Math.PI / 4 * 6.065 ** 2), "bore = (pi/4) d^2");
  assert.ok(near(r.ring_area, Math.PI / 4 * (6.625 ** 2 - 6.065 ** 2)), "ring = outer - bore = 5.581");
  assert.ok(near(r.ring_area, 5.581353508367622));
  assert.ok(near(r.ring_area, r.outer_area - r.bore_area), "ring is exactly outer - bore");
});

test("Wall thickness = (D - d)/2", () => {
  const r = computeAnnulusArea({ outer_diameter: 6.625, inner_diameter: 6.065 });
  assert.ok(near(r.wall_thickness, (6.625 - 6.065) / 2), "(6.625 - 6.065)/2 = 0.280 in");
  assert.ok(near(r.wall_thickness, 0.28));
});

test("A zero bore gives a full circle", () => {
  const r = computeAnnulusArea({ outer_diameter: 4, inner_diameter: 0 });
  assert.ok(near(r.ring_area, Math.PI / 4 * 16), "d=0 -> pi/4 x 16 = full circle");
  assert.ok(near(r.bore_area, 0), "no bore");
});

test("Guards: non-positive outer and bore >= outer are refused", () => {
  assert.ok(computeAnnulusArea({ outer_diameter: 0 }).error, "zero outer refused");
  assert.ok(computeAnnulusArea({ outer_diameter: 6, inner_diameter: 6 }).error, "bore = outer refused");
  assert.ok(computeAnnulusArea({ outer_diameter: 6, inner_diameter: -1 }).error, "negative bore refused");
});
