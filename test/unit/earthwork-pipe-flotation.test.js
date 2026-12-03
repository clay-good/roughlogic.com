// Empty-pipe flotation in a flooded trench: value-pin (calc-earthwork.js).
//
// computePipeFlotation: buoyant uplift per foot = water unit weight x (pi/4) OD_ft^2 (the displaced
//   water); resisting = pipe weight + backfill weight; FS = resisting / uplift. Required backfill (FS
//   on whole uplift) = max(0, FS x uplift - pipe); WSSC convention (FS on backfill only) = max(0, FS x
//   (uplift - pipe)). Only the generic sweeps drove it. The displaced-water uplift and both FS
//   conventions are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePipeFlotation } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("48 in pipe, 200 plf pipe, 900 plf backfill, 62.4 pcf, target 1.5", () => {
  const r = computePipeFlotation({ pipe_od_in: 48, pipe_weight_plf: 200, backfill_weight_plf: 900, target_fs: 1.5, water_unit_wt_pcf: 62.4 });
  const uplift = 62.4 * (Math.PI / 4) * Math.pow(48 / 12, 2);
  assert.ok(near(r.uplift_plf, uplift), "uplift = gamma_w x (pi/4) OD^2");
  assert.equal(r.resisting_plf, 1100, "pipe + backfill");
  assert.ok(near(r.fs, 1100 / uplift), "FS = resisting / uplift");
  assert.ok(near(r.required_backfill_plf, Math.max(0, 1.5 * uplift - 200)), "FS on whole uplift");
  assert.ok(near(r.required_backfill_on_backfill_plf, Math.max(0, 1.5 * (uplift - 200))), "WSSC FS on backfill only");
  assert.equal(r.pass, r.fs >= 1.5);
});

test("Uplift grows with the SQUARE of the diameter; more backfill passes", () => {
  const small = computePipeFlotation({ pipe_od_in: 24, pipe_weight_plf: 200, backfill_weight_plf: 900 });
  const big = computePipeFlotation({ pipe_od_in: 48, pipe_weight_plf: 200, backfill_weight_plf: 900 });
  assert.ok(near(big.uplift_plf / small.uplift_plf, 4), "double the OD, four times the uplift");
  const heavy = computePipeFlotation({ pipe_od_in: 48, pipe_weight_plf: 200, backfill_weight_plf: 3000, target_fs: 1.5 });
  assert.equal(heavy.pass, true, "enough cover holds the empty pipe down");
});

test("Guards: non-positive OD or water weight, target FS under 1, negative weights", () => {
  assert.ok(computePipeFlotation({ pipe_od_in: 0 }).error, "zero OD refused");
  assert.ok(computePipeFlotation({ pipe_od_in: 48, water_unit_wt_pcf: 0 }).error, "zero water weight refused");
  assert.ok(computePipeFlotation({ pipe_od_in: 48, target_fs: 0.5 }).error, "target FS under 1 refused");
  assert.ok(computePipeFlotation({ pipe_od_in: 48, pipe_weight_plf: -1 }).error, "negative pipe weight refused");
});
