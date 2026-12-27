/* 3f (EXEC option A item 4; CONTRACT.md 8 "Lab code"): the page build keeps an item's definition only for the build it
   is meant for.

   - The public build (the one every visitor downloads, served without a session) keeps, in each registry below, the
     entries whose item is `released` or `preview` in the release file, apps/edge-bff/catalog/releases.json. A preview
     entry carries `release: 'preview'` (the user 2026-11-23, EXEC-MU-ACCOUNTS "A preview release stage": on both sites,
     held only by the principals whose grants name it, the admin's `*`), so a page that lists entries from its registry
     leaves one out for a principal the catalog does not list it for, rather than show it locked (the Terminal's menu,
     the Backtest's line choices). Its definition and formula are public; a formula that must stay out of the files a
     visitor downloads stays lab.
   - The lab build (the admin's, which edge-bff serves only to the admin on the beta, under /<app>-app/lab/) keeps every
     entry, a preview one with the same mark.
   - An item the release file does not list is lab. A release file that is missing or cannot be read stops the build
     (fail closed), so a public bundle is never built from a guess.

   A lab item's formula lives in a module under apps/edge-bff/terminal/src/lab/ that only the alias '@edge-lab' reaches:
   the public build points the alias at src/lab/none.ts (labAlias below). LIVE_PROMOTION.md section 3 lists the tests
   that hold this; INDICATOR_BETA_TO_LIVE.md is the checklist of a lab indicator (tests/test_releases.py LAB_KIND_HELD
   names the kinds that may not be lab yet). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EDGE_BFF = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RELEASES = path.join(EDGE_BFF, 'catalog', 'releases.json');

/** The public faces the Screener and the Backtest offer (app/served.py; screener/src/core/served.ts). */
const SERVED_FACES = 'screener/src/core/served.json';
const asList = (key) => ({ list: d => d[key], put: (d, l) => ({ ...d, [key]: l }) });
/** Every file a page may import that names items, by its path under apps/edge-bff: a list of entries with their ids
    (`list`, or several lists with their kinds), or an object keyed by item id (`keyed`). terminal/tests/lab/coverage.test.mjs
    derives the files a public entry reaches that name a release-file id, and fails on one this list does not cover.
    Defence in depth (ERRORS M523, BUN2-7): candle-registry, screener-metrics, presets and screener-registry are reached by
    no public page entry today (the workers and the generators read them); they stay listed so that a page that starts
    importing one is filtered from its first build, and terminal/tests/lab/plant.mjs plants and imports every file listed
    here, so the proof builds hold these four too. */
export const REGISTRIES = [
  { file: 'terminal/src/data/indRegistry.json', kind: 'indicator', list: d => d, put: (d, l) => l },
  // EXEC-TRADE-FLOW-IND: `groups`, a list of group names beside the entries ([its key, the entry field that names one]):
  // a name no kept entry uses is left out with them (a family whose every indicator is lab is not in a public file)
  { file: 'terminal/src/data/flowRegistry.json', kind: 'flow_indicator', ...asList('indicators'), groups: ['families', 'family'] },
  // EXEC-TERMINAL-REFINE R7: the Flow indicators' list lines and "Arti angka ini" templates, keyed by id (generated beside
  // flowRegistry.json by scripts/build_flow_registry.py)
  { file: 'terminal/src/data/flowTexts.json', keyedParts: [['indicators', ['flow_indicator']]] },
  // the Terminal's own colours of a Flow indicator, keyed by id (data/flowLook.json, the user 2026-12-25)
  { file: 'terminal/src/data/flowLook.json', keyedParts: [['indicators', ['flow_indicator']]] },
  // its indicators and, apart, the Terminal-only rows (EXEC-CHART-PATTERNS CP55 B: `terminal_only`, I68): both named by id
  { file: 'backtest/src/core/backtest-registry.json', lists: [['indicators', 'indicator'], ['terminal_only', 'indicator']] },
  { file: 'backtest/src/core/candle-registry.json', kind: 'candle_pattern', ...asList('patterns') },
  { file: 'screener/src/core/screener-metrics.json', kind: 'screener_metric', ...asList('metrics') },
  { file: 'screener/src/core/presets.json', kind: 'screener_preset', ...asList('presets') },
  // the generated Screener registry holds three kinds: each list is filtered by its own kind
  { file: 'screener/src/core/screener-registry.json', lists: [['indicators', 'indicator'], ['flows', 'flow_indicator'], ['candles', 'candle_pattern']] },
  // the Backtest page's comparison lag and price levels, each keyed by indicator id (checker L3, 2026-11-21; ERRORS M554)
  { file: 'backtest/src/core/compare-lag.json', keyedParts: [['price_compare_lag', ['indicator']], ['price_levels', ['indicator']]] },
  // the Screener core's hand-kept files keyed by item id (step 3 of 2026-11-23, the lab Flow dry run: a page test reads
  // the filtered registries, so a file of the same items left whole disagreed with them, "FL53 is not an indicator of
  // flowRegistry.json"). Each keyed part lists the kinds its ids may be of (an id is of the first kind the release file
  // lists it under); a list part may name its item by another field than `id` (the overlay's overrides and cost reviews
  // by `indicator`; check of steps 2-3, P4). terminal/tests/lab/coverage.test.mjs fails on a JSON file under a page's src
  // that names an item, by key, id or a reference field, and that no entry here covers.
  { file: 'screener/src/core/flow-kinds.json', keyedParts: [['indicators', ['flow_indicator']], ['screener_entries', ['flow_indicator']]] },
  { file: 'screener/src/core/screener-overlay.json', keyedParts: [['indicators', ['indicator']]], lists: [['overrides', 'indicator', 'indicator'], ['cost_reviews', 'indicator', 'indicator']] },
  // UD666: the public face of an indicator whose original is the admin's (servedFace below is the Terminal's own)
  { file: 'screener/src/core/served.json', keyedParts: [['indicators', ['indicator']]] },
  // EXEC-TERMINAL-ALERTS A2: each output's alert kind, keyed by indicator and Flow id (the Terminal's alert dialog reads it)
  { file: 'shared/alert-output-kinds.json', keyedParts: [['indicators', ['indicator']], ['flows', ['flow_indicator']], ['flow_params', ['flow_indicator']], ['price_levels', ['indicator']], ['one_way', ['indicator']]] },
];

/** the registry whose entries may have a `served` part (servedFace) */
const SERVED_IN = 'terminal/src/data/indRegistry.json', SERVED_FORMULAS = 'terminal/src/calc/indicators.ts';

/** The release stages of an item (app/releases.py STAGES). */
export const STAGES = ['lab', 'preview', 'released'];
/** The stages a public build keeps: every other (lab, or an id the release file does not list) is left out. */
export const PUBLIC_STAGES = ['preview', 'released'];
export const PREVIEW = 'preview';

/** The release stages: a Map of `${kind}\t${id}` -> 'lab' | 'preview' | 'released', read from the release file (or
    `file`). Throws when the file is missing, is not JSON, has no items list or an entry of another stage: the build
    stops. */
export function readStages(file = RELEASES) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`release filter: ${file} cannot be read (${e.message}); the page build needs apps/edge-bff/catalog/releases.json`);
  }
  if (!data || !Array.isArray(data.items)) throw new Error(`release filter: ${file} has no "items" list`);
  const stages = new Map();
  for (const it of data.items) {
    if (!it || typeof it.kind !== 'string' || typeof it.id !== 'string' || !STAGES.includes(it.stage))
      throw new Error(`release filter: ${file} has an entry without kind, id or a stage ${STAGES.join('|')}: ${JSON.stringify(it)}`);
    stages.set(`${it.kind}\t${it.id}`, it.stage);
  }
  return stages;
}

/** The registry document as the build keeps it: every entry for the lab build, the released and preview ones for the
    public build (an unlisted id is lab); an entry of a list whose item is at preview carries `release: 'preview'` in
    both builds (an object keyed by id keeps its values as they are). Each part the spec names must be there in its
    shape, a list (`list`, each of `lists`) or an object keyed by id (`keyed`), else the build stops: a part renamed or
    rewritten would pass through unfiltered (3f checker B4, BUN2-4, CS-4). terminal/tests/lab/coverage.test.mjs checks
    that no other part of a registry file names an item. */
export function filtered(spec, doc, { lab, stages }) {
  const stage = (kind, e, field = 'id') => e && typeof e[field] === 'string' ? stages.get(`${kind}\t${e[field]}`) : undefined;
  const keep = (kind, field) => e => lab || PUBLIC_STAGES.includes(stage(kind, e, field));
  const mark = (kind, field) => e => stage(kind, e, field) === PREVIEW ? { ...e, release: PREVIEW } : e;
  if (spec.keyedParts) {
    let out = doc;
    for (const [key, kinds] of spec.keyedParts) {
      const by = out?.[key];
      if (!by || typeof by !== 'object' || Array.isArray(by)) throw new Error(`release filter: ${spec.file} has no object "${key}"`);
      // the first kind the release file lists the id under decides; an id it lists under none is lab
      const of = id => stage(kinds.find(k => stages.has(`${k}\t${id}`)) ?? kinds[0], { id });
      out = { ...out, [key]: Object.fromEntries(Object.entries(by).filter(([id]) => lab || PUBLIC_STAGES.includes(of(id)))) };
    }
    for (const [key, kind, field = 'id'] of spec.lists ?? []) {
      if (!Array.isArray(out?.[key])) throw new Error(`release filter: ${spec.file} has no list "${key}" (the entries of kind ${kind})`);
      out = { ...out, [key]: out[key].filter(keep(kind, field)).map(mark(kind, field)) };
    }
    return out;
  }
  if (spec.keyed) {
    const by = doc[spec.keyed];
    if (!by || typeof by !== 'object' || Array.isArray(by)) throw new Error(`release filter: ${spec.file} has no object "${spec.keyed}"`);
    return { ...doc, [spec.keyed]: Object.fromEntries(Object.entries(by).filter(([id]) => keep(spec.kind)({ id }))) };
  }
  if (spec.lists) {
    let out = doc;
    for (const [key, kind] of spec.lists) {
      if (!Array.isArray(out?.[key])) throw new Error(`release filter: ${spec.file} has no list "${key}" (the entries of kind ${kind})`);
      out = { ...out, [key]: out[key].filter(keep(kind)).map(mark(kind)) };
    }
    return out;
  }
  const list = spec.list(doc);
  if (!Array.isArray(list)) throw new Error(`release filter: ${spec.file} has no list of entries where it is expected`);
  const kept = list.filter(keep(spec.kind)).map(mark(spec.kind)), out = spec.put(doc, kept);
  if (!spec.groups) return out;
  // the group names the kept entries use, in their order; one no kept entry uses goes with the entries it grouped
  const [key, field] = spec.groups;
  if (!Array.isArray(doc[key])) throw new Error(`release filter: ${spec.file} has no list "${key}" (its groups)`);
  return { ...out, [key]: doc[key].filter(g => kept.some(e => e[field] === g)) };
}

/** UD664 (the user 2026-12-26: "Original hanya untuk admin"): an entry with a `served` part is drawn, for everyone but the admin,
    from figures the site computes. A public build holds that part alone: what says the entry's name and place, and the part over
    everything else, so no output, setting or text of the original is in a file a visitor downloads. UD666 (the same day, "yes pls"):
    every page's public build, not the Terminal's only, and no other registry of a page says anything of such an entry (dropServed:
    the Backtest's own registry held its settings); the Screener's and the Backtest's conditions on it come with the catalog. */
const NAMED = ['id', 'cat', 'collections', 'name', 'key', 'short', 'zone', 'position', 'release'];
export const servedFace = e => e && e.served ? { ...Object.fromEntries(NAMED.filter(k => k in e).map(k => [k, e[k]])), ...e.served, served:true } : e;

/** and its formula, which stands between `/*@served <key> ...` and `/*@/served*\/` in SERVED_FORMULAS: the page has no use for it */
export function withoutServed(code) {
  const out = code.replace(/\/\*@served [\s\S]*?\/\*@\/served\*\//g, '');
  if (/@\/?served/.test(out)) throw new Error(`release filter: ${SERVED_FORMULAS}: a served formula has no end mark, or no start`);
  return out;
}

/** a registry other than the Terminal's without the entries of the indicators `ids` (those with a `served` part) */
export function dropServed(spec, doc, ids) {
  if (spec.file === SERVED_IN || spec.file === SERVED_FACES || !ids.size) return doc;
  let out = doc;
  for (const [key, kinds] of spec.keyedParts ?? []) if (kinds.includes('indicator'))
    out = { ...out, [key]: Object.fromEntries(Object.entries(out[key]).filter(([id]) => !ids.has(id))) };
  for (const [key, kind, field = 'id'] of spec.lists ?? []) if (kind === 'indicator') out = { ...out, [key]: out[key].filter(e => !ids.has(e?.[field])) };
  return out;
}

/** The Vite plugin: it loads each registry filtered for the build (lab: every entry; else the released and preview
    ones). Every page
    build puts it in `plugins` and in `worker.plugins` alike: Vite builds a Web Worker's bundle with the worker's plugins
    only (checker L1, 2026-11-21: the Terminal's worker had the whole Flow registry). tests/test_3f_public_bundles.py
    builds every page with its own configuration on a copy of apps/edge-bff whose registries hold fixture items, and
    finds each one only where it belongs. */
export function releaseFilter({ lab = false } = {}) {
  let stages = null, faced = null;
  const byPath = new Map(REGISTRIES.map(spec => [path.join(EDGE_BFF, spec.file), spec]));
  return {
    name: 'edge-release-filter',
    enforce: 'pre',
    buildStart() { stages = readStages() },
    load(id) {
      const file = id.split('?')[0];
      // the tests run on the page's own configuration and check the formula itself: it is left out of builds only
      if (!lab && !process.env.VITEST && file === path.join(EDGE_BFF, SERVED_FORMULAS)) return withoutServed(fs.readFileSync(file, 'utf8'));
      const spec = byPath.get(file);
      if (!spec) return null;
      stages ??= readStages();
      const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
      const out = filtered(spec, doc, { lab, stages });
      if (lab) return JSON.stringify(out);
      // the tests make the server's catalog from the registries, so those stay whole there; the Terminal's shows its face
      if (process.env.VITEST && spec.file !== SERVED_IN) return JSON.stringify(out);
      faced ??= new Set(JSON.parse(fs.readFileSync(path.join(EDGE_BFF, SERVED_IN), 'utf8')).filter(e => e.served).map(e => e.id));
      return JSON.stringify(spec.file === SERVED_IN ? out.map(servedFace) : dropServed(spec, out, faced));
    },
  };
}

/** L11 (3f checker; built 2026-11-23 when the lab item guard was lifted): a file of a fixed name that only a lab build
    holds, at <base>assets/lab-probe.svg (a .js file would read as a bundle to the proof builds). A hashed lab file's name cannot be known from outside once the public and lab
    builds differ, so a smoke that asks for the public build's names under /lab/ passes by absence; this one name
    proves the lab build is not served (the live smoke, verification/edge_multiuser/live_smoke/http_smoke.py) and is
    served to the admin on the beta (tests/test_3f_lab_pages.py). An empty image, not a script: it holds no code, and
    the bundle scans of tests/test_3f_public_bundles.py read the builds' .js files. */
export const LAB_PROBE = 'lab-probe.svg';
export function labProbe({ lab = false } = {}) {
  return {
    name: 'edge-lab-probe',
    generateBundle() {
      if (lab) this.emitFile({ type: 'asset', fileName: `assets/${LAB_PROBE}`,
                               source: '<svg xmlns="http://www.w3.org/2000/svg"><!-- EDGE lab build probe: only the lab build holds this file --></svg>\n' });
    },
  };
}

/** The alias '@edge-lab': the lab formulas (src/lab/index.ts) in the lab build, an empty module in the public one. */
export function labAlias({ lab = false } = {}) {
  const dir = path.join(EDGE_BFF, 'terminal', 'src', 'lab');
  return { '@edge-lab': path.join(dir, lab ? 'index.ts' : 'none.ts') };
}
