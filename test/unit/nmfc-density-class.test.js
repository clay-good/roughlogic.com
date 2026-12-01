// NMFC density-based freight classification (calc-trucking.js).
//
// NMFC_DENSITY_BRACKETS maps shipment density (lb/ft^3) to an NMFC freight
// class. A mutation screen (docs/table-mutation-screen.md) found most of its
// values held by no test. A wrong breakpoint or class mis-rates a shipment.
//
// Unlike the proprietary commodity classifications, the density scale is the
// published NMFC Item 110 density guideline, so the values are authored here
// from that scale (the 18 standard freight classes 50-500 and their density
// breakpoints), not copied from the code. Each bracket is driven by a 1 ft^3
// carton (12x12x12 in) whose weight equals the target density.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFreightDensity } from "../../calc-trucking.js";

// NMFC Item 110 density scale: [minimum density (pcf), freight class], high to low.
const SCALE = [
  [50, 50], [35, 55], [30, 60], [22.5, 65], [15, 70], [13.5, 77.5], [12, 85],
  [10.5, 92.5], [9, 100], [8, 110], [7, 125], [6, 150], [5, 175], [4, 200],
  [3, 250], [2, 300], [1, 400], [0, 500],
];

// A 1 ft^3 carton weighing `density` lb has exactly that density in lb/ft^3.
const classAtDensity = (density) =>
  computeFreightDensity({ length_in: 12, width_in: 12, height_in: 12, weight_lb: density }).density_class;

test("NMFC Item 110: computeFreightDensity pins every density bracket's class", () => {
  SCALE.forEach(([minPcf, cls], i) => {
    const prev = i === 0 ? minPcf + 20 : SCALE[i - 1][0]; // upper edge of this bracket
    const mid = (minPcf + prev) / 2; // a density inside this bracket
    assert.equal(classAtDensity(mid), cls, `density ${mid} pcf -> class ${cls}`);
    // The bracket is inclusive of its minimum density.
    if (minPcf > 0) assert.equal(classAtDensity(minPcf), cls, `density ${minPcf} pcf (bracket min) -> class ${cls}`);
    // Just below the minimum falls to the next (higher) class.
    if (i + 1 < SCALE.length) {
      assert.equal(classAtDensity(minPcf - 0.01), SCALE[i + 1][1], `density ${minPcf - 0.01} pcf -> class ${SCALE[i + 1][1]}`);
    }
  });
});
