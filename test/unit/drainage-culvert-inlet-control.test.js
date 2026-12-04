// HDS-5 circular culvert inlet control: value-pin (calc-drainage.js).
//
// computeCulvertInletControl: barrel area A = pi D^2/4, flow factor Q/(A sqrt D), critical depth from the
//   circular-segment Froude = 1 condition, Hc = dc + Vc^2/2g. Only the generic sweeps drove it. The
//   geometry pieces (area, flow factor, dc, Hc) are authored from HDS-5 hydraulics, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCulvertInletControl as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const G = 32.2;

// independent circular critical depth: bisect g A^3 = Q^2 T on the segment angle
function circCritical(Dft, Q) {
  const areaOf = (th) => (Dft * Dft / 8) * (th - Math.sin(th));
  const topOf = (th) => Dft * Math.sin(th / 2);
  let lo = 1e-9, hi = 2 * Math.PI * (1 - 1e-9);
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (G * Math.pow(areaOf(m), 3) - Q * Q * topOf(m) < 0) lo = m; else hi = m; }
  const th = (lo + hi) / 2, ac = areaOf(th);
  const dc = (Dft / 2) * (1 - Math.cos(th / 2)), vc = Q / ac;
  return { dc, hc: dc + vc * vc / (2 * G) };
}

test("36 in barrel, 150 cfs: area pi D^2/4, flow factor Q/(A sqrt D), critical depth/head", () => {
  const Din = 36, Q = 150, Dft = 3;
  const A = Math.PI * Dft * Dft / 4, ff = Q / (A * Math.sqrt(Dft));
  const { dc, hc } = circCritical(Dft, Q);
  const r = compute({ diameter_in: Din, flow_cfs: Q, slope: 0.01, config: "concrete_groove_headwall" });
  assert.ok(near(r.barrel_area_ft2, A), "A = pi D^2/4");
  assert.ok(near(r.flow_factor, ff), "flow factor Q/(A sqrt D)");
  assert.ok(near(r.dc_ft, dc), "circular critical depth");
  assert.ok(near(r.hc_ft, hc), "Hc = dc + Vc^2/2g");
  assert.equal(r.submerged, ff >= 4.0, "flow factor 12.25 -> submerged");
});

test("Headwater is HW/D times D and never negative", () => {
  const r = compute({ diameter_in: 36, flow_cfs: 150, slope: 0.01, config: "concrete_groove_headwall" });
  assert.ok(near(r.hw_ft, r.hw_over_d * r.d_ft), "HW = (HW/D) D");
  assert.ok(r.hw_ft >= 0, "clamped at zero");
});

test("Guards: slope beyond 0.5, non-positive diameter/flow", () => {
  assert.ok(compute({ diameter_in: 36, flow_cfs: 150, slope: 0.7 }).error, "slope > 0.5");
  assert.ok(compute({ diameter_in: 0, flow_cfs: 150, slope: 0.01 }).error, "zero diameter");
  assert.ok(compute({ diameter_in: 36, flow_cfs: 0, slope: 0.01 }).error, "zero flow");
});
