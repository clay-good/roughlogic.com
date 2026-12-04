// RF antenna feedline budget vs unity gain: value-pin (calc-stageproduction.js).
//
// computeRfAntennaCableLoss: cable loss = length/100 x loss/100ft; net = amp gain - total loss; unity is
//   -3..+3 dB. Only the generic sweeps drove it. Values authored from the dB budget, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRfAntennaCableLoss as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("150 ft RG-8X-class at 600 MHz (8.8 dB/100ft), 12 dB amp", () => {
  const r = compute({ length_ft: 150, loss_per_100ft_db: 8.8, connectors: 0, amplifier_gain_db: 12 });
  assert.ok(near(r.cable_loss_db, 150 / 100 * 8.8), "13.2 dB cable loss");
  assert.ok(near(r.total_loss_db, 13.2), "no connectors or splitter");
  assert.ok(near(r.net_gain_db, 12 - 13.2), "-1.2 dB net, at unity");
  assert.match(r.verdict, /unity/, "within the -3..+3 window");
});

test("Connectors and a splitter add to the loss", () => {
  const r = compute({ length_ft: 100, loss_per_100ft_db: 5, connectors: 4, loss_per_connector_db: 0.25, splitter_loss_db: 3.5, amplifier_gain_db: 0 });
  assert.ok(near(r.connector_loss_db, 4 * 0.25), "4 connectors at 0.25 dB");
  assert.ok(near(r.total_loss_db, 5 + 1 + 3.5), "cable + connectors + splitter");
});

test("Guards: fractional connector count, non-positive length", () => {
  assert.ok(compute({ length_ft: 150, loss_per_100ft_db: 8.8, connectors: 2.5 }).error, "whole connectors");
  assert.ok(compute({ length_ft: 0, loss_per_100ft_db: 8.8 }).error, "length positive");
});
