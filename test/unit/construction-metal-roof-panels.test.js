// Metal roof panel takeoff: value-pin (calc-construction.js).
//
// computeMetalRoofPanels counts panels by net coverage width
// (ceil(eave_ft*12 / net_in)), the on-slope plane area (eave*length), the
// roofing squares (area/100), and the fasteners (ceil(squares*per_sq)). Only
// the generic sweeps drove it. The 12 in/ft, the 100 sq ft "square", and the
// coverage-by-net-width rule are authored here from the MCA/MRA takeoff
// convention, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMetalRoofPanels } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 ft eave of 36 in panels, 18 ft long, matches the takeoff", () => {
  const r = computeMetalRoofPanels({ eave_width_ft: 40, panel_length_ft: 18, panel_net_in: 36, fasteners_per_sq: 80 });
  // 40 ft * 12 / 36 in = 13.33 -> 14 panels.
  assert.equal(r.panels, 14, "ceil(480/36) = 14 panels");
  assert.ok(near(r.total_panel_lf, 14 * 18), "total linear feet = panels * length");
  assert.ok(near(r.total_panel_lf, 252), "252 lf");
  assert.ok(near(r.plane_area_ft2, 40 * 18), "plane area = eave * on-slope length");
  assert.ok(near(r.plane_area_ft2, 720), "720 sq ft");
  assert.ok(near(r.squares, 720 / 100), "squares = area / 100");
  assert.ok(near(r.squares, 7.2), "7.2 squares");
  assert.equal(r.fasteners, 576, "ceil(7.2 * 80) = 576");
});

test("Coverage is counted on the NET width, and an exact fit does not round up", () => {
  // 9 ft * 12 / 36 in = exactly 3 panels; the epsilon keeps it from becoming 4.
  const exact = computeMetalRoofPanels({ eave_width_ft: 9, panel_length_ft: 10, panel_net_in: 36 });
  assert.equal(exact.panels, 3, "exactly 3 panels, not 4");
  // A hair wider needs another panel.
  const over = computeMetalRoofPanels({ eave_width_ft: 9.5, panel_length_ft: 10, panel_net_in: 36 });
  assert.equal(over.panels, 4, "9.5 ft spills into a fourth panel");
});

test("A narrower net coverage needs more panels for the same eave", () => {
  const wide = computeMetalRoofPanels({ eave_width_ft: 30, panel_length_ft: 12, panel_net_in: 36 }).panels;
  const narrow = computeMetalRoofPanels({ eave_width_ft: 30, panel_length_ft: 12, panel_net_in: 24 }).panels;
  assert.equal(wide, 10, "30 ft / 36 in = 10 panels");
  assert.equal(narrow, 15, "30 ft / 24 in = 15 panels");
});

test("Fasteners round up from the squares at the given density", () => {
  // area 50x20 = 1000 sq ft = 10 squares; 10 * 80 = 800 fasteners (exact).
  const r = computeMetalRoofPanels({ eave_width_ft: 50, panel_length_ft: 20, panel_net_in: 36, fasteners_per_sq: 80 });
  assert.ok(near(r.squares, 10), "10 squares");
  assert.equal(r.fasteners, 800, "10 * 80 = 800");
  // A fractional square still rounds the fastener count up.
  const partial = computeMetalRoofPanels({ eave_width_ft: 41, panel_length_ft: 20, panel_net_in: 36, fasteners_per_sq: 80 });
  assert.ok(near(partial.squares, 8.2), "8.2 squares");
  assert.equal(partial.fasteners, 656, "ceil(8.2 * 80) = 656");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeMetalRoofPanels({ eave_width_ft: 0, panel_length_ft: 18 }).error, "zero eave refused");
  assert.ok(computeMetalRoofPanels({ eave_width_ft: 40, panel_length_ft: 0 }).error, "zero length refused");
  assert.ok(computeMetalRoofPanels({ eave_width_ft: 40, panel_length_ft: 18, panel_net_in: 0 }).error, "zero net width refused");
  assert.ok(computeMetalRoofPanels({ eave_width_ft: 40, panel_length_ft: 18, fasteners_per_sq: 0 }).error, "zero fastener density refused");
});
