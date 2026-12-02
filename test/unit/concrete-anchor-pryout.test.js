// ACI 318-19 concrete anchor pryout: value-pin (calc-concrete.js).
//
// computeConcreteAnchorPryout is ACI 318-19 17.7.3: Vcp = kcp*Ncb, where Ncb is
// the tension-breakout strength (computeConcreteAnchorBreakout), kcp = 1.0 for
// hef < 2.5 in and 2.0 for hef >= 2.5 in, and phiVcp = 0.70*Vcp (Condition B).
// Only the generic bounds sweeps drove it; no test pinned the values. These are
// the ACI 17.7.3 provisions, not read from the code; the passthrough is checked
// against the forward breakout tile.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteAnchorPryout, computeConcreteAnchorBreakout } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { embedment_in: 6, fc_psi: 4000, edge_distance_in: 100, anchor_type: "cast-in", lambda: 1.0, cracking: "cracked" };

test("Vcp = kcp*Ncb with kcp = 2.0 at hef >= 2.5, phiVcp = 0.70 Vcp", () => {
  const r = computeConcreteAnchorPryout(EX);
  assert.equal(r.kcp, 2.0, "kcp = 2.0 for hef = 6 in");
  assert.ok(near(r.vcp_lb, 2.0 * r.ncb_lb), "Vcp = kcp Ncb");
  assert.ok(near(r.phi_vcp_lb, 0.70 * r.vcp_lb), "phi = 0.70 (Condition B)");
});

test("Ncb passes through the forward breakout tile unchanged", () => {
  const r = computeConcreteAnchorPryout(EX);
  const base = computeConcreteAnchorBreakout(EX);
  assert.ok(near(r.ncb_lb, base.ncb_lb), "pryout Ncb == breakout Ncb");
  assert.ok(near(r.vcp_lb, 2.0 * base.ncb_lb), "Vcp = 2.0 * breakout Ncb");
});

test("kcp jumps from 1.0 to 2.0 at hef = 2.5 in", () => {
  const shallow = computeConcreteAnchorPryout({ ...EX, embedment_in: 2.4 });
  const atJump = computeConcreteAnchorPryout({ ...EX, embedment_in: 2.5 });
  assert.equal(shallow.kcp, 1.0, "hef 2.4 -> kcp 1.0");
  assert.equal(atJump.kcp, 2.0, "hef 2.5 -> kcp 2.0");
  assert.ok(near(shallow.vcp_lb, 1.0 * shallow.ncb_lb), "shallow Vcp = 1.0 Ncb");
});

test("Uncracked concrete raises the pryout via the breakout cracking factor", () => {
  const cracked = computeConcreteAnchorPryout({ ...EX, cracking: "cracked" });
  const uncracked = computeConcreteAnchorPryout({ ...EX, cracking: "uncracked" });
  assert.ok(uncracked.vcp_lb > cracked.vcp_lb, "uncracked -> higher Vcp");
});

test("Invalid inputs are refused (propagated from the breakout tile)", () => {
  assert.ok(computeConcreteAnchorPryout({ ...EX, embedment_in: 0 }).error, "hef <= 0");
  assert.ok(computeConcreteAnchorPryout({ ...EX, fc_psi: 0 }).error, "f'c <= 0");
});
