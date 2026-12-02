// IBC 1607.9.1 guard post load: value-pin (calc-construction.js).
//
// computeGuardPostLoad takes the two NON-concurrent guard loads (a 200 lb
// concentrated load and a 50 plf uniform load), sizes the post for the worse of
// them (uniform at a post = w * spacing), resolves the base moment M = load * h,
// checks the post section S = b d^2 / 6 against the allowable Fb, and resolves the
// SAME moment into the connection couple over the fastener lever (force = M/lever).
// Only the generic bounds sweeps drove it; no test pinned the values. These are the
// IBC 1607.9 relations and statics, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGuardPostLoad } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { post_height_in: 36, post_spacing_ft: 6, concentrated_lb: 200, uniform_plf: 50, post_b_in: 3.5, post_d_in: 3.5, allowable_fb_psi: 1000, connection_lever_in: 4 };

test("Example guard: uniform governs at 6 ft, post is over, connection sees 9x", () => {
  const r = computeGuardPostLoad(EX);
  assert.ok(near(r.uniform_at_post_lb, 50 * 6), "uniform at a post = w * spacing = 300 lb");
  assert.ok(near(r.governing_load_lb, 300), "max(200, 300) = 300 lb governs");
  assert.equal(r.concentrated_governs, false, "the uniform governs at 6 ft spacing");
  assert.ok(near(r.moment_inlb, 300 * 36), "M = governing load * height = 10,800 in-lb");
  assert.ok(near(r.moment_ftlb, 10800 / 12), "900 ft-lb");
  assert.ok(near(r.section_modulus_in3, 3.5 * 3.5 * 3.5 / 6), "S = b d^2 / 6 = 7.1458 in^3");
  assert.ok(near(r.required_fb_psi, (300 * 36) / (3.5 * 3.5 * 3.5 / 6)), "required Fb = M / S");
  assert.ok(Math.abs(r.required_fb_psi - 1511.5) < 1, `required ~1511 psi, got ${r.required_fb_psi}`);
  assert.equal(r.post_ok, false, "1511 psi > 1000 psi allowable -> over");
  assert.ok(near(r.post_utilization, r.required_fb_psi / 1000), "utilization = required / Fb");
  assert.ok(near(r.connection_force_lb, (300 * 36) / 4), "connection force = M / lever = 2700 lb");
});

test("The connection force multiplier is exactly the height-to-lever ratio", () => {
  // force_multiplier = connection_force / governing = (M/lever)/governing = h/lever
  const r = computeGuardPostLoad(EX);
  assert.ok(near(r.force_multiplier, 36 / 4), "force multiplier = h / lever = 9.0");
  const r2 = computeGuardPostLoad({ ...EX, post_height_in: 42, connection_lever_in: 6 });
  assert.ok(near(r2.force_multiplier, 42 / 6), "multiplier tracks h/lever = 7.0");
});

test("The two loads are not concurrent: the worse one governs, crossing over at P/w", () => {
  // at 3 ft spacing the uniform delivers 150 lb < the 200 lb concentrated
  const tight = computeGuardPostLoad({ ...EX, post_spacing_ft: 3 });
  assert.ok(near(tight.uniform_at_post_lb, 150), "50 * 3 = 150 lb uniform");
  assert.equal(tight.concentrated_governs, true, "concentrated 200 lb governs below 4 ft spacing");
  assert.ok(near(tight.governing_load_lb, 200), "200 lb governs");
  // crossover is P/w = 200/50 = 4 ft; at exactly 4 ft both are 200
  const cross = computeGuardPostLoad({ ...EX, post_spacing_ft: 4 });
  assert.ok(near(cross.uniform_at_post_lb, 200), "at 4 ft the uniform equals the concentrated");
  assert.equal(cross.concentrated_governs, true, "ties resolve to concentrated (P >= uniform)");
});

test("Section modulus follows b d^2 / 6, bending about the push axis", () => {
  const r = computeGuardPostLoad({ ...EX, post_b_in: 3.5, post_d_in: 5.5 });
  assert.ok(near(r.section_modulus_in3, 3.5 * 5.5 * 5.5 / 6), "S = b d^2 / 6 with d the depth in the bending direction");
});

test("A sufficient allowable clears the post", () => {
  const r = computeGuardPostLoad({ ...EX, allowable_fb_psi: 2000 });
  assert.equal(r.post_ok, true, "2000 psi allowable > 1511 required -> OK");
  assert.ok(r.post_utilization < 1, "utilization below 1");
});

test("Invalid geometry and loads are refused", () => {
  assert.ok(computeGuardPostLoad({ ...EX, post_height_in: 0 }).error, "zero post height refused");
  assert.ok(computeGuardPostLoad({ ...EX, post_spacing_ft: 0 }).error, "zero spacing refused");
  assert.ok(computeGuardPostLoad({ ...EX, post_b_in: 0 }).error, "zero post width refused");
  assert.ok(computeGuardPostLoad({ ...EX, connection_lever_in: 0 }).error, "zero lever arm refused");
});
