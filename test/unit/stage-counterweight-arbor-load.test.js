// Theatrical counterweight arbor load: value-pin (calc-stage.js).
//
// computeCounterweightArborLoad: required counterweight = (batten + load) x purchase ratio (1 single, 2
//   double); out_of_weight = required - existing; bricks = the whole count nearest |out_of_weight| / brick
//   weight; residual = weight left over (negative when removing). Only the generic sweeps drove it. The
//   rigging balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCounterweightArborLoad as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 lb batten + 400 lb load, single purchase, 30 lb bricks, 200 on -> need 500, add 300 (10 bricks)", () => {
  const r = compute({ batten_weight_lb: 100, attached_load_lb: 400, purchase_type: "single", brick_weight_lb: 30, existing_cw_lb: 200 });
  assert.ok(near(r.required_cw_lb, (100 + 400) * 1), "(batten + load) x 1");
  assert.ok(near(r.out_of_weight_lb, 500 - 200), "required minus existing = 300");
  assert.equal(r.purchase_ratio, 1, "single purchase ratio 1");
  assert.equal(r.bricks, 10, "300 / 30 = 10 bricks");
  assert.equal(r.action, "add", "underweight -> add");
  assert.ok(near(r.residual_lb, 10 * 30 - 300), "10 bricks exactly balance -> 0 residual");
});

test("Double purchase needs twice the counterweight", () => {
  const single = compute({ batten_weight_lb: 100, attached_load_lb: 400, purchase_type: "single", brick_weight_lb: 30 });
  const double = compute({ batten_weight_lb: 100, attached_load_lb: 400, purchase_type: "double", brick_weight_lb: 30 });
  assert.equal(double.purchase_ratio, 2, "double ratio 2");
  assert.ok(near(double.required_cw_lb, 2 * single.required_cw_lb), "twice the counterweight");
});

test("Over-counterweighted arbor -> remove bricks (negative out_of_weight)", () => {
  const r = compute({ batten_weight_lb: 100, attached_load_lb: 400, purchase_type: "single", brick_weight_lb: 30, existing_cw_lb: 800 });
  assert.ok(r.out_of_weight_lb < 0, "500 needed, 800 on -> overweight");
  assert.equal(r.action, "remove", "remove the excess");
});

test("Guards: negative weights, non-positive brick weight, bad purchase type", () => {
  assert.ok(compute({ batten_weight_lb: -1, attached_load_lb: 400, brick_weight_lb: 30 }).error, "negative batten refused");
  assert.ok(compute({ batten_weight_lb: 100, attached_load_lb: 400, brick_weight_lb: 0 }).error, "zero brick weight refused");
  assert.ok(compute({ batten_weight_lb: 100, attached_load_lb: 400, purchase_type: "triple", brick_weight_lb: 30 }).error, "bad purchase type refused");
});
