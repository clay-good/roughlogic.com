// Generator output-conductor ampacity: value-pin (calc-feeder.js).
//
// computeGeneratorConductor445: NEC 445.13(A). Required ampacity = 115% of the generator nameplate
//   current (100% where the design is overload-limited). Nameplate derived from kW when not given:
//   3-phase I = kW x 1000 / (sqrt(3) x V_LL x pf); single-phase I = kW x 1000 / (V x pf). Expected values
//   authored from those relations, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGeneratorConductor445 as compute } from "../../calc-feeder.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("150 kW, 480 V 3-phase, 0.8 pf -> nameplate from kW, 115% basis", () => {
  const r = compute({ gen_kw: 150, voltage_v: 480, phase: 3, power_factor: 0.8 });
  const np = 150 * 1000 / (Math.sqrt(3) * 480 * 0.8);
  assert.ok(near(r.nameplate_a, np), "~ 225.5 A");
  assert.ok(near(r.basis, 1.15));
  assert.ok(near(r.required_ampacity_a, 1.15 * np), "~ 259.4 A");
});

test("single-phase nameplate uses V (not sqrt(3) V)", () => {
  const r = compute({ gen_kw: 10, voltage_v: 240, phase: 1, power_factor: 1 });
  assert.ok(near(r.nameplate_a, 10 * 1000 / (240 * 1)), "~ 41.67 A");
});

test("an overload-limited generator sizes conductors at 100% of nameplate", () => {
  const r = compute({ nameplate_current_a: 200, overload_limited: true });
  assert.ok(near(r.basis, 1.0));
  assert.ok(near(r.required_ampacity_a, 200));
});
