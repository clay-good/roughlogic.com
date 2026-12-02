// IPC Table 909.1 trap-arm maximum length: value-pin + fall-limit mechanics
// (calc-plumbing.js).
//
// TRAP_ARM_MAX_FT is the maximum developed length from a trap weir to its vent,
// by fixture-drain size, from IPC Table 909.1 (distance of fixture trap from
// vent, at the 1/4 in per ft standard slope). The mutation screen (docs/table-
// mutation-screen.md) found most of its values held by no test. Too long a trap
// arm lets the fixture self-siphon and pull the trap seal -- a sewer-gas defect --
// so the lengths are value-pinned to the code table.
//
// computeTrapArm returns table_max_ft (the raw code value) and max_length_ft, the
// lesser of the table and a fall limit that keeps total fall within one pipe
// diameter. At the 1/4 in/ft standard slope that fall limit equals the table for
// every size (the table IS the one-diameter-of-fall rule), which this pins; a
// steeper slope binds below the table and a gentler one lets the table govern.

import { test } from "node:test";
import assert from "node:assert/strict";

import { TRAP_ARM_MAX_FT, computeTrapArm } from "../../calc-plumbing.js";

// IPC Table 909.1 (in): fixture-drain size -> maximum trap-arm length (ft).
const IPC_909_1 = { "1.25": 5, "1.5": 6, "2": 8, "3": 12, "4": 16 };

test("IPC 909.1: the trap-arm table matches the code, directly and through computeTrapArm", () => {
  assert.deepEqual(TRAP_ARM_MAX_FT, IPC_909_1);
  for (const [dia, ft] of Object.entries(IPC_909_1)) {
    assert.equal(computeTrapArm({ pipe_diameter_in: dia }).table_max_ft, ft, `${dia} in -> ${ft} ft`);
  }
});

test("IPC 909.1: at the 1/4 in/ft standard slope the one-diameter fall limit equals the table", () => {
  for (const dia of Object.keys(IPC_909_1)) {
    const r = computeTrapArm({ pipe_diameter_in: dia, slope_in_per_ft: 0.25 });
    assert.ok(Math.abs(r.fall_limited_ft - r.table_max_ft) < 1e-9, `${dia} in: fall limit ${r.fall_limited_ft} != table ${r.table_max_ft}`);
    assert.equal(r.max_length_ft, r.table_max_ft, `${dia} in: max length is the table value at 1/4 in/ft`);
  }
});

test("IPC 909.1: a steeper slope binds below the table; a gentler slope lets the table govern", () => {
  for (const dia of Object.keys(IPC_909_1)) {
    const steep = computeTrapArm({ pipe_diameter_in: dia, slope_in_per_ft: 0.5 });
    assert.ok(steep.max_length_ft < steep.table_max_ft, `${dia} in @ 1/2 in/ft: fall limit should bind below the table`);
    const gentle = computeTrapArm({ pipe_diameter_in: dia, slope_in_per_ft: 0.125 });
    assert.equal(gentle.max_length_ft, gentle.table_max_ft, `${dia} in @ 1/8 in/ft: the table should govern`);
  }
});

test("IPC 909.1: the maximum length rises with pipe diameter", () => {
  const sizes = Object.keys(IPC_909_1).sort((a, b) => Number(a) - Number(b));
  for (let i = 1; i < sizes.length; i++) {
    assert.ok(TRAP_ARM_MAX_FT[sizes[i]] > TRAP_ARM_MAX_FT[sizes[i - 1]], `${sizes[i]} in not longer than ${sizes[i - 1]} in`);
  }
});

test("IPC 909.1: an off-table diameter and a flat slope are refused", () => {
  assert.ok(computeTrapArm({ pipe_diameter_in: 2.5 }).error, "a diameter not in the code table is refused");
  assert.ok(computeTrapArm({ pipe_diameter_in: 2, slope_in_per_ft: 0 }).error, "a flat trap arm is refused");
});
