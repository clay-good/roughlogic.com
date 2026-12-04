// Feeder tap rule minimum ampacity: value-pin (calc-feeder.js).
//
// computeFeederTapRule: NEC 240.21(B). A tap <= 10 ft must carry at least 1/10 of the feeder OCPD rating
//   (B)(1); a tap <= 25 ft at least 1/3 (B)(2); over 25 ft neither short-tap rule applies. Expected values
//   authored from those code fractions, not read from the source. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFeederTapRule as compute } from "../../calc-feeder.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("22 ft tap on a 400 A feeder -> 25-ft rule, minimum 1/3 of 400 A", () => {
  const r = compute({ feeder_ocpd_a: 400, tap_length_ft: 22, tap_ampacity_a: 150 });
  assert.ok(near(r.min_fraction, 1 / 3));
  assert.ok(near(r.min_tap_ampacity_a, 400 / 3), "133.33 A minimum");
  assert.ok(near(r.margin_a, 150 - 400 / 3));
  assert.equal(r.within_short_tap_rule, true);
  assert.equal(r.acceptable, true, "150 A >= 133.3 A");
});

test("an 8 ft tap uses the 10-ft rule, minimum 1/10 of the OCPD", () => {
  const r = compute({ feeder_ocpd_a: 400, tap_length_ft: 8, tap_ampacity_a: 50 });
  assert.ok(near(r.min_fraction, 0.10));
  assert.ok(near(r.min_tap_ampacity_a, 40), "1/10 of 400 A");
  assert.equal(r.acceptable, true);
});

test("over 25 ft neither short-tap rule applies", () => {
  const r = compute({ feeder_ocpd_a: 400, tap_length_ft: 30, tap_ampacity_a: 150 });
  assert.equal(r.within_short_tap_rule, false);
  assert.equal(r.min_tap_ampacity_a, null);
  assert.equal(r.acceptable, false);
});
