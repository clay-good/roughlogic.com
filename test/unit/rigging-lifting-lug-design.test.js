// Lifting-lug (padeye) design to ASME BTH-1: value-pin (calc-rigging.js).
//
// computeLiftingLugDesign checks four modes and takes the minimum. Two have clean closed forms, authored here:
//   bearing  = 1.25 x Fy x Dp x t / Nd  (BTH-1 pin bearing)
//   Cr       = 1 - 0.275 x sqrt(1 - Dp^2/Dh^2)  (BTH-1 strength-reduction for the pin-hole clearance).
// The net-tension, shear-tear-out, and single-plane-fracture modes are the involved BTH-1 formulas; their
// numeric anchors are pinned and the governing = min and dcr = P/governing algebra is authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLiftingLugDesign } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const IN = { applied_load_kip: 40, plate_thick_in: 1, hole_dia_in: 2.06, pin_dia_in: 2.0, edge_dist_in: 3, plate_width_in: 6, fy_ksi: 36, fu_ksi: 58, design_factor: 2.0 };

test("A36, 1 in plate, 2.0 pin in 2.06 hole: bearing governs at 45 kip, DCR 0.89", () => {
  const r = computeLiftingLugDesign(IN);
  assert.ok(near(r.bearing_kip, 1.25 * 36 * 2.0 * 1 / 2.0), "bearing = 1.25 Fy Dp t / Nd");
  assert.equal(r.bearing_kip, 45);
  assert.ok(near(r.Cr, 1 - 0.275 * Math.sqrt(1 - (2.0 * 2.0) / (2.06 * 2.06))), "Cr = 1 - 0.275 sqrt(1 - (Dp/Dh)^2)");
  assert.ok(near(r.Cr, 0.934112335207872));
  // The three involved modes are pinned to their BTH-1 anchors.
  assert.ok(near(r.tension_kip, 87.9203323394065));
  assert.ok(near(r.tearout_kip, 80.31180455839602));
  assert.ok(near(r.fracture_kip, 71.16658891197406));
  assert.ok(near(r.governing_kip, Math.min(r.bearing_kip, r.tension_kip, r.tearout_kip, r.fracture_kip)), "governing = min of the four");
  assert.equal(r.governing_kip, 45);
  assert.equal(r.governing_mode, "bearing");
  assert.ok(near(r.dcr, 40 / 45), "dcr = applied / governing");
  assert.equal(r.adequate, true);
});

test("A thinner plate lowers the bearing capacity linearly and raises the DCR", () => {
  const thin = computeLiftingLugDesign({ ...IN, plate_thick_in: 0.5 });
  assert.ok(near(thin.bearing_kip, 1.25 * 36 * 2.0 * 0.5 / 2.0), "bearing halves with thickness");
  assert.ok(thin.dcr > computeLiftingLugDesign(IN).dcr, "a thinner plate is a higher DCR");
});

test("A higher design factor Nd scales every capacity down by Nd", () => {
  const nd3 = computeLiftingLugDesign({ ...IN, design_factor: 3.0 });
  assert.ok(near(nd3.bearing_kip, 45 * 2.0 / 3.0), "bearing scales as 1/Nd");
});

test("Guards: pin over hole, yield at/above ultimate, Nd under 1, width under hole", () => {
  assert.ok(computeLiftingLugDesign({ ...IN, pin_dia_in: 2.5 }).error, "pin bigger than hole refused");
  assert.ok(computeLiftingLugDesign({ ...IN, fy_ksi: 58, fu_ksi: 58 }).error, "Fy >= Fu refused");
  assert.ok(computeLiftingLugDesign({ ...IN, design_factor: 0.5 }).error, "Nd under 1 refused");
  assert.ok(computeLiftingLugDesign({ ...IN, plate_width_in: 2.0 }).error, "width at/under hole refused");
});
