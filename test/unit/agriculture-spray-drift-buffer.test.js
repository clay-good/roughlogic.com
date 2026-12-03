// Spray-drift downwind buffer (relative planning estimate): value-pin (calc-agriculture.js).
//
// computeSprayDriftBuffer: buffer = base x (wind/10) x (release/reference height), where the base is a
//   per-droplet-class default (very coarse 5, coarse 10, medium 20, fine 40 ft) at the 10 mph / 20 in
//   reference, or the user's own base when given. NOT the label's mandatory buffer. Only the generic
//   sweeps drove it. The scaling is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprayDriftBuffer as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Medium droplets at the 10 mph / 20 in reference -> the 20 ft class base unchanged", () => {
  const r = compute({ droplet_class: "medium", wind_mph: 10, boom_height_in: 20, ref_height_in: 20 });
  assert.ok(near(r.base_buffer_ft, 20), "medium class base 20 ft");
  assert.ok(near(r.buffer_ft, 20 * (10 / 10) * (20 / 20)), "no scaling at the reference");
  assert.ok(near(r.buffer_ft, 20), "20 ft");
});

test("Coarse droplets, 15 mph wind, 30 in boom -> 10 x 1.5 x 1.5 = 22.5 ft", () => {
  const r = compute({ droplet_class: "coarse", wind_mph: 15, boom_height_in: 30, ref_height_in: 20 });
  assert.ok(near(r.base_buffer_ft, 10), "coarse class base 10 ft");
  assert.ok(near(r.buffer_ft, 10 * (15 / 10) * (30 / 20)), "base x wind x height");
  assert.ok(near(r.buffer_ft, 22.5), "22.5 ft");
});

test("A user base overrides the class default", () => {
  const r = compute({ base_buffer_ft: 50, droplet_class: "medium", wind_mph: 10, boom_height_in: 20, ref_height_in: 20 });
  assert.ok(near(r.base_buffer_ft, 50), "entered base used");
  assert.ok(near(r.buffer_ft, 50), "50 ft at the reference");
});

test("Guards: unknown droplet class, non-positive wind and heights", () => {
  assert.ok(compute({ droplet_class: "mist", wind_mph: 10 }).error, "unknown class refused");
  assert.ok(compute({ droplet_class: "medium", wind_mph: 0 }).error, "zero wind refused");
  assert.ok(compute({ droplet_class: "medium", wind_mph: 10, boom_height_in: 0 }).error, "zero release height refused");
  assert.ok(compute({ droplet_class: "medium", wind_mph: 10, ref_height_in: 0 }).error, "zero reference height refused");
});
