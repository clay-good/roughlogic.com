// Escalator handling capacity: value-pin (calc-specialtytrades.js).
//
// computeEscalatorCapacity: a conveyor throughput. steps/hr = 3600 x (speed_fpm/60) / (step_depth_in/12);
//   theoretical pph = steps/hr x persons/step; practical = theoretical x loading factor; units needed
//   = ceil(design flow / practical). Expected values authored from that published relation, not read
//   from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEscalatorCapacity as compute } from "../../calc-specialtytrades.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 in unit at 100 fpm, 16 in step, 2 persons/step, 0.6 loading, 8000 pph design", () => {
  const r = compute({ speed_fpm: 100, step_depth_in: 16, persons_per_step: 2, loading_factor: 0.6, weight_per_person_lb: 150, design_flow_pph: 8000 });
  const steps = 3600 * (100 / 60) / (16 / 12);
  assert.ok(near(r.steps_per_hour, steps), "3600 x speed / step depth = 4500 steps/hr");
  assert.ok(near(r.theoretical_pph, steps * 2), "x persons/step = 9000 pph");
  assert.ok(near(r.practical_pph, steps * 2 * 0.6), "x loading factor = 5400 pph");
  assert.equal(r.units_needed, 2, "ceil(8000 / 5400) = 2 at the practical rate");
  assert.equal(r.units_theoretical, 1, "ceil(8000 / 9000) = 1 if theoretical were believed");
  assert.ok(near(r.step_load_lb, 2 * 150), "persons/step x weight = 300 lb");
  assert.equal(r.understated, true, "the theoretical figure understates how many units are needed");
});

test("a 24 in step at the same speed carries one person and halves practical capacity", () => {
  const r = compute({ speed_fpm: 100, step_depth_in: 16, persons_per_step: 1, loading_factor: 0.6, weight_per_person_lb: 150, design_flow_pph: 0 });
  assert.ok(near(r.practical_pph, 4500 * 1 * 0.6), "2700 pph, half the two-abreast case");
  assert.equal(r.units_needed, 0, "no design flow entered");
});
