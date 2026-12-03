// NDS 3.3.3 wood beam stability factor CL: value-pin (calc-construction.js).
//
// computeWoodBeamBending applies the NDS beam stability factor to a solid
// rectangular sawn-lumber bending member (strong-axis): RB = sqrt(le*d/b^2),
// FbE = 1.20*Emin'/RB^2, CL = (1+r)/1.9 - sqrt(((1+r)/1.9)^2 - r/0.95) with
// r = FbE/Fb*, Fb' = Fb*·CL, S = b*d^2/6, M' = Fb'*S. Only the generic sweeps
// drove it. The 1.20, 1.9, and 0.95 constants are the NDS Eq. 3.3-6 values,
// authored here from the standard and recomputed independently of the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodBeamBending } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Independent NDS 3.3.3 recompute from the published formula.
function nds(fbStar, emin, b, d, le) {
  const rb = Math.sqrt((le * d) / (b * b));
  const fbe = (1.20 * emin) / (rb * rb);
  const r = fbe / fbStar;
  const term = (1 + r) / 1.9;
  let cl = term - Math.sqrt(term * term - r / 0.95);
  if (cl > 1) cl = 1;
  const s = (b * d * d) / 6;
  const fbPrime = fbStar * cl;
  return { rb, fbe, r, cl, fbPrime, s, mInlb: fbPrime * s };
}

test("2x12 DF-L example matches the independent NDS 3.3.3 recompute", () => {
  const r = computeWoodBeamBending({ fb_star_psi: 1350, emin_psi: 620000, b_in: 3.5, d_in: 11.25, le_in: 144 });
  const x = nds(1350, 620000, 3.5, 11.25, 144);
  assert.ok(near(r.rb, x.rb), "RB");
  assert.ok(near(r.rb, 11.49977817), "RB = 11.50");
  assert.ok(near(r.fbe_psi, x.fbe), "FbE");
  assert.ok(near(r.ratio, x.r), "FbE/Fb*");
  assert.ok(near(r.cl, x.cl), "CL");
  assert.ok(near(r.cl, 0.98476458, 1e-6), "CL = 0.985");
  assert.ok(near(r.fb_prime_psi, x.fbPrime), "Fb'");
  assert.ok(near(r.m_prime_inlb, x.mInlb), "M' (in-lb)");
  assert.ok(near(r.m_prime_ftlb, x.mInlb / 12), "M' in ft-lb = in-lb / 12");
});

test("Section modulus S = b*d^2/6 for the rectangle", () => {
  const r = computeWoodBeamBending({ fb_star_psi: 1350, emin_psi: 620000, b_in: 3.5, d_in: 11.25, le_in: 144 });
  assert.ok(near(r.s_in3, (3.5 * 11.25 * 11.25) / 6), "b*d^2/6");
  assert.ok(near(r.s_in3, 73.828125), "73.83 in^3");
});

test("A shorter unbraced length raises CL toward 1 (less reduction)", () => {
  // CL from the NDS Euler-type formula approaches 1 as the member gets stockier.
  const short = computeWoodBeamBending({ fb_star_psi: 1350, emin_psi: 620000, b_in: 3.5, d_in: 11.25, le_in: 12 });
  const long = computeWoodBeamBending({ fb_star_psi: 1350, emin_psi: 620000, b_in: 3.5, d_in: 11.25, le_in: 240 });
  assert.ok(short.cl > long.cl, "the better-braced beam keeps more of its Fb*");
  assert.ok(short.cl < 1 && short.cl > 0.99, "near but below the 1.0 ceiling");
  assert.ok(near(short.fb_prime_psi, 1350 * short.cl), "Fb' = Fb* x CL");
});

test("RB above the NDS slenderness limit of 50 is refused", () => {
  // A tall, thin, long member: le=360, d=24, b=1.5 -> RB = sqrt(360*24/2.25) = 61.97 > 50.
  const r = computeWoodBeamBending({ fb_star_psi: 1350, emin_psi: 620000, b_in: 1.5, d_in: 24, le_in: 360 });
  assert.ok(r.error && /50/.test(r.error), "RB > 50 refused");
});

test("Missing or non-positive inputs are refused", () => {
  assert.ok(computeWoodBeamBending({ fb_star_psi: 0, b_in: 3.5, d_in: 11.25, le_in: 144 }).error, "zero Fb* refused");
  assert.ok(computeWoodBeamBending({ fb_star_psi: 1350, b_in: 0, d_in: 11.25, le_in: 144 }).error, "zero breadth refused");
  assert.ok(computeWoodBeamBending({ fb_star_psi: 1350, b_in: 3.5, d_in: 11.25, le_in: 0 }).error, "zero le refused");
});
