// Gas-meter clocking -> firing rate: value-pin (calc-hvacservice.js).
//
// computeGasMeterClock: timing one revolution of a known test dial gives cfh = (3600 / sec-per-rev)
//   x dial size, and the firing rate = cfh x heating value (BTU/cf). Against the nameplate input the
//   verdict bands at +/-5%. Only the generic sweeps drove it. The 3600 s/hr clocking relation is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasMeterClock } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("36 s/rev on a 1 cf dial at 1000 BTU/cf -> 100 cfh, 100,000 BTU/hr, on rate vs 100k nameplate", () => {
  const r = computeGasMeterClock({ sec_per_rev: 36, dial_size_cf: 1, heating_value_btu_cf: 1000, nameplate_input_btuh: 100000 });
  assert.ok(near(r.cfh, (3600 / 36) * 1), "cfh = (3600 / sec-per-rev) x dial");
  assert.equal(r.cfh, 100);
  assert.ok(near(r.actual_input_btuh, 100 * 1000), "input = cfh x heating value");
  assert.equal(r.actual_input_btuh, 100000);
  assert.match(r.verdict, /firing on rate/);
});

test("A faster revolution fires harder -> overfired verdict", () => {
  const r = computeGasMeterClock({ sec_per_rev: 24, dial_size_cf: 1, heating_value_btu_cf: 1000, nameplate_input_btuh: 100000 });
  assert.ok(near(r.cfh, 3600 / 24), "150 cfh");
  assert.equal(r.actual_input_btuh, 150000);
  assert.match(r.verdict, /overfired/);
});

test("Firing rate scales with dial size and heating value", () => {
  const base = computeGasMeterClock({ sec_per_rev: 36, dial_size_cf: 1, heating_value_btu_cf: 1000 });
  const bigDial = computeGasMeterClock({ sec_per_rev: 36, dial_size_cf: 2, heating_value_btu_cf: 1000 });
  const lp = computeGasMeterClock({ sec_per_rev: 36, dial_size_cf: 1, heating_value_btu_cf: 2500 });
  assert.ok(near(bigDial.actual_input_btuh, base.actual_input_btuh * 2), "twice the dial, twice the rate");
  assert.ok(near(lp.actual_input_btuh, base.actual_input_btuh * 2.5), "LP heating value scales the input");
});

test("Guards: non-positive sec/rev, dial, heating value; negative nameplate", () => {
  assert.ok(computeGasMeterClock({ sec_per_rev: 0, dial_size_cf: 1 }).error, "zero sec/rev refused");
  assert.ok(computeGasMeterClock({ sec_per_rev: 36, dial_size_cf: 0 }).error, "zero dial refused");
  assert.ok(computeGasMeterClock({ sec_per_rev: 36, dial_size_cf: 1, heating_value_btu_cf: 0 }).error, "zero heating value refused");
  assert.ok(computeGasMeterClock({ sec_per_rev: 36, dial_size_cf: 1, nameplate_input_btuh: -1 }).error, "negative nameplate refused");
});
