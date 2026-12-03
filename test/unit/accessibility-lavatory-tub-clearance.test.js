// Lavatory and bathtub clearances: value-pin (calc-accessibility.js).
//
// computeLavatoryTubClearance: 2010 ADA 606/607. The front of the HIGHER of the lavatory rim or the
//   counter is 34 in maximum (606.3) -- so a thick counter can fail a correctly specified fixture.
//   Hand-operated metering faucets stay open 10 seconds minimum (606.4). Bathtub clearance runs the
//   length of the tub, 30 in wide minimum, extending 12 in beyond the head wall where a permanent seat
//   is provided (607.2). Only the generic sweeps drove it. The 34 in max, the higher-of-two rule, the
//   10 s metering, and the +12 in seat extension are authored here from the standard, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLavatoryTubClearance } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Rim 34 / no counter / 10 s / 60 in tub, no seat -> passes", () => {
  const r = computeLavatoryTubClearance({ rim_height_in: 34, counter_height_in: 0, metering_seconds: 10, tub_length_in: 60, permanent_seat: "no", clear_width_in: 30, clear_length_in: 60 });
  assert.equal(r.governing_lav_height_in, 34);
  assert.ok(r.lav_ok && r.metering_ok, "at the 34 in max, 10 s");
  assert.equal(r.required_clear_length_in, 60, "no seat: clearance = tub length");
  assert.ok(r.tub_ok && r.passes);
});

test("A 36 in counter fails a 33 in rim; the counter governs, not the fixture", () => {
  const r = computeLavatoryTubClearance({ rim_height_in: 33, counter_height_in: 36, metering_seconds: 10, tub_length_in: 60, permanent_seat: "no", clear_width_in: 30, clear_length_in: 60 });
  assert.equal(r.governing_lav_height_in, 36, "higher of rim and counter");
  assert.ok(r.counter_governs && !r.lav_ok && near(r.lav_excess_in, 2), "36 - 34");
  assert.ok(r.rim_alone_ok && r.hidden_by_counter, "the rim alone would have passed");
});

test("Metering under 10 s fails; a permanent seat adds 12 in to the tub clearance", () => {
  const meter = computeLavatoryTubClearance({ rim_height_in: 34, metering_seconds: 6, tub_length_in: 60, permanent_seat: "no", clear_width_in: 30, clear_length_in: 60 });
  assert.ok(!meter.metering_ok && near(meter.metering_deficit_s, 4), "10 - 6");
  const seat = computeLavatoryTubClearance({ rim_height_in: 34, metering_seconds: 10, tub_length_in: 60, permanent_seat: "yes", clear_width_in: 30, clear_length_in: 60 });
  assert.equal(seat.required_clear_length_in, 72, "60 + 12 for the head-end seat");
  assert.ok(!seat.clear_length_ok && near(seat.clear_length_deficit_in, 12), "72 - 60");
  assert.ok(near(seat.clear_area_sf, 72 * 30 / 144), "15 sq ft");
});

test("Guards: non-positive rim/tub, bad seat flag, negative clearance", () => {
  assert.ok(computeLavatoryTubClearance({ rim_height_in: 0, tub_length_in: 60 }).error, "zero rim refused");
  assert.ok(computeLavatoryTubClearance({ rim_height_in: 34, tub_length_in: 0 }).error, "zero tub refused");
  assert.ok(computeLavatoryTubClearance({ rim_height_in: 34, tub_length_in: 60, permanent_seat: "maybe" }).error, "seat flag must be yes/no");
});
