import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

// A unit can be SPOKEN as two words: "900 feet per minute" is 900 fpm. The unit
// table has carried "feet per second" since fps was added, but nothing read it
// -- the scanner took "feet" as the unit and the rate pass then demanded a field
// whose own label said "per second". Both spellings were dead, so a duct
// velocity or a pipe velocity read aloud filled nothing (2026-12-08).
test("a velocity spelled out in words fills the velocity box", () => {
  const duct = [
    { d: "diameter_in", l: "Duct inside diameter (in)", k: "number", u: "in", r: 1 },
    { d: "velocity_fpm", l: "Air velocity (fpm)", k: "number", u: "fpm", r: 1 },
  ];
  const r = queryFill("6 inch duct at 900 feet per minute", duct);
  assert.equal(r.filled.diameter_in, "6");
  assert.equal(r.filled.velocity_fpm, "900");

  const pipe = [
    { d: "diameter_in", l: "Pipe inside diameter (in)", k: "number", u: "in", r: 1 },
    { d: "target_velocity_fps", l: "Target velocity (fps)", k: "number", u: "fps", r: 1 },
  ];
  const p = queryFill("water at 8 feet per second in a 4 inch pipe", pipe);
  assert.equal(p.filled.target_velocity_fps, "8");
  assert.equal(p.filled.diameter_in, "4");
});

// The compound only wins when the unit table itself declares it, which is what
// keeps this away from the per-time rates. No unit is spelled "hours per day",
// so "8 hours per day" stays the rate it was.
test("a per-time rate is still a rate, not a unit", () => {
  const rows = [
    { d: "watts", l: "Power draw (W)", k: "number", u: "w", r: 1 },
    { d: "hours_per_day", l: "Hours used per day", k: "number", u: "hr", r: 1 },
  ];
  const r = queryFill("1500 watt heater for 8 hours per day", rows);
  assert.equal(r.filled.watts, "1500");
  assert.equal(r.filled.hours_per_day, "8");
});
