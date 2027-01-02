/* generated from apps/edge-bff/shared/workspace-tabs.ts (shared/alert-open.ts, shared/instrument-code.ts, shared/instruments.ts, shared/issuer-logos.ts, shared/opening-ask.ts, shared/reference-file.ts, shared/roll-price.ts, shared/seen.ts, shared/sse.ts, shared/strip-live.ts, shared/visitor.ts, shared/workspace-account.ts, shared/workspace-open.ts, shared/workspace-tabs.ts) sha256=8f7ac3c1d2fb52dd4e0c6d4344a56f8241ce6e503bfcf0fcf0f5132ab6bed3d5 by shared/build-shell.mjs; do not edit */
var EdgeWorkspace = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // shared/workspace-tabs.ts
  var workspace_tabs_exports = {};
  __export(workspace_tabs_exports, {
    COPY_EVENT: () => COPY_EVENT,
    HAND: () => HAND,
    HAND_MESSAGE: () => HAND_MESSAGE,
    ID_CHARS: () => ID_CHARS,
    KEPT_LOADED: () => KEPT_LOADED,
    MAX_TABS: () => MAX_TABS,
    NEW: () => NEW,
    OPENING_KEY: () => OPENING_KEY,
    OPEN_BEAT: () => OPEN_BEAT,
    OPEN_TTL: () => OPEN_TTL,
    OPEN_WINDOWS: () => OPEN_WINDOWS,
    RECENT_MAX: () => RECENT_MAX,
    RECENT_SHOWN: () => RECENT_SHOWN,
    RESULTS_SHOWN: () => RESULTS_SHOWN,
    SHELL_KEYS: () => SHELL_KEYS,
    TAB_ID: () => TAB_ID,
    WIN_ID: () => WIN_ID,
    WS_KEY: () => WS_KEY,
    Workspace: () => Workspace,
    accountPage: () => accountPage,
    alertChart: () => alertChart,
    askOpening: () => askOpening,
    askReads: () => askReads,
    changeOf: () => changeOf,
    copyOpening: () => copyOpening,
    copyPairs: () => copyPairs,
    copyText: () => copyText,
    dayText: () => dayText,
    dropEarly: () => dropEarly,
    dropOpening: () => dropOpening,
    fitQuotes: () => fitQuotes,
    isInstrumentCode: () => isInstrumentCode,
    keptAsk: () => keptAsk,
    keptHere: () => keptHere,
    keptToken: () => keptToken,
    mount: () => mount,
    openEarly: () => openEarly,
    openTabs: () => openTabs,
    priceText: () => priceText,
    randomTabId: () => randomTabId,
    roomForNames: () => roomForNames,
    search: () => search,
    tabAtLoad: () => tabAtLoad,
    tabTicker: () => tabTicker,
    takeOpening: () => takeOpening,
    validFace: () => validFace,
    validQuote: () => validQuote,
    withAhead: () => withAhead,
    withOpen: () => withOpen
  });

  // shared/reference-file.ts
  var REF_DB = "terminal-files";
  var REF_DB_VERSION = 1;
  var REF_STORE = "files";
  var REF_CACHE_LIMIT = 5e7;
  var idbReq = (req) => new Promise((ok, no) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  });
  function refCache(factory = globalThis.indexedDB, limit = REF_CACHE_LIMIT) {
    let db = null;
    const open = () => db || (db = new Promise((ok) => {
      let settled = false;
      const done = (d) => {
        if (!settled) {
          settled = true;
          ok(d);
        } else d?.close();
      };
      try {
        if (!factory) return done(null);
        const req = factory.open(REF_DB, REF_DB_VERSION);
        req.onupgradeneeded = () => req.result.createObjectStore(REF_STORE, { keyPath: "sha" }).createIndex("used", "used");
        req.onsuccess = () => {
          const d = req.result;
          d.onversionchange = () => {
            d.close();
            db = Promise.resolve(null);
          };
          done(d);
        };
        req.onerror = (e) => {
          e.preventDefault();
          done(null);
        };
        req.onblocked = () => done(null);
      } catch {
        done(null);
      }
    }));
    return {
      async get(sha) {
        const d = await open();
        if (!d) return null;
        try {
          const store = d.transaction(REF_STORE, "readwrite").objectStore(REF_STORE);
          const hit = await idbReq(store.get(sha));
          if (!hit || !(hit.bytes instanceof ArrayBuffer)) return null;
          store.put({ ...hit, used: Date.now() });
          return new Uint8Array(hit.bytes);
        } catch {
          return null;
        }
      },
      async put(sha, bytes2) {
        const d = await open();
        if (!d) return;
        try {
          const store = d.transaction(REF_STORE, "readwrite").objectStore(REF_STORE);
          await idbReq(store.put({ sha, bytes: bytes2.buffer.slice(bytes2.byteOffset, bytes2.byteOffset + bytes2.byteLength), size: bytes2.byteLength, used: Date.now() }));
          const all = await idbReq(store.index("used").getAll());
          let total = all.reduce((t, r) => t + r.size, 0);
          for (const r of all) {
            if (total <= limit) break;
            if (r.sha === sha) continue;
            store.delete(r.sha);
            total -= r.size;
          }
        } catch {
        }
      }
    };
  }
  async function sha256Hex(bytes2) {
    const d = await crypto.subtle.digest("SHA-256", bytes2);
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  var announcedSha = (a) => typeof a.sha256 === "string" && /^[0-9a-f]{64}$/i.test(a.sha256) && Number.isSafeInteger(a.bytes) && a.bytes >= 0 ? a.sha256.toLowerCase() : null;
  var canHash = () => typeof crypto !== "undefined" && !!crypto.subtle;
  var sameFile = async (bytes2, a, sha) => bytes2.byteLength === a.bytes && await sha256Hex(bytes2) === sha;
  var credentialsFor = (url) => url.startsWith("/") && !url.startsWith("//") ? "same-origin" : "omit";
  async function readReferenceBytes(a, cache = refCache()) {
    const sha = canHash() ? announcedSha(a) : null;
    if (sha && cache) {
      const hit = await cache.get(sha);
      if (hit && await sameFile(hit, a, sha)) return hit;
    }
    const r = await fetch(a.url, { credentials: credentialsFor(a.url) });
    if (!r.ok) throw new Error(`reference file: HTTP ${r.status}`);
    const bytes2 = new Uint8Array(await r.arrayBuffer());
    if (sha) {
      if (!await sameFile(bytes2, a, sha)) throw new Error("reference file: not the announced bytes");
      if (cache) cache.put(sha, bytes2);
    } else if (canHash() && typeof a.sha256 === "string" && /^[0-9a-f]{64}$/i.test(a.sha256) && await sha256Hex(bytes2) !== a.sha256.toLowerCase()) throw new Error("reference file: not the announced bytes");
    return bytes2;
  }
  async function referenceJson(bytes2) {
    const text = bytes2[0] === 31 && bytes2[1] === 139 ? await new Response(new Blob([bytes2]).stream().pipeThrough(new DecompressionStream("gzip"))).text() : new TextDecoder().decode(bytes2);
    return JSON.parse(text);
  }
  function referenceRows(doc) {
    const cols = Array.isArray(doc?.columns) ? doc.columns.filter((c) => typeof c === "string" && Array.isArray(doc[c])) : [];
    if (!cols.length) return [];
    const n = doc[cols[0]].length;
    return Array.from({ length: n }, (_, i) => Object.fromEntries(cols.map((c) => [c, doc[c][i]])));
  }

  // shared/visitor.ts
  var visitor = () => globalThis.EdgeVisitor;

  // shared/issuer-logos.ts
  var LOGO_KEY = "edge.watchlist.logos";
  var LOGO_HOURS = 12;
  var enc = encodeURIComponent;
  async function readIssuerLogos(reference) {
    const seen2 = visitor();
    if (seen2) return seen2.logos;
    try {
      const c = JSON.parse(localStorage.getItem(LOGO_KEY) || "null");
      if (c && typeof c.at === "number" && Date.now() - c.at < LOGO_HOURS * 36e5 && c.map && typeof c.map === "object") return c.map;
    } catch {
    }
    const doc = await referenceJson(await readReferenceBytes(await reference()));
    const map = {};
    (doc.ticker || []).forEach((t, i) => {
      if (doc.sha256?.[i]) map[t] = String(doc.sha256[i]).slice(0, 12);
    });
    try {
      localStorage.setItem(LOGO_KEY, JSON.stringify({ at: Date.now(), map }));
    } catch {
    }
    return map;
  }
  var issuerLogoSrc = (ticker, version) => visitor()?.logo(ticker) ?? `/api/terminal/v1/logo/${enc(ticker)}?v=${enc(version)}`;
  function cachedIssuerLogos() {
    try {
      const c = JSON.parse(localStorage.getItem(LOGO_KEY) || "null");
      if (c && c.map && typeof c.map === "object") return c.map;
    } catch {
    }
    return {};
  }
  function issuerLogoIcon(ticker, versions, failed) {
    if (failed.has(ticker)) return null;
    if (Object.keys(versions).length) return versions[ticker] ? issuerLogoSrc(ticker, versions[ticker]) : null;
    return `/api/terminal/v1/logo/${enc(ticker)}`;
  }

  // shared/workspace-open.ts
  var WS_KEY = "edge-workspace-tabs";
  var TAB_ID = /^t[0-9a-z]{1,8}$/;
  var WIN_ID = /^w[0-9a-z]{8}$/;
  var OPEN_BEAT = 6e4;
  var OPEN_TTL = 24 * 36e5;
  var OPEN_WINDOWS = 16;
  var COPY_EVENT = "edge-ws-copy";
  var fresh = (at, now) => typeof at === "number" && Number.isFinite(at) && Math.abs(now - at) <= OPEN_TTL;
  function withOpen(open, win, tabs, now) {
    const kept = [];
    if (open && typeof open === "object" && !Array.isArray(open))
      for (const [w, v] of Object.entries(open)) {
        if (w === win || !WIN_ID.test(w) || !v || typeof v !== "object" || !Array.isArray(v.t) || !fresh(v.at, now)) continue;
        kept.push([w, { t: v.t.filter((id) => typeof id === "string" && TAB_ID.test(id)), at: v.at }]);
      }
    if (tabs && WIN_ID.test(win)) kept.push([win, { t: tabs.filter((id) => TAB_ID.test(id)), at: now }]);
    return Object.fromEntries(kept.sort((a, b) => b[1].at - a[1].at).slice(0, OPEN_WINDOWS));
  }
  function openTabs(raw, now) {
    const out = /* @__PURE__ */ new Set();
    let o = null;
    try {
      o = raw ? JSON.parse(raw) : null;
    } catch {
      return out;
    }
    const open = o && typeof o === "object" ? o.open : null;
    if (!open || typeof open !== "object" || Array.isArray(open)) return out;
    for (const [w, v] of Object.entries(open))
      if (WIN_ID.test(w) && v && typeof v === "object" && Array.isArray(v.t) && fresh(v.at, now)) {
        for (const id of v.t) if (typeof id === "string" && TAB_ID.test(id)) out.add(id);
      }
    return out;
  }
  function copyPairs(text) {
    if (typeof text !== "string") return [];
    const out = [];
    for (const part of text.split(/\s+/)) {
      const [copy, from, more] = part.split(":");
      if (more === void 0 && copy && from && copy !== from && TAB_ID.test(copy) && TAB_ID.test(from) && !out.some((p) => p[0] === copy)) out.push([copy, from]);
    }
    return out;
  }
  var copyText = (pairs) => pairs.map(([c, f]) => `${c}:${f}`).join(" ");

  // shared/workspace-account.ts
  var ACCOUNT_KEY = "edge-workspace-account";
  var ACCOUNT_BYTES = 6e4;
  var ACCOUNT_WAIT = 2e3;
  var GRID_KEY = "ml.grid";
  var CELL_SPACE = "mc.";
  var CELL_PART = /^[1-9]\.[A-Za-z][A-Za-z0-9._:-]{0,63}$/;
  var LAYOUT_OPEN = "ml.layout.active";
  var LAYOUT_WITH = "ml.layout.with";
  var LAYOUT_AUTOSAVE = "ml.layout.autosave";
  var LAYOUT_SAVED = ["ml.layout.base", "ml.layout.gridbase", "ml.layout.rebase"];
  var CHART_HERE = ["ml.flow.collapsed", "ml.flow.h", "ml.flow.ratio"];
  var isTabSetting = (key) => !!key && (key === GRID_KEY || key.startsWith(CELL_SPACE) || key === LAYOUT_OPEN || key === LAYOUT_WITH);
  var isRec = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  var parsed = (raw) => {
    try {
      const o = raw ? JSON.parse(raw) : null;
      return isRec(o) ? o : null;
    } catch {
      return null;
    }
  };
  var bytes = (text) => new TextEncoder().encode(JSON.stringify(text)).length;
  function settingsOf(ids, chartTabs, keys, get) {
    const grid = parsed(get(GRID_KEY)), own = isRec(grid?.tabs) ? grid.tabs : {}, out = {};
    const { tabs: _tabs, ...top } = grid || {};
    for (const id of ids) {
      const { at: _at, ...g } = isRec(own[id]) ? own[id] : chartTabs.has(id) ? top : {};
      const c = {}, space = `${CELL_SPACE}${id}.`;
      for (const key of keys) if (key.startsWith(space) && CELL_PART.test(key.slice(space.length))) {
        const v = get(key);
        if (v !== null) c[key.slice(space.length)] = v;
      }
      const one = { ...Object.keys(g).length ? { g } : {}, ...Object.keys(c).length ? { c: Object.fromEntries(Object.entries(c).sort(([a], [b]) => a < b ? -1 : 1)) } : {} };
      if (Object.keys(one).length) out[id] = one;
    }
    return out;
  }
  var LAYOUT_ID = /^lay_[0-9a-f]{32}$/;
  var BESIDE = [LAYOUT_WITH, LAYOUT_AUTOSAVE, ...CHART_HERE];
  function layoutOpen(get) {
    const a = parsed(get(LAYOUT_OPEN));
    if (!a || typeof a.id !== "string" || !LAYOUT_ID.test(a.id) || typeof a.name !== "string") return null;
    const set = {};
    for (const key of BESIDE) {
      const v = get(key);
      if (v !== null) set[key] = v;
    }
    return { id: a.id, name: a.name, set };
  }
  function layoutBack(a) {
    if (a.lay === void 0) return [];
    const saved = LAYOUT_SAVED.map((key) => [key, null]);
    if (!a.lay) return [[LAYOUT_OPEN, null], [LAYOUT_WITH, null], ...saved];
    const { id, name, set } = a.lay;
    return [[LAYOUT_OPEN, JSON.stringify({ id, name })], ...BESIDE.map((key) => [key, typeof set[key] === "string" ? set[key] : null]), ...saved];
  }
  function accountText(tabs, active, on, set, at, lay = null, max = ACCOUNT_BYTES) {
    const mid = Math.max(0, tabs.findIndex((t) => t.id === active));
    const near = tabs.map((t, i) => [t.id, Math.abs(i - mid)]).sort((a, b) => a[1] - b[1]).map(([id]) => id).filter((id) => set[id]);
    for (let n = near.length; ; n--) {
      const kept = new Set(near.slice(0, n));
      const text = JSON.stringify({ v: 1, at, on, active, tabs, lay, set: Object.fromEntries(tabs.filter((t) => kept.has(t.id)).map((t) => [t.id, set[t.id]])) });
      if (n === 0 || bytes(text) <= max) return text;
    }
  }
  function readAccount(text) {
    const o = parsed(text);
    if (!o || o.v !== 1 || !Array.isArray(o.tabs)) return null;
    return {
      v: 1,
      at: Number.isFinite(o.at) ? o.at : 0,
      on: o.on === true,
      active: typeof o.active === "string" ? o.active : null,
      tabs: o.tabs.filter(isRec),
      set: isRec(o.set) ? o.set : {},
      ...o.lay === null ? { lay: null } : isRec(o.lay) && typeof o.lay.id === "string" && LAYOUT_ID.test(o.lay.id) && typeof o.lay.name === "string" ? { lay: { id: o.lay.id, name: o.lay.name, set: isRec(o.lay.set) ? o.lay.set : {} } } : {}
    };
  }
  function signature(text) {
    const a = readAccount(text);
    return a ? JSON.stringify([a.active, a.tabs.map(({ q: _q, f: _f, ...t }) => t), a.set, a.lay ?? null]) : "";
  }
  function settingsBack(a, ids, grid, now) {
    const out = [], was2 = parsed(grid) || {}, tabs = isRec(was2.tabs) ? { ...was2.tabs } : {};
    let arranged = false;
    for (const id of ids) {
      const s = a.set[id];
      if (!TAB_ID.test(id) || !isRec(s)) continue;
      if (isRec(s.g)) {
        tabs[id] = { ...s.g, at: now };
        arranged = true;
      }
      if (isRec(s.c)) {
        for (const [part, v] of Object.entries(s.c)) if (CELL_PART.test(part) && typeof v === "string") out.push([`${CELL_SPACE}${id}.${part}`, v]);
      }
    }
    if (arranged) out.push([GRID_KEY, JSON.stringify({ ...was2, tabs })]);
    return out;
  }
  function accountPage(text, opens, own = null) {
    const a = readAccount(text), here = readAccount(own);
    if (!a?.on) return null;
    const open = (tabs) => tabs.filter((t2) => typeof t2.page === "string" && opens(t2.page));
    const mine = open(a.tabs), t = open(here?.tabs ?? []).find((t2) => t2.id === here.active) || mine.find((t2) => t2.id === a.active) || mine[0];
    return t ? { page: t.page, sym: typeof t.sym === "string" ? t.sym : null } : null;
  }

  // shared/alert-open.ts
  var chartsOf = (grid) => grid && typeof grid.a === "string" ? +(/^[1-9]/.exec(grid.a)?.[0] || 1) : 1;
  function chartWith(grid, ticker) {
    for (let k = 0, n = chartsOf(grid); n > 1 && k < n; k++) if (grid.cells?.[k]?.s === ticker) return k;
    return null;
  }
  function tabTicker(ask, get) {
    try {
      if (!ask.layout || JSON.parse(get("ml.layout.active") || "null")?.id !== ask.layout) return ask.ticker;
      const grid = JSON.parse(get("ml.layout.gridbase") || "null"), own = grid?.cells?.[0]?.s;
      return chartWith(grid, ask.ticker) && typeof own === "string" && TICKER.test(own) ? own : ask.ticker;
    } catch {
      return ask.ticker;
    }
  }
  var HAND = "edgeAlert";
  var HAND_MESSAGE = "alert-chart";
  var TICKER = /^[A-Z0-9]{1,12}$/;
  var LAYOUT = /^lay_[0-9a-f]{32}$/;
  var TF = /^(?:\d{1,2}[mh]|[DWM])$/;
  var terminalTf = (tf) => ({ "1D": "D", "1W": "W", "1M": "M" })[tf] || tf;
  var isRec2 = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  function layoutOf(conditions) {
    const all = Array.isArray(conditions) ? conditions.filter(isRec2) : [];
    const named = [
      ...all.map((c) => isRec2(c.drawing) ? c.drawing.layout_id : null),
      ...all.flatMap((c) => Array.isArray(c.src) ? c.src.map((r) => isRec2(r) ? r.layout_id : null) : [])
    ];
    return named.find((l) => typeof l === "string" && LAYOUT.test(l)) ?? null;
  }
  function alertChart(a) {
    if (!isRec2(a) || typeof a.ticker !== "string" || !TICKER.test(a.ticker)) return null;
    const tf = typeof a.timeframe === "string" ? terminalTf(a.timeframe) : "";
    return { alert: typeof a.alert_id === "string" ? a.alert_id : "", ticker: a.ticker, tf: TF.test(tf) ? tf : null, layout: layoutOf(a.conditions) };
  }

  // shared/opening-ask.ts
  var OPENING_KEY = "ml.open.ask";
  var OPENING_URL = "/api/terminal/v1/bundle";
  var READS = 10;
  var READ = /^\/api\/[\w./?=&%,:~-]{1,400}$/;
  var HOLD_MS = 2e4;
  var TOKEN = /^[\w-]{16,200}$/;
  var readsOf = (v) => Array.isArray(v) ? [...new Set(v)].filter((u) => typeof u === "string" && READ.test(u)).slice(0, READS) : [];
  var keptOf = (raw) => {
    try {
      const o = JSON.parse(raw || "null");
      return Array.isArray(o?.asks) && o.v === 1 ? o.asks.filter((a) => Array.isArray(a) && typeof a[0] === "string" && typeof a[1] === "string").map((a) => [a[0], a[1], readsOf(a[2])]) : [];
    } catch {
      return [];
    }
  };
  function keptAsk(raw, tab, ticker = null) {
    const [, body, reads] = keptOf(raw).find((a) => a[0] === tab) ?? [];
    if (!body) return null;
    try {
      const o = JSON.parse(body);
      return typeof o?.ticker === "string" && (!ticker || o.ticker === ticker) ? { body, reads } : null;
    } catch {
      return null;
    }
  }
  function keptToken(raw) {
    try {
      const t = JSON.parse(raw || "null")?.token;
      return typeof t === "string" && TOKEN.test(t) ? t : "";
    } catch {
      return "";
    }
  }
  function pageKey(src) {
    const path = src.replace(/^(?:[a-z][a-z0-9+.-]*:)?\/\/[^/?#]*/i, "").split(/[?#]/)[0];
    return path.startsWith("/") ? "@" + path : "";
  }
  var AHEAD = "ahead";
  var withAhead = (src) => `${src}${src.includes("?") ? "&" : "?"}${AHEAD}=1`;
  function keptReads(raw, src) {
    const key = pageKey(src);
    return key ? keptOf(raw).find((a) => a[0] === key)?.[2] ?? [] : [];
  }
  function keptHere(src, w = typeof window === "undefined" ? null : window) {
    try {
      return keptReads(w.localStorage.getItem(OPENING_KEY), src);
    } catch {
      return [];
    }
  }
  var held = /* @__PURE__ */ new Map();
  var sendHeld = (what, url, init, f, now) => {
    const ctl = new AbortController();
    held.get(what)?.end();
    held.set(what, { at: now(), end: () => ctl.abort(), answer: f(url, { credentials: "same-origin", signal: ctl.signal, ...init }).then((r) => r.ok ? r : null, () => null) });
  };
  function askOpening(ask, csrf, f = (...a) => fetch(...a), now = () => Date.now()) {
    dropOpening();
    sendHeld(ask.body, OPENING_URL, { method: "POST", body: ask.body, headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf } }, f, now);
    for (const url of readsOf(ask.reads)) sendHeld(url, url, {}, f, now);
    setTimeout(() => dropOpening(now() - HOLD_MS), HOLD_MS + 100);
  }
  function askReads(reads, f = (...a) => fetch(...a), now = () => Date.now()) {
    const urls = readsOf(reads);
    for (const url of urls) sendHeld(url, url, {}, f, now);
    if (urls.length) setTimeout(() => dropOpening(now() - HOLD_MS), HOLD_MS + 100);
    return urls.length > 0;
  }
  function takeOpening(what, signal, now = () => Date.now()) {
    const h = held.get(what);
    if (!h || now() - h.at > HOLD_MS) return null;
    held.delete(what);
    if (signal?.aborted) h.end();
    else signal?.addEventListener("abort", h.end, { once: true });
    return h.answer;
  }
  function copyOpening(url, now = () => Date.now()) {
    const h = held.get(url);
    return h && now() - h.at <= HOLD_MS ? h.answer.then((r) => r ? r.clone() : null) : null;
  }
  function dropOpening(before = Infinity) {
    for (const [what, h] of held) if (h.at <= before) {
      held.delete(what);
      h.end();
    }
  }
  var HELD = "data-held";
  var GO = "edge-go";
  function letGo(f) {
    f.removeAttribute(HELD);
    try {
      const w = f.contentWindow;
      w.dispatchEvent(new w.Event(GO));
    } catch {
    }
  }

  // shared/instrument-code.ts
  var IDX_CODE = /^[A-Z0-9]{1,12}$/;
  var ASSET_CODE = /^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$/;
  var isInstrumentCode = (s) => typeof s === "string" && (IDX_CODE.test(s) || ASSET_CODE.test(s));
  var isAssetCode = (s) => typeof s === "string" && ASSET_CODE.test(s);
  var codeText = (code) => code.slice(code.indexOf(":") + 1);

  // shared/instruments.ts
  var HOME_MARKET = "IDX";
  var BOND_MARKET = "Fixed income";
  var OTHER_MARKET = "Other";
  var pairText = (pair) => typeof pair === "string" ? codeText(pair) : "";
  var MOST_DECIMALS = 15;
  var decimalsOf = (n) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MOST_DECIMALS ? n : null;
  var logoVersions = (rows) => Object.fromEntries(rows.filter((r) => r.sha256).map((r) => [r.ticker, String(r.sha256).slice(0, 12)]));
  var typeWord = (t) => t === "stock" || !t ? "Equity" : t[0].toUpperCase() + t.slice(1);
  var detail = (i) => i && i !== "common" && i !== "Undefined" ? String(i).toUpperCase() : "";
  var sectorOf = (t) => t.sector && t.sector !== "Undefined" ? t.sector : detail(t.instrument) || (t.type === "index" ? "Index" : "Other");
  function instrumentsOf(tickers, bonds, assets = []) {
    const named = (r) => typeof r?.ticker === "string";
    return [
      ...tickers.filter(named).map((t) => ({ ticker: t.ticker, name: t.name || t.ticker, sector: sectorOf(t), market: `${HOME_MARKET} · ${detail(t.instrument) || typeWord(t.type)}`, group: HOME_MARKET })),
      ...bonds.filter(named).map((b) => ({ ticker: b.ticker, name: b.name || b.ticker, sector: BOND_MARKET, market: BOND_MARKET, group: BOND_MARKET, ...b.country ? { place: String(b.country) } : {} })),
      ...assets.filter((a) => isAssetCode(a?.ticker)).map((a) => {
        const symbol = a.symbol || codeText(a.ticker), market = a.market || OTHER_MARKET, decimals = decimalsOf(a.price_decimals);
        return {
          ticker: a.ticker,
          name: a.name || symbol,
          sector: market,
          market,
          group: market,
          ...a.venue ? { place: String(a.venue) } : {},
          label: pairText(a.pair) || symbol,
          symbol,
          ...decimals === null ? {} : { decimals }
        };
      })
    ];
  }
  var tickerText = (i) => i.label || i.ticker;
  function findInstruments(rows, query, read) {
    const q = query.trim().toLowerCase();
    if (!q) return [...rows];
    const rank = (i) => {
      const t = tickerText(i).toLowerCase(), own = i.symbol?.toLowerCase();
      if (t === q || own === q) return 0;
      if (own?.startsWith(q) || t.startsWith(q)) return 1;
      if (` ${i.name.toLowerCase()}`.includes(` ${q}`)) return 2;
      return `${t} ${own || ""} ${i.name} ${i.sector} ${i.market || ""} ${i.place || ""}`.toLowerCase().includes(q) ? 3 : 4;
    };
    return rows.map((r, i) => ({ r, i, k: rank(read(r)) })).filter((x) => x.k < 4).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.r);
  }

  // shared/roll-price.ts
  var ROLL_MS = 320;
  var TONE_MS = 900;
  var STAGGER_MS = 22;
  var STAGGER_MOST = 66;
  var LEAST_MS = 140;
  var EASE = "cubic-bezier(.22,1,.36,1)";
  function changedAt(from, to) {
    return from.length === to.length ? [...to].flatMap((ch, i) => ch === from[i] ? [] : [i]) : null;
  }
  var rollMs = (sinceMs) => Math.round(Math.min(ROLL_MS, Math.max(LEAST_MS, sinceMs * 0.8)));
  var last = /* @__PURE__ */ new WeakMap();
  var priceCells = (text) => [...text].map((ch) => `<span class="ws-c"><span>${ch}</span></span>`).join("");
  function rollPrice(px, to, up, still, now = performance.now()) {
    for (const c of px.children) settle(c);
    const was2 = px.textContent || "";
    if (was2 === to) return;
    const at = changedAt(was2, to), ms = rollMs(now - (last.get(px) ?? -Infinity));
    last.set(px, now);
    px.setAttribute("aria-label", to);
    if (at === null) px.innerHTML = priceCells(to);
    const cells = [...px.children], css = getComputedStyle(px), tone = css.getPropertyValue(up ? "--green" : "--red").trim(), ink = css.color;
    (at ?? cells.map((_, i) => i)).forEach((i, k) => {
      const cell = cells[i], ch = cell.firstElementChild;
      ch.textContent = to[i];
      if (still || typeof ch.animate !== "function") return;
      ch.animate([{ color: tone }, { color: tone, offset: 0.4 }, { color: ink }], { duration: TONE_MS, easing: "ease-out" });
      if (at === null) return;
      const old = document.createElement("span"), y = up ? 100 : -100, time = { duration: ms, delay: Math.min(k * STAGGER_MS, STAGGER_MOST), easing: EASE };
      old.className = "ws-was";
      old.setAttribute("aria-hidden", "true");
      old.dataset.was = was2[i];
      cell.classList.add("ws-roll");
      cell.append(old);
      old.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${-y}%)`, opacity: 0 }], { ...time, fill: "both" });
      ch.animate([{ transform: `translateY(${y}%)`, opacity: 0.2 }, { transform: "none", opacity: 1 }], { ...time, fill: "backwards" }).finished.then(() => {
        if (old.isConnected) {
          old.remove();
          cell.classList.remove("ws-roll");
        }
      }, () => {
      });
    });
  }
  function settle(cell) {
    const old = cell.querySelector(".ws-was");
    if (old) {
      old.remove();
      cell.classList.remove("ws-roll");
    }
    for (const a of cell.firstElementChild?.getAnimations?.() || []) a.cancel();
  }

  // shared/sse.ts
  function sseEvents(buffer) {
    const events = [];
    const text = buffer.replace(/\r\n?/g, "\n");
    let start = 0, end;
    while ((end = text.indexOf("\n\n", start)) >= 0) {
      let event = "message", id;
      const data = [];
      for (const line of text.slice(start, end).split("\n")) {
        if (!line || line.startsWith(":")) continue;
        const at = line.indexOf(":"), name = at < 0 ? line : line.slice(0, at);
        const value = at < 0 ? "" : line.slice(at + 1).replace(/^ /, "");
        if (name === "event") event = value;
        else if (name === "data") data.push(value);
        else if (name === "id") id = value;
      }
      if (data.length) events.push({ event, data: data.join("\n"), ...id !== void 0 ? { id } : {} });
      start = end + 2;
    }
    return { events, rest: text.slice(start) };
  }
  var LIMITED_MS = 3e4;
  function retryAfterMs(res) {
    const s = Number(res.headers.get("Retry-After"));
    return Number.isFinite(s) && s > 0 ? Math.min(6e5, Math.max(1e3, s * 1e3)) : LIMITED_MS;
  }

  // shared/strip-live.ts
  var WIB_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });
  var dayOfBar = (openS) => WIB_DAY.format(new Date(openS * 1e3));
  function quoteOnBars(q, bars) {
    const by = [...bars].sort((a, b) => a.b - b.b), last2 = by[by.length - 1];
    if (!last2 || !(last2.c > 0)) return null;
    const d = dayOfBar(last2.b), stored = q.s ?? q.d;
    if (d <= stored || d < q.d) return null;
    if (d === q.d) return q.c === last2.c ? q : { ...q, c: last2.c };
    const before = last2.p === null ? null : by.find((b) => b.b === last2.p) ?? null, pd = last2.p === null ? "" : dayOfBar(last2.p);
    const pc = pd === q.d && q.d <= stored ? q.c : before ? before.c : null;
    return pc && pd < d ? { d, c: last2.c, pd, pc, ...q.s ? { s: q.s } : {} } : null;
  }
  var asBar = (x) => x && x.tf === "D" && typeof x.t === "string" && Number.isFinite(x.b) && Number.isFinite(x.c) && Number.isFinite(x.seq) ? { t: x.t, b: x.b, c: x.c, p: Number.isInteger(x.p) ? x.p : null, seq: x.seq } : null;
  var TABS_URL = "/api/v1/live/bars?tf=D&for=tabs&tickers=";
  var FIRST_MS = 2e3;
  var MOST_MS = 6e4;
  var StripLive = class {
    constructor(on, ask = (url, init) => fetch(url, init), sleep = (ms, signal) => new Promise((done) => {
      const t = setTimeout(done, ms);
      signal.addEventListener("abort", () => {
        clearTimeout(t);
        done();
      }, { once: true });
    })) {
      this.on = on;
      this.ask = ask;
      this.sleep = sleep;
      __publicField(this, "names", "");
      __publicField(this, "ctl", null);
      __publicField(this, "refused", false);
      __publicField(this, "bars", /* @__PURE__ */ new Map());
    }
    /** the tickers of the tabs behind the one shown, none for no stream. A stock's code goes first: the first name's source says whether there
        is a stream at all, and the exchange's is every account's */
    want(tickers) {
      const names = this.refused ? "" : [...new Set(tickers)].sort((a, b) => Number(a.includes(":")) - Number(b.includes(":")) || (a < b ? -1 : 1)).join(",");
      if (names === this.names) return;
      this.stop();
      this.names = names;
      if (names) void this.run(names, this.ctl = new AbortController());
    }
    /** what the stream last gave of a ticker (a tab that is no longer the one shown takes it) */
    held(ticker) {
      return [...this.bars.get(ticker)?.values() || []];
    }
    stop() {
      this.ctl?.abort();
      this.ctl = null;
      this.names = "";
    }
    /** the account changed: a refusal of the last one says nothing of this one */
    again() {
      this.refused = false;
    }
    async run(names, ctl) {
      let wait = FIRST_MS;
      while (!ctl.signal.aborted) {
        let pause = wait;
        try {
          const res = await this.ask(TABS_URL + encodeURIComponent(names), { signal: ctl.signal, credentials: "same-origin", cache: "no-store", headers: { Accept: "text/event-stream" } });
          if (ctl.signal.aborted) return;
          if (res.status === 401 || res.status === 403 || res.status === 404) {
            this.refused = true;
            this.stop();
            return;
          }
          if (res.ok && res.body) {
            const ended = await this.read(res.body, ctl.signal);
            if (ctl.signal.aborted) return;
            if (ended === "signed_out") {
              this.refused = true;
              this.stop();
              return;
            }
            if (ended === "renew") {
              wait = FIRST_MS;
              continue;
            }
          } else if (res.status === 429) pause = retryAfterMs(res);
        } catch {
          if (ctl.signal.aborted) return;
        }
        await this.sleep(pause + Math.random() * 500, ctl.signal);
        wait = Math.min(MOST_MS, wait * 2);
      }
    }
    async read(body, signal) {
      const reader = body.getReader(), text = new TextDecoder();
      let buffer = "";
      try {
        for (; ; ) {
          const { value, done } = await reader.read();
          if (done || signal.aborted) return "";
          const got = sseEvents(buffer + text.decode(value, { stream: true }));
          buffer = got.rest;
          for (const e of got.events) {
            let data;
            try {
              data = JSON.parse(e.data);
            } catch {
              continue;
            }
            if (e.event === "end") return typeof data?.reason === "string" ? data.reason : "renew";
            if (e.event === "snapshot" || e.event === "bars") this.take(e.event === "snapshot" ? data?.bars : data, e.event === "snapshot");
          }
        }
      } finally {
        reader.cancel().catch(() => {
        });
      }
    }
    take(raw, whole) {
      const changed = /* @__PURE__ */ new Set();
      if (whole) this.bars.clear();
      for (const x of Array.isArray(raw) ? raw : []) {
        const b = asBar(x);
        if (!b) continue;
        const held2 = this.bars.get(b.t) || this.bars.set(b.t, /* @__PURE__ */ new Map()).get(b.t), old = held2.get(b.b);
        if (old && old.seq >= b.seq) continue;
        held2.set(b.b, b);
        if (!old || old.c !== b.c) changed.add(b.t);
      }
      for (const t of changed) this.on(t, this.held(t));
    }
  };

  // shared/seen.ts
  var frames = () => {
    const out = [];
    try {
      for (let w = window; w !== w.parent; w = w.parent) {
        const f = w.frameElement;
        if (!f) break;
        out.push(f);
      }
    } catch {
    }
    return out;
  };
  var around = null;
  var holders = () => around ?? (around = typeof window === "undefined" ? [] : frames());
  function seen() {
    return typeof document === "undefined" || document.visibilityState !== "hidden" && !holders().some((f) => f.hasAttribute("inert"));
  }
  var listeners = /* @__PURE__ */ new Set();
  var was = true;
  var watching = false;
  function look() {
    const on = seen();
    if (on === was) return;
    was = on;
    for (const fn of [...listeners]) try {
      fn(on);
    } catch (e) {
      console.error("a page shown again or put away", e);
    }
  }
  function onSeen(fn) {
    if (!watching && typeof document !== "undefined") {
      watching = true;
      was = seen();
      document.addEventListener("visibilitychange", look);
      if (typeof MutationObserver !== "undefined") for (const f of holders()) new MutationObserver(look).observe(f, { attributes: true, attributeFilter: ["inert"] });
    }
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  // shared/workspace-tabs.ts
  var MAX_TABS = 8;
  var KEPT_LOADED = MAX_TABS;
  var RECENT_MAX = 10;
  var RECENT_SHOWN = 8;
  var RESULTS_SHOWN = 8;
  var PRICE_KEEP_MS = 6e4;
  var UNSEEN_REST_MS = 6e4;
  var NEW = "new";
  var SHELL_KEYS = { KeyT: "new tab", KeyW: "close the tab" };
  var TICKER2 = { test: (s) => isInstrumentCode(s) };
  var DAY = /^\d{4}-\d{2}-\d{2}$/;
  var ID_CHARS = 8;
  function randomTabId(bytes2 = (n) => {
    const a = new Uint8Array(n);
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") return crypto.getRandomValues(a);
    for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    return a;
  }) {
    return "t" + Array.from(bytes2(ID_CHARS), (b) => (b % 36).toString(36)).join("");
  }
  function validQuote(q) {
    const x = q;
    return x && typeof x.d === "string" && DAY.test(x.d) && typeof x.pd === "string" && DAY.test(x.pd) && x.pd < x.d && Number.isFinite(x.c) && x.c > 0 && Number.isFinite(x.pc) && x.pc > 0 ? { d: x.d, c: x.c, pd: x.pd, pc: x.pc, ...typeof x.s === "string" && DAY.test(x.s) ? { s: x.s } : {} } : null;
  }
  function validFace(f) {
    const x = f;
    if (!x || typeof x !== "object" || typeof x.label !== "string" || !/^[^\s<>&"'\\]{1,24}$/.test(x.label)) return null;
    return {
      label: x.label,
      ...Number.isInteger(x.decimals) && x.decimals >= 0 && x.decimals <= 15 ? { decimals: x.decimals } : {},
      ...typeof x.logo === "string" && /^[0-9a-f]{8,64}$/.test(x.logo) ? { logo: x.logo } : {}
    };
  }
  var Workspace = class {
    constructor(known, symbolic, now = () => Date.now(), newId = () => randomTabId()) {
      this.known = known;
      this.symbolic = symbolic;
      this.now = now;
      this.newId = newId;
      __publicField(this, "tabs", []);
      __publicField(this, "active", null);
      __publicField(this, "sel", /* @__PURE__ */ new Set());
      __publicField(this, "anchor", null);
      __publicField(this, "recent", []);
      __publicField(this, "used", /* @__PURE__ */ new Map());
      __publicField(this, "clock", 0);
    }
    /** a new tab's id (UD440 B: random, so unique across windows), never one a tab of this window holds */
    id() {
      for (let i = 0; i < 64; i++) {
        const id2 = this.newId();
        if (TAB_ID.test(id2) && !this.get(id2)) return id2;
      }
      let id;
      do
        id = randomTabId();
      while (this.get(id));
      return id;
    }
    get(id) {
      return this.tabs.find((t) => t.id === id) || null;
    }
    get current() {
      return this.get(this.active);
    }
    get full() {
      return this.tabs.length >= MAX_TABS;
    }
    index(id) {
      return this.tabs.findIndex((t) => t.id === id);
    }
    symOf(page, sym) {
      return this.symbolic(page) && sym && TICKER2.test(sym) ? sym : null;
    }
    order() {
      this.tabs.sort((a, b) => Number(b.pinned) - Number(a.pinned));
    }
    // stable: pinned first, own order kept
    /** a tab already showing this page (and this ticker, when one is given; any ticker of the page when `sym` is null) */
    find(page, sym) {
      const same = (t) => t.page === page && (sym === null || t.sym === this.symOf(page, sym));
      const cur = this.current;
      return cur && same(cur) ? cur : this.tabs.find(same) || null;
    }
    remember(page, sym) {
      if (page === NEW || !this.known(page)) return;
      sym = this.symOf(page, sym);
      const f = sym ? this.faceFor(sym) : void 0;
      this.recent = [{ page, sym, at: this.now(), ...f ? { f } : {} }, ...this.recent.filter((r) => !(r.page === page && r.sym === sym))].slice(0, RECENT_MAX);
    }
    /** how an instrument is written, from any tab or entry that says it */
    faceFor(sym) {
      return this.tabs.find((t) => t.sym === sym && t.f)?.f ?? this.recent.find((r) => r.sym === sym && r.f)?.f;
    }
    /** the Terminal of the tab said how `sym` is written; false when nothing changed. A part it does not send (its logo list is
        not here yet) stays as it was; every tab and entry of the instrument takes it */
    face(id, sym, said) {
      const t = this.get(id), v = validFace(said);
      if (!t || !v || t.sym !== sym || !this.symbolic(t.page)) return false;
      let changed = false;
      for (const x of [...this.tabs, ...this.recent]) if (x.sym === sym) {
        const f = { ...x.f, ...v };
        if (x.f && x.f.label === f.label && x.f.decimals === f.decimals && x.f.logo === f.logo) continue;
        x.f = f;
        changed = true;
      }
      return changed;
    }
    /** a new tab after `after` (the active tab by default; the end when null), never among the pinned; null when full */
    open(page, sym = null, after = this.active, focus = true) {
      if (this.full || page !== NEW && !this.known(page)) return null;
      const t = { id: this.id(), page, sym: this.symOf(page, sym), pinned: false }, f = t.sym ? this.faceFor(t.sym) : void 0;
      if (f) t.f = f;
      const at = after ? this.index(after) + 1 : this.tabs.length;
      this.tabs.splice(Math.max(at <= 0 ? this.tabs.length : at, this.tabs.filter((x) => x.pinned).length), 0, t);
      this.remember(t.page, t.sym);
      if (focus) this.activate(t.id);
      return t;
    }
    /** the tab shows another page (the rail, a new tab's choice) */
    navigate(id, page, sym = null) {
      const t = this.get(id);
      if (!t || page !== NEW && !this.known(page)) return false;
      if (t.page !== page || t.sym !== this.symOf(page, sym)) delete t.q;
      if (t.page !== page) delete t.from;
      t.page = page;
      t.sym = this.symOf(page, sym);
      this.dress(t);
      this.remember(t.page, t.sym);
      return true;
    }
    /** the Terminal of the tab moved to another ticker (it says so after a choice) */
    follow(id, sym) {
      const t = this.get(id);
      if (!t || !this.symbolic(t.page) || !TICKER2.test(sym) || t.sym === sym) return false;
      t.sym = sym;
      delete t.q;
      this.dress(t);
      this.remember(t.page, sym);
      return true;
    }
    /** a tab on another instrument is written as that one is, when a tab or an entry already says how */
    dress(t) {
      delete t.f;
      const f = t.sym ? this.faceFor(t.sym) : void 0;
      if (f) t.f = f;
    }
    /** the Terminal of the tab sent its last close for `sym`; false when nothing changed (another ticker, the same figures) */
    quote(id, sym, q) {
      const t = this.get(id), v = validQuote(q);
      if (!t || !v || t.sym !== sym || !this.symbolic(t.page)) return false;
      if (t.q && t.q.d === v.d && t.q.c === v.c && t.q.pd === v.pd && t.q.pc === v.pc && t.q.s === v.s) return false;
      t.q = v;
      return true;
    }
    /** a click: `only` selects the tab alone; `toggle` (Ctrl/Cmd) adds or removes it; `range` (Shift) selects from the anchor */
    activate(id, how = "only") {
      if (!this.get(id)) return;
      if (how === "toggle" && this.sel.has(id) && this.sel.size > 1) {
        this.sel.delete(id);
        if (this.active === id) {
          const next = [...this.sel].pop();
          this.active = next;
          this.touch(next);
        }
        return;
      }
      if (how === "toggle") {
        this.sel.add(id);
        this.anchor = id;
      } else if (how === "range" && this.anchor && this.get(this.anchor)) {
        const a = this.index(this.anchor), b = this.index(id);
        this.sel = new Set(this.tabs.slice(Math.min(a, b), Math.max(a, b) + 1).map((t) => t.id));
      } else {
        this.sel = /* @__PURE__ */ new Set([id]);
        this.anchor = id;
      }
      this.active = id;
      this.touch(id);
    }
    touch(id) {
      this.used.set(id, ++this.clock);
    }
    /** the tabs a command acts on: the selection when the tab is in it, else the tab alone; in the strip's order */
    targets(id) {
      const ids = this.sel.has(id) && this.sel.size > 1 ? [...this.sel] : [id];
      return ids.filter((i) => this.get(i)).sort((a, b) => this.index(a) - this.index(b));
    }
    /** closes tabs; the tab beside the active one takes its place; closing the last leaves one new tab */
    close(ids) {
      const was2 = this.active ? this.index(this.active) : 0;
      for (const id of ids) {
        const i = this.index(id);
        if (i < 0) continue;
        this.remember(this.tabs[i].page, this.tabs[i].sym);
        this.tabs.splice(i, 1);
        this.used.delete(id);
        this.sel.delete(id);
      }
      if (!this.tabs.length) {
        this.active = null;
        this.open(NEW, null, null);
        return;
      }
      if (!this.get(this.active)) this.activate(this.tabs[Math.min(was2, this.tabs.length - 1)].id);
      else this.sel = /* @__PURE__ */ new Set([this.active]);
    }
    /** a copy of each tab right after it, as many as there is room for; the last copy becomes active. Returns the count.
        UD439 B: each copy names its source (`from`), so it takes the source's own settings; a copy of a copy that has not
        taken its settings yet names the first source (the copy has no settings of its own yet, and its source's have not
        changed: a page of their kind that loads takes the waiting copies first, UD446 B). */
    duplicate(ids) {
      let last2 = null, n = 0;
      for (const id of ids) {
        const t = this.get(id);
        if (!t || this.full) continue;
        const c = { id: this.id(), page: t.page, sym: t.sym, pinned: t.pinned, ...t.q ? { q: { ...t.q } } : {}, ...t.f ? { f: { ...t.f } } : {}, from: t.from || t.id };
        this.tabs.splice(this.index(id) + 1, 0, c);
        last2 = c;
        n++;
      }
      if (last2) this.activate(last2.id);
      return n;
    }
    /** a copy has taken its source's settings (its page has loaded once, or a page of its kind took them for it, UD446 B)
        and is its own tab from now on (UD439 B); false when the tab named no source */
    started(id) {
      const t = this.get(id);
      if (!t?.from) return false;
      delete t.from;
      return true;
    }
    pin(ids, on) {
      for (const id of ids) {
        const t = this.get(id);
        if (t) t.pinned = on;
      }
      if (on) {
        const moved = ids.map((i) => this.get(i)).filter(Boolean);
        this.tabs = [...moved, ...this.tabs.filter((t) => !moved.includes(t))];
      }
      this.order();
    }
    /** drags tabs before or after another of the same kind (pinned or not); false when the move is not allowed */
    move(ids, target, before) {
      const to = this.get(target), moving = ids.map((i) => this.get(i)).filter((t) => t && t.pinned === to?.pinned);
      if (!to || !moving.length || moving.includes(to)) return false;
      this.tabs = this.tabs.filter((t) => !moving.includes(t));
      const at = this.index(target) + (before ? 0 : 1);
      this.tabs.splice(at, 0, ...moving);
      this.order();
      return true;
    }
    /** the copies still waiting for their source's settings (UD446 B), of page `page` (any page when null) */
    waiting(page = null) {
      return this.tabs.filter((t) => t.from && (page === null || t.page === page));
    }
    /** the tabs of `loaded` (those whose page is loaded) that may take the waiting copies of `page`: the tabs showing that
        page, the copies' sources first, then the strip's order */
    hostsFor(page, loaded) {
      const from = new Set(this.waiting(page).map((t) => t.from));
      const ok = new Set(loaded);
      return this.tabs.filter((t) => t.page === page && ok.has(t.id)).sort((a, b) => Number(from.has(b.id)) - Number(from.has(a.id))).map((t) => t.id);
    }
    /** the tabs whose page stays loaded: the active one and the ones used last, KEPT_LOADED at most (every tab since UD202;
        a new tab has no page) */
    loaded() {
      const pages = this.tabs.filter((t) => t.page !== NEW);
      const by = (t) => t.id === this.active ? Infinity : this.used.get(t.id) || 0;
      return new Set(pages.sort((a, b) => by(b) - by(a)).slice(0, KEPT_LOADED).map((t) => t.id));
    }
    save() {
      return { v: 1, tabs: this.tabs.map((t) => ({ ...t, ...t.q ? { q: { ...t.q } } : {} })), active: this.active, recent: this.recent.slice() };
    }
    /** restores a saved workspace, dropping what is not valid now (an unknown page, a bad ticker, extra tabs) */
    restore(saved) {
      const s = saved;
      if (!s || s.v !== 1 || !Array.isArray(s.tabs)) return false;
      const seen2 = /* @__PURE__ */ new Set();
      this.tabs = s.tabs.filter((t) => t && typeof t.id === "string" && TAB_ID.test(t.id) && !seen2.has(t.id) && seen2.add(t.id) && typeof t.page === "string" && (t.page === NEW || this.known(t.page))).slice(0, MAX_TABS).map((t) => {
        const tab = { id: t.id, page: t.page, sym: this.symOf(t.page, typeof t.sym === "string" ? t.sym : null), pinned: t.pinned === true };
        const q = tab.sym ? validQuote(t.q) : null, f = tab.sym ? validFace(t.f) : null;
        const from = typeof t.from === "string" && TAB_ID.test(t.from) && t.from !== t.id ? t.from : null;
        return { ...tab, ...q ? { q } : {}, ...f ? { f } : {}, ...from ? { from } : {} };
      });
      this.order();
      this.recent = (Array.isArray(s.recent) ? s.recent : []).filter((r) => r && typeof r.page === "string" && this.known(r.page) && Number.isFinite(r.at)).slice(0, RECENT_MAX).map((r) => {
        const sym = this.symOf(r.page, typeof r.sym === "string" ? r.sym : null), f = sym ? validFace(r.f) : null;
        return { page: r.page, sym, at: r.at, ...f ? { f } : {} };
      });
      const active = this.get(typeof s.active === "string" ? s.active : null) || this.tabs[0];
      if (active) this.activate(active.id);
      return this.tabs.length > 0;
    }
  };
  function search(q, pages, insts, tickerPage, limit = RESULTS_SHOWN) {
    const n = q.trim().toLowerCase();
    if (!n) return [];
    const words = n.split(/\s+/);
    const pageHit = (p) => words.some((w) => w.length >= 3 && (p.key.toLowerCase().startsWith(w) || p.name.toLowerCase().split(/\s+/).some((x) => x.startsWith(w))));
    const tickers = findInstruments(insts, n, (i) => i).slice(0, limit).map((inst) => ({ kind: "ticker", page: tickerPage, inst }));
    const named = pages.filter(pageHit).filter((p) => !(p.key === tickerPage && tickers.length)).map((p) => ({ kind: "page", page: p.key }));
    return [...named, ...tickers].slice(0, limit);
  }
  var esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var X_ICON = '<svg class="ws-x-ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  var PLUS_ICON = '<svg class="ws-x-ic ws-plus-ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
  var SEARCH_ICON = '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2L17 17"/></svg>';
  var fill = (s, n) => s.replace("{n}", String(n));
  var STALE_ICON = '<svg class="ws-stale" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.46-3.54M13 3v3h-3"/></svg>';
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var SMALL_DIGITS = 6;
  var priceText = (v, decimals) => {
    const a = Math.abs(v);
    if (decimals !== void 0) return v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    if (a > 0 && a < 1) return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: Math.min(20, SMALL_DIGITS - 1 - Math.floor(Math.log10(a))) });
    return v.toLocaleString("en-US", Number.isInteger(v) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  var dayText = (d) => {
    const [y, m, x] = d.split("-").map(Number);
    return `${WD[new Date(Date.UTC(y, m - 1, x)).getUTCDay()]} ${x} ${MON[m - 1]} ${y}`;
  };
  function changeOf(q, decimals) {
    const abs = q.c - q.pc, pct = abs / q.pc * 100, r = Math.round(pct * 100) / 100;
    const dir = r > 0 ? "up" : r < 0 ? "down" : "flat";
    const sign = (v) => v > 0 ? "+" : v < 0 ? "−" : "";
    return {
      dir,
      arrow: `${dir === "up" ? "▲" : dir === "down" ? "▼" : "–"} ${Math.abs(r).toFixed(2)}%`,
      abs: `${sign(abs)}${priceText(Math.abs(abs), decimals)}`,
      pct: `${sign(r)}${Math.abs(r).toFixed(2)}%`
    };
  }
  function fitQuotes(root) {
    root.querySelectorAll(".ws-two").forEach((row) => {
      const parts = [...row.querySelectorAll("[data-hide]")].sort((a, b) => +a.dataset.hide - +b.dataset.hide);
      parts.forEach((p) => {
        p.hidden = false;
      });
      const fits = () => row.scrollWidth <= row.clientWidth + 0.5;
      for (const p of parts) {
        if (fits()) break;
        p.hidden = true;
      }
      for (const p of parts) if (p.hidden) {
        p.hidden = false;
        if (!fits()) p.hidden = true;
      }
    });
  }
  function roomForNames(root) {
    const rows = [...root.querySelectorAll(".ws-tab")].map((tab) => [tab, tab.querySelector(".ws-st")?.offsetWidth ?? 0]);
    for (const [tab, w] of rows) if (w) tab.style.setProperty("--ws-st", `${w}px`);
  }
  var early = null;
  function hostOf(doc) {
    const host = doc.createElement("div");
    host.className = "app edge-ws";
    host.setAttribute("data-ws", "off");
    host.innerHTML = '<div class="ws-strip"></div><div class="ws-stage"></div>';
    doc.body.appendChild(host);
    return host;
  }
  function tabAtLoad(saved, page, sym) {
    try {
      const m = new Workspace(() => true, (p) => p === page);
      if (!saved || !m.restore(JSON.parse(saved))) return null;
      const t = m.find(page, sym);
      return t && !t.from ? { id: t.id, sym: t.sym } : null;
    } catch {
      return null;
    }
  }
  function openEarly(tab, src, doc = document) {
    if (early || doc.querySelector(".edge-ws")) return;
    const host = hostOf(doc), frame = doc.createElement("iframe"), url = new URL(src, location.href).href;
    frame.className = "terminal-frame ws-frame";
    frame.setAttribute(HELD, "");
    frame.setAttribute("inert", "");
    frame.setAttribute("aria-hidden", "true");
    frame.src = url;
    host.querySelector(".ws-stage").appendChild(frame);
    early = { host, frame, tab, src: url };
  }
  function dropEarly() {
    if (!early) return;
    early.frame.remove();
    if (early.host.getAttribute("data-ws") === "off" && !early.host.querySelector(".ws-tabs")) early.host.remove();
    early = null;
  }
  function mount(link, doc = document) {
    const W = link.words;
    const pageInfo = (key) => link.pages().find((p) => p.key === key);
    const model = new Workspace((page) => !!pageInfo(page), (page) => page === link.tickerPage);
    const frames2 = /* @__PURE__ */ new Map();
    const frameUrl = /* @__PURE__ */ new Map();
    let shown = false, destroyed = false;
    const host = early?.host ?? hostOf(doc);
    host.querySelector(".ws-strip").innerHTML = `<div class="ws-tabs" role="tablist" aria-label="${esc(W.strip)}"></div>
    <button type="button" class="ws-add" aria-label="${esc(W.add)}" title="${esc(W.add)}">${PLUS_ICON}</button>
    <button type="button" class="ws-room-pin" data-room-pin="tabs" aria-pressed="false" aria-label="${esc(W.pinTabs)}" title="${esc(W.pinTabs)}">${link.pinIcon || ""}</button>`;
    const strip = host.querySelector(".ws-tabs"), stage = host.querySelector(".ws-stage");
    const loadBox = doc.createElement("div");
    loadBox.className = "ws-load";
    loadBox.setAttribute("role", "status");
    loadBox.hidden = true;
    stage.appendChild(loadBox);
    const starting = /* @__PURE__ */ new Set();
    const addBtn = host.querySelector(".ws-add");
    function fromAccount() {
      const a = readAccount(localStorage.getItem(ACCOUNT_KEY));
      if (!a) return null;
      const tabs = a.tabs.filter((t) => t.page === NEW || typeof t.page === "string" && !!pageInfo(t.page) && link.framed(t.page));
      for (const [settingKey, value] of settingsBack(a, tabs.map((t) => String(t.id)), localStorage.getItem(GRID_KEY), Date.now())) localStorage.setItem(settingKey, value);
      for (const [settingKey, value] of layoutBack(a)) value === null ? localStorage.removeItem(settingKey) : localStorage.setItem(settingKey, value);
      return { v: 1, tabs, active: a.active, recent: [] };
    }
    try {
      const own = localStorage.getItem(WS_KEY);
      model.restore(own ? JSON.parse(own) : fromAccount());
    } catch {
    }
    const win = "w" + randomTabId().slice(1);
    const readWs = () => {
      try {
        const o = JSON.parse(localStorage.getItem(WS_KEY) || "null");
        return o && typeof o === "object" && !Array.isArray(o) && o.v === 1 ? o : null;
      } catch {
        return null;
      }
    };
    const writeWs = (o) => {
      try {
        localStorage.setItem(WS_KEY, JSON.stringify(o));
      } catch {
      }
    };
    const openIds = () => model.tabs.map((t) => t.id);
    const persist = () => {
      writeWs({ ...model.save(), open: withOpen(readWs()?.open, win, openIds(), Date.now()) });
      accountSoon();
    };
    const beat = () => {
      if (destroyed) return;
      const was2 = readWs();
      if (was2) writeWs({ ...was2, open: withOpen(was2.open, win, openIds(), Date.now()) });
    };
    const accountNow = () => {
      const s = model.save();
      return accountText(s.tabs, s.active, shown, settingsOf(openIds(), new Set(s.tabs.filter((t) => t.page === link.tickerPage).map((t) => t.id)), Object.keys(localStorage), (settingKey) => localStorage.getItem(settingKey)), Date.now(), layoutOpen((settingKey) => localStorage.getItem(settingKey)));
    };
    let accountTimer = 0, accountSig = null;
    const keepOnAccount = (always = false) => {
      if (accountTimer) clearTimeout(accountTimer);
      accountTimer = 0;
      if (destroyed) return;
      try {
        const text = accountNow(), sig = signature(text);
        if (!always && sig === accountSig) return;
        accountSig = sig;
        localStorage.setItem(ACCOUNT_KEY, text);
        link.saved?.(false);
      } catch {
      }
    };
    const accountSoon = () => {
      if (accountTimer) clearTimeout(accountTimer);
      accountTimer = setTimeout(keepOnAccount, ACCOUNT_WAIT);
    };
    const onSetting = (e) => {
      if (isTabSetting(e.key) && e.newValue !== null) accountSoon();
    };
    addEventListener("storage", onSetting);
    const onHide = () => {
      if (accountTimer) keepOnAccount();
      link.saved?.(true);
    };
    addEventListener("pagehide", onHide);
    const leave = () => {
      const was2 = readWs();
      if (was2) writeWs({ ...was2, open: withOpen(was2.open, win, null, Date.now()) });
    };
    const beatTimer = setInterval(beat, OPEN_BEAT);
    const onShow = (e) => {
      if (e.persisted) beat();
    };
    const onVisible = () => {
      if (doc.visibilityState === "visible") beat();
    };
    addEventListener("pagehide", leave);
    addEventListener("pageshow", onShow);
    doc.addEventListener("visibilitychange", onVisible);
    doc.addEventListener("resume", beat);
    beat();
    const iconOf = (page) => page === NEW ? PLUS_ICON : pageInfo(page)?.icon || "";
    let logoVersions2 = cachedIssuerLogos();
    const noLogo = /* @__PURE__ */ new Set();
    const iconHtml = (t) => {
      const src = t.page !== link.tickerPage || !t.sym ? null : t.f?.logo && !noLogo.has(t.sym) ? issuerLogoSrc(t.sym, t.f.logo) : issuerLogoIcon(t.sym, logoVersions2, noLogo);
      return src ? `<img class="ws-tab-logo" src="${esc(src)}" alt="" data-t="${esc(t.sym)}" decoding="async">` : iconOf(t.page);
    };
    const symText = (t) => t.f?.label ?? codeText(t.sym);
    const nameOf = (t) => t.page === NEW ? W.newTab : t.sym ? `${symText(t)} · ${pageInfo(t.page)?.name || t.page}` : pageInfo(t.page)?.name || t.page;
    const fresh2 = /* @__PURE__ */ new Set();
    const stale = (t) => !!t.q && !fresh2.has(t.id);
    const quotePx = (t) => {
      const text = priceText(t.q.c, t.f?.decimals);
      return `<span class="ws-px" data-hide="1" aria-label="${esc(text)}">${priceCells(text)}</span>`;
    };
    const quoteCh = (t) => {
      const c = changeOf(t.q, t.f?.decimals);
      return `<span class="ws-ch ${c.dir}" data-hide="2">${esc(c.arrow)}</span>`;
    };
    const labelOf = (t) => t.pinned ? t.sym ? `<span class="ws-t"><b>${esc(symText(t))}</b></span>` : "" : t.page === link.tickerPage && t.sym ? `<span class="ws-t ws-two"><span class="ws-st"><b>${esc(symText(t))}</b>${t.q ? quotePx(t) : `<span class="ws-pg">${esc(pageInfo(t.page)?.name || t.page)}</span>`}</span>${t.q ? quoteCh(t) : ""}</span>${stale(t) ? STALE_ICON : ""}` : `<span class="ws-t">${t.page === NEW ? esc(W.newTab) : t.sym ? `<b>${esc(symText(t))}</b><span class="ws-pg"> · ${esc(pageInfo(t.page)?.name || t.page)}</span>` : esc(pageInfo(t.page)?.name || t.page)}</span>`;
    const titleOf = (t) => {
      let s = nameOf(t) + (t.pinned ? ` (${W.pinned})` : "");
      if (t.q && t.page === link.tickerPage) {
        const dp = t.f?.decimals, c = changeOf(t.q, dp);
        s += "\n" + W.quote.close.replace("{price}", priceText(t.q.c, dp)).replace("{date}", dayText(t.q.d)) + "\n" + W.quote.change.replace("{abs}", c.abs).replace("{pct}", c.pct).replace("{price}", priceText(t.q.pc, dp)).replace("{date}", dayText(t.q.pd)) + (stale(t) ? "\n" + W.quote.remembered : "");
      }
      return s;
    };
    function drawStrip() {
      let html = "";
      model.tabs.forEach((t, i) => {
        if (i && model.tabs[i - 1].pinned && !t.pinned) html += '<span class="ws-pin-sep" aria-hidden="true"></span>';
        const on = t.id === model.active, sel = model.sel.has(t.id) && !on;
        html += `<div class="ws-tab${on ? " on" : ""}${sel ? " sel" : ""}${t.pinned ? " pin" : ""}${stale(t) && !t.pinned ? " dim" : ""}" role="tab" tabindex="${on ? 0 : -1}" aria-selected="${on}" draggable="true"
        data-id="${t.id}" title="${esc(titleOf(t))}"><span class="ws-ic" aria-hidden="true">${iconHtml(t)}</span>${labelOf(t)}
        <button type="button" class="ws-x" data-x="${t.id}" aria-label="${esc(fill(W.close, 1).replace("{name}", nameOf(t)))}" tabindex="-1">${X_ICON}</button></div>`;
      });
      strip.innerHTML = html;
      addBtn.setAttribute("aria-disabled", String(model.full));
      addBtn.title = model.full ? fill(W.full, MAX_TABS) : W.add;
      roomForNames(strip);
      fitQuotes(strip);
      strip.querySelector(".ws-tab.on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      followPrices();
    }
    const calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
    let keepT = 0;
    const keepPrices = () => {
      keepT || (keepT = setTimeout(() => {
        keepT = 0;
        if (!destroyed) keepFigures();
      }, PRICE_KEEP_MS));
    };
    const keepFigures = () => {
      const was2 = readWs();
      if (was2 && Array.isArray(was2.tabs)) writeWs({ ...was2, tabs: was2.tabs.map((x) => {
        const t = model.get(x?.id);
        return t?.q && t.sym === x.sym ? { ...x, q: t.q } : x;
      }) });
    };
    function priceOf(sym, give) {
      let whole = false;
      for (const t of model.tabs) {
        if (t.sym !== sym || t.page !== link.tickerPage) continue;
        const was2 = t.q, q = give(was2);
        if (!q) continue;
        if (!model.quote(t.id, sym, q)) continue;
        keepPrices();
        if (!was2 || stale(t)) {
          fresh2.add(t.id);
          whole = true;
        } else if (!whole) paintQuote(t, was2);
      }
      if (whole) drawStrip();
    }
    function paintQuote(t, was2) {
      const el = strip.querySelector(`.ws-tab[data-id="${t.id}"]`), px = el?.querySelector(".ws-px"), ch = el?.querySelector(".ws-ch");
      if (!el) return;
      if (!el.matches(":hover")) el.title = titleOf(t);
      if (!px || !ch) return;
      const to = priceText(t.q.c, t.f?.decimals), wide2 = to.length !== px.textContent.length, c = changeOf(t.q, t.f?.decimals), still = !seen() || !!calm?.matches || doc.documentElement.dataset.roomTabs === "hidden";
      rollPrice(px, to, t.q.c >= was2.c, still || px.hidden);
      if (ch.textContent !== c.arrow) {
        const longer = ch.textContent.length !== c.arrow.length;
        ch.className = `ws-ch ${c.dir}`;
        ch.textContent = c.arrow;
        if (!still && !ch.hidden && !ch.getAnimations?.().length) ch.animate?.(
          // one at a time: prices in quick succession never leave it pale
          [{ opacity: 0.35 }, { opacity: 1 }],
          { duration: 220, easing: "cubic-bezier(.4,0,.2,1)" }
        );
        if (longer || wide2) fitQuotes(strip);
      } else if (wide2) fitQuotes(strip);
    }
    const saysOwn = /* @__PURE__ */ new Set();
    const ownPrice = (sym) => {
      const cur = model.current;
      return !!cur && cur.sym === sym && saysOwn.has(cur.id);
    };
    const stripLive = new StripLive((sym, bars) => {
      if (!destroyed && !ownPrice(sym)) priceOf(sym, (q) => q ? quoteOnBars(q, bars) : null);
    });
    let rested, resting = false;
    function followPrices() {
      const priced = model.tabs.filter((t) => t.page === link.tickerPage && t.sym && t.q && (link.holds?.(t.sym) ?? true));
      stripLive.want(!destroyed && shown && !resting && priced.some((t) => t.id !== model.active) ? priced.map((t) => t.sym) : []);
      for (const sym of new Set(priced.map((t) => t.sym))) if (!ownPrice(sym)) {
        const bars = stripLive.held(sym);
        if (bars.length) priceOf(sym, (q) => q ? quoteOnBars(q, bars) : null);
      }
    }
    const offSeen = onSeen((on) => {
      clearTimeout(rested);
      if (on) {
        if (resting) {
          resting = false;
          followPrices();
        }
      } else rested = setTimeout(() => {
        resting = true;
        followPrices();
      }, UNSEEN_REST_MS);
    });
    if (typeof ResizeObserver === "function") new ResizeObserver(() => fitQuotes(strip)).observe(strip);
    const wide = /* @__PURE__ */ new WeakMap();
    const widths = typeof ResizeObserver === "function" ? new ResizeObserver((es) => {
      for (const e of es) {
        const f = e.target;
        if (f.classList.contains("on") && e.contentRect.width > 0) wide.set(f, e.contentRect.width);
      }
    }) : null;
    const holdWidth = (f, on) => {
      const w = on ? "" : wide.has(f) ? `${wide.get(f)}px` : "";
      if (f.style.width !== w) f.style.width = w;
    };
    let ntp = null;
    const srcOf = (t) => new URL(link.frameSrc(t.page, t.sym), location.href).href;
    function syncFrames() {
      const keep = model.loaded();
      for (const [id, f] of frames2) {
        const t = model.get(id);
        if (!t || !keep.has(id) || !link.framed(t.page) || frameUrl.get(id) !== srcOf(t) && !(t.page === link.tickerPage && showsTab(f, t))) {
          f.remove();
          frames2.delete(id);
          frameUrl.delete(id);
          starting.delete(id);
        }
      }
      const cur = model.current;
      if (shown && cur && cur.page !== NEW && link.framed(cur.page) && !frames2.has(cur.id)) {
        const src = srcOf(cur), started = early && early.tab === cur.id && early.src === src ? early.frame : null;
        if (started) early = null;
        const f = started ?? doc.createElement("iframe");
        const kept = !started && cur.page !== link.tickerPage ? keptHere(src) : [];
        f.className = "terminal-frame ws-frame";
        if (!started) f.src = kept.length ? withAhead(src) : src;
        f.title = link.frameTitle(cur.page);
        f.dataset.tab = cur.id;
        if (cur.from) f.dataset.from = cur.from;
        const offered = model.waiting(cur.page).filter((t) => t.id !== cur.id);
        if (offered.length) f.dataset.copies = copyText(offered.map((t) => [t.id, t.from]));
        const id = cur.id;
        starting.add(id);
        const loaded = () => {
          watchFrame(f, id);
          painted(f, id);
          if (!pageLoaded(f)) return;
          let changed = model.started(id);
          if (offered.length) {
            const took = !f.hasAttribute("data-copies");
            f.removeAttribute("data-copies");
            if (took) for (const t of offered) changed = model.started(t.id) || changed;
            offered.length = 0;
          }
          if (giveCopies()) changed = true;
          if (changed) persist();
        };
        f.addEventListener("load", loaded);
        if (!started) stage.appendChild(f);
        whenDrawn(f, () => ringOff(f, id));
        if (kept.length) setTimeout(() => askReads(kept), 0);
        widths?.observe(f);
        frames2.set(cur.id, f);
        frameUrl.set(cur.id, src);
        if (started) {
          letGo(f);
          if (settled(f)) loaded();
        }
      }
      if (shown) dropEarly();
      for (const [id, f] of frames2) {
        const on = shown && id === model.active;
        holdWidth(f, on);
        f.classList.toggle("on", on);
        if (on) {
          f.removeAttribute("inert");
          f.removeAttribute("aria-hidden");
        } else {
          f.setAttribute("inert", "");
          f.setAttribute("aria-hidden", "true");
        }
      }
      host.classList.toggle("ws-under", !!cur && cur.page !== NEW && !link.framed(cur.page));
      drawLoad();
      if (cur?.page !== NEW) {
        ntp?.remove();
        ntp = null;
      } else if (shown) drawNew();
    }
    function drawLoad() {
      const cur = model.current, on = shown && !!cur && starting.has(cur.id) && frames2.has(cur.id);
      loadBox.hidden = !on;
      if (!on) return;
      const text = W.loading.replace("{name}", cur.page === link.tickerPage && cur.sym ? symText(cur) : pageInfo(cur.page)?.name || cur.page);
      if (loadBox.dataset.text !== text) {
        loadBox.dataset.text = text;
        loadBox.innerHTML = `<span class="ws-load-in"><span class="ws-spin" aria-hidden="true"></span>${esc(text)}</span>`;
      }
    }
    function whenDrawn(f, fn) {
      const until = Date.now() + 1e4;
      const look2 = () => {
        if (!f.isConnected || Date.now() > until) return;
        try {
          const d = f.contentDocument, w = f.contentWindow;
          if (!d || !w) return;
          if (pageLoaded(f)) {
            const nav = w.performance.getEntriesByType("navigation")[0];
            if (d.readyState === "complete" || (nav?.domContentLoadedEventStart ?? 0) > 0) {
              fn();
              return;
            }
            const script = () => d.readyState !== "loading" || !!d.querySelector("body > script[src]");
            let own = script(), over = false;
            const go = () => {
              if (over) return;
              over = true;
              drew.disconnect();
              fn();
            };
            const drew = new w.MutationObserver(() => {
              if (own) go();
              else own = script();
            });
            drew.observe(d, { childList: true, subtree: true });
            d.addEventListener("readystatechange", () => {
              if (!own) {
                drew.takeRecords();
                own = true;
              }
            }, { once: true });
            w.addEventListener("DOMContentLoaded", go, { once: true });
            return;
          }
        } catch {
          return;
        }
        requestAnimationFrame(look2);
      };
      requestAnimationFrame(look2);
    }
    function ringOff(f, id) {
      if (frames2.get(id) === f && starting.delete(id)) drawLoad();
    }
    function painted(f, id) {
      const w = f.contentWindow, done = () => ringOff(f, id);
      try {
        w.requestAnimationFrame(() => w.requestAnimationFrame(done));
      } catch {
        done();
      }
    }
    const settled = (f) => {
      try {
        return pageLoaded(f) && f.contentDocument.readyState === "complete";
      } catch {
        return false;
      }
    };
    const pageLoaded = (f) => {
      try {
        return f.contentWindow.location.href !== "about:blank";
      } catch {
        return true;
      }
    };
    function giveCopies() {
      let took = false;
      for (const page of new Set(model.waiting().map((t) => t.page))) {
        const copies = model.waiting(page);
        for (const host2 of model.hostsFor(page, [...frames2].filter(([, f]) => pageLoaded(f)).map(([fid]) => fid))) {
          let done = false;
          try {
            const w = frames2.get(host2).contentWindow;
            done = !w.dispatchEvent(new w.CustomEvent(COPY_EVENT, { cancelable: true, detail: copyText(copies.map((t) => [t.id, t.from])) }));
          } catch {
          }
          if (!done) continue;
          for (const t of copies) model.started(t.id);
          took = true;
          break;
        }
      }
      return took;
    }
    const showsTab = (f, t) => {
      try {
        const now = new URL(f.contentWindow.location.href), want = new URL(srcOf(t));
        return now.pathname === want.pathname && now.searchParams.get("s") === want.searchParams.get("s");
      } catch {
        return false;
      }
    };
    function render(how = "replace") {
      if (destroyed) return;
      persist();
      drawStrip();
      syncFrames();
      const cur = model.current;
      if (how && cur && cur.page !== NEW) link.route(cur.page, cur.sym, how);
      link.changed();
    }
    let insts = null, instsP = null, logos = {};
    const getJson = async (path) => {
      const r = await fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    };
    const refRows = async (name) => referenceRows(await referenceJson(await readReferenceBytes(await getJson(`/api/terminal/v1/reference/${name}`))));
    function loadInstruments() {
      if (instsP || !link.tickersAllowed()) return instsP;
      instsP = (async () => {
        const list = (name) => refRows(name).catch(() => []), holds = link.holdsAssets?.().catch(() => false) ?? Promise.resolve(false);
        const door = (name) => holds.then((on) => on ? list(name) : []);
        const logoLists = Promise.all([readIssuerLogos(() => getJson("/api/terminal/v1/reference/logos")).catch(() => ({})), door("asset_logos").then(logoVersions)]);
        const [t, b, a] = await Promise.all([refRows("tickers"), list("fixed_income"), door("assets")]);
        insts = instrumentsOf(t, b, a);
        logos = Object.assign({}, ...await logoLists);
        if (Object.keys(logos).length) {
          logoVersions2 = logos;
          drawStrip();
          drawRecent();
        }
      })().catch(() => {
        insts = [];
        instsP = null;
      });
      return instsP;
    }
    const ago = (at) => {
      const m = Math.round((Date.now() - at) / 6e4);
      return m < 1 ? W.ago.now : m < 60 ? fill(W.ago.min, m) : m < 1440 ? fill(W.ago.hour, Math.round(m / 60)) : fill(W.ago.day, Math.round(m / 1440));
    };
    const avatar = (t, two) => !Object.keys(logos).length ? `<span class="ws-av">${esc(two)}</span>` : `<span class="ws-av has-logo">${logos[t] ? `<img class="ws-logo" src="${esc(issuerLogoSrc(t, logos[t]))}" alt="" data-two="${esc(two)}" loading="lazy" decoding="async">` : `<span class="ws-mono">${esc(two)}</span>`}</span>`;
    const hitHtml = (h, i, at) => {
      const a = i === at ? " is-active" : "";
      if (h.kind === "page") return `<button type="button" class="ws-row ws-row-page${a}" role="option" aria-selected="${i === at}" data-i="${i}"><span class="ws-av ws-av-page">${iconOf(h.page)}</span><span class="ws-meta"><span class="ws-ticker">${esc(pageInfo(h.page)?.name || h.page)}</span></span><span class="ws-right"></span></button>`;
      const r = h.inst;
      return `<button type="button" class="ws-row${a}" role="option" aria-selected="${i === at}" data-i="${i}">${avatar(r.ticker, tickerText(r).slice(0, 2))}<span class="ws-meta"><span class="ws-ticker">${esc(tickerText(r))}</span><span class="ws-company">${esc(r.name)}</span></span><span class="ws-right"><span class="ws-sector">${esc(r.place || r.sector)}</span><span class="ws-market">${esc(r.market)}</span></span></button>`;
    };
    function drawNew() {
      const tab = model.current;
      if (ntp?.dataset.tab === tab.id) {
        drawRecent();
        return;
      }
      ntp?.remove();
      ntp = doc.createElement("div");
      ntp.className = "ws-ntp";
      ntp.dataset.tab = tab.id;
      ntp.innerHTML = `<div class="ws-ntp-in"><h2>${esc(W.heading)}</h2>
      <div class="ws-q">${SEARCH_ICON}<input type="text" placeholder="${esc(W.placeholder)}" aria-label="${esc(W.searchLabel)}" role="combobox" aria-expanded="false" aria-controls="ws-res-${tab.id}" autocomplete="off" spellcheck="false"></div>
      <div class="ws-res" id="ws-res-${tab.id}" role="listbox" hidden></div>
      <div class="ws-pages" role="group" aria-label="${esc(W.pagesHeading)}">${link.pages().map((p) => `<button type="button" class="ws-pgc" data-pick="${esc(p.key)}"><span class="ws-pgc-ic">${p.icon}</span>${esc(p.name)}</button>`).join("")}</div>
      <div class="ws-sec ws-recent"></div></div>`;
      stage.appendChild(ntp);
      const input = ntp.querySelector("input"), box = ntp.querySelector(".ws-res");
      let hits = [], at = 0;
      const draw = () => {
        const q = input.value.trim();
        box.hidden = !q;
        input.setAttribute("aria-expanded", String(!!q));
        if (!q) {
          box.innerHTML = "";
          return;
        }
        hits = search(q, link.pages(), insts || [], link.tickerPage);
        at = Math.min(at, Math.max(hits.length - 1, 0));
        box.innerHTML = hits.length ? hits.map((h, i) => hitHtml(h, i, at)).join("") : `<p class="ws-empty">${esc(insts === null && link.tickersAllowed() ? "…" : !link.tickersAllowed() ? W.noTickers : W.noResults)}</p>`;
        box.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
      };
      const take = (h) => {
        if (!h) return;
        choose(tab.id, h.page, h.kind === "ticker" ? h.inst.ticker : null, h.kind === "ticker" ? h.inst : void 0);
      };
      input.addEventListener("input", () => {
        at = 0;
        draw();
        loadInstruments()?.then(() => {
          if (input.isConnected) draw();
        });
      });
      input.addEventListener("keydown", (e) => {
        if ((e.key === "ArrowDown" || e.key === "ArrowUp") && hits.length) {
          e.preventDefault();
          at = (at + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length;
          draw();
        } else if (e.key === "Enter" && hits[at]) {
          e.preventDefault();
          take(hits[at]);
        } else if (e.key === "Escape" && input.value) {
          e.preventDefault();
          input.value = "";
          draw();
        }
      });
      box.addEventListener("error", (e) => {
        const img = e.target;
        if (img instanceof HTMLImageElement && img.classList.contains("ws-logo")) img.replaceWith(Object.assign(doc.createElement("span"), { className: "ws-mono", textContent: img.dataset.two || "" }));
      }, true);
      const recentBox = ntp.querySelector(".ws-recent");
      recentBox.addEventListener("error", (e) => {
        const img = e.target;
        if (!(img instanceof HTMLImageElement) || !img.classList.contains("ws-rc-logo")) return;
        noLogo.add(img.dataset.t || "");
        img.outerHTML = iconOf(link.tickerPage);
        recentDrawn.set(recentBox, recentHtml());
      }, true);
      box.addEventListener("mousemove", (e) => {
        const b = e.target.closest("[data-i]");
        if (b && +b.dataset.i !== at) {
          at = +b.dataset.i;
          draw();
        }
      });
      box.addEventListener("click", (e) => {
        const b = e.target.closest("[data-i]");
        if (b) take(hits[+b.dataset.i]);
      });
      ntp.addEventListener("click", (e) => {
        const p = e.target.closest("[data-pick]");
        if (p) {
          choose(tab.id, p.dataset.pick, null);
          return;
        }
        const r = e.target.closest("[data-rec]");
        if (r) {
          const x = model.recent[+r.dataset.rec];
          if (x) choose(tab.id, x.page, x.sym);
        }
      });
      drawRecent();
      requestAnimationFrame(() => {
        if (shown && input.isConnected) input.focus({ preventScroll: true });
      });
    }
    const recentIcon = (r) => {
      const v = r.page === link.tickerPage && r.sym && !noLogo.has(r.sym) ? r.f?.logo ?? logoVersions2[r.sym] : void 0;
      return v ? `<img class="ws-rc-logo" src="${esc(issuerLogoSrc(r.sym, v))}" alt="" data-t="${esc(r.sym)}" width="16" height="16" loading="lazy" decoding="async">` : iconOf(r.page);
    };
    const recentHtml = () => {
      const rec = model.recent.filter((r) => pageInfo(r.page)).slice(0, RECENT_SHOWN);
      return `<span class="ws-h">${esc(W.recentHeading)}</span>` + (rec.length ? `<div class="ws-chips">${rec.map((r) => `<button type="button" class="ws-rc" data-rec="${model.recent.indexOf(r)}" title="${esc(fill(W.recentOpen, 0).replace("{name}", nameOf(r)))}"><span class="ws-ic" aria-hidden="true">${recentIcon(r)}</span><span>${r.sym ? `<b>${esc(symText(r))}</b><span class="ws-pg"> · ${esc(pageInfo(r.page).name)}</span>` : esc(pageInfo(r.page).name)}</span><span class="ws-ago">${esc(ago(r.at))}</span></button>`).join("")}</div>` : `<span class="ws-none">${esc(W.recentNone)}</span>`);
    };
    const recentDrawn = /* @__PURE__ */ new WeakMap();
    function drawRecent() {
      const box = ntp?.querySelector(".ws-recent");
      if (!box) return;
      const html = recentHtml();
      if (recentDrawn.get(box) !== html) {
        recentDrawn.set(box, html);
        box.innerHTML = html;
      }
    }
    function choose(id, page, sym, inst) {
      if (page === link.tickerPage && !sym) sym = link.defaultSymbol();
      if (!model.navigate(id, page, sym)) return;
      if (sym && inst?.label) model.face(id, sym, { label: inst.label, decimals: inst.decimals, logo: logos[sym] });
      model.activate(id);
      render("push");
    }
    let toastT = 0;
    function toast(text) {
      doc.querySelector(".ws-toast")?.remove();
      clearTimeout(toastT);
      const d = doc.createElement("div");
      d.className = "ws-toast";
      d.setAttribute("role", "status");
      d.textContent = text;
      host.appendChild(d);
      toastT = window.setTimeout(() => d.remove(), 2200);
    }
    const plural = (n) => n > 1 ? ` ${fill(W.tabsCount, n)}` : "";
    function newTab() {
      if (model.full) {
        toast(fill(W.full, MAX_TABS));
        return;
      }
      model.open(NEW, null, model.tabs[model.tabs.length - 1]?.id ?? null);
      render(null);
    }
    function closeTabs(ids) {
      model.close(ids);
      render();
    }
    function refresh(ids) {
      for (const id of ids) {
        const f = frames2.get(id);
        if (f) starting.add(id);
        try {
          f?.contentWindow?.location.reload();
        } catch {
          if (f) f.src = f.src;
        }
      }
      drawLoad();
      toast(`${W.refreshed}${plural(ids.length)}`);
    }
    strip.addEventListener("click", (e) => {
      const x = e.target.closest("[data-x]");
      if (x) {
        e.stopPropagation();
        closeTabs(model.targets(x.dataset.x));
        return;
      }
      const w = e.target.closest(".ws-tab");
      if (!w) return;
      model.activate(w.dataset.id, e.ctrlKey || e.metaKey ? "toggle" : e.shiftKey ? "range" : "only");
      render();
    });
    strip.addEventListener("error", (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.classList.contains("ws-tab-logo")) return;
      noLogo.add(img.dataset.t || "");
      img.outerHTML = iconOf(link.tickerPage);
    }, true);
    strip.addEventListener("pointerover", (e) => {
      const el = e.target.closest(".ws-tab"), t = model.get(el?.dataset.id || null);
      if (el && t && t.q) {
        const s = titleOf(t);
        if (el.title !== s) el.title = s;
      }
    });
    strip.addEventListener("mousedown", (e) => {
      const w = e.target.closest(".ws-tab");
      if (w && e.button === 1) {
        e.preventDefault();
        closeTabs([w.dataset.id]);
      }
    });
    strip.addEventListener("keydown", (e) => {
      const i = model.active ? model.index(model.active) : -1;
      if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && i >= 0) {
        e.preventDefault();
        const t = model.tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + model.tabs.length) % model.tabs.length];
        model.activate(t.id);
        render();
        strip.querySelector(".ws-tab.on")?.focus();
      } else if (e.key === "Delete" && model.active) {
        e.preventDefault();
        closeTabs(model.targets(model.active));
      } else if ((e.key === "ContextMenu" || e.shiftKey && e.key === "F10") && model.active) {
        e.preventDefault();
        const r = strip.querySelector(".ws-tab.on").getBoundingClientRect();
        menu(model.active, r.left, r.bottom);
      }
    });
    strip.addEventListener("contextmenu", (e) => {
      const w = e.target.closest(".ws-tab");
      if (!w) return;
      e.preventDefault();
      if (!model.sel.has(w.dataset.id)) {
        model.activate(w.dataset.id);
        render();
      }
      menu(w.dataset.id, e.clientX, e.clientY);
    });
    addBtn.addEventListener("click", newTab);
    let dragId = null;
    strip.addEventListener("dragstart", (e) => {
      const w = e.target.closest(".ws-tab");
      dragId = w?.dataset.id || null;
      w?.classList.add("drag");
    });
    strip.addEventListener("dragover", (e) => {
      e.preventDefault();
      strip.querySelectorAll(".dropL,.dropR").forEach((n) => n.classList.remove("dropL", "dropR"));
      const w = e.target.closest(".ws-tab"), from = model.get(dragId), to = model.get(w?.dataset.id || null);
      if (!w || !from || !to || to.id === from.id || to.pinned !== from.pinned) return;
      const r = w.getBoundingClientRect();
      w.classList.add(e.clientX < r.left + r.width / 2 ? "dropL" : "dropR");
    });
    strip.addEventListener("drop", (e) => {
      e.preventDefault();
      const w = e.target.closest(".ws-tab");
      if (!w || !dragId) return;
      const r = w.getBoundingClientRect();
      if (model.move(model.targets(dragId), w.dataset.id, e.clientX < r.left + r.width / 2)) render(null);
      dragId = null;
    });
    strip.addEventListener("dragend", () => {
      dragId = null;
      drawStrip();
    });
    let pop = null;
    const closeMenu = (focusTab = false) => {
      pop?.remove();
      pop = null;
      if (focusTab) strip.querySelector(".ws-tab.on")?.focus();
    };
    function menu(id, x, y) {
      const ids = model.targets(id), n = ids.length, allPinned = ids.every((i) => model.get(i).pinned);
      const items = [
        // UD446 B: the copies are in this window's list before a page takes their settings (UD444 C), then taken at once
        [W.menuDuplicate + plural(n), () => {
          const k = model.duplicate(ids);
          persist();
          giveCopies();
          render();
          toast(k < n ? fill(W.full, MAX_TABS) : `${W.duplicated}${plural(k)}`);
        }],
        [(allPinned ? W.menuUnpin : W.menuPin) + plural(n), () => {
          model.pin(ids, !allPinned);
          render(null);
        }],
        [W.menuRefresh + plural(n), () => refresh(ids)],
        ["-", () => {
        }],
        [W.menuClose + plural(n), () => closeTabs(ids)]
      ];
      closeMenu();
      pop = doc.createElement("div");
      pop.className = "ws-menu";
      pop.setAttribute("role", "menu");
      pop.innerHTML = items.map(([label], i) => label === "-" ? '<div class="ws-sep" role="separator"></div>' : `<button type="button" role="menuitem" data-i="${i}">${esc(label)}${i === 4 ? '<span class="ws-k">Alt+W</span>' : ""}</button>`).join("");
      host.appendChild(pop);
      const r = pop.getBoundingClientRect();
      pop.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
      pop.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
      pop.addEventListener("click", (e) => {
        const b = e.target.closest("[data-i]");
        if (b) {
          const run = items[+b.dataset.i][1];
          closeMenu();
          run();
        }
      });
      pop.addEventListener("keydown", (e) => {
        const bs = [...pop.querySelectorAll("button")], i = bs.indexOf(doc.activeElement);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].focus();
        } else if (e.key === "Escape" || e.key === "Tab") {
          e.preventDefault();
          closeMenu(true);
        }
      });
      pop.querySelector("button").focus({ preventScroll: true });
    }
    doc.addEventListener("mousedown", (e) => {
      if (pop && !pop.contains(e.target)) closeMenu();
    }, true);
    const typing = (t) => {
      const el = t;
      return !!el && !el.closest?.(".ws-ntp") && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    };
    const onKey = (e) => {
      if (!shown || e.defaultPrevented || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || typing(e.target)) return;
      if (e.code === "KeyT") {
        e.preventDefault();
        newTab();
      } else if (e.code === "KeyW" && model.active) {
        e.preventDefault();
        closeTabs(model.targets(model.active));
      }
    };
    const view = doc.defaultView || window;
    view.addEventListener("keydown", onKey);
    function watchFrame(f, id) {
      try {
        const w = f.contentWindow, d = w.document;
        w.addEventListener("keydown", onKey);
        d.addEventListener("mousedown", () => closeMenu(), true);
        w.addEventListener("pagehide", () => {
          if (frames2.get(id) === f) {
            starting.add(id);
            drawLoad();
          }
        });
      } catch {
      }
    }
    addEventListener("message", (e) => {
      if (destroyed || e.origin !== location.origin || e.data?.source !== "terminal") return;
      if (e.data.type === "price") {
        const t2 = api.tabOfWindow(e.source), q = validQuote(e.data.quote);
        if (t2 && q && t2.sym === String(e.data.symbol)) {
          saysOwn.add(t2.id);
          priceOf(t2.sym, () => q);
        }
        return;
      }
      if (e.data.type !== "symbol") return;
      const t = api.tabOfWindow(e.source);
      if (!t) return;
      const sym = String(e.data.symbol), moved = model.follow(t.id, sym);
      if (moved) {
        frameUrl.set(t.id, srcOf(t));
        saysOwn.delete(t.id);
      }
      const had = t.q;
      const quoted = model.quote(t.id, sym, e.data.quote), wasStale = !fresh2.has(t.id) && !!t.q, faced = model.face(t.id, sym, e.data.face);
      if (t.q) fresh2.add(t.id);
      if (moved) render(t.id === model.active ? "replace" : null);
      else if (quoted && had && !wasStale && !faced) {
        persist();
        paintQuote(t, had);
        followPrices();
      } else if (quoted || wasStale || faced) {
        persist();
        drawStrip();
        if (faced) drawRecent();
      }
    });
    const api = {
      sync() {
        if (destroyed) return;
        if (!link.tickersAllowed()) {
          insts = null;
          instsP = null;
          logos = {};
        }
        stripLive.stop();
        stripLive.again();
        ntp?.remove();
        ntp = null;
        render(null);
      },
      show(on) {
        if (destroyed || on === shown) return;
        shown = on;
        host.setAttribute("data-ws", on ? "on" : "off");
        if (!on) closeMenu();
        syncFrames();
        followPrices();
      },
      follow(page, sym, how) {
        if (destroyed || !pageInfo(page)) return;
        sym = page === link.tickerPage && sym && TICKER2.test(sym) ? sym : null;
        const cur = model.current;
        if (cur && cur.page === page && (sym === null || cur.sym === sym)) {
          syncFrames();
          return;
        }
        if (how !== "go") {
          const hit = model.find(page, sym);
          if (hit) {
            model.activate(hit.id);
            render("replace");
            return;
          }
        }
        const s = page === link.tickerPage ? sym || link.defaultSymbol() : null;
        if (!cur) model.open(page, s);
        else if (how === "load" && cur.page !== NEW) {
          if (!model.open(page, s)) model.navigate(cur.id, page, s);
        } else model.navigate(cur.id, page, s);
        render("replace");
      },
      rail(page, newTabToo) {
        if (destroyed) return;
        const sym = page === link.tickerPage ? link.defaultSymbol() : null;
        if (newTabToo) {
          if (!model.open(page, sym)) {
            toast(fill(W.full, MAX_TABS));
            return;
          }
          render("push");
          return;
        }
        const cur = model.current;
        if (cur && cur.page === page) {
          render("push");
          return;
        }
        if (!cur) model.open(page, sym);
        else model.navigate(cur.id, page, sym);
        render("push");
      },
      link(page, sym) {
        if (destroyed || !pageInfo(page)) return;
        const hit = model.find(page, page === link.tickerPage ? sym || link.defaultSymbol() : null);
        if (hit) {
          model.activate(hit.id);
          render("push");
          return;
        }
        const s = page === link.tickerPage ? sym || link.defaultSymbol() : null;
        if (!model.open(page, s)) model.navigate(model.active, page, s);
        render("push");
      },
      activeFrame() {
        return model.active ? frames2.get(model.active) || null : null;
      },
      activeTab() {
        return model.current;
      },
      keep() {
        keepOnAccount(true);
      },
      tabOfWindow(w) {
        for (const [id, f] of frames2) if (f.contentWindow === w) return model.get(id);
        return null;
      },
      destroy(forget = false) {
        if (!forget && accountTimer) keepOnAccount();
        destroyed = true;
        if (accountTimer) clearTimeout(accountTimer);
        stripLive.stop();
        offSeen();
        clearTimeout(rested);
        if (keepT) clearTimeout(keepT);
        removeEventListener("storage", onSetting);
        removeEventListener("pagehide", onHide);
        closeMenu();
        host.remove();
        frames2.clear();
        frameUrl.clear();
        if (early?.host === host) early = null;
        view.removeEventListener("keydown", onKey);
        clearInterval(beatTimer);
        removeEventListener("pagehide", leave);
        removeEventListener("pageshow", onShow);
        doc.removeEventListener("visibilitychange", onVisible);
        doc.removeEventListener("resume", beat);
        if (forget) try {
          localStorage.removeItem(WS_KEY);
          localStorage.removeItem(ACCOUNT_KEY);
        } catch {
        }
        else leave();
      }
    };
    if (!model.tabs.length) model.open(NEW, null, null);
    try {
      if (readAccount(localStorage.getItem(ACCOUNT_KEY)) || model.tabs.every((t) => t.page === NEW)) accountSig = signature(accountNow());
    } catch {
    }
    drawStrip();
    return api;
  }
  return __toCommonJS(workspace_tabs_exports);
})();
