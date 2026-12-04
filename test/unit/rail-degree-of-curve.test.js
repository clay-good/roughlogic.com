import test from "node:test";
import assert from "node:assert/strict";
import { computeDegreeOfCurve as compute } from "../../calc-rail.js";

// Expected values authored from the two published railroad curve definitions.
// Arc definition: a D-degree curve turns D degrees over a 100 ft arc, so
// R = 18000/(pi*D) = 5729.58/D. Chord definition (railroad): R = 50/sin(D/2).
// Field rule: the middle ordinate of a 62 ft chord, in inches, is nearly D.
const DEG = 180 / Math.PI, RAD = Math.PI / 180;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 6-degree curve under both definitions and the 62 ft chord ordinate", () => {
  const D = 6;
  const Rarc = 18000 / Math.PI / D; // 954.93 ft
  const Rchord = 50 / Math.sin((D / 2) * RAD); // 955.37 ft
  const r = compute({ degree_of_curve: 6, radius_ft: 955, chord_length_ft: 62, central_angle_deg: 30, measured_ordinate_in: 6 });
  assert.ok(near(r.radius_arc_ft, Rarc));
  assert.ok(near(r.radius_chord_ft, Rchord));
  assert.ok(near(r.radius_difference_ft, Rchord - Rarc)); // ~0.44 ft, chord def larger
  // Middle ordinate of a 62 ft chord on the chord-def curve, in inches.
  const theta = 2 * Math.asin(62 / (2 * Rchord));
  assert.ok(near(r.middle_ordinate_in, Rchord * (1 - Math.cos(theta / 2)) * 12)); // ~6.04 in
  assert.ok(Math.abs(r.middle_ordinate_in - 6) < 0.1); // the 1-in-per-degree rule
});

test("the reverse conversions recover the degree from a 955 ft radius and a 6 in ordinate", () => {
  const r = compute({ degree_of_curve: 6, radius_ft: 955, chord_length_ft: 62, central_angle_deg: 30, measured_ordinate_in: 6 });
  assert.ok(near(r.degree_from_radius_arc, 18000 / Math.PI / 955)); // 5.9996 deg
  assert.ok(near(r.degree_from_radius_chord, 2 * Math.asin(50 / 955) * DEG)); // 6.0023 deg
  // 6 in ordinate -> m = 0.5 ft, R = 62^2/(8m) + m/2 = 961.25 ft.
  const rOrd = (62 * 62) / (8 * 0.5) + 0.5 / 2;
  assert.ok(near(r.degree_from_ordinate, 2 * Math.asin(50 / rOrd) * DEG)); // 5.963 deg
  // Curve length = 100 * total central angle / D = 100*30/6.
  assert.equal(r.curve_length_ft, 500);
});
