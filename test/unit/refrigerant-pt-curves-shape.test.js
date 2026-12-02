// Refrigerant pressure-temperature saturation curves: shape hold (calc-refrigerant.js).
//
// REFRIGERANTS holds each refrigerant's saturation pressure-temperature pairs
// (from manufacturer bulletins), used for superheat/subcooling and charging. The
// mutation screen (docs/table-mutation-screen.md) found 35 of its ~90 numbers
// held by no test. The exact P-T values are manufacturer- and blend-specific and
// need the published bulletins, so they are NOT value-pinned here; this test
// holds the relationship that is thermodynamically required for every refrigerant
// -- the saturation temperature rises monotonically with pressure. That catches a
// transcription error that reverses or scrambles a curve without claiming the
// absolute values are right.

import { test } from "node:test";
import assert from "node:assert/strict";

import { REFRIGERANTS } from "../../calc-refrigerant.js";

test("every refrigerant has a monotonic saturation P-T curve", () => {
  const names = Object.keys(REFRIGERANTS);
  assert.ok(names.length >= 2, "needs >= 2 refrigerants");
  for (const name of names) {
    const pairs = REFRIGERANTS[name].pt_pairs;
    assert.ok(Array.isArray(pairs) && pairs.length >= 2, `${name}: needs >= 2 P-T pairs`);
    for (let i = 0; i < pairs.length; i++) {
      const { pressure_psig: p, temperature_F: t } = pairs[i];
      assert.ok(p > 0, `${name} pair ${i}: pressure ${p} not positive`);
      assert.ok(Number.isFinite(t), `${name} pair ${i}: temperature not finite`);
      if (i > 0) {
        const prev = pairs[i - 1];
        assert.ok(p > prev.pressure_psig, `${name}: pressure not strictly increasing at pair ${i} (${prev.pressure_psig} -> ${p})`);
        assert.ok(t > prev.temperature_F, `${name}: saturation temperature did not rise with pressure at pair ${i} (${prev.temperature_F} -> ${t})`);
      }
    }
  }
});

test("refrigerant saturation temperatures stay in a physically plausible range", () => {
  for (const [name, r] of Object.entries(REFRIGERANTS)) {
    for (const { temperature_F: t } of r.pt_pairs) {
      assert.ok(t >= -80 && t <= 180, `${name}: saturation temperature ${t} F outside -80..180`);
    }
  }
});
