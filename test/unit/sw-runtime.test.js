// The service worker, RUN rather than read.
//
// sw-freshness.test.js pins sw.js by source regex, and the browser half
// (test/integration/service-worker.test.js, offline.test.js) runs only in the
// Playwright lane. Neither runs the worker's own branches on every push: a
// regex holds while the code beside it routes /api/ into the offline cache,
// precaches into the wrong cache, or sends an offline deep link to a page
// whose relative assets 504. This loads the real sw.js into a VM context with
// in-memory caches and drives install, activate and fetch the way a browser
// would, so each routing decision is asserted by its outcome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../../sw.js", import.meta.url), "utf8");
const ORIGIN = "https://roughlogic.test";

// One cache: a Map keyed by absolute URL, as the Cache API keys by request URL.
// match() hands back a copy each time, as the real Cache API does.
class FakeCache {
  constructor(world) { this.world = world; this.entries = new Map(); }
  key(r) { return new URL(typeof r === "string" ? r : r.url, ORIGIN + "/").href; }
  async add(req) {
    const res = await this.world.fetch(req);
    if (!res.ok) throw new TypeError("add failed: " + this.key(req));
    this.entries.set(this.key(req), res);
  }
  async put(req, res) { this.entries.set(this.key(req), res); }
  async match(req) { const r = this.entries.get(this.key(req)); return r && r.clone(); }
}

// Loads sw.js fresh, with `net` deciding what the network answers for a URL
// (return a Response, or throw to model being offline).
function loadWorker({ net = () => new Response("net", { status: 200 }), scope = ORIGIN + "/" } = {}) {
  const listeners = {};
  const stores = new Map();
  const world = {
    fetched: [],
    skipped: 0,
    claimed: 0,
    async fetch(req) {
      const url = new URL(typeof req === "string" ? req : req.url, ORIGIN + "/").href;
      world.fetched.push({ url, cache: req && req.cache });
      return net(url);
    },
  };
  const caches = {
    async open(name) { if (!stores.has(name)) stores.set(name, new FakeCache(world)); return stores.get(name); },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
  };
  const self = {
    location: new URL(scope),
    registration: { scope },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: async () => { world.skipped++; },
    clients: { claim: async () => { world.claimed++; } },
  };
  // Request resolves against the worker's own location, as in a browser.
  class SwRequest extends Request {
    constructor(input, init) { super(new URL(String(input), scope).href, init); }
  }
  const ctx = vm.createContext({ self, caches, fetch: (r) => world.fetch(r), Request: SwRequest, Response, URL, Promise });
  vm.runInContext(SOURCE, ctx);
  const consts = vm.runInContext("({ SHELL_CACHE, DATA_CACHE, SHELL_ASSETS, DATA_MANIFESTS })", ctx);
  return { listeners, stores, world, ...consts };
}

async function lifecycle(sw, type) {
  let done;
  sw.listeners[type]({ waitUntil: (p) => { done = p; } });
  await done;
}

// Dispatches a fetch event. Returns { handled: false } when the worker lets the
// browser take the request, else the response it answered with.
async function dispatch(sw, url, { method = "GET", mode = "cors" } = {}) {
  let answered = null;
  const request = { url: new URL(url, ORIGIN + "/").href, method, mode };
  sw.listeners.fetch({ request, respondWith: (p) => { answered = p; } });
  if (!answered) return { handled: false };
  return { handled: true, response: await answered };
}

test("install precaches every shell asset and data manifest, revalidating past the HTTP cache", async () => {
  const sw = loadWorker();
  await lifecycle(sw, "install");
  const shell = sw.stores.get(sw.SHELL_CACHE);
  const data = sw.stores.get(sw.DATA_CACHE);
  assert.ok(shell && data, "both build-keyed caches are opened");
  for (const a of sw.SHELL_ASSETS) assert.ok(await shell.match(a), "shell asset not precached: " + a);
  for (const a of sw.DATA_MANIFESTS) assert.ok(await data.match(a), "data manifest not precached: " + a);
  assert.equal(shell.entries.size, new Set(sw.SHELL_ASSETS.map((a) => shell.key(a))).size, "nothing extra lands in the shell cache");
  assert.ok(sw.world.fetched.every((f) => f.cache === "reload"), "every precache fetch bypasses the HTTP cache");
  assert.equal(sw.world.skipped, 1, "a complete install takes over without waiting");
});

test("install fails, and does not skip waiting, when one shell asset is missing", async () => {
  const sw = loadWorker({ net: (url) => new Response("", { status: url.endsWith("/app.js") ? 404 : 200 }) });
  await assert.rejects(lifecycle(sw, "install"), /app\.js/);
  assert.equal(sw.world.skipped, 0, "a partial snapshot must never become the active worker");
});

test("activate deletes a previous build's caches, keeps this build's, and claims clients", async () => {
  const sw = loadWorker();
  await lifecycle(sw, "install");
  sw.stores.set("roughlogic-shell-OLD", new FakeCache(sw.world));
  sw.stores.set("roughlogic-data-OLD", new FakeCache(sw.world));
  await lifecycle(sw, "activate");
  assert.deepEqual([...sw.stores.keys()].sort(), [sw.DATA_CACHE, sw.SHELL_CACHE].sort());
  assert.equal(sw.world.claimed, 1);
});

test("fetch leaves non-GET, cross-origin and /api/ requests to the network", async () => {
  const sw = loadWorker();
  assert.equal((await dispatch(sw, "/index.html", { method: "POST" })).handled, false, "non-GET");
  assert.equal((await dispatch(sw, "https://challenges.cloudflare.com/turnstile/v0/api.js")).handled, false, "cross-origin");
  // The report kill-switch must stay live: an /api/ answer is never cached.
  assert.equal((await dispatch(sw, "/api/report-config")).handled, false, "/api/");
  assert.equal(sw.stores.size, 0, "none of these opened a cache");
});

test("fetch serves a precached shell asset from cache without touching the network", async () => {
  const sw = loadWorker();
  await lifecycle(sw, "install");
  const before = sw.world.fetched.length;
  const { handled, response } = await dispatch(sw, "/app.js");
  assert.ok(handled);
  assert.ok(response && response.ok);
  assert.equal(sw.world.fetched.length, before, "a cache hit makes no network request");
});

test("a data shard is fetched, kept in the DATA cache, then served offline", async () => {
  let online = true;
  const sw = loadWorker({ net: () => { if (!online) throw new TypeError("offline"); return new Response("{\"x\":1}", { status: 200 }); } });
  const url = "/data/fields/a.json?v=2";
  const first = await dispatch(sw, url);
  assert.equal(await first.response.text(), "{\"x\":1}");
  assert.ok(await sw.stores.get(sw.DATA_CACHE).match(ORIGIN + url), "the shard is kept in the data cache");
  assert.equal(sw.stores.get(sw.SHELL_CACHE), undefined, "and not in the shell cache");
  online = false;
  const again = await dispatch(sw, url);
  assert.equal(await again.response.text(), "{\"x\":1}", "offline, the cached copy answers");
});

test("a failed network response is passed through but never cached", async () => {
  const sw = loadWorker({ net: () => new Response("gone", { status: 404 }) });
  const { response } = await dispatch(sw, "/data/fields/zz.json");
  assert.equal(response.status, 404);
  assert.equal(await sw.stores.get(sw.DATA_CACHE).match(ORIGIN + "/data/fields/zz.json"), undefined);
});

test("offline, a bookmarked static tile page redirects to the SPA root with the tile as the hash", async () => {
  const sw = loadWorker();
  await lifecycle(sw, "install");
  const offline = loadWorker({ net: () => { throw new TypeError("offline"); } });
  offline.stores.set(offline.SHELL_CACHE, sw.stores.get(sw.SHELL_CACHE));
  for (const path of ["/tools/ohms-law/", "/tools/ohms-law"]) {
    const { response } = await dispatch(offline, path, { mode: "navigate" });
    assert.equal(response.status, 302, path);
    assert.equal(response.headers.get("location"), ORIGIN + "/#ohms-law", path);
  }
  // Any other uncached page goes to the root with no hash rather than a broken copy.
  const other = await dispatch(offline, "/about/", { mode: "navigate" });
  assert.equal(other.response.status, 302);
  assert.equal(other.response.headers.get("location"), ORIGIN + "/");
});

test("offline, the root navigation is answered by the cached index.html (never a redirect loop)", async () => {
  const offline = loadWorker({ net: () => { throw new TypeError("offline"); } });
  // Only index.html is cached, so "/" misses and exercises the fallback.
  const shell = new FakeCache(offline.world);
  await shell.put("./index.html", new Response("<!doctype html>shell"));
  offline.stores.set(offline.SHELL_CACHE, shell);
  const { response } = await dispatch(offline, "/", { mode: "navigate" });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "<!doctype html>shell");
});

test("offline, a non-navigation miss is a 504, not the shell document", async () => {
  const offline = loadWorker({ net: () => { throw new TypeError("offline"); } });
  const { response } = await dispatch(offline, "/calc-unknown.js");
  assert.equal(response.status, 504);
});

test("under a sub-path scope the offline redirect stays inside the scope", async () => {
  const scope = ORIGIN + "/app/";
  const offline = loadWorker({ net: () => { throw new TypeError("offline"); }, scope });
  const { response } = await dispatch(offline, "/app/tools/ohms-law/", { mode: "navigate" });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), ORIGIN + "/app/#ohms-law");
});

// Cloudflare 308s /index.html to /, so the precached ./index.html is a
// redirected response. Handed to a navigation (redirect mode "manual") as is,
// the browser turns it into a network error page.
test("a precached redirected response is served without its redirected flag", async () => {
  const redirectedShell = () => {
    const r = new Response("<!doctype html>shell", { status: 200, headers: { "Content-Type": "text/html" } });
    Object.defineProperty(r, "redirected", { value: true });
    return r;
  };
  for (const online of [true, false]) {
    const sw = loadWorker({ net: () => { if (!online) throw new TypeError("offline"); return new Response("net"); } });
    const shell = new FakeCache(sw.world);
    shell.entries.set(shell.key("./index.html"), { clone: redirectedShell });
    sw.stores.set(sw.SHELL_CACHE, shell);
    // Online: the cache hit for /index.html. Offline: the root fallback.
    const path = online ? "/index.html" : "/";
    const { response } = await dispatch(sw, path, { mode: "navigate" });
    assert.equal(response.redirected, false, path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("content-type"), "text/html", path);
    assert.equal(await response.text(), "<!doctype html>shell", path);
  }
});
