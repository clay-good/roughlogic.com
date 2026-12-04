// Buffer tank with loop-volume credit: value-pin (calc-hvacsystems.js).
//
// computeBufferTankLoopCredit: gross = t(qMin - qLoad)/(500 dt), loop vol = 0.0408 d^2 L, net = max(0,
//   gross - loop). Only the generic sweeps drove it. Values authored from the anti-short-cycle energy
//   balance, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBufferTankLoopCredit as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 min, 40k min output, 10k load, 20 dF, 1 in x 100 ft loop -> 30 gal gross, 4.08 credit", () => {
  const r = compute({ min_on_time_min: 10, source_min_btu: 40000, zone_min_load_btu: 10000, delta_t_f: 20, pipe_id_in: 1, loop_length_ft: 100 });
  assert.ok(near(r.loop_volume_gal, 0.0408 * 1 * 100), "0.0408 d^2 L");
  assert.ok(near(r.gross_buffer_gal, 10 * (40000 - 10000) / (500 * 20)), "t(qMin-qLoad)/(500 dt) = 30");
  assert.ok(near(r.net_tank_gal, 30 - 4.08), "net = gross - loop credit");
});

test("Load meeting the source minimum needs no buffer", () => {
  const r = compute({ min_on_time_min: 10, source_min_btu: 40000, zone_min_load_btu: 40000, delta_t_f: 20 });
  assert.equal(r.no_buffer, true);
  assert.equal(r.gross_buffer_gal, 0);
});

test("Guards: non-positive on-time, source output, or delta-T", () => {
  assert.ok(compute({ min_on_time_min: 0, source_min_btu: 40000, delta_t_f: 20 }).error, "zero on-time");
  assert.ok(compute({ min_on_time_min: 10, source_min_btu: 0, delta_t_f: 20 }).error, "zero output");
  assert.ok(compute({ min_on_time_min: 10, source_min_btu: 40000, delta_t_f: 0 }).error, "zero dt");
});
