// Carbon monoxide alarm placement (IRC R315/R311): value-pin (calc-construction.js).
//
// computeCoAlarmPlacement applies IRC R315.2 (R311.2 in later IRC): CO alarms are
// required where a fuel-fired appliance is installed OR there is an attached
// garage; the count is one OUTSIDE each separate sleeping area (NOT one per
// bedroom), plus the R315.3 exception of one inside any bedroom that contains a
// fuel-burning appliance, plus an optional per-story amendment (stories - 1, off
// by default because the model code has none). Only the generic sweeps drove it.
// The trigger and count rules are the IRC R315 text, authored here from the
// standard, not read from the module.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoAlarmPlacement } from "../../calc-construction.js";

test("Required where a fuel appliance OR an attached garage is present", () => {
  const fuel = computeCoAlarmPlacement({ sleeping_areas: 2, has_fuel_appliance: "yes", has_attached_garage: "no" });
  assert.equal(fuel.required, true, "a fuel appliance triggers it");
  const garage = computeCoAlarmPlacement({ sleeping_areas: 2, has_fuel_appliance: "no", has_attached_garage: "yes" });
  assert.equal(garage.required, true, "an attached garage triggers it");
  const both = computeCoAlarmPlacement({ sleeping_areas: 2, has_fuel_appliance: "yes", has_attached_garage: "yes" });
  assert.equal(both.required, true, "either one is enough");
});

test("An all-electric house with no attached garage is NOT required and has 0 alarms", () => {
  const r = computeCoAlarmPlacement({ sleeping_areas: 2, has_fuel_appliance: "no", has_attached_garage: "no", bedrooms_with_appliance: 1 });
  assert.equal(r.required, false, "no source -> not required");
  assert.equal(r.required_alarms, 0, "no alarms required");
  assert.equal(r.area_alarms, 0, "no area alarms when not triggered");
  assert.equal(r.bedroom_alarms, 0, "no bedroom alarms when not triggered");
});

test("The count is one per sleeping AREA, not one per bedroom", () => {
  const r = computeCoAlarmPlacement({ sleeping_areas: 2, has_fuel_appliance: "yes", has_attached_garage: "no" });
  assert.equal(r.area_alarms, 2, "one outside each of the 2 sleeping areas");
  assert.equal(r.required_alarms, 2, "2 total, not one per bedroom");
});

test("R315.3 exception adds one alarm inside each bedroom with a fuel-burning appliance", () => {
  const r = computeCoAlarmPlacement({ sleeping_areas: 2, bedrooms_with_appliance: 1, has_fuel_appliance: "yes", has_attached_garage: "no" });
  assert.equal(r.bedroom_alarms, 1, "one inside the bedroom with the appliance");
  assert.equal(r.required_alarms, 2 + 1, "2 area + 1 bedroom = 3");
});

test("The per-story amendment adds (stories - 1), and is off by default", () => {
  const off = computeCoAlarmPlacement({ sleeping_areas: 1, has_fuel_appliance: "yes", stories: 3, per_story_amendment: "no" });
  assert.equal(off.story_alarms, 0, "model code adds nothing per story");
  assert.equal(off.required_alarms, 1, "just the 1 area alarm");
  const on = computeCoAlarmPlacement({ sleeping_areas: 1, has_fuel_appliance: "yes", stories: 3, per_story_amendment: "yes" });
  assert.equal(on.story_alarms, 3 - 1, "3 stories -> 2 added (beyond the first)");
  assert.equal(on.required_alarms, 1 + 2, "1 area + 2 story = 3");
});

test("A single-story house gets no per-story alarms even with the amendment on", () => {
  const r = computeCoAlarmPlacement({ sleeping_areas: 1, has_fuel_appliance: "yes", stories: 1, per_story_amendment: "yes" });
  assert.equal(r.story_alarms, 0, "stories - 1 = 0 for one story");
});

test("Bad yes/no flags, a zero story count, and negative counts are refused", () => {
  assert.ok(computeCoAlarmPlacement({ sleeping_areas: 1, has_fuel_appliance: "maybe" }).error, "bad fuel flag refused");
  assert.ok(computeCoAlarmPlacement({ sleeping_areas: 1, has_fuel_appliance: "yes", stories: 0 }).error, "zero stories refused");
  assert.ok(computeCoAlarmPlacement({ sleeping_areas: -1, has_fuel_appliance: "yes" }).error, "negative area count refused");
  assert.ok(computeCoAlarmPlacement({ sleeping_areas: 1, bedrooms_with_appliance: -1, has_fuel_appliance: "yes" }).error, "negative bedroom count refused");
});
