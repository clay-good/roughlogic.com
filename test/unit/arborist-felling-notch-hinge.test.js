// Felling notch and hinge dimensions: value-pin (calc-arborist.js).
//
// computeFellingNotchHinge: notch depth = diameter x notch%/100 (20-25% practice); hinge thickness = 10% of
//   diameter; hinge width = min(80% of diameter, 2 x sqrt(notch depth x (diameter - notch depth))) -- the
//   chord of the felling-cut circle at the notch depth. Only the generic sweeps drove it. The geometry is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFellingNotchHinge as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in trunk, 22% notch, 70 deg open face -> 5.28 notch, 2.4 hinge thick, 19.2 hinge width", () => {
  const r = compute({ cut_dia_in: 24, notch_pct: 22, open_face: 70 });
  assert.ok(near(r.notch_depth_in, 24 * 22 / 100), "diameter x notch%/100 = 5.28 in");
  assert.ok(near(r.hinge_thick_in, 24 * 0.10), "10% of diameter = 2.4 in");
  const chord = 2 * Math.sqrt(5.28 * (24 - 5.28));
  assert.ok(near(r.hinge_width_in, Math.min(24 * 0.80, chord)), "min(80% dia, chord) = 19.2 in");
  assert.equal(r.open_face_deg, 70, "open-face angle echoed");
});

test("Hinge thickness is always 10% of the cut diameter", () => {
  const r = compute({ cut_dia_in: 30, notch_pct: 22 });
  assert.ok(near(r.hinge_thick_in, 3.0), "30 in -> 3.0 in hinge");
});

test("Guards: non-positive diameter, notch out of range or over half, bad open face", () => {
  assert.ok(compute({ cut_dia_in: 0, notch_pct: 22 }).error, "zero diameter refused");
  assert.ok(compute({ cut_dia_in: 24, notch_pct: 60 }).error, "notch over half refused");
  assert.ok(compute({ cut_dia_in: 24, notch_pct: 22, open_face: 200 }).error, "open face >= 180 refused");
});
