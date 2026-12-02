// Azimuth / quadrant-bearing conversion: value-pin (calc-survey.js).
//
// computeAzimuthBearing converts between an azimuth (0-360 deg clockwise from
// north) and a quadrant bearing (N/S, 0-90 deg, E/W): first quadrant N az E,
// second S (180 - az) E, third S (az - 180) W, fourth N (360 - az) W, and the
// reverse. Only the generic bounds sweeps drove it; no test pinned the quadrant
// rules. Values are the surveying definitions, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAzimuthBearing } from "../../calc-survey.js";

const a2b = (azimuth_deg) => computeAzimuthBearing({ mode: "azimuth_to_bearing", azimuth_deg });
const b2a = (quadrant, quadrant_angle_deg) => computeAzimuthBearing({ mode: "bearing_to_azimuth", quadrant, quadrant_angle_deg });

test("Azimuth -> bearing: each quadrant maps by its own rule", () => {
  // Q1 NE: angle = azimuth.
  assert.deepEqual([a2b(30).quadrant, a2b(30).quadrant_angle_deg], ["NE", 30]);
  // Q2 SE: angle = 180 - azimuth.
  assert.deepEqual([a2b(138.5).quadrant, a2b(138.5).quadrant_angle_deg], ["SE", 41.5]);
  // Q3 SW: angle = azimuth - 180.
  assert.deepEqual([a2b(225).quadrant, a2b(225).quadrant_angle_deg], ["SW", 45]);
  // Q4 NW: angle = 360 - azimuth.
  assert.deepEqual([a2b(315).quadrant, a2b(315).quadrant_angle_deg], ["NW", 45]);
});

test("Bearing -> azimuth inverts each quadrant rule", () => {
  assert.equal(b2a("NE", 30).azimuth_deg, 30, "NE: az = angle");
  assert.equal(b2a("SE", 41.5).azimuth_deg, 180 - 41.5, "SE: az = 180 - angle");
  assert.equal(b2a("SW", 45).azimuth_deg, 180 + 45, "SW: az = 180 + angle");
  assert.equal(b2a("NW", 45).azimuth_deg, 360 - 45, "NW: az = 360 - angle");
});

test("Azimuth -> bearing -> azimuth round-trips", () => {
  for (const az of [12.25, 95, 177, 203.5, 318]) {
    const b = a2b(az);
    assert.equal(b2a(b.quadrant, b.quadrant_angle_deg).azimuth_deg, az, `round-trip ${az}`);
  }
});

test("The cardinal azimuths read as due N/E/S/W", () => {
  assert.equal(a2b(0).bearing_label, "due North");
  assert.equal(a2b(90).bearing_label, "due East");
  assert.equal(a2b(180).bearing_label, "due South");
  assert.equal(a2b(270).bearing_label, "due West");
  // 360 wraps to 0 (due North), not a separate direction.
  assert.equal(a2b(360).azimuth_deg, 0, "360 -> 0");
});

test("Out-of-range and malformed inputs are refused", () => {
  assert.ok(a2b(-1).error, "azimuth < 0");
  assert.ok(a2b(361).error, "azimuth > 360");
  assert.ok(computeAzimuthBearing({ mode: "azimuth_to_bearing", azimuth_deg: null }).error, "blank azimuth");
  assert.ok(b2a("NE", 91).error, "bearing angle > 90");
  assert.ok(b2a("NNE", 45).error, "bad quadrant");
  assert.ok(computeAzimuthBearing({ mode: "sideways", azimuth_deg: 45 }).error, "bad mode");
});
