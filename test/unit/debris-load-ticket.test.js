// FEMA debris load-ticket eligible cubic yards: value-pin (calc-debris.js).
//
// computeDebrisLoadTicket: FEMA Debris Monitoring Guide (2021). Certified capacity (bed L x W x H / 27, or
//   an override); no solid tailgate cuts the basis to 85% BEFORE the percent-full call; a hand-loaded truck
//   halves the observed load; never credited above the certified capacity. Expected values authored from
//   the published rules and the guide's own worked example, not read from the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDebrisLoadTicket as compute } from "../../calc-debris.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("the guide's worked example: 20 cy truck, no tailgate, 85% full -> 14.45 cy", () => {
  const r = compute({ certified_override_cy: 20, solid_tailgate: "no", hand_loaded: "no", observed_pct: 85 });
  assert.ok(near(r.certified_capacity_cy, 20));
  assert.ok(near(r.capacity_basis_cy, 20 * 0.85), "no tailgate: 17 cy basis");
  assert.ok(near(r.tailgate_reduction_cy, 3));
  assert.ok(near(r.observed_load_cy, 17 * 0.85), "14.45 cy at 85%");
  assert.ok(near(r.eligible_cy, 14.45));
});

test("a certified capacity is computed from the bed when no override is given", () => {
  const r = compute({ bed_length_ft: 16, bed_width_ft: 7.5, bed_height_ft: 4.5, solid_tailgate: "yes", hand_loaded: "no", observed_pct: 100 });
  assert.ok(near(r.certified_capacity_cy, 16 * 7.5 * 4.5 / 27), "L x W x H / 27 = 20 cy");
});

test("hand-loading halves the observed load", () => {
  const r = compute({ certified_override_cy: 20, solid_tailgate: "yes", hand_loaded: "yes", observed_pct: 100 });
  assert.ok(near(r.observed_load_cy, 20), "full basis, 100% call");
  assert.ok(near(r.hand_load_reduction_cy, 10), "halved");
  assert.ok(near(r.eligible_cy, 10));
});
