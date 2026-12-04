// Lumber weight from specific gravity: value-pin (calc-sawmill.js).
//
// computeLumberWeight: Wood Handbook (FPL-GTR-190) Ch. 4 relation density = G x 62.43 lb/ft^3 x (1 + MC/100),
//   G on the ovendry-mass basis. Dressed volume = t x w / 144 x L (ft^3); ovendry mass = G x 62.43 x volume, the
//   rest of the weight is water. Board feet are counted on the dressed arithmetic here. Expected values authored
//   from the published relation, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLumberWeight as compute } from "../../calc-sawmill.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("one dressed 2x10 (1.5 x 9.25 in) x 16 ft, G = 0.5 at 12% MC", () => {
  const r = compute({ pieces: 1, thickness_in: 1.5, width_in: 9.25, length_ft: 16, specific_gravity: 0.5, moisture_pct: 12 });
  assert.ok(near(r.density_pcf, 0.5 * 62.43 * 1.12), "G x 62.43 x (1 + MC/100) = 34.96 pcf");
  assert.ok(near(r.volume_ft3_each, 1.5 * 9.25 / 144 * 16), "dressed volume 1.5417 ft^3");
  assert.ok(near(r.weight_lb_each, (1.5 * 9.25 / 144 * 16) * (0.5 * 62.43 * 1.12)), "53.90 lb");
  assert.ok(near(r.ovendry_weight_lb_total, (1.5 * 9.25 / 144 * 16) * 0.5 * 62.43), "ovendry 48.12 lb");
  assert.ok(near(r.water_weight_lb_total, r.weight_lb_total - r.ovendry_weight_lb_total), "the rest is water");
  assert.ok(near(r.board_feet, 1.5 * 9.25 * 16 / 12), "18.5 bf on the dressed arithmetic");
});

test("piece count scales the totals, not the per-piece figures", () => {
  const r = compute({ pieces: 10, thickness_in: 1.5, width_in: 9.25, length_ft: 16, specific_gravity: 0.5, moisture_pct: 12 });
  assert.ok(near(r.weight_lb_total, 10 * r.weight_lb_each), "ten pieces x per-piece weight");
  assert.ok(near(r.board_feet, 10 * 18.5), "185 bf");
});
