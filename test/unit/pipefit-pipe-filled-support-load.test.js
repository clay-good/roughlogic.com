// Filled-pipe support load (MSS SP-58): value-pin (calc-pipefit.js).
//
// computePipeFilledSupportLoad: per-foot weight = (metal + contained fluid + insulation) cross-section *
//   density; per-hanger load = weight/ft * spacing. Only the generic sweeps drove it. Values authored from
//   the cross-section * density relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePipeFilledSupportLoad as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4.5 OD, 0.237 wall steel, water, 14 ft spacing", () => {
  const r = compute({ od_in: 4.5, wall_in: 0.237, pipe_density: 490, fluid_density: 62.4, insul_thk_in: 0, spacing_ft: 14 });
  const id = 4.5 - 2 * 0.237;
  const empty = (Math.PI / 4) * (4.5 * 4.5 - id * id) / 144 * 490;
  const fluid = (Math.PI / 4) * (id * id) / 144 * 62.4;
  assert.ok(near(r.id_in, id), "bore 4.026 in");
  assert.ok(near(r.empty_lbft, empty), "metal 10.8 lb/ft");
  assert.ok(near(r.fluid_lbft, fluid), "water 5.52 lb/ft");
  assert.ok(near(r.filled_lbft, empty + fluid), "filled 16.3 lb/ft");
  assert.ok(near(r.per_hanger_lb, (empty + fluid) * 14), "228 lb per hanger");
});

test("Insulation adds an annular ring of its own density", () => {
  const r = compute({ od_in: 4.5, wall_in: 0.237, pipe_density: 490, fluid_density: 62.4, insul_thk_in: 2, insul_density: 6, spacing_ft: 14 });
  const insul = (Math.PI / 4) * (Math.pow(4.5 + 2 * 2, 2) - 4.5 * 4.5) / 144 * 6;
  assert.ok(near(r.insul_lbft, insul), "insulation ring");
});

test("Guards: non-positive OD, spacing", () => {
  assert.ok(compute({ od_in: 0, wall_in: 0.237, spacing_ft: 14 }).error, "zero OD");
  assert.ok(compute({ od_in: 4.5, wall_in: 0.237, spacing_ft: 0 }).error, "zero spacing");
});
