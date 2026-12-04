import test from "node:test";
import assert from "node:assert/strict";
import { computeDuctStaticRegain as compute } from "../../calc-metalair.js";

// Expected values authored from the ASHRAE/SMACNA static-regain method. Velocity
// pressure for standard air is VP = (V/4005)^2 in inches of water. When a larger
// downstream duct slows the air, part of the lost velocity pressure converts back
// to static: static regain = R (VP_up - VP_down), with R a diffuser recovery
// factor (~0.75). When the air speeds up, static falls by the WHOLE rise in
// velocity pressure, with no recovery factor applied -- a static loss.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2000 -> 1500 fpm at R=0.75 regains about 0.082 in w.c.", () => {
  const r = compute({ upstream_velocity_fpm: 2000, downstream_velocity_fpm: 1500, recovery_factor: 0.75 });
  assert.ok(near(r.vp_upstream_inwc, Math.pow(2000 / 4005, 2))); // 0.2494
  assert.ok(near(r.vp_downstream_inwc, Math.pow(1500 / 4005, 2))); // 0.1403
  assert.ok(near(r.static_regain_inwc, 0.75 * (Math.pow(2000 / 4005, 2) - Math.pow(1500 / 4005, 2)))); // 0.0818
  assert.equal(r.is_loss, false);
});

test("a contraction (1500 -> 2000 fpm) is a full static loss with no recovery factor", () => {
  const r = compute({ upstream_velocity_fpm: 1500, downstream_velocity_fpm: 2000, recovery_factor: 0.75 });
  // The whole rise in velocity pressure is lost; R does not reduce it.
  assert.ok(near(r.static_regain_inwc, Math.pow(1500 / 4005, 2) - Math.pow(2000 / 4005, 2))); // -0.1091
  assert.ok(r.static_regain_inwc < 0);
  assert.equal(r.is_loss, true);
});
