// Transformer voltage regulation: value-pin (calc-electricalanalysis.js).
//
// computeTransformerVoltageRegulation: VR% = load(%R cos + %X sin) + load^2 (%X cos - %R sin)^2/200,
//   sin negative for a leading PF. Only the generic sweeps drove it. Values authored from the IEEE C57
//   regulation relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTransformerVoltageRegulation as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("%R 1.2, %X 5.0, 0.85 lagging PF, full load", () => {
  const r = compute({ percent_r: 1.2, percent_x: 5.0, power_factor: 0.85, leading: false, load_fraction: 1.0 });
  const cos = 0.85, sin = Math.sqrt(1 - 0.85 * 0.85);
  const main = 1.0 * (1.2 * cos + 5.0 * sin);
  const quad = 1.0 * 1.0 * Math.pow(5.0 * cos - 1.2 * sin, 2) / 200;
  assert.ok(near(r.cos, cos));
  assert.ok(near(r.sin, sin), "sin positive for lagging");
  assert.ok(near(r.main_term, main), "main term 3.65%");
  assert.ok(near(r.quad_term, quad), "quadrature 0.065%");
  assert.ok(near(r.vr_percent, main + quad), "VR 3.72%");
});

test("A leading power factor flips the sign of sin and can lower VR", () => {
  const lag = compute({ percent_r: 1.2, percent_x: 5.0, power_factor: 0.85, leading: false, load_fraction: 1.0 });
  const lead = compute({ percent_r: 1.2, percent_x: 5.0, power_factor: 0.85, leading: true, load_fraction: 1.0 });
  assert.ok(near(lead.sin, -lag.sin), "leading PF negates sin");
  assert.ok(lead.main_term < lag.main_term, "leading reduces the drop");
});

test("Guards: negative %R, power factor out of range", () => {
  assert.ok(compute({ percent_r: -1, percent_x: 5, power_factor: 0.85 }).error, "negative %R");
  assert.ok(compute({ percent_r: 1.2, percent_x: 5, power_factor: 1.5 }).error, "PF > 1");
});
