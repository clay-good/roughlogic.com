// ACI 318-19 side-face blowout: value-pin (calc-concrete.js).
//
// computeConcreteAnchorBlowout is ACI 318-19 17.6.4:
// Nsb = 160*ca1*sqrt(Abrg)*lambda*sqrt(f'c) (f'c capped at 10,000 psi), the
// corner factor (1 + ca2/ca1)/4 when ca2 < 3*ca1, and phiNsb = 0.70*Nsbn
// (Condition B). It governs headed cast-in anchors with hef > 2.5*ca1. Only the
// generic bounds sweeps drove it; no test pinned the values. These are the ACI
// 17.6.4 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteAnchorBlowout } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Nsb = 160 ca1 sqrt(Abrg) lambda sqrt(f'c), single edge", () => {
  const r = computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0.654, fc_psi: 4000, embedment_in: 10, perp_edge_in: 0, lambda: 1.0 });
  assert.ok(near(r.nsb_lb, 160 * 3 * Math.sqrt(0.654) * 1.0 * Math.sqrt(4000)), "Nsb formula");
  assert.ok(Math.abs(r.nsb_lb - 24550) < 5, `Nsb ~24,550 lb, got ${r.nsb_lb}`);
  assert.ok(near(r.corner_factor, 1.0), "no corner reduction with ca2 = 0");
  assert.ok(near(r.nsbn_lb, r.nsb_lb), "Nsbn = Nsb when corner factor 1.0");
  assert.ok(near(r.phi_nsb_lb, 0.70 * r.nsbn_lb), "phi 0.70 (Condition B)");
  assert.equal(r.applicable, true, "hef 10 > 2.5*3 = 7.5 -> blowout governs");
});

test("The corner factor (1 + ca2/ca1)/4 applies when ca2 < 3 ca1", () => {
  const atEqual = computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0.654, fc_psi: 4000, embedment_in: 10, perp_edge_in: 3 });
  assert.ok(near(atEqual.corner_factor, (1 + 3 / 3) / 4), "ca2 = ca1 -> 0.5");
  assert.ok(near(atEqual.corner_factor, 0.5), "corner factor 0.5");
  const mid = computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0.654, fc_psi: 4000, embedment_in: 10, perp_edge_in: 4.5 });
  assert.ok(near(mid.corner_factor, (1 + 4.5 / 3) / 4), "ca2 = 4.5 -> 0.625");
  const far = computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0.654, fc_psi: 4000, embedment_in: 10, perp_edge_in: 10 });
  assert.ok(near(far.corner_factor, 1.0), "ca2 >= 3 ca1 -> no reduction");
});

test("sqrt(f'c) is capped at 10,000 psi (17.3.1)", () => {
  const at10k = computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0.654, fc_psi: 10000, embedment_in: 10 });
  const at16k = computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0.654, fc_psi: 16000, embedment_in: 10 });
  assert.ok(near(at16k.nsb_lb, at10k.nsb_lb), "Nsb frozen above f'c = 10,000 psi");
  assert.ok(near(at10k.nsb_lb, 160 * 3 * Math.sqrt(0.654) * Math.sqrt(10000)), "Nsb at the cap");
});

test("Blowout is flagged not-applicable when hef <= 2.5 ca1", () => {
  const r = computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0.654, fc_psi: 4000, embedment_in: 5 });
  assert.equal(r.applicable, false, "hef 5 <= 7.5 -> breakout governs instead");
  assert.ok(r.nsb_lb > 0, "still computed for reference");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteAnchorBlowout({ edge_distance_in: 0, head_bearing_area_in2: 0.654, fc_psi: 4000, embedment_in: 10 }).error, "ca1 <= 0");
  assert.ok(computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0, fc_psi: 4000, embedment_in: 10 }).error, "Abrg <= 0");
  assert.ok(computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0.654, fc_psi: 4000, embedment_in: 10, lambda: 1.5 }).error, "lambda > 1");
  assert.ok(computeConcreteAnchorBlowout({ edge_distance_in: 3, head_bearing_area_in2: 0.654, fc_psi: 4000, embedment_in: 10, perp_edge_in: 2 }).error, "ca2 < ca1 (not the minimum edge)");
});
