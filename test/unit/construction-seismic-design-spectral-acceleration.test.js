// ASCE 7-16 §11.4.4/§11.4.5 design spectral accelerations: value-pin
// (calc-construction.js).
//
// computeSeismicDesignSpectralAcceleration site-adjusts the mapped MCER
// accelerations (SMS = Fa*Ss, SM1 = Fv*S1; §11.4.4) and takes two-thirds for the
// design values (SDS = 2/3*SMS, SD1 = 2/3*SM1; §11.4.5). Only the generic bounds
// sweeps drove it; no test pinned the values. These relations are from ASCE 7,
// not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSeismicDesignSpectralAcceleration } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("SMS = Fa*Ss and SM1 = Fv*S1 (§11.4.4)", () => {
  // Site D at S1 0.4: Fa 1.1, Fv 1.9 (the 7-16 value, not 7-10's 1.6).
  const r = computeSeismicDesignSpectralAcceleration({ ss: 1.0, s1: 0.4, fa: 1.1, fv: 1.9 });
  assert.ok(near(r.sms, 1.1 * 1.0), "SMS = Fa*Ss = 1.1");
  assert.ok(near(r.sm1, 1.9 * 0.4), "SM1 = Fv*S1 = 0.76");
});

test("SDS = 2/3*SMS and SD1 = 2/3*SM1 (§11.4.5)", () => {
  const r = computeSeismicDesignSpectralAcceleration({ ss: 1.0, s1: 0.4, fa: 1.1, fv: 1.9 });
  assert.ok(near(r.sds, (2 / 3) * 1.1), "SDS = 2/3*SMS = 0.7333");
  assert.ok(near(r.sd1, (2 / 3) * 0.76), "SD1 = 2/3*SM1 = 0.5067");
  // The design value is exactly two-thirds of the MCER value.
  assert.ok(near(r.sds / r.sms, 2 / 3), "SDS/SMS = 2/3 identity");
  assert.ok(near(r.sd1 / r.sm1, 2 / 3), "SD1/SM1 = 2/3 identity");
});

test("SDS = 2/3*Fa*Ss composed end to end", () => {
  const Ss = 1.5, S1 = 0.6, Fa = 1.0, Fv = 1.7;
  const r = computeSeismicDesignSpectralAcceleration({ ss: Ss, s1: S1, fa: Fa, fv: Fv });
  assert.ok(near(r.sds, (2 / 3) * Fa * Ss), "SDS = 2/3*Fa*Ss");
  assert.ok(near(r.sd1, (2 / 3) * Fv * S1), "SD1 = 2/3*Fv*S1");
});

test("Each output scales linearly with its site coefficient", () => {
  const base = computeSeismicDesignSpectralAcceleration({ ss: 1.0, s1: 0.4, fa: 1.0, fv: 1.0 });
  const dblFa = computeSeismicDesignSpectralAcceleration({ ss: 1.0, s1: 0.4, fa: 2.0, fv: 1.0 });
  assert.ok(near(dblFa.sms, 2 * base.sms), "doubling Fa doubles SMS");
  assert.ok(near(dblFa.sm1, base.sm1), "Fa does not touch SM1");
  const dblFv = computeSeismicDesignSpectralAcceleration({ ss: 1.0, s1: 0.4, fa: 1.0, fv: 2.0 });
  assert.ok(near(dblFv.sm1, 2 * base.sm1), "doubling Fv doubles SM1");
  assert.ok(near(dblFv.sms, base.sms), "Fv does not touch SMS");
});

test("A blank mapped acceleration or a non-positive site coefficient is refused", () => {
  assert.ok(computeSeismicDesignSpectralAcceleration({ ss: 0, s1: 0.4, fa: 1.1, fv: 1.9 }).error, "blank Ss refused");
  assert.ok(computeSeismicDesignSpectralAcceleration({ ss: 1.0, s1: 0, fa: 1.1, fv: 1.9 }).error, "blank S1 refused");
  assert.ok(computeSeismicDesignSpectralAcceleration({ ss: 1.0, s1: 0.4, fa: 0, fv: 1.9 }).error, "zero Fa refused");
  assert.ok(computeSeismicDesignSpectralAcceleration({ ss: 1.0, s1: 0.4, fa: 1.1, fv: 0 }).error, "zero Fv refused");
});
