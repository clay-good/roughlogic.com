// spec-v2032 tow-payload-check, authored from the weight bookkeeping, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTowPayloadCheck } from "../../calc-trucking.js";

test("tow-payload-check: the tongue is payload, the whole trailer is combined weight", () => {
  // 6,000 lb x 12% = 720 lb tongue. Payload 7,000 - 5,000 = 2,000; used 400 + 300 + 720 = 1,420; 580 left.
  // Combined 5,000 + 400 + 300 + 6,000 = 11,700 against 13,000: 1,300 left.
  const r = computeTowPayloadCheck({});
  assert.equal(r.tongue_lb, 720);
  assert.equal(r.payload_capacity_lb, 2000);
  assert.equal(r.payload_used_lb, 1420);
  assert.equal(r.payload_left_lb, 580);
  assert.equal(r.loaded_vehicle_lb, 6420);
  assert.equal(r.combined_lb, 11700);
  assert.equal(r.gcwr_left_lb, 1300);
  // GCWR allows 13,000 - 5,700 = 7,300; payload allows 1,300 / 0.12 = 10,833: GCWR governs.
  assert.equal(r.max_trailer_lb, 7300);
  assert.equal(r.max_trailer_limit, "GCWR");
  assert.equal(r.over_gvwr, false);
  assert.equal(r.over_gcwr, false);
});

test("tow-payload-check: heavy cargo makes the tongue weight the limit and puts the truck over GVWR", () => {
  // 1,000 lb cargo: used 400 + 1,000 + 720 = 2,120 > 2,000, 120 lb over.
  // Payload allows (2,000 - 1,400) / 0.12 = 5,000 lb of trailer.
  const r = computeTowPayloadCheck({ cargo_lb: 1000 });
  assert.equal(r.over_gvwr, true);
  assert.equal(r.payload_left_lb, -120);
  assert.ok(Math.abs(r.max_trailer_lb - 5000) < 1e-9);
  assert.equal(r.max_trailer_limit, "payload (tongue weight)");
  assert.match(r.verdict, /120 lb over its GVWR/);
});

test("tow-payload-check: no trailer leaves the whole GCWR to the truck", () => {
  const r = computeTowPayloadCheck({ trailer_weight_lb: 0 });
  assert.equal(r.tongue_lb, 0);
  assert.equal(r.payload_left_lb, 1300);
});
