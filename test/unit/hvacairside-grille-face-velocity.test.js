// Grille face velocity / sizing: value-pin (calc-hvacairside.js).
//
// computeGrilleFaceVelocity: velocity mode V_face = cfm/(A_gross x free-area ratio); size mode
//   A_gross = cfm/(V_target x ratio). Hart & Cooley face-velocity bands. Authored from the free-area
//   relation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGrilleFaceVelocity as compute } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Velocity mode: 600 cfm through 2 ft^2 gross at 0.75 free area = 400 fpm", () => {
  const r = compute({ mode: "velocity", cfm: 600, A_gross_ft2: 2, ratio: 0.75 });
  assert.ok(near(r.V_face, 600 / (2 * 0.75)), "cfm / free area = 400 fpm");
  assert.match(r.band, /400-500/);
});

test("Size mode: 600 cfm at a 500 fpm target needs 1.6 ft^2 gross", () => {
  const r = compute({ mode: "size", cfm: 600, V_target: 500, ratio: 0.75 });
  assert.ok(near(r.A_gross_req_ft2, 600 / (500 * 0.75)), "1.6 ft^2");
  assert.ok(near(r.A_gross_req_in2, 600 / (500 * 0.75) * 144), "230.4 in^2");
});

test("Guards: free-area ratio out of (0,1], nonpositive cfm", () => {
  assert.ok(compute({ mode: "velocity", cfm: 600, A_gross_ft2: 2, ratio: 1.5 }).error, "ratio in (0,1]");
  assert.ok(compute({ mode: "velocity", cfm: 0, A_gross_ft2: 2, ratio: 0.75 }).error, "cfm > 0");
});
