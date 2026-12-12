import { test } from "node:test";
import assert from "node:assert/strict";
import { computeHvacEquipmentCircuit } from "../../calc-hvacservice.js";

// NEC 2023 440.12(A)(1) and (B)(2): a condenser's disconnect is rated at least
// 115% of the rated-load current, summed over the compressor and the fan it
// also serves. Values worked by hand from that rule, not read from the code.
test("spec-v2057: NEC 440.12: the disconnect is 115% of the summed rated-load currents", () => {
  // 20 A RLA + 1.5 A fan = 21.5 A x 1.15 = 24.725 A -> a 30 A switch.
  const a = computeHvacEquipmentCircuit({ compressor_rla_A: 20, fan_fla_A: 1.5 });
  assert.ok(Math.abs(a.disconnect_min_A - 24.725) < 1e-9);
  assert.equal(a.disconnect_size_A, 30);
  // 40 A alone = 46 A -> 60 A; the fan is not left out of the sum.
  assert.equal(computeHvacEquipmentCircuit({ compressor_rla_A: 40 }).disconnect_size_A, 60);
  assert.ok(Math.abs(computeHvacEquipmentCircuit({ compressor_rla_A: 40, fan_fla_A: 4 }).disconnect_min_A - 50.6) < 1e-9);
  // Exactly at a rating takes that rating: 52.173913... x 1.15 = 60.
  assert.equal(computeHvacEquipmentCircuit({ compressor_rla_A: 60 / 1.15 }).disconnect_size_A, 60);
  // Past the largest common switch, no size is offered.
  assert.equal(computeHvacEquipmentCircuit({ compressor_rla_A: 1200 }).disconnect_size_A, null);
});
