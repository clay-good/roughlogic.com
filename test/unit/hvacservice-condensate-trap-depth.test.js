// Condensate P-trap depth by fan configuration: value-pin (calc-hvacservice.js).
//
// computeCondensateTrapDepth: a draw-through coil sits at negative pan pressure, so the seal leg
//   H = max negative static + 1 in, the outlet leg J = H/2, and the total drop L = H + J + pipe
//   diameter + insulation. A blow-through coil sits at positive pressure: H = total static + 1/2 in
//   and the outlet dimension K = 1/2 in minimum. Only the generic sweeps drove it. The trap geometry
//   is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCondensateTrapDepth } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Draw-through, 1 in w.c. static, 1 in pipe, no insulation -> H 2, J 1, L 4", () => {
  const r = computeCondensateTrapDepth({ configuration: "draw-through", static_pressure_in_wc: 1.0, pipe_diameter_in: 1.0, insulation_in: 0 });
  assert.equal(r.draw, true);
  assert.equal(r.h_in, 2, "H = static + 1 in");
  assert.equal(r.j_in, 1, "J = H / 2");
  assert.equal(r.l_in, 4, "L = H + J + dia + insulation");
  assert.equal(r.k_in, null, "no K leg on draw-through");
});

test("Insulation and pipe diameter add to the total drop L", () => {
  const r = computeCondensateTrapDepth({ configuration: "draw-through", static_pressure_in_wc: 2.0, pipe_diameter_in: 1.25, insulation_in: 0.5 });
  const h = 2.0 + 1, j = (2.0 + 1) / 2;
  assert.equal(r.h_in, h);
  assert.equal(r.j_in, j);
  assert.ok(near(r.l_in, h + j + 1.25 + 0.5), "L includes pipe + insulation");
});

test("Blow-through uses H = static + 1/2 in and a 1/2 in K dimension, no J or L", () => {
  const r = computeCondensateTrapDepth({ configuration: "blow-through", static_pressure_in_wc: 1.0 });
  assert.equal(r.draw, false);
  assert.equal(r.h_in, 1.5, "H = static + 0.5 in");
  assert.equal(r.k_in, 0.5);
  assert.equal(r.j_in, null);
  assert.equal(r.l_in, null);
});

test("Guards: bad configuration, non-positive static or diameter, negative insulation", () => {
  assert.ok(computeCondensateTrapDepth({ configuration: "push-pull", static_pressure_in_wc: 1 }).error, "bad config refused");
  assert.ok(computeCondensateTrapDepth({ configuration: "draw-through", static_pressure_in_wc: 0 }).error, "zero static refused");
  assert.ok(computeCondensateTrapDepth({ configuration: "draw-through", static_pressure_in_wc: 1, pipe_diameter_in: 0 }).error, "zero diameter refused");
  assert.ok(computeCondensateTrapDepth({ configuration: "draw-through", static_pressure_in_wc: 1, insulation_in: -1 }).error, "negative insulation refused");
});
