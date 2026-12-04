// Current-limiting device let-through vs conductor withstand: value-pin (calc-elecdesign.js).
//
// computeFuseLetThrough: the ICEA/Onderdonk adiabatic withstand for copper, (I/A)^2 t = 0.0297 log10((T2+234)
//   /(T1+234)), so I = A sqrt(0.0297 log10(...) / t), I in amps, A in circular mils; withstand I^2t = I^2 t,
//   margin = withstand / device let-through. Only the generic sweeps drove it. The relation is authored here
//   from ICEA, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFuseLetThrough as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4 AWG Cu (41,740 cmil), 75->250 C, 0.01 s, 25,000 A2s device -> ~31,756 A, ~10.08M A2s, ~403:1", () => {
  const r = compute({ conductor_cmil: 41740, initial_temp_c: 75, damage_temp_c: 250, duration_s: 0.01, let_through_i2t: 25000 });
  const wa = 41740 * Math.sqrt(0.0297 * Math.log10((250 + 234) / (75 + 234)) / 0.01);
  assert.ok(near(r.withstand_a, wa), "A sqrt(0.0297 log10(...)/t)");
  assert.ok(near(r.withstand_i2t, wa * wa * 0.01), "I^2 t withstand");
  assert.ok(near(r.margin, wa * wa * 0.01 / 25000), "withstand / let-through");
  assert.ok(near(r.withstand_a, 31756, 1), "pinned ~31,756 A");
  assert.ok(near(r.margin, 403.4, 0.1), "~403:1");
  assert.equal(r.thermal_ok, true, "huge margin");
});

test("A longer clearing time (more A2s let through) is what destroys insulation, not the breaker opening", () => {
  // Withstand I^2t is fixed; a device that lets through more I^2t has a smaller margin.
  const tight = compute({ conductor_cmil: 41740, duration_s: 0.01, let_through_i2t: 25000 }).margin;
  const loose = compute({ conductor_cmil: 41740, duration_s: 0.01, let_through_i2t: 50000 }).margin;
  assert.ok(near(loose, tight / 2), "double the let-through I^2t -> half the margin");
});

test("Peak let-through over the equipment peak withstand is flagged", () => {
  const r = compute({ conductor_cmil: 41740, duration_s: 0.01, let_through_i2t: 25000, let_through_peak_a: 20000, equipment_peak_withstand_a: 15000 });
  assert.equal(r.peak_ok, false, "20 kA peak over 15 kA withstand");
});

test("Guards: non-positive cmil, damage temp not above initial, missing I2t", () => {
  assert.ok(compute({ conductor_cmil: 0, duration_s: 0.01, let_through_i2t: 25000 }).error, "zero cmil refused");
  assert.ok(compute({ conductor_cmil: 41740, initial_temp_c: 250, damage_temp_c: 250, duration_s: 0.01, let_through_i2t: 25000 }).error, "T2<=T1 refused");
  assert.ok(compute({ conductor_cmil: 41740, duration_s: 0.01, let_through_i2t: 0 }).error, "zero let-through refused");
});
