// Irrigation zone runtime with cycle-and-soak: value-pin (calc-agriculture.js).
//
// computeIrrigationZoneRuntime: net = target depth / precip rate x 60; gross = net x the IA run-time
//   multiplier RTM = 1/(0.4 + 0.6 DU_LQ) (Irrigation Association Audit Guidelines 2009, Eq. 3-11);
//   cycles = ceil(gross / max-cycle); per cycle = gross / cycles. Only the generic sweeps drove it. The
//   relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeIrrigationZoneRuntime as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.75 in at 1.20 in/hr, DU 0.75, 10 min max cycle -> 37.5 net, 44.12 gross, 5 x 8.82 min", () => {
  const r = compute({ target_in: 0.75, precip_in_hr: 1.20, du: 0.75, max_cycle_min: 10 });
  assert.ok(near(r.net_min, 0.75 / 1.20 * 60), "net = depth / rate x 60 = 37.5");
  assert.ok(near(r.rtm, 1 / (0.4 + 0.6 * 0.75)), "RTM = 1/(0.4 + 0.6 DU) = 1.17647");
  assert.ok(near(r.gross_min, r.net_min * r.rtm), "gross = net x RTM = 44.12");
  assert.equal(r.cycles, 5, "ceil(44.12 / 10) = 5 cycles");
  assert.ok(near(r.per_cycle_min, r.gross_min / 5), "per cycle = gross / cycles = 8.82 min");
});

test("DU 1.0 makes RTM 1 (gross = net); the IA multiplier never divides by DU", () => {
  const r = compute({ target_in: 1, precip_in_hr: 2, du: 1.0, max_cycle_min: 60 });
  assert.ok(near(r.rtm, 1), "RTM = 1/(0.4 + 0.6) = 1 at DU 1");
  assert.ok(near(r.gross_min, r.net_min), "no uniformity penalty at DU 1");
});

test("Guards: non-positive depth/rate/cycle, DU out of (0,1]", () => {
  assert.ok(compute({ target_in: 0, precip_in_hr: 1.2, du: 0.75, max_cycle_min: 10 }).error, "zero depth refused");
  assert.ok(compute({ target_in: 0.75, precip_in_hr: 0, du: 0.75, max_cycle_min: 10 }).error, "zero rate refused");
  assert.ok(compute({ target_in: 0.75, precip_in_hr: 1.2, du: 0.75, max_cycle_min: 0 }).error, "zero cycle refused");
  assert.ok(compute({ target_in: 0.75, precip_in_hr: 1.2, du: 1.5, max_cycle_min: 10 }).error, "DU > 1 refused");
});
