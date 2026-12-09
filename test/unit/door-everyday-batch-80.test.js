import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// Probing everyday questions at the website ranker, 2026-12-09. Three tiles
// that already answered the question were losing it to a neighbour.

// "how many gallons does my pool hold" was answered by aquarium-volume. The
// tile is pool-volume, whose own description calls gallonage "the input every
// pool dose and heater calculation needs".
test("a pool's gallonage reaches the pool-volume tile", async () => {
  for (const q of ["how many gallons does my pool hold", "gallons in my pool", "how much water does my pool hold"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "pool-volume", `${q} reached ${r.id}`);
  }
});

// ... and must not take the aquarium's own question, which was already right.
test("an aquarium's volume is untouched", async () => {
  const r = await answerQuery({ query: "how many gallons does my aquarium hold" });
  assert.equal(r.id, "aquarium-volume", `reached ${r.id}`);
});

// "how many christmas lights on one circuit" reached multi-load-vd, a voltage
// drop calculation. circuit-capacity-watts answers it literally: its
// description is "how many watts a breaker and circuit can carry, and how many
// lights or devices that is".
test("lights on one circuit reach the circuit-capacity tile", async () => {
  for (const q of ["how many christmas lights on one circuit", "how many lights on one circuit", "how many devices on one circuit"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "circuit-capacity-watts", `${q} reached ${r.id}`);
  }
  // The breaker size is still read out of the question when it is given.
  const r = await answerQuery({ query: "how many watts on a 20 amp circuit" });
  assert.equal(r.id, "circuit-capacity-watts", `reached ${r.id}`);
  assert.equal(Number(r.inputs.breaker_a), 20);
});

// "what size extension cord for a 15 amp tool" was taken by tool-maintenance,
// a maintenance schedule, on the word "tool". Cord gauge is a voltage-drop
// question: the smallest conductor that holds the drop under a target.
test("extension cord gauge reaches the conductor-size tile", async () => {
  for (const q of ["what size extension cord", "extension cord gauge", "what gauge extension cord"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "min-conductor-for-vd", `${q} reached ${r.id}`);
  }
});

// A fixed-wiring run is a different question: it goes to the NEC Table 310.16
// tile, which is where the door already sent it (the website ranker prefers
// wire-ampacity for the same words -- both are conductor sizing, and neither
// is the cord question). Pinned so the cord terms cannot swallow it.
test("a fixed-wiring run still reaches a conductor-sizing tile, not the cord one", async () => {
  const r = await answerQuery({ query: "what size wire for a 50 amp run" });
  assert.equal(r.id, "conductor-size-for-amps", `reached ${r.id}`);
  assert.notEqual(r.id, "min-conductor-for-vd");
  assert.notEqual(r.id, "tool-maintenance");
});
