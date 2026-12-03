// Reciprocating compressor displacement: value-pin (calc-refrigerant.js).
//
// computeCompressorDisplacement: swept volume per revolution = (pi/4) bore^2 stroke x cylinders (CID/rev);
//   x RPM for CID/min; / 1728 for CFM. Only the generic sweeps drove it. The swept-volume geometry is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCompressorDisplacement as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 in bore, 1.5 in stroke, 4 cylinders, 1750 RPM -> 18.85 CID/rev, 19.09 CFM", () => {
  const r = compute({ bore_in: 2, stroke_in: 1.5, cylinders: 4, rpm: 1750 });
  assert.ok(near(r.displacement_cid_per_rev, (Math.PI / 4) * 2 * 2 * 1.5 * 4), "(pi/4) b^2 s N");
  assert.ok(near(r.displacement_cid_per_min, r.displacement_cid_per_rev * 1750), "x RPM");
  assert.ok(near(r.displacement_cfm, r.displacement_cid_per_min / 1728), "1728 in^3 per ft^3");
  assert.ok(near(r.displacement_cid_per_rev, 18.8496, 1e-4), "~18.85 CID/rev");
  assert.ok(near(r.displacement_cfm, 19.0895, 1e-4), "~19.1 CFM");
});

test("Displacement is proportional to the square of the bore", () => {
  const small = compute({ bore_in: 2, stroke_in: 1.5, cylinders: 4, rpm: 1750 }).displacement_cid_per_rev;
  const big = compute({ bore_in: 4, stroke_in: 1.5, cylinders: 4, rpm: 1750 }).displacement_cid_per_rev;
  assert.ok(near(big, 4 * small), "double bore -> 4x displacement");
});

test("Guards: non-integer cylinders, non-positive bore/stroke/speed", () => {
  assert.ok(compute({ bore_in: 2, stroke_in: 1.5, cylinders: 3.5, rpm: 1750 }).error, "fractional cylinders refused");
  assert.ok(compute({ bore_in: 0, stroke_in: 1.5, cylinders: 4, rpm: 1750 }).error, "zero bore refused");
  assert.ok(compute({ bore_in: 2, stroke_in: 1.5, cylinders: 4, rpm: 0 }).error, "zero RPM refused");
});
