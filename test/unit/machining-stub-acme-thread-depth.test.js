// Stub Acme (29-deg) thread dimensions: value-pin (calc-machining.js).
//
// computeStubAcmeThreadDepth: the shallower 29-deg form; pitch P = 1/TPI; basic thread height h = 0.3 P
//   (against P/2 for general Acme); basic pitch dia = D - 0.3 P; basic minor = D - 0.6 P; crest flat =
//   P/2 - h tan(14.5 deg) = 0.4224 P. Only the generic sweeps drove it. The Stub Acme form is authored
//   here from ASME B1.8 / Machinery's Handbook, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStubAcmeThreadDepth as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1-5 Stub Acme: P 0.200, depth 0.060, pitch dia 0.940, minor 0.880, crest flat 0.0845", () => {
  const r = compute({ major_dia_in: 1.0, tpi: 5 });
  assert.ok(near(r.pitch_in, 0.2), "1/5");
  assert.ok(near(r.thread_depth_in, 0.3 * 0.2), "0.3 P = 0.060");
  assert.ok(near(r.pitch_dia_in, 1.0 - 0.3 * 0.2), "D - 0.3 P = 0.940");
  assert.ok(near(r.minor_dia_in, 1.0 - 0.6 * 0.2), "D - 0.6 P = 0.880");
  assert.ok(near(r.crest_flat_in, 0.2 / 2 - 0.3 * 0.2 * Math.tan(14.5 * Math.PI / 180)), "P/2 - h tan(14.5)");
  assert.ok(near(r.crest_flat_in, 0.4224 * 0.2, 1e-4), "~0.4224 P = 0.0845");
});

test("The stub depth is shallower than general Acme's P/2 (0.060 vs 0.110 at 1-5)", () => {
  const r = compute({ major_dia_in: 1.0, tpi: 5 });
  assert.ok(r.thread_depth_in < 0.110, "0.3 P < P/2 + 0.010");
});

test("Guards: non-positive diameter/TPI, pitch too coarse for the diameter", () => {
  assert.ok(compute({ major_dia_in: 0, tpi: 5 }).error, "zero diameter refused");
  assert.ok(compute({ major_dia_in: 1, tpi: 0 }).error, "zero TPI refused");
  assert.ok(compute({ major_dia_in: 0.1, tpi: 1 }).error, "minor not positive refused");
});
