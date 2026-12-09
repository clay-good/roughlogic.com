import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// Probing everyday questions, 2026-12-09. A single curated term,
// "how long to charge", targeted ev-charge-time, so it claimed the whole
// "how long to charge <anything>" family for the EV tile -- car batteries,
// deep-cycle batteries, a drill battery. Battery Charge Time already answered
// those: its own description is "how long a charger takes to recharge a 12 V
// car, boat, RV or deep-cycle battery". The broad term is gone and both
// families carry their own terms instead.

// The strongest case: this is Battery Charge Time's OWN worked example, and it
// used to reach the EV tile. Now it reaches the tile and fills both values.
test("a battery and a charger in amps reach Battery Charge Time, filled", async () => {
  const r = await answerQuery({ query: "how long to charge a 100 ah battery with a 10 amp charger" });
  assert.equal(r.id, "battery-charge-time", `reached ${r.id}`);
  assert.equal(Number(r.inputs.battery_ah), 100);
  assert.equal(Number(r.inputs.charger_amps), 10);
});

test("every battery phrasing reaches Battery Charge Time", async () => {
  for (const q of [
    "how long to charge a 12 volt battery",
    "how long to charge a 12v battery",
    "how long to charge a battery",
    "how long to charge a car battery",
    "how long to charge a deep cycle battery",
    "how long to charge a drill battery",
    "how long will it take to charge my battery",
    "battery charging time",
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "battery-charge-time", `${q} reached ${r.id}`);
  }
});

// The EV family kept its route without the broad term doing the work.
test("the EV phrasings still reach EV Charge Time", async () => {
  for (const q of [
    "how long to charge an ev",
    "how long to charge my ev",
    "how long to charge a tesla",
    "how long to charge an electric car",
    "how long to charge my electric car",
    "ev charge time",
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "ev-charge-time", `${q} reached ${r.id}`);
  }
});

// The neighbours the battery terms must not swallow: a DC fast charge is its
// own taper calculation, and the cost of a charge is a different question.
test("fast-charge and charge-cost are untouched", async () => {
  assert.equal((await answerQuery({ query: "ev dc fast charge time" })).id, "ev-dcfc-time");
  assert.equal((await answerQuery({ query: "how much does it cost to charge an electric car" })).id, "ev-charge-cost");
});
