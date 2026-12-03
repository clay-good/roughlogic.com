// Wall-cavity drying port/system count (IICRC S500 geometry): value-pin (calc-restoration.js).
//
// computeCavityDryingSystem: bays = ceil(wall_ft x 12 / stud_spacing_in); ports = bays x ports_per_bay;
//   systems = ceil(ports / ports_per_system).
// Only the generic sweeps drove it. The bays-from-length geometry and the two ceilings are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCavityDryingSystem } from "../../calc-restoration.js";

test("32 ft wall, 16 in studs, 1 port/bay, 12 ports/system -> 24 bays, 24 ports, 2 systems", () => {
  const r = computeCavityDryingSystem({ affected_wall_ft: 32, stud_spacing_in: 16, ports_per_bay: 1, ports_per_system: 12 });
  assert.equal(r.bays, Math.ceil(32 * 12 / 16), "bays = ceil(wall_in / spacing)");
  assert.equal(r.bays, 24);
  assert.equal(r.ports, 24 * 1, "ports = bays x ports/bay");
  assert.equal(r.systems, Math.ceil(24 / 12), "systems = ceil(ports / ports-per-system)");
  assert.equal(r.systems, 2);
});

test("A partial bay rounds up, and wider stud spacing means fewer bays", () => {
  const partial = computeCavityDryingSystem({ affected_wall_ft: 33, stud_spacing_in: 16, ports_per_bay: 1, ports_per_system: 12 });
  assert.equal(partial.bays, Math.ceil(33 * 12 / 16), "24.75 -> 25 bays");
  assert.equal(partial.bays, 25);
  const wide = computeCavityDryingSystem({ affected_wall_ft: 32, stud_spacing_in: 24, ports_per_bay: 1, ports_per_system: 12 });
  assert.equal(wide.bays, 16, "24 in on-center: fewer bays than 16 in");
});

test("More ports per bay drives more systems", () => {
  const one = computeCavityDryingSystem({ affected_wall_ft: 32, stud_spacing_in: 16, ports_per_bay: 1, ports_per_system: 12 });
  const two = computeCavityDryingSystem({ affected_wall_ft: 32, stud_spacing_in: 16, ports_per_bay: 2, ports_per_system: 12 });
  assert.equal(two.ports, one.ports * 2, "two ports per bay, twice the ports");
  assert.equal(two.systems, 4, "ceil(48 / 12) = 4");
});

test("Guards: non-positive wall/spacing and a non-integer ports-per-bay", () => {
  assert.ok(computeCavityDryingSystem({ affected_wall_ft: 0, stud_spacing_in: 16, ports_per_bay: 1, ports_per_system: 12 }).error, "zero wall refused");
  assert.ok(computeCavityDryingSystem({ affected_wall_ft: 32, stud_spacing_in: 0, ports_per_bay: 1, ports_per_system: 12 }).error, "zero spacing refused");
  assert.ok(computeCavityDryingSystem({ affected_wall_ft: 32, stud_spacing_in: 16, ports_per_bay: 1.5, ports_per_system: 12 }).error, "fractional ports/bay refused");
});
