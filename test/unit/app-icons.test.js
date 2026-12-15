// The PNG app icons are generated from the favicon gear by
// scripts/build-icons.mjs and committed. This holds the committed bytes to the
// generator and every manifest icon to a real file of the size it declares.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

test("committed PNG icons match scripts/build-icons.mjs", () => {
  const r = spawnSync(process.execPath, ["scripts/build-icons.mjs", "--check"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});

test("every site.webmanifest icon exists at its declared size", () => {
  const manifest = JSON.parse(readFileSync(ROOT + "site.webmanifest", "utf8"));
  const pngs = manifest.icons.filter((i) => i.type === "image/png");
  assert.ok(pngs.some((i) => i.sizes === "192x192"), "a 192 px icon");
  assert.ok(pngs.some((i) => i.sizes === "512x512"), "a 512 px icon");
  assert.ok(pngs.some((i) => i.purpose === "maskable"), "a maskable icon");
  for (const icon of manifest.icons) {
    const path = ROOT + icon.src.replace(/^\//, "");
    assert.ok(existsSync(path), icon.src);
    if (icon.type !== "image/png") continue;
    const buf = readFileSync(path);
    const [w, h] = [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    assert.equal(w + "x" + h, icon.sizes, icon.src);
  }
});

test("index.html points iOS at the PNG apple-touch-icon, not the SVG", () => {
  const html = readFileSync(ROOT + "index.html", "utf8");
  assert.match(html, /<link rel="apple-touch-icon" href="apple-touch-icon\.png">/);
});
