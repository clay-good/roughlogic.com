import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// A new lens, 2026-12-09: a LONGER curated term that contains a shorter one but
// points elsewhere, where the extra words add no subject at all -- only a
// qualifier or filler. The door takes the longest contained term, so such a
// pair contradicts itself. Eleven existed; most were real distinctions ("total
// effective length" is the duct term, "per day" is a rate). These two were not.

// "roofing nails" pointed at ridge-cap-fasteners, the ACCESSORY tile -- its own
// description calls itself "the two accessories the shingle field takeoff
// leaves open" -- while every natural phrasing went to the field count. The
// bare term is retargeted, and the pound question, which is what that
// accessory tile actually computes, keeps it by a longer term.
test("roofing nails means the field count; by the pound means the accessory tile", async () => {
  for (const q of ["roofing nails", "how many roofing nails", "how many roofing nails do i need"]) {
    assert.equal((await answerQuery({ query: q })).id, "shingle-nails", q);
  }
  for (const q of ["roofing nails by the pound", "nails by the pound", "ridge cap nails", "hip and ridge cap bundles"]) {
    assert.equal((await answerQuery({ query: q })).id, "ridge-cap-fasteners", q);
  }
  // The shingle count itself is a third tile and is untouched.
  assert.equal((await answerQuery({ query: "how many shingles do i need" })).id, "roofing-squares");
});

// "pipe size for" pointed at pipe-velocity, a liquid erosion check, so every
// subject without its own term was asked for gallons per minute. Each of these
// has a tile that states the job. Note steam: the ranker's own top hit was
// condensate-return-sizing, which is the RETURN line -- steam-pipe-velocity is
// what "sizes a steam main", so the target came from the description, not the
// score.
test("steam, hydronic and shop air are sized by their own tiles", async () => {
  assert.equal((await answerQuery({ query: "pipe size for a steam line" })).id, "steam-pipe-velocity");
  assert.equal((await answerQuery({ query: "pipe size for steam" })).id, "steam-pipe-velocity");
  assert.equal((await answerQuery({ query: "pipe size for hydronic heating" })).id, "boiler-pipe-sizing");
  assert.equal((await answerQuery({ query: "pipe size for compressed air" })).id, "compressed-air-pressure-drop");
  for (const q of ["pipe size for a steam line", "pipe size for compressed air", "pipe size for hydronic heating"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.inputs?.flow_gpm, undefined, `${q} was asked for gallons per minute`);
  }
  // Water, drain and sprinkler keep plumbing's own sizing.
  for (const q of ["pipe size for a water line", "pipe size for a drain", "pipe size for a sprinkler"]) {
    assert.equal((await answerQuery({ query: q })).id, "pipe-sizing", q);
  }
});
