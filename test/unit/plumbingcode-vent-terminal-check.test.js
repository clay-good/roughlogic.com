// Vent terminal screen (IPC 903 / IRC P3103): value-pin (calc-plumbingcode.js).
//
// computeVentTerminalCheck: three independent rules. HEIGHT (IRC P3103.1.1): >= the roof minimum (6 in
//   default, or the number the jurisdiction wrote in) or 6 in above the snow, whichever is greater;
//   84 in where the roof is used as a promenade. FROST CLOSURE (903.2): at a design temp <= 0 F the
//   extension is >= 3 in dia, increased >= 12 in inside the thermal envelope. LOCATION (903.5): not
//   within 10 ft horizontally of an opening unless >= 3 ft above it. Thresholds authored from IPC 903 /
//   IRC P3103, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVentTerminalCheck as compute } from "../../calc-plumbingcode.js";

test("default roof minimum is 6 in; a 6 in terminal clears with no snow", () => {
  const r = compute({ height_above_roof_in: 6, snow_accumulation_in: 0, roof_other_use: "no", design_temp_f: 20, vent_diameter_in: 2, horizontal_to_opening_ft: 20, roof_minimum_in: 6 });
  assert.equal(r.required_height_in, 6, "max(6, 0+6)");
  assert.equal(r.height_ok, true);
  assert.equal(r.frost_zone, false, "20 F > 0");
  assert.equal(r.location_ok, true, "20 ft >= 10 ft");
  assert.equal(r.passes, true);
});

test("snow governs when 6 in over the snow beats the roof minimum", () => {
  const r = compute({ height_above_roof_in: 12, snow_accumulation_in: 10, roof_other_use: "no", design_temp_f: 20, horizontal_to_opening_ft: 20, roof_minimum_in: 6 });
  assert.equal(r.required_height_in, 16, "10 + 6 > 6");
  assert.equal(r.snow_governs, true);
  assert.equal(r.height_ok, false, "12 < 16");
  assert.equal(r.height_deficit_in, 4, "16 - 12");
  assert.equal(r.passes, false);
});

test("a jurisdiction 12 in minimum fails a 6 in terminal", () => {
  const r = compute({ height_above_roof_in: 6, snow_accumulation_in: 0, roof_other_use: "no", design_temp_f: 20, horizontal_to_opening_ft: 20, roof_minimum_in: 12 });
  assert.equal(r.required_height_in, 12);
  assert.equal(r.height_ok, false, "6 < 12");
  assert.equal(r.height_deficit_in, 6);
});

test("a roof in use demands 7 ft (84 in)", () => {
  const ok = compute({ height_above_roof_in: 84, snow_accumulation_in: 0, roof_other_use: "yes", design_temp_f: 20, horizontal_to_opening_ft: 20, roof_minimum_in: 6 });
  assert.equal(ok.required_height_in, 84, "max(84, 6, 6)");
  assert.equal(ok.snow_governs, false, "6 not above the 84 floor");
  assert.equal(ok.height_ok, true);
  const short = compute({ height_above_roof_in: 80, snow_accumulation_in: 0, roof_other_use: "yes", design_temp_f: 20, horizontal_to_opening_ft: 20, roof_minimum_in: 6 });
  assert.equal(short.height_ok, false, "80 < 84");
  assert.equal(short.height_deficit_in, 4);
});

test("snow above the 84 in floor still governs on a used roof", () => {
  const r = compute({ height_above_roof_in: 90, snow_accumulation_in: 100, roof_other_use: "yes", design_temp_f: 20, horizontal_to_opening_ft: 20, roof_minimum_in: 6 });
  assert.equal(r.required_height_in, 106, "100 + 6 > 84");
  assert.equal(r.snow_governs, true);
  assert.equal(r.height_ok, false, "90 < 106");
});

test("frost closure at <= 0 F requires a 3 in diameter and a 12 in increase inside the envelope", () => {
  const small = compute({ height_above_roof_in: 6, design_temp_f: -5, vent_diameter_in: 2, increase_inside_envelope_in: 0, horizontal_to_opening_ft: 20, roof_minimum_in: 6 });
  assert.equal(small.frost_zone, true, "-5 <= 0");
  assert.equal(small.min_diameter_in, 3);
  assert.equal(small.min_increase_depth_in, 12);
  assert.equal(small.diameter_ok, false, "2 < 3");
  assert.equal(small.frost_ok, false);
  const shallow = compute({ height_above_roof_in: 6, design_temp_f: -5, vent_diameter_in: 3, increase_inside_envelope_in: 6, horizontal_to_opening_ft: 20, roof_minimum_in: 6 });
  assert.equal(shallow.diameter_ok, true, "3 >= 3");
  assert.equal(shallow.increase_ok, false, "6 < 12");
  assert.equal(shallow.frost_ok, false);
  const ok = compute({ height_above_roof_in: 6, design_temp_f: -5, vent_diameter_in: 3, increase_inside_envelope_in: 12, horizontal_to_opening_ft: 20, roof_minimum_in: 6 });
  assert.equal(ok.increase_ok, true, "12 >= 12");
  assert.equal(ok.needs_increase, true);
  assert.equal(ok.frost_ok, true);
  assert.equal(ok.passes, true);
});

test("location: within 10 ft of an opening and under 3 ft above it fails", () => {
  const fail = compute({ height_above_roof_in: 6, design_temp_f: 20, horizontal_to_opening_ft: 5, height_above_opening_ft: 0, roof_minimum_in: 6 });
  assert.equal(fail.clears_horizontally, false, "5 < 10");
  assert.equal(fail.clears_vertically, false, "0 < 3");
  assert.equal(fail.location_ok, false);
  assert.equal(fail.passes, false);
  const up = compute({ height_above_roof_in: 6, design_temp_f: 20, horizontal_to_opening_ft: 5, height_above_opening_ft: 3, roof_minimum_in: 6 });
  assert.equal(up.clears_vertically, true, "3 >= 3");
  assert.equal(up.location_ok, true, "the vertical limb rescues it");
});
