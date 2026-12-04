// Refrigerant line size for a target velocity: value-pin (calc-velocity.js).
//
// computeRefrigerantLineSize: volumetric flow = mass flow x specific volume; area = flow / velocity / 60;
//   line ID = 12 sqrt(4 area / pi). The largest ID that still meets the oil-return velocity. Authored
//   from continuity, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRefrigerantLineSize as compute } from "../../calc-velocity.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 lb/hr at 0.5 ft^3/lb, 1500 fpm target", () => {
  const r = compute({ mass_flow_lb_hr: 1000, specific_volume_ft3_lb: 0.5, target_velocity_fpm: 1500 });
  assert.ok(near(r.q_ft3_hr, 500), "1000 * 0.5");
  assert.ok(near(r.area_ft2, 500 / 1500 / 60), "flow / velocity / 60");
  assert.ok(near(r.line_id_in, 12 * Math.sqrt(500 / 1500 / 60 * 4 / Math.PI)), "~1.009 in");
  assert.ok(near(r.target_velocity_fpm, 1500));
});

test("a higher target velocity calls for a smaller line", () => {
  const slow = compute({ mass_flow_lb_hr: 1000, specific_volume_ft3_lb: 0.5, target_velocity_fpm: 700 });
  const fast = compute({ mass_flow_lb_hr: 1000, specific_volume_ft3_lb: 0.5, target_velocity_fpm: 1500 });
  assert.ok(fast.line_id_in < slow.line_id_in, "oil-return velocity sets the max ID");
});
