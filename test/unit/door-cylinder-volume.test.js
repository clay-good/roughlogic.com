// "CUBIC FEET OF A CYLINDER 2 FT DIAMETER 4 FT TALL" ANSWERS (spec-v2049,
// 2026-12-08): no calculator turned a plain diameter and height into a volume,
// and a radius now fills a diameter box with twice its value.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: cylinder volume from a diameter or a radius", async () => {
  for (const q of ["cubic feet of a cylinder 2 ft diameter 4 ft tall", "volume of a cylinder radius 1 ft height 4 ft"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "cylinder-volume", q);
    assert.ok(Math.abs(r.result.cubic_feet - 4 * Math.PI) < 1e-9, q);
  }
  const tank = await answerQuery({ query: "how many gallons in a round tank 6 ft diameter 5 ft tall" });
  assert.equal(tank.id, "cylinder-volume");
  assert.ok(Math.abs(tank.result.gallons - Math.PI * 9 * 5 * 1728 / 231) < 1e-9);
});
