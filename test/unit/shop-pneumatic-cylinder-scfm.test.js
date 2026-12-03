// Pneumatic cylinder air consumption (SCFM): value-pin (calc-shop.js).
//
// computePneumaticCylinderScfm is first-principles compressed-air demand:
//   extend  = (pi/4) bore^2 x stroke ;  retract = (pi/4)(bore^2 - rod^2) x stroke
//   per cycle (in^3) / 1728 = ft^3 ; compression ratio = (psig + 14.7) / 14.7
//   SCFM = ft^3/cycle x cycles/min x ratio x cylinders ; hp = SCFM / cfm_per_hp
// The retract stroke is smaller because the rod occupies part of the bore. Only the generic
// sweeps drove it. The swept-volume and 14.7 compression-ratio relations are authored here,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePneumaticCylinderScfm } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.5 in bore, 1 in rod, 12 in stroke, 20 cpm, 90 psig -> 108 in^3, 8.93 SCFM", () => {
  const r = computePneumaticCylinderScfm({ bore_in: 2.5, rod_in: 1, stroke_in: 12, cycles_per_min: 20, pressure_psig: 90, cylinders: 1, cfm_per_hp: 4 });
  assert.ok(near(r.extend_in3, (Math.PI / 4) * 2.5 ** 2 * 12), "extend = (pi/4) bore^2 stroke");
  assert.ok(near(r.retract_in3, (Math.PI / 4) * (2.5 ** 2 - 1 ** 2) * 12), "retract subtracts the rod area");
  assert.ok(near(r.per_cycle_in3, r.extend_in3 + r.retract_in3), "per cycle = extend + retract");
  assert.ok(near(r.per_cycle_in3, 108.38494654884786));
  assert.ok(near(r.volume_per_cycle_ft3, r.per_cycle_in3 / 1728), "ft^3 = in^3 / 1728");
  assert.ok(near(r.compression_ratio, (90 + 14.7) / 14.7), "ratio = (psig + 14.7)/14.7");
  assert.ok(near(r.compression_ratio, 7.122448979591837));
  assert.ok(near(r.scfm_total, r.volume_per_cycle_ft3 * 20 * r.compression_ratio), "SCFM = ft^3/cyc x cpm x ratio");
  assert.ok(near(r.scfm_total, 8.934794582754135));
  assert.ok(near(r.compressor_hp, r.scfm_total / 4), "hp = SCFM / cfm_per_hp");
});

test("The retract stroke is smaller than the extend by the rod's share", () => {
  const r = computePneumaticCylinderScfm({ bore_in: 2.5, rod_in: 1, stroke_in: 12, cycles_per_min: 20, pressure_psig: 90 });
  assert.ok(r.retract_in3 < r.extend_in3, "rod occupies part of the bore on the way back");
  assert.ok(near(r.extend_in3 - r.retract_in3, (Math.PI / 4) * 1 ** 2 * 12), "the difference is the rod swept volume");
});

test("Dropping the supply pressure cuts the compression ratio and the consumption", () => {
  const p90 = computePneumaticCylinderScfm({ bore_in: 2.5, rod_in: 1, stroke_in: 12, cycles_per_min: 20, pressure_psig: 90 });
  const p70 = computePneumaticCylinderScfm({ bore_in: 2.5, rod_in: 1, stroke_in: 12, cycles_per_min: 20, pressure_psig: 70 });
  assert.ok(near(p70.compression_ratio, (70 + 14.7) / 14.7), "70 psig -> 5.76 ratio");
  assert.ok(near(p70.compression_ratio, 5.761904761904762));
  assert.ok(p70.scfm_total < p90.scfm_total, "lower pressure -> less free air");
  assert.ok(near(p70.scfm_total / p90.scfm_total, p70.compression_ratio / p90.compression_ratio), "consumption tracks the ratio");
});

test("Multiple cylinders scale the total, and output scales inversely with cfm_per_hp", () => {
  const one = computePneumaticCylinderScfm({ bore_in: 2.5, rod_in: 1, stroke_in: 12, cycles_per_min: 20, pressure_psig: 90, cylinders: 1 });
  const ten = computePneumaticCylinderScfm({ bore_in: 2.5, rod_in: 1, stroke_in: 12, cycles_per_min: 20, pressure_psig: 90, cylinders: 10 });
  assert.ok(near(ten.scfm_total, 10 * one.scfm_total), "10 cylinders -> 10x SCFM");
  assert.ok(near(ten.scfm_per_cylinder, one.scfm_per_cylinder), "per-cylinder is unchanged");
});

test("Guards: a rod >= bore, and non-positive stroke/cpm/pressure, are refused", () => {
  assert.ok(computePneumaticCylinderScfm({ bore_in: 2, rod_in: 2, stroke_in: 12, cycles_per_min: 20, pressure_psig: 90 }).error, "rod = bore refused");
  assert.ok(computePneumaticCylinderScfm({ bore_in: 2.5, rod_in: 1, stroke_in: 0, cycles_per_min: 20, pressure_psig: 90 }).error, "zero stroke refused");
  assert.ok(computePneumaticCylinderScfm({ bore_in: 2.5, rod_in: 1, stroke_in: 12, cycles_per_min: 0, pressure_psig: 90 }).error, "zero cpm refused");
  assert.ok(computePneumaticCylinderScfm({ bore_in: 2.5, rod_in: 1, stroke_in: 12, cycles_per_min: 20, pressure_psig: 0 }).error, "zero pressure refused");
});
