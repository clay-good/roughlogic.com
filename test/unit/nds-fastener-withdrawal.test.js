// NDS 12.2 fastener withdrawal: value-pin (calc-construction.js).
//
// computePullout returns the NDS withdrawal design value for a nail or wood
// screw: W = 1380 * G^2.5 * D for nails (NDS 12.2.3) and W = 2850 * G^2 * D for
// wood screws (NDS 12.2.2), per inch of penetration, where G is the species
// specific gravity (NDS Table 12.3.3A) and D the fastener shank diameter. The
// mutation screen (docs/table-mutation-screen.md) found the existing module test
// only smoke-tests the sign and ordering -- the specific gravities, the shank
// diameters, and the two formula constants were held by no test. A wrong value
// over-states a fastener's pullout capacity (a connection-failure risk), so each
// is pinned here, authored from the NDS and the standard fastener dimensions,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePullout } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// NDS Table 12.3.3A specific gravity, oven-dry.
const G = { "DF-L": 0.50, "SPF": 0.42, "SYP": 0.55, "Hem-Fir": 0.43, "RedwoodOpenGrain": 0.37 };
// Standard common-nail shank diameters (in).
const NAIL_D = { "8d_common": 0.131, "10d_common": 0.148, "16d_common": 0.162, "20d_common": 0.192 };
// Standard wood-screw / lag shank diameters (in).
const SCREW_D = { "#8": 0.164, "#10": 0.190, "#12": 0.216, "1/4": 0.250 };

test("NDS Table 12.3.3A: computePullout reports each species' specific gravity", () => {
  for (const [species, g] of Object.entries(G)) {
    const r = computePullout({ fastener_type: "nail", fastener_size: "16d_common", species, penetration_in: 1 });
    assert.equal(r.specific_gravity, g, `${species} G`);
  }
});

test("Standard shank diameters: computePullout reports each nail and screw diameter", () => {
  for (const [size, d] of Object.entries(NAIL_D)) {
    assert.equal(computePullout({ fastener_type: "nail", fastener_size: size, species: "DF-L", penetration_in: 1 }).diameter_in, d, `nail ${size}`);
  }
  for (const [size, d] of Object.entries(SCREW_D)) {
    assert.equal(computePullout({ fastener_type: "screw", fastener_size: size, species: "DF-L", penetration_in: 1 }).diameter_in, d, `screw ${size}`);
  }
});

test("NDS 12.2.3: nail withdrawal is 1380 * G^2.5 * D per inch, over every species", () => {
  for (const [species, g] of Object.entries(G)) {
    const D = NAIL_D["16d_common"];
    const r = computePullout({ fastener_type: "nail", fastener_size: "16d_common", species, penetration_in: 1 });
    assert.ok(near(r.withdrawal_per_inch_lb, 1380 * Math.pow(g, 2.5) * D), `${species} nail W`);
  }
});

test("NDS 12.2.2: wood-screw withdrawal is 2850 * G^2 * D per inch (not the nail formula)", () => {
  const g = G["SYP"];
  const D = SCREW_D["#10"];
  const r = computePullout({ fastener_type: "screw", fastener_size: "#10", species: "SYP", penetration_in: 1 });
  assert.ok(near(r.withdrawal_per_inch_lb, 2850 * g * g * D), "screw W = 2850 G^2 D");
  // The screw constant is distinct from the nail constant: at equal G and D the
  // screw formula is not a scalar multiple of the nail formula (different G power).
  const nail = computePullout({ fastener_type: "nail", fastener_size: "16d_common", species: "SYP", penetration_in: 1 });
  assert.ok(Math.abs(r.withdrawal_per_inch_lb / nail.withdrawal_per_inch_lb - (2850 * g * g * D) / (1380 * Math.pow(g, 2.5) * NAIL_D["16d_common"])) < 1e-9);
});

test("NDS withdrawal scales with the penetration depth", () => {
  const r = computePullout({ fastener_type: "nail", fastener_size: "16d_common", species: "DF-L", penetration_in: 1.5 });
  assert.ok(near(r.total_withdrawal_lb, r.withdrawal_per_inch_lb * 1.5), "total = per-inch * penetration");
});

test("computePullout refuses an unknown species, type, size, and a negative penetration", () => {
  assert.ok(computePullout({ fastener_type: "nail", fastener_size: "16d_common", species: "Balsa", penetration_in: 1 }).error);
  assert.ok(computePullout({ fastener_type: "staple", fastener_size: "16d_common", species: "DF-L", penetration_in: 1 }).error);
  assert.ok(computePullout({ fastener_type: "nail", fastener_size: "99d_common", species: "DF-L", penetration_in: 1 }).error);
  assert.ok(computePullout({ fastener_type: "nail", fastener_size: "16d_common", species: "DF-L", penetration_in: -1 }).error);
});
