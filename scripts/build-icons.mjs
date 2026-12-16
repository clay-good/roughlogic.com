#!/usr/bin/env node
// Renders the PNG app icons from the gear in favicon.svg, with no dependencies.
//
// site.webmanifest listed only favicon.svg, and iOS ignores an SVG
// apple-touch-icon, so "Add to Home Screen" showed a screenshot and install
// prompts had no raster icon. The gear is plain geometry (a ring of radius 11
// to 22 plus 18 teeth, each a 5x6 rect at radius 24-30, every 20 degrees), so
// it is drawn here analytically, 4x4 supersampled, and written as an RGB PNG
// with node:zlib. Rerun after editing the gear and commit the PNGs. --check
// compares the DECODED pixels (IHDR + inflated IDAT), not the file bytes:
// zlib builds differ across Node versions (CI runs 20), so the same pixels
// deflate to different bytes and a byte compare failed only on CI.
//
// The tile is the site's dark background with a white gear. The gear spans 76%
// of the tile, inside the maskable safe zone (a circle of 80% diameter), so the
// 512 px icon serves as both the "any" and the "maskable" icon.
//
// Usage: node scripts/build-icons.mjs          (write the PNGs to the repo root)
//        node scripts/build-icons.mjs --check  (fail if a committed PNG differs)

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ICONS = [
  { file: "apple-touch-icon.png", size: 180 },
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
];
const BG = [0x0a, 0x0a, 0x0a];
const FG = [0xff, 0xff, 0xff];
const GEAR_SPAN = 0.76; // gear diameter as a fraction of the tile
const GEAR_RADIUS = Math.hypot(2.5, 30); // outermost tooth corner, gear units
const TEETH = Array.from({ length: 18 }, (_, i) => {
  const a = (i * 20 * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)];
});

// Is the point (x, y), in gear units about the center, inside the gear?
function inGear(x, y) {
  const r2 = x * x + y * y;
  if (r2 <= 11 * 11) return false; // the hole
  if (r2 <= 22 * 22) return true; // the body
  for (const [c, s] of TEETH) {
    // Rotate back into the unrotated tooth's frame: x in [-2.5, 2.5], y in [-30, -24].
    const tx = x * c + y * s;
    const ty = -x * s + y * c;
    if (tx >= -2.5 && tx <= 2.5 && ty >= -30 && ty <= -24) return true;
  }
  return false;
}

function render(size) {
  const scale = (GEAR_SPAN * size) / (2 * GEAR_RADIUS); // px per gear unit
  const SS = 4;
  const row = 1 + size * 3;
  const raw = Buffer.alloc(row * size);
  for (let py = 0; py < size; py++) {
    raw[py * row] = 0; // filter: none
    for (let px = 0; px < size; px++) {
      let hit = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS - size / 2) / scale;
          const y = (py + (sy + 0.5) / SS - size / 2) / scale;
          if (inGear(x, y)) hit++;
        }
      }
      const t = hit / (SS * SS);
      for (let ch = 0; ch < 3; ch++) {
        raw[py * row + 1 + px * 3 + ch] = Math.round(BG[ch] + (FG[ch] - BG[ch]) * t);
      }
    }
  }
  return png(size, raw);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, raw) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// The header and the decoded scanlines: what a viewer actually draws.
function pixels(buf) {
  const idat = [];
  let ihdr = null;
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    const type = buf.toString("ascii", at + 4, at + 8);
    const data = buf.subarray(at + 8, at + 8 + len);
    if (type === "IHDR") ihdr = data;
    if (type === "IDAT") idat.push(data);
    at += 12 + len;
  }
  return Buffer.concat([ihdr, inflateSync(Buffer.concat(idat))]);
}

const check = process.argv.includes("--check");
const stale = [];
for (const { file, size } of ICONS) {
  const out = render(size);
  const path = resolve(ROOT, file);
  if (check) {
    if (!existsSync(path) || !pixels(readFileSync(path)).equals(pixels(out))) stale.push(file);
  } else {
    writeFileSync(path, out);
  }
}
if (stale.length) {
  console.error("build-icons: stale or missing " + stale.join(", ") + ". Run: node scripts/build-icons.mjs");
  process.exit(1);
}
console.log("build-icons " + (check ? "OK: " : "wrote ") + ICONS.map((i) => i.file).join(", "));
