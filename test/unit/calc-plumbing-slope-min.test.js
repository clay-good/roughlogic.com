import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSlope } from "../../calc-plumbing.js";

// Worked from IPC 2027 Table 704.1 (identical in 2021): 1/4 in/ft for 2-1/2 in
// and smaller, 1/8 for 3 to 6 in, 1/16 for 8 in and larger.
test("spec-v2060: a pipe size answers the IPC 704.1 minimum slope", () => {
  assert.equal(computeSlope({ pipe_size_in: 4 }).min_in_per_ft, 0.125);
  assert.equal(computeSlope({ pipe_size_in: 2.5 }).min_in_per_ft, 0.25);
  assert.equal(computeSlope({ pipe_size_in: 3 }).min_in_per_ft, 0.125);
  assert.equal(computeSlope({ pipe_size_in: 6 }).min_in_per_ft, 0.125);
  assert.equal(computeSlope({ pipe_size_in: 8 }).min_in_per_ft, 0.0625);
  assert.ok(Math.abs(computeSlope({ pipe_size_in: 2 }).min_percent - 25 / 12) < 1e-9);
  assert.match(computeSlope({ pipe_size_in: 3.5 }).error, /nominal size/);
});

test("spec-v2060: an entered slope is checked against the minimum", () => {
  assert.equal(computeSlope({ rise: 0.125, pipe_size_in: 2 }).meets_minimum, false);
  assert.equal(computeSlope({ rise: 0.125, pipe_size_in: 3 }).meets_minimum, true); // exactly at it
  assert.equal(computeSlope({ rise: 0.25, pipe_size_in: 2 }).meets_minimum, true);
  // No size: the conversion is unchanged and carries no verdict.
  const plain = computeSlope({ rise: 1, run: 4, units: "rise_run" });
  assert.equal(plain.in_per_ft, 3);
  assert.equal(plain.meets_minimum, undefined);
});

test("spec-v2060: a pipe run turns a slope into a total fall", () => {
  assert.equal(computeSlope({ pipe_size_in: 3, length_ft: 40 }).min_fall_in, 5); // 1/8 x 40
  assert.equal(computeSlope({ rise: 0.25, length_ft: 40 }).fall_in, 10);
  const both = computeSlope({ rise: 0.25, pipe_size_in: 4, length_ft: 60 });
  assert.equal(both.fall_in, 15);
  assert.equal(both.min_fall_in, 7.5);
  assert.equal(both.meets_minimum, true);
  assert.match(computeSlope({ pipe_size_in: 4, length_ft: 0 }).error, /greater than 0/);
});
