// ASCE 7-22 Ch. 27 MWFRS wall pressure: value-pin (calc-construction.js).
//
// computeWindMwfrsPressure gives the external wall pressures q*G*Cp, each wall's
// design pressure at the internal-pressure sign that maximizes its magnitude
// (ext +/- qh*GCpi), and the NET horizontal pressure ext_ww - ext_lw (the
// internal term cancels, so the story force is insensitive to enclosure). Only
// the generic sweeps drove it. The p = q*G*Cp - qi*(GCpi) form is ASCE 7-22
// Chapter 27, authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindMwfrsPressure } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Enclosed building, qz=qh=25.9 psf, matches the ASCE 7-22 recompute", () => {
  const r = computeWindMwfrsPressure({ qz_psf: 25.9, qh_psf: 25.9, cp_ww: 0.8, cp_lw: -0.5, g_f: 0.85, gcpi: 0.18 });
  const extWw = 25.9 * 0.85 * 0.8;      // 17.612 psf (inward)
  const extLw = 25.9 * 0.85 * -0.5;     // -11.0075 psf (suction)
  const internal = 25.9 * 0.18;          // 4.662 psf
  assert.ok(near(r.p_ww_psf, extWw + internal), "windward worst = ext + internal");
  assert.ok(near(r.p_ww_psf, 22.274), "22.27 psf on the windward wall");
  assert.ok(near(r.p_lw_psf, extLw - internal), "leeward worst = ext - internal (more suction)");
  assert.ok(near(r.p_lw_psf, -15.6695), "-15.67 psf on the leeward wall");
  assert.ok(near(r.p_net_psf, extWw - extLw), "net = windward ext - leeward ext");
  assert.ok(near(r.p_net_psf, 28.6195), "28.62 psf net horizontal");
});

test("The net horizontal pressure cancels the internal term (enclosure-insensitive)", () => {
  const enclosed = computeWindMwfrsPressure({ qz_psf: 25.9, qh_psf: 25.9, cp_ww: 0.8, cp_lw: -0.5, g_f: 0.85, gcpi: 0.18 });
  const partial = computeWindMwfrsPressure({ qz_psf: 25.9, qh_psf: 25.9, cp_ww: 0.8, cp_lw: -0.5, g_f: 0.85, gcpi: 0.55 });
  assert.ok(near(enclosed.p_net_psf, partial.p_net_psf), "GCpi does not change the net story pressure");
  // ...but the individual walls DO change with enclosure.
  assert.ok(partial.p_ww_psf > enclosed.p_ww_psf, "a higher GCpi loads the windward wall more");
  assert.ok(partial.p_lw_psf < enclosed.p_lw_psf, "and the leeward wall more (more negative)");
});

test("External pressures are q*G*Cp and scale with G", () => {
  const r = computeWindMwfrsPressure({ qz_psf: 30, qh_psf: 20, cp_ww: 0.8, cp_lw: -0.5, g_f: 0.85, gcpi: 0 });
  // With GCpi = 0 the reported walls are the bare external pressures.
  assert.ok(near(r.p_ww_psf, 30 * 0.85 * 0.8), "windward ext = qz*G*Cp");
  assert.ok(near(r.p_lw_psf, 20 * 0.85 * -0.5), "leeward ext = qh*G*Cp");
  assert.ok(near(r.p_net_psf, 30 * 0.85 * 0.8 - 20 * 0.85 * -0.5), "net uses each wall's own q");
});

test("Internal pressure uses qh and the GCpi magnitude", () => {
  const r = computeWindMwfrsPressure({ qz_psf: 25.9, qh_psf: 40, cp_ww: 0.8, cp_lw: -0.5, g_f: 0.85, gcpi: 0.18 });
  const internal = 40 * 0.18; // qi = qh
  assert.ok(near(r.p_ww_psf, 25.9 * 0.85 * 0.8 + internal), "internal = qh * GCpi added to the windward wall");
});

test("A positive leeward Cp, out-of-range G, and non-positive q are refused", () => {
  assert.ok(computeWindMwfrsPressure({ qz_psf: 25.9, qh_psf: 25.9, cp_ww: 0.8, cp_lw: 0.5, g_f: 0.85 }).error, "leeward Cp must be negative");
  assert.ok(computeWindMwfrsPressure({ qz_psf: 25.9, qh_psf: 25.9, cp_ww: 0.8, cp_lw: -0.5, g_f: 3 }).error, "G over 2 refused");
  assert.ok(computeWindMwfrsPressure({ qz_psf: 0, qh_psf: 25.9, cp_ww: 0.8, cp_lw: -0.5, g_f: 0.85 }).error, "zero qz refused");
});
