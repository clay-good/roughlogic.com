// Guy-wire tension: value-pin (calc-riggingfield.js).
//
// computeGuyWireTension: single down-guy statics. A guy attached H_a up the mast and anchored lead L away sits
//   at theta = arctan(H_a / L) above horizontal. To resist a horizontal top load H it carries tension H /
//   cos(theta) (always more than the load), and it adds a mast download H x tan(theta) and an equal anchor
//   uplift. Expected values authored from the statics, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGuyWireTension as compute } from "../../calc-riggingfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500 lb load, 20 ft up, 20 ft lead: a 45 degree guy", () => {
  const r = compute({ horizontal_load_lb: 500, attachment_height_ft: 20, anchor_lead_ft: 20 });
  assert.ok(near(r.guy_angle_deg, 45), "arctan(20/20) = 45 deg");
  assert.ok(near(r.guy_tension_lb, 500 / Math.cos(Math.PI / 4)), "H/cos(45) = 707.1 lb");
  assert.ok(near(r.mast_download_lb, 500 * Math.tan(Math.PI / 4)), "H x tan(45) = 500 lb");
  assert.ok(near(r.anchor_uplift_lb, r.mast_download_lb), "anchor uplift equals mast download");
});

test("a steeper guy (short lead) drives tension and download up", () => {
  const r = compute({ horizontal_load_lb: 500, attachment_height_ft: 20, anchor_lead_ft: 10 });
  const theta = Math.atan(20 / 10);
  assert.ok(near(r.guy_angle_deg, theta * 180 / Math.PI), "arctan(2) = 63.4 deg");
  assert.ok(near(r.mast_download_lb, 500 * Math.tan(theta)), "download ~1,000 lb, roughly double");
  assert.ok(r.mast_download_lb > 999 && r.mast_download_lb < 1001, "a 2:1 guy roughly doubles the download");
});
