// Stage-truss capacity curves: structural invariants (calc-stage.js).
//
// TRUSS_CAPACITY_CURVES holds { span_ft, udl_lb_per_ft } (maximum allowable
// uniform load vs span) for stage trusses, per model. The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test. The
// exact loads come from the manufacturer data sheets, but a longer span always
// carries LESS load, so for each model the allowable UDL strictly decreases as
// the span grows. A transcription error that lets a longer span carry more load
// is non-conservative -- an overload/collapse hazard -- so pinning that
// monotonicity matters even without verifying the absolute loads.

import { test } from "node:test";
import assert from "node:assert/strict";

import { TRUSS_CAPACITY_CURVES } from "../../calc-stage.js";

test("TRUSS_CAPACITY_CURVES: allowable load falls strictly as span grows, for every model", () => {
  const models = Object.keys(TRUSS_CAPACITY_CURVES);
  assert.ok(models.length >= 1, "needs >= 1 truss model");
  for (const model of models) {
    const points = TRUSS_CAPACITY_CURVES[model].points;
    assert.ok(Array.isArray(points) && points.length >= 2, `${model}: needs >= 2 points`);
    for (let i = 0; i < points.length; i++) {
      assert.ok(points[i].udl_lb_per_ft > 0, `${model}: load ${points[i].udl_lb_per_ft} at ${points[i].span_ft} ft not positive`);
      if (i > 0) {
        assert.ok(points[i].span_ft > points[i - 1].span_ft, `${model}: span not strictly increasing at ${points[i].span_ft} ft`);
        assert.ok(points[i].udl_lb_per_ft < points[i - 1].udl_lb_per_ft, `${model}: allowable load does not fall from ${points[i - 1].span_ft} ft (${points[i - 1].udl_lb_per_ft}) to ${points[i].span_ft} ft (${points[i].udl_lb_per_ft})`);
      }
    }
  }
});
