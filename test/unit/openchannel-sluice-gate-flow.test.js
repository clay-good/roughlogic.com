import test from "node:test";
import assert from "node:assert/strict";
import { computeSluiceGateFlow as compute } from "../../calc-openchannel.js";

// Expected values authored from the USBR free-flow sluice-gate rating:
// Q = Cd * b * a * sqrt(2 g y1), with gate opening a, width b, upstream depth y1
// (from the floor), and g = 32.2 ft/s^2. The discharge coefficient from the vena
// contracta is Cd = Cc / sqrt(1 + Cc a / y1), with Cc ~ 0.61 for a sharp-edged
// vertical gate, giving Cd typically 0.55-0.60.
const GPM_PER_CFS = 60 * 1728 / 231;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 1 ft opening, 5 ft wide, under 6 ft of head passes about 57 cfs", () => {
  const a = 1, b = 5, y1 = 6, Cc = 0.61, g = 32.2;
  const Cd = Cc / Math.sqrt(1 + Cc * a / y1);
  const r = compute({ gate_opening_ft: 1, gate_width_ft: 5, upstream_depth_ft: 6 });
  assert.ok(near(r.discharge_coeff, Cd)); // 0.5812
  assert.ok(r.discharge_coeff > 0.55 && r.discharge_coeff < 0.60);
  assert.ok(near(r.flow_cfs, Cd * b * a * Math.sqrt(2 * g * y1))); // 57.12 cfs
  assert.ok(Math.abs(r.flow_cfs - 57) < 1);
  assert.ok(near(r.flow_gpm, r.flow_cfs * GPM_PER_CFS));
  assert.ok(near(r.flow_mgd, r.flow_gpm * 1440 / 1e6));
});
