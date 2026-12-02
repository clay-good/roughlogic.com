// ASTM C138 concrete yield: value-pin (calc-construction.js).
//
// computeConcreteYield is the ASTM C138 / AASHTO T121 yield: yield(ft^3) = total
// batch mass / measured fresh unit weight, yield(yd^3) = that / 27, relative yield
// = yield(yd^3) / design volume, and actual cement content = cement batched /
// yield(yd^3). A relative yield below 1.0 is a short (denser-than-designed) load.
// Only the generic bounds sweeps drove it; no test pinned the values. These are
// the ASTM C138 relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteYield } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { total_batch_mass_lb: 3993, measured_unit_weight_lb_ft3: 148.0, design_volume_yd3: 1.0, cement_mass_lb: 564 };

test("Example batch: yield, relative yield, and cement content", () => {
  const r = computeConcreteYield(EX);
  assert.ok(near(r.yield_ft3, 3993 / 148), "yield(ft^3) = mass / unit weight");
  assert.ok(near(r.yield_yd3, 3993 / 148 / 27), "yield(yd^3) = ft^3 / 27");
  assert.ok(near(r.relative_yield, (3993 / 148 / 27) / 1.0), "relative = yield / design");
  assert.ok(Math.abs(r.relative_yield - 0.99925) < 0.0005, `relative ~0.99925, got ${r.relative_yield}`);
  assert.ok(near(r.cement_content_lb_yd3, 564 / (3993 / 148 / 27)), "cement content = cement / yield(yd^3)");
  assert.equal(r.short, true, "relative < 1.0 -> short load");
});

test("A batch whose mass equals unit-weight * 27 * design yields exactly 1.0 relative", () => {
  // self-consistency: mass = uw*27*design -> yield(yd^3) = design -> relative = 1 exactly
  const r = computeConcreteYield({ total_batch_mass_lb: 148 * 27 * 1.0, measured_unit_weight_lb_ft3: 148, design_volume_yd3: 1.0, cement_mass_lb: 0 });
  assert.ok(near(r.relative_yield, 1.0), "on-target batch -> relative yield 1.0");
  assert.equal(r.short, false, "exactly 1.0 is not short");
  assert.equal(r.cement_content_lb_yd3, null, "no cement entered -> null content");
});

test("A short (dense) load carries MORE cement per yard than an on-target one", () => {
  // same cement and unit weight, smaller actual yield -> higher cement content, relative < 1
  const onTarget = computeConcreteYield({ total_batch_mass_lb: 148 * 27, measured_unit_weight_lb_ft3: 148, design_volume_yd3: 1.0, cement_mass_lb: 564 });
  const short = computeConcreteYield({ total_batch_mass_lb: 148 * 27 * 0.97, measured_unit_weight_lb_ft3: 148, design_volume_yd3: 1.0, cement_mass_lb: 564 });
  assert.ok(short.relative_yield < 1.0, "short load relative < 1");
  assert.ok(short.cement_content_lb_yd3 > onTarget.cement_content_lb_yd3, "a short load concentrates the cement per yard");
});

test("Over-yield reads relative above 1.0 and clears the short flag", () => {
  const r = computeConcreteYield({ total_batch_mass_lb: 148 * 27, measured_unit_weight_lb_ft3: 148, design_volume_yd3: 0.95, cement_mass_lb: 0 });
  assert.ok(near(r.relative_yield, 1.0 / 0.95), "relative = 1/0.95 ~ 1.053");
  assert.equal(r.short, false, "over-yield is not short");
});

test("Relative yield scales inversely with unit weight", () => {
  // denser concrete (higher uw) makes less volume -> lower relative yield
  const light = computeConcreteYield({ ...EX, measured_unit_weight_lb_ft3: 145 }).relative_yield;
  const heavy = computeConcreteYield({ ...EX, measured_unit_weight_lb_ft3: 150 }).relative_yield;
  assert.ok(heavy < light, "heavier unit weight -> lower relative yield");
  assert.ok(near(light / heavy, 150 / 145), "relative yield is inversely proportional to unit weight");
});

test("Non-positive inputs and negative cement are refused", () => {
  assert.ok(computeConcreteYield({ ...EX, total_batch_mass_lb: 0 }).error, "zero batch mass refused");
  assert.ok(computeConcreteYield({ ...EX, measured_unit_weight_lb_ft3: 0 }).error, "zero unit weight refused");
  assert.ok(computeConcreteYield({ ...EX, design_volume_yd3: 0 }).error, "zero design volume refused");
  assert.ok(computeConcreteYield({ ...EX, cement_mass_lb: -1 }).error, "negative cement refused");
});
