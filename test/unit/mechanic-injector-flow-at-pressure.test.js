// Injector static flow at a different pressure (orifice sqrt law): value-pin (calc-mechanic.js).
//
// computeInjectorFlowAtPressure scales rated flow by the pressure differential:
//   returnless: effective dP = rail - manifold ; return: effective dP = rail (regulator tracks)
//   flow = rated x sqrt(effective_dP / rated_dP) ; lb/h = cc/min / 10.5
// Only the generic sweeps drove it. The sqrt-of-differential law and the returnless/return dP
// rule are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeInjectorFlowAtPressure } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("550 cc/min at 43.5 psi, returnless, 15 psi boost -> 28.5 psi dP, 445 cc/min (-19%)", () => {
  const r = computeInjectorFlowAtPressure({ rated_flow_ccmin: 550, rated_pressure_psi: 43.5, rail_pressure_psi: 43.5, manifold_pressure_psig: 15, system_type: "returnless" });
  assert.ok(near(r.effective_dp_psi, 43.5 - 15), "returnless dP = rail - manifold");
  assert.equal(r.effective_dp_psi, 28.5);
  assert.ok(near(r.flow_factor, Math.sqrt(28.5 / 43.5)), "factor = sqrt(dP_new / dP_rated)");
  assert.ok(near(r.flow_ccmin, 550 * Math.sqrt(28.5 / 43.5)), "flow scales with sqrt of the differential");
  assert.ok(near(r.flow_ccmin, 445.1849673702087));
  assert.ok(near(r.flow_lbh, r.flow_ccmin / 10.5), "lb/h = cc/min / 10.5");
  assert.ok(near(r.pct_change, -19.05727865996205), "boost cuts flow ~19% on a returnless system");
  assert.equal(r.loses_flow_under_boost, true);
});

test("A return system's manifold-referenced regulator holds the differential constant under boost", () => {
  const r = computeInjectorFlowAtPressure({ rated_flow_ccmin: 550, rated_pressure_psi: 43.5, rail_pressure_psi: 43.5, manifold_pressure_psig: 15, system_type: "return" });
  assert.ok(near(r.effective_dp_psi, 43.5), "return dP = rail, boost ignored");
  assert.ok(near(r.flow_ccmin, 550), "static flow unchanged under boost");
  assert.equal(r.loses_flow_under_boost, false);
});

test("Pressure is a weak lever: 4x the differential only doubles the flow", () => {
  const base = computeInjectorFlowAtPressure({ rated_flow_ccmin: 400, rated_pressure_psi: 43.5, rail_pressure_psi: 43.5, manifold_pressure_psig: 0, system_type: "returnless" });
  const quad = computeInjectorFlowAtPressure({ rated_flow_ccmin: 400, rated_pressure_psi: 43.5, rail_pressure_psi: 174, manifold_pressure_psig: 0, system_type: "returnless" });
  assert.ok(near(quad.flow_ccmin / base.flow_ccmin, 2), "4x dP (43.5->174) -> 2x flow (sqrt)");
});

test("Guards: boost consuming the whole rail, bad system type, and non-positive rated flow", () => {
  assert.ok(computeInjectorFlowAtPressure({ rated_flow_ccmin: 550, rated_pressure_psi: 43.5, rail_pressure_psi: 43.5, manifold_pressure_psig: 50, system_type: "returnless" }).error, "boost > rail -> no flow, refused");
  assert.ok(computeInjectorFlowAtPressure({ rated_flow_ccmin: 550, rated_pressure_psi: 43.5, rail_pressure_psi: 43.5, system_type: "bypass" }).error, "unknown system type refused");
  assert.ok(computeInjectorFlowAtPressure({ rated_flow_ccmin: 0, rated_pressure_psi: 43.5, rail_pressure_psi: 43.5 }).error, "zero rated flow refused");
});
