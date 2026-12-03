// Smoke alarm placement (IRC R314/R310.3): value-pin (calc-construction.js).
//
// computeSmokeAlarmPlacement counts the required alarms (one per sleeping room,
// one outside each sleeping area, one per additional story -- additive) and checks
// the nuisance separations: in IRC 2024 a 10 ft cooking clearance for every sensing
// type (6 ft only where 10 ft would block a required location); in IRC 2021 by
// sensing type (ionization 20, ionization-silencing 10, photoelectric/nuisance-
// listed 6); and at least 3 ft from a bathroom door. Only the generic sweeps drove
// it. Every distance is the IRC value, authored here from the code sections, not
// read from the module.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSmokeAlarmPlacement } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("The alarm count is additive: rooms + sleeping areas + additional stories", () => {
  const r = computeSmokeAlarmPlacement({ sleeping_rooms: 3, sleeping_areas: 1, additional_stories: 1, alarm_type: "ionization", distance_to_cooking_ft: 25 });
  assert.equal(r.required_alarms, 3 + 1 + 1, "3 + 1 + 1 = 5 alarms");
  assert.equal(r.required_alarms, 5, "5 alarms");
});

test("IRC 2021 cooking clearance by sensing type: 20 / 10 / 6 ft", () => {
  const ion = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "ionization", distance_to_cooking_ft: 25, code_edition: "2021" });
  assert.equal(ion.required_cooking_ft, 20, "ionization = 20 ft");
  const sil = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "ionization-silencing", distance_to_cooking_ft: 25, code_edition: "2021" });
  assert.equal(sil.required_cooking_ft, 10, "ionization with silencing = 10 ft");
  const photo = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "photoelectric", distance_to_cooking_ft: 25, code_edition: "2021" });
  assert.equal(photo.required_cooking_ft, 6, "photoelectric = 6 ft");
  const nuis = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "nuisance-listed", distance_to_cooking_ft: 25, code_edition: "2021" });
  assert.equal(nuis.required_cooking_ft, 6, "nuisance-listed = 6 ft");
});

test("IRC 2024 cooking clearance is 10 ft for every type, with a 6 ft exception", () => {
  const ion = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "ionization", distance_to_cooking_ft: 12, code_edition: "2024" });
  assert.equal(ion.required_cooking_ft, 10, "ionization now 10 ft");
  const photo = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "photoelectric", distance_to_cooking_ft: 12, code_edition: "2024" });
  assert.equal(photo.required_cooking_ft, 10, "photoelectric also 10 ft (type no longer matters)");
  assert.equal(ion.exception_min_ft, 6, "6 ft exception floor");
});

test("The 6 ft exception: short of 10 ft but at least 6 ft", () => {
  const within = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "ionization", distance_to_cooking_ft: 8, code_edition: "2024" });
  assert.equal(within.cooking_ok, false, "8 ft is short of the 10 ft rule");
  assert.equal(within.exception_ok, true, "but 8 ft clears the 6 ft exception");
  assert.ok(near(within.cooking_deficit_ft, 2), "2 ft short of 10 ft");
  const under = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "ionization", distance_to_cooking_ft: 5, code_edition: "2024" });
  assert.equal(under.exception_ok, false, "5 ft fails even the 6 ft exception");
});

test("A change of sensing type fixes a 2021 cooking conflict (20 ft ion fails, 6 ft photo passes)", () => {
  const r = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "ionization", distance_to_cooking_ft: 8, code_edition: "2021" });
  assert.equal(r.cooking_ok, false, "ionization needs 20 ft, 8 ft fails");
  assert.equal(r.would_pass_photoelectric, true, "8 ft clears the 6 ft photoelectric rule");
  assert.equal(r.type_would_fix, true, "switching to photoelectric fixes it without moving");
});

test("Bathroom separation is at least 3 ft from the door", () => {
  const ok = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "photoelectric", distance_to_cooking_ft: 25, distance_to_bath_door_ft: 4, code_edition: "2021" });
  assert.equal(ok.bath_ok, true, "4 ft meets the 3 ft minimum");
  const short = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "photoelectric", distance_to_cooking_ft: 25, distance_to_bath_door_ft: 2, code_edition: "2021" });
  assert.equal(short.bath_ok, false, "2 ft is short of 3 ft");
  assert.ok(near(short.bath_deficit_ft, 1), "1 ft short");
  const none = computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "photoelectric", distance_to_cooking_ft: 25, code_edition: "2021" });
  assert.equal(none.bath_ok, null, "no distance entered -> no verdict");
});

test("A bad edition, bad alarm type, and negative inputs are refused", () => {
  assert.ok(computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "ionization", code_edition: "2015" }).error, "bad edition refused");
  assert.ok(computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "laser", code_edition: "2024" }).error, "bad alarm type refused");
  assert.ok(computeSmokeAlarmPlacement({ sleeping_rooms: -1, alarm_type: "ionization", code_edition: "2024" }).error, "negative room count refused");
  assert.ok(computeSmokeAlarmPlacement({ sleeping_rooms: 1, alarm_type: "ionization", distance_to_cooking_ft: -5, code_edition: "2024" }).error, "negative distance refused");
});
