// NEC 210.52(C) countertop receptacle count: value-pin (calc-electricalfield.js).
//
// computeCountertopReceptacleCount: each wall space >=12 in needs ceil(L/48); NEC 2020 island = 1 +
//   ceil((area-9)/18); NEC 2023 requires none at islands. Only the generic sweeps drove it. Values
//   authored from NEC 210.52(C), not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCountertopReceptacleCount as compute } from "../../calc-electricalfield.js";

test("A 96 in wall space needs 2 receptacles (ceil(96/48))", () => {
  const r = compute({ spaces: [{ length_in: 96 }], islands: [], nec_edition: "2023" });
  assert.equal(r.wall_receptacles, 2);
  assert.equal(r.island_receptacles_required, 0, "NEC 2023 requires none at islands");
});

test("NEC 2020: a 30 sq ft island needs 1 + ceil((30-9)/18) = 3", () => {
  const r = compute({ spaces: [{ length_in: 96 }], islands: [{ area_sqft: 30 }], nec_edition: "2020" });
  assert.equal(r.island_receptacles_required, 3);
  assert.equal(r.total_required, 2 + 3, "wall + island");
});

test("A wall space under 12 in gets no receptacle", () => {
  const r = compute({ spaces: [{ length_in: 10 }], islands: [], nec_edition: "2023" });
  assert.equal(r.wall_receptacles, 0);
  assert.equal(r.narrow_count, 1);
});

test("Guards: bad edition, too many islands", () => {
  assert.ok(compute({ spaces: [], islands: [], nec_edition: "2017" }).error, "bad edition");
  assert.ok(compute({ spaces: [], islands: [1, 2, 3, 4, 5, 6, 7], nec_edition: "2020" }).error, "> 6 islands");
});
