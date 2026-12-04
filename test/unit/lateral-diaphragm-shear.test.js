import test from "node:test";
import assert from "node:assert/strict";
import { computeDiaphragmShear as compute } from "../../calc-lateral.js";

// Expected values authored from the simple-span diaphragm model: a uniform lateral
// load w over span L reacts w L / 2 at each end, the unit shear is that over the
// depth b, the diaphragm moment is w L^2 / 8, and the chord force is the moment
// divided by the depth b.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300 plf over a 100 ft span, 40 ft deep diaphragm", () => {
  const w = 300, L = 100, b = 40;
  const r = compute({ w_plf: 300, l_ft: 100, b_ft: 40 });
  assert.equal(r.v_end_lb, w * L / 2); // 15,000 lb
  assert.equal(r.v_plf, (w * L / 2) / b); // 375 plf
  assert.equal(r.m_ftlb, w * L * L / 8); // 375,000 ft-lb
  assert.equal(r.chord_lb, (w * L * L / 8) / b); // 9,375 lb
  assert.ok(near(r.chord_kip, r.chord_lb / 1000)); // 9.375 kip
});
