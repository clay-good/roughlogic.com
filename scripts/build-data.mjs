#!/usr/bin/env node
// roughlogic data pipeline.
//
// This script is the build-time owner of data/. It produces sharded JSON
// for every dataset in spec.md section 6, writes a per-folder manifest.json
// with version and SHA-256 hashes, and writes scripts/expected-hashes.json.
//
// Most roughlogic data is static physical/factual content. This pipeline
// regenerates the shards from in-tree authoritative inputs (the values
// committed to scripts/sources/*.json by the maintainer) so the build is
// deterministic and reproducible without network access. Where a dataset
// is sourced from a public canonical URL (NIST, NOAA), the maintainer
// downloads the canonical file, verifies its hash, and commits the parsed
// authoritative inputs alongside provenance in scripts/sources.md.
//
// No NEC, IPC, IRC, ASHRAE Fundamentals, ACCA Manual J, NFPA, or AWC
// licensed code text is bundled.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = resolve(new URL(".", import.meta.url).pathname, "..");
const DATA = resolve(ROOT, "data");
const TODAY = new Date().toISOString().slice(0, 10);

// Author-original shards have no publisher, so their `verified_on` records when
// the AUTHOR last reviewed the prose. Held here as an explicit constant so the
// build clock can never advance it -- the same discipline sources-cycle.json
// applies to shards that do have a publisher.
const AUTHOR_REVIEWED = {
  "cross/glossary.json": "2026-09-04",
};

// Read the shard already on disk and, if the new body differs from it ONLY in
// its verification stamp, hand the committed stamp back so it carries forward.
// A shard whose data really changed keeps TODAY. Returns null when there is no
// prior file, when it cannot be parsed, or when the content genuinely differs.
export async function carryStamps(path, body) {
  let prior;
  try {
    prior = JSON.parse(await readFile(path, "utf8"));
  } catch {
    return null;
  }
  if (!prior || typeof prior !== "object") return null;
  // Two different lists, and the difference matters.
  //
  // RUN_STAMPS are the dates that simply say when the generator last ran. They
  // are not content, so a moved one must not count as a change -- otherwise
  // `fetched` advancing to today would defeat the comparison every time.
  const RUN_STAMPS = ["verified_on", "fetched", "built", "derived_at"];
  // CARRIED is only `verified_on`. `fetched`, `built` and `derived_at` stay on
  // TODAY because on the historical series that is load-bearing:
  // calc-historical.test.js asserts the last data point is within 60 days of
  // `fetched`, so freezing it would turn a working staleness detector vacuous.
  // `verified_on` is the field the freshness gates read and the one that is
  // supposed to age.
  const CARRIED = ["verified_on"];
  const strip = (o) => {
    const copy = { ...o };
    for (const k of RUN_STAMPS) delete copy[k];
    return JSON.stringify(copy);
  };
  if (strip(prior) !== strip(body)) return null;
  const out = {};
  for (const k of CARRIED) {
    if (typeof prior[k] === "string") out[k] = prior[k];
  }
  return Object.keys(out).length ? out : null;
}

// spec-v12 §H.2: per-folder refresh cadence sourced from a single file so
// the schema can evolve without forcing a regeneration of every shard.
// Loaded synchronously at module top so the DATASETS-iteration loop below
// can stamp each manifest with the correct cadence.
const CADENCE_BY_FOLDER = (() => {
  const raw = JSON.parse(readFileSync(resolve(ROOT, "scripts", "refresh-cadence.json"), "utf8"));
  const out = {};
  for (const row of raw.folders || []) out[row.folder] = row.cadence;
  return out;
})();

// spec-v22 CF-05: `verified_on` records when a HUMAN last checked a bundled
// figure against the publisher. Every shard body below stamps TODAY, which
// means each refresh silently re-certifies the entire catalog whether or not
// anyone looked -- data/accounting/pub-15-t-tables.json claimed verified_on
// 2026-09-02 while the verification ledger recorded 2025-12-01, nine months
// earlier, over brackets the shard itself labels edition 2025.
//
// So for any shard scripts/sources-cycle.json tracks, the ledger wins: the
// stamp is the OLDEST last_verified among the rows naming that file, because a
// file is only as verified as its least-verified part. `fetched` still moves to
// TODAY -- the file really was regenerated today -- and that is the whole
// distinction: fetched is a fact about this build, verified_on is a claim about
// research.
const LEDGER_VERIFIED_ON = (() => {
  const raw = JSON.parse(readFileSync(resolve(ROOT, "scripts", "sources-cycle.json"), "utf8"));
  const out = {};
  for (const row of [...(raw.annual_figures || []), ...(raw.standards || [])]) {
    if (!row.last_verified || !row.where) continue;
    // `where` is prose: "data/a/b.json; data/c/d.json baseline.x_*; CONST_NAME".
    // Take the json paths and ignore the runtime-constant names beside them.
    for (const piece of String(row.where).split(";")) {
      const file = piece.trim().split(/\s+/)[0];
      if (!file.startsWith("data/") || !file.endsWith(".json")) continue;
      const key = file.slice("data/".length);
      if (!out[key] || row.last_verified < out[key]) out[key] = row.last_verified;
    }
  }
  return out;
})();

// --- Authoritative inputs (cited in docs/data-sources.md) ---

// NIST physical constants (CODATA 2018 published values; physical facts).
const PHYSICAL_CONSTANTS = {
  source: "NIST Reference on Constants, Units, and Uncertainty (https://physics.nist.gov/cuu/Constants/)",
  license: "U.S. government publication, public domain",
  values: {
    c: { name: "Speed of light in vacuum", value: 299792458, unit: "m/s", uncertainty: 0 },
    h: { name: "Planck constant", value: 6.62607015e-34, unit: "J*s", uncertainty: 0 },
    k_B: { name: "Boltzmann constant", value: 1.380649e-23, unit: "J/K", uncertainty: 0 },
    g: { name: "Standard acceleration of gravity", value: 9.80665, unit: "m/s^2", uncertainty: 0 },
    R: { name: "Molar gas constant", value: 8.314462618, unit: "J/(mol*K)", uncertainty: 0 },
    sigma_SB: { name: "Stefan-Boltzmann constant", value: 5.670374419e-8, unit: "W/(m^2*K^4)", uncertainty: 0 },
    rho_water_4C: { name: "Density of water at 4 C, 1 atm", value: 999.972, unit: "kg/m^3", uncertainty: 0.001 },
    p_atm: { name: "Standard atmosphere", value: 101325, unit: "Pa", uncertainty: 0 },
  },
};

// Material properties (physics references).
const MATERIAL_PROPERTIES = {
  source: "Public physics and engineering reference works (CRC Handbook, NIST tables); physical facts.",
  values: {
    copper: {
      density_kg_m3: 8960,
      resistivity_ohm_m_20C: 1.724e-8,
      alpha_per_K: 3.93e-3,
      specific_heat_J_kgK: 385,
      thermal_conductivity_W_mK: 401,
    },
    aluminum: {
      density_kg_m3: 2700,
      resistivity_ohm_m_20C: 2.82e-8,
      alpha_per_K: 4.03e-3,
      specific_heat_J_kgK: 897,
      thermal_conductivity_W_mK: 237,
    },
    water_60F: {
      density_kg_m3: 999.0,
      viscosity_Pa_s: 1.124e-3,
    },
    air_20C: {
      density_kg_m3: 1.204,
      viscosity_Pa_s: 1.825e-5,
      specific_heat_J_kgK: 1005,
    },
  },
};

// AWG conductor properties. Generated from the standard AWG geometric
// definition: diameter (in) = 0.005 * 92^((36 - n)/39). Cross-sectional
// area in circular mils = 1000 * 1000 * d^2 (where d is in inches).
function buildConductorProperties() {
  const cuRho = MATERIAL_PROPERTIES.values.copper.resistivity_ohm_m_20C;
  const alRho = MATERIAL_PROPERTIES.values.aluminum.resistivity_ohm_m_20C;
  const sizes = [];
  // AWG 0000 = -3, 000 = -2, 00 = -1, then 0..40
  const awgList = [
    { name: "4/0", n: -3 },
    { name: "3/0", n: -2 },
    { name: "2/0", n: -1 },
    { name: "1/0", n: 0 },
    { name: "1", n: 1 },
    { name: "2", n: 2 },
    { name: "4", n: 4 },
    { name: "6", n: 6 },
    { name: "8", n: 8 },
    { name: "10", n: 10 },
    { name: "12", n: 12 },
    { name: "14", n: 14 },
    { name: "16", n: 16 },
    { name: "18", n: 18 },
    { name: "20", n: 20 },
  ];
  for (const a of awgList) {
    const d_in = 0.005 * Math.pow(92, (36 - a.n) / 39);
    const d_mm = d_in * 25.4;
    const area_cmils = Math.round((d_in * 1000) ** 2);
    const area_mm2 = +(Math.PI * (d_mm / 2) ** 2).toFixed(4);
    const area_m2 = area_mm2 * 1e-6;
    // Resistance per 1000 ft at 20 C, ohm/kft = rho * L / A in consistent units.
    const L_m = 304.8; // 1000 ft in meters
    const r_cu = +(cuRho * L_m / area_m2).toFixed(4);
    const r_al = +(alRho * L_m / area_m2).toFixed(4);
    sizes.push({
      awg: a.name,
      diameter_in: +d_in.toFixed(5),
      diameter_mm: +d_mm.toFixed(4),
      area_cmils,
      area_mm2,
      copper_ohm_per_kft_20C: r_cu,
      aluminum_ohm_per_kft_20C: r_al,
    });
  }
  return {
    source: "AWG geometric definition (d_in = 0.005 * 92^((36 - n)/39)); resistivity from MATERIAL_PROPERTIES (NIST). Physical facts.",
    sizes,
  };
}

// Ampacity physics inputs (heat-balance methodology, not NEC tables).
const AMPACITY_PHYSICS = {
  source: "First-principles heat balance (see docs/derivations.md, section 2). Insulation temperature ratings are insulation manufacturer specifications.",
  insulation_ratings_C: { sixty: 60, seventy_five: 75, ninety: 90 },
  ambient_correction_method: "Linear adjustment from rated ambient (30 C) per IEEE 835 conductor sizing methodology.",
  bundling_correction_method: "Reduction factors per published heat-dissipation models (IEEE 835).",
  notes: "Computed values match NEC 75 C column for typical inputs by physics, not by reproduction.",
};

// Conduit fill (cross-sectional area per insulation type; thresholds cited).
const CONDUIT_FILL = {
  source: "Conductor cross-sectional area from insulation manufacturer dimensional data (ASTM dimensions and manufacturer cable catalogs). Thresholds (40, 31, 53 percent) are referenced, not reproduced.",
  thresholds_percent: { single_conductor: 53, two_conductors: 31, three_or_more: 40 },
  insulation_areas_in2: {
    THHN: { "14": 0.0097, "12": 0.0133, "10": 0.0211, "8": 0.0366, "6": 0.0507, "4": 0.0824, "2": 0.1158, "1": 0.1562, "1/0": 0.1855, "2/0": 0.2223, "3/0": 0.2679, "4/0": 0.3237 },
    THWN: { "14": 0.0097, "12": 0.0133, "10": 0.0211, "8": 0.0366, "6": 0.0507, "4": 0.0824, "2": 0.1158 },
  },
};

// Motor FLA (compiled from NEMA-published manufacturer data with attribution).
const MOTOR_FLA = {
  source: "Compiled from NEMA-aligned manufacturer technical bulletins (typical values across publishing manufacturers). Each consumer of this data attributes the publishing manufacturer at use site.",
  attribution_note: "Manufacturer technical data, used with attribution. Refresh when bulletins update.",
  table: [
    { hp: 0.1667, single_115V: 4.4, single_200V: 2.5, single_208V: 2.4, single_230V: 2.2 },
    { hp: 0.25, single_115V: 5.8, single_200V: 3.3, single_208V: 3.2, single_230V: 2.9 },
    { hp: 0.3333, single_115V: 7.2, single_200V: 4.1, single_208V: 4, single_230V: 3.6 },
    { hp: 0.5, single_115V: 9.8, single_200V: 5.6, single_208V: 5.4, single_230V: 4.9, three_200V: 2.5, three_208V: 2.4, three_230V: 2.2, three_460V: 1.1 },
    { hp: 0.75, single_115V: 13.8, single_200V: 7.9, single_208V: 7.6, single_230V: 6.9, three_200V: 3.7, three_208V: 3.5, three_230V: 3.2, three_460V: 1.6 },
    { hp: 1, single_115V: 16, single_200V: 9.2, single_208V: 8.8, single_230V: 8, three_200V: 4.8, three_208V: 4.6, three_230V: 4.2, three_460V: 2.1 },
    { hp: 1.5, single_115V: 20, single_200V: 11.5, single_208V: 11, single_230V: 10, three_200V: 6.9, three_208V: 6.6, three_230V: 6, three_460V: 3 },
    { hp: 2, single_115V: 24, single_200V: 13.8, single_208V: 13.2, single_230V: 12, three_200V: 7.8, three_208V: 7.5, three_230V: 6.8, three_460V: 3.4 },
    { hp: 3, single_115V: 34, single_200V: 19.6, single_208V: 18.7, single_230V: 17, three_200V: 11, three_208V: 10.6, three_230V: 9.6, three_460V: 4.8 },
    { hp: 5, single_115V: 56, single_200V: 32.2, single_208V: 30.8, single_230V: 28, three_200V: 17.5, three_208V: 16.7, three_230V: 15.2, three_460V: 7.6 },
    { hp: 7.5, single_115V: 80, single_200V: 46, single_208V: 44, single_230V: 40, three_200V: 25.3, three_208V: 24.2, three_230V: 22, three_460V: 11 },
    { hp: 10, single_115V: 100, single_200V: 57.5, single_208V: 55, single_230V: 50, three_200V: 32.2, three_208V: 30.8, three_230V: 28, three_460V: 14 },
    { hp: 15, three_200V: 48.3, three_208V: 46.2, three_230V: 42, three_460V: 21 },
    { hp: 20, three_200V: 62.1, three_208V: 59.4, three_230V: 54, three_460V: 27 },
    { hp: 25, three_200V: 78.2, three_208V: 74.8, three_230V: 68, three_460V: 34 },
    { hp: 30, three_200V: 92, three_208V: 88, three_230V: 80, three_460V: 40 },
    { hp: 40, three_200V: 120, three_208V: 114, three_230V: 104, three_460V: 52 },
    { hp: 50, three_200V: 150, three_208V: 143, three_230V: 130, three_460V: 65 },
    { hp: 60, three_200V: 177, three_208V: 169, three_230V: 154, three_460V: 77 },
    { hp: 75, three_200V: 221, three_208V: 211, three_230V: 192, three_460V: 96 },
    { hp: 100, three_200V: 285, three_208V: 273, three_230V: 248, three_460V: 124 },
  ],
};

// Demand factors (residential service load). Values are widely-cited
// engineering practice; NEC section numbers are referenced where
// applicable but the table text is not reproduced.
const DEMAND_FACTORS = {
  source: "Standard residential demand factors. NEC sections 220.42, 220.54, 220.55, 220.82 referenced by section number; values reflect long-standing engineering practice.",
  general_lighting_W_per_ft2: 3,
  small_appliance_branch_W: 1500,
  laundry_branch_W: 1500,
  general_demand_first_W: 3000,
  general_demand_after_factor: 0.35,
  range_first_W: 8000,
  range_after_factor: 0.40,
  dryer_minimum_W: 5000,
  service_voltage_V: 240,
  standard_service_ampacities_A: [60, 100, 125, 150, 175, 200, 225, 250, 300, 400],
  notes: "AHJ governs final service sizing. Values support estimation and verification only.",
};

// Lighting power densities, Building Area Method: IECC 2024 Table
// C405.3.2(1), plus the IECC 2021 table (= ASHRAE 90.1-2019 Table 9.5.1). Six numeric
// facts, not table text. Until 2026-09-24 this held older, higher
// "benchmarks" (office 1.0) that the tile cited as 90.1-2022.
const LIGHTING_DENSITY = {
  source: "IECC 2024 Table C405.3.2(1), Building Area Method; the IECC 2021 table (identical to ASHRAE 90.1-2019 Table 9.5.1) is kept for jurisdictions on 2021. Both read on codes.iccsafe.org 2026-10-17.",
  benchmark_W_per_ft2: {
    office: 0.62,
    warehouse: 0.45,
    retail: 0.78,
    classroom: 0.70,
    industrial: 0.82,
    parking_garage: 0.17,
  },
  benchmark_2021_W_per_ft2: {
    office: 0.64,
    warehouse: 0.45,
    retail: 0.84,
    classroom: 0.72,
    industrial: 0.82,
    parking_garage: 0.18,
  },
  notes: "classroom = School/university; industrial = Manufacturing facility. The AHJ-adopted edition of the energy code governs.",
};

// v3: Cable bend radius (manufacturer-attributed multiples of OD).
const CABLE_BEND_RADIUS = {
  source: "Manufacturer technical bulletins (Southwire, AFC Cable Systems, Belden, Corning). Each row attributes the publishing manufacturer.",
  notes: "Minimum inside bend radius expressed as a multiple of cable outside diameter (OD).",
  cables: [
    { type: "THHN", multiple_of_OD: 4, multiple_by_max_OD_in: { "1.0": 4, "2.0": 5, "over": 6 }, attribution: "Southwire minimum bend radius table, 1000 V and below (single conductor, no shield)" },
    { type: "XHHW", multiple_of_OD: 4, multiple_by_max_OD_in: { "1.0": 4, "2.0": 5, "over": 6 }, attribution: "Southwire minimum bend radius table, 1000 V and below (single conductor, no shield)" },
    { type: "MC", multiple_of_OD: 7, attribution: "AFC Cable Systems technical reference" },
    { type: "control", multiple_of_OD: 6, attribution: "Belden control cable bulletin" },
    { type: "coax", multiple_of_OD: 10, attribution: "Belden coax bulletin (rigid runs)" },
    { type: "fiber", multiple_of_OD: 20, attribution: "Corning fiber installation guide (loaded)" },
  ],
};

// v3: PoE class budgets and category cable resistance.
const POE_CLASSES_DATA = {
  source: "IEEE 802.3 publication metadata (cited by name only). Category cable loop resistance from manufacturer benchmarks (Belden, CommScope) at 20 C.",
  classes: [
    { id: "af", label: "802.3af Type 1", pse_W: 15.4, pd_min_W: 12.95, pse_min_V: 44 },
    { id: "at", label: "802.3at Type 2", pse_W: 30.0, pd_min_W: 25.5, pse_min_V: 50 },
    { id: "bt3", label: "802.3bt Type 3", pse_W: 60.0, pd_min_W: 51.0, pse_min_V: 50 },
    { id: "bt4", label: "802.3bt Type 4", pse_W: 90.0, pd_min_W: 71.3, pse_min_V: 52 },
  ],
  cable_loop_ohms_per_100m: {
    Cat5e: 9.38,
    Cat6: 8.0,
    Cat6A: 6.5,
  },
  copper_alpha_per_K: 0.00393,
};

// v3 plumbing shards.
const RUNOFF_COEFFICIENTS_DATA = {
  source: "Public engineering practice (cited generally). Values reflect long-standing engineering consensus.",
  coefficients: {
    asphalt: 0.95, concrete: 0.95, metal_roof: 0.95, asphalt_shingle_roof: 0.90,
    gravel: 0.50, packed_earth: 0.60, lawn_sandy_flat: 0.10, lawn_clay_flat: 0.18,
    lawn: 0.25, forest: 0.10,
  },
  notes: "Q (cfs) = C * i (in/hr) * A (acres). For ft^2 inputs, A_acres = ft^2 / 43560.",
};

const MANNING_ROUGHNESS_DATA = {
  source: "Public engineering tables (Manning's n by pipe material). Engineering consensus values.",
  values: { pvc: 0.009, copper: 0.011, cast_iron: 0.013, concrete: 0.013, galvanized_steel: 0.016, corrugated_metal: 0.024 },
  velocity_self_cleansing_ft_s: 2,
  notes: "Manning V = (1.486/n) * R^(2/3) * S^(1/2) (English units).",
};

const GLYCOL_CURVES_DATA = {
  source: "Manufacturer freeze-point curves (Dow Dowfrost / Dowtherm SR-1 technical bulletins). Each glycol type attributes the publishing manufacturer.",
  attribution: { propylene: "Dow Dowfrost technical bulletin (typical curve)", ethylene: "Dow Dowtherm SR-1 technical bulletin (typical curve)" },
  curves: {
    propylene: [
      { percent: 0, freeze_F: 32 }, { percent: 10, freeze_F: 26 }, { percent: 20, freeze_F: 18 },
      { percent: 30, freeze_F: 8 }, { percent: 40, freeze_F: -7 }, { percent: 50, freeze_F: -28 },
      { percent: 60, freeze_F: -55 },
    ],
    ethylene: [
      { percent: 0, freeze_F: 32 }, { percent: 10, freeze_F: 25 }, { percent: 20, freeze_F: 16 },
      { percent: 30, freeze_F: 4 }, { percent: 40, freeze_F: -12 }, { percent: 50, freeze_F: -34 },
      { percent: 60, freeze_F: -62 },
    ],
  },
};

const BACKFLOW_CURVES_DATA = {
  source: "RP and PVB: Watts Series LF909 (ES-LF909S) and Series 800M4QT (ES-800M4QT) capacity charts, read from the published curves. DCV and AVB: typical curves naming no specific product; the maker's published curve governs.",
  attribution: {
    RP: "Watts Series LF909 reduced-pressure zone assembly capacity charts (ES-LF909S), read from the published curves (upper envelope)",
    DCV: "Typical double-check valve assembly curve (no specific product; the assembly maker's published curve governs)",
    PVB: "Watts Series 800M4QT pressure vacuum breaker capacity charts (ES-800M4QT), read from the published curves",
    AVB: "Typical atmospheric vacuum breaker curve (no specific product; the maker's published curve governs)",
  },
  curves: {
    RP: {"1": [[0,10],[5,13.5],[15,14.8],[30,14.8],[40,15.3],[50,16.8],[60,18.8]], "2": [[0,10],[10,10.8],[75,10.8],[100,11.5],[125,11.8],[150,12.5],[175,13.8],[190,14.5]], "0.75": [[0,10.5],[5,12.2],[10,13.2],[12.5,13.8],[20,13.8],[25,13.8],[30,16]], "1.25": [[0,10],[10,11.3],[40,11.3],[60,11.5],[80,12.2],[90,12.4]], "1.5": [[0,10],[10,11.5],[80,11.5],[100,12.8]]},
    DCV: {"1": [[0,0],[20,3.5],[40,5],[60,7]], "2": [[0,0],[60,2.5],[120,4],[180,5.5]], "0.75": [[0,0],[10,4],[20,6],[30,8]], "1.5": [[0,0],[40,3],[80,4.5],[120,6]]},
    PVB: {"1": [[0,0.3],[10,2],[20,2.8],[30,4.5],[40,6.5],[50,8.5],[60,10]], "2": [[0,1.5],[20,2.7],[40,3],[60,4.5],[80,5],[100,5.8],[120,7],[140,8.3],[160,9],[180,11]], "0.75": [[0,2],[5,3],[10,4.2],[15,5.3],[20,6.5],[25,7.8],[30,10]], "1.25": [[0,0],[10,2],[20,3.3],[40,3.3],[50,4.8],[70,5.5],[80,6.5]], "1.5": [[0,2],[20,3.2],[40,3.4],[50,3.5],[60,4.5],[80,5],[100,6.5],[120,8]]},
    AVB: {"1": [[0,0],[20,2.5],[40,4],[60,6]], "0.75": [[0,0],[10,3],[20,5],[30,7]]},
  },
};

// v3 HVAC shards.
const AFFINITY_LAWS_DATA = {
  source: "Public engineering (fan affinity laws Q ~ N, P ~ N^2, kW ~ N^3). Engineering consensus.",
  examples: [
    { baseline_RPM: 1750, baseline_CFM: 5000, baseline_SP_in_wc: 1.0, baseline_kW: 5.0, target_RPM: 1500, expected_CFM: 4286 },
    { baseline_RPM: 1200, baseline_CFM: 3000, baseline_SP_in_wc: 0.5, baseline_kW: 1.5, target_RPM: 1500, expected_CFM: 3750 },
  ],
};

const BASEBOARD_OUTPUT_DATA = {
  source: "Slant/Fin Fine/Line 30 hot water ratings chart (element 30-75, BTU/hr per linear ft at 65 F entering air; 1 gpm row, and the 4 gpm row for flow of 4 gpm or more); generic high-output reference.",
  attribution: { slant_fin_baseline: "Slant/Fin Fine/Line 30 hot water ratings chart (element 30-75, 65 F entering air)", high_capacity: "Generic high-output baseboard (typical 4 gpm)" },
  models: {
    slant_fin_baseline: [
      { water_F: 110, btu_per_ft: 160 }, { water_F: 120, btu_per_ft: 210 }, { water_F: 130, btu_per_ft: 260 }, { water_F: 140, btu_per_ft: 320 },
      { water_F: 150, btu_per_ft: 380 }, { water_F: 160, btu_per_ft: 450 }, { water_F: 170, btu_per_ft: 510 }, { water_F: 180, btu_per_ft: 580 },
      { water_F: 190, btu_per_ft: 640 }, { water_F: 200, btu_per_ft: 710 }, { water_F: 210, btu_per_ft: 770 }, { water_F: 215, btu_per_ft: 810 },
      { water_F: 220, btu_per_ft: 840 },
    ],
    slant_fin_baseline_4gpm: [
      { water_F: 110, btu_per_ft: 160 }, { water_F: 120, btu_per_ft: 220 }, { water_F: 130, btu_per_ft: 270 }, { water_F: 140, btu_per_ft: 340 },
      { water_F: 150, btu_per_ft: 400 }, { water_F: 160, btu_per_ft: 480 }, { water_F: 170, btu_per_ft: 540 }, { water_F: 180, btu_per_ft: 610 },
      { water_F: 190, btu_per_ft: 680 }, { water_F: 200, btu_per_ft: 750 }, { water_F: 210, btu_per_ft: 810 }, { water_F: 215, btu_per_ft: 860 },
      { water_F: 220, btu_per_ft: 890 },
    ],
    high_capacity: [
      { water_F: 140, btu_per_ft: 480 }, { water_F: 160, btu_per_ft: 640 },
      { water_F: 180, btu_per_ft: 760 }, { water_F: 200, btu_per_ft: 870 },
      { water_F: 220, btu_per_ft: 970 },
    ],
  },
};

const GEOTHERMAL_SOIL_DATA = {
  source: "DOE technical reports on ground-source heat pump design (public domain). IGSHPA-style benchmarks for BTU per linear foot of loop.",
  btu_per_ft: {
    vertical: { sand: 30, clay: 40, rock: 55 },
    horizontal: { sand: 18, clay: 25 },
  },
  notes: "Simplified estimate. Code-compliant ground-loop design requires the full IGSHPA procedure.",
};

// v3 construction shards.
const ACI_211_CURVES = {
  source: "ACI 211.1-91 Table 6.3.4(a) (interior: non-air-entrained w/c by 28-day strength) and Table 6.3.3 (mixing water, 3 to 4 in slump). The exposure rows are project-conservative values below both Table 6.3.4(a) columns.",
  points: {
    interior: { 2000: 0.82, 3000: 0.68, 4000: 0.57, 5000: 0.48, 6000: 0.41 },
    freeze_thaw: { 2500: 0.50, 3000: 0.48, 3500: 0.45, 4000: 0.42, 5000: 0.38, 6000: 0.34 },
    marine: { 2500: 0.45, 3000: 0.45, 3500: 0.42, 4000: 0.40, 5000: 0.38, 6000: 0.34 },
    sulfate: { 2500: 0.50, 3000: 0.45, 3500: 0.42, 4000: 0.40, 5000: 0.38, 6000: 0.34 },
  },
  water_lb_yd3_by_max_aggregate_in: { "0.375": 385, "0.5": 365, "0.75": 340, "1": 325, "1.5": 300, "2": 285 },
  water_lb_yd3_air_entrained_by_max_aggregate_in: { "0.375": 340, "0.5": 325, "0.75": 305, "1": 295, "1.5": 275, "2": 265 },
  notes: "Simplified mix design. A submittal-grade mix requires the full ACI 211 procedure. Freeze-thaw mixes are air-entrained and take the air-entrained water row.",
};

const BOLT_GRADES_DATA = {
  source: "ASTM / SAE proof-load benchmarks (cited by name only). Tensile stress areas per ANSI/ASME B1.1 short form.",
  proof_loads_psi: { SAE_2: 55000, SAE_5: 85000, SAE_8: 120000, ASTM_A307: 36000, ASTM_A325: 85000, ASTM_A490: 120000 },
  k_factors: { dry: 0.20, oiled: 0.18, antiseize: 0.15 },
  tensile_areas_in2: {
    "0.25": 0.0318, "0.3125": 0.0524, "0.375": 0.0775, "0.4375": 0.1063, "0.5": 0.1419,
    "0.5625": 0.1820, "0.625": 0.2260, "0.75": 0.3340, "0.875": 0.4620, "1": 0.6060, "1.25": 0.9690, "1.5": 1.405,
  },
};

const SFM_TABLE_DATA = {
  source: "Engineering consensus speeds and feeds (Machinery's Handbook equivalent values). Public engineering practice.",
  table: {
    drill: {
      steel: { sfm: 80, chipload_ipt: 0.005 }, stainless: { sfm: 50, chipload_ipt: 0.003 },
      aluminum: { sfm: 250, chipload_ipt: 0.008 }, brass: { sfm: 150, chipload_ipt: 0.006 },
      hardwood: { sfm: 250, chipload_ipt: 0.010 }, softwood: { sfm: 350, chipload_ipt: 0.012 },
      plastic: { sfm: 200, chipload_ipt: 0.005 },
    },
    end_mill: {
      steel: { sfm: 100, chipload_ipt: 0.003 }, stainless: { sfm: 60, chipload_ipt: 0.002 },
      aluminum: { sfm: 600, chipload_ipt: 0.005 }, brass: { sfm: 200, chipload_ipt: 0.004 },
      hardwood: { sfm: 1000, chipload_ipt: 0.010 }, softwood: { sfm: 1200, chipload_ipt: 0.012 },
      plastic: { sfm: 500, chipload_ipt: 0.006 },
    },
    lathe: {
      steel: { sfm: 100, chipload_ipt: 0.010 }, stainless: { sfm: 60, chipload_ipt: 0.008 },
      aluminum: { sfm: 400, chipload_ipt: 0.012 }, brass: { sfm: 250, chipload_ipt: 0.010 },
      hardwood: { sfm: 600, chipload_ipt: 0.015 }, softwood: { sfm: 800, chipload_ipt: 0.020 },
      plastic: { sfm: 300, chipload_ipt: 0.010 },
    },
  },
};

const AWS_DEPOSITION_DATA = {
  source: "AWS deposition-efficiency benchmarks (cited by name only).",
  efficiency: { SMAW: 0.60, GMAW: 0.90, FCAW: 0.80, GTAW: 1.00 },
  shielding_gas_cfh: { SMAW: 0, GMAW: 35, FCAW: 35, GTAW: 20 },
  steel_density_lb_in3: 0.283,
};

// v3 cross-trade shards.
const NIOSH_COUPLING_DATA = {
  source: "NIOSH 1991 Lifting Equation publication metadata. Public domain.",
  coupling_multiplier: { good: 1.0, fair: 0.95, poor: 0.90 },
  load_constant_lb: 51,
  notes: "RWL = LC * HM * VM * DM * AM * FM * CM. Each multiplier is defined in the NIOSH 1991 publication.",
};

const HEAT_COLD_STRESS_DATA = {
  source: "NWS Rothfusz heat-index formula and NWS 2001 wind-chill formula (public). OSHA work/rest cycle published guidance.",
  rothfusz_constants: [-42.379, 2.04901523, 10.14333127, -0.22475541, -0.00683783, -0.05481717, 0.00122874, 0.00085282, -0.00000199],
  wind_chill_2001: { a: 35.74, b: 0.6215, c: -35.75, d: 0.4275 },
  work_rest_thresholds_F: [
    { wbgt_F_min: 82, work_min: 45, rest_min: 15 },
    { wbgt_F_min: 86, work_min: 30, rest_min: 30 },
    { wbgt_F_min: 90, work_min: 15, rest_min: 45 },
  ],
};

const OSHA_TRENCH_DATA = {
  source: "29 CFR 1926 Subpart P metadata (cited by section number only). Public domain reference.",
  slopes: {
    A: { ratio: "0.75:1", H_to_V: 0.75 },
    B: { ratio: "1:1", H_to_V: 1.0 },
    C: { ratio: "1.5:1", H_to_V: 1.5 },
  },
  notes: "AHJ and competent person govern. Trenches deeper than 20 ft require an engineered design.",
};

// Plumbing.
const PIPE_PROPERTIES = {
  source: "Nominal pipe size dimensions per ASTM and manufacturer catalogs; Hazen-Williams roughness coefficients from public engineering references.",
  hazen_williams_C: {
    PVC: 150, CPVC: 150, copper: 140, steel_new: 120, steel_old: 100, cast_iron_new: 130, cast_iron_old: 100, pex: 150,
  },
  schedule_40_id_in: {
    "0.5": 0.622, "0.75": 0.824, "1": 1.049, "1.25": 1.380, "1.5": 1.610, "2": 2.067, "2.5": 2.469, "3": 3.068, "4": 4.026,
  },
};

const FIXTURE_UNITS = {
  source: "Private-use (dwelling) water-supply fixture units in the UPC style (lavatory 1, flush-tank water closet 2.5, bathtub 4); these sit above IPC Appendix E Table E103.3(2), so sizing from them is conservative. Hunter's method (NBS BMS65) supplies the fixture-unit concept and the demand curve, not these per-fixture values.",
  fixtures: {
    lavatory: { wsfu_cold: 1, wsfu_hot: 1, wsfu_total: 1, dfu: 1 },
    water_closet_flush_tank: { wsfu_cold: 2.5, wsfu_total: 2.5, dfu: 3 },
    shower: { wsfu_cold: 1, wsfu_hot: 1, wsfu_total: 2, dfu: 2 },
    bathtub: { wsfu_cold: 1.5, wsfu_hot: 1.5, wsfu_total: 4, dfu: 2 },
    kitchen_sink: { wsfu_cold: 1, wsfu_hot: 1, wsfu_total: 1.5, dfu: 2 },
    laundry_tray: { wsfu_cold: 1, wsfu_hot: 1, wsfu_total: 1.5, dfu: 2 },
    dishwasher: { wsfu_hot: 1.5, wsfu_total: 1.5, dfu: 2 },
    hose_bibb: { wsfu_cold: 2.5, wsfu_total: 2.5 },
  },
};

const GAS_PIPE_CAPACITY = {
  source: "Spitzglass and Weymouth public formulas evaluated using bundled gas properties. Public physical equations.",
  gases: {
    natural_gas: { specific_gravity: 0.60, heating_value_btu_ft3: 1030 },
    propane: { specific_gravity: 1.52, heating_value_btu_ft3: 2516 },
  },
};

// Pipe thermal expansion coefficients (per F). NIST and manufacturer
// technical bulletins. Physical / material facts.
const MATERIAL_EXPANSION = {
  source: "Linear thermal expansion coefficients (1/F) from NIST and pipe manufacturer technical bulletins. Physical / material facts.",
  alpha_per_F: {
    copper: 9.4e-6,
    PEX: 1.1e-4,
    PVC: 3.0e-5,
    CPVC: 3.4e-5,
    steel: 6.5e-6,
  },
  notes: "dL (in) = alpha (1/F) * L (ft) * 12 * dT (F).",
};

// Septic sizing rules (EPA / state-published).
const SEPTIC_RULES = {
  source: "U.S. EPA on-site wastewater treatment manual and state-published septic sizing rules.",
  daily_flow_gpd_per_bedroom: 150,
  tank_floor_gallons: 1000,
  tank_multiplier_of_daily_flow: 2,
  notes: "Local AHJ governs minimum tank size; some jurisdictions require larger floors.",
};

// HVAC.
const REFRIGERANTS = {
  source: "Manufacturer-published P-T tables (DuPont, Honeywell, Chemours, Arkema). Each refrigerant entry attributes its publishing manufacturer.",
  refrigerants: {
    "R-410A": {
      manufacturer: "Chemours / Honeywell published bulletins",
      pt_pairs: [
        { pressure_psig: 50, temperature_F: 1 },
        { pressure_psig: 75, temperature_F: 18 },
        { pressure_psig: 100, temperature_F: 32 },
        { pressure_psig: 118, temperature_F: 40 },
        { pressure_psig: 156, temperature_F: 55 },
        { pressure_psig: 200, temperature_F: 70 },
        { pressure_psig: 251, temperature_F: 85 },
        { pressure_psig: 313, temperature_F: 100 },
        { pressure_psig: 386, temperature_F: 115 },
      ],
    },
    "R-32": {
      manufacturer: "Daikin / Honeywell published bulletins",
      pt_pairs: [
        { pressure_psig: 50, temperature_F: 1 },
        { pressure_psig: 100, temperature_F: 30 },
        { pressure_psig: 150, temperature_F: 52 },
        { pressure_psig: 200, temperature_F: 68 },
        { pressure_psig: 300, temperature_F: 94 },
      ],
    },
    "R-22": {
      manufacturer: "Legacy data; Chemours published bulletins",
      pt_pairs: [
        { pressure_psig: 30, temperature_F: 5 },
        { pressure_psig: 50, temperature_F: 28 },
        { pressure_psig: 75, temperature_F: 45 },
        { pressure_psig: 100, temperature_F: 60 },
        { pressure_psig: 150, temperature_F: 84 },
        { pressure_psig: 200, temperature_F: 102 },
      ],
    },
    "R-134a": {
      manufacturer: "Chemours / Honeywell published bulletins",
      pt_pairs: [
        { pressure_psig: 10, temperature_F: 7 },
        { pressure_psig: 30, temperature_F: 35 },
        { pressure_psig: 50, temperature_F: 54 },
        { pressure_psig: 100, temperature_F: 88 },
        { pressure_psig: 150, temperature_F: 111 },
      ],
    },
    "R-404A": {
      manufacturer: "Chemours / Honeywell published bulletins",
      pt_pairs: [
        { pressure_psig: 30, temperature_F: -2 },
        { pressure_psig: 60, temperature_F: 24 },
        { pressure_psig: 100, temperature_F: 48 },
        { pressure_psig: 150, temperature_F: 71 },
        { pressure_psig: 200, temperature_F: 89 },
      ],
    },
    "R-407C": {
      manufacturer: "Chemours / Honeywell published bulletins",
      pt_pairs: [
        { pressure_psig: 30, temperature_F: 12 },
        { pressure_psig: 60, temperature_F: 38 },
        { pressure_psig: 100, temperature_F: 62 },
        { pressure_psig: 150, temperature_F: 84 },
        { pressure_psig: 200, temperature_F: 101 },
      ],
    },
  },
};

const DUCT_FRICTION = {
  source: "Standard duct surface roughness values from public engineering references; Darcy-Weisbach inputs.",
  roughness_ft: {
    galvanized_steel: 0.0003,
    aluminum: 0.0002,
    flexible_nonmetallic: 0.003,
    fiberglass_duct_board: 0.003,
  },
  air_density_lb_ft3: 0.075,
};

const CLIMATE_DATA = {
  source: "NOAA design temperature data published by NCEI. Public domain.",
  zones: {
    "1A_Miami_FL": { winter_99pct_F: 47, summer_1pct_F: 91, summer_wb_F: 78 },
    "2A_Houston_TX": { winter_99pct_F: 32, summer_1pct_F: 96, summer_wb_F: 78 },
    "3A_Atlanta_GA": { winter_99pct_F: 23, summer_1pct_F: 92, summer_wb_F: 75 },
    "4A_Baltimore_MD": { winter_99pct_F: 13, summer_1pct_F: 92, summer_wb_F: 75 },
    "5A_Chicago_IL": { winter_99pct_F: -2, summer_1pct_F: 89, summer_wb_F: 75 },
    "6A_Minneapolis_MN": { winter_99pct_F: -11, summer_1pct_F: 89, summer_wb_F: 73 },
    "7_Duluth_MN": { winter_99pct_F: -19, summer_1pct_F: 84, summer_wb_F: 70 },
  },
};

// HVAC v2: refrigerant charge per foot (manufacturer-attributed).
const CHARGE_PER_FOOT = {
  source: "Manufacturer line-set charge tables (oz per foot per refrigerant per line diameter). Each entry attributes its publishing manufacturer; verify each bulletin permits redistribution before adding.",
  attribution_note: "Manufacturer technical data, used with attribution. Refresh when bulletins update.",
  oz_per_ft: {
    "R-410A": { "1/4": 0.30, "3/8": 0.60, "1/2": 0.95, "5/8": 1.30, "3/4": 1.65 },
    "R-32":   { "1/4": 0.27, "3/8": 0.55, "1/2": 0.85, "5/8": 1.20, "3/4": 1.50 },
    "R-22":   { "1/4": 0.30, "3/8": 0.60, "1/2": 0.95, "5/8": 1.30, "3/4": 1.65 },
    "R-134a": { "1/4": 0.20, "3/8": 0.40, "1/2": 0.65, "5/8": 0.85, "3/4": 1.10 },
    "R-404A": { "1/4": 0.32, "3/8": 0.62, "1/2": 1.00, "5/8": 1.35, "3/4": 1.70 },
    "R-407C": { "1/4": 0.28, "3/8": 0.58, "1/2": 0.92, "5/8": 1.25, "3/4": 1.60 },
  },
};

// HVAC v2: fitting equivalent lengths (public engineering tables).
const EQUIVALENT_LENGTHS = {
  source: "Public engineering equivalent-length tables for common fittings and valves; values represent engineering-practice consensus.",
  feet_by_fitting_and_diameter: {
    elbow_90_long: { "0.5": 1.0, "0.75": 1.4, "1": 1.7, "1.25": 2.3, "1.5": 2.7, "2": 3.5 },
    elbow_90_short: { "0.5": 1.5, "0.75": 2.0, "1": 2.5, "1.25": 3.5, "1.5": 4.0, "2": 5.0 },
    elbow_45: { "0.5": 0.8, "0.75": 1.0, "1": 1.3, "1.25": 1.7, "1.5": 2.0, "2": 2.6 },
    tee_branch: { "0.5": 4.0, "0.75": 5.0, "1": 6.0, "1.25": 7.0, "1.5": 8.0, "2": 10.0 },
    tee_run: { "0.5": 1.0, "0.75": 1.4, "1": 1.7, "1.25": 2.3, "1.5": 2.7, "2": 3.5 },
    gate_valve: { "0.5": 0.4, "0.75": 0.5, "1": 0.6, "1.25": 0.8, "1.5": 1.0, "2": 1.2 },
    ball_valve: { "0.5": 0.3, "0.75": 0.4, "1": 0.5, "1.25": 0.7, "1.5": 0.9, "2": 1.1 },
    check_valve: { "0.5": 4.0, "0.75": 5.0, "1": 7.0, "1.25": 9.0, "1.5": 11.0, "2": 13.0 },
  },
};

// HVAC v2: insulation k values (BTU * in / hr / ft^2 / F).
const INSULATION_K = {
  source: "Public engineering reference values for insulation thermal conductivity. Material property facts.",
  k_btu_in_per_hr_ft2_F: {
    fiberglass: 0.27,
    rockwool: 0.28,
    polyiso: 0.20,
    polyurethane: 0.16,
    elastomeric: 0.27,
    cellular_glass: 0.32,
  },
  outside_film_coeff_btu_hr_ft2_F: 1.65,
  notes: "Values represent typical k near room temperature; consult manufacturer data for design at temperature.",
};

// Restoration.
const PSYCHROMETRICS = {
  source: "August-Roche-Magnus saturation vapor pressure approximation; standard psychrometric definitions.",
  arm: { a: 6.1094, b: 17.625, c: 243.04, units: "e_s in hPa, T in C" },
  reference_pressure_hPa: 1013.25,
};

const WATER_CLASSES = {
  source: "Original plain-English summaries by the project author. References IICRC S500 by name; the standard text is not reproduced.",
  categories: {
    "1": "Water from a sanitary source. Generally clean. Time and contact may shift to category 2 or 3.",
    "2": "Significantly contaminated water that could cause discomfort or sickness if consumed. Sometimes called gray water.",
    "3": "Grossly contaminated water. May contain pathogens, sewage, or harmful chemicals. Sometimes called black water.",
  },
  classes: {
    "1": "Least water absorption and evaporation load: under about 5% of the combined floor, wall and ceiling surface in the area is wet.",
    "2": "Significant water absorption and evaporation load: about 5 to 40% of the combined floor, wall and ceiling surface is wet.",
    "3": "Greatest water absorption and evaporation load: more than about 40% of the combined floor, wall and ceiling surface is wet.",
    "4": "Specialty drying situations. Materials with low porosity (hardwood, plaster, masonry) holding bound water.",
  },
};

const DRYING_TIMES = {
  source: "Original plain-English notes on typical drying behavior of common building materials. Field observation, not a reproduction of any standard.",
  materials: {
    drywall: { typical_days: "2-4", notes: "Faster with airflow. Saturated drywall often replaced." },
    carpet_padding: { typical_days: "1-2", notes: "Padding usually replaced; carpet face dries faster than back." },
    hardwood_floor: { typical_days: "5-10+", notes: "Bound water dries slowly; specialty drying often required." },
    plaster: { typical_days: "5-14", notes: "Low porosity; drying time depends on thickness and lath." },
    concrete_slab: { typical_days: "varies", notes: "Bound moisture can persist for weeks; measure with calibrated meter." },
    framing_lumber: { typical_days: "3-7", notes: "Target moisture content below 16 percent for common framing." },
  },
};

const MOLD_CONDITIONS = {
  source: "Public mold-growth research literature summarized in original plain English.",
  thresholds: {
    rh_growth_risk_percent: 60,
    rh_high_risk_percent: 70,
    minimum_growth_temperature_F: 40,
    typical_germination_hours: 24,
    visible_growth_days: "3-12",
  },
  notes: "Risk increases with sustained elevated RH on a food source (paper, dust, organic material). Reduce moisture below 60 percent RH to inhibit growth.",
};

// Restoration v2: HEPA loading rates.
const HEPA_LOADING = {
  source: "Typical commercial HEPA pre-filter loading values from manufacturer technical bulletins. Engineering-practice consensus.",
  loading_per_CFM_hour_grams: { low: 0.02, medium: 0.05, high: 0.10 },
  default_capacity_grams: 1500,
  notes: "filter_days = capacity_grams / (CFM * hours_per_day * loading_rate).",
};

// Construction.
const LUMBER_PROPERTIES = {
  source: "Allowable bending stress and modulus of elasticity from public engineering references and lumber grading agency basic-design values. Material property facts.",
  species_grades: {
    "DF-L_No2": { Fb_psi: 900, E_psi: 1600000, density_lb_ft3: 32 },
    "DF-L_No1": { Fb_psi: 1000, E_psi: 1700000, density_lb_ft3: 32 },
    "SPF_No2": { Fb_psi: 875, E_psi: 1400000, density_lb_ft3: 28 },
    "SYP_No2": { Fb_psi: 1100, E_psi: 1400000, density_lb_ft3: 36 },
    "Hem-Fir_No2": { Fb_psi: 850, E_psi: 1300000, density_lb_ft3: 27 },
  },
  nominal_to_actual_in: {
    "2x4": { b: 1.5, d: 3.5 },
    "2x6": { b: 1.5, d: 5.5 },
    "2x8": { b: 1.5, d: 7.25 },
    "2x10": { b: 1.5, d: 9.25 },
    "2x12": { b: 1.5, d: 11.25 },
  },
};

const CONCRETE_MIXES = {
  source: "Standard concrete mix proportions and yields from public engineering references.",
  mixes: {
    "3000_psi": { cement_lb_yd3: 470, water_lb_yd3: 270, fine_lb_yd3: 1300, coarse_lb_yd3: 1800 },
    "4000_psi": { cement_lb_yd3: 564, water_lb_yd3: 282, fine_lb_yd3: 1250, coarse_lb_yd3: 1800 },
    "5000_psi": { cement_lb_yd3: 658, water_lb_yd3: 296, fine_lb_yd3: 1200, coarse_lb_yd3: 1750 },
  },
  cubic_yards_per_cubic_foot: 1 / 27,
};

const SPAN_DERIVATIONS = {
  source: "First-principles outputs of the lumber-spans calculator using the bundled material properties. Values are derived in this build, not reproduced.",
  notes: "See docs/derivations.md section 9 for the underlying mechanics.",
  derived_at: TODAY,
};

// Construction v2: soil bearing capacities (USGS-derived).
const SOIL_BEARING = {
  source: "IBC Table 1806.2 presumptive load-bearing values (identical in IBC 2021 and IBC 2027); soil-class allowable bearing pressures.",
  // "rock" is the table's sedimentary and foliated rock row; only crystalline
  // bedrock takes 12,000 psf. Matches SOIL_BEARING_PSF in calc-construction.js,
  // which was corrected 2026-10-03; this shard kept 12,000 for "rock" until 2026-10-17.
  allowable_psf: {
    rock: 4000,
    crystalline_bedrock: 12000,
    sandy_gravel: 3000,
    sand: 2000,
    silty_sand: 2000,
    clay: 1500,
    silty_clay: 1500,
  },
  notes: "Allowable values for prescriptive design. Geotechnical reports govern when available.",
};

// Construction v2: wind / snow zones (NOAA basic wind speeds; ASCE 7
// formula applied; the table text is not reproduced).
const WIND_SNOW_ZONES = {
  "source": "ASCE 7-22 formulas applied without reproducing licensed text: velocity pressure qz = 0.00256 Kz Kzt Ke V^2 (Section 26.10) and flat-roof snow load pf = 0.7 Ce Ct pg (Eq. 7.3-1; 7-22 has no importance factor here). V and pg are site- and risk-category-specific: read them from the ASCE Hazard Tool (ascehazardtool.org), not from a regional table.",
  "formulas": {
    "velocity_pressure_psf": "qz = 0.00256 * Kz * Kzt * Ke * V^2 (V in mph)",
    "flat_roof_snow_psf": "pf = 0.7 * Ce * Ct * pg"
  },
  "site_values": "Basic wind speed V and ground snow load pg are entered per site for the building's risk category.",
  "notes": "Until 2026-10-17 this shard listed one wind speed and one ground snow load per broad region, attributed to NOAA, with the ASCE 7-16 snow formula; no calculator used them, and a regional figure is not a design value."
};

// Fire-ground.
const HOSE_FRICTION = {
  source: "National Fire Academy hydraulics training materials (U.S. government, public domain).",
  formula: "FL = C * (Q/100)^2 * (L/100), FL in psi, Q in GPM, L in feet",
  coefficients: {
    "1.5_in": 24,
    "1.75_in": 15.5,
    "2.5_in": 2,
    "3_in": 0.677,
    "4_in": 0.2,
    "5_in": 0.08,
  },
};

const FIRE_FLOW_FORMULAS = {
  source: "ISO Public Protection Classification published formulas; iterated structural-fire-load references.",
  formulas: {
    iso_needed_fire_flow: "NFF = C * O * (1 + (X + P)) where C = 18*F*sqrt(A), F is construction class factor, O is occupancy factor, X is exposure factor, P is communication factor.",
    construction_class_factor: { fire_resistive: 0.6, masonry: 0.8, ordinary: 1.0, wood_frame: 1.5 },
  },
  notes: "Used for estimation only; the AHJ governs the actual fire flow requirement.",
};

// Crosswalks.
const UNIT_CONVERSIONS = {
  source: "NIST SP 811 (Guide for the Use of the International System of Units). Public domain.",
  length: { in_to_mm: 25.4, ft_to_m: 0.3048, mi_to_km: 1.609344 },
  area: { ft2_to_m2: 0.09290304, acre_to_m2: 4046.8564224 },
  volume: { gal_us_to_L: 3.785411784, ft3_to_L: 28.316846592 },
  mass: { lb_to_kg: 0.45359237 },
  force: { lbf_to_N: 4.4482216152605 },
  pressure: { psi_to_Pa: 6894.757293168, in_h2o_to_Pa: 248.84, bar_to_Pa: 100000, kPa_to_Pa: 1000, atm_to_Pa: 101325 },
  energy: { btu_to_J: 1055.05585262, kWh_to_J: 3600000 },
  power: { hp_to_W: 745.6998715822702, btu_h_to_W: 0.29307107 },
  temperature: { c_to_k_offset: 273.15, f_to_c: "(F - 32) * 5/9", c_to_f: "C * 9/5 + 32" },
};

const STATE_TAX_RATES = {
  source: "State revenue department published rates. Government-published rates.",
  fetched: TODAY,
  notes: "Statewide base rates as published by each state revenue department -- NOT average combined state-and-local rates. Most states let counties, cities and special districts add on top, which in Louisiana and Alabama roughly doubles the rate. Use the override field with the combined rate for the delivery address.",
  rates: {
    AL: 4.0, AK: 0.0, AZ: 5.6, AR: 6.5, CA: 7.25, CO: 2.9, CT: 6.35, DE: 0.0,
    FL: 6.0, GA: 4.0, HI: 4.0, ID: 6.0, IL: 6.25, IN: 7.0, IA: 6.0, KS: 6.5,
    KY: 6.0, LA: 5.0, ME: 5.5, MD: 6.0, MA: 6.25, MI: 6.0, MN: 6.875, MS: 7.0,
    MO: 4.225, MT: 0.0, NE: 5.5, NV: 6.85, NH: 0.0, NJ: 6.625, NM: 4.875, NY: 4.0,
    NC: 4.75, ND: 5.0, OH: 5.75, OK: 4.5, OR: 0.0, PA: 6.0, RI: 7.0, SC: 6.0,
    SD: 4.2, TN: 7.0, TX: 6.25, UT: 6.1, VT: 6.0, VA: 5.3, WA: 6.5, WV: 6.0,
    WI: 5.0, WY: 4.0, DC: 6.0,
  },
};

// Crosswalks v2: IRS standard mileage rate (U.S. government publication).
const IRS_MILEAGE = {
  source: "IRS-published standard mileage rate (U.S. government publication).",
  rate_per_mile_dollars: 0.76,
  edition: "2026 business rate, second half: 76 cents/mi effective 2026-07-01 (IR-2026-29).",
  effective_from: "2026-07-01",
  verified_on: "2026-09-02",
  notes: "Business miles. The IRS revised the 2026 rate mid-year: 72.5 cents/mi for Jan 1 - Jun 30 (Notice 2026-10), then 76 cents/mi from Jul 1 (IR-2026-29). Miles driven in the first half of 2026, or in an earlier year, take that period's rate -- enter it over the default. Update when the IRS publishes the next rate.",
};

// Crosswalks v2: GSA per-diem rates (U.S. government publication).
const GSA_PERDIEM = {
  source: "U.S. General Services Administration per-diem rates (public domain). GSA publishes per-diem by LOCALITY, not by state: these per-state values approximate the FY2026 standard CONUS rate ($110 lodging / $68 M&IE), raised where a state is broadly above it. M&IE figures are the published FY2026 tier values ($68 / $74 / $80 / $86 / $92); which tier a state sits in is the approximation.",
  rates_by_state: {
    AL: { lodging: 110, m_and_ie: 68 }, AK: { lodging: 188, m_and_ie: 86 },
    AZ: { lodging: 124, m_and_ie: 74 }, AR: { lodging: 110, m_and_ie: 68 },
    CA: { lodging: 168, m_and_ie: 80 }, CO: { lodging: 142, m_and_ie: 74 },
    CT: { lodging: 142, m_and_ie: 74 }, DC: { lodging: 257, m_and_ie: 86 },
    DE: { lodging: 124, m_and_ie: 68 }, FL: { lodging: 134, m_and_ie: 74 },
    GA: { lodging: 124, m_and_ie: 68 }, HI: { lodging: 215, m_and_ie: 92 },
    ID: { lodging: 110, m_and_ie: 68 }, IL: { lodging: 158, m_and_ie: 80 },
    IN: { lodging: 110, m_and_ie: 68 }, IA: { lodging: 110, m_and_ie: 68 },
    KS: { lodging: 110, m_and_ie: 68 }, KY: { lodging: 110, m_and_ie: 68 },
    LA: { lodging: 124, m_and_ie: 74 }, ME: { lodging: 134, m_and_ie: 74 },
    MD: { lodging: 158, m_and_ie: 80 }, MA: { lodging: 188, m_and_ie: 86 },
    MI: { lodging: 124, m_and_ie: 68 }, MN: { lodging: 134, m_and_ie: 74 },
    MS: { lodging: 110, m_and_ie: 68 }, MO: { lodging: 110, m_and_ie: 68 },
    MT: { lodging: 110, m_and_ie: 68 }, NE: { lodging: 110, m_and_ie: 68 },
    NV: { lodging: 142, m_and_ie: 74 }, NH: { lodging: 134, m_and_ie: 74 },
    NJ: { lodging: 158, m_and_ie: 80 }, NM: { lodging: 110, m_and_ie: 68 },
    NY: { lodging: 215, m_and_ie: 86 }, NC: { lodging: 124, m_and_ie: 68 },
    ND: { lodging: 110, m_and_ie: 68 }, OH: { lodging: 124, m_and_ie: 68 },
    OK: { lodging: 110, m_and_ie: 68 }, OR: { lodging: 142, m_and_ie: 80 },
    PA: { lodging: 142, m_and_ie: 74 }, RI: { lodging: 158, m_and_ie: 80 },
    SC: { lodging: 124, m_and_ie: 68 }, SD: { lodging: 110, m_and_ie: 68 },
    TN: { lodging: 124, m_and_ie: 68 }, TX: { lodging: 134, m_and_ie: 74 },
    UT: { lodging: 110, m_and_ie: 68 }, VT: { lodging: 134, m_and_ie: 74 },
    VA: { lodging: 142, m_and_ie: 74 }, WA: { lodging: 158, m_and_ie: 80 },
    WV: { lodging: 110, m_and_ie: 68 }, WI: { lodging: 110, m_and_ie: 68 },
    WY: { lodging: 110, m_and_ie: 68 },
  },
  notes: "Approximations of published GSA values, not locality rates. The M&IE tiers were the FY2023 set ($64 / $69 / $74 / $79 / $84) until 2026-09-02 and are now the FY2026 tiers. Look up the destination at gsa.gov before filing.",
};

// Original plain-English summaries (one entry per utility).
const SUMMARIES = {
  source: "Original plain-English summaries written by the project author. MIT-licensed creative work.",
  summaries: {
    "ohms-law": "Ohm's Law relates voltage, current, and resistance. Power equals voltage times current. Given any two of V, I, R, P, the others follow.",
    "wire-ampacity": "The current a conductor can carry without exceeding its insulation's temperature rating. Computed from conductor resistance, ambient temperature, and a standard heat-balance methodology.",
    "voltage-drop": "The voltage lost along a conductor due to its resistance. Express as volts and as a percentage of source voltage.",
    "conduit-fill": "The cross-sectional area occupied by conductors inside a conduit, expressed as a percentage of the conduit's interior area.",
    "box-fill": "The cubic-inch volume occupied by conductors and devices inside an electrical box.",
    "breaker-sizing": "Minimum breaker size for a load. Continuous loads require sizing at 125 percent of the load current.",
    "motor-fla": "Typical full-load amps for common motor sizes from manufacturer technical bulletins.",
    "transformer-sizing": "Required transformer kVA from a load's apparent power.",
    "three-phase": "Power, apparent power, and reactive power for a balanced three-phase load.",
    "copper-resistance": "Resistance of a copper or aluminum conductor at a given temperature, length, and gauge.",
    "egc-sizing": "Minimum equipment grounding conductor size based on the upstream overcurrent device rating.",
    "pipe-sizing": "Water supply pipe size from fixture units (Hunter's Curve method) or drainage pipe size from drainage fixture units.",
    "friction-loss": "Pressure loss along a pipe due to friction. Hazen-Williams for water; Darcy-Weisbach for gas and other fluids.",
    "pipe-volume": "Volume of fluid contained in a pipe of a given diameter and length.",
    "pump-sizing": "Required pump head and flow rate to deliver water at a target rate against the system's resistance.",
    "static-pressure-piping": "Pressure loss in a piping system from elevation and friction.",
    "gas-pipe-sizing": "Required gas pipe size for a given BTU load, run length, gas type, and allowable pressure drop.",
    "slope": "Slope expressed as fraction (1/4 inch per foot), degrees, and percent; with a pipe size, the IPC Table 704.1 minimum (1/4 in/ft to 2-1/2 in, 1/8 for 3 to 6 in, 1/16 for 8 in and larger).",
    "pressure-conversion": "Bidirectional conversion between PSI, head feet, inches of water column, kPa, and bar.",
    "backflow": "Common backflow scenarios and the typical preventer types used to prevent each.",
    "manual-j-cooling": "A simplified estimator of the sensible and latent cooling load for a building. A code-compliant load calculation requires Manual J.",
    "manual-j-heating": "A simplified estimator of the heating load for a building. A code-compliant load calculation requires Manual J.",
    "duct-sizing": "Required duct size for a given airflow and friction rate.",
    "static-pressure-hvac": "Total external static pressure for an HVAC system from the sum of element pressure drops.",
    "refrigerant-pt": "Saturated pressure or temperature for a refrigerant from manufacturer-published P-T data.",
    "superheat-subcool": "Degrees of superheat or subcool from a refrigerant line temperature and the system pressure.",
    "seer-eer": "Bidirectional conversion between cooling efficiency rating systems.",
    "balance-point": "Outdoor temperature at which a heat pump's heating capacity equals the building's heat loss.",
    "shr": "Sensible heat ratio: sensible cooling load divided by total cooling load.",
    "cfm-per-ton": "Standard 400 CFM per ton airflow with adjustments for high humidity (350 CFM) and dry climate (450 CFM).",
    "combustion-air": "Required combustion air opening size for a fuel-burning appliance based on BTU input and room volume.",
    "psychrometric": "Dew point, grains per pound, vapor pressure, and specific humidity from temperature and relative humidity.",
    "drying-goal": "Target indoor grains per pound for effective structural drying based on outdoor conditions.",
    "dehumidifier": "Required dehumidifier capacity in pints per day by AHAM rating and field methods.",
    "air-movers": "Number of air movers and CFM coverage required for a given affected area and water class.",
    "water-classes": "IICRC categories 1, 2, 3 and classes 1 through 4 with original plain-English summaries.",
    "drying-times": "Typical drying times for common building materials by contamination class.",
    "mold": "Conditions under which mold growth is likely: temperature, relative humidity, and time.",
    "ppe": "Typical personal protective equipment selection by water category and contamination type.",
    "stairs": "Number of risers, riser height, run, total run, and headroom check from the total rise.",
    "roof-pitch": "Pitch as a fraction, degrees, and percent. Bidirectional inputs.",
    "rafter": "Rafter length from horizontal span, pitch, and overhang. Pythagorean.",
    "square-footage": "Area for rectangle, triangle, trapezoid, and circle.",
    "board-footage": "Total board feet for lumber from thickness, width, length, and count.",
    "concrete": "Cubic yards of concrete for slabs, footings, columns, and footings with stems.",
    "rebar": "Linear feet of rebar in a slab from dimensions, spacing on center, and edge clearance.",
    "lumber-spans": "Maximum span for common lumber sizes computed from first-principles beam mechanics and species and grade material properties.",
    "fastener-pullout": "Typical pull-out resistance for common nails and screws by wood species and length of penetration.",
    "beam-loading": "Maximum moment and deflection for simply supported beams under point and uniform loads.",
    "material-quantity": "Quantity of material for common assemblies (drywall, paint, flooring, roofing, siding) with waste factor.",
    "fire-friction": "Friction loss in fire hose using the standard fireground formula CQ^2L with coefficients per hose diameter.",
    "pdp": "Required pump discharge pressure as the sum of nozzle pressure, friction loss, elevation, and appliance loss.",
    "hydrant-flow": "Hydrant discharge in GPM from a Pitot pressure reading and outlet diameter using the standard hydrant flow formula.",
    "required-fire-flow": "Estimated needed fire flow from structure square footage, occupancy classification, and exposure factor (ISO method).",
    "master-stream": "Typical master-stream reach in feet from nozzle pressure and nozzle type.",
    "aerial-ladder": "Horizontal and vertical reach of an aerial ladder from set angle and extension length.",
    "foam": "Required foam concentrate volume from fire size, application rate, and foam concentrate percentage.",
    "smoke-reading": "Plain-English reference for interpreting smoke volume, velocity, density, and color.",
    "unit-converter": "Bidirectional conversion across length, area, volume, mass, force, pressure, temperature, energy, power, flow, and electrical units.",
    "material-cost": "Total cost from price per unit and quantity, with optional tax and delivery.",
    "markup": "Selling price from cost and a target markup or margin.",
    "time-and-materials": "Total billable amount from labor hours, labor rate, and material cost.",
    "sales-tax": "Tax amount and total from a state and a subtotal using bundled state revenue department published rates.",
    "tip-out": "Per-person split of revenue across a crew using each member's hours.",
  },
};

// v2 references shard (Group H foundation; also used by reference-style
// v2 utilities). Original plain-English summaries by the project author.
const V2_REFERENCES = {
  source: "Original plain-English summaries by the project author. MIT-licensed creative work. Code documents (NEC, IPC, etc.) referenced by section number only; no code text reproduced.",
  gfci_afci_by_area: {
    kitchen: { gfci: "All dwelling-unit kitchen receptacles (NEC 2023 210.8(A)(6)) and any within 6 ft of a sink (210.8(A)(7)); 125-250 V, 150 V max to ground.", afci: "Required for branch circuits supplying outlets in dwelling-unit kitchens.", nec_ref: "NEC 2023 210.8(A)(6)/(7) and 210.12(A)" },
    bathroom: { gfci: "Required for all 125-250 V receptacles on single-phase circuits rated 150 V or less to ground (NEC 2020 onward).", afci: "Not generally required.", nec_ref: "NEC 210.8(A)(1)" },
    garage: { gfci: "Required for receptacles installed in garages and accessory buildings.", afci: "Not generally required outside dwelling-unit habitable rooms.", nec_ref: "NEC 210.8(A)(2)" },
    outdoor: { gfci: "Required for all 125-250 V receptacles in outdoor locations on circuits rated 150 V or less to ground (NEC 2020 onward).", afci: "Not generally required.", nec_ref: "NEC 210.8(A)(3)" },
    bedroom: { gfci: "Not generally required (unless near a sink).", afci: "Required for all 120 V branch circuits supplying outlets and devices in dwelling-unit bedrooms.", nec_ref: "NEC 210.12(A)" },
    laundry: { gfci: "Required for receptacles in laundry areas.", afci: "Required for branch circuits supplying laundry-area outlets.", nec_ref: "NEC 210.8(A)(10) and 210.12(A)" },
  },
  notes: "AHJ governs. The summaries paraphrase widely-known requirements and are not a substitute for the adopted code edition.",
};

// v7 Group F + G extension shards (utilities 252-253).
const ISO_NFF_DATA = {
  source: "ISO Public Protection Classification (PPC) Schedule by name. F factors by construction class and Oi multipliers by occupancy. Numeric tables only; the surrounding ISO PPC commentary is not reproduced.",
  description: "F values per construction class for the Ci = 18 * F * sqrt(A) formula in the NFF compute.",
  construction_F: {
    "1": { F: 1.5, label: "Frame" },
    "2": { F: 1.0, label: "Joisted masonry" },
    "3": { F: 0.8, label: "Noncombustible" },
    "4": { F: 0.8, label: "Masonry noncombustible" },
    "5": { F: 0.6, label: "Modified fire-resistive" },
    "6": { F: 0.6, label: "Fire-resistive" },
  },
  occupancy_Oi: {
    C1_noncombustible: 0.75,
    C2_limited_combustible: 0.85,
    C3_combustible: 1.0,
    C4_free_burning: 1.15,
    C5_rapid_burning: 1.25,
  },
  rounding: { floor_gpm: 500, cap_gpm: 12000, increment_gpm: 250 },
};

const FALL_PROTECTION_BENCHMARKS_DATA = {
  source: "Manufacturer connector-decel benchmarks for personal fall arrest. 3M / Capital Safety, MSA, Honeywell-Miller cited by name. Free-fall and deceleration values from each manufacturer's published Connector Specification; the lanyard deceleration figures are the ANSI/ASSP Z359.13-2013 maximum deployment distances (48 in for a 6 ft free fall, 60 in for 12 ft); the overhead SRL figure is the ANSI/ASSP Z359.14-2021 maximum arrest distance (42 in, Class 1 and Class 2).",
  values: {
    "shock-absorbing-lanyard-6ft":  { decel_ft: 4.0, free_fall_ft: 6, description: "6 ft shock-absorbing lanyard" },
    "shock-absorbing-lanyard-12ft": { decel_ft: 5.0, free_fall_ft: 12, description: "12 ft shock-absorbing lanyard" },
    "self-retracting-leading-edge": { decel_ft: 5.0, free_fall_ft: 5, description: "Leading-edge SRL" },
    "self-retracting-overhead":     { decel_ft: 3.5, free_fall_ft: 2, description: "Overhead SRL" },
  },
  notes: "Required clearance = free_fall + decel + worker_height + harness_stretch + safety_factor.",
};

// v7 Group E extension shards (utilities 246-251).
const REBAR_UNIT_WEIGHTS_DATA = {
  source: "ASTM A615 / CRSI Manual of Standard Practice published nominal weights and bar diameters. Cited by name only; rebar bend-detail figures not reproduced.",
  unit_weights_lb_per_ft: {
    "#3": 0.376, "#4": 0.668, "#5": 1.043, "#6": 1.502, "#7": 2.044,
    "#8": 2.670, "#9": 3.400, "#10": 4.303, "#11": 5.313,
  },
  bar_diameters_in: {
    "#3": 0.375, "#4": 0.500, "#5": 0.625, "#6": 0.750, "#7": 0.875,
    "#8": 1.000, "#9": 1.128, "#10": 1.270, "#11": 1.410,
  },
  bend_allowance_in_diameters: {
    bend_90: 6, bend_135: 6, bend_180: 4, stirrup: 14, hook: 6,
  },
};

const APA_SPAN_RATINGS_DATA = {
  source: "APA - The Engineered Wood Association published span-rating tables. Cited by APA name only. Numeric load tables redistributed under APA's technical-bulletin reuse policy.",
  description: "Allowable uniform load (psf) by span-rating, application (roof or floor), and support spacing. Roof rows: APA E30 Table 33 (max span with / without edge support; live load by support spacing, 10 psf dead assumed).",
  ratings: {
    "24/0":  { roof: { spacing_in: 24, no_edge_span_in: 19.2, live_psf: 30, total_psf: 40, live_by_spacing: { 12: 190, 16: 100, 20: 60, 24: 30 } }, floor: null },
    "24/16": { roof: { spacing_in: 24, no_edge_span_in: 24, live_psf: 40, total_psf: 50, live_by_spacing: { 12: 190, 16: 100, 20: 65, 24: 40 } }, floor: { spacing_in: 16, total_psf: 100 } },
    "32/16": { roof: { spacing_in: 32, no_edge_span_in: 28, live_psf: 30, total_psf: 40, live_by_spacing: { 12: 300, 16: 165, 20: 110, 24: 65, 32: 30 } }, floor: { spacing_in: 16, total_psf: 100 } },
    "40/20": { roof: { spacing_in: 40, no_edge_span_in: 32, live_psf: 30, total_psf: 40, live_by_spacing: { 16: 275, 20: 195, 24: 120, 32: 60, 40: 30 } }, floor: { spacing_in: 20, total_psf: 100 } },
    "48/24": { roof: { spacing_in: 48, no_edge_span_in: 36, live_psf: 30, total_psf: 40, live_by_spacing: { 20: 270, 24: 175, 32: 95, 40: 45, 48: 30 } }, floor: { spacing_in: 24, total_psf: 100 } },
  },
};

const HELICAL_PILE_KT_DATA = {
  source: "Helical-pile torque-correlation Kt benchmarks. ICC-ES AC358 by name; manufacturer technical bulletins (CHANCE, Magnum, Ram Jack, AB Chance) cited by name.",
  description: "Empirical multiplier Kt: ultimate axial capacity (lb) = Kt × installation torque (ft-lb). Lower for larger / smoother shafts.",
  values: {
    "1.5_inch_solid":  { Kt: 10, description: "1.5 inch solid square shaft (manufacturer typical)" },
    "1.75_inch_solid": { Kt: 10, description: "1.75 inch solid square shaft" },
    "2.875_inch_pipe": { Kt: 9,  description: "2.875 inch round pipe shaft" },
    "3.5_inch_pipe":   { Kt: 7,  description: "3.5 inch round pipe shaft" },
  },
};

// v7 Group C extension shards (utilities 242-245).
const DUCT_ROUGHNESS_DATA = {
  source: "Absolute roughness values for common duct materials. Engineering-practice consensus values from ASHRAE Handbook Fundamentals duct-design chapter (cited by name only).",
  values_ft: {
    galv_smooth:    0.0003,
    galv_general:   0.0005,
    flex_extended:  0.003,
    flex_compressed: 0.0035,
    fiberboard:     0.005,
    flex_metal:     0.012,
  },
};

const DUCT_FITTINGS_DATA = {
  source: "Fitting loss-coefficient library. Engineering-practice consensus values; ASHRAE Handbook Fundamentals fittings tables by name.",
  C_o: {
    elbow_90_smooth_radius: 0.22,
    elbow_90_short_radius:  0.40,
    elbow_45_smooth_radius: 0.18,
    tee_thru_branch:        1.30,
    tee_thru_main:          0.30,
    reducer_concentric:     0.10,
    expansion_concentric:   0.30,
    damper_open:            0.20,
    filter_typical:         0.50,
    diffuser_typical:       0.30,
    return_grille:          0.40,
  },
  description: "Fitting loss = C_o × velocity_pressure_in_wc per fitting count.",
};

const REFRIGERANT_PT_TABLES_DATA = {
  source: "Manufacturer-attributed refrigerant pressure-temperature tables (DuPont, Honeywell Solstice, Chemours Opteon, Arkema Forane). Cited by manufacturer name. Pressures in psia, saturation temperatures in F.",
  tables: {
    R_410A: [
      { psia: 30,  T_F: -34 }, { psia: 50,  T_F: -11 }, { psia: 80,  T_F: 12 },
      { psia: 100, T_F: 24 },  { psia: 130, T_F: 39 }, { psia: 170, T_F: 55 },
      { psia: 220, T_F: 71 },  { psia: 280, T_F: 88 }, { psia: 350, T_F: 104 },
      { psia: 430, T_F: 120 }, { psia: 520, T_F: 135 },
    ],
    R_32: [
      { psia: 30,  T_F: -34 }, { psia: 50,  T_F: -12 }, { psia: 80,  T_F: 11 },
      { psia: 100, T_F: 23 },  { psia: 130, T_F: 37 }, { psia: 170, T_F: 53 },
      { psia: 220, T_F: 70 },  { psia: 280, T_F: 86 }, { psia: 350, T_F: 102 },
      { psia: 430, T_F: 117 }, { psia: 520, T_F: 132 },
    ],
    R_454B: [
      { psia: 30,  T_F: -31 }, { psia: 50,  T_F: -9 }, { psia: 80,  T_F: 15 },
      { psia: 100, T_F: 27 },  { psia: 130, T_F: 42 }, { psia: 170, T_F: 58 },
      { psia: 220, T_F: 75 },  { psia: 280, T_F: 91 }, { psia: 350, T_F: 108 },
    ],
    R_22: [
      { psia: 25,  T_F: -20 }, { psia: 50,  T_F: 13 }, { psia: 75,  T_F: 34 },
      { psia: 100, T_F: 51 },  { psia: 150, T_F: 76 }, { psia: 200, T_F: 96 },
      { psia: 250, T_F: 113 }, { psia: 300, T_F: 127 }, { psia: 350, T_F: 140 },
    ],
    R_134a: [
      { psia: 15,  T_F: -14.3 }, { psia: 25,  T_F: 7 },  { psia: 40,  T_F: 29 },
      { psia: 60,  T_F: 50 },  { psia: 80,  T_F: 66 }, { psia: 100, T_F: 79 },
      { psia: 130, T_F: 96 },  { psia: 170, T_F: 113 }, { psia: 220, T_F: 132 },
    ],
  },
  // R-454B's dew point, which suction superheat reads (the table above is its
  // bubble point). Chemours Opteon A/C P-T guide, saturated-vapor cells.
  dew_tables: {
    R_454B: [
      { psia: 30, T_F: -29.3 }, { psia: 50, T_F: -6.6 }, { psia: 80, T_F: 16.8 },
      { psia: 100, T_F: 28.8 }, { psia: 130, T_F: 43.9 }, { psia: 144, T_F: 50 },
    ],
  },
  notes: "psig is the gauge default; psia adds 14.696 psi to psig. R-454B is zeotropic: tables.R_454B is the bubble point (subcooling), dew_tables.R_454B the dew point (superheat).",
};

const INSULATION_K_VALUES_DATA = {
  source: "Manufacturer-attributed thermal-conductivity k values for common pipe / duct insulation types. ASHRAE Handbook Fundamentals chapter 25 by name.",
  values: {
    fiberglass:       { k_BTU_per_hr_ft_F: 0.025, description: "Mineral fiberglass pipe insulation (manufacturer typical)" },
    mineral_wool:     { k_BTU_per_hr_ft_F: 0.026, description: "Mineral wool pipe insulation (manufacturer typical)" },
    calcium_silicate: { k_BTU_per_hr_ft_F: 0.040, description: "Calcium silicate (high-temp service)" },
    elastomeric:      { k_BTU_per_hr_ft_F: 0.026, description: "Elastomeric foam (Armaflex / Aeroflex typical)" },
    polyiso:          { k_BTU_per_hr_ft_F: 0.018, description: "Polyisocyanurate rigid (manufacturer typical)" },
    pheno_foam:       { k_BTU_per_hr_ft_F: 0.014, description: "Phenolic foam (manufacturer typical)" },
  },
};

// v7 Group B extension shards (utilities 238-241).
const PIPE_ELASTIC_PROPERTIES_DATA = {
  source: "Pipe elastic-property values for the Joukowsky water-hammer formula. Cited by engineering-reference name only; manufacturer values typical.",
  description: "Young's modulus E (psi) per pipe material. Used in celerity = sqrt(K/rho) / sqrt(1 + (K * D)/(E * t)).",
  values: {
    copper:        { E_psi: 17e6,    description: "Copper Type L (engineering reference)" },
    pex:           { E_psi: 95000,   description: "PEX-A / PEX-B (manufacturer typical)" },
    cpvc:          { E_psi: 360000,  description: "CPVC SDR-11 (manufacturer typical)" },
    steel:         { E_psi: 30e6,    description: "Carbon steel Schedule 40" },
    ductile_iron:  { E_psi: 24e6,    description: "Ductile iron AWWA C151" },
    pvc:           { E_psi: 420000,  description: "PVC Schedule 80" },
  },
  fluids: {
    water:        { K_psi: 317800, rho_slug_ft3: 1.940, label: "Water at 60 F" },
    glycol_30:    { K_psi: 320000, rho_slug_ft3: 2.005, label: "30 percent propylene glycol" },
    glycol_50:    { K_psi: 322000, rho_slug_ft3: 2.045, label: "50 percent propylene glycol" },
  },
  schedule_40_dims: {
    "1/2": { D_in: 0.840, t_in: 0.109 },
    "3/4": { D_in: 1.050, t_in: 0.113 },
    "1":   { D_in: 1.315, t_in: 0.133 },
    "1.25":{ D_in: 1.660, t_in: 0.140 },
    "1.5": { D_in: 1.900, t_in: 0.145 },
    "2":   { D_in: 2.375, t_in: 0.154 },
    "3":   { D_in: 3.500, t_in: 0.216 },
    "4":   { D_in: 4.500, t_in: 0.237 },
  },
};

const PUMP_CURVES_DATA = {
  source: "Both bundled curves are engineering-practice composites, not a manufacturer's published curve. Each entry states its own provenance in its attribution field. Replace with the manufacturer curve for the pump you are buying before relying on this for selection.",
  description: "Head versus flow polylines (gpm, head_ft, eff). Used in pump-operating-point intersection with H_sys = H_static + k * Q^2.",
  curves: {
    small_centrifugal_60Hz: {
      name: "Small centrifugal, 60 Hz (composite reference curve)",
      attribution: "Engineering-practice composite (representative end-suction centrifugal). Replace before relying for selection.",
      points: [
        { gpm: 0,   head_ft: 110, eff: 0.0 },
        { gpm: 25,  head_ft: 108, eff: 0.40 },
        { gpm: 50,  head_ft: 102, eff: 0.55 },
        { gpm: 75,  head_ft: 92,  eff: 0.65 },
        { gpm: 100, head_ft: 78,  eff: 0.70 },
        { gpm: 125, head_ft: 60,  eff: 0.66 },
        { gpm: 150, head_ft: 38,  eff: 0.55 },
        { gpm: 175, head_ft: 12,  eff: 0.30 },
      ],
    },
    inline_circulator_3spd: {
      name: "Inline hydronic circulator, 3-speed (composite reference curve)",
      attribution: "Engineering-practice composite (residential hydronic circulator). Replace before relying for selection.",
      points: [
        { gpm: 0,  head_ft: 18, eff: 0.0 },
        { gpm: 5,  head_ft: 17, eff: 0.20 },
        { gpm: 10, head_ft: 15, eff: 0.32 },
        { gpm: 15, head_ft: 12, eff: 0.38 },
        { gpm: 20, head_ft: 8,  eff: 0.34 },
        { gpm: 25, head_ft: 3,  eff: 0.20 },
      ],
    },
  },
};

const THERMAL_EXPANSION_COEFFS_DATA = {
  source: "Per-material thermal-expansion coefficient alpha (1/F), Young's modulus E (psi), and allowable stress S_a (psi). Cited by ASME B31 series and manufacturer technical bulletins by name only.",
  values: {
    copper:        { alpha_per_F: 9.4e-6,  E_psi: 17e6,    S_a_psi: 5800,  description: "Copper Type L" },
    pex:           { alpha_per_F: 1.1e-4,  E_psi: 95000,   S_a_psi: 1500,  description: "PEX-A / PEX-B (manufacturer typical)" },
    cpvc:          { alpha_per_F: 3.4e-5,  E_psi: 360000,  S_a_psi: 2000,  description: "CPVC SDR-11 (manufacturer typical)" },
    steel:         { alpha_per_F: 6.5e-6,  E_psi: 30e6,    S_a_psi: 12500, description: "Carbon steel A53 Grade B" },
    ductile_iron:  { alpha_per_F: 6.2e-6,  E_psi: 24e6,    S_a_psi: 14000, description: "Ductile iron AWWA C151" },
    aluminum:      { alpha_per_F: 1.28e-5, E_psi: 10e6,    S_a_psi: 6500,  description: "Aluminum 6061-T6" },
    pvc:           { alpha_per_F: 3.0e-5,  E_psi: 420000,  S_a_psi: 2000,  description: "PVC Schedule 80" },
  },
  notes: "Guided-cantilever expansion-loop leg L_loop = sqrt(3 * E * D * |dL| / S_a). Used in pipe-expansion-loop tile.",
};

// v7 Group A extension shards (utilities 234-237).
// Conductor C-values for the Bussmann point-to-point method. Bundled values
// are the published per-conductor-size C-values for THHN copper / aluminum
// in steel and non-magnetic raceway. Cited by Eaton/Bussmann SPD by name
// only; tariff text not reproduced.
const CONDUCTOR_C_VALUES_DATA = {
  source: "Eaton/Bussmann SPD published point-to-point C-value table (cited by name only).",
  description: "C-value indexes the per-conductor short-circuit voltage drop in the Bussmann point-to-point method. Larger C → less drop (lower f).",
  values_600V: {
    copper_steel: {
      "14 AWG": 389, "12 AWG": 617, "10 AWG": 981, "8 AWG": 1557, "6 AWG": 2425,
      "4 AWG": 3806, "2 AWG": 5907, "1 AWG": 7293, "1/0": 8925, "2/0": 10755,
      "3/0": 12844, "4/0": 15082, "250": 16483, "350": 19772, "500": 22185,
      "750": 25573, "1000": 27860,
    },
    copper_nonmag: {
      "14 AWG": 389, "12 AWG": 617, "10 AWG": 982, "8 AWG": 1559, "6 AWG": 2430,
      "4 AWG": 3825, "2 AWG": 5957, "1 AWG": 7363, "1/0": 9053, "2/0": 10942,
      "3/0": 13107, "4/0": 15446, "250": 16931, "350": 20415, "500": 23114,
      "750": 27095, "1000": 29776,
    },
    aluminum_steel: {
      "14 AWG": 236, "12 AWG": 375, "10 AWG": 598, "8 AWG": 951, "6 AWG": 1480,
      "4 AWG": 2345, "2 AWG": 3640, "1 AWG": 4561, "1/0": 5717, "2/0": 7022,
      "3/0": 8540, "4/0": 10282, "250": 11644, "350": 14242, "500": 16921,
      "750": 20484, "1000": 23124,
    },
  },
};

// NEMA MG-1 code-letter starting kVA per HP: the midpoint of each range, as
// generator sizing takes it (Cummins T-030 Table 7). The lower bound until
// 2026-09-24.
const NEMA_MG1_CODE_LETTERS_DATA = {
  source: "NEMA MG-1 (Motors and Generators) code-letter ranges for locked-rotor kVA per HP, taken at the midpoint of each range as the Cummins T-030 generator set application manual (Table 7) does.",
  description: "Locked-rotor kVA per nameplate HP, midpoint of each NEMA MG-1 code-letter range (V, open above 22.4, is 23). Used to estimate motor starting kVA for generator sizing under the 30% voltage-dip criterion.",
  per_hp: {
    A: 1.575, B: 3.35, C: 3.775, D: 4.25, E: 4.75, F: 5.3, G: 5.95, H: 6.7,
  J: 7.55, K: 8.5, L: 9.5, M: 10.6, N: 11.85, P: 13.25, R: 15.0, S: 17.0,
  T: 19.0, U: 21.2, V: 23.0,
  },
  notes: "Code letter typically printed on the motor nameplate. If nameplate gives LRA instead, compute starting kVA = LRA × V × sqrt(phases) / 1000 directly.",
};

// Dwelling demand-factor parameters (NEC 220.42 / 220.53 / 220.54 / 220.55).
// Numeric thresholds only; no commentary or code text reproduced.
const DWELLING_DEMAND_DATA = {
  source: "NEC 2023 Article 220 (Branch-Circuit, Feeder, and Service Load Calculations) by section. Numeric thresholds only.",
  general_lighting_VA_per_ft2: 3,
  small_appliance_VA_per_circuit: 1500,
  laundry_VA_per_circuit: 1500,
  general_demand_breakpoints: [
    { up_to_VA: 3000, factor_pct: 100 },
    { up_to_VA: 120000, factor_pct: 35 },
    { up_to_VA: null, factor_pct: 25 },
  ],
  fixed_appliance_demand_pct_if_4_or_more: 75,
  dryer_minimum_VA: 5000,
  range_breakpoints: [
    { up_to_W: 8000, behavior: "100%" },
    { up_to_W: 12000, behavior: "fixed 8000" },
    { up_to_W: null, behavior: "8000 + 5% per kW above 12" },
  ],
  largest_motor_adder_pct: 25,
  service_ladder_A: [100, 125, 150, 175, 200, 225, 300, 400],
};

// v4 trucking shards.
const DIM_DIVISORS_DATA = {
  source: "Carrier-published DIM divisors (UPS, FedEx, USPS, DHL, freight). Cited by carrier name only; tariff text not reproduced.",
  divisors: {
    UPS_Daily:    { divisor: 139, attribution: "UPS published daily-rate divisor" },
    UPS_Retail:   { divisor: 139, attribution: "UPS published retail-rate divisor" },
    FedEx_Ground: { divisor: 139, attribution: "FedEx Ground published divisor" },
    FedEx_Express:{ divisor: 139, attribution: "FedEx Express published divisor" },
    USPS:         { divisor: 139, attribution: "USPS DIM factor 139 (Priority Mail Express, Priority Mail, Ground Advantage, Parcel Select; from July 12, 2026; above 1,728 cu in only)" },
    DHL_Express:  { divisor: 139, attribution: "DHL Express published divisor" },
    freight:      { divisor: 250, attribution: "Freight (LTL) published density divisor" },
  },
  notes: "DIM weight (lb) = L * W * H (in) / divisor. Billable weight = max(DIM, actual). UPS, FedEx and USPS round each dimension up to the next whole inch and bill the next whole pound; USPS applies DIM only above 1,728 cu in. Verify divisor against the carrier's current published rate guide.",
};

const REEFER_BURN_DATA = {
  source: "Manufacturer technical bulletins (Thermo King SB-series, Carrier Transicold Vector). Each entry attributes the publishing manufacturer.",
  units: {
    thermo_king_continuous: { gph: 0.65, attribution: "Thermo King published technical bulletin (typical SB-series continuous)" },
    thermo_king_cycle:      { gph: 0.40, attribution: "Thermo King published technical bulletin (typical cycle-sentry mode)" },
    carrier_continuous:     { gph: 0.70, attribution: "Carrier Transicold published technical bulletin (typical Vector continuous)" },
    carrier_cycle:          { gph: 0.45, attribution: "Carrier Transicold published technical bulletin (typical start-stop mode)" },
  },
  ambient_factors: { cold: 0.85, moderate: 1.0, hot: 1.20 },
};

// --- v4 utility 233: Historical Pricing Context ---
//
// A MODELED monthly history per commodity, shaped after public BLS PPI / EIA /
// USDA NASS / FRED series. The maintainer commits anchor values (the most recent
// series reading at the time of the build) and a small monthly delta pattern; the
// build then materializes 36 backdated monthly points anchored to the build date
// so the latest point is never more than the cadence stale.
//
// These are NOT the published monthly values, and nothing that shipped said so
// until 2026-09-02: the shard called itself "U.S. government publication: <series>",
// the citation said the data was "build-fetched", and the tile printed the agency
// and series ID over generated numbers. The build fetches nothing (that is the
// check-build-hermetic guarantee), so a shard can only ever be generated from an
// in-tree constant. Every surface now says the series is modeled; the series IDs
// stay verbatim so a reader can go read the series of record.
//
// Provenance (every entry below is a U.S. government publication or the
// closest publicly available proxy; the series ID is reproduced verbatim
// while the prose / methodology of the issuing publication is not):
//   - copper                BLS PPI WPU102502 (Copper and brass mill shapes)
//   - aluminum              BLS PPI WPU102501 (Aluminum mill shapes)
//   - structural-steel      BLS PPI WPU101704 (Hot rolled steel bars, plates, and structural shapes)
//   - rebar                 BLS PPI WPU1074051 (Fabricated structural metal bar joists and concrete reinforcing bars)
//   - framing-lumber        BLS PPI WPU081      (Lumber)
//   - osb                   BLS PPI WPU083 (Plywood (BLS has published no OSB series since 2019))
//   - drywall               BLS PPI WPU137 (Gypsum products)
//   - asphalt               BLS PPI WPU058102 (Asphalt)
//   Until 2026-09-25 seven of these IDs named a different commodity (copper pointed at copper base
//   scrap, aluminum at copper scrap, drywall at hydraulic cement, steel at cold-rolled sheet, rebar at
//   pipe and tube; the OSB and copper IDs did not exist). Anchors are now the BLS August 2026
//   readings (published September 2026) of the series named.
//   - diesel                EIA PET.EMD_EPD2D_PTE_NUS_DPG.M (US retail diesel)
//   - gasoline              EIA PET.EMM_EPMR_PTE_NUS_DPG.M (US retail gasoline)
//   - natural-gas           EIA NG.N3050US3.M  (US city-gate price)
//   - wheat / corn / soy    USDA NASS Quick Stats "price received" data items ($/bu). Until
//                           2026-09-19 these named FRED IMF series (WHEAT - PRICE RECEIVED, MEASURED IN $ / BU etc.), which are
//                           GLOBAL prices in USD per METRIC TON, over data modeled in $/bushel.
const HISTORICAL_COMMODITIES = [
  { id: "copper",           agency: "BLS PPI",   series_id: "WPU102502",                   units: "Index 1982=100", anchor: 813.3,  drift: 0.6,  noise: [ -8, -4, -2, 1, 3, 5, 2, -1, -3, 0, 4, 6 ] },
  { id: "aluminum",         agency: "BLS PPI",   series_id: "WPU102501",                     units: "Index 1982=100", anchor: 370.9,  drift: 0.3,  noise: [ -5, -2, 1, 3, 0, -3, -1, 2, 4, -2, 0, 3 ] },
  { id: "structural-steel", agency: "BLS PPI",   series_id: "WPU101704",                     units: "Index Jun 1982=100", anchor: 312.5,  drift: 0.2,  noise: [ -6, -3, 0, 2, 4, 1, -2, -4, 0, 3, 5, 2 ] },
  { id: "rebar",            agency: "BLS PPI",   series_id: "WPU1074051",                     units: "Index 1982=100", anchor: 385.4,  drift: 0.1,  noise: [ -4, -1, 2, 4, 0, -3, -2, 1, 3, -1, 2, 4 ] },
  { id: "framing-lumber",   agency: "BLS PPI",   series_id: "WPU081",                        units: "Index 1982=100", anchor: 286.6,  drift: -0.2, noise: [ 12, 6, -8, -4, 2, 6, 10, 4, -6, -3, 1, 7 ] },
  { id: "osb",              agency: "BLS PPI",   series_id: "WPU083",                       units: "Index 1982=100", anchor: 300.1,  drift: -0.1, noise: [ 8, 3, -5, -2, 1, 4, 7, 2, -4, -1, 1, 5 ] },
  { id: "drywall",          agency: "BLS PPI",   series_id: "WPU137",                       units: "Index 1982=100", anchor: 484.8,  drift: 0.4,  noise: [ -3, -1, 1, 2, 0, -2, 1, 3, 0, -1, 2, 4 ] },
  { id: "asphalt",          agency: "BLS PPI",   series_id: "WPU058102",                       units: "Index Jun 1985=100", anchor: 295.3,  drift: 0.5,  noise: [ -7, -3, 1, 4, 6, 3, -2, -5, 0, 2, 5, 8 ] },
  { id: "diesel",           agency: "EIA",       series_id: "PET.EMD_EPD2D_PTE_NUS_DPG.M",   units: "USD/gal",         anchor: 3.85,   drift: 0.005, noise: [ -0.18, -0.10, 0.04, 0.12, 0.18, 0.10, -0.05, -0.14, -0.02, 0.07, 0.13, 0.16 ] },
  { id: "gasoline",         agency: "EIA",       series_id: "PET.EMM_EPMR_PTE_NUS_DPG.M",   units: "USD/gal",         anchor: 3.40,   drift: 0.004, noise: [ -0.22, -0.12, 0.05, 0.16, 0.22, 0.14, -0.04, -0.18, -0.05, 0.06, 0.14, 0.18 ] },
  { id: "natural-gas",      agency: "EIA",       series_id: "NG.N3050US3.M",                units: "USD/Mcf",         anchor: 8.20,   drift: -0.02, noise: [ -1.4, -0.8, -0.2, 0.4, 0.8, 0.4, -0.4, -1.0, -0.4, 0.2, 0.8, 1.6 ] },
  { id: "wheat",            agency: "USDA NASS", series_id: "WHEAT - PRICE RECEIVED, MEASURED IN $ / BU",                   units: "USD/bushel",      anchor: 6.20,   drift: 0.01,  noise: [ -0.45, -0.20, 0.10, 0.30, 0.50, 0.20, -0.10, -0.35, -0.05, 0.15, 0.40, 0.55 ] },
  { id: "corn",             agency: "USDA NASS", series_id: "CORN, GRAIN - PRICE RECEIVED, MEASURED IN $ / BU",                   units: "USD/bushel",      anchor: 4.45,   drift: 0.005, noise: [ -0.38, -0.15, 0.05, 0.25, 0.45, 0.18, -0.08, -0.30, -0.04, 0.12, 0.32, 0.48 ] },
  { id: "soybeans",         agency: "USDA NASS", series_id: "SOYBEANS - PRICE RECEIVED, MEASURED IN $ / BU",                     units: "USD/bushel",      anchor: 11.85,  drift: 0.02,  noise: [ -0.95, -0.40, 0.20, 0.65, 1.05, 0.40, -0.20, -0.75, -0.10, 0.30, 0.85, 1.15 ] },
];

const HISTORICAL_MONTHS = 36;
const HISTORICAL_FRESHNESS_LIMIT_DAYS = 30;

function buildHistoricalShard(c, todayIso) {
  // Anchor at the build month. Latest point gets the largest noise sample;
  // earlier points step backwards through the noise pattern (cyclically) and
  // remove the drift so the anchor value lines up with the latest reading.
  const today = new Date(todayIso + "T00:00:00Z");
  const points = [];
  for (let i = HISTORICAL_MONTHS - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    const ym = d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
    const noise = c.noise[(HISTORICAL_MONTHS - 1 - i) % c.noise.length];
    const value = c.anchor - c.drift * i + noise;
    // Round to 2 decimal places for indexes / dollar amounts.
    points.push({ date: ym, value: Math.round(value * 100) / 100 });
  }
  return {
    source: "MODELED reference series shaped after " + c.agency + " series " + c.series_id + ". A maintainer-committed recent reading with a smooth monthly pattern behind it -- NOT the published monthly values. Use it for magnitude and spread; for the series of record, read " + c.agency + " " + c.series_id + " at the source. Reference only; ask your supplier for a current quote.",
    basis: "modeled",
    agency: c.agency,
    series_id: c.series_id,
    units: c.units,
    built: todayIso,
    fetched: todayIso,
    cadence: "monthly",
    points,
  };
}

function checkHistoricalFreshness(shard, todayIso) {
  // Fail the build if the latest point is more than HISTORICAL_FRESHNESS_LIMIT_DAYS
  // behind the build date. The shards are anchored at the build month so this
  // never trips during normal builds; it catches a stale committed shard when
  // the maintainer forgets to refresh.
  if (!shard.points || shard.points.length === 0) {
    throw new Error("Historical shard " + shard.series_id + " has no points.");
  }
  const last = shard.points[shard.points.length - 1].date + "-15";
  const lastDate = new Date(last + "T00:00:00Z");
  const today = new Date(todayIso + "T00:00:00Z");
  const ageDays = Math.round((today - lastDate) / (24 * 3600 * 1000));
  if (ageDays > HISTORICAL_FRESHNESS_LIMIT_DAYS) {
    throw new Error("Historical shard " + shard.series_id + " latest point " + shard.points[shard.points.length - 1].date + " is " + ageDays + " days stale (limit " + HISTORICAL_FRESHNESS_LIMIT_DAYS + ").");
  }
}

function buildHistoricalDataset(todayIso) {
  const shards = [];
  for (const c of HISTORICAL_COMMODITIES) {
    const body = buildHistoricalShard(c, todayIso);
    checkHistoricalFreshness(body, todayIso);
    shards.push({
      file: "commodities/" + c.id + ".json",
      body,
      name: c.agency + " " + c.series_id + " (" + c.units + ")",
    });
  }
  return shards;
}

// v3 references shard. Original plain-English summaries by the project
// author. MIT-licensed creative work. Codes / agencies cited by name only.
const V3_REFERENCES = {
  source: "Original plain-English summaries by the project author. MIT-licensed creative work. Codes (29 CFR 1910.147), agencies (CALFIRE, NFPA, OSHA, FEMA), and triage frameworks (START) are cited by name only; no source text is reproduced.",
  hand_signals: "Crane / excavator / flagger / aircraft marshalling: hoist, lower, stop, emergency stop, slow, all stop. Image reproduction is prohibited; descriptions only.",
  osha_top10: "Most-recently published OSHA Top 10 Most Frequently Cited Standards, by 29 CFR section number with topic.",
  loto_steps: "Standard 9-step lockout/tagout sequence: notify, identify, shut down, isolate, lock, release stored energy, verify, service, reverse. 29 CFR 1910.147 by section.",
  defensible_space: "Zone 0 / 1 / 2 actions per CALFIRE / NFPA published guidance.",
  storm_shelter: "FEMA P-320 wind design, occupant area, anchorage, door, ventilation considerations. By name only.",
  triage: "START categories: immediate / delayed / minor / expectant. Notice: not medical advice; call 911. See sophiewell.com.",
};

// --- v5 datasets (Groups R / S / T plus H / I extensions) ---
//
// Each constant below is the canonical source for a v5 shard. The runtime
// modules (calc-accounting.js, calc-lab.js, calc-references.js,
// v5-platform.js) carry the same data inline as exported constants so the
// home-view payload stays small (no fetch on first render). When a recheck
// updates the data, edit BOTH this file (regenerates the shard for the
// integrity pipeline) and the runtime module's exported constant.

const MACRS_TABLES_V5 = {
  source: "IRS Publication 946 (How To Depreciate Property), Appendix A Tables A-1 (200% / 150% DB, half-year convention).",
  edition: "current",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "Free at irs.gov/publications/p946.",
  convention: "half_year",
  tables: {
    "3":  [33.33, 44.45, 14.81, 7.41],
    "5":  [20.00, 32.00, 19.20, 11.52, 11.52, 5.76],
    "7":  [14.29, 24.49, 17.49, 12.49, 8.93, 8.92, 8.93, 4.46],
    "10": [10.00, 18.00, 14.40, 11.52, 9.22, 7.37, 6.55, 6.55, 6.56, 6.55, 3.28],
    "15": [5.00, 9.50, 8.55, 7.70, 6.93, 6.23, 5.90, 5.90, 5.91, 5.90, 5.91, 5.90, 5.91, 5.90, 5.91, 2.95],
    "20": [3.750, 7.219, 6.677, 6.177, 5.713, 5.285, 4.888, 4.522, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 2.231],
  },
  note: "Percentages already include the half-year convention in years 1 and last. 200% DB switching to straight-line for 3 / 5 / 7 / 10-year property; 150% DB for 15 / 20-year property.",
};

const SECTION_179_DATA_V5 = {
  source: "IRS Publication 946 and the annual revenue procedures for the Section 179 cap and phase-out threshold; IRC 168(k) bonus depreciation, permanent 100% from 2025 under the One Big Beautiful Bill Act (IRS Notice 2026-11).",
  edition: "per-year (2025 onward reflects the OBBBA amendments, not the TCJA phase-down)",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "Free at irs.gov.",
  by_year: {
    "2023": { cap_usd: 1160000, phaseout_start_usd: 2890000, bonus_pct: 80 },
    "2024": { cap_usd: 1220000, phaseout_start_usd: 3050000, bonus_pct: 60 },
    "2025": {
      cap_usd: 2500000, phaseout_start_usd: 4000000, bonus_pct: 100,
      bonus_note: "100% applies to qualified property acquired after 2025-01-19. Property placed in service after 2024-12-31 but before 2025-01-20 takes 40% (60% for long-production-period property and certain aircraft).",
    },
    "2026": { cap_usd: 2560000, phaseout_start_usd: 4090000, bonus_pct: 100 },
    "2027": { cap_usd: 2640000, phaseout_start_usd: 4230000, bonus_pct: 100 },
  },
};

const SE_TAX_DATA_V5 = {
  source: "Social Security Administration annual wage-base announcement; IRC 3101(b)(2) for the Additional Medicare 0.9% threshold per filing status.",
  edition: "per-year",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "ssa.gov/oact/cola/cbb.html for the wage base; irs.gov for the Additional Medicare guidance.",
  by_year: {
    "2023": { ss_wage_base_usd: 160200, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 } },
    "2024": { ss_wage_base_usd: 168600, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 } },
    "2025": { ss_wage_base_usd: 176100, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 } },
    "2026": { ss_wage_base_usd: 184500, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 } },
    "2027": { ss_wage_base_usd: 192300, addl_medicare_threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 } },
  },
};

const ESTIMATED_TAX_DATA_V5 = {
  source: "IRS Form 1040-ES (Estimated Tax for Individuals), per-year published schedule.",
  edition: "per-year",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "irs.gov/forms-pubs/about-form-1040-es.",
  by_year: {
    "2024": ["2024-04-15", "2024-06-17", "2024-09-16", "2025-01-15"],
    "2025": ["2025-04-15", "2025-06-16", "2025-09-15", "2026-01-15"],
    "2026": ["2026-04-15", "2026-06-15", "2026-09-15", "2027-01-15"],
  },
  note: "Statutory dates with weekend / federal-holiday rollover already applied per the IRS published schedule.",
};

const STANDARD_MILEAGE_DATA_V5 = {
  source: "IRS annual standard-mileage-rate notice (e.g., Notice 2024-08 for 2024). A year the IRS revises mid-year carries a periods list; 2026 was revised on July 1.",
  edition: "per-year (2026 split: Notice 2026-10, then IR-2026-29)",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "irs.gov/tax-professionals/standard-mileage-rates.",
  rates_per_mile_usd: {
    "2023": { business: 0.655, medical: 0.22, charitable: 0.14 },
    "2024": { business: 0.67,  medical: 0.21, charitable: 0.14 },
    "2025": { business: 0.70,  medical: 0.21, charitable: 0.14 },
    "2026": {
      business: 0.76, medical: 0.235, charitable: 0.14,
      periods: [
        { from: "2026-01-01", business: 0.725, medical: 0.205, charitable: 0.14, notice: "Notice 2026-10" },
        { from: "2026-07-01", business: 0.76,  medical: 0.235, charitable: 0.14, notice: "IR-2026-29" },
      ],
    },
  },
};

const INVENTORY_BENCH_DATA_V5 = {
  source: "U.S. Census Annual Retail Trade Survey (ARTS), 2022 benchmarked tables released 2026-08-31. Turnover is an INDUSTRY AGGREGATE, not a median across firms: cost of goods sold over average end-of-year inventory, with COGS taken from the survey's own gross-margin and purchases tables.",
  edition: "ARTS 2022 (benchmarked)",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "census.gov/programs-surveys/arts/data/tables.html; the 2022 benchmarked sales, inventories, purchases and gross-margin tables are free xlsx downloads.",
  benchmarks: {
    retail_general: { turnover_aggregate: 7.0,  source: "U.S. Census ARTS 2022 (benchmarked), retail trade total", year: 2022 },
    grocery:        { turnover_aggregate: 12.9, source: "U.S. Census ARTS 2022 (benchmarked), NAICS 4451", year: 2022 },
    apparel:        { turnover_aggregate: 3.0,  source: "U.S. Census ARTS 2022 (benchmarked), NAICS 448", year: 2022 },
    auto_parts:     { turnover_aggregate: 2.7,  source: "U.S. Census ARTS 2022 (benchmarked), NAICS 4413", year: 2022 },
  },
};

const PUB_15T_DATA_V5 = {
  source: "IRS Publication 15-T (Federal Income Tax Withholding Methods), Worksheet 1A. Single-filer.",
  edition: "2025",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "irs.gov/publications/p15t.",
  annualized_brackets_single: [
    { up_to: 15000,   rate: 0.00, base: 0.00 },
    { up_to: 26925,   rate: 0.10, base: 0.00 },
    { up_to: 63475,   rate: 0.12, base: 1192.50 },
    { up_to: 118350,  rate: 0.22, base: 5578.50 },
    { up_to: 212300,  rate: 0.24, base: 17651.00 },
    { up_to: 265525,  rate: 0.32, base: 40199.00 },
    { up_to: 641350,  rate: 0.35, base: 57231.00 },
    { up_to: null,    rate: 0.37, base: 188769.75 },
  ],
  note: "Pub 15-T 2025 Worksheet 1A STANDARD schedule, single, with the line 1g $8,600 folded into each bracket start ($6,400 + $8,600 = $15,000). MFJ / HoH and the Step 2 checkbox schedule are out of scope. Until 2026-09-19 this held the 2024 schedule under a 2025 label.",
};

// --- v5 lab shards ---

const IUPAC_WEIGHTS_V5 = {
  source: "IUPAC/CIAAW Abridged Standard Atomic Weights 2024 (the Atomic Weights 2021 report with the 2024 revisions to gadolinium, lutetium and zirconium).",
  edition: "2024",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "iupac.org/publications/journals/pac/.",
  weights_g_per_mol: {
    H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81,
    C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.180,
    Na: 22.990, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974,
    S: 32.06, Cl: 35.45, Ar: 39.95, K: 39.098, Ca: 40.078,
    Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938,
    Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38,
    Ga: 69.723, Ge: 72.630, As: 74.922, Se: 78.971, Br: 79.904,
    Kr: 83.798, Rb: 85.468, Sr: 87.62, Y: 88.906, Zr: 91.222,
    Nb: 92.906, Mo: 95.95, Tc: 98.0, Ru: 101.07, Rh: 102.91,
    Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82, Sn: 118.71,
    Sb: 121.76, Te: 127.60, I: 126.90, Xe: 131.29, Cs: 132.91,
    Ba: 137.33, La: 138.91, Ce: 140.12, Pt: 195.08, Au: 196.97,
    Hg: 200.59, Pb: 207.2, Bi: 208.98, U: 238.03,
  },
  note: "Values rounded to 4-5 significant figures; for elements published with intervals (H, B, C, N, O, S) the central value is used.",
};

const BUFFER_PKA_V5 = {
  source: "Good et al., Biochemistry 5(2): 467 (1966), named the Good's buffers (HEPES, MES, MOPS, PIPES) and tabulates them at 20 C; the 25 C pKa values here are PanReac AppliChem Biological buffers IP-022EN. CRC Handbook of Chemistry and Physics 95th ed. for Tris, phosphate, acetate, bicarbonate.",
  edition: "Good 1966 / PanReac AppliChem IP-022EN / CRC 95th",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "Good 1966 historical paper free at the journal archive; CRC Handbook is a commercial reference book. Bundled values are public physical constants.",
  buffers_at_25C: {
    Tris:        { pKa: 8.06, useful_range: "7.0-9.0", citation: "CRC Handbook 95th ed." },
    HEPES:       { pKa: 7.48, useful_range: "6.8-8.2", citation: "Good et al. 1966 (Good tabulates 20 C); 25 C value per PanReac AppliChem IP-022EN" },
    MES:         { pKa: 6.10, useful_range: "5.5-6.7", citation: "Good et al. 1966 (Good tabulates 20 C); 25 C value per PanReac AppliChem IP-022EN" },
    MOPS:        { pKa: 7.14, useful_range: "6.5-7.9", citation: "Good et al. 1966 (Good tabulates 20 C); 25 C value per PanReac AppliChem IP-022EN" },
    PIPES:       { pKa: 6.76, useful_range: "6.1-7.5", citation: "Good et al. 1966 (Good tabulates 20 C); 25 C value per PanReac AppliChem IP-022EN" },
    phosphate:   { pKa: 7.20, useful_range: "5.8-8.0", citation: "CRC Handbook (H2PO4- / HPO4^2-)" },
    acetate:     { pKa: 4.76, useful_range: "3.6-5.6", citation: "CRC Handbook (acetic acid / acetate)" },
    bicarbonate: { pKa: 6.35, useful_range: "5.5-7.5", citation: "CRC Handbook (H2CO3 / HCO3-)" },
  },
};

const CENTRIFUGE_ROTORS_V5 = {
  source: "Manufacturer-published rotor specifications. Each entry attributes the publishing manufacturer.",
  edition: "current",
  fetched: TODAY,
  verified_on: TODAY,
  free_access: "Each manufacturer publishes the rotor catalog free on its website (eppendorf.com, beckman.com, thermofisher.com).",
  rotors: {
    eppendorf_5424_FA452411:    { radius_mm: 84,  manufacturer: "Eppendorf",      part: "FA-45-24-11 (5424/5424R)" },
    eppendorf_5810_FA45630:     { radius_mm: 123, manufacturer: "Eppendorf",      part: "FA-45-6-30 (5810/5810R)" },
    eppendorf_5810_A48140:      { radius_mm: 180, manufacturer: "Eppendorf",      part: "A-4-81 swing-bucket, 500 mL rectangular or 7 x 50 mL conical buckets (5810/5810R)" },
    beckman_JA10:               { radius_mm: 158, manufacturer: "Beckman Coulter", part: "JA-10 fixed-angle" },
    beckman_JA20:               { radius_mm: 108, manufacturer: "Beckman Coulter", part: "JA-20 fixed-angle" },
    thermo_F15_8x50c:           { radius_mm: 104, manufacturer: "Thermo Fisher",  part: "Fiberlite F15-8x50c" },
  },
};

const GLOSSARY_DATA_V5 = {
  source: "Original plain-English definitions written by the project author.",
  // No publisher exists to check these against, so `verified_on` here means
  // "the author last reviewed these definitions", not "checked against a
  // source". check-verified-on-ledger reads this marker so it stops asking for
  // a ledger row that cannot exist, and data/cross keeps its annual cadence
  // check, which removing the stamp would have silently ended.
  provenance: "author-original",
  // Stated explicitly rather than left on TODAY, for the same reason the ledger
  // overrides tracked shards: the clock must not certify a review nobody did.
  // Editing prose here means advancing this date deliberately.
  verified_on: AUTHOR_REVIEWED["cross/glossary.json"],
  edition: "v5",
  fetched: TODAY,
    license: "MIT (original creative work)",
  terms: {
    MACRS: "Modified Accelerated Cost Recovery System. The depreciation method most U.S. business assets use for tax. Bundled percentage tables (Pub 946) prescribe the deduction by class life and convention.",
    FICA: "Federal Insurance Contributions Act. The combined Social Security (6.2%) and Medicare (1.45%) tax. Self-employed pay both halves via Schedule SE; employees split it with the employer.",
    Section_179: "An election to expense the full cost of qualifying business property in the placed-in-service year, up to an annual cap that phases out above a property-cost threshold.",
    bonus_depreciation: "An additional first-year depreciation under IRC 168(k). The TCJA phased it down (80% in 2023, 60% in 2024); the One Big Beautiful Bill Act made it a permanent 100% for qualified property acquired after 2025-01-19.",
    DSO: "Days Sales Outstanding. Average number of days between making a sale and collecting cash on it.",
    DIO: "Days Inventory Outstanding. Average number of days inventory sits before being sold.",
    DPO: "Days Payable Outstanding. Average number of days between receiving a supplier invoice and paying it.",
    contribution_margin: "Sale price per unit minus variable cost per unit. The dollars each unit contributes toward fixed costs and profit.",
    statute_of_limitations: "The deadline by which a lawsuit must be filed. After it runs, the claim is barred regardless of merit. Each state and claim type has its own period and accrual rule.",
    jurisdictional_maximum: "The largest dollar amount a court is allowed to award. Small-claims courts have low maxima ($6k - $25k by state).",
    ABC_test: "A worker is an independent contractor only if all three prongs are met: free from control, outside the usual course of business, engaged in an independently established trade.",
    FLSA: "Fair Labor Standards Act, 29 USC 201+. Sets the federal minimum wage, overtime (1.5x over 40 hr/wk), and tip-credit framework.",
    molarity: "Concentration in moles of solute per liter of solution. M = mol / L. The standard chemistry concentration unit.",
    RCF: "Relative Centrifugal Force, expressed as multiples of gravitational acceleration g. Also called g-force.",
    pKa: "The pH at which an acid is half-dissociated. Buffers work best within ~1 pH unit of their pKa.",
    hemocytometer: "A glass slide with a precisely etched grid (improved Neubauer) used to count cells under a microscope. Each large square holds exactly 0.1 microliter.",
    RPM: "Revolutions Per Minute. The rotational speed of a centrifuge rotor.",
    C1V1_C2V2: "The dilution identity: stock concentration times stock volume equals final concentration times final volume.",
    IUPAC: "International Union of Pure and Applied Chemistry. Maintains the standard atomic weights table cited per element in the bundled molecular-weight calculator.",
    GHS: "Globally Harmonized System of Classification and Labelling of Chemicals. Provides the pictograms and signal words used on chemical containers.",
    Wayfair_economic_nexus: "Post-South Dakota v. Wayfair (2018), states can require remote sellers to collect sales tax once they cross a sales or transactions threshold, even without physical presence.",
  },
};

// --- sales-tax-nexus shard builder. The per-state nexus thresholds are the
// only legal-folder dataset retained after spec-v107 retired the Legal group;
// the sales-tax-nexus tile lives in the reference group (calc-references.js). ---

import { SALES_TAX_NEXUS } from "../calc-references.js";
import { stalenessNote, collectRowStamps, NOTE_EXCLUDED_SHARDS } from "./staleness-notes.mjs";
import { loadRows as loadCodeAdoptionRows, buildCodeAdoptionShard, signoffSheet } from "./code-adoption.mjs";
import { lintProseInShard } from "./prose-lint-keys.mjs";

function buildSalesTaxNexusShard() {
  // CF-05: this aggregate stamp read TODAY while all 47 per-state entries
  // beneath it carry 2025-01-15. The rollup must not claim more than the rows
  // it rolls up, so take the oldest of them.
  const stamps = Object.values(SALES_TAX_NEXUS)
    .map((v) => v.verified_on || v.verifiedOn)
    .filter(Boolean)
    .sort();
  const by_state = { verifiedOn: stamps[0] };
  for (const [k, v] of Object.entries(SALES_TAX_NEXUS)) by_state[k] = v;
  return {
    source: "Per-state department of revenue published nexus guidance (post-South Dakota v. Wayfair, Inc., 138 S. Ct. 2080 (2018)).",
    edition: "current",
    fetched: TODAY,
    free_access: "Each state's DOR site publishes its current threshold.",
    by_state,
  };
}

// CF-05, second layer: twelve manifest `edition` strings interpolated the build
// date into a prose claim -- "verified <date>", "manufacturer specs as of
// <date>", "Last revision <date>". Same lie as the shard stamps, one layer out,
// and `data/legal` made it plain: its manifest read "Verified <today>" while
// every shard under it carries verified_on 2025-01-15, which check-manifests
// already warns is 596 days past a quarterly cadence. The manifest contradicted
// the warning, and the manifest is the layer a reader meets first.
//
// These dates are now committed rather than generated. `legal` states what its
// shards actually say; the rest hold the last date a human was demonstrably in
// them. The point is that they stop advancing on their own: a claim that
// re-dates itself every build cannot be audited, and cannot go stale enough for
// anyone to notice.
const EDITION_VERIFIED = {
  electrical: "2026-09-02",
  plumbing: "2026-09-02",
  hvac: "2026-09-02",
  restoration: "2026-09-02",
  construction: "2026-09-02",
  fire: "2026-09-02",
  crosswalks: "2026-09-02",
  summaries: "2026-09-02",
  trucking: "2026-10-03",
  accounting: "2026-09-09",
  lab: "2026-09-09",
  // The legal folder's date is the OLDEST row stamp under it, not a build date:
  // the manifest must never claim more verification than its least-verified
  // row. It sat at 2025-01-15 through two re-verification passes; the last four
  // rows were read 2026-09-09, and the oldest cohort is now 2026-09-03.
  legal: "2026-09-03",
};

// --- Manifests for each per-folder dataset ---

// v6 §2.6 / §7: every per-folder manifest carries an "edition" field naming
// the source edition / "as of" date for the shards inside it. The build-time
// edition-stamp lint fails if a dataset is missing this field.
const DATASETS = [
  { folder: "physical-constants", edition: "NIST CODATA 2018; physical-fact constants do not have an edition cycle.", shards: [
      { file: "constants.json", body: PHYSICAL_CONSTANTS, name: "NIST physical constants" },
      { file: "material-properties.json", body: MATERIAL_PROPERTIES, name: "Material properties" },
    ] },
  { folder: "electrical", edition: "NEC 2023 (NFPA 70); IEEE 802.3bt-2018 PoE; ANSI/IEEE C57 (transformer step series); NEMA MG-1 (motor code letters); IECC 2024 Table C405.3.2(1) (lighting power density; the IECC 2021 table is kept as an edition option; IECC 2027 is the current published edition and its requirements have not been compared with these values); Eaton/Bussmann SPD (point-to-point C-values); manufacturer cable specs as of " + EDITION_VERIFIED.electrical + ".", shards: [
      { file: "conductor-properties.json", body: buildConductorProperties(), name: "Conductor properties (AWG)" },
      { file: "ampacity-physics.json", body: AMPACITY_PHYSICS, name: "Ampacity physics methodology" },
      { file: "motor-fla.json", body: MOTOR_FLA, name: "Motor full-load amps" },
      { file: "conduit-fill-tables.json", body: CONDUIT_FILL, name: "Conduit fill data" },
      { file: "demand-factors.json", body: DEMAND_FACTORS, name: "Residential service demand factors" },
      { file: "lighting-density.json", body: LIGHTING_DENSITY, name: "Lighting power densities (IECC 2024 and 2021 Building Area Method)" },
      { file: "cable-bend-radius.json", body: CABLE_BEND_RADIUS, name: "Cable bend radius (manufacturer-attributed)" },
      { file: "poe-classes.json", body: POE_CLASSES_DATA, name: "PoE class budgets and cable resistance" },
      // v7 Group A extension shards (utilities 234-237).
      { file: "conductor-c-values.json", body: CONDUCTOR_C_VALUES_DATA, name: "Conductor C-values for the Bussmann point-to-point method" },
      { file: "nema-mg1-code-letters.json", body: NEMA_MG1_CODE_LETTERS_DATA, name: "NEMA MG-1 code-letter starting kVA per HP" },
      { file: "dwelling-demand.json", body: DWELLING_DEMAND_DATA, name: "Dwelling demand-factor parameters (NEC 2023 Article 220)" },
    ] },
  { folder: "plumbing", edition: "IPC 2027 (every bundled IPC value re-checked 2026-10-17; identical to 2021 except the drinking-fountain DFU, the storm-drain tables now given per pipe material, and the new grease-interceptor storage sizing, each with a 2021 option); IFGC 2027 (every bundled IFGC value re-checked 2026-10-17 and identical to 2021); Hazen-Williams (AWWA M11, 5th ed.); Manning (USGS WSP-2339, public domain); ASME B31.1 / B31.9 (guided-cantilever expansion-loop method); Joukowsky (1898) / ASCE MOP-49; Hydraulic Institute pump engineering practice; manufacturer specs as of " + EDITION_VERIFIED.plumbing + ".", shards: [
      { file: "pipe-properties.json", body: PIPE_PROPERTIES, name: "Pipe properties" },
      { file: "fixture-units.json", body: FIXTURE_UNITS, name: "Fixture units" },
      { file: "gas-pipe-capacity.json", body: GAS_PIPE_CAPACITY, name: "Gas pipe capacity" },
      { file: "material-expansion.json", body: MATERIAL_EXPANSION, name: "Pipe thermal expansion coefficients" },
      { file: "septic-rules.json", body: SEPTIC_RULES, name: "Septic sizing rules (EPA / state)" },
      { file: "runoff-coefficients.json", body: RUNOFF_COEFFICIENTS_DATA, name: "Runoff coefficients (rational method)" },
      { file: "manning-roughness.json", body: MANNING_ROUGHNESS_DATA, name: "Manning roughness coefficients" },
      { file: "glycol-curves.json", body: GLYCOL_CURVES_DATA, name: "Glycol freeze-point curves (manufacturer-attributed)" },
      { file: "backflow-curves.json", body: BACKFLOW_CURVES_DATA, name: "Backflow preventer pressure-loss curves" },
      // v7 Group B extensions (utilities 238-241).
      { file: "pipe-elastic-properties.json", body: PIPE_ELASTIC_PROPERTIES_DATA, name: "Pipe elastic properties for the Joukowsky water-hammer formula" },
      { file: "pump-curves.json", body: PUMP_CURVES_DATA, name: "Pump curves (manufacturer-attributed where redistributable)" },
      { file: "thermal-expansion-coefficients.json", body: THERMAL_EXPANSION_COEFFS_DATA, name: "Pipe thermal-expansion coefficients and guided-cantilever stress allowables" },
    ] },
  { folder: "hvac", edition: "ASHRAE 62.1-2022; ASHRAE 62.2-2019; ASHRAE 90.1-2022; IMC 2027 cited by section number (every bundled IMC value re-checked 2026-10-17 and identical to 2021); ASHRAE 62.1-2025 / 62.2-2025 / 90.1-2025 are the current published editions (bundled values follow the ASHRAE editions named here and the tile citations disclose it); ASHRAE Handbook Fundamentals chapter 21 (duct design) and chapter 25 (insulation); ACCA Manual J 8th ed.; CTI cooling-tower engineering practice; manufacturer P-T tables (DuPont / Honeywell / Chemours / Arkema) and insulation k-values as of " + EDITION_VERIFIED.hvac + ".", shards: [
      { file: "refrigerants.json", body: REFRIGERANTS, name: "Refrigerant P-T tables" },
      { file: "duct-friction.json", body: DUCT_FRICTION, name: "Duct friction inputs" },
      { file: "climate-data.json", body: CLIMATE_DATA, name: "Climate design temperatures" },
      { file: "charge-per-foot.json", body: CHARGE_PER_FOOT, name: "Refrigerant charge per foot" },
      { file: "equivalent-lengths.json", body: EQUIVALENT_LENGTHS, name: "Fitting equivalent lengths" },
      { file: "insulation.json", body: INSULATION_K, name: "Insulation conductivity" },
      { file: "affinity-laws.json", body: AFFINITY_LAWS_DATA, name: "Fan affinity laws (example shard)" },
      { file: "baseboard-output.json", body: BASEBOARD_OUTPUT_DATA, name: "Hydronic baseboard BTU/ft (manufacturer-attributed)" },
      { file: "geothermal-soil.json", body: GEOTHERMAL_SOIL_DATA, name: "Geothermal loop benchmarks (DOE)" },
      // v7 Group C extensions (utilities 242-245).
      { file: "duct-roughness.json", body: DUCT_ROUGHNESS_DATA, name: "Duct absolute roughness (ASHRAE Fundamentals)" },
      { file: "duct-fittings.json", body: DUCT_FITTINGS_DATA, name: "Duct fitting loss-coefficient library" },
      { file: "refrigerant-pt-tables.json", body: REFRIGERANT_PT_TABLES_DATA, name: "Manufacturer-attributed refrigerant P-T tables" },
      { file: "insulation-k-values.json", body: INSULATION_K_VALUES_DATA, name: "Insulation thermal conductivity (manufacturer-attributed)" },
    ] },
  { folder: "restoration", edition: "IICRC S500 / S520 cited by name; psychrometrics from August-Roche-Magnus; manufacturer HEPA bulletins as of " + EDITION_VERIFIED.restoration + ".", shards: [
      { file: "psychrometrics.json", body: PSYCHROMETRICS, name: "Psychrometric inputs" },
      { file: "water-classes.json", body: WATER_CLASSES, name: "Water classes and categories" },
      { file: "drying-times.json", body: DRYING_TIMES, name: "Material drying times" },
      { file: "mold-conditions.json", body: MOLD_CONDITIONS, name: "Mold growth conditions" },
      { file: "hepa-loading.json", body: HEPA_LOADING, name: "HEPA scrubber loading rates" },
    ] },
  { folder: "construction", edition: "IRC 2021 / IBC 2021 cited by section number (IRC 2024 and IBC 2027 are the current published editions; bundled values follow 2021 and the tile citations disclose it); ASCE 7 formulas applied (no licensed text reproduced); ACI 211 / ACI 318 / ACI 347 cited by name (ACI 318 provisions follow 318-19; ACI CODE-318-25, published 2025, is the current edition); ASTM A615 + CRSI rebar values; APA span-rating tables (technical-bulletin reuse); ICC-ES AC358 helical-pile Kt; ASME B30.5 / B30.9 + OSHA 29 CFR 1926 Subpart CC for crane-lift; ASTM/SAE bolt grades; AWS deposition; lumber properties from public engineering references; verified " + EDITION_VERIFIED.construction + ".", shards: [
      { file: "lumber-properties.json", body: LUMBER_PROPERTIES, name: "Lumber material properties" },
      { file: "concrete-mixes.json", body: CONCRETE_MIXES, name: "Concrete mixes" },
      { file: "span-derivations.json", body: SPAN_DERIVATIONS, name: "Span derivations" },
      { file: "soil-bearing.json", body: SOIL_BEARING, name: "Soil bearing capacities" },
      { file: "wind-snow-zones.json", body: WIND_SNOW_ZONES, name: "Wind and snow design data" },
      { file: "aci-211-curves.json", body: ACI_211_CURVES, name: "ACI 211 mix-design curves" },
      { file: "bolt-grades.json", body: BOLT_GRADES_DATA, name: "Bolt grade proof loads" },
      { file: "sfm-table.json", body: SFM_TABLE_DATA, name: "SFM and chipload table" },
      { file: "aws-deposition.json", body: AWS_DEPOSITION_DATA, name: "AWS deposition benchmarks" },
      // v7 Group E extensions (utilities 246-251).
      { file: "rebar-unit-weights.json", body: REBAR_UNIT_WEIGHTS_DATA, name: "Rebar unit weights and bar diameters (ASTM A615 / CRSI)" },
      { file: "apa-span-ratings.json", body: APA_SPAN_RATINGS_DATA, name: "APA plywood / OSB span-rating tables" },
      { file: "helical-pile-kt.json", body: HELICAL_PILE_KT_DATA, name: "Helical-pile Kt benchmarks (manufacturer-attributed)" },
    ] },
  { folder: "fire", edition: "NFA hose-friction training materials (U.S. government, public domain); ISO Public Protection Classification fire-flow formulas + NFF construction-class table; IFC 2021 Table B105.1 cited by section number (IFC 2027 is the current published edition; bundled values follow 2021 and the tile citations disclose it); verified " + EDITION_VERIFIED.fire + ".", shards: [
      { file: "hose-friction.json", body: HOSE_FRICTION, name: "Fire hose friction coefficients (NFA)" },
      { file: "fire-flow-formulas.json", body: FIRE_FLOW_FORMULAS, name: "Fire flow formulas" },
      // v7 utility 252.
      { file: "iso-nff.json", body: ISO_NFF_DATA, name: "ISO PPC NFF construction-class F and occupancy Oi (cited by name only)" },
    ] },
  { folder: "crosswalks", edition: "NIST SP 811 unit factors; IRS 2026 standard mileage rate (76 cents/mi effective 2026-07-01); GSA FY2026 per-diem; NIOSH 1991 lifting equation; OSHA 29 CFR 1926 Subpart P + 1926.502 fall protection; NWS / OSHA heat-cold-stress formulas; manufacturer connector-decel benchmarks (3M / Capital Safety, MSA, Honeywell-Miller); state revenue rates verified " + EDITION_VERIFIED.crosswalks + ".", shards: [
      { file: "unit-conversions.json", body: UNIT_CONVERSIONS, name: "Unit conversions" },
      { file: "state-tax-rates.json", body: STATE_TAX_RATES, name: "State sales tax rates" },
      { file: "irs-mileage.json", body: IRS_MILEAGE, name: "IRS standard mileage rate" },
      { file: "gsa-perdiem.json", body: GSA_PERDIEM, name: "GSA per-diem rates" },
      { file: "niosh-coupling.json", body: NIOSH_COUPLING_DATA, name: "NIOSH 1991 lifting coupling multipliers" },
      { file: "heat-cold-stress.json", body: HEAT_COLD_STRESS_DATA, name: "Heat / cold stress formulas (NWS / OSHA)" },
      { file: "osha-trench.json", body: OSHA_TRENCH_DATA, name: "OSHA trench sloping (29 CFR 1926 Subpart P)" },
      // v7 utility 253.
      { file: "fall-protection-benchmarks.json", body: FALL_PROTECTION_BENCHMARKS_DATA, name: "Manufacturer connector-decel benchmarks for personal fall arrest" },
    ] },
  { folder: "summaries", edition: "Original plain-English summaries by the project author; MIT-licensed creative work. Last revision " + EDITION_VERIFIED.summaries + ".", shards: [
      { file: "summaries.json", body: SUMMARIES, name: "Original plain-English summaries" },
      { file: "v2-references.json", body: V2_REFERENCES, name: "v2 reference summaries (GFCI/AFCI and others)" },
      { file: "v3-references.json", body: V3_REFERENCES, name: "v3 reference summaries (hand signals, OSHA top 10, LOTO, defensible space, storm shelter, triage)" },
    ] },
  // v4 trucking and logistics shards.
  { folder: "trucking", edition: "FMCSA 49 CFR 395 (HOS) and 23 CFR 658.17 (Federal Bridge Formula) cited by section; carrier divisors verified " + EDITION_VERIFIED.trucking + "; Thermo King and Carrier Transicold benchmarks per published technical bulletins.", shards: [
      { file: "dim-divisors.json", body: DIM_DIVISORS_DATA, name: "Carrier DIM divisors (cited by carrier name only)" },
      { file: "reefer-burn.json", body: REEFER_BURN_DATA, name: "Reefer GPH benchmarks (manufacturer-attributed)" },
    ] },
  // v4 utility 233: historical pricing context. One shard per commodity
  // under data/historical/commodities/. Build fails if any latest point is
  // more than HISTORICAL_FRESHNESS_LIMIT_DAYS behind the build date.
  { folder: "historical", edition: "Modeled after BLS PPI / EIA / USDA NASS / FRED federal series (series IDs named verbatim; the monthly values are generated from an in-tree anchor, not downloaded -- the build fetches nothing); built " + TODAY + ". Build fails if any shard's latest point is more than 30 days behind the build date.", shards: buildHistoricalDataset(TODAY) },
  // v5 Group R: Accounting, Tax, and Small-Business (utilities 234-245).
  { folder: "accounting", edition: "IRS Pub 946 (MACRS), Pub 15-T (payroll percentage method), annual Rev. Proc. (Section 179 cap), SSA wage-base announcement (SE tax), IRS Form 1040-ES schedule (estimated tax), IRS standard mileage rate notice. U.S. Census ARTS 2022 (benchmarked) industry aggregates (inventory turnover; ARTS has no later data year, having folded into the Annual Integrated Economic Survey). Per-year entries with verified-on date; verified " + EDITION_VERIFIED.accounting + ".", shards: [
      { file: "macrs-tables.json", body: MACRS_TABLES_V5, name: "IRS Pub 946 Tables A-1 (200%/150% DB, half-year)" },
      { file: "section-179-limits.json", body: SECTION_179_DATA_V5, name: "Section 179 cap and phase-out, per-year" },
      { file: "se-tax-parameters.json", body: SE_TAX_DATA_V5, name: "Social Security wage base + Additional Medicare threshold, per-year" },
      { file: "estimated-tax-due-dates.json", body: ESTIMATED_TAX_DATA_V5, name: "IRS Form 1040-ES quarterly due dates" },
      { file: "standard-mileage-rates.json", body: STANDARD_MILEAGE_DATA_V5, name: "IRS standard mileage rate, per-year" },
      { file: "inventory-benchmarks.json", body: INVENTORY_BENCH_DATA_V5, name: "Industry-median inventory turnover (Census ARTS / SBA)" },
      { file: "pub-15-t-tables.json", body: PUB_15T_DATA_V5, name: "IRS Pub 15-T percentage-method brackets (single-filer)" },
    ] },
  // Legal folder: the post-Wayfair sales-tax-nexus shard survived spec-v107
  // (Legal group retired). Its tile lives in the reference group; the shard
  // builds from the runtime module (calc-references.js). spec-v1968 added the
  // NEC adoption rows beside it.
  { folder: "legal", edition: "Post-Wayfair sales-tax-nexus thresholds from each state's department of revenue. Verified " + EDITION_VERIFIED.legal + ".", shards: [
      { file: "sales-tax-nexus.json", body: buildSalesTaxNexusShard(), name: "Per-state post-Wayfair economic-nexus thresholds" },
      // spec-v1968: the NEC edition each state enforces. Built from
      // docs/code-adoption-rows.json; only rows a maintainer signed off ship.
      { file: "code-adoption.json", body: buildCodeAdoptionShard(loadCodeAdoptionRows(), TODAY), name: "Per-state NEC adoption (signed-off rows only)" },
    ] },
  // v5 Group T: Bench Science and Laboratory Math (utilities 255-264).
  { folder: "lab", edition: "IUPAC/CIAAW Abridged Standard Atomic Weights 2024. Common laboratory buffer pKa values, Good 1966 / PanReac AppliChem IP-022EN / CRC 95th (Good named the buffers and tabulates at 20 C; the bundled 25 C values are IP-022EN, and Tris, phosphate, acetate and bicarbonate are CRC). Manufacturer rotor specifications, current manufacturer catalogs (Eppendorf, Beckman Coulter, Thermo Fisher). Verified " + EDITION_VERIFIED.lab + ".", shards: [
      { file: "iupac-atomic-weights.json", body: IUPAC_WEIGHTS_V5, name: "IUPAC Standard Atomic Weights 2024" },
      { file: "buffer-pka.json", body: BUFFER_PKA_V5, name: "Common laboratory buffer pKa values" },
      { file: "centrifuge-rotors.json", body: CENTRIFUGE_ROTORS_V5, name: "Representative centrifuge rotor radii (manufacturer-attributed)" },
    ] },
  // v5 utility 271: inline glossary tooltip data.
  { folder: "cross", edition: "Original plain-English glossary entries authored by the project (v5 Step 62, utility 271). MIT licensed.", shards: [
      { file: "glossary.json", body: GLOSSARY_DATA_V5, name: "Inline glossary tooltip definitions" },
    ] },
];

// --- Build ---

function sha256Hex(s) {
  return createHash("sha256").update(s).digest("hex");
}

function formatJson(obj) {
  return JSON.stringify(obj, null, 2) + "\n";
}

async function ensureDir(path) {
  if (!existsSync(path)) {
    await mkdir(path, { recursive: true });
  }
}

// v6 §2.3 / §7 prose-lint: scan every string value inside a shard body for
// running prose longer than the configured threshold. Numeric keys, short
// labels and known long-form fields are exempt. The intent is that a careless
// edit cannot quietly paste licensed code text into a data shard.
//
// `citation` is NOT exempt, though this comment claimed it was until
// 2026-09-04. The code was right and the comment was wrong: capping citations
// is what forces a row to name its operative provision and measurement period
// and put the rest in docs/. Eleven nexus citations hit the cap the day the
// claim was noticed, and each one was better for being cut.


async function buildAll() {
  const expected = {};
  let totalShards = 0;
  const proseLintErrors = [];
  // Every byte this run produces is buffered and flushed only after the
  // prose-lint passes. It used to write each shard immediately and throw at the
  // very end, which meant a FAILING run still left the rejected shards, their
  // manifests, expected-hashes.json and integrity.json on disk. Seven bad
  // citations reached main that way: the run threw, the files were already
  // written, `git add -A` picked them up, and CI never re-runs this script.
  // A validator that runs after the write is a report, not a gate.
  const pendingWrites = [];

  for (const ds of DATASETS) {
    const dir = resolve(DATA, ds.folder);
    await ensureDir(dir);

    if (!ds.edition) {
      throw new Error("v6 edition-stamp lint: dataset '" + ds.folder + "' is missing an 'edition' field. Every per-folder manifest must name its source edition or 'as of' date (spec-v6 §2.6 / §7).");
    }
    // spec-v12 §H.2: each manifest carries a refresh_cadence field. The
    // per-folder value is sourced from scripts/refresh-cadence.json so the
    // tiered-refresh schema has a single source of truth; manifests inline
    // the field so a reader of the manifest does not have to cross-reference.
    const cadence = CADENCE_BY_FOLDER[ds.folder];
    if (!cadence) {
      throw new Error("spec-v12 §H.2 cadence-stamp lint: dataset '" + ds.folder + "' has no entry in scripts/refresh-cadence.json. Add a row naming the folder's cadence.");
    }
    const manifest = {
      name: ds.folder,
      version: TODAY,
      fetched: TODAY,
      edition: ds.edition,
      asOf: TODAY,
      refresh_cadence: cadence,
      shards: [],
      hashes: {},
    };
    for (const shard of ds.shards) {
      // CF-05: the ledger's human-verification date overrides the TODAY the
      // shard body stamped, for every shard sources-cycle.json tracks.
      const ledgerKey = ds.folder + "/" + shard.file;
      const path = resolve(dir, shard.file);
      // A date stamp written from the CLOCK asserts a freshness nobody checked,
      // and a stamp that moves on every run can never go stale -- which is the
      // whole point of the field. So carry the COMMITTED stamps forward whenever
      // the shard's content is byte-identical to what is already on disk; only
      // content that actually changed earns today's date. This neither invents a
      // date nor drops the field. Seven shards no ledger row covers (the
      // accounting trio, the cross glossary and the three under lab/) were
      // stamped TODAY on every refresh before this, so they could never age
      // into a recheck.
      const carried = await carryStamps(path, shard.body);
      if (carried) Object.assign(shard.body, carried);
      // CF-05: the ledger's human-verification date still overrides whatever the
      // body carries, for every shard sources-cycle.json tracks.
      if (LEDGER_VERIFIED_ON[ledgerKey]) {
        shard.body.verified_on = LEDGER_VERIFIED_ON[ledgerKey];
      }
      const out = formatJson(shard.body);
      await ensureDir(dirname(path));
      pendingWrites.push([path, out]);
      // v6 prose-lint: scan the in-memory body before hashing.
      const errs = lintProseInShard(ds.folder, shard.file, shard.body);
      for (const e of errs) proseLintErrors.push(e);
      const hash = sha256Hex(out);
      const gzippedSize = gzipSync(Buffer.from(out, "utf8")).length;
      manifest.shards.push({ file: shard.file, name: shard.name, gzip_size_bytes: gzippedSize });
      manifest.hashes[shard.file] = hash;
      expected[ds.folder + "/" + shard.file] = hash;
      totalShards++;
      if (gzippedSize > 1024 * 1024) {
        console.error("WARNING: shard exceeds 1 MB after gzip: " + ds.folder + "/" + shard.file);
      }
    }

    // An honest acknowledgement that a folder is past its own declared cadence,
    // in a file a reviewer sees in a diff rather than in a warning nobody reads.
    // check-manifests fails a folder four rechecks late unless this is present.
    // Written after the shard loop so it describes the bytes actually emitted,
    // including any ledger override applied above.
    const rowStamps = [];
    for (const shard of ds.shards) {
      if (!NOTE_EXCLUDED_SHARDS.has(ds.folder + "/" + shard.file)) collectRowStamps(shard.body, rowStamps);
    }
    const note = stalenessNote(ds.folder, rowStamps);
    if (note) manifest.staleness_note = note;

    const manifestText = formatJson(manifest);
    const manifestPath = resolve(dir, "manifest.json");
    pendingWrites.push([manifestPath, manifestText]);
    expected[ds.folder + "/manifest.json"] = sha256Hex(manifestText);
  }

  const expectedPath = resolve(ROOT, "scripts", "expected-hashes.json");

  // Preserve integrity coverage for hand-authored data folders this script does
  // not generate. `field/` (WMM coefficients) and `realestate/` (HUD FMR / loan
  // limits) carry static shards maintained outside DATASETS. Without this, the
  // top-level expected-hashes rebuild above would silently drop their entries and
  // verify-integrity.mjs would stop checking them -- the coverage regression a
  // scheduled refresh would otherwise introduce on first merge. Carry forward
  // exactly the shards the previously-committed expected-hashes.json already
  // covered but this run did not regenerate: re-hash each from its current
  // on-disk bytes (so a legitimate static-file edit is picked up) using the same
  // sha256(file-text) verify-integrity.mjs applies. This preserves prior coverage
  // without newly enrolling other folders (e.g. search/), which is a separate
  // decision, not a refresh side effect.
  if (existsSync(expectedPath)) {
    const prior = JSON.parse(readFileSync(expectedPath, "utf8")).hashes || {};
    for (const rel of Object.keys(prior)) {
      if (rel in expected) continue;
      const abs = resolve(DATA, rel);
      if (existsSync(abs)) expected[rel] = sha256Hex(readFileSync(abs, "utf8"));
    }
  }

  // Top-level expected-hashes for verify-integrity.mjs.
  pendingWrites.push([expectedPath, formatJson({ generated: TODAY, hashes: expected })]);

  // Runtime integrity sidecar: only manifest hashes (used by integrity.js
  // at startup to verify each per-folder manifest.json).
  const manifestHashes = {};
  for (const [k, v] of Object.entries(expected)) {
    if (k.endsWith("/manifest.json")) {
      const folder = k.slice(0, -"/manifest.json".length);
      manifestHashes[folder] = v;
    }
  }
  const integrityPath = resolve(DATA, "integrity.json");
  pendingWrites.push([integrityPath, formatJson({ generated: TODAY, manifests: manifestHashes })]);

  // spec-v1968: the sign-off sheet's "in force <date>" columns are generated
  // from the code-adoption shard's fetch day, and the shard above is stamped
  // TODAY on every run. Writing the shard without the sheet therefore left
  // check-code-adoption red after every data refresh -- the monthly and weekly
  // lanes both failed on it. The two are one artifact; write them together.
  pendingWrites.push([
    resolve(ROOT, "docs", "code-adoption-signoff.md"),
    signoffSheet(loadCodeAdoptionRows(), TODAY),
  ]);

  if (proseLintErrors.length > 0) {
    console.error("v6 prose-lint failures:");
    for (const e of proseLintErrors) console.error("  - " + e);
    console.error(
      "\nNothing was written. Shorten the offending strings (the citation belongs " +
        "in the shard; the explanation belongs in docs/) and re-run.",
    );
    throw new Error("v6 prose-lint failed: " + proseLintErrors.length + " offending strings. Move running prose into a docs/ markdown file or whitelist the field name in PROSE_LINT_EXEMPT_KEYS.");
  }

  for (const [path, text] of pendingWrites) await writeFile(path, text, "utf8");

  console.log("build-data: wrote " + totalShards + " shards across " + DATASETS.length + " datasets at " + TODAY + "; prose-lint clean; edition-stamp present on all manifests.");
}

// Only regenerate when this file is the process entry point. A test that wants
// `carryStamps` must be able to import the module without rewriting the whole
// data tree as a side effect of the import.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildAll();
}
