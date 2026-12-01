// ISO 266 octave-band center frequencies: value hold (calc-stage.js).
//
// SPL_OCTAVE_BANDS_HZ is the list of octave-band center frequencies the SPL /
// room-acoustics tile sums over. The mutation screen
// (docs/table-mutation-screen.md) found 5 of its 7 values held by no test. These
// are the ISO 266 (ANSI S1.11) nominal preferred octave centers, each exactly
// double the band below it; the tile uses the 125 Hz .. 8 kHz span.
//
// Expected values are authored from ISO 266, not copied from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { SPL_OCTAVE_BANDS_HZ } from "../../calc-stage.js";

// ISO 266 nominal octave-band centers, 125 Hz through 8 kHz.
const ISO_266 = [125, 250, 500, 1000, 2000, 4000, 8000];

test("ISO 266: octave-band centers match the standard", () => {
  assert.deepEqual(SPL_OCTAVE_BANDS_HZ, ISO_266);
});

test("ISO 266: each band is exactly one octave (2x) above the one below", () => {
  for (let i = 1; i < SPL_OCTAVE_BANDS_HZ.length; i++) {
    assert.equal(
      SPL_OCTAVE_BANDS_HZ[i],
      2 * SPL_OCTAVE_BANDS_HZ[i - 1],
      `band ${SPL_OCTAVE_BANDS_HZ[i]} Hz is not 2x the band below (${SPL_OCTAVE_BANDS_HZ[i - 1]} Hz)`,
    );
  }
});
