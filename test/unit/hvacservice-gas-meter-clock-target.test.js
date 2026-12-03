// Gas-meter clocking target seconds-per-rev (inverse): value-pin (calc-hvacservice.js).
//
// computeGasMeterClockTarget: the on-rate stopwatch reading for a known dial, inverting the clocking
//   relation: cfh_target = target / heating value, sec-per-rev = 3600 x dial / cfh_target. The +/-5%
//   band is sec/1.05 (fast = overfired) and sec/0.95 (slow = underfired). Only the generic sweeps
//   drove it. The inverse is authored here, not read from the code, and it round-trips with the
//   clocking tile.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasMeterClockTarget } from "../../calc-hvacservice.js";
import { computeGasMeterClock } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100,000 BTU/hr target, 1 cf dial, 1000 BTU/cf -> 100 cfh, 36 s/rev", () => {
  const r = computeGasMeterClockTarget({ target_input_btuh: 100000, dial_size_cf: 1, heating_value_btu_cf: 1000 });
  assert.ok(near(r.cfh_target, 100000 / 1000), "cfh = target / heating value");
  assert.equal(r.cfh_target, 100);
  assert.ok(near(r.sec_per_rev, 3600 * 1 / 100), "sec = 3600 x dial / cfh");
  assert.equal(r.sec_per_rev, 36);
  assert.ok(near(r.sec_per_rev_fast, 36 / 1.05), "5% overfired is a faster revolution");
  assert.ok(near(r.sec_per_rev_slow, 36 / 0.95), "5% underfired is a slower revolution");
});

test("Round-trips through the clocking tile (36 s/rev reads back 100,000 BTU/hr)", () => {
  const t = computeGasMeterClockTarget({ target_input_btuh: 100000, dial_size_cf: 1, heating_value_btu_cf: 1000 });
  const back = computeGasMeterClock({ sec_per_rev: t.sec_per_rev, dial_size_cf: 1, heating_value_btu_cf: 1000 });
  assert.ok(near(back.actual_input_btuh, 100000), "the on-rate time reproduces the target rate");
});

test("A higher target needs a faster revolution (shorter time)", () => {
  const lo = computeGasMeterClockTarget({ target_input_btuh: 100000, dial_size_cf: 1, heating_value_btu_cf: 1000 });
  const hi = computeGasMeterClockTarget({ target_input_btuh: 200000, dial_size_cf: 1, heating_value_btu_cf: 1000 });
  assert.ok(near(hi.sec_per_rev, lo.sec_per_rev / 2), "double the rate, half the time per rev");
});

test("Guards: non-positive target, dial, heating value", () => {
  assert.ok(computeGasMeterClockTarget({ target_input_btuh: 0, dial_size_cf: 1 }).error, "zero target refused");
  assert.ok(computeGasMeterClockTarget({ target_input_btuh: 100000, dial_size_cf: 0 }).error, "zero dial refused");
  assert.ok(computeGasMeterClockTarget({ target_input_btuh: 100000, dial_size_cf: 1, heating_value_btu_cf: 0 }).error, "zero heating value refused");
});
