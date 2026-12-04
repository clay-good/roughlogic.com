// Medical gas system demand (NFPA 99): value-pin (calc-gas.js).
//
// computeMedgasDemand: connected = stations x per-station flow; design = connected x diversity factor.
//   Authored from the connected-load x diversity method, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMedgasDemand as compute } from "../../calc-gas.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 stations at 1 scfm, 0.75 diversity", () => {
  const r = compute({ stations: 10, per_station_scfm: 1, diversity: 0.75 });
  assert.ok(near(r.connected_scfm, 10), "10 * 1");
  assert.ok(near(r.design_scfm, 7.5), "10 * 0.75");
});

test("full diversity leaves design equal to connected", () => {
  const r = compute({ stations: 8, per_station_scfm: 2, diversity: 1 });
  assert.ok(near(r.connected_scfm, 16), "8 * 2");
  assert.ok(near(r.design_scfm, 16), "no diversity reduction");
});
