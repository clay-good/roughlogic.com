// Manufactured-home anchor count: value-pin (calc-floodfight.js).
//
// computeManufacturedHomeAnchorCount: 24 CFR 3285.402 tabulates the maximum tie spacing; the
//   tile places a strap within 2 ft of each end (so the run = length - 4 ft) and fills the
//   middle at no more than that spacing: spaces/side = ceil(run / max-spacing), anchors/side =
//   spaces + 1, total = 2 x anchors/side x sections. Zone I needs no vertical ties. The count
//   arithmetic (the table note's rule) is authored here; the table value is cited, not derived.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeManufacturedHomeAnchorCount as compute } from "../../calc-floodfight.js";

test("Zone I, 14 ft wide, 25 in strap, 82.5 in beam, 60 ft long, 1 section", () => {
  const r = compute({ wind_zone: "I", floor_width_row: "14", home_length_ft: 60, strap_height_row: "25", beam_spacing_row: "82.5", method: "near", sections: 1 });
  // 24 CFR 3285.402 Table 1: this cell tabulates 18 ft 2 in = 218 in.
  assert.equal(r.max_spacing_in, 218, "Table 1 value");
  assert.equal(r.spacing_label, "18 ft 2 in");
  // The count rule from the table note, reproduced from the returned spacing.
  const run = 60 - 4;
  const spaces = Math.ceil(run / (218 / 12) - 1e-9);
  assert.equal(r.run_ft, run, "length - 4 ft (a strap within 2 ft of each end)");
  assert.equal(r.spaces_per_side, spaces, "ceil(run / max-spacing-ft)");
  assert.equal(r.anchors_per_side, spaces + 1);
  assert.equal(r.total_anchors, 2 * (spaces + 1) * 1);
  assert.equal(r.vertical_required, false, "Zone I needs no vertical ties");
});

test("Zones II and III add a vertical tie at every diagonal tie", () => {
  const r = compute({ wind_zone: "II", floor_width_row: "14", home_length_ft: 60, strap_height_row: "25", beam_spacing_row: "82.5", method: "near", sections: 1 });
  assert.equal(r.vertical_required, true);
  assert.equal(r.vertical_ties, r.total_anchors, "one vertical tie per anchor");
});
