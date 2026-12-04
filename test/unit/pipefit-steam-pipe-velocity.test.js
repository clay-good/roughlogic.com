// Steam main sizing by continuity: value-pin (calc-pipefit.js).
//
// computeSteamPipeVelocity: required area = (flow * specific volume) / (velocity * 60), then the smallest
//   Sch 40 nominal whose ID clears the required diameter. Only the generic sweeps drove it. Values authored
//   from the continuity relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteamPipeVelocity as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 lb/hr, 13.7 ft3/lb, 6000 ft/min ceiling", () => {
  const r = compute({ steam_flow_lbhr: 1000, spec_vol_ft3lb: 13.7, vel_ceiling_fpm: 6000 });
  const areaFt2 = (1000 * 13.7) / (6000 * 60);
  assert.ok(near(r.req_area_in2, areaFt2 * 144), "required area 5.48 in^2");
  assert.ok(near(r.req_dia_in, Math.sqrt(4 * areaFt2 / Math.PI) * 12), "required diameter 2.64 in");
  assert.ok(r.chosen_id_in >= r.req_dia_in, "chosen Sch 40 ID clears the required diameter");
});

test("Guards: non-positive flow, velocity", () => {
  assert.ok(compute({ steam_flow_lbhr: 0, spec_vol_ft3lb: 13.7, vel_ceiling_fpm: 6000 }).error, "zero flow");
  assert.ok(compute({ steam_flow_lbhr: 1000, spec_vol_ft3lb: 13.7, vel_ceiling_fpm: 0 }).error, "zero velocity");
});
