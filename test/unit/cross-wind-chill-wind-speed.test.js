// Wind chill -> wind speed (inverse): value-pin (calc-cross.js).
//
// computeWindChillWindSpeed: inverse of the NWS 2001 wind-chill formula.
//   w = [ (WC - 35.74 - 0.6215 T) / (0.4275 T - 35.75) ]^(1/0.16). Valid for T <= 50 F and a
//   resulting speed of at least 3 mph. Only the generic sweeps drove it. Values authored from the
//   NWS relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindChillWindSpeed as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 F air, -19 F target wind chill", () => {
  const r = compute({ T_F: 5, target_wc_F: -19 });
  const ratio = (-19 - 35.74 - 0.6215 * 5) / (0.4275 * 5 - 35.75);
  assert.ok(near(r.wind_mph, Math.pow(ratio, 1 / 0.16)), "29.76 mph");
});

test("Round-trip against the forward wind-chill formula", () => {
  const r = compute({ T_F: 5, target_wc_F: -19 });
  const w = r.wind_mph;
  const wc = 35.74 + 0.6215 * 5 - 35.75 * Math.pow(w, 0.16) + 0.4275 * 5 * Math.pow(w, 0.16);
  assert.ok(near(wc, -19, 1e-6), "forward of the speed returns -19 F");
});

test("Guards: T above 50 F, target warmer than still air", () => {
  assert.ok(compute({ T_F: 60, target_wc_F: 40 }).error, "formula valid T <= 50 F");
  assert.ok(compute({ T_F: 5, target_wc_F: 10 }).error, "no wind makes it warmer");
});
