// Indoor/outdoor spore ratio clearance screen (IICRC S520): value-pin (calc-restoration.js).
//
// computeSporeIoRatio: io_ratio = indoor / outdoor; pass = 1 only when ratio <= 1 AND no
//   water-damage marker genus is elevated indoors; otherwise 0.
// Only the generic sweeps drove it. The indoor/outdoor ratio and the both-conditions pass rule
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSporeIoRatio } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("800 indoor vs 1500 outdoor, no marker -> ratio 0.53, supportable", () => {
  const r = computeSporeIoRatio({ indoor_spores_m3: 800, outdoor_spores_m3: 1500, indoor_marker: 0 });
  assert.ok(near(r.io_ratio, 800 / 1500), "ratio = indoor / outdoor");
  assert.ok(near(r.io_ratio, 0.5333333333333333));
  assert.equal(r.pass, 1, "at/below outdoor with no marker");
});

test("The same ratio FAILS the screen when a water-damage marker is elevated indoors", () => {
  const r = computeSporeIoRatio({ indoor_spores_m3: 800, outdoor_spores_m3: 1500, indoor_marker: 1 });
  assert.ok(near(r.io_ratio, 0.5333333333333333), "ratio unchanged");
  assert.equal(r.pass, 0, "a marker genus fails regardless of the ratio");
});

test("Indoor above outdoor (ratio > 1) fails even with no marker", () => {
  const r = computeSporeIoRatio({ indoor_spores_m3: 2000, outdoor_spores_m3: 1500, indoor_marker: 0 });
  assert.ok(near(r.io_ratio, 2000 / 1500), "ratio 1.33");
  assert.equal(r.pass, 0, "indoor over outdoor fails");
});

test("Guards: a negative indoor count and a non-positive outdoor control", () => {
  assert.ok(computeSporeIoRatio({ indoor_spores_m3: -1, outdoor_spores_m3: 1500 }).error, "negative indoor refused");
  assert.ok(computeSporeIoRatio({ indoor_spores_m3: 800, outdoor_spores_m3: 0 }).error, "zero outdoor control refused");
});
