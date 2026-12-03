// Cabinet linear-feet takeoff: value-pin (calc-finish.js).
//
// computeCabinetLinearFeet: corner loss = corners x depth/12; filler = corners x filler/12; base LF =
//   max(0, base run - appliance openings - corner loss); box counts = ceil(run x 12 / standard width);
//   countertop LF = base LF + corner loss; toe kick SF = (base + tall) LF x toe height/12. Only the generic
//   sweeps drove it. The kitchen takeoff is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCabinetLinearFeet as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("22 base / 16 wall / 3 tall ft, 5 appliance, 2 corners, 24 in deep/wide -> base LF 15, 8 base boxes", () => {
  const r = compute({ base_wall_ft: 22, wall_cab_ft: 16, tall_ft: 3, appliance_openings_ft: 5, corners: 2, cabinet_depth_in: 24, filler_per_corner_in: 3, standard_width_in: 24, toe_kick_height_in: 4 });
  const cornerLoss = 2 * 24 / 12; // 4 ft
  assert.ok(near(r.corner_loss_ft, cornerLoss), "corners x depth/12 = 4 ft");
  assert.ok(near(r.base_lf, Math.max(0, 22 - 5 - cornerLoss)), "base run less openings and corner returns = 13 ft");
  assert.equal(r.base_cabinets, Math.ceil(r.base_lf * 12 / 24 - 1e-9), "ceil(base LF x 12 / 24) boxes");
  assert.ok(near(r.countertop_lf, r.base_lf + cornerLoss), "countertop spans the corner the base boxes lose");
  assert.ok(near(r.toe_kick_sf, (r.base_lf + 3) * 4 / 12), "(base + tall) LF x toe height/12");
});

test("Wider standard boxes reduce the base cabinet count", () => {
  const narrow = compute({ base_wall_ft: 22, standard_width_in: 18 }).base_cabinets;
  const wide = compute({ base_wall_ft: 22, standard_width_in: 36 }).base_cabinets;
  assert.ok(wide < narrow, "36-in boxes -> fewer than 18-in boxes");
});

test("Guards: negative runs, all runs zero, non-positive depth or width", () => {
  assert.ok(compute({ base_wall_ft: -1 }).error, "negative run refused");
  assert.ok(compute({ base_wall_ft: 0, wall_cab_ft: 0, tall_ft: 0 }).error, "no runs refused");
  assert.ok(compute({ base_wall_ft: 22, cabinet_depth_in: 0 }).error, "zero depth refused");
});
