// General-purpose Acme (29-deg) thread dimensions: value-pin (calc-machining.js).
//
// computeAcmeThreadDepth: pitch P = 1/TPI; external thread depth h = P/2 + 0.010 in (0.005 for pitches
//   finer than 10 TPI, per ASME B1.5); basic pitch dia = D - P/2; external minor = D - 2h = D - P - 0.020
//   (0.010 finer); crest flat = 0.3707 P. Only the generic sweeps drove it. The Acme form dimensions are
//   authored here from ASME B1.5 / Machinery's Handbook, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAcmeThreadDepth as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1-5 Acme: P 0.200, depth 0.110, pitch dia 0.900, minor 0.780, crest flat 0.0741", () => {
  const r = compute({ major_dia_in: 1.0, tpi: 5 });
  assert.ok(near(r.pitch_in, 0.2), "1/5");
  assert.ok(near(r.thread_depth_in, 0.2 / 2 + 0.010), "P/2 + 0.010 (coarse)");
  assert.ok(near(r.thread_depth_in, 0.110), "0.110 in");
  assert.ok(near(r.pitch_dia_in, 1.0 - 0.2 / 2), "D - P/2 = 0.900");
  assert.ok(near(r.minor_dia_in, 1.0 - 2 * 0.110), "D - 2h = 0.780");
  assert.ok(near(r.crest_flat_in, 0.3707 * 0.2), "0.3707 P = 0.07414");
});

test("A fine pitch (over 10 TPI) uses the 0.005 in allowance: 1/4-16 minor = 0.1775", () => {
  const r = compute({ major_dia_in: 0.25, tpi: 16 });
  assert.ok(near(r.pitch_in, 1 / 16), "0.0625");
  assert.ok(near(r.thread_depth_in, 1 / 16 / 2 + 0.005), "P/2 + 0.005 (fine)");
  assert.ok(near(r.minor_dia_in, 0.25 - 2 * (1 / 32 + 0.005)), "D - 2h");
  assert.ok(near(r.minor_dia_in, 0.1775), "matches the ASME table maximum");
});

test("Guards: non-positive diameter/TPI, and a pitch too coarse for the diameter", () => {
  assert.ok(compute({ major_dia_in: 0, tpi: 5 }).error, "zero diameter refused");
  assert.ok(compute({ major_dia_in: 1, tpi: 0 }).error, "zero TPI refused");
  assert.ok(compute({ major_dia_in: 0.1, tpi: 2 }).error, "minor not positive refused");
});
