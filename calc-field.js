// Group P: Field, Backcountry, and SAR (utilities 227-232).
// See spec-v4.md section 2.7.

import { verifyShard } from "./integrity.js";
import { aFig,
  DEBOUNCE_MS, debounce, makeNumber, makeSelect, makeText, makeTextarea,
  makeOutputLine, attachExampleButton, fmt,
  stepsFor, usDateToIso,
} from "./ui-fields.js";
import { renderLimitationBanner, getLimitationCopy } from "./limitation-banner.js";

// v18 §7 contract guard: reject a non-finite numeric input. A renderer
// coerces an empty number field to 0 (Number("") === 0), so a NaN or
// Infinity reaching a solver is genuinely unusable (a pasted 1e999, a
// degenerate computed slot); per the spec-v18 §2 output contract the
// solver returns {error} rather than leaking a non-finite output field.
// Generic over the input object, so it needs no per-tile slot list, and
// it inspects only own numeric values (strings/arrays/null pass through).
// Non-exported, so it adds no v14 derivation-corpus row.
const _finiteGuard = (o) => {
  if (o && typeof o === "object" && !Array.isArray(o)) {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "number" && !Number.isFinite(v)) {
        return { error: "All numeric inputs must be finite numbers." };
      }
      // A temperature below absolute zero is a typo, not a reading (157 inputs answered one until 2026-11-15).
      if (typeof v === "number" && v < -459.67 && /(?:_f|_degf|temp_?f)$/i.test(k) && !/delta|_dt_|_dt$|rise|drop|diff|offset|range|toleran|margin|per_|gradient|change|cltd|_td_|_td$|swing|span/i.test(k)) {
        return { error: "A temperature cannot be below absolute zero (-459.67 F): " + k + "." };
      }
      if (typeof v === "number" && v < -273.15 && /(?:temp|temperature|ambient|amb|bulb|dew_point|record_low|record_high|rating|preheat)_c$|_degc$/i.test(k)) {
        return { error: "A temperature cannot be below absolute zero (-273.15 C): " + k + "." };
      }
    }
  }
  return null;
};


// --- 227: Pacing and Distance ---

export const TERRAIN_FACTORS = {
  flat:    1.00,
  rolling: 1.10,
  steep:   1.25,
  brush:   1.30,
  snow:    1.40,
};

// dims: in { calibration_distance_ft: L, calibration_paces: dimensionless, current_paces: dimensionless, terrain: dimensionless }
//        out: { pace_length_ft: L, distance_ft: L, distance_m: L, terrain_factor: dimensionless, ref_per_100m: dimensionless }
// (Calibration and current distances are lengths `L`; paces are
//  dimensionless step counts. Pace-length = distance / paces stays
//  in `L`. The terrain factor is a dimensionless multiplier; the
//  per-100m reference table records dimensionless step counts.)
export function computePacing({ calibration_distance_ft = 0, calibration_paces = 0, current_paces = 0, terrain = "flat" }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(calibration_distance_ft > 0)) return { error: "Calibration distance must be positive." };
  if (!(calibration_paces > 0)) return { error: "Calibration paces must be positive." };
  if (!(current_paces >= 0)) return { error: "Current paces must be non-negative." };
  const tf = TERRAIN_FACTORS[terrain];
  if (!Number.isFinite(tf)) return { error: "Unknown terrain." };
  const pace_length_ft = calibration_distance_ft / calibration_paces;
  const distance_ft = (current_paces * pace_length_ft) / tf;
  const distance_m = distance_ft * 0.3048;
  // Quick reference: paces per 100 m by stride length.
  const ref_per_100m = {
    "short (2.5 ft)": Math.round((100 / 0.3048) / 2.5),
    "average (3 ft)": Math.round((100 / 0.3048) / 3.0),
    "long (3.5 ft)": Math.round((100 / 0.3048) / 3.5),
  };
  return { pace_length_ft, distance_ft, distance_m, terrain_factor: tf, ref_per_100m };
}

export const pacingExample = { inputs: { calibration_distance_ft: 100, calibration_paces: 38, current_paces: 120, terrain: "flat" } };

// --- 228: Magnetic Declination and Bearing Conversion ---
//
// "East is least, west is best" applies to true -> magnetic (compass): east
// declination subtracts, west adds. Converting the other way, magnetic -> true
// (this tile's default), reverses it: add east declination, subtract west.

// dims: in { declination_deg: dimensionless, bearing_deg: dimensionless, direction: dimensionless }
//        out: { result_deg: dimensionless, memo: dimensionless }
// (Plane angles in degrees / radians are dimensionless per the
//  §7.1 convention. The direction toggle is a categorical token.)
export function computeBearingConversion({ declination_deg = 0, bearing_deg = null, direction = "magnetic_to_true" }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  // A blank bearing is not due north (0 deg); the page passes it as null.
  if (bearing_deg === null || bearing_deg === undefined || bearing_deg === "") return { error: "Enter the bearing to convert (deg)." };
  declination_deg = Number(declination_deg); bearing_deg = Number(bearing_deg);
  if (!Number.isFinite(declination_deg) || !Number.isFinite(bearing_deg)) return { error: "Declination and bearing must be numbers (degrees)." };
  if (declination_deg < -180 || declination_deg > 180) return { error: "Declination out of range." };
  if (bearing_deg < 0 || bearing_deg > 360) return { error: "Bearing out of range." };
  let result;
  let memo;
  if (direction === "magnetic_to_true") {
    // True = magnetic + east declination - west declination, i.e., add east, subtract west.
    result = bearing_deg + declination_deg;
    memo = "true = magnetic + (east) declination, or - (west) declination";
  } else if (direction === "true_to_magnetic") {
    result = bearing_deg - declination_deg;
    memo = "magnetic = true - (east) declination, or + (west) declination";
  } else {
    return { error: "Unknown direction." };
  }
  // Normalize 0-360.
  while (result < 0) result += 360;
  while (result >= 360) result -= 360;
  return { result_deg: result, memo };
}

export const bearingExample = { inputs: { declination_deg: 12, bearing_deg: 280, direction: "magnetic_to_true" } };

// --- 229: Slope Angle and Avalanche Risk Window ---
//
// Spec-v9 §F.3 names this tile and proposes an expanded version with
// aspect / 24-hr snowfall / warning-level inputs and a 4-band
// classification (< 25 low / 25-30 caution / 30-45 danger / > 45 sluffs).
// The spec-v9 implementation-status banner accepts the simpler existing
// implementation as sufficient ("the existing slope-avalanche tile
// already covers the basics") -- the 30-45 deg start-zone window is the
// AIARE-published consensus value and is what a screening tool needs to
// flag. The expanded inputs would add nuance without adding decision
// signal: aspect / snowfall / warning-level all push the user back to
// the daily avalanche advisory, which the limitation banner already
// directs them to (avalanche.org). If a future maintainer expands this
// tile, the §F.3 spec is the reference.

// dims: in { rise_ft: L, run_ft: L, measured_angle_deg: dimensionless }
//        out: { angle_deg: dimensionless, slope_percent: dimensionless, in_avalanche_window: dimensionless }
// (Rise and run are lengths `L`; atan2(rise, run) collapses to a
//  dimensionless angle (deg). Slope percent and the 30-45 deg
//  start-zone window flag are dimensionless ratios / booleans.)
export function computeSlopeAvalanche({ rise_ft = 0, run_ft = 0, measured_angle_deg = 0 }) {
  let angle;
  if (measured_angle_deg > 0) {
    angle = measured_angle_deg;
  } else if (rise_ft > 0 && run_ft > 0) {
    angle = (Math.atan2(rise_ft, run_ft) * 180) / Math.PI;
  } else {
    return { error: "Provide either measured angle or rise + run." };
  }
  if (!(angle >= 0 && angle < 90)) return { error: "Slope angle must be at least 0 and under 90 degrees." };
  const percent = Math.tan((angle * Math.PI) / 180) * 100;
  const in_window = angle >= 30 && angle <= 45;
  return {
    angle_deg: angle,
    slope_percent: percent,
    in_avalanche_window: in_window,
  };
}

export const slopeAvalancheExample = { inputs: { rise_ft: 0, run_ft: 0, measured_angle_deg: 32 } };

// --- 230: Backcountry Water and Caloric Requirement ---

export const WATER_LITERS_BASELINE = {
  cool: 2.0, moderate: 3.5, hot: 5.0, extreme: 6.0,
};
export const EXERTION_KCAL_FACTOR = {
  easy: 1.4, moderate: 1.7, hard: 2.0, extreme: 2.5,
};

// dims: in { body_weight_lb: M, ambient_band: dimensionless, exertion: dimensionless, trip_days: dimensionless, group_size: dimensionless }
//        out: { water_per_day_l: L^3, kcal_per_day: M L^2 T^-3, trip_water_l: L^3, trip_kcal: M L^2 T^-2 }
// (Body weight is mass `M`; ambient / exertion / count inputs are
//  dimensionless. Water in liters is volume `L^3`. Caloric energy
//  in kcal is energy `M L^2 T^-2` (kcal = 4184 J = 4184 m^2 kg/s^2).
//  Trip totals are aggregated over dimensionless day-count and
//  group-size scalars.)
export function computeBackcountryNeeds({ body_weight_lb = 0, ambient_band = "moderate", exertion = "moderate", trip_days = 1, group_size = 1 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(body_weight_lb > 0)) return { error: "Body weight must be positive." };
  if (!(trip_days > 0)) return { error: "Trip days must be positive." };
  if (!(group_size >= 1)) return { error: "Group size must be at least 1." };
  const water_l = WATER_LITERS_BASELINE[ambient_band];
  if (!Number.isFinite(water_l)) return { error: "Unknown ambient band." };
  const factor = EXERTION_KCAL_FACTOR[exertion];
  if (!Number.isFinite(factor)) return { error: "Unknown exertion level." };
  // Kcal per day from a resting (BMR) baseline of about 1,500 kcal at 150 lb
  // (Mifflin-St Jeor lands near 1,460-1,630 for a 150 lb adult), scaled
  // linearly with weight and multiplied by an activity factor.
  const baseline_kcal = (body_weight_lb / 150) * 1500;
  const kcal_per_day = baseline_kcal * factor;
  const water_per_day = water_l;
  const trip_water = water_per_day * trip_days * group_size;
  const trip_kcal = kcal_per_day * trip_days * group_size;
  return { water_per_day_l: water_per_day, kcal_per_day, trip_water_l: trip_water, trip_kcal };
}

export const backcountryExample = { inputs: { body_weight_lb: 170, ambient_band: "moderate", exertion: "moderate", trip_days: 3, group_size: 1 } };

// --- 231: UTM and Lat-Long Conversion (WGS84) ---
//
// Public Krueger / USGS deterministic forward and inverse formulas.
// Datum support: WGS84 (default) and a small offset table for NAD83/NAD27.

const WGS84 = { a: 6378137.0, f: 1 / 298.257223563 };

function utmZone(lon_deg) {
  // Longitude 180 is the east edge of zone 60, not a zone 61.
  return Math.min(60, Math.floor((lon_deg + 180) / 6 + 1e-9) + 1);
}

// dims: in { lat_deg: dimensionless, lon_deg: dimensionless }
//        out: { zone: dimensionless, hemisphere: dimensionless, easting: L, northing: L }
// (Geodetic latitude / longitude in degrees are dimensionless;
//  UTM zone (1-60) and N/S hemisphere are categorical tokens. The
//  Krueger forward solution returns easting / northing in meters
//  (length `L`). The WGS84 semi-major axis and 0.9996 scale factor
//  absorb the deg -> rad -> meter unit conversion at source.)
export function latlonToUTM(lat_deg, lon_deg) {
  if (lat_deg < -80 || lat_deg > 84) return { error: "UTM is defined for latitudes -80 to 84." };
  const a = WGS84.a;
  const f = WGS84.f;
  const e2 = f * (2 - f);
  const ePrime2 = e2 / (1 - e2);
  const k0 = 0.9996;
  // The grid's two exceptions to plain 6 degree zones: 32V is widened over south-west Norway
  // (56-64 N, 3-12 E), and Svalbard (72-84 N) uses 31X, 33X, 35X and 37X only. Without them a
  // position near Bergen came out in zone 31 where every map and GPS says 32.
  let zone = utmZone(lon_deg);
  if (lat_deg >= 56 && lat_deg < 64 && lon_deg >= 3 && lon_deg < 12) zone = 32;
  else if (lat_deg >= 72 && lat_deg <= 84 && lon_deg >= 0 && lon_deg < 42) zone = lon_deg < 9 ? 31 : lon_deg < 21 ? 33 : lon_deg < 33 ? 35 : 37;
  const lon0 = (zone * 6 - 183) * Math.PI / 180;
  const phi = lat_deg * Math.PI / 180;
  const lam = lon_deg * Math.PI / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2;
  const C = ePrime2 * Math.cos(phi) ** 2;
  const A = Math.cos(phi) * (lam - lon0);
  const M = a * (
    (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * phi
    - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi)
    - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi)
  );
  const easting = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ePrime2) * A ** 5 / 120) + 500000;
  let northing = k0 * (M + N * Math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ePrime2) * A ** 6 / 720));
  if (lat_deg < 0) northing += 10000000;
  const hemisphere = lat_deg >= 0 ? "N" : "S";
  return { zone, hemisphere, easting, northing };
}

// dims: in { zone: dimensionless, hemisphere: dimensionless, easting: L, northing: L }
//        out: { lat_deg: dimensionless, lon_deg: dimensionless }
// (Inverse Krueger solution. Easting / northing are lengths `L`
//  (meters); the recovered geodetic angles are dimensionless
//  (degrees). Zone and hemisphere are categorical tokens.)
export function utmToLatLon(zone, hemisphere, easting, northing) {
  const a = WGS84.a;
  const f = WGS84.f;
  const e2 = f * (2 - f);
  const ePrime2 = e2 / (1 - e2);
  const k0 = 0.9996;
  const x = easting - 500000;
  const y = hemisphere === "S" ? northing - 10000000 : northing;
  const M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const phi1 = mu
    + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
    + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu)
    + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const N1 = a / Math.sqrt(1 - e2 * Math.sin(phi1) ** 2);
  const T1 = Math.tan(phi1) ** 2;
  const C1 = ePrime2 * Math.cos(phi1) ** 2;
  const R1 = a * (1 - e2) / (1 - e2 * Math.sin(phi1) ** 2) ** 1.5;
  const D = x / (N1 * k0);
  const phi = phi1 - (N1 * Math.tan(phi1) / R1) * (
    D * D / 2
    - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ePrime2) * D ** 4 / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ePrime2 - 3 * C1 * C1) * D ** 6 / 720
  );
  const lam0 = (zone * 6 - 183) * Math.PI / 180;
  const lam = lam0 + (D
    - (1 + 2 * T1 + C1) * D ** 3 / 6
    + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ePrime2 + 24 * T1 * T1) * D ** 5 / 120
  ) / Math.cos(phi1);
  return { lat_deg: phi * 180 / Math.PI, lon_deg: lam * 180 / Math.PI };
}

// dims: in { direction: dimensionless, lat_deg: dimensionless, lon_deg: dimensionless, zone: dimensionless, hemisphere: dimensionless, easting: L, northing: L }
//        out: { zone: dimensionless, hemisphere: dimensionless, easting: L, northing: L, lat_deg: dimensionless, lon_deg: dimensionless }
// (Dispatch wrapper around the forward / inverse Krueger routines.
//  Forward branch returns { zone, hemisphere, easting `L`,
//  northing `L` }; inverse branch returns { lat_deg, lon_deg } as
//  dimensionless angles. The direction toggle is categorical.)
export function computeUTM({ direction = "latlon_to_utm", lat_deg = null, lon_deg = null, zone = 0, hemisphere = "N", easting = 0, northing = 0 }) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (direction === "latlon_to_utm") {
    // A blank latitude is not the equator nor a blank longitude Greenwich; the page passes them as null.
    if ([lat_deg, lon_deg].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the latitude and the longitude." };
    if (lon_deg < -180 || lon_deg > 180) return { error: "Longitude out of range." };
    return latlonToUTM(lat_deg, lon_deg);
  }
  if (direction === "utm_to_latlon") {
    if (zone < 1 || zone > 60) return { error: "Zone out of range (1-60)." };
    if (!(easting > 0 && northing >= 0)) return { error: "Easting and northing must be positive." };
    // A zone is 6 degrees wide and the grid runs pole-side to 10,000,000 m; outside these a typo returned an impossible position.
    if (easting < 100000 || easting > 900000) return { error: "Easting must be between 100,000 and 900,000 m; a UTM zone is no wider." };
    if (northing > 10000000) return { error: "Northing cannot exceed 10,000,000 m." };
    if (!["N", "S"].includes(hemisphere)) return { error: "Hemisphere must be N or S." };
    return utmToLatLon(zone, hemisphere, easting, northing);
  }
  return { error: "Unknown direction." };
}

export const utmExample = { inputs: { direction: "latlon_to_utm", lat_deg: 40, lon_deg: -105, zone: 0, hemisphere: "N", easting: 0, northing: 0 } };

// --- 232: Sunrise / Sunset (NOAA solar-position algorithm) ---

function fractionalYear(date) {
  // NOAA approximation: gamma = (2*pi/365) * (day_of_year - 1 + (hour - 12)/24)
  const start = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const day = (date.getTime() - start.getTime()) / 86400000;
  return (2 * Math.PI / 365) * (day);
}

// dims: in { lat_deg: dimensionless, lon_deg: dimensionless, date_iso: dimensionless, tz_offset_hours: T }
//        out: { sunrise_local: dimensionless, sunset_local: dimensionless, solar_noon_local: dimensionless, day_length_hours: T, equation_of_time_minutes: T, declination_deg: dimensionless, daylight_minutes: T, eqtime_min: T }
// (NOAA solar-position algorithm. Lat / lon and the solar
//  declination are dimensionless angles; ISO date and local-time
//  strings are categorical tokens (dimensionless). Time-zone
//  offset, day-length, and equation-of-time intervals all carry
//  the §7.1 base-token `T`.)
export function computeSolarTimes({ lat_deg = null, lon_deg = null, date_iso = "", tz_offset_hours = null }) {
  date_iso = usDateToIso(date_iso);
  // A blank latitude is not the equator, a blank longitude Greenwich, nor a blank offset UTC; the page passes them as null.
  if ([lat_deg, lon_deg, tz_offset_hours].some((x) => x === null || x === undefined || x === "")) return { error: "Enter the latitude, the longitude and the time-zone offset." };
  { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date_iso || "")); if (m) { const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return { error: "Invalid date." }; } else if (date_iso) return { error: "Invalid date; use YYYY-MM-DD." }; }
  if (!(lat_deg >= -89.5 && lat_deg <= 89.5)) return { error: "Latitude out of range." };
  if (!(lon_deg >= -180 && lon_deg <= 180)) return { error: "Longitude out of range." };
  // A non-finite tz offset makes the 1440-minute wrap loop in fmtTime spin
  // forever (v18 C-6/D-6).
  if (!Number.isFinite(tz_offset_hours) || Math.abs(tz_offset_hours) > 24) {
    return { error: "Time-zone offset must be between -24 and 24 hours." };
  }
  const d = new Date(date_iso || new Date().toISOString().slice(0, 10) + "T12:00:00Z");
  if (Number.isNaN(d.getTime())) return { error: "Invalid date." };
  const gamma = fractionalYear(d);
  // Equation of time (minutes) and declination (radians) per NOAA
  const eqtime = 229.18 * (
    0.000075
    + 0.001868 * Math.cos(gamma)
    - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma)
    - 0.040849 * Math.sin(2 * gamma)
  );
  const decl = 0.006918
    - 0.399912 * Math.cos(gamma)
    + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma)
    + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma)
    + 0.00148 * Math.sin(3 * gamma);
  const lat_rad = lat_deg * Math.PI / 180;
  function hourAngleFor(zenith_deg) {
    const zen = zenith_deg * Math.PI / 180;
    const cosH = (Math.cos(zen) - Math.sin(lat_rad) * Math.sin(decl)) / (Math.cos(lat_rad) * Math.cos(decl));
    if (cosH < -1) return null; // sun never sets
    if (cosH > 1) return null;  // sun never rises
    return Math.acos(cosH) * 180 / Math.PI;
  }
  function utcMinutesFor(zenith_deg, isSunrise) {
    const ha = hourAngleFor(zenith_deg);
    if (ha === null) return null;
    return 720 - 4 * (lon_deg + (isSunrise ? ha : -ha)) - eqtime;
  }
  function fmtTime(utcMinutes) {
    if (utcMinutes === null) return null;
    const local = ((utcMinutes + tz_offset_hours * 60) % 1440 + 1440) % 1440;
    const h = Math.floor(local / 60 + 1e-9);
    const m = Math.floor(local - h * 60 + 1e-9);
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
  }
  const sunrise = utcMinutesFor(90.833, true);   // standard solar zenith with refraction
  const sunset = utcMinutesFor(90.833, false);
  const civil_dawn = utcMinutesFor(96, true);
  const civil_dusk = utcMinutesFor(96, false);
  const nautical_dawn = utcMinutesFor(102, true);
  const nautical_dusk = utcMinutesFor(102, false);
  const astro_dawn = utcMinutesFor(108, true);
  const astro_dusk = utcMinutesFor(108, false);
  // DR-27 (D-1/C-1): sunrise/sunset minutes are wrapped only at format time,
  // so a date/latitude near the day-length boundary can make sunset - sunrise
  // negative. Modulo-wrap the difference into [0, 1440).
  // Until 2026-10-14 polar day and polar night both returned null daylight and
  // printed "n/a"; tell them apart by which side of the horizon the sun stays.
  const cosH0 = (Math.cos(90.833 * Math.PI / 180) - Math.sin(lat_rad) * Math.sin(decl)) / (Math.cos(lat_rad) * Math.cos(decl));
  const polar = sunrise !== null && sunset !== null ? null : cosH0 < -1 ? "day" : "night";
  const daylight_minutes = (sunrise !== null && sunset !== null)
    ? (((sunset - sunrise) % 1440) + 1440) % 1440
    : polar === "day" ? 1440 : 0;
  return {
    polar,
    sunrise: fmtTime(sunrise),
    sunset: fmtTime(sunset),
    civil_dawn: fmtTime(civil_dawn),
    civil_dusk: fmtTime(civil_dusk),
    nautical_dawn: fmtTime(nautical_dawn),
    nautical_dusk: fmtTime(nautical_dusk),
    astro_dawn: fmtTime(astro_dawn),
    astro_dusk: fmtTime(astro_dusk),
    daylight_minutes,
    declination_deg: decl * 180 / Math.PI,
    eqtime_min: eqtime,
  };
}

export const solarExample = { inputs: { lat_deg: 40, lon_deg: -105, date_iso: "2026-06-21", tz_offset_hours: -6 } };

// --- Renderers ---

function _r(spec) {
  const _rlRender = function (inputRegion, outputRegion, citationEl) {
    citationEl.textContent = spec.citation;
    // v10 §B.3: render the simplified-screening limitation banner above
    // the inputs when the spec names a limitationId. Canonical copy lives
    // in limitation-banner.js so a future language tweak is one-file.
    if (spec.limitationId) {
      renderLimitationBanner(inputRegion, getLimitationCopy(spec.limitationId));
    }
    attachExampleButton(inputRegion, () => fillExample(spec.example));
    const fields = {};
    for (const f of spec.fields) {
      let field;
      if (f.kind === "select") field = makeSelect(f.label, f.id || f.key, f.options);
      else if (f.kind === "text") {
        const wrap = document.createElement("div"); wrap.className = "field";
        // `f.id || f.key`, the same fallback every other branch uses. Reading
        // `f.id` alone gave every text field on a tile the literal id
        // "undefined", so two of them collided and the second field's
        // <label for> resolved to the FIRST input: clicking "New tire size"
        // focused "Original tire size", and a screen reader announced the
        // wrong one.
        const fid = f.id || f.key;
        const lab = document.createElement("label"); lab.htmlFor = fid; lab.textContent = f.label;
        const input = document.createElement("input"); input.type = "text"; input.id = fid; input.autocomplete = "off";
        wrap.appendChild(lab); wrap.appendChild(input);
        field = { wrap, input };
      }
      else field = makeNumber(f.label, f.id || f.key, f.attrs || { step: "any" });
      fields[f.key] = field;
      if (f.default !== undefined) {
        if (f.kind === "select") field.select.value = f.default;
        else field.input.value = String(f.default);
      }
      inputRegion.appendChild(field.wrap);
    }
    const outs = {};
    for (const o of spec.outputs) outs[o.key] = makeOutputLine(outputRegion, o.label, o.id);
    function fillExample(v) {
      for (const f of spec.fields) {
        if (v[f.key] === undefined) continue;
        if (f.kind === "select") fields[f.key].select.value = v[f.key];
        else fields[f.key].input.value = v[f.key];
      }
      update();
    }
    const update = debounce(() => {
      const params = {};
      for (const f of spec.fields) {
        if (f.kind === "select") params[f.key] = fields[f.key].select.value;
        else if (f.kind === "text") params[f.key] = fields[f.key].input.value;
        // A field marked `required` passes null when blank, so the compute can
        // tell a cleared box from a typed 0.
        else params[f.key] = f.required && fields[f.key].input.value === "" ? null : fields[f.key].input.value === "" ? undefined : Number(fields[f.key].input.value);
      }
      const r = spec.compute(params); stepsFor(outputRegion, inputRegion, spec.fields, r, params);
      if (r.error) { for (const k of Object.keys(outs)) outs[k].textContent = "-"; outs[spec.outputs[0].key].textContent = r.error; return; }
      for (const o of spec.outputs) outs[o.key].textContent = o.value(r);
    }, DEBOUNCE_MS);
    for (const f of spec.fields) {
      const el = f.kind === "select" ? fields[f.key].select : fields[f.key].input;
      el.addEventListener("input", update);
    }
  };

  _rlRender.schema = {
    inputs: (spec.fields || []).map((f) => ({ key: f.key, label: f.label, kind: f.kind ?? "number", options: f.options ?? null, default: f.default ?? null, attrs: f.attrs ?? (f.kind && f.kind !== "number" ? null : { step: "any" }) })),
    // spec-v1964 disclosure: the default each calculator applies to a BLANK
    // box, so the steps panel can print it and the harness can count it per
    // tile. Deliberately NOT inside `inputs` -- describe_calculator reports
    // `default: null` for these, so the agent door keeps refusing a default
    // the page does not show. scripts/check-blank-defaults.mjs holds every
    // value to its compute's own signature.
    blankDefaults: Object.fromEntries((spec.fields || []).filter((f) => typeof f.whenBlank === "number").map((f) => [f.key, f.whenBlank])),
    outputs: (spec.outputs || []).map((o) => ({ key: o.key, label: o.label, unit: o.unit ?? null, format: o.value })),
    citation: spec.citation ?? null,
    scope: spec.scope ?? null,
  };
  return _rlRender;
}

const renderPacing = _r({
  citation: "Citation: Public USAF / SAR field references generally. Pace length = calibration distance / paces; terrain factor lengthens the count.",
  example: pacingExample.inputs,
  fields: [
    { key: "calibration_distance_ft", label: "Calibration distance (ft)", kind: "number" , attrs: { min: "0" } },
    { key: "calibration_paces",       label: "Calibration paces",         kind: "number" , attrs: { min: "0" } },
    { key: "current_paces",           label: "Current paces",             kind: "number" , attrs: { min: "0" } },
    { key: "terrain", label: "Terrain", kind: "select", options: Object.keys(TERRAIN_FACTORS).map((k) => ({ value: k, label: k })) },
  ],
  outputs: [
    { key: "p", id: "pa-out-p", label: "Pace length",        value: (r) => fmt(r.pace_length_ft, 2) + " ft" },
    { key: "f", id: "pa-out-f", label: "Distance",           value: (r) => fmt(r.distance_ft, 1) + " ft / " + fmt(r.distance_m, 1) + " m" },
    { key: "t", id: "pa-out-t", label: "Terrain factor",     value: (r) => String(r.terrain_factor) },
  ],
  compute: computePacing,
});

const renderBearing = _r({
  citation: "Citation: NOAA NCEI World Magnetic Model by name only. East is least, west is best.",
  example: bearingExample.inputs,
  fields: [
    { key: "declination_deg", label: "Declination (deg, +E / -W)", kind: "number", attrs: { step: "any", min: "-180", max: "180" } },
    { key: "bearing_deg",     label: "Bearing (deg)",              kind: "number", attrs: { step: "any", min: "0", max: "360" }, required: true },
    { key: "direction", label: "Direction", kind: "select", options: [{ value: "magnetic_to_true", label: "Magnetic -> True" }, { value: "true_to_magnetic", label: "True -> Magnetic" }] },
  ],
  outputs: [
    { key: "r", id: "br-out-r", label: "Result", value: (r) => fmt(r.result_deg, 2) + " deg" },
    { key: "m", id: "br-out-m", label: "Memo",   value: (r) => r.memo },
  ],
  compute: computeBearingConversion,
});

const renderSlope = _r({
  citation: "Notice: This is geometry. Avalanche forecasting is not. Consult avalanche.org and a qualified guide. Citation: American Avalanche Association published 30-45 deg start-zone window by name only.",
  limitationId: "slope-avalanche",
  example: slopeAvalancheExample.inputs,
  fields: [
    { key: "rise_ft",            label: "Rise (ft, optional)",        kind: "number" },
    { key: "run_ft",             label: "Run (ft, optional)",         kind: "number" },
    { key: "measured_angle_deg", label: "Measured angle (deg)",       kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "a", id: "sl-out-a", label: "Slope angle",            value: (r) => fmt(r.angle_deg, 1) + " deg" },
    { key: "p", id: "sl-out-p", label: "Slope %",                value: (r) => fmt(r.slope_percent, 1) + " %" },
    { key: "w", id: "sl-out-w", label: "30-45 deg avalanche window", value: (r) => r.in_avalanche_window ? "INSIDE" : "outside" },
  ],
  compute: computeSlopeAvalanche,
});

const renderBackcountry = _r({
  citation: "Citation: Public USACE / military doctrine water benchmarks (2-6 L/day). Caloric estimate from public exercise-physiology benchmarks (2500-6000 kcal/day).",
  example: backcountryExample.inputs,
  fields: [
    { key: "body_weight_lb", label: "Body weight (lb)", kind: "number" , attrs: { min: "0" } },
    { key: "ambient_band",   label: "Ambient band", kind: "select", options: Object.keys(WATER_LITERS_BASELINE).map((k) => ({ value: k, label: k })) },
    { key: "exertion",       label: "Exertion", kind: "select", options: Object.keys(EXERTION_KCAL_FACTOR).map((k) => ({ value: k, label: k })) },
    { key: "trip_days",      label: "Trip days", kind: "number", default: 1 , attrs: { min: "0" } },
    { key: "group_size",     label: "Group size", kind: "number", default: 1 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "w", id: "bc-out-w", label: "Water / person / day", value: (r) => fmt(r.water_per_day_l, 2) + " L" },
    { key: "k", id: "bc-out-k", label: "Kcal / person / day",  value: (r) => fmt(r.kcal_per_day, 0) + " kcal" },
    { key: "tw", id: "bc-out-tw", label: "Trip water (group)", value: (r) => fmt(r.trip_water_l, 1) + " L" },
    { key: "tk", id: "bc-out-tk", label: "Trip kcal (group)",  value: (r) => fmt(r.trip_kcal, 0) + " kcal" },
  ],
  compute: computeBackcountryNeeds,
});

function renderUTM(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Krueger / USGS public-domain UTM forward and inverse formulas. WGS84 datum.";
  attachExampleButton(inputRegion, () => fillExample(utmExample.inputs));
  const dir = makeSelect("Direction", "u-d", [{ value: "latlon_to_utm", label: "Lat/Lon -> UTM" }, { value: "utm_to_latlon", label: "UTM -> Lat/Lon" }]);
  const lat = makeNumber("Latitude (deg)", "u-lat", { step: "any" });
  const lon = makeNumber("Longitude (deg)", "u-lon", { step: "any" });
  const zone = makeNumber("UTM zone", "u-z", { step: "1", min: "1", max: "60" });
  const hemi = makeSelect("Hemisphere", "u-h", [{ value: "N", label: "N" }, { value: "S", label: "S" }]);
  const east = makeNumber("Easting (m)", "u-e", { step: "any", min: "0" });
  const north = makeNumber("Northing (m)", "u-n", { step: "any", min: "0" });
  for (const f of [dir, lat, lon, zone, hemi, east, north]) inputRegion.appendChild(f.wrap);
  const oA = makeOutputLine(outputRegion, "Result A", "u-out-a");
  const oB = makeOutputLine(outputRegion, "Result B", "u-out-b");
  function fillExample(v) {
    dir.select.value = v.direction;
    lat.input.value = v.lat_deg; lon.input.value = v.lon_deg;
    // Zone 0 means "derive it" in the lat/lon direction; typed into a box whose min is 1 it
    // tripped the validity check and struck through a correct answer (until 2026-11-15).
    zone.input.value = v.zone || ""; hemi.select.value = v.hemisphere;
    east.input.value = v.easting; north.input.value = v.northing;
    update();
  }
  const update = debounce(() => {
    const r = computeUTM({
      direction: dir.select.value,
      lat_deg: lat.input.value === "" ? null : Number(lat.input.value),
      lon_deg: lon.input.value === "" ? null : Number(lon.input.value),
      zone: Number(zone.input.value) || 0,
      hemisphere: hemi.select.value,
      easting: Number(east.input.value) || 0,
      northing: Number(north.input.value) || 0,
    }); stepsFor(outputRegion, inputRegion, ["direction", "lat_deg", "lon_deg", "zone", "hemisphere", "easting", "northing"], r);
    if (r.error) { oA.textContent = r.error; oB.textContent = "-"; return; }
    if (dir.select.value === "latlon_to_utm") {
      oA.textContent = "Zone " + r.zone + r.hemisphere;
      oB.textContent = "E " + fmt(r.easting, 1) + " / N " + fmt(r.northing, 1);
    } else {
      oA.textContent = "Lat " + fmt(r.lat_deg, 6);
      oB.textContent = "Lon " + fmt(r.lon_deg, 6);
    }
  }, DEBOUNCE_MS);
  for (const el of [dir.select, lat.input, lon.input, zone.input, hemi.select, east.input, north.input]) el.addEventListener("input", update);
}

const renderSolar = _r({
  citation: "Citation: NOAA Solar Calculator algorithm by name only. Bundles no almanac data; the algorithm is deterministic from date and location.",
  example: solarExample.inputs,
  fields: [
    { key: "lat_deg", label: "Latitude (deg)", kind: "number", attrs: { step: "any", min: "-89.5", max: "89.5" }, required: true },
    { key: "lon_deg", label: "Longitude (deg)", kind: "number", attrs: { step: "any", min: "-180", max: "180" }, required: true },
    { key: "date_iso", label: "Date (YYYY-MM-DD or MM/DD/YYYY)", kind: "text" },
    { key: "tz_offset_hours", label: "Timezone offset (hr)", kind: "number", attrs: { step: "any", min: "-24", max: "24" }, required: true },
  ],
  outputs: [
    { key: "sr", id: "ss-out-sr", label: "Sunrise",          value: (r) => r.sunrise || (r.polar === "day" ? "none -- polar day, the sun stays up" : "none -- polar night, the sun stays down") },
    { key: "ss", id: "ss-out-ss", label: "Sunset",           value: (r) => r.sunset || (r.polar === "day" ? "none -- polar day, the sun stays up" : "none -- polar night, the sun stays down") },
    { key: "cd", id: "ss-out-cd", label: "Civil dawn / dusk",value: (r) => (r.civil_dawn || "-") + " / " + (r.civil_dusk || "-") },
    { key: "nd", id: "ss-out-nd", label: "Nautical dawn / dusk", value: (r) => (r.nautical_dawn || "-") + " / " + (r.nautical_dusk || "-") },
    { key: "ad", id: "ss-out-ad", label: "Astronomical dawn / dusk", value: (r) => (r.astro_dawn || "-") + " / " + (r.astro_dusk || "-") },
    { key: "dl", id: "ss-out-dl", label: "Daylight",         value: (r) => r.polar === "day" ? "24 h (polar day)" : r.polar === "night" ? "0 h (polar night)" : fmt(r.daylight_minutes, 0) + " min" },
    { key: "de", id: "ss-out-de", label: "Declination",      value: (r) => fmt(r.declination_deg, 2) + " deg" },
  ],
  compute: computeSolarTimes,
});

// =====================================================================
// v9 §F.2: Lightning 30-30 rule countdown (basic distance + advisory)
// =====================================================================
//
// Public math: speed of sound at sea level is approximately 1125 ft/s;
// 5 seconds approximates one mile. The NWS 30-30 rule treats < 30 sec
// flash-to-bang (~6 miles) as the seek-shelter threshold. The renderer
// also exposes the spec-v9 §F.2 "30-minute resume countdown": tap "Last
// strike now" to start a 30-minute timer; tap again to pause / resume.
// State serializes through the URL hash so a reload does not reset.

export const LIGHTNING_TIMER_DURATION_S = 30 * 60;

// Pure helpers for timer-state encoding / decoding. Exported so unit
// tests can verify the round-trip without instantiating a renderer.
//
// State string grammar:
//   ""                  -> idle (no timer running)
//   "active:<end_at_s>" -> running; expires at the given wall-clock
//                          epoch seconds. Wall-clock means a reload
//                          inside the 30-minute window resumes at the
//                          correct remaining time without any extra
//                          bookkeeping.
//   "paused:<rem_s>"    -> paused with `rem_s` seconds remaining.
// dims: in { s: dimensionless }
//        out: { state: dimensionless, end_at_s: T, remaining_s: T }
// (Timer-state string parser. The serialized form is a categorical
//  token (dimensionless); the wall-clock end-time and the paused-
//  remaining duration both carry the §7.1 base-token `T`.)
export function parseTimerState(s) {
  if (s === null || s === undefined || s === "") return { state: "idle" };
  const str = String(s);
  if (str.startsWith("active:")) {
    const n = Number(str.slice(7));
    if (!Number.isFinite(n)) return { state: "idle" };
    return { state: "active", end_at_s: Math.floor(n) };
  }
  if (str.startsWith("paused:")) {
    const n = Number(str.slice(7));
    if (!Number.isFinite(n) || n <= 0) return { state: "idle" };
    return { state: "paused", remaining_s: Math.floor(n) };
  }
  return { state: "idle" };
}

// dims: in { t: dimensionless }
//        out: { serialized: dimensionless }
// (Timer-state encoder. The state object and the serialized
//  string form are both categorical (dimensionless); internal
//  time fields are floored to integer seconds but surface only
//  inside the serialized token.)
export function encodeTimerState(t) {
  if (!t || t.state === "idle") return "";
  if (t.state === "active" && Number.isFinite(t.end_at_s)) {
    return "active:" + Math.floor(t.end_at_s);
  }
  if (t.state === "paused" && Number.isFinite(t.remaining_s) && t.remaining_s > 0) {
    return "paused:" + Math.floor(t.remaining_s);
  }
  return "";
}

// Returns the seconds remaining for any timer state at wall-clock `now_s`.
// Idle returns null. Active and paused saturate at 0; an active timer past
// its end-time has zero remaining (the renderer flips it back to idle).
// dims: in { t: dimensionless, now_s: T }
//        out: { remaining_s: T }
// (Timer-state object is categorical (dimensionless); the
//  wall-clock `now_s` and the returned remaining-seconds value
//  carry the §7.1 base-token `T` (time leg of the shortcut).
//  Idle states return null; active and paused states saturate
//  at zero.)
export function timerRemainingSeconds(t, now_s) {
  if (!t || t.state === "idle") return null;
  if (t.state === "active") {
    return Math.max(0, Math.floor((t.end_at_s || 0) - (Number(now_s) || 0)));
  }
  if (t.state === "paused") {
    return Math.max(0, Math.floor(t.remaining_s || 0));
  }
  return null;
}

// dims: in { seconds: T }
//        out: { mmss: dimensionless }
// (Seconds input carries the §7.1 base-token `T`; the formatted
//  mm:ss display string is categorical (dimensionless).)
export function formatTimerMMSS(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const m = Math.floor(s / 60 + 1e-9);
  const r = s % 60;
  return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
}

// dims: in { flash_to_bang_s: T }
//        out: { distance_miles: L, distance_km: L, seek_shelter: dimensionless, band: dimensionless }
// (Flash-to-bang interval is `T` seconds; the speed-of-sound
//  constant (~1125 ft/s -> 5 s/mi) is implicitly `L T^-1`, so
//  distance = speed * time collapses to length `L`. The 30-30
//  NWS rule and advisory-band tokens are dimensionless.)
export function computeLightningCountdown({ flash_to_bang_s = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const s = Number(flash_to_bang_s) || 0;
  if (!(s > 0)) return { error: "Flash-to-bang seconds must be positive." };
  const distance_miles = s / 5;
  const distance_km = distance_miles * 1.609344;
  // NWS 30-30 rule: thunder 30 seconds or LESS after the flash means shelter now (30 s read "monitor" until 2026-10-03).
  const seek_shelter = s <= 30;
  let band;
  if (s < 5) band = "imminent danger (< 1 mi); seek shelter NOW";
  else if (s <= 30) band = "seek shelter (NWS 30-30 rule; storm within 6 mi)";
  else if (s < 60) band = "caution (6-12 mi); continue to monitor";
  else band = "storm distant (> 12 mi); continue to monitor";
  return { distance_miles, distance_km, seek_shelter, band };
}

export const lightningCountdownExample = {
  // Flash-to-bang 15 s -> 3 mi; seek shelter (NWS 30-30).
  inputs: { flash_to_bang_s: 15 },
};

// Custom renderer (not the _r factory) so we can mount the resume-timer
// UI alongside the standard flash-to-bang inputs and outputs. The timer
// state lives in a hidden input id="lc-timer" so wireHashState picks it
// up automatically; reload restores via applyHashState dispatching change.
function renderLightning(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per NOAA / NWS lightning safety. The 30-30 rule is an NWS public guideline. Speed of sound ~ 1125 ft/s; 5 s ~ 1 mi. Free at weather.gov/safety/lightning.";
  attachExampleButton(inputRegion, () => {
    sec.input.value = String(lightningCountdownExample.inputs.flash_to_bang_s);
    update();
  });
  const sec = makeNumber("Seconds between flash and thunder (s)", "lc-sec", { step: "any", min: "0" });
  inputRegion.appendChild(sec.wrap);

  // Resume-timer UI. The 30-minute NWS resume countdown begins when the
  // user taps "Last strike now"; subsequent taps pause / resume. The
  // hidden input is the persistence channel; the visible button + readout
  // are derived from its value plus a wall-clock tick.
  const timerWrap = document.createElement("div");
  timerWrap.className = "field lightning-timer";
  const timerLabel = document.createElement("label");
  timerLabel.htmlFor = "lc-timer-btn";
  timerLabel.textContent = "NWS 30-minute resume timer";
  timerWrap.appendChild(timerLabel);
  const timerRow = document.createElement("div");
  timerRow.className = "lightning-timer-row";
  const timerBtn = document.createElement("button");
  timerBtn.type = "button";
  timerBtn.id = "lc-timer-btn";
  timerBtn.className = "lightning-timer-btn";
  const timerReadout = document.createElement("span");
  timerReadout.className = "lightning-timer-readout";
  timerReadout.setAttribute("aria-live", "polite");
  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "lightning-timer-reset";
  resetBtn.textContent = "Reset";
  timerRow.appendChild(timerBtn);
  timerRow.appendChild(timerReadout);
  timerRow.appendChild(resetBtn);
  timerWrap.appendChild(timerRow);
  // Hidden persistence input. The wireHashState helper sees this as a
  // regular DOM input with an id, so its value rides the URL hash like
  // any other input field. The id avoids the v=schema reserved key.
  const timerHidden = document.createElement("input");
  timerHidden.type = "hidden";
  timerHidden.id = "lc-timer";
  timerHidden.value = "";
  timerWrap.appendChild(timerHidden);
  inputRegion.appendChild(timerWrap);

  const outs = {};
  for (const o of [
    { key: "mi", id: "lc-out-mi", label: "Distance (mi)" },
    { key: "km", id: "lc-out-km", label: "Distance (km)" },
    { key: "ss", id: "lc-out-ss", label: "NWS 30-30 rule" },
    { key: "b",  id: "lc-out-b",  label: "Advisory" },
  ]) outs[o.key] = makeOutputLine(outputRegion, o.label, o.id);

  function nowSec() { return Math.floor(Date.now() / 1000 + 1e-9); }

  function renderTimerUi() {
    const t = parseTimerState(timerHidden.value);
    const rem = timerRemainingSeconds(t, nowSec());
    if (t.state === "idle") {
      timerBtn.textContent = "Last strike now";
      timerBtn.setAttribute("aria-label", "Start 30-minute NWS resume timer");
      timerReadout.textContent = formatTimerMMSS(LIGHTNING_TIMER_DURATION_S);
      resetBtn.hidden = true;
      return;
    }
    if (t.state === "active") {
      if (rem <= 0) { setTimerState({ state: "idle" }); return; }
      timerBtn.textContent = "Pause";
      timerBtn.setAttribute("aria-label", "Pause NWS resume timer");
      timerReadout.textContent = formatTimerMMSS(rem);
      resetBtn.hidden = false;
      return;
    }
    if (t.state === "paused") {
      timerBtn.textContent = "Resume";
      timerBtn.setAttribute("aria-label", "Resume NWS resume timer");
      timerReadout.textContent = formatTimerMMSS(rem);
      resetBtn.hidden = false;
    }
  }

  function setTimerState(next) {
    timerHidden.value = encodeTimerState(next);
    // Notify wireHashState (and applyHashState consumers) that the
    // serialized timer state changed.
    timerHidden.dispatchEvent(new Event("input", { bubbles: true }));
    timerHidden.dispatchEvent(new Event("change", { bubbles: true }));
    renderTimerUi();
  }

  timerBtn.addEventListener("click", () => {
    const t = parseTimerState(timerHidden.value);
    if (t.state === "idle") {
      setTimerState({ state: "active", end_at_s: nowSec() + LIGHTNING_TIMER_DURATION_S });
    } else if (t.state === "active") {
      const rem = timerRemainingSeconds(t, nowSec());
      setTimerState({ state: "paused", remaining_s: rem });
    } else if (t.state === "paused") {
      setTimerState({ state: "active", end_at_s: nowSec() + (t.remaining_s || 0) });
    }
  });
  resetBtn.addEventListener("click", () => setTimerState({ state: "idle" }));

  // applyHashState dispatches change on the hidden input after writing
  // its value; resume the UI in lockstep.
  timerHidden.addEventListener("change", renderTimerUi);

  // One-Hz tick to refresh the readout while active. Stops itself if the
  // input region is detached (the view-region clears between tools).
  const tick = setInterval(() => {
    if (!inputRegion.isConnected) { clearInterval(tick); return; }
    const t = parseTimerState(timerHidden.value);
    if (t.state === "active") renderTimerUi();
  }, 1000);

  const update = debounce(() => {
    const v = Number(sec.input.value) || 0;
    const r = computeLightningCountdown({ flash_to_bang_s: v }); stepsFor(outputRegion, inputRegion, ["flash_to_bang_s"], r);
    if (r.error) {
      outs.mi.textContent = r.error;
      outs.km.textContent = outs.ss.textContent = outs.b.textContent = "-";
      return;
    }
    outs.mi.textContent = fmt(r.distance_miles, 1) + " mi";
    outs.km.textContent = fmt(r.distance_km, 1) + " km";
    outs.ss.textContent = r.seek_shelter ? "SEEK SHELTER" : "monitor";
    outs.b.textContent = r.band;
  }, DEBOUNCE_MS);
  sec.input.addEventListener("input", update);

  renderTimerUi();
}

// =====================================================================
// v9 §F.1: Magnetic Declination (NOAA NCEI World Magnetic Model 2025)
// =====================================================================
//
// Pure port of the public-domain NCEI WMM reference algorithm.
// Coefficients (g, h, dg, dh to degree 12) are bundled as a same-origin
// JSON shard at data/field/wmm/coefficients.json. The renderer loads
// them once per session and caches the parsed model. WMM2025 covers
// 2025-01-01 through 2029-12-31; a date outside that window flags a
// "model has expired" notice rather than silently producing a degraded
// answer. The tile carries the bearing-correction helper (magnetic <->
// true) so a field user can convert a compass reading without opening
// a second tile.

const WMM_A_WGS84 = 6378.137;        // WGS84 semi-major axis (km)
const WMM_B_WGS84 = 6356.7523142;    // WGS84 semi-minor axis (km)
const WMM_A_REF = 6371.2;            // geomagnetic reference radius (km)

function wmmSchmidtK(n, m) {
  if (m === 0) return 1;
  let denom = 1;
  for (let k = n - m + 1; k <= n + m; k++) denom *= k;
  return Math.sqrt(2 / denom);
}

// Decimal year for an ISO "YYYY-MM-DD" date string.
// dims: in { iso: dimensionless }
//        out: { decimal_year: dimensionless }
// (ISO date string is categorical; the decimal-year output is a
//  fractional year count (dimensionless per the §7.1 count
//  convention) used as the WMM secular-variation epoch offset.)
export function decimalYearFromIso(iso) {
  iso = usDateToIso(iso);
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return NaN;
  const d = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return NaN;
  // "2025-02-30" rolled over to March 2 until 2026-11-15.
  if (d.getUTCDate() !== Number(iso.slice(8, 10))) return NaN;
  const y = d.getUTCFullYear();
  const start = Date.UTC(y, 0, 1);
  const end = Date.UTC(y + 1, 0, 1);
  return y + (d.getTime() - start) / (end - start);
}

// Compute the WMM forward solution. Returns geodetic field components
// (X north, Y east, Z down, all nT), the derived totals (H, F), the
// declination D and inclination I in degrees, plus secular variation
// rates (dD/dt etc.). `coefficients` is the parsed bundle (epoch,
// max_degree, coefficients[]).
// dims: in { lat_deg: dimensionless, lon_deg: dimensionless, alt_km: L, decimal_year: dimensionless, coefficients: dimensionless }
//        out: { D: dimensionless, I: dimensionless, H: M T^-2 I^-1, X: M T^-2 I^-1, Y: M T^-2 I^-1, Z: M T^-2 I^-1, F: M T^-2 I^-1, dD: dimensionless, dI: dimensionless, dH: M T^-2 I^-1, dX: M T^-2 I^-1, dY: M T^-2 I^-1, dZ: M T^-2 I^-1, dF: M T^-2 I^-1 }
// (NOAA NCEI WMM 2025 forward solution. Geodetic angles and the
//  declination D / inclination I (degrees) are dimensionless;
//  altitude is length `L` (km). The bundled coefficients are a
//  categorical model object (dimensionless). The geomagnetic
//  field components H / X / Y / Z / F surface as magnetic flux
//  density (nT), which in SI base units is `M T^-2 I^-1` (one
//  Tesla = 1 kg s^-2 A^-1). Secular-variation rates dX/dY/dZ
//  share the same flux-density dimension; dD/dI are angle rates
//  in deg/year which the §7.1 angles-are-dimensionless convention
//  collapses to dimensionless ratios.)
export function computeWMM({ lat_deg, lon_deg, alt_km = 0, decimal_year, coefficients }) {
  if (!coefficients || !Array.isArray(coefficients.coefficients)) {
    return { error: "WMM coefficient bundle not loaded." };
  }
  if (!Number.isFinite(lat_deg) || lat_deg < -90 || lat_deg > 90) return { error: "Latitude out of range (-90 to 90)." };
  if (!Number.isFinite(lon_deg) || lon_deg < -180 || lon_deg > 180) return { error: "Longitude out of range (-180 to 180)." };
  if (!Number.isFinite(decimal_year)) return { error: "Invalid date." };
  const N = coefficients.max_degree;
  const dt = decimal_year - coefficients.epoch;
  const mat = () => Array.from({ length: N + 2 }, () => new Array(N + 2).fill(0));
  const G = mat(), H = mat(), DG = mat(), DH = mat();
  for (const co of coefficients.coefficients) {
    G[co.n][co.m] = co.g + co.dg * dt;
    H[co.n][co.m] = co.h + co.dh * dt;
    DG[co.n][co.m] = co.dg;
    DH[co.n][co.m] = co.dh;
  }
  const phi_g = lat_deg * Math.PI / 180;
  const lam = lon_deg * Math.PI / 180;
  const sing = Math.sin(phi_g), cosg = Math.cos(phi_g);
  const e2 = 1 - (WMM_B_WGS84 * WMM_B_WGS84) / (WMM_A_WGS84 * WMM_A_WGS84);
  const Rc = WMM_A_WGS84 / Math.sqrt(1 - e2 * sing * sing);
  const xp = (Rc + alt_km) * cosg;
  const zp = ((1 - e2) * Rc + alt_km) * sing;
  const r = Math.sqrt(xp * xp + zp * zp);
  const sin_phi_s = zp / r;
  const cos_phi_s = xp / r;
  const mu = sin_phi_s;       // cos(colat)
  const sinth = cos_phi_s;    // sin(colat)

  // Associated Legendre P_n^m(mu) (unnormalized) plus dP/dtheta.
  // Schmidt semi-normalization is applied during the field summation.
  const P = mat(), dP = mat();
  P[0][0] = 1; dP[0][0] = 0;
  for (let n = 1; n <= N; n++) {
    P[n][n] = (2 * n - 1) * sinth * P[n - 1][n - 1];
    dP[n][n] = (2 * n - 1) * (sinth * dP[n - 1][n - 1] + mu * P[n - 1][n - 1]);
  }
  for (let m = 0; m <= N; m++) {
    for (let n = m + 1; n <= N; n++) {
      const a1 = (2 * n - 1) / (n - m);
      if (n - 1 === m) {
        P[n][m] = a1 * mu * P[n - 1][m];
        dP[n][m] = a1 * (mu * dP[n - 1][m] - sinth * P[n - 1][m]);
      } else {
        const a2 = (n + m - 1) / (n - m);
        P[n][m] = a1 * mu * P[n - 1][m] - a2 * P[n - 2][m];
        dP[n][m] = a1 * (mu * dP[n - 1][m] - sinth * P[n - 1][m]) - a2 * dP[n - 2][m];
      }
    }
  }

  // Geocentric-spherical X' (north), Y' (east), Z' (down) and their
  // secular rates. WMM Tech Report Eqs. (10)-(12).
  let Xs = 0, Ys = 0, dXs = 0, dYs = 0, Zs_acc = 0, dZs_acc = 0;
  const ar = WMM_A_REF / r;
  let arn = ar * ar;
  for (let n = 1; n <= N; n++) {
    arn *= ar;
    for (let m = 0; m <= n; m++) {
      const K = wmmSchmidtK(n, m);
      const Pnm = K * P[n][m];
      const dPnm = K * dP[n][m];
      const cml = Math.cos(m * lam), sml = Math.sin(m * lam);
      const cs = G[n][m] * cml + H[n][m] * sml;
      const sc = G[n][m] * sml - H[n][m] * cml;
      const dcs = DG[n][m] * cml + DH[n][m] * sml;
      const dsc = DG[n][m] * sml - DH[n][m] * cml;
      Xs += arn * cs * dPnm;
      dXs += arn * dcs * dPnm;
      Zs_acc += arn * (n + 1) * cs * Pnm;
      dZs_acc += arn * (n + 1) * dcs * Pnm;
      if (m > 0 && sinth > 1e-12) {
        Ys += arn * m * sc * Pnm / sinth;
        dYs += arn * m * dsc * Pnm / sinth;
      }
    }
  }
  // Z' (down) is the negative of the accumulator (sign from V = +grad ... B = -grad V).
  const Zp = -Zs_acc;
  const dZp = -dZs_acc;
  // Rotate geocentric -> geodetic by the psi = phi_s - phi_g offset.
  const sin_psi = sin_phi_s * cosg - cos_phi_s * sing;
  const cos_psi = cos_phi_s * cosg + sin_phi_s * sing;
  const X = Xs * cos_psi - Zp * sin_psi;
  const Y = Ys;
  const Z = Xs * sin_psi + Zp * cos_psi;
  const dX = dXs * cos_psi - dZp * sin_psi;
  const dY = dYs;
  const dZ = dXs * sin_psi + dZp * cos_psi;
  const Hh = Math.sqrt(X * X + Y * Y);
  const F = Math.sqrt(Hh * Hh + Z * Z);
  const RAD = 180 / Math.PI;
  const D = Math.atan2(Y, X) * RAD;
  const I = Math.atan2(Z, Hh) * RAD;
  const dH_ = Hh > 0 ? (X * dX + Y * dY) / Hh : 0;
  const dF = F > 0 ? (X * dX + Y * dY + Z * dZ) / F : 0;
  const dD = Hh > 0 ? RAD * (X * dY - Y * dX) / (Hh * Hh) : 0;
  const dI = F > 0 ? RAD * (Hh * dZ - Z * dH_) / (F * F) : 0;
  return { D, I, H: Hh, X, Y, Z, F, dD, dI, dH: dH_, dX, dY, dZ, dF };
}

// Worked-examples runner wrapper. Returns a stable contract describing
// the tile so the v10 §C runner can verify the tile is wired without
// embedding the 90-row coefficient bundle in every fixture. Numerical
// correctness against NCEI WMM2025_TestValues.txt (all 100 vectors) is
// exercised in test/unit/calc-field-v9.test.js.
// dims: in { args: dimensionless }
//        out: { kind: dimensionless, model: dimensionless, valid_from: dimensionless }
// (Zero-arg worked-examples-runner stub returning a categorical
//  model-id object so the v10 §C runner can verify wiring without
//  re-bundling the WMM coefficient table. Numerical correctness is
//  exercised by computeWMM and its dedicated NCEI test-vector suite.)
export function computeMagneticDeclination() {
  return {
    kind: "wmm",
    model: "WMM-2025",
    valid_from: "2025-01-01",
    valid_until: "2029-12-31",
    bundled_at: "data/field/wmm/coefficients.json",
  };
}

// Single-shot cache for the WMM coefficient bundle.
let _wmmShard = null;
async function loadWmmCoefficients() {
  if (_wmmShard) return _wmmShard;
  _wmmShard = (async () => {
    try {
      const res = await fetch("data/field/wmm/coefficients.json", { cache: "default" });
      if (!res.ok) return null;
      const text = await res.text();
      // The boot check proves data/field/manifest.json is the build's own; it
      // never looked at the shard the declination actually comes from.
      await verifyShard("field", "wmm/coefficients.json", text);
      return JSON.parse(text);
    } catch {
      return null;
    }
  })();
  return _wmmShard;
}

export const magneticDeclinationExample = {
  // Mid-CONUS reference point (Denver, CO) at sea level, 2026-01-01.
  // Tests in test/unit/calc-field-v9.test.js exercise the full NCEI
  // test-value table for higher-precision coverage.
  inputs: { lat_deg: 39.7392, lon_deg: -104.9903, alt_km: 0, date_iso: "2026-01-01", bearing_deg: 90, direction: "magnetic_to_true" },
};

function renderMagneticDeclination(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Per NOAA / NCEI World Magnetic Model 2025 (WMM 2025), valid 2025-2030. Public domain. Free at ncei.noaa.gov/products/world-magnetic-model. Solar storms, local geological anomalies, and ferrous gear can shift the local field by several degrees beyond the model. The model is not a substitute for a recent compass calibration.";
  attachExampleButton(inputRegion, () => fillExample());
  const lat = makeNumber("Latitude (deg, -90 to 90)", "md-lat", { step: "any", min: "-90", max: "90" });
  const lon = makeNumber("Longitude (deg, -180 to 180)", "md-lon", { step: "any", min: "-180", max: "180" });
  const alt = makeNumber("Altitude (km above WGS84 ellipsoid, optional)", "md-alt", { step: "any" });
  const dateWrap = document.createElement("div"); dateWrap.className = "field";
  const dateLab = document.createElement("label"); dateLab.htmlFor = "md-date"; dateLab.textContent = "Date (YYYY-MM-DD or MM/DD/YYYY)";
  const dateInput = document.createElement("input"); dateInput.type = "text"; dateInput.id = "md-date"; dateInput.autocomplete = "off";
  dateWrap.appendChild(dateLab); dateWrap.appendChild(dateInput);
  const bearing = makeNumber("Bearing (deg, 0-360, optional)", "md-bearing", { step: "any", min: "0", max: "360" });
  const dir = makeSelect("Bearing direction", "md-dir", [
    { value: "magnetic_to_true", label: "Magnetic -> True" },
    { value: "true_to_magnetic", label: "True -> Magnetic" },
  ]);
  for (const f of [lat, lon, alt, { wrap: dateWrap }, bearing, dir]) inputRegion.appendChild(f.wrap);

  const outs = {};
  for (const o of [
    { key: "d", id: "md-out-d", label: "Declination" },
    { key: "i", id: "md-out-i", label: "Inclination" },
    { key: "h", id: "md-out-h", label: "Horizontal intensity" },
    { key: "f", id: "md-out-f", label: "Total intensity" },
    { key: "dd", id: "md-out-dd", label: "Annual change (declination)" },
    { key: "b", id: "md-out-b", label: "Converted bearing" },
    { key: "n", id: "md-out-n", label: "Model status" },
  ]) outs[o.key] = makeOutputLine(outputRegion, o.label, o.id);

  function fillExample() {
    const v = magneticDeclinationExample.inputs;
    lat.input.value = v.lat_deg; lon.input.value = v.lon_deg; alt.input.value = v.alt_km;
    dateInput.value = v.date_iso; bearing.input.value = v.bearing_deg; dir.select.value = v.direction;
    update();
  }
  function clearOuts(msg) {
    for (const k of Object.keys(outs)) outs[k].textContent = k === "d" ? msg : "-";
  }
  async function update() {
    const coefficients = await loadWmmCoefficients();
    if (!coefficients) { clearOuts("WMM bundle not loaded."); return; }
    const lat_deg = Number(lat.input.value);
    const lon_deg = Number(lon.input.value);
    if (!Number.isFinite(lat_deg) || !Number.isFinite(lon_deg) || (lat_deg === 0 && lon_deg === 0 && lat.input.value === "")) {
      clearOuts("Enter latitude and longitude."); return;
    }
    const alt_km = Number(alt.input.value) || 0;
    const date_iso = dateInput.value || new Date().toISOString().slice(0, 10);
    const decimal_year = decimalYearFromIso(date_iso);
    if (!Number.isFinite(decimal_year)) { clearOuts("Date must be YYYY-MM-DD or MM/DD/YYYY."); return; }
    const r = computeWMM({ lat_deg, lon_deg, alt_km, decimal_year, coefficients }); stepsFor(outputRegion, inputRegion, ["lat_deg", "lon_deg", "alt_km", "decimal_year", "coefficients"], r);
    if (r.error) { clearOuts(r.error); return; }
    outs.d.textContent = fmt(r.D, Math.abs(r.D - 0) < 0.005 && r.D !== 0 ? 4 : 2) + " deg " + (r.D >= 0 ? "(east)" : "(west)");
    outs.i.textContent = fmt(r.I, 2) + " deg";
    outs.h.textContent = fmt(r.H, 1) + " nT";
    outs.f.textContent = fmt(r.F, 1) + " nT";
    outs.dd.textContent = fmt(r.dD, 3) + " deg/yr";
    const b_deg = Number(bearing.input.value);
    if (Number.isFinite(b_deg) && bearing.input.value !== "") {
      const conv = computeBearingConversion({ declination_deg: r.D, bearing_deg: b_deg, direction: dir.select.value });
      outs.b.textContent = conv.error ? conv.error : (fmt(conv.result_deg, 2) + " deg (" + (dir.select.value === "magnetic_to_true" ? "true" : "magnetic") + ")");
    } else {
      outs.b.textContent = "(enter a bearing to convert)";
    }
    // Date-window notice. WMM2025 is valid 2025-2030; warn outside.
    const validFrom = 2025.0, validUntil = 2030.0;
    if (decimal_year < validFrom || decimal_year >= validUntil) {
      outs.n.textContent = "Date outside WMM2025 validity (2025-2030). Result is extrapolated; update bundled coefficients on the next 5-year rollover.";
    } else {
      outs.n.textContent = "WMM2025 (NOAA NCEI). Valid 2025-2030; coefficients expire 2030-01-01.";
    }
  }
  for (const el of [lat.input, lon.input, alt.input, dateInput, bearing.input, dir.select]) {
    el.addEventListener("input", debounce(update, DEBOUNCE_MS));
  }
}

export const FIELD_RENDERERS = {
  "pacing-distance":   renderPacing,
  "bearing-conversion": renderBearing,
  "slope-avalanche":   renderSlope,
  "backcountry-needs": renderBackcountry,
  "utm-conversion":    renderUTM,
  "solar-times":       renderSolar,
  // v9
  "lightning-countdown": renderLightning,
  "magnetic-declination": renderMagneticDeclination,
};

// ===========================================================================
// spec-v20 Phase P - search probability of detection (v18/v21 tile contract).
// ===========================================================================

// --- v20 P.1: Search probability of detection (`search-probability`) ---
// cumulative_POD = 1 - product(1 - POD_i); POS = POA * cumulative_POD;
// residual = POA * (1 - cumulative_POD).
// dims: in { pod_list: dimensionless, poa_pct: dimensionless } out: { cumulative_pod_pct: dimensionless, pos_pct: dimensionless, passes: dimensionless, residual_pct: dimensionless }
export function computeSearchProbability({ pod_list = [], poa_pct = 100 } = {}) {
  // A POD that is not a number was dropped without a word until 2026-11-15.
  if (Array.isArray(pod_list) && pod_list.some((x) => x === null || x === "" || !Number.isFinite(Number(x)))) return { error: "Each per-pass POD must be a number (%)." };
  const pods = (Array.isArray(pod_list) ? pod_list : []).map(Number).filter((x) => Number.isFinite(x));
  const poa = Number(poa_pct);
  if (pods.length === 0) return { error: "Enter at least one per-pass POD (%)." };
  if (pods.some((p) => p < 0 || p > 100)) return { error: "Each POD must be between 0 and 100%." };
  if (!Number.isFinite(poa) || poa < 0 || poa > 100) return { error: "POA must be between 0 and 100%." };
  let product = 1;
  for (const p of pods) product *= (1 - p / 100);
  const cumPod = 1 - product;
  const pos = (poa / 100) * cumPod;
  const residual = (poa / 100) * (1 - cumPod);
  return {
    cumulative_pod_pct: Number.isFinite(cumPod) ? cumPod * 100 : null,
    pos_pct: Number.isFinite(pos) ? pos * 100 : null,
    residual_pct: Number.isFinite(residual) ? residual * 100 : null,
    passes: pods.length,
    note: "Assumes independent passes - correlated searches (same searcher/conditions) overstate cumulative POD. POD is a field estimate. POS is always <= POA.",
  };
}
export const searchProbabilityExample = { inputs: { pod_list: [30, 40, 50], poa_pct: 60 } };

function renderSearchProbability(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Standard SAR search theory (Koopman detection theory) as used in the U.S. National SAR Supplement and NASAR / FEMA search-planning doctrine, by name; POD/POA/POS definitions are public. Method cited, not reproduced. POS is always <= POA.";
  const pods = makeText("Per-pass POD values (%, comma-separated, up to 5)", "sp-pods", { value: "30, 40, 50" }); pods.input.value = "30, 40, 50";
  const poa = makeNumber("POA (%, area contains subject)", "sp-poa", { step: "any", min: "0", max: "100" });
  for (const f of [pods, poa]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { pods.input.value = "30, 40, 50"; poa.input.value = "60"; update(); });
  const oCum = makeOutputLine(outputRegion, "Cumulative POD", "sp-out-cum");
  const oPos = makeOutputLine(outputRegion, "POS (probability of success)", "sp-out-pos");
  const oNote = makeOutputLine(outputRegion, "Note", "sp-out-note");
  function readNum(i) { if (i.value === "") return 0; const n = Number(i.value); return Number.isFinite(n) ? n : 0; }
  const update = debounce(() => {
    const list = String(pods.input.value).split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean).map(Number).slice(0, 5);
    const r = computeSearchProbability({ pod_list: list, poa_pct: poa.input.value === "" ? 100 : readNum(poa.input) }); stepsFor(outputRegion, inputRegion, ["pod_list", "poa_pct"], r);
    if (r.error) { oCum.textContent = r.error; oPos.textContent = ""; oNote.textContent = ""; return; }
    oCum.textContent = fmt(r.cumulative_pod_pct, 1) + "% over " + r.passes + " pass(es)";
    oPos.textContent = fmt(r.pos_pct, 1) + "% (residual containment " + fmt(r.residual_pct, 1) + "%)";
    oNote.textContent = r.note;
  }, DEBOUNCE_MS);
  for (const f of [pods.input, poa.input]) f.addEventListener("input", update);
}
FIELD_RENDERERS["search-probability"] = renderSearchProbability;

// =====================================================================
// spec-v52 P - hiking-time (Hiking Time, Naismith's Rule)
// The backcountry / SAR trip-time estimate: flat-ground time plus an
// ascent penalty. Naismith's rule = horizontal distance / speed + 1 hour
// per 600 m (about 2000 ft) of ascent, times a terrain / fatigue factor.
// First-principles + the canonical Naismith rate; distinct from
// pacing-distance (steps -> distance, not time).
// =====================================================================

// dims: in { distance: L, distance_unit: dimensionless, ascent: L, ascent_unit: dimensionless, speed: L T^-1, factor: dimensionless } out: { total_hours: T, base_hours: T, ascent_hours: T, distance_km: L, factor: dimensionless, total_min: T, ascent_m: L, speed_kmh: L T^-1, subtotal_hours: T, total_h: T }
export function computeHikingTime({ distance = 0, distance_unit = "km", ascent = 0, ascent_unit = "m", speed = 0, factor = 1 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  const KM_PER_MI = 1.609344, M_PER_FT = 0.3048;
  if (!["mi", "km"].includes(String(distance_unit)) || !["m", "ft"].includes(String(ascent_unit))) return { error: "Distance is in mi or km and ascent in ft or m." };
  const isMi = String(distance_unit) === "mi";
  const dist = Number(distance) || 0;
  if (!(dist > 0)) return { error: "Distance must be positive." };
  const asc = Number(ascent) || 0;
  if (asc < 0) return { error: "Ascent cannot be negative." };
  let spd = Number(speed) || 0;
  const defaulted_speed = !(spd > 0);
  if (defaulted_speed) spd = isMi ? 3 : 5; // Naismith default flat-ground pace
  const fIn = Number(factor);
  const fac = (Number.isFinite(fIn) && fIn > 0) ? fIn : 1;
  const dist_km = isMi ? dist * KM_PER_MI : dist;
  const speed_kmh = isMi ? spd * KM_PER_MI : spd;
  const ascent_m = String(ascent_unit) === "ft" ? asc * M_PER_FT : asc;
  const base_hours = dist_km / speed_kmh;
  const ascent_hours = ascent_m / 600; // Naismith: +1 hour per 600 m of ascent
  const subtotal_hours = base_hours + ascent_hours;
  const total_hours = subtotal_hours * fac;
  const total_minutes = Math.round(total_hours * 60);
  const notes = [];
  notes.push("Naismith's rule: time = horizontal distance / pace + 1 hour per 2000 ft (about 600 m) of ascent. The flat-ground pace defaults to " + (isMi ? "3 mph" : "5 km/h") + " for a fit walker on good ground; the terrain / fatigue factor scales the whole estimate (heavy pack, rough ground, or a tired party run 1.25-1.5x or more).");
  notes.push("This is a planning estimate, not a guarantee. Descent is treated as flat here (steep descent can add time per Langmuir's correction); rest, navigation, and stops are extra. Pad it and set a turnaround time.");
  return {
    distance_km: dist_km, ascent_m, speed_kmh, defaulted_speed, factor: fac,
    base_hours, ascent_hours, subtotal_hours, total_hours,
    total_h: Math.floor(total_minutes / 60 + 1e-9), total_min: total_minutes % 60,
    notes,
  };
}
export const hikingTimeExample = { inputs: { distance: 6, distance_unit: "mi", ascent: 2000, ascent_unit: "ft", speed: 3, factor: 1 } };

// dims: in { dom: dimensionless } out: { dom_side_effect: dimensionless }
function renderHikingTime(inputRegion, outputRegion, citationEl) {
  citationEl.textContent = "Citation: Naismith's rule (W. W. Naismith, 1892) for hill-walking time - horizontal distance / pace plus 1 hour per 600 m of ascent - by name; first-principles plus the canonical ascent rate, public domain. A planning estimate; the terrain / fatigue factor and the leader's judgment govern.";
  const dist = makeNumber("Horizontal distance", "ht-dist", { step: "any", min: "0" });
  const dunit = makeSelect("Distance unit", "ht-dunit", [
    { value: "mi", label: "Miles", selected: true },
    { value: "km", label: "Kilometres" },
  ]);
  const asc = makeNumber("Total ascent (climb)", "ht-asc", { step: "any", min: "0" });
  const aunit = makeSelect("Ascent unit", "ht-aunit", [
    { value: "ft", label: "Feet", selected: true },
    { value: "m", label: "Metres" },
  ]);
  const spd = makeNumber("Flat pace (per hour, blank = 3 mph or 5 km/h)", "ht-spd", { step: "any", min: "0" });
  const fac = makeNumber("Terrain / fatigue factor", "ht-fac", { step: "any", min: "0", value: "1" }); fac.input.value = "1";
  for (const f of [dist, dunit, asc, aunit, spd, fac]) inputRegion.appendChild(f.wrap);
  attachExampleButton(inputRegion, () => { dist.input.value = "6"; dunit.select.value = "mi"; asc.input.value = "2000"; aunit.select.value = "ft"; spd.input.value = "3"; fac.input.value = "1"; update(); });
  const oTotal = makeOutputLine(outputRegion, "Estimated time", "ht-out-total");
  const oBreak = makeOutputLine(outputRegion, "Breakdown", "ht-out-break");
  const oNote = makeOutputLine(outputRegion, "Notes", "ht-out-note");
  const update = debounce(() => {
    const r = computeHikingTime({ distance: Number(dist.input.value) || 0, distance_unit: dunit.select.value, ascent: Number(asc.input.value) || 0, ascent_unit: aunit.select.value, speed: Number(spd.input.value) || 0, factor: Number(fac.input.value) || 0 }); stepsFor(outputRegion, inputRegion, ["distance", "distance_unit", "ascent", "ascent_unit", "speed", "factor"], r);
    if (r.error) { oTotal.textContent = r.error; oBreak.textContent = "-"; oNote.textContent = ""; return; }
    oTotal.textContent = r.total_h + " h " + r.total_min + " min (" + fmt(r.total_hours, 2) + " hr)";
    oBreak.textContent = "flat " + fmt(r.base_hours, 2) + " hr + ascent " + fmt(r.ascent_hours, 2) + " hr" + (r.factor !== 1 ? " x " + fmt(r.factor, 2) + " factor" : "") + (r.defaulted_speed ? " (default pace " + (dunit.select.value === "mi" ? fmt(r.speed_kmh / 1.609344, 1) + " mph" : fmt(r.speed_kmh, 1) + " km/h") + ")" : "");
    oNote.textContent = r.notes.join(" ");
  }, DEBOUNCE_MS);
  for (const f of [dist.input, asc.input, spd.input, fac.input]) f.addEventListener("input", update);
  for (const f of [dunit.select, aunit.select]) f.addEventListener("change", update);
}
FIELD_RENDERERS["hiking-time"] = renderHikingTime;

// ===========================================================================
// spec-v1397, v1398, v1400, v1401: the field half of the 2026-08-26
// trade-expansion Group P band. See specs/scope-trade-expansion.md.
// (The surveying half -- resection, slope staking, grade rod -- lives in
// calc-survey.js. spec-v1399 was cut as a duplicate of the existing
// haversine tile, which already reports great-circle distance and bearing.)
// ===========================================================================

// ===================== spec-v1397: map scale distance and area =====================
// dims: in { representative_fraction: dimensionless, map_distance_in: L, map_area_sqin: L^2 } out: { ft_per_inch: L, ground_distance_ft: L, ground_area_acres: L^2, acres_per_sq_inch: L^2, ground_area_sqft: L^2, ground_distance_mi: L }
export function computeMapScaleConversion({ representative_fraction = 24000, map_distance_in = 0, map_area_sqin = 0 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(representative_fraction > 0)) return { error: "Representative fraction must be positive (24000 for a 1:24,000 map)." };
  if (!(map_distance_in >= 0)) return { error: "Measured map distance cannot be negative." };
  if (!(map_area_sqin >= 0)) return { error: "Measured map area cannot be negative." };
  if (!(map_distance_in > 0 || map_area_sqin > 0)) return { error: "Enter a measured distance, a measured area, or both." };
  // Scale enters AREA as its SQUARE: a map at four times the denominator covers
  // sixteen times the ground per square inch, not four.
  const ft_per_inch = representative_fraction / 12;
  const ground_distance_ft = map_distance_in * ft_per_inch;
  const ground_distance_mi = ground_distance_ft / 5280;
  const sqft_per_sq_inch = ft_per_inch * ft_per_inch;
  const acres_per_sq_inch = sqft_per_sq_inch / 43560;
  const ground_area_sqft = map_area_sqin * sqft_per_sq_inch;
  const ground_area_acres = map_area_sqin * acres_per_sq_inch;
  if (![ft_per_inch, ground_distance_ft, ground_distance_mi, acres_per_sq_inch, ground_area_acres].every(Number.isFinite)) return { error: "Map-scale math is not a finite value." };
  return {
    ft_per_inch,
    ground_distance_ft,
    ground_distance_mi,
    acres_per_sq_inch,
    ground_area_sqft,
    ground_area_acres,
    note: "Ground distance and ground area from something measured off a map at a stated scale. A representative fraction of 1:24,000 means one unit on the map is 24,000 of the same units on the ground, and because the fraction is unitless the conversion to feet per inch is just a division by twelve -- which is why the standard 7.5-minute quadrangle gives 2,000 ft per inch, and where the old rule about an inch being roughly a third of a mile comes from. Area is where it goes wrong. Scale enters area SQUARED, so a map at twice the scale denominator does not cover twice the ground per square inch, it covers four times. On a 1:24,000 quadrangle one square inch is 91.83 acres; on a 1:100,000 sheet the same square inch is 1,594 acres, seventeen times more, for a scale that is only about four times smaller. Anyone estimating a burn area, a search segment, or a parcel off a map without squaring the scale will be off by a large multiple, and the error is always in the direction of underestimating the bigger sheet. Measuring 3.5 in along a route on a quadrangle is 7,000 ft or 1.33 mi, and a 2.4 sq in polygon planimetered off the same sheet is 220 acres -- but 3,826 acres off the 1:100,000 sheet, from the same pencil marks. A measurement aid; the map's own scale bar, its datum, and a GIS measurement govern anything that matters.",
  };
}

export const mapScaleConversionExample = { inputs: { representative_fraction: 24000, map_distance_in: 3.5, map_area_sqin: 2.4 } };

FIELD_RENDERERS["map-scale-conversion"] = _r({
  citation: "Citation: representative fraction to ground units -- ft per map inch = RF / 12, with area scaling as the SQUARE of that -- by name; public map arithmetic. The 1:24,000 USGS 7.5-minute quadrangle at 2,000 ft per inch is named as the familiar case, not reproduced from any table. The map's own scale bar, its datum, and a GIS measurement govern anything that matters.",
  example: mapScaleConversionExample.inputs,
  fields: [
    { key: "representative_fraction", label: "Representative fraction denominator (24000 for 1:24,000)", kind: "number", default: 24000 , attrs: { min: "0" } },
    { key: "map_distance_in", label: "Measured map distance (in, 0 to skip)", kind: "number" , attrs: { min: "0" } },
    { key: "map_area_sqin", label: "Measured map area (sq in, 0 to skip)", kind: "number" , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "s", id: "mpsc-out-s", label: "Ground feet per map inch", value: (r) => fmt(r.ft_per_inch, 1) + " ft" },
    { key: "d", id: "mpsc-out-d", label: "Ground distance", value: (r) => fmt(r.ground_distance_ft, 1) + " ft (" + fmt(r.ground_distance_mi, 3) + " mi)" },
    { key: "a", id: "mpsc-out-a", label: "Ground area", value: (r) => fmt(r.ground_area_acres, 2) + " acres (" + fmt(r.ground_area_sqft, 0) + " sq ft)" },
    { key: "p", id: "mpsc-out-p", label: "Acres per square inch at this scale", value: (r) => fmt(r.acres_per_sq_inch, 2) + " acres" },
    { key: "n", id: "mpsc-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeMapScaleConversion,
 attrs: { min: "0" } });

// ===================== spec-v1398: slope and grade from contour lines =====================
// dims: in { contour_interval_ft: L, intervals_crossed: dimensionless, map_distance_in: L, representative_fraction: dimensionless } out: { rise_ft: L, run_ft: L, grade_pct: dimensionless, slope_angle_deg: dimensionless, slope_distance_ft: L, slope_distance_excess_pct: dimensionless, slope_ratio: dimensionless }
export function computeContourSlope({ contour_interval_ft = 0, intervals_crossed = 0, map_distance_in = 0, representative_fraction = 24000 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(contour_interval_ft > 0)) return { error: "Contour interval must be positive." };
  if (!(intervals_crossed > 0)) return { error: "Number of intervals crossed must be positive." };
  if (!(map_distance_in > 0)) return { error: "Measured map distance must be positive." };
  if (!(representative_fraction > 0)) return { error: "Representative fraction must be positive." };
  // Four readings because four trades ask for the same slope four different ways.
  const rise_ft = contour_interval_ft * intervals_crossed;
  const run_ft = map_distance_in * representative_fraction / 12;
  const grade_pct = rise_ft / run_ft * 100;
  const slope_angle_deg = Math.atan(rise_ft / run_ft) * 180 / Math.PI;
  const slope_ratio = run_ft / rise_ft;
  const slope_distance_ft = Math.hypot(run_ft, rise_ft);
  const slope_distance_excess_pct = (slope_distance_ft / run_ft - 1) * 100;
  if (![rise_ft, run_ft, grade_pct, slope_angle_deg, slope_ratio, slope_distance_ft].every(Number.isFinite)) return { error: "Contour-slope math is not a finite value." };
  return {
    rise_ft,
    run_ft,
    grade_pct,
    slope_angle_deg,
    slope_ratio,
    slope_distance_ft,
    slope_distance_excess_pct,
    note: "The slope of a route read straight off a contour map, reported four ways. Count the contour lines the route crosses and multiply by the interval for the rise; scale the measured map distance for the run; everything else is one arctangent. Four different trades ask for the answer in four different units -- a grading contractor wants percent, a hiker or an avalanche forecaster wants degrees, an earthwork crew wants the ratio, and anyone estimating time or rope wants the true slope distance rather than the map distance -- so all four are printed together. The relationship between percent and degrees is worth having in front of you because the two scales diverge sharply: 100% grade is 45 degrees, not 90, and the 30 degrees that matters most to an avalanche forecaster is a 58% grade. Reading one scale as if it were the other is a genuine safety error in steep terrain. Five 40 ft intervals over a map distance that scales to 1,300 ft is a 200 ft rise, a 15.4% grade, 8.75 degrees, 6.5 to 1, and a slope distance of 1,315 ft. Note how little the slope distance exceeds the map distance -- fifteen feet out of thirteen hundred, about 1% -- and that stays true up to surprisingly steep ground, since even a 30% grade is only 4.4% longer than the map. It is elevation gain, not path length, that makes steep ground slow. A map reading; the ground itself, the map's own contour accuracy, and the party's judgment govern.",
  };
}

export const contourSlopeExample = { inputs: { contour_interval_ft: 40, intervals_crossed: 5, map_distance_in: 0.65, representative_fraction: 24000 } };

FIELD_RENDERERS["contour-slope"] = _r({
  citation: "Citation: slope from contour count and map scale -- rise = interval x intervals crossed, run = map inches x RF / 12 -- reported as percent, degrees, ratio, and true slope distance, by name; public map arithmetic and trigonometry. The ground itself, the map's contour accuracy, and the party's judgment govern.",
  example: contourSlopeExample.inputs,
  fields: [
    { key: "contour_interval_ft", label: "Contour interval (ft)", kind: "number" , attrs: { min: "0" } },
    { key: "intervals_crossed", label: "Intervals crossed", kind: "number" , attrs: { min: "0" } },
    { key: "map_distance_in", label: "Measured map distance (in)", kind: "number" , attrs: { min: "0" } },
    { key: "representative_fraction", label: "Representative fraction denominator", kind: "number", whenBlank: 24000 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "r", id: "cnsl-out-r", label: "Rise and run", value: (r) => fmt(r.rise_ft, 1) + " ft over " + fmt(r.run_ft, 1) + " ft" },
    { key: "g", id: "cnsl-out-g", label: "Grade", value: (r) => fmt(r.grade_pct, 2) + " %" },
    { key: "a", id: "cnsl-out-a", label: "Slope angle", value: (r) => fmt(r.slope_angle_deg, 2) + " deg" },
    { key: "t", id: "cnsl-out-t", label: "Slope ratio", value: (r) => fmt(r.slope_ratio, 2) + " : 1" },
    { key: "d", id: "cnsl-out-d", label: "True slope distance", value: (r) => fmt(r.slope_distance_ft, 1) + " ft, " + fmt(r.slope_distance_excess_pct, 2) + " % longer than the map distance" },
    { key: "n", id: "cnsl-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeContourSlope,
 attrs: { min: "0" } });

// ===================== spec-v1400: helicopter landing zone sizing =====================
// dims: in { rotor_diameter_ft: L, size_factor: dimensionless, measured_clear_ft: L, ground_slope_deg: dimensionless, slope_limit_deg: dimensionless, obstacle_height_ft: L, approach_ratio: dimensionless } out: { required_side_ft: L, slope_limit_pct: dimensionless, approach_length_ft: L, total_clear_ft: L, ground_slope_pct: dimensionless }
export function computeHelicopterLzSizing({ rotor_diameter_ft = 0, size_factor = 2, measured_clear_ft = 0, ground_slope_deg = 0, slope_limit_deg = 8, obstacle_height_ft = 0, approach_ratio = 10 } = {}) {
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(rotor_diameter_ft > 0)) return { error: "Rotor diameter must be positive." };
  if (!(size_factor > 0)) return { error: "Size factor must be positive." };
  if (!(measured_clear_ft > 0)) return { error: "Measured clear area must be positive." };
  if (!(ground_slope_deg >= 0)) return { error: "Ground slope cannot be negative." };
  if (!(slope_limit_deg > 0 && slope_limit_deg < 90)) return { error: "Aircraft slope limit must be above 0 and below 90 degrees." };
  if (!(obstacle_height_ft >= 0)) return { error: "Obstacle height cannot be negative." };
  if (!(approach_ratio > 0)) return { error: "Approach ratio must be positive." };
  // Three checks, and a clearing has to pass ALL of them. The approach one is the check a
  // ground team miscalculates: a tree line does not cost its own height, it costs the ratio.
  const required_side_ft = size_factor * rotor_diameter_ft;
  const area_ok = measured_clear_ft >= required_side_ft - 1e-9 * Math.abs(required_side_ft);
  const slope_limit_pct = Math.tan(slope_limit_deg * Math.PI / 180) * 100;
  const ground_slope_pct = Math.tan(ground_slope_deg * Math.PI / 180) * 100;
  const slope_ok = ground_slope_deg <= slope_limit_deg + 1e-9 * Math.abs(slope_limit_deg);
  const approach_length_ft = obstacle_height_ft * approach_ratio;
  const total_clear_ft = required_side_ft + 2 * approach_length_ft;
  const failures = [];
  // Until 2026-10-14 a sub-foot shortfall printed as "0 ft short of the required 120 ft side".
  const short_ft = required_side_ft - measured_clear_ft;
  const short_dp = short_ft >= 1 ? 0 : short_ft >= 0.1 ? 1 : 3;
  if (!area_ok) failures.push("area (" + fmt(short_ft, short_dp) + " ft short of the required " + fmt(required_side_ft, short_dp) + " ft side)");
  if (!slope_ok) failures.push("slope (" + fmt(ground_slope_deg, 1) + " deg against " + aFig(fmt(slope_limit_deg, 1)) + " deg limit)");
  const verdict = failures.length === 0
    ? "PASSES on area and slope; it still needs " + fmt(approach_length_ft, 0) + " ft of unobstructed approach beyond the tallest obstacle, and a second obstacle inside that distance fails the site from the air"
    : "FAILS on " + failures.join(" and ");
  if (![required_side_ft, slope_limit_pct, approach_length_ft, total_clear_ft].every(Number.isFinite)) return { error: "Landing-zone math is not a finite value." };
  return {
    required_side_ft,
    area_ok,
    slope_limit_pct,
    ground_slope_pct,
    slope_ok,
    approach_length_ft,
    total_clear_ft,
    verdict,
    note: "Whether a clearing will take a helicopter, from the three checks it has to pass together. The size check is a clear square keyed to rotor diameter -- roughly twice the rotor for a routine daytime landing, and larger at night, in dust or snow, or with a sling load. The slope check is the aircraft's own published limit, usually somewhere under ten degrees and often less across the roll axis than the pitch axis, and it is what disqualifies most hillside clearings. The approach check is the one a ground team miscalculates. The aircraft does not want to descend vertically into a hole; it wants a shallow approach and departure into the wind, commonly eight to one (FAA AC 150/5390-2D, 8:1 out to 4,000 ft) or shallower on an improvised site, and that path has to clear every obstacle. A 40 ft tree line on the approach end does not cost forty feet of clearing, it costs four hundred feet of clear approach beyond it, and doubling the tree height doubles that requirement -- the approach is linear in obstacle height and unforgiving. That is why a clearing that measures fine on the ground is refused from the air: a 50 ft rotor aircraft needs a 100 ft square and can accept six degrees of slope against an eight degree limit, and still fails if a second tree line stands 300 ft out. A screening aid, never a clearance: the aircrew, the aircraft's published limits, and the pilot in command decide whether a site is usable.",
  };
}

export const helicopterLzSizingExample = { inputs: { rotor_diameter_ft: 50, size_factor: 2, measured_clear_ft: 120, ground_slope_deg: 6, slope_limit_deg: 8, obstacle_height_ft: 40, approach_ratio: 10 } };

FIELD_RENDERERS["helicopter-lz-sizing"] = _r({
  citation: "Citation: helicopter landing zone screening on three checks -- a clear square keyed to rotor diameter, the aircraft's published slope limit, and an approach path at the stated ratio clearing the tallest obstacle -- by name; the size factor, slope limit, and approach ratio are entered rather than bundled because they belong to the aircraft and the conditions. A screening aid, never a clearance: the aircrew and the pilot in command decide.",
  example: helicopterLzSizingExample.inputs,
  fields: [
    { key: "rotor_diameter_ft", label: "Rotor diameter (ft)", kind: "number" , attrs: { min: "0" } },
    { key: "size_factor", label: "Size factor (2 for routine daytime)", kind: "number", default: 2 , attrs: { min: "0" } },
    { key: "measured_clear_ft", label: "Measured clear area, side (ft)", kind: "number" , attrs: { min: "0" } },
    { key: "ground_slope_deg", label: "Ground slope (deg)", kind: "number" },
    { key: "slope_limit_deg", label: "Aircraft slope limit (deg)", kind: "number", whenBlank: 8 },
    { key: "obstacle_height_ft", label: "Tallest obstacle on the approach (ft)", kind: "number" , attrs: { min: "0" } },
    { key: "approach_ratio", label: "Approach ratio (10 for 10:1)", kind: "number", default: 10 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "a", id: "hlz-out-a", label: "Required clear area", value: (r) => fmt(r.required_side_ft, 0) + " x " + fmt(r.required_side_ft, 0) + " ft -- " + (r.area_ok ? "measured area clears it" : "measured area is short") },
    { key: "s", id: "hlz-out-s", label: "Slope limit", value: (r) => fmt(r.slope_limit_pct, 1) + " % grade, and the ground reads " + fmt(r.ground_slope_pct, 1) + " % -- " + (r.slope_ok ? "inside the limit" : "OVER the limit") },
    { key: "p", id: "hlz-out-p", label: "Approach required beyond the obstacle", value: (r) => fmt(r.approach_length_ft, 0) + " ft" },
    { key: "t", id: "hlz-out-t", label: "Total clear distance end to end", value: (r) => fmt(r.total_clear_ft, 0) + " ft" },
    { key: "v", id: "hlz-out-v", label: "Screening result", value: (r) => r.verdict },
    { key: "n", id: "hlz-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeHelicopterLzSizing,
 attrs: { min: "0" } });

// ===================== spec-v1401: litter carry team size and rotation =====================
// dims: in { distance_mi: L, pace_mph: L T^-1, carriers_per_litter: dimensionless, duty_fraction: dimensionless, rotation_interval_min: T, support_personnel: dimensionless } out: { carry_time_hr: T, teams_needed: dimensionless, total_personnel: dimensionless, person_hours: T, carriers_needed: dimensionless, carry_time_min: T, rotations: dimensionless }
export function computeLitterCarryTeam({ distance_mi = 0, pace_mph = 1.0, carriers_per_litter = 6, duty_fraction = 0.5, rotation_interval_min = 10, support_personnel = 2 } = {}) {
  // null is a blank box: the default applies, as on the page (2026-12-12).
  if (support_personnel == null) support_personnel = 2;
  const _g = _finiteGuard(arguments[0]); if (_g) return _g;
  if (!(distance_mi > 0)) return { error: "Carry distance must be positive." };
  if (!(pace_mph > 0)) return { error: "Sustained pace must be positive." };
  if (!(carriers_per_litter >= 1)) return { error: "Carriers per litter must be at least 1." };
  // 1.2 carriers per litter printed "4.4 people" until 2026-11-15.
  if (!Number.isInteger(carriers_per_litter)) return { error: "Carriers per litter must be a whole number of people." };
  if (!(duty_fraction > 0 && duty_fraction <= 1)) return { error: "Duty fraction per team must be above 0 and at most 1." };
  if (!(rotation_interval_min > 0)) return { error: "Rotation interval must be positive." };
  if (!(support_personnel >= 0)) return { error: "Support personnel cannot be negative." };
  // The pace is a SUSTAINED pace that already assumes rotation, so the staffing has to
  // provide it. It is by far the most sensitive input and the one guessed optimistically.
  const carry_time_hr = distance_mi / pace_mph;
  const carry_time_min = carry_time_hr * 60;
  const teams_needed = Math.ceil(1 / duty_fraction - 1e-9);
  const carriers_needed = carriers_per_litter * teams_needed;
  const total_personnel = carriers_needed + support_personnel;
  const person_hours = total_personnel * carry_time_hr;
  const rotations = carry_time_min / rotation_interval_min;
  if (![carry_time_hr, teams_needed, carriers_needed, total_personnel, person_hours, rotations].every(Number.isFinite)) return { error: "Litter-carry math is not a finite value." };
  return {
    carry_time_hr,
    carry_time_min,
    teams_needed,
    carriers_needed,
    total_personnel,
    person_hours,
    rotations,
    note: "What a litter carry-out actually costs in people and hours. A litter takes six carriers on anything but easy ground, and six carriers cannot carry for an hour. The pace used in planning -- often under one mile per hour on moderate terrain, and far less on steep or brushy ground -- is a SUSTAINED pace that already assumes rotation, so the staffing has to provide the rotation that pace assumes. Two teams alternating gives each team a fifty percent duty fraction, which is roughly what a long carry-out requires, and a very steep or very long carry may take three. The person-hour total is the output that drives the radio call. A carry that sounds like an hour and a half back to the trailhead is, once the arithmetic is done, twenty or more person-hours -- most of a mutual-aid team -- and knowing that at the start rather than at the halfway point is the difference between a controlled extraction and a stalled one. A 1.5 mile carry at a sustained 1.0 mph with six carriers per litter, two teams alternating and rotating every ten minutes, plus a medical attendant and a navigator, is ninety minutes, fourteen people, twenty-one person-hours, and nine rotations. Steepen the ground so the sustained pace falls to half a mile an hour and the time doubles, the person-hours double, and a third team is probably needed. The pace is by far the most sensitive number here and it is the one that gets guessed optimistically. A planning aid; the incident commander, the team's own condition, and the terrain govern.",
  };
}

export const litterCarryTeamExample = { inputs: { distance_mi: 1.5, pace_mph: 1.0, carriers_per_litter: 6, duty_fraction: 0.5, rotation_interval_min: 10, support_personnel: 2 } };

FIELD_RENDERERS["litter-carry-team"] = _r({
  citation: "Citation: litter carry staffing from a sustained pace that already assumes rotation, with the team count as the reciprocal of the duty fraction, by name; standard search-and-rescue planning practice. The pace, duty fraction, and rotation interval are entered rather than bundled. A planning aid; the incident commander, the team's condition, and the terrain govern.",
  example: litterCarryTeamExample.inputs,
  fields: [
    { key: "distance_mi", label: "Carry distance (mi)", kind: "number" , attrs: { min: "0" } },
    { key: "pace_mph", label: "Sustained pace (mph)", kind: "number", whenBlank: 1 , attrs: { min: "0" } },
    { key: "carriers_per_litter", label: "Carriers per litter", kind: "number", whenBlank: 6 , attrs: { min: "0" } },
    { key: "duty_fraction", label: "Duty fraction per team (0.5 = half the time carrying)", kind: "number", default: 0.5 , attrs: { min: "0" } },
    { key: "rotation_interval_min", label: "Rotation interval (min)", kind: "number", whenBlank: 10 , attrs: { min: "0" } },
    { key: "support_personnel", label: "Attendants and support personnel", kind: "number", whenBlank: 2 , attrs: { min: "0" } },
  ],
  outputs: [
    { key: "t", id: "ltcy-out-t", label: "Carry time", value: (r) => fmt(r.carry_time_hr, 2) + " hr (" + fmt(r.carry_time_min, 0) + " min)" },
    { key: "m", id: "ltcy-out-m", label: "Teams in rotation", value: (r) => String(r.teams_needed) + " " + (String(r.teams_needed) === "1" ? "team" : "teams") + ", " + String(r.carriers_needed) + " " + (String(r.carriers_needed) === "1" ? "carrier" : "carriers") },
    { key: "p", id: "ltcy-out-p", label: "Total personnel", value: (r) => String(r.total_personnel) + " people" },
    { key: "h", id: "ltcy-out-h", label: "Person-hours", value: (r) => fmt(r.person_hours, 1) },
    { key: "r", id: "ltcy-out-r", label: "Rotations during the carry", value: (r) => fmt(r.rotations, 1) },
    { key: "n", id: "ltcy-out-n", label: "Note", value: (r) => r.note },
  ],
  compute: computeLitterCarryTeam,
 attrs: { min: "0" } });
