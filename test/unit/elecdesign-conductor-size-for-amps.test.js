// spec-v2017 conductor-size-for-amps. Expected sizes are read from NEC 2023
// Table 310.16 (values unchanged from 2020), 110.14(C)(1), and 240.4(D), not
// from the code under test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeConductorSizeForAmps as compute } from "../../calc-elecdesign.js";

const size = (x) => compute(x).size;

test("60 C column at 100 A or less: 15 A 14 AWG, 20 A 12 AWG, 30 A 10 AWG, 40 A 8 AWG, 50 A 6 AWG Cu", () => {
  assert.equal(size({ load_a: 15 }), "14 AWG");
  assert.equal(size({ load_a: 20 }), "12 AWG");
  assert.equal(size({ load_a: 30 }), "10 AWG");
  assert.equal(size({ load_a: 40 }), "8 AWG");
  assert.equal(size({ load_a: 50 }), "6 AWG");
  assert.equal(compute({ load_a: 40 }).column_c, 60);
});

test("240.4(D) holds a small conductor to its breaker even where its 75 C ampacity is higher", () => {
  // 12 AWG Cu is 25 A at 75 C but limited to a 20 A device; 14 AWG is 20 A but limited to 15 A.
  assert.equal(size({ load_a: 25, termination_c: "75" }), "10 AWG");
  assert.equal(size({ load_a: 20, termination_c: "75" }), "12 AWG");
  assert.equal(size({ load_a: 16, termination_c: "75" }), "12 AWG");
  assert.equal(compute({ load_a: 20 }).ocpd_max_a, 20);
  // Aluminum 10 AWG is 30 A at 75 C but limited to 25 A.
  assert.equal(size({ load_a: 30, material: "aluminum", termination_c: "75" }), "8 AWG");
  assert.equal(compute({ load_a: 60 }).ocpd_max_a, null);
});

test("75 C column: 100 A is 3 AWG Cu or 1 AWG Al; 200 A is 3/0 Cu or 250 kcmil Al", () => {
  assert.equal(size({ load_a: 100, termination_c: "75" }), "3 AWG");
  assert.equal(size({ load_a: 100, material: "aluminum", termination_c: "75" }), "1 AWG");
  assert.equal(size({ load_a: 200 }), "3/0 AWG");
  assert.equal(size({ load_a: 200, material: "aluminum" }), "250 kcmil");
  assert.equal(compute({ load_a: 101 }).column_c, 75);
});

test("auto at exactly 100 A reads the 60 C column: 1 AWG Cu (110 A)", () => {
  const r = compute({ load_a: 100 });
  assert.equal(r.size, "1 AWG");
  assert.equal(r.table_ampacity_a, 110);
});

test("every row is reachable and the table is monotone in each column", () => {
  for (const material of ["copper", "aluminum"]) {
    for (const t of ["60", "75"]) {
      let last = 0;
      for (let a = 1; a <= 380; a++) {
        const r = compute({ load_a: a, material, termination_c: t });
        if (r.error) { assert.match(r.error, /500 kcmil/); break; }
        assert.ok(r.table_ampacity_a >= a && r.table_ampacity_a >= last, `${material} ${t} ${a}`);
        last = r.table_ampacity_a;
      }
    }
  }
});

test("guards: material, termination, and load", () => {
  assert.ok(compute({ material: "silver" }).error);
  assert.ok(compute({ termination_c: "90" }).error);
  assert.ok(compute({ load_a: 0 }).error);
  assert.match(compute({ load_a: 311, material: "aluminum", termination_c: "75" }).error, /parallel/);
});
