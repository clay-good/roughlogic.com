// v10 Phase D runtime helpers (spec-v10.md §6).
//
// Pure-functional resolvers over the data/search/aliases.json shard.
// The resolvers are deliberately allocation-light and DOM-free so they
// can be unit-tested under node:test and so the same code runs in any
// future Web Worker.
//
// Functions:
//   resolveQuery(query, aliases, toolIds)
//     -> { match: tileId, alias?: term, kind?: 'industry' | 'redirect'
//          | 'adjacent' } | null
//     Resolves a free-text query against the alias table. Exact tile-id
//     match wins over any alias. Match is case-insensitive and trims
//     leading / trailing whitespace. Returns null on no match.
//
//   matchAliasPrefix(prefix, aliases, limit)
//     -> [{ term, target, kind }, ...]
//     Returns alias rows whose `term` starts with the given prefix
//     (case-insensitive). Used by the home-view search index for
//     autocomplete suggestions; capped at `limit` (default 8).
//
// All inputs are validated; bad input returns the appropriate empty
// value rather than throwing.
//
// spec-v589 adds the deterministic natural-language ranking layer:
//
//   normalizeQuery(query) -> { tokens, raw }
//     Lowercase, strip punctuation, split, map unit spellings through
//     TOKEN_SYNONYMS, drop STOPWORDS. An empty `tokens` array tells the
//     caller to fall back to plain substring matching on `raw`.
//
//   rankTools(tokens, tools, aliases, { limit }) -> [{ tool, score, viaTypo }]
//     Deterministic per-token field-weighted ranking over each tool's
//     name / alias terms / trades / desc, with prefix stemming, a
//     plural-strip fallback, and a bounded edit-distance-1 typo
//     fallback. Same input, same order, on every device, offline.
//
//   editDistance1(a, b) -> boolean
//     Damerau-Levenshtein distance <= 1 (transposition included).
//
// spec-v591 adds the quantity slot parser feeding prefilled deep links:
//
//   extractQuantities(query) -> [{ value, unit }]
//     Deterministic number+unit extraction ("120v", "150 ft", "3/4 in",
//     "1,200"). `value` is a canonical decimal string; `unit` is the
//     lowercase unit token or null. Unitless numbers never map.
//
//   mapSlots(quantities, slotRow) -> { param: value, ... } | null
//     Fills a tile's hash-state params from a data/search/slots.json row.
//     A quantity maps only when exactly one yet-unfilled slot accepts its
//     unit token; any ambiguity drops that quantity.

import { canonicalUnit } from "./field-units.js";

export function resolveQuery(query, aliases, toolIds) {
  if (typeof query !== "string") return null;
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const ids = toIdSet(toolIds);
  // Exact tile-id match (no alias indirection): the user typed the id.
  if (ids.has(q)) return { match: q };
  if (!Array.isArray(aliases)) return null;
  for (const row of aliases) {
    if (!row || typeof row !== "object") continue;
    if (typeof row.term !== "string" || typeof row.target !== "string") continue;
    // Length first: the browser's ranked path calls this on every keystroke,
    // and toLowerCase() allocates. This drops all but a handful of the 22,500
    // rows before allocating anything.
    if (row.term.length !== q.length) continue;
    if (row.term.toLowerCase() !== q) continue;
    if (ids.size > 0 && !ids.has(row.target)) continue;
    return { match: row.target, alias: row.term, kind: row.kind || "redirect" };
  }
  return null;
}

export function matchAliasPrefix(prefix, aliases, limit) {
  if (typeof prefix !== "string") return [];
  const p = prefix.trim().toLowerCase();
  if (!p) return [];
  if (!Array.isArray(aliases)) return [];
  const cap = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 8;
  const out = [];
  for (const row of aliases) {
    if (!row || typeof row !== "object") continue;
    if (typeof row.term !== "string" || typeof row.target !== "string") continue;
    if (!row.term.toLowerCase().startsWith(p)) continue;
    out.push({ term: row.term, target: row.target, kind: row.kind || "redirect" });
    if (out.length >= cap) break;
  }
  return out;
}

function toIdSet(toolIds) {
  if (toolIds instanceof Set) return toolIds;
  if (Array.isArray(toolIds)) return new Set(toolIds);
  return new Set();
}

// Promote an exact ADDRESS -- a tile's own id, or a phrase a maintainer curated
// against it -- to the front of a ranked list, leaving the rest in order behind
// it. `resolveQuery` always read one, but was reached only from
// `fallbackSearch`, so the ranked path never consulted the curation: 3 of
// 22,534 curated terms put their target nowhere in the browser's dropdown and
// 58 more not first ("wire size" returned a machinist's thread-measuring wire).
// Addition, not replacement. A curated term that is also another tile's exact
// name goes to the curation, the call the agent door already made. Detail in
// docs/architecture.md; mcp/catalog.mjs resolves the same two addresses.
export function promoteExactMatch(query, ranked, tools, aliases, opts) {
  const rows = Array.isArray(ranked) ? ranked : [];
  const list = Array.isArray(tools) ? tools : [];
  const cap = Number.isFinite(opts && opts.limit) ? Math.floor(opts.limit) : rows.length || 12;
  const exact = resolveQuery(query, aliases, (opts && opts.ids) || list.map((t) => t.id));
  if (!exact) return rows;
  if (rows.length && rows[0].tool && rows[0].tool.id === exact.match) return rows;
  const at = rows.findIndex((r) => r && r.tool && r.tool.id === exact.match);
  if (at >= 0) return [rows[at], ...rows.slice(0, at), ...rows.slice(at + 1)];
  const tool = list.find((t) => t && t.id === exact.match);
  // No typo metadata: an exact address is not a correction, and the
  // did-you-mean row reads row 0.
  return tool ? [{ tool, score: Infinity }, ...rows].slice(0, cap) : rows;
}

// The one fallback both doors use when the ranker declines to answer.
// rankTools returns nothing for an all-digit-led query -- values carry no
// coverage -- so every code section and trade spec ("240.21", "12/2") lands
// here. Each door used to write its own pass and they disagreed on the first
// result for 287 of the 500 such queries the alias file implies. Order below
// is the catalog's hierarchy: curated, then named, then merely mentioned.
export function fallbackSearch(query, tools, aliases, limit) {
  const q = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (!q) return [];
  const list = Array.isArray(tools) ? tools : [];
  const rows = Array.isArray(aliases) ? aliases : [];
  const cap = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 12;
  const byId = new Map(list.map((t) => [t.id, t]));
  const seen = new Set();
  const out = [];
  const add = (t) => { if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); } };

  // 1. A human said this query means this tile: exact id, or exact alias.
  const exact = resolveQuery(q, rows, [...byId.keys()]);
  if (exact) add(byId.get(exact.match));
  // 2. A committed alias starts with it, on a whole leading phrase ("12/2" ->
  //    "12/2 wire max amps"). A bare character prefix would promote whichever
  //    alias happens to sit first in the file.
  for (const row of matchAliasPrefix(q, rows, 5)) {
    const rest = row.term.slice(q.length);
    if (rest === "" || /^\s/.test(rest)) add(byId.get(row.target));
  }
  // 3. The tile is named this. Prefix hits first, then alphabetical.
  const named = list.filter((t) => String(t.name).toLowerCase().includes(q));
  named.sort((a, b) => {
    const ap = String(a.name).toLowerCase().startsWith(q) ? 0 : 1;
    const bp = String(b.name).toLowerCase().startsWith(q) ? 0 : 1;
    return ap - bp || String(a.name).localeCompare(String(b.name));
  });
  named.forEach(add);
  // 4. Every word of the query appears somewhere on the tile.
  const terms = q.split(/\s+/).filter(Boolean);
  for (const t of list) {
    const hay = `${t.id} ${t.name} ${t.desc}`.toLowerCase();
    if (terms.every((term) => hay.includes(term))) add(t);
  }
  // 5. Some alias mentions it mid-phrase.
  for (const row of rows) {
    if (row && typeof row.term === "string" && row.term.toLowerCase().includes(q)) add(byId.get(row.target));
  }
  return out.slice(0, cap);
}

// ---------------------------------------------------------------------------
// spec-v589: deterministic natural-language ranking.
// ---------------------------------------------------------------------------

// Question-frame words stripped from a query before ranking. Deliberately
// excludes trade vocabulary that appears in tile names ("drop", "load",
// "span", "fall", "grade", ...): only words that carry no catalog signal.
export const STOPWORDS = new Set([
  // question frames
  "how", "what", "whats", "when", "wheres", "where", "which", "who", "whom",
  "whose", "why", "whichever", "whatever",
  // auxiliaries / copulas
  "do", "does", "did", "doing", "done", "is", "are", "was", "were", "be",
  "been", "being", "am", "can", "cant", "could", "couldnt", "should",
  "shouldnt", "would", "wouldnt", "will", "wont", "shall", "may", "might",
  "must", "have", "has", "had", "having", "dont", "doesnt", "didnt", "isnt",
  "arent", "wasnt", "werent", "im", "ive", "id", "ill",
  // pronouns / determiners
  "i", "me", "my", "mine", "myself", "we", "us", "our", "ours", "you",
  "your", "yours", "he", "him", "his", "she", "her", "hers", "they", "them",
  "their", "theirs", "it", "its", "this", "that", "these", "those", "there",
  "here", "the", "a", "an", "each", "both", "either", "neither", "such",
  "own", "same", "another", "other", "others", "something", "anything",
  "everything", "someone", "anyone",
  // glue prepositions / conjunctions
  "to", "of", "in", "on", "at", "by", "for", "from", "with", "without",
  "into", "onto", "as", "if", "then", "than", "so", "but", "and", "or",
  "nor", "not", "no", "yes", "about", "around", "between", "through",
  "during", "before", "after", "again", "also", "too", "just", "only",
  "even", "still", "yet", "per", "via", "versus", "vs",
  // quantity / degree frames
  "much", "many", "more", "most", "less", "least", "few", "fewer", "lot",
  "lots", "some", "any", "all", "every", "enough", "approx",
  "approximately", "roughly", "exactly",
  // request verbs
  "need", "needs", "needed", "want", "wants", "wanted", "get", "gets",
  "getting", "got", "give", "gives", "figure", "figuring", "figured",
  "out", "tell", "show", "find", "know", "help", "trying", "try", "going",
  "make", "makes", "use", "used", "using", "work", "works", "way", "ways",
  "calculate", "calculating", "calculation", "calculator", "compute",
  "determine", "estimate", "estimating", "convert", "converting",
  // generic sizing frames (the unit / trade tokens carry the signal)
  "size", "sizes", "sized", "sizing", "big", "right", "correct", "proper",
  "good", "best", "kind", "type", "long", "does", "take", "takes",
]);

// Unit / vocabulary spellings mapped to the canonical token(s) the tile
// names, descriptions, and alias terms actually use. A value may be a
// single token or an array of tokens.
export const TOKEN_SYNONYMS = new Map([
  ["sqft", ["square", "feet"]],
  ["sf", ["square", "feet"]],
  ["sq", "square"],
  ["ft", "feet"],
  ["foot", "feet"],
  ["lf", ["linear", "feet"]],
  ["cuft", ["cubic", "feet"]],
  ["cf", ["cubic", "feet"]],
  ["cuyd", ["cubic", "yard"]],
  ["cy", ["cubic", "yard"]],
  ["yd", "yard"],
  ["yds", "yard"],
  ["gal", "gallon"],
  ["gals", "gallon"],
  ["lb", "pound"],
  ["lbs", "pound"],
  ["oz", "ounce"],
  ["amps", "amp"],
  ["ampere", "amp"],
  ["amperes", "amp"],
  ["volts", "volt"],
  ["watts", "watt"],
  ["hp", "horsepower"],
  ["btuh", "btu"],
  ["btus", "btu"],
  ["kwhr", "kwh"],
  ["hr", "hour"],
  ["hrs", "hour"],
  ["temp", "temperature"],
]);

// Tokenize free text: lowercase, keep [a-z0-9], hyphen, slash, dot; split
// on whitespace. Compound tokens ("three-phase", "kw/ton") also emit their
// separator-split parts. `keepCompound` keeps the unsplit compound in the
// output (used for the corpus side so both shapes are matchable).
// spec-v1976: fold accented vowels, the tilde n and the diaeresis u to their
// base letters, so "caída", "caida" and "CAIDA" meet. Until it was added the
// tokenizer below dropped an accented letter outright ("ca da"). English text
// has nothing to fold.
export function foldDiacritics(text) {
  return String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function tokenize(text, keepCompound) {
  if (typeof text !== "string" || !text) return [];
  const rough = foldDiacritics(text).toLowerCase().replace(/[^a-z0-9\-/.]+/g, " ").split(" ");
  const out = [];
  for (const tok of rough) {
    const t = tok.replace(/^[-/.]+|[-/.]+$/g, "");
    if (!t) continue;
    if (/[-/.]/.test(t)) {
      if (keepCompound) out.push(t);
      for (const part of t.split(/[-/.]+/)) if (part) out.push(part);
    } else {
      out.push(t);
    }
  }
  return out;
}

export function normalizeQuery(query) {
  if (typeof query !== "string") return { tokens: [], raw: "" };
  const raw = query.trim().toLowerCase();
  const tokens = [];
  const seen = new Set();
  // "6.5 percent" is the number's unit, the same as "6.5%", whose sign the
  // tokenizer drops; left in, "percent" ranked a loan question as debt-to-
  // income (2026-12-08). A "percent" with no number before it stays a word.
  // The weight of a nominal size is lumber's weight: "weight of 50 2x6"
  // ranked rebar first, the size being a digit-led token with no coverage
  // (2026-12-08). Only beside a weight word: "2x4 studs" stays a wall.
  const lumberWeight = /\b(?:2x(?:4|6|8|10|12)|4x4|6x6|8x8)(?:x\d+)?s?\b/.test(raw) && /\b(?:weigh|weighs|weight|heavy)\b/.test(raw) ? " lumber" : "";
  // ...and a W12x26's a steel beam's (spec-v2059).
  const steelWeight = /\b(?:w|s|hp|mc|c|wt)\d{1,2}x\d+(?:\.\d+)?\b/.test(raw) && /\b(?:weigh|weighs|weight|heavy)\b/.test(raw) ? " steel beam" : "";
  // "20% of $85", "30 percent off 80": a percent of a number (spec-v2050).
  // So is a tip on a bill: "18% tip on $85", "tip on 85 dollars at 18 percent".
  const percentOf = /\d\s*(?:%|percent|pct)\s+(?:of|off)\s+\$?\d|\d\s*(?:%|percent)\s+tip\s+(?:on|for)\b|\btip\s+(?:on|for)\s+(?:an?\s+)?\$?\d/.test(raw) ? " percent of a number" : "";
  // "12 by 15" as "12x15"; "2x4x8" as "2x4 8 ft" (2026-12-08).
  const sized = raw.replace(/\b(\d+(?:\.\d+)?)\s+by\s+(\d+(?:\.\d+)?)\b/g, "$1x$2")
    .replace(/\b([1-6]x\d{1,2})x(\d{1,2})\b/g, "$1 $2 ft");
  for (const tok of tokenize(sized.replace(/(\d)\s*(?:percent|pct)\b/g, "$1%") + lumberWeight + steelWeight + percentOf, false)) {
    const mapped = TOKEN_SYNONYMS.get(tok);
    const expanded = mapped == null ? [tok] : Array.isArray(mapped) ? mapped : [mapped];
    for (const t of expanded) {
      if (STOPWORDS.has(t) || seen.has(t)) continue;
      seen.add(t);
      tokens.push(t);
    }
  }
  return { tokens, raw };
}

// Damerau-Levenshtein distance <= 1: equal, one substitution, one
// insertion / deletion, or one adjacent transposition.
export function editDistance1(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    let i = 0;
    while (i < la && a[i] === b[i]) i++;
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // substitution
    return (
      a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2)
    ); // transposition
  }
  const short = la < lb ? a : b;
  const long = la < lb ? b : a;
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  return short.slice(i) === long.slice(i + 1); // insertion / deletion
}

// Field weights per matched query token (spec-v589 §2).
// The id is identifying text and belongs in the corpus. Left out, a token that
// lives only in an id matched nothing anywhere, which handed it to the typo
// fallback: "triangle sas" matched no tile on "sas", so edit distance mapped it
// onto triangle-sss and the SSS solver answered a question about SAS. The
// geometry family is full of three-letter method names one edit apart, and
// silently swapping one for another is worse than returning nothing.
// Weighted at 2, with the aliases, not at 3 with the name: a sweep of 1/2/3
// against all three ground truths puts 2 alone at zero alias regression and
// the best id rate. At 3 the id out-competes real name matches ("how many 12
// awg wires in 1/2 inch conduit" went to awg-wire-geometry over conduit-fill);
// at 1 it is too weak to hold nine other curated rows.
const FIELD_WEIGHTS = { name: 3, id: 2, alias: 2, trade: 2, desc: 1 };
const FIELD_ORDER = ["name", "id", "alias", "trade", "desc"];

// Per-tool tokenized corpus, cached on the tool object. The cache entry
// remembers the aliases array (identity + length) it was built against so
// a late-loaded or swapped alias shard rebuilds instead of going stale.
const _corpusCache = new WeakMap();
const _aliasIndexCache = new WeakMap();

function aliasIndex(aliases) {
  if (!Array.isArray(aliases)) return null;
  let entry = _aliasIndexCache.get(aliases);
  if (!entry || entry.len !== aliases.length) {
    const byTarget = new Map();
    // Normalized full alias term -> target, for the verbatim bonus: a
    // user who typed a committed phrase word-for-word meant that tile.
    const byNormalizedTerm = new Map();
    for (const row of aliases) {
      if (!row || typeof row.term !== "string" || typeof row.target !== "string") continue;
      const list = byTarget.get(row.target);
      if (list) list.push(row.term);
      else byTarget.set(row.target, [row.term]);
      const norm = normalizeQuery(row.term).tokens.join(" ");
      if (norm && !byNormalizedTerm.has(norm)) byNormalizedTerm.set(norm, row.target);
    }
    entry = { len: aliases.length, byTarget, byNormalizedTerm };
    _aliasIndexCache.set(aliases, entry);
  }
  return entry;
}

// An id carries stopwords the query loses, so it compares normalized too:
// "conductivity-from-tds" must match "conductivity tds" or the bonus never
// fires on direction-naming queries. Stripping makes ids collide, though --
// "backflow-sizing" also normalizes to "backflow" -- so an exact de-hyphenated
// match always wins, and a normalized-only one counts only when unique.
const _idPhraseCache = new Map();
const _normIdOwners = new Map();
function idPhrases(tools) {
  if (_normIdOwners.size) return;
  for (const t of tools) {
    if (!t || typeof t.id !== "string") continue;
    const raw = t.id.replace(/-/g, " ");
    const norm = normalizeQuery(raw).tokens.join(" ");
    _idPhraseCache.set(t.id, { raw, norm });
    _normIdOwners.set(norm, (_normIdOwners.get(norm) || 0) + 1);
  }
}
function idBonusApplies(tool, joined) {
  const p = _idPhraseCache.get(tool.id);
  if (!p) return false;
  if (p.raw === joined) return true;
  return p.norm === joined && _normIdOwners.get(p.norm) === 1;
}

function corpusFor(tool, aliases, aliasEntry) {
  let c = _corpusCache.get(tool);
  const aliasLen = Array.isArray(aliases) ? aliases.length : 0;
  if (!c || c.aliasesRef !== aliases || c.aliasLen !== aliasLen) {
    const terms = aliasEntry ? aliasEntry.byTarget.get(tool.id) || [] : [];
    c = {
      aliasesRef: aliases,
      aliasLen,
      name: tokenize(tool.name, true).filter((t) => !/^\d+(\.\d+)?$/.test(t)),
      id: tokenize(tool.id.replace(/-/g, " "), true),
      // Pure-number alias tokens are illustrative ("wire for 100 amp
      // subpanel 150 feet away"), not identifying: left in the corpus
      // they let any coincidental number in a query outrank the true
      // target. Compounds ("12/2", "220-61") stay.
      alias: tokenize(terms.join(" "), true).filter((t) => !/^\d+(\.\d+)?$/.test(t)),
      trade: tokenize(Array.isArray(tool.trades) ? tool.trades.join(" ") : "", true),
      desc: tokenize(tool.desc, true),
      nameLower: typeof tool.name === "string" ? tool.name.toLowerCase() : "",
      // Signal-bearing name parts for the covered-name bonus: split
      // compounds, drop question-frame words ("with", "for", "a").
      // Possessive stripped first: "Ohm's Law" tokenized to ["ohm","s","law"]
      // and no query yields a bare "s", so the covered-name bonus below could
      // never fire for it, Manning's, Baker's, Naismith's, Plank's or Load's.
      // Only `'s` goes, so Manual J, Delta-T, V-Belt, K-Factor and the section
      // modulus S in "(A, I, S, r)" keep their real single letters.
      nameParts: tokenize(String(tool.name || "").replace(/['\u2019]s\b/gi, ""), false)
        .filter((t) => !STOPWORDS.has(t)),
      // The whole name as a normalized phrase, for the containment bonus
      // below: the same tokenizing the query goes through, so "Manual J
      // Cooling Load (Simplified)" and a reader's typing meet in one form.
      namePhrase: tokenize(tool.name, true).join(" "),
    };
    _corpusCache.set(tool, c);
  }
  return c;
}

// A query token matches a corpus token when equal, or when the query
// token (length >= 3) is a prefix of it: cheap stemming ("volt" ->
// "voltage", "amp" -> "ampacity"). Deliberately one-directional: letting
// short corpus tokens absorb longer query tokens would swallow typos
// ("con" would match "condiut") and defeat the edit-distance fallback.
// The longer-query-token direction ("voltages" -> "voltage") is handled
// by the plural-strip candidates instead.
function tokenMatches(qt, ct) {
  if (qt === ct) return true;
  return qt.length >= 3 && ct.length > qt.length && ct.startsWith(qt);
}

// Digit <-> word equivalence so "3 phase" meets "three-phase" (and the
// reverse) without rewriting the token, which would break fraction
// queries like "3/4".
const DIGIT_EQUIV = new Map([
  ["1", "one"], ["2", "two"], ["3", "three"], ["4", "four"], ["5", "five"],
  ["6", "six"], ["7", "seven"], ["8", "eight"], ["9", "nine"], ["10", "ten"],
  ["one", "1"], ["two", "2"], ["three", "3"], ["four", "4"], ["five", "5"],
  ["six", "6"], ["seven", "7"], ["eight", "8"], ["nine", "9"], ["ten", "10"],
]);

// Match candidates for a query token: the token itself, its
// plural-stripped forms (only useful when the unstripped token matches
// nothing, since the unstripped form is tried first), and its digit /
// word twin.
function candidatesOf(token) {
  const out = [token];
  if (token.length >= 4) {
    if (token.endsWith("es")) out.push(token.slice(0, -2));
    if (token.endsWith("s")) out.push(token.slice(0, -1));
  }
  return out;
}

// Best field weight for one query token against one tool corpus.
// A digit may stand in for its word only where that word is part of the
// calculator's IDENTITY -- its name or its id -- and not where the word merely
// appears in a curated phrase or in prose.
//
// DIGIT_EQUIV exists so "3 phase" meets "Three-Phase Power", and that is a
// digit standing in for a word in a tile's NAME. `concrete slab 20 ft by 30 ft
// 4 in thick` is a digit standing for a NUMBER, and it returned Concrete
// Control Joint Spacing above Concrete Volume because that tile carries the
// curated alias "joint grid for a FOUR inch slab": the reader's four inches
// matched the spelled four, worth 2 points, which was the entire 10-to-9
// margin. Nothing about the reader's query was asking for joint spacing.
//
// Tried first and rejected: suppressing the twin when the next token is a unit.
// `normalizeQuery` drops "in" as a stopword -- it is a preposition as often as
// an inch -- so "4 in thick" arrives as ["4", "thick"] and the test never
// fires. Rejected too: suppressing it whenever the query carries any unit,
// which would break "3 phase 200 amp service".
const DIGIT_TWIN_FIELDS = ["name", "id"];

function bestFieldWeight(token, corpus) {
  for (const cand of candidatesOf(token)) {
    for (const field of FIELD_ORDER) {
      for (const ct of corpus[field]) {
        if (tokenMatches(cand, ct)) return FIELD_WEIGHTS[field];
      }
    }
  }
  const twin = DIGIT_EQUIV.get(token);
  if (twin) {
    for (const field of DIGIT_TWIN_FIELDS) {
      for (const ct of corpus[field]) {
        if (tokenMatches(twin, ct)) return FIELD_WEIGHTS[field];
      }
    }
  }
  return 0;
}

// Half-weight edit-distance-1 fallback for one query token. Returns the
// corrected corpus token alongside the weight so callers can surface
// "showing matches for ..." (spec-v592 did-you-mean).
function typoFieldWeight(token, corpus) {
  for (const field of FIELD_ORDER) {
    for (const ct of corpus[field]) {
      if (editDistance1(token, ct)) return { w: FIELD_WEIGHTS[field] / 2, ct };
    }
  }
  return null;
}

// One query token covers one name token when any candidate matches it
// exactly / by prefix, or (for a typo-eligible token) at edit distance 1.
function coversNamePart(token, namePart, typoEligible) {
  for (const cand of candidatesOf(token)) {
    if (tokenMatches(cand, namePart)) return true;
  }
  return typoEligible && editDistance1(token, namePart);
}

export function rankTools(tokens, tools, aliases, opts) {
  if (!Array.isArray(tokens) || tokens.length === 0) return [];
  if (!Array.isArray(tools) || tools.length === 0) return [];
  const limit =
    opts && Number.isFinite(opts.limit) && opts.limit > 0
      ? Math.floor(opts.limit)
      : 12;
  const aliasEntry = aliasIndex(aliases);
  idPhrases(tools);
  const joined = tokens.join(" ");
  // Verbatim-alias bonus: the normalized query IS one tile's committed
  // alias phrase, so that tile is what the user asked for. Terms are
  // globally unique, so at most one tile carries the bonus; coverage
  // still ranks first, so a tile matching MORE content words can still
  // outrank it.
  // ...or around one quantity: "what size beam for a 12 ft span" (2026-12-08).
  const valueless = tokens.filter((t, i) => !/^\d/.test(t) && !(i > 0 && /^\d/.test(tokens[i - 1]) && canonicalUnit(t) !== null)).join(" ");
  const verbatimTarget = aliasEntry
    ? aliasEntry.byNormalizedTerm.get(joined) ??
      // One quantity, two words left ("amp" alone is another tile's alias).
      (tokens.filter((t) => /^\d/.test(t)).length === 1 && valueless.includes(" ") ? aliasEntry.byNormalizedTerm.get(valueless) : undefined)
    : undefined;

  // Pass 1: exact / prefix / plural scoring. Track which query tokens
  // matched at least one tool anywhere (typo eligibility is global).
  // Digit-led tokens ("150", "120v", "12/2" parts) are VALUES, not
  // content words: they add score when they happen to match, but never
  // count toward coverage -- otherwise a number quoted in some tile's
  // alias ("...150 feet away") outranks the true target whenever the
  // user's quantity coincides with it.
  const soft = tokens.map((t) => /^\d/.test(t));
  const scored = [];
  const matchedAnywhere = new Array(tokens.length).fill(false);
  for (const tool of tools) {
    if (!tool || typeof tool !== "object" || typeof tool.id !== "string") continue;
    const corpus = corpusFor(tool, aliases, aliasEntry);

    const weights = new Array(tokens.length);
    let score = 0;
    let coverage = 0;
    // Coverage over the tile's IDENTITY -- name, id, alias, trade -- not its
    // description. Coverage sorts ahead of score, so a long description buys
    // rank: "how many sheets of plywood for a 24x40 floor" led with Compressed
    // Gas Cylinder Storage Separation, whose desc warns "a sheet of plywood" is
    // the wrong barrier and mentions "clear floor". Sorted above raw coverage,
    // so a desc match still counts and cannot outrank a tile the query names.
    // Free: bestFieldWeight already says where it matched (desc alone is 1).
    let identityCoverage = 0;
    for (let i = 0; i < tokens.length; i++) {
      const w = bestFieldWeight(tokens[i], corpus);
      weights[i] = w;
      if (w > 0) {
        score += w;
        if (!soft[i]) {
          coverage++;
          if (w > FIELD_WEIGHTS.desc) identityCoverage++;
        }
        matchedAnywhere[i] = true;
      }
    }
    if (corpus.nameLower.startsWith(joined)) score += 2;
    // The mirror of the line above, and the one that was missing: the QUERY
    // contains this calculator's whole name. "asphalt tonnage 5000 ft2 3 in
    // 145 pcf" named Asphalt Tonnage outright and still came second to
    // Pavement Milling Production, which matched more of the leftover words --
    // and on the agent door, where nobody sees a dropdown, second place is
    // simply the wrong answer.
    //
    // It cannot be a score bonus, because coverage sorts ahead of score: a
    // sibling matching one more stray word wins however large the bonus. So
    // it is its own sort key, ahead of coverage.
    //
    // The name must OPEN the query, not merely appear in it, and that is the
    // difference between a reader naming a calculator and a reader using its
    // words: "asphalt tonnage 5000 ft2 3 in 145 pcf" is someone asking for
    // Asphalt Tonnage and then giving it numbers, while "max circuit length
    // for voltage drop" contains Voltage Drop in full and is not asking for
    // it -- promoting on containment alone took that query off Max Circuit
    // Length, which is the tile it had always correctly returned. A one-word
    // name cannot earn it either: "slope" opening a sentence is not a reader
    // asking for Slope.
    // And what follows the name has to be NUMBERS, not more words. "friction
    // loss 200 ft of hose at 150 gpm" opens with the Friction Loss tile's whole
    // name and is asking for the fire-hose one: the word "hose" is the reader
    // narrowing, and coverage is exactly the machinery that reads it. So the
    // promotion applies only when the reader named a calculator and then gave
    // it values -- every leftover word a quantity, a unit, or a connective.
    const namesInFull =
      corpus.namePhrase.includes(" ") &&
      (joined + " ").startsWith(corpus.namePhrase + " ") &&
      tokens
        .slice(corpus.namePhrase.split(" ").length)
        .every((t, i) => soft[i + corpus.namePhrase.split(" ").length] || STOPWORDS.has(t) || canonicalUnit(t) !== null);
    // The query IS this calculator's id: same reasoning and weight as the
    // verbatim-alias bonus, since ids are unique too. Without it a short id
    // loses to its longer siblings on the alphabetical tiebreak ("concrete"
    // did not return Concrete Volume in the top twenty). A committed alias
    // wins over it -- a human already said where that phrase goes, and
    // applying both bonuses ties them back onto the alphabetical tiebreak.
    // See test/unit/search-discovery.test.js for the measured numbers.
    if (verbatimTarget === undefined && idBonusApplies(tool, joined)) score += 4;
    if (verbatimTarget === tool.id) score += 4;
    scored.push({ tool, corpus, weights, score, coverage, identityCoverage, viaTypo: false, namesInFull });
  }

  // Pass 2: bounded typo fallback, only for query tokens of length >= 3
  // that matched nothing exactly in any tool. (Three, not four: a
  // dropped-vowel token like "drp" is exactly the gloves-on-a-phone case
  // this pass exists for, and the global matched-nothing gate keeps it
  // from firing on tokens that already carry signal.)
  const typoEligible = new Array(tokens.length).fill(false);
  for (let i = 0; i < tokens.length; i++) {
    if (matchedAnywhere[i] || tokens[i].length < 3 || soft[i]) continue;
    typoEligible[i] = true;
    for (const row of scored) {
      const hit = typoFieldWeight(tokens[i], row.corpus);
      if (hit) {
        row.weights[i] = hit.w;
        row.score += hit.w;
        row.coverage++;
        if (hit.w > FIELD_WEIGHTS.desc) row.identityCoverage++;
        row.viaTypo = true;
        if (!row.typoFixes) row.typoFixes = {};
        row.typoFixes[tokens[i]] = hit.ct;
      }
    }
  }

  // Covered-name bonus: when every signal-bearing name token is matched
  // by some query token, the tile IS what was asked (plus qualifiers), so
  // "voltage drop 3 phase" prefers Voltage Drop over wordier siblings.
  for (const row of scored) {
    if (row.coverage === 0) continue;
    const parts = row.corpus.nameParts;
    if (!parts.length) continue;
    let covered = true;
    for (const part of parts) {
      let hit = false;
      for (let i = 0; i < tokens.length && !hit; i++) {
        if (row.weights[i] > 0 && coversNamePart(tokens[i], part, typoEligible[i])) hit = true;
      }
      if (!hit) { covered = false; break; }
    }
    if (covered) { row.score += 2; row.coveredName = true; }
  }

  const out = scored.filter((r) => r.coverage > 0);
  // A calculator the query NAMED IN FULL first; then full-coverage
  // candidates, then best token coverage; ties break by score desc, then
  // name: a total, deterministic order.
  // Ties are common and the alphabetical fallback decided them by accident.
  // "how much concrete for a 10x12 slab" gives every concrete tile the same
  // coverage 2 and score 5 -- "concrete" on the name, "slab" on an alias --
  // so dozens of them tie and the answer came out in name order, with the tile
  // actually named Concrete Volume nowhere near the top. Break those ties by
  // how much of the tile's OWN NAME the query accounted for: matching one word
  // of two says more than matching one of six. Alphabetical stays last so the
  // order is still total and deterministic.
  for (const row of out) {
    const parts = row.corpus.nameParts;
    if (!parts.length) { row.nameShare = 0; continue; }
    let hit = 0;
    for (const part of parts) {
      for (let i = 0; i < tokens.length; i++) {
        if (row.weights[i] > 0 && coversNamePart(tokens[i], part, typoEligible[i])) { hit++; break; }
      }
    }
    row.nameShare = hit / parts.length;
  }
  // Tie order, most specific first. A tile the query NAMES outright wins: the
  // query "wind chill" is the id wind-chill, and an alias claiming that phrase
  // for wind-chill-wind-speed must not send a reader to the inverse solver.
  // Then curation, because a committed alias phrase for this exact query is a
  // human decision -- without it the share rule pulled seven curated rows off
  // their target. Then the share heuristic, then name order so it stays total.
  // Order: named in full, then the query IS this tile's name or id, then a
  // committed alias, then coverage. The alias sits above coverage because a
  // human writing that exact question beats a sibling sharing one more
  // incidental word ("how many btu to heat 1500 sq ft" went to manual-j-COOLING
  // on word overlap). Name and id sit above the alias because some aliases
  // claim a phrase another tile is named after ("pump sizing"). See the tests
  // and CHANGELOG for the measured trade.
  out.sort(
    (a, b) =>
      (b.namesInFull ? 1 : 0) - (a.namesInFull ? 1 : 0) ||
      (b.corpus.namePhrase === joined ? 1 : 0) - (a.corpus.namePhrase === joined ? 1 : 0) ||
      (idBonusApplies(b.tool, joined) ? 1 : 0) - (idBonusApplies(a.tool, joined) ? 1 : 0) ||
      (b.tool.id === verbatimTarget ? 1 : 0) - (a.tool.id === verbatimTarget ? 1 : 0) ||
      b.identityCoverage - a.identityCoverage ||
      b.coverage - a.coverage ||
      b.score - a.score ||
      (idBonusApplies(b.tool, joined) ? 1 : 0) - (idBonusApplies(a.tool, joined) ? 1 : 0) ||
      (b.tool.id === verbatimTarget ? 1 : 0) - (a.tool.id === verbatimTarget ? 1 : 0) ||
      b.nameShare - a.nameShare ||
      String(a.tool.name).localeCompare(String(b.tool.name)),
  );
  return out
    .slice(0, limit)
    .map((r) => ({
      tool: r.tool,
      score: r.score,
      viaTypo: r.viaTypo,
      typoFixes: r.typoFixes || null,
      // The query NAMED this calculator: it contains the whole name, or every
      // signal-bearing word of it. A caller deciding whether the top pick is a
      // real pick needs that, not just a score -- see app.js's ambiguity guard.
      named: Boolean(r.namesInFull || r.coveredName),
    }));
}

// ---------------------------------------------------------------------------
// spec-v591: quantity slot parsing for prefilled deep links.
// ---------------------------------------------------------------------------

// Number grammar: a simple fraction ("3/4"), a thousands-comma group
// ("1,200"), or a plain decimal. The match must not sit inside a longer
// number-ish token ("62.2", "6-3-2" never yield partial quantities).
// The two-token units a moment or a torque is written in. Everything else
// keeps the single-token reading, so this cannot change how an ordinary
// hyphenated phrase parses.
const COMPOUND_UNITS = new Set([
  "lb-ft", "ft-lb", "lb-in", "in-lb",
  "kip-ft", "ft-kip", "kip-in", "in-kip",
  "n-m", "kn-m",
]);

const QUANTITY_RE = /(\d+\s*\/\s*\d+|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)/g;

// spec-v1340: `opts.withIndex` adds `index` (offset of the number in the
// lowercased query) and `end` (offset just past the number and its unit) to
// each row. Opt-in, because the returned object shape is asserted by
// deepEqual in test/unit/search-discovery.test.js and by mapSlots' callers.
// query-fill.js needs the positions to tell `length 40 width 20` from
// `40 length 20 width`; adding a second number parser to get them would be
// the thing this argument exists to avoid.
export function extractQuantities(query, opts) {
  const withIndex = Boolean(opts && opts.withIndex);
  if (typeof query !== "string" || !query) return [];
  const q = query.toLowerCase();
  const out = [];
  QUANTITY_RE.lastIndex = 0;
  let m;
  while ((m = QUANTITY_RE.exec(q)) !== null) {
    const before = m.index === 0 ? "" : q[m.index - 1];
    const afterIdx = m.index + m[0].length;
    // A leading minus is a SIGN only where nothing sits in front of it that it
    // could be joining. `12-2 romex`, `type-4`, `2026-01-01` are identifiers,
    // and the anchor below has always dropped their trailing halves; that must
    // not change. But a minus after a space or an opening bracket, or at the
    // very start, is arithmetic -- and reading it as an identifier hyphen made
    // every negative number in a question INVISIBLE. "outdoor temperature -10
    // degrees f and indoor 70 f" returned the 70 alone, so a heating question
    // at ten below filled its design-temperature field with the indoor number
    // or nothing at all; "a temperature of -5 c" returned no quantity at all.
    // The two temperature normalizers in query-fill.js go to the trouble of
    // preserving the sign (`(-?\d+...)\s*deg c`) and handed it to a scanner
    // that then threw the whole number away.
    let sign = "";
    if (before === "-") {
      const prior = m.index >= 2 ? q[m.index - 2] : "";
      if (prior === "" || /[\s([]/.test(prior)) sign = "-";
      else continue;
    } else if (before && /[a-z0-9.,/^]/.test(before)) {
      // Anchored: a digit run glued to a preceding letter / number
      // punctuation is part of an identifier ("m3", "62.2" tail), not a
      // quantity.
      //
      // `^` is in that set because an exponent is part of a UNIT, not a value.
      // The catalog states areas as `mm^2` and a coefficient of determination
      // as `R^2`, and three tiles carry one in their own NAME -- so asking
      // `answer_query` for "AWG Conductor Geometry (Diameter, Circular Mils,
      // mm^2)", which is what an agent that read the catalog sends, scraped
      // the 2 out of `mm^2` and returned the geometry of **AWG 2**: a
      // confident answer to a question that named no gauge. The curated alias
      // `5wL^4/384EI concrete` was worse -- the `4/384` after the caret parsed
      // as a FRACTION and offered 0.010417 as a value.
      continue;
    }
    let value;
    const frac = m[0].match(/^(\d+)\s*\/\s*(\d+)$/);
    if (frac) {
      const denom = Number(frac[2]);
      if (denom === 0) continue;
      value = String(parseFloat((Number(frac[1]) / denom).toFixed(6)));
    } else {
      value = m[0].replace(/,/g, "");
    }
    // A signed fraction ("-1/2 in") keeps its sign; the fraction branch above
    // has already divided, so prefixing is safe for both shapes.
    if (sign) value = sign + value;
    // Unit token: glued ("120v") or exactly one space away ("150 ft").
    // Single-letter units are accepted glued only, so an article ("a")
    // or a dimension separator ("x") never reads as a unit.
    let unit = null;
    const rest = q.slice(afterIdx);
    const glued = rest.match(/^([a-z%][a-z%/]{0,7})(?![a-z0-9])/);
    const spaced = rest.match(/^ ([a-z][a-z/]{1,7})(?![a-z0-9])/);
    if (glued) unit = glued[1];
    else if (spaced) unit = spaced[1];
    // A moment or a torque is written as two units with a hyphen between
    // them, and the match above stops at the hyphen: "5422 kip-ft" came back
    // as 5422 KIP, a moment read as a force, and "300 ft-lb" came back as 300
    // FEET. Both then fill the one field on the tile that accepts that unit,
    // which is how a torque ends up in a length box. Only these compounds are
    // rejoined -- an allowlist, not a rule about hyphens, so "150 ft-long run"
    // still reads as 150 ft.
    let tail = null;
    if (unit) {
      const consumedSoFar = glued ? glued[1].length : spaced[0].length;
      tail = q.slice(afterIdx + consumedSoFar).match(/^-([a-z]{1,3})(?![a-z0-9])/);
      if (tail && COMPOUND_UNITS.has(unit + "-" + tail[1])) unit = unit + "-" + tail[1];
      else tail = null;
    }
    if (withIndex) {
      const consumed = (glued ? glued[1].length : spaced ? spaced[0].length : 0) + (tail ? tail[0].length : 0);
      // The index points at the sign, not the first digit: query-fill reads
      // these offsets to tell `length 40 width 20` from `40 length 20 width`,
      // and the character the number starts at is the minus.
      out.push({ value, unit, index: m.index - sign.length, end: afterIdx + consumed });
    } else {
      out.push({ value, unit });
    }
  }
  return out;
}

export function mapSlots(quantities, slotRow) {
  if (!Array.isArray(quantities)) return null;
  if (!slotRow || !Array.isArray(slotRow.slots)) return null;
  const filled = {};
  for (const qty of quantities) {
    if (!qty || typeof qty.value !== "string") continue;
    if (typeof qty.unit !== "string" || !qty.unit) continue; // unitless never maps
    const candidates = slotRow.slots.filter(
      (s) =>
        s &&
        typeof s.param === "string" &&
        Array.isArray(s.units) &&
        s.units.includes(qty.unit) &&
        !(s.param in filled),
    );
    if (candidates.length === 1) filled[candidates[0].param] = qty.value;
  }
  return Object.keys(filled).length > 0 ? filled : null;
}
