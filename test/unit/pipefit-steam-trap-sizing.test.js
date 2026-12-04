// Steam trap sizing: value-pin (calc-pipefit.js).
//
// computeSteamTrapSizing: condensate load = heat duty / latent heat; required trap capacity = load *
//   safety factor. Only the generic sweeps drove it. Values authored from the steam-thermodynamics
//   relation and the safety-factor practice, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteamTrapSizing as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400,000 Btu/hr, hfg 945, 2x safety factor", () => {
  const r = compute({ heat_duty_btuhr: 400000, hfg_btulb: 945, safety_factor: 2 });
  assert.ok(near(r.condensate_lbhr, 400000 / 945), "load 423 lb/hr");
  assert.ok(near(r.req_capacity_lbhr, (400000 / 945) * 2), "847 lb/hr with 2x factor");
});

test("Guards: non-positive duty, safety factor below 1", () => {
  assert.ok(compute({ heat_duty_btuhr: 0, hfg_btulb: 945, safety_factor: 2 }).error, "zero duty");
  assert.ok(compute({ heat_duty_btuhr: 400000, hfg_btulb: 945, safety_factor: 0.5 }).error, "factor < 1");
});
