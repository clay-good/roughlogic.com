// Manning full-bore pipe capacity: value-pin (calc-drainage.js).
//
// computeManningPipeCapacity is the Manning discharge for a circular pipe
// flowing full: V = (1.486/n)*R^(2/3)*sqrt(S) with hydraulic radius R = D/4 and
// Q = V*(pi/4)*D^2, n from the standard roughness table (PVC 0.009, concrete
// 0.013, corrugated metal 0.024). Only the generic bounds sweeps drove it; no
// test pinned the values. They are the Manning formula and the published
// roughness coefficients, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeManningPipeCapacity } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { d_in: 8, slope: 0.01, material: "concrete" };

test("Roughness n from the standard table (PVC 0.009, concrete 0.013, corrugated 0.024)", () => {
  assert.equal(computeManningPipeCapacity({ ...base, material: "pvc" }).n, 0.009);
  assert.equal(computeManningPipeCapacity({ ...base, material: "concrete" }).n, 0.013);
  assert.equal(computeManningPipeCapacity({ ...base, material: "corrugated_metal" }).n, 0.024);
});

test("Geometry: hydraulic radius R = D/4 and full area A = pi/4 * D^2 (D in feet)", () => {
  const r = computeManningPipeCapacity(base);
  assert.ok(near(r.r_ft, (8 / 12) / 4), "R = D/4");
  assert.ok(near(r.a_ft2, Math.PI * (8 / 12) * (8 / 12) / 4), "A = pi/4 D^2");
});

test("Manning velocity V = (1.486/n)*R^(2/3)*sqrt(S) and Q = V*A", () => {
  const r = computeManningPipeCapacity(base);
  const D = 8 / 12, R = D / 4, A = Math.PI * D * D / 4;
  assert.ok(near(r.v_fps, (1.486 / 0.013) * Math.pow(R, 2 / 3) * Math.sqrt(0.01)), "V formula");
  assert.ok(Math.abs(r.v_fps - 3.462) < 0.005, `~3.46 ft/s, got ${r.v_fps}`);
  assert.ok(near(r.q_cfs, r.v_fps * A), "Q = V A");
  assert.ok(near(r.q_gpm, r.q_cfs * (60 * 1728 / 231)), "cfs -> gpm x 448.83");
});

test("Capacity scales with sqrt(slope): 4x slope -> 2x flow", () => {
  const b = computeManningPipeCapacity(base);
  const steep = computeManningPipeCapacity({ ...base, slope: 0.04 });
  assert.ok(near(steep.q_cfs, 2 * b.q_cfs), "4x S -> 2x Q");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeManningPipeCapacity({ ...base, d_in: 0 }).error, "d <= 0");
  assert.ok(computeManningPipeCapacity({ ...base, slope: 0 }).error, "slope <= 0");
  assert.ok(computeManningPipeCapacity({ ...base, material: "clay" }).error, "unknown material");
});
