// ACI 318-19 T-beam effective flange width: value-pin (calc-concrete.js).
//
// computeTBeamEffectiveFlangeWidth is ACI 318-19 6.3.2.1: the per-side flange
// overhang is the smallest of a flange-thickness multiple (8*hf interior,
// 6*hf edge), half the clear distance to the next web (sw/2), and a clear-span
// fraction (ln/8 interior, ln/12 edge). be = bw + 2*overhang (interior) or
// bw + overhang (edge). Only the generic bounds sweeps drove it; no test pinned
// the values. These are the ACI 6.3.2 limits, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTBeamEffectiveFlangeWidth } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Interior example: sw/2 governs, be = bw + 2 overhang", () => {
  const r = computeTBeamEffectiveFlangeWidth({ bw_in: 12, hf_in: 4, ln_in: 240, sw_in: 48, beam_type: "interior" });
  // min(8*4=32, 48/2=24, 240/8=30) = 24
  assert.ok(near(r.overhang_in, 24), `overhang 24 in, got ${r.overhang_in}`);
  assert.equal(r.governs, "sw/2", "sw/2 governs");
  assert.ok(near(r.be_in, 12 + 2 * 24), "be = bw + 2 overhang = 60 in");
});

test("Interior with a thin flange: 8 hf governs", () => {
  const r = computeTBeamEffectiveFlangeWidth({ bw_in: 12, hf_in: 2, ln_in: 400, sw_in: 100, beam_type: "interior" });
  // min(8*2=16, 100/2=50, 400/8=50) = 16
  assert.ok(near(r.overhang_in, 16), "overhang = 8 hf = 16 in");
  assert.equal(r.governs, "8 hf", "8 hf governs");
  assert.ok(near(r.be_in, 12 + 2 * 16), "be = 44 in");
});

test("Interior with a short span: ln/8 governs", () => {
  const r = computeTBeamEffectiveFlangeWidth({ bw_in: 12, hf_in: 8, ln_in: 160, sw_in: 200, beam_type: "interior" });
  // min(8*8=64, 200/2=100, 160/8=20) = 20
  assert.ok(near(r.overhang_in, 20), "overhang = ln/8 = 20 in");
  assert.equal(r.governs, "ln/8", "ln/8 governs");
  assert.ok(near(r.be_in, 12 + 2 * 20), "be = 52 in");
});

test("Edge beam counts the flange on one side only, with the 6 hf / ln/12 limits", () => {
  const r = computeTBeamEffectiveFlangeWidth({ bw_in: 12, hf_in: 4, ln_in: 240, sw_in: 48, beam_type: "edge" });
  // min(6*4=24, 48/2=24, 240/12=20) = 20
  assert.ok(near(r.overhang_in, 20), "overhang = ln/12 = 20 in");
  assert.equal(r.governs, "ln/12", "ln/12 governs");
  assert.ok(near(r.be_in, 12 + 20), "be = bw + overhang = 32 in (one side)");
});

test("An edge beam's 6 hf cap is tighter than the interior 8 hf", () => {
  const edge = computeTBeamEffectiveFlangeWidth({ bw_in: 12, hf_in: 2, ln_in: 240, sw_in: 100, beam_type: "edge" });
  // min(6*2=12, 100/2=50, 240/12=20) = 12
  assert.ok(near(edge.overhang_in, 12), "edge overhang = 6 hf = 12 in");
  assert.equal(edge.governs, "6 hf", "6 hf governs");
  assert.ok(near(edge.be_in, 12 + 12), "be = 24 in");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeTBeamEffectiveFlangeWidth({ bw_in: 0, hf_in: 4, ln_in: 240, sw_in: 48 }).error, "bw <= 0");
  assert.ok(computeTBeamEffectiveFlangeWidth({ bw_in: 12, hf_in: 0, ln_in: 240, sw_in: 48 }).error, "hf <= 0");
  assert.ok(computeTBeamEffectiveFlangeWidth({ bw_in: 12, hf_in: 4, ln_in: 0, sw_in: 48 }).error, "ln <= 0");
  assert.ok(computeTBeamEffectiveFlangeWidth({ bw_in: 12, hf_in: 4, ln_in: 240, sw_in: 48, beam_type: "corner" }).error, "bad beam type");
});
