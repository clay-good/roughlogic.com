// "What is the diagonal of a 3 by 4 rectangle" needed three fixes to answer at
// all, and each was a general one:
//   1. no curated phrase reached Layout Squaring from the word "diagonal";
//   2. the "A by B" plan reader fills a length and a width, and a geometry tile
//      has neither -- it has "Side a" and "Side b", so the pair filled nothing;
//   3. the compute refused without a mode, though the page's own select opens
//      on "Find diagonal", so the tile's first answer needed no mode at all.
// A sheet of drywall and an inverter for a refrigerator are the plainer kind:
// the tile was there and the phrase was not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { computeLayoutSquaring } from "../../calc-construction.js";

test("a 3 by 4 rectangle answers its diagonal", async () => {
  const r = await answerQuery({ query: "what is the diagonal of a 3 by 4 rectangle" });
  assert.equal(r.status, "OK", JSON.stringify(r).slice(0, 220));
  assert.equal(r.id, "layout-squaring");
  assert.equal(Number(r.inputs.side_a), 3);
  assert.equal(Number(r.inputs.side_b), 4);
  assert.equal(r.result.ideal_diagonal, 5);
});

test("a room's two sides fill the same pair", async () => {
  const r = await answerQuery({ query: "what is the diagonal of a 12 by 16 room" });
  assert.equal(r.status, "OK", JSON.stringify(r).slice(0, 220));
  assert.equal(Number(r.inputs.side_a), 12);
  assert.equal(Number(r.inputs.side_b), 16);
  assert.equal(r.result.ideal_diagonal, 20);
});

test("no mode means the mode the page opens on", () => {
  const r = computeLayoutSquaring({ side_a: 3, side_b: 4 });
  assert.equal(r.error, undefined);
  assert.equal(r.mode, "find-diagonal");
  assert.equal(r.ideal_diagonal, 5);
  // A value outside the set is still refused, rather than coerced.
  assert.match(computeLayoutSquaring({ mode: "squareness", side_a: 3, side_b: 4 }).error, /check-square or find-diagonal/);
});

test("a drywall sheet's weight and an inverter for an appliance reach their tiles", async () => {
  const drywall = await answerQuery({ query: "how much does a sheet of 5/8 drywall weigh" });
  assert.equal(drywall.id, "gypsum-board-weight", `reached ${drywall.id}`);
  const inverter = await answerQuery({ query: "what size inverter for a refrigerator" });
  assert.equal(inverter.id, "inverter-sizing", `reached ${inverter.id}`);
});
