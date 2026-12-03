// Tag-line tension and handler count (vector resolution): value-pin (calc-rigging.js).
//
// computeTaglineForce: a tag line at an angle above horizontal resisting a lateral force carries
//   tension = force / cos(angle); handlers = ceil(tension / per_person); mechanical help is advised past
//   two people. Only the generic sweeps drove it. The force / cos(angle) and the headcount are authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTaglineForce } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 lb lateral, 30 deg tag line, 50 lb/person -> 230.9 lb, 5 handlers, mechanical help", () => {
  const r = computeTaglineForce({ lateral_force_lb: 200, tagline_angle_deg: 30, per_person_lb: 50 });
  assert.ok(near(r.tag_tension_lb, 200 / Math.cos(30 * Math.PI / 180)), "tension = force / cos(angle)");
  assert.ok(near(r.tag_tension_lb, 230.9401076758503));
  assert.equal(r.handlers, Math.ceil(230.9401076758503 / 50), "handlers = ceil(tension / per-person)");
  assert.equal(r.handlers, 5);
  assert.equal(r.mechanical_help, true, "over two people -> rig a mechanical tag");
});

test("A shallow (near-horizontal) tag line pulls close to the lateral force; a steep one climbs steeply", () => {
  const shallow = computeTaglineForce({ lateral_force_lb: 200, tagline_angle_deg: 10, per_person_lb: 50 });
  const steep = computeTaglineForce({ lateral_force_lb: 200, tagline_angle_deg: 60, per_person_lb: 50 });
  assert.ok(near(shallow.tag_tension_lb, 200 / Math.cos(10 * Math.PI / 180)));
  assert.ok(shallow.tag_tension_lb < steep.tag_tension_lb, "steeper tag line, far more tension");
  assert.ok(steep.tag_tension_lb > shallow.tag_tension_lb * 1.5);
});

test("A small force handled by one person needs no mechanical help", () => {
  const r = computeTaglineForce({ lateral_force_lb: 40, tagline_angle_deg: 10, per_person_lb: 50 });
  assert.equal(r.handlers, 1);
  assert.equal(r.mechanical_help, false);
});

test("Guards: angle outside (0,90), negative force, non-positive per-person", () => {
  assert.ok(computeTaglineForce({ lateral_force_lb: 200, tagline_angle_deg: 0, per_person_lb: 50 }).error, "0 deg refused");
  assert.ok(computeTaglineForce({ lateral_force_lb: 200, tagline_angle_deg: 90, per_person_lb: 50 }).error, "90 deg refused");
  assert.ok(computeTaglineForce({ lateral_force_lb: -10, tagline_angle_deg: 30, per_person_lb: 50 }).error, "negative force refused");
  assert.ok(computeTaglineForce({ lateral_force_lb: 200, tagline_angle_deg: 30, per_person_lb: 0 }).error, "zero per-person refused");
});
