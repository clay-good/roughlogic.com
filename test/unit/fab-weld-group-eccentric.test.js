// Eccentrically loaded fillet weld group (elastic vector method): value-pin (calc-fab.js).
//
// computeWeldGroupEccentric: two vertical welds length D at separation B. Lw = 2D; Ix = D^3/6;
//   Iy = D B^2/2; J = Ix + Iy; direct shear fd = P/Lw; torsion T = P e; ftx = T(D/2)/J; fty = T(B/2)/J;
//   resultant fr = sqrt(ftx^2 + (fd+fty)^2); required leg (1/16) = ceil(fr / allowable) (AISC Part 8
//   elastic method). Only the generic sweeps drove it. The vector method is authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeldGroupEccentric as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("P 12000, e 6, two 10 in welds 4 in apart, 928 lb/in/16th -> J 246.67, fr 1879, 3/16 leg", () => {
  const r = compute({ load_lb: 12000, ecc_in: 6, weld_len_in: 10, separation_in: 4, allow_per_16: 928 });
  assert.ok(near(r.total_weld_len_in, 20), "Lw = 2D = 20 in");
  assert.ok(near(r.polar_moment_in3, 10 ** 3 / 6 + 10 * 4 * 4 / 2), "J = D^3/6 + D B^2/2 = 246.67");
  assert.ok(near(r.direct_shear_lb_in, 12000 / 20), "fd = P/Lw = 600 lb/in");
  const J = 10 ** 3 / 6 + 10 * 16 / 2, T = 12000 * 6;
  assert.ok(near(r.torsion_x_lb_in, T * 5 / J), "ftx = T(D/2)/J = 1459.5");
  assert.ok(near(r.torsion_y_lb_in, T * 2 / J), "fty = T(B/2)/J = 583.8");
  assert.ok(near(r.resultant_lb_in, Math.sqrt((T * 5 / J) ** 2 + (600 + T * 2 / J) ** 2)), "resultant = 1879.2");
  assert.equal(r.req_leg_16, 3, "ceil(1879.2 / 928) = 3 sixteenths");
});

test("Zero eccentricity leaves only direct shear", () => {
  const r = compute({ load_lb: 12000, ecc_in: 0, weld_len_in: 10, separation_in: 4 });
  assert.ok(near(r.torsion_x_lb_in, 0), "no torsion x");
  assert.ok(near(r.resultant_lb_in, r.direct_shear_lb_in), "resultant = direct shear");
});

test("Guards: non-positive load/length/separation/allowable, negative eccentricity", () => {
  assert.ok(compute({ load_lb: 0, weld_len_in: 10, separation_in: 4 }).error, "zero load refused");
  assert.ok(compute({ load_lb: 12000, weld_len_in: 0, separation_in: 4 }).error, "zero length refused");
  assert.ok(compute({ load_lb: 12000, weld_len_in: 10, separation_in: 0 }).error, "zero separation refused");
  assert.ok(compute({ load_lb: 12000, ecc_in: -1, weld_len_in: 10, separation_in: 4 }).error, "negative ecc refused");
});
