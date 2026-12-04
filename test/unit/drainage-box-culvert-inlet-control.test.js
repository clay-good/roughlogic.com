// HDS-5 box culvert inlet control: value-pin (calc-drainage.js).
//
// computeBoxCulvertInletControl: A = span * rise, flow factor Q/(A sqrt D) with D = rise, rectangular
//   critical depth dc = (Q^2/(g B^2))^(1/3) capped at the rise, Hc = dc + Vc^2/2g. Only the generic sweeps
//   drove it. The geometry pieces are authored from rectangular open-channel hydraulics, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoxCulvertInletControl as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const G = 32.2;

test("6 x 4 ft box, 150 cfs: A 24, flow factor 3.125, rectangular dc/Vc/Hc", () => {
  const span = 72, rise = 48, Q = 150, B = 6, Dft = 4;
  const A = B * Dft, ff = Q / (A * Math.sqrt(Dft));
  let dc = Math.cbrt(Q * Q / (G * B * B)); if (dc > Dft) dc = Dft;
  const vc = Q / (B * dc), hc = dc + vc * vc / (2 * G);
  const r = compute({ span_in: span, rise_in: rise, flow_cfs: Q, slope: 0.01, config: "wingwall_30_75" });
  assert.ok(near(r.barrel_area_ft2, A), "A = span * rise = 24");
  assert.ok(near(r.flow_factor, ff), "Q/(A sqrt rise) = 3.125");
  assert.ok(near(r.dc_ft, dc), "rectangular critical depth");
  assert.ok(near(r.vc_fps, vc), "Vc = Q/(B dc)");
  assert.ok(near(r.hc_ft, hc), "Hc = dc + Vc^2/2g");
  assert.equal(r.regime, "unsubmerged", "flow factor 3.125 <= 3.5");
});

test("Headwater is HW/D times the rise and never negative", () => {
  const r = compute({ span_in: 72, rise_in: 48, flow_cfs: 150, slope: 0.01, config: "wingwall_30_75" });
  assert.ok(near(r.hw_ft, r.hw_over_d * r.rise_ft), "HW = (HW/D) rise");
  assert.ok(r.hw_ft >= 0, "clamped at zero");
});

test("Guards: non-positive span/rise/flow, unknown config", () => {
  assert.ok(compute({ span_in: 0, rise_in: 48, flow_cfs: 150, slope: 0.01 }).error, "zero span");
  assert.ok(compute({ span_in: 72, rise_in: 0, flow_cfs: 150, slope: 0.01 }).error, "zero rise");
  assert.ok(compute({ span_in: 72, rise_in: 48, flow_cfs: 150, slope: 0.01, config: "nope" }).error, "bad config");
});
