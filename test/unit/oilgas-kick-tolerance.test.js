import test from "node:test";
import assert from "node:assert/strict";
import { computeKickTolerance as compute } from "../../calc-oilgas.js";

// Expected values authored from the single-bubble kick-tolerance method. Mud
// gradient = 0.052 x MW. The shoe holds a fracture pressure 0.052 x shoe_EMW x
// shoe_TVD; the maximum allowable casing pressure (MAASP) is that less the mud
// hydrostatic at the shoe (and any safety margin). Formation pressure =
// 0.052 (MW + kick_intensity) well_TVD. The tallest gas column the open hole can
// hold sets the shoe pressure to its limit; that height becomes a volume at the
// shoe (brought to bottom-hole by Boyle's law) and around the BHA/drill pipe at
// bottom, and the SMALLER is the kick tolerance.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12 ppg mud, 15 ppg shoe, 8000 ft shoe, 12000 ft well, 0.5 ppg kick", () => {
  const MW = 12, shoeEMW = 15, shoeTVD = 8000, wellTVD = 12000, ki = 0.5, gi = 0.1;
  const capDP = 0.05, capBHA = 0.02, bha = 600;
  const mudGrad = 0.052 * MW; // 0.624 psi/ft
  const frac = 0.052 * shoeEMW * shoeTVD; // 6240 psi
  const maasp = frac - mudGrad * shoeTVD; // 1248 psi
  const formation = 0.052 * (MW + ki) * wellTVD; // 7800 psi
  const openHole = wellTVD - shoeTVD; // 4000 ft
  const height = (frac - formation + mudGrad * openHole) / (mudGrad - gi); // 1786.26 ft

  const r = compute({
    mud_weight_ppg: 12, shoe_emw_ppg: 15, shoe_tvd_ft: 8000, well_tvd_ft: 12000,
    kick_intensity_ppg: 0.5, influx_gradient_psi_ft: 0.1,
    annular_capacity_dp_bbl_ft: 0.05, annular_capacity_bha_bbl_ft: 0.02,
    safety_margin_psi: 0, bha_length_ft: 600,
  });
  assert.ok(near(r.fracture_pressure_psi, frac)); // 6240
  assert.ok(near(r.shoe_limit_psi, frac)); // 6240 (no safety margin)
  assert.ok(near(r.maasp_psi, maasp)); // 1248
  assert.ok(near(r.formation_pressure_psi, formation)); // 7800
  assert.ok(near(r.max_influx_height_ft, height)); // 1786.26 ft (< 4000 open hole)
  assert.ok(near(r.max_kick_intensity_ppg, maasp / (0.052 * wellTVD))); // 2.0 ppg
});

test("the smaller of the shoe and bottom volumes governs, via Boyle's law", () => {
  const capDP = 0.05, capBHA = 0.02, bha = 600;
  const r = compute({
    mud_weight_ppg: 12, shoe_emw_ppg: 15, shoe_tvd_ft: 8000, well_tvd_ft: 12000,
    kick_intensity_ppg: 0.5, influx_gradient_psi_ft: 0.1,
    annular_capacity_dp_bbl_ft: 0.05, annular_capacity_bha_bbl_ft: 0.02,
    safety_margin_psi: 0, bha_length_ft: 600,
  });
  const H = r.max_influx_height_ft;
  // At the shoe: height x drill-pipe capacity, scaled to bottom-hole by Boyle.
  assert.ok(near(r.volume_at_shoe_bbl, H * capDP)); // 89.31 bbl
  // The influx height is the limiting height (below the open-hole cap), so the
  // shoe pressure with the influx equals the shoe limit; Boyle scales to bottom.
  assert.ok(near(r.volume_at_shoe_as_shut_in_bbl, r.volume_at_shoe_bbl * r.shoe_limit_psi / r.formation_pressure_psi)); // 71.45
  // At bottom: 600 ft around the BHA, the rest around the drill pipe.
  assert.ok(near(r.volume_at_bottom_bbl, 600 * capBHA + (H - 600) * capDP)); // 71.31
  assert.ok(near(r.kick_tolerance_bbl, Math.min(r.volume_at_shoe_as_shut_in_bbl, r.volume_at_bottom_bbl)));
  assert.equal(r.governed_by, "bottom"); // 71.31 < 71.45
});
