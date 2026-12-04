// Door closer opening force: value-pin (calc-doorhardware.js).
//
// computeDoorCloserForce: ANSI/BHMA A156.4 size bands run 1-6 by door width, one size per 6 in from a 30 in
//   size-1 door; a heavy leaf (>100 lb) or a pressure difference (>=0.05 in wc) bumps the size up. The pressure
//   force on the leaf is NFPA 92 / Klote: F = door area x dP x 5.2 lbf/ft^2/in-wc x W/(2(W-d)), the knob term
//   (Bhatia reads a 36 x 84 in door with a 6 lbf closer at ~30 lbf total for 0.40 in wc). Expected values
//   authored from the published relations, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDoorCloserForce as compute } from "../../calc-doorhardware.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("36 x 84 in door, 0.40 in wc pressure, 28 lbf gauge reading", () => {
  const r = compute({ door_width_in: 36, door_height_in: 84, door_weight_lb: 90, measured_opening_force_lbf: 28, force_limit_lbf: 5, measured_closing_time_s: 6, min_closing_time_s: 5, pressure_difference_inwc: 0.40, knob_offset_in: 3 });
  assert.ok(near(r.door_area_sqft, 36 * 84 / 144), "21 sq ft");
  assert.ok(near(r.knob_factor, 36 / (2 * (36 - 3))), "W/(2(W-d)) = 0.5455");
  assert.ok(near(r.pressure_force_lbf, 21 * 0.40 * 5.2 * (36 / 66)), "~23.83 lbf from the pressure");
  assert.ok(near(r.closer_force_lbf, 28 - 21 * 0.40 * 5.2 * (36 / 66)), "gauge - pressure = ~4.17 lbf closer");
  assert.equal(r.width_size, 2, "36 in -> A156.4 size 2");
  assert.equal(r.closer_size, 3, "size 2 + 1 for the pressure bump");
  assert.equal(r.force_ok, false, "28 lbf over the 5 lbf limit");
  assert.equal(r.pressure_explains, true, "the closer alone (4.17 lbf) is within the limit; the pressure is the problem");
});

test("an inconsistent pressure reading is flagged", () => {
  const r = compute({ door_width_in: 36, door_height_in: 84, door_weight_lb: 90, measured_opening_force_lbf: 10, force_limit_lbf: 5, measured_closing_time_s: 6, min_closing_time_s: 5, pressure_difference_inwc: 0.40, knob_offset_in: 3 });
  assert.equal(r.readings_inconsistent, true, "pressure force 23.8 > the 10 lbf gauge reading");
});
