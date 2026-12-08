// "HOW MANY KWH DOES A 3 TON AC USE PER DAY" ANSWERS (spec-v2053, 2026-12-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: an air conditioner's tons give its daily kWh", async () => {
  const r = await answerQuery({ query: "how many kwh does a 3 ton ac use per day" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "ac-energy-use");
  assert.equal(r.inputs.tons, 3);
});
