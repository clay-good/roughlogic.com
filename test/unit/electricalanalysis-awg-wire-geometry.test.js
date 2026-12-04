// AWG conductor geometry: value-pin (calc-electricalanalysis.js).
//
// computeAwgWireGeometry: d = 0.005 * 92^((36 - n)/39) inches (aught sizes 1/0..4/0 are n = 0..-3);
//   circular mils = (d in mils)^2; diameter mm = d * 25.4. Only the generic sweeps drove it. Values
//   authored from the AWG defining ratio, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAwgWireGeometry as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const dia = (n) => 0.005 * Math.pow(92, (36 - n) / 39);

test("12 AWG from the defining ratio", () => {
  const r = compute({ awg: "12" });
  const d = dia(12);
  assert.ok(near(r.diameter_in, d), "0.0808 in");
  assert.ok(near(r.diameter_mm, d * 25.4), "mm = in * 25.4");
  assert.ok(near(r.area_cmils, (d * 1000) ** 2), "circular mils = (d in mils)^2 = 6530");
  assert.ok(near(r.area_mm2, Math.PI * (d * 25.4 / 2) ** 2), "metric area pi (d/2)^2");
});

test("4/0 is the defining 0.46 in / 211600 cmil (n = -3)", () => {
  const r = compute({ awg: "4/0" });
  assert.ok(near(r.diameter_in, 0.005 * Math.pow(92, (36 - -3) / 39)), "0.46 in exactly");
  assert.ok(near(r.diameter_in, 0.46), "0.46 in");
  assert.ok(near(r.area_cmils, 460 ** 2), "211600 cmil");
});

test("Each 6-gauge step is close to a 2:1 diameter ratio", () => {
  const a = compute({ awg: "6" });
  const b = compute({ awg: "12" });
  assert.ok(Math.abs(a.diameter_in / b.diameter_in - 2.005) < 0.01, "6 steps ~= 2.005x");
});

test("Guard: invalid gauge", () => {
  assert.ok(compute({ awg: "banana" }).error);
});
