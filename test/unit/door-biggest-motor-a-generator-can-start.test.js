import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// 2026-12-09. This was the ONE standing miss in measure-alias-door, carried as
// accepted. It was two defects wearing one coat.
//
// 1. answerQuery has a fast path for generator questions: a query naming a
//    generator with one watt figure is answered by generator-sizing. It runs
//    BEFORE the ranker and before the exact-curated-term rule, so nothing
//    downstream could correct it. "max motor a 100 kw generator can start"
//    names a generator and one watt figure, so it was answered by the wrong
//    tile -- and worse, it read the 100 kw as the RUNNING LOAD and asked for
//    starting watts, which is a question about a different job entirely.
// 2. The curated term for it pointed at generator-motor-starting, which is
//    itself the wrong tile: that one computes the generator REQUIRED by a known
//    motor. The question asks the inverse -- the biggest motor a known
//    generator can start -- which is motor-max-hp-for-starting-current, whose
//    description names "a generator's starting kVA" as one of its budgets. The
//    corpus already agreed: every other phrasing in this family
//    ("biggest motor a generator can start") was pointed there all along.

test("the biggest motor a generator can start is not a generator-sizing question", async () => {
  for (const q of [
    "max motor a 100 kw generator can start",
    "largest motor a generator can start",
    "biggest motor my generator can start",
    "largest motor i can start on a generator",
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "motor-max-hp-for-starting-current", `${q} -> ${r.id}`);
  }
});

test("the 100 kw is never read as a running load", async () => {
  const r = await answerQuery({ query: "max motor a 100 kw generator can start" });
  assert.equal(r.inputs?.running_watts, undefined, "the generator's rating is not the load to be served");
});

// The fast path itself must keep working: these ARE generator-sizing questions,
// and the exclusion is narrow enough to leave them alone. "to start a 10 hp
// motor" is a third question again -- sizing a generator for a known motor --
// and still reaches generator-motor-starting.
test("sizing a generator from its loads still reaches generator-sizing", async () => {
  for (const q of [
    "what size generator for a 3500 watt load",
    "what size generator do i need for my house 12000 watts",
    "how big a generator for a 5000 watt well pump",
    "generator size for a 1500 watt heater",
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "generator-sizing", `${q} -> ${r.id}`);
  }
  const sizing = await answerQuery({ query: "what size generator to start a 10 hp motor" });
  assert.equal(sizing.id, "generator-motor-starting");
});
