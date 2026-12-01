// Backflow-preventer capacity curves: structural invariants (calc-plumbing.js).
//
// BACKFLOW_CURVES holds [flow_gpm, pressure_loss_psi] points read from
// manufacturer capacity charts, by device class and pipe size. The mutation
// screen (docs/table-mutation-screen.md) flagged 178 of its 190 values as held
// by no test -- the single largest survivor. The exact psi figures come from
// the manufacturers' charts (Watts and others) and are not independently
// verifiable here, but every curve has a physically required SHAPE that is:
//   1. flow (the x axis / independent variable) strictly increases along the
//      curve -- the interpolation the tool does requires sorted, distinct flow
//      points;
//   2. pressure loss (y) is non-decreasing with flow -- a device never loses
//      less head as more water passes.
// Pinning the shape catches transcription errors (a mis-keyed point that makes
// flow non-monotonic, or a loss value that dips) without claiming the absolute
// psi values are correct -- those need the manufacturer chart.

import { test } from "node:test";
import assert from "node:assert/strict";

import { BACKFLOW_CURVES } from "../../calc-plumbing.js";

test("BACKFLOW_CURVES: every curve has strictly increasing flow and non-decreasing loss", () => {
  let curves = 0;
  for (const [deviceClass, entry] of Object.entries(BACKFLOW_CURVES)) {
    for (const [size, points] of Object.entries(entry.points)) {
      curves += 1;
      assert.ok(points.length >= 2, `${deviceClass} ${size}": needs >= 2 points`);
      for (let i = 1; i < points.length; i++) {
        const [flow, loss] = points[i];
        const [prevFlow, prevLoss] = points[i - 1];
        assert.ok(flow > prevFlow, `${deviceClass} ${size}": flow not strictly increasing at ${JSON.stringify(points[i])} after ${JSON.stringify(points[i - 1])}`);
        assert.ok(loss >= prevLoss, `${deviceClass} ${size}": loss decreases at ${JSON.stringify(points[i])} after ${JSON.stringify(points[i - 1])}`);
      }
    }
  }
  assert.ok(curves >= 16, `expected at least 16 curves, saw ${curves}`);
});
