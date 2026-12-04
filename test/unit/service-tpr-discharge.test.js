// T&P relief valve discharge (IPC 504): value-pin (calc-service.js).
//
// computeTprDischarge: the valve's relieving capacity must equal or exceed the heater input; margin =
//   rating - input. Authored from IPC 504.5, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTprDischarge as compute } from "../../calc-service.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50,000 BTU/hr valve on a 40,000 BTU/hr heater passes with margin", () => {
  const r = compute({ heater_input: 40000, valve_rating: 50000, outlet_size: 0.75 });
  assert.equal(r.rating_ok, true, "50000 >= 40000");
  assert.equal(r.verdict, "pass");
  assert.ok(near(r.rating_margin_btuh, 10000), "50000 - 40000");
  assert.ok(near(r.discharge_in, 0.75), "full outlet size");
});

test("An undersized valve fails", () => {
  const r = compute({ heater_input: 50000, valve_rating: 40000 });
  assert.equal(r.rating_ok, false, "40000 < 50000");
  assert.match(r.verdict, /fail/);
});

test("Guards: nonpositive input, nonpositive rating", () => {
  assert.ok(compute({ heater_input: 0, valve_rating: 50000 }).error, "input > 0");
  assert.ok(compute({ heater_input: 40000, valve_rating: 0 }).error, "rating > 0");
});
