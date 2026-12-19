/* EXEC-REFINE-17DEC RF36 (ERRORS M990; the user 2026-12-19, register UD500: "A Gambar per layout"): the Terminal's drawings
   follow the open layout. data/drawingsApi.ts (drawingScope, accountDrawings with a layout), app/drawings.ts (the browser's
   key per layout, the undo guard), app/alerts.ts (an alert's mark only where it reads a set shown), app/alertDialog.ts (a
   new alert names the layout), app/layouts.ts (the open layout's mark). The server's side: apps/edge-bff/tests/test_layout_drawings.py. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { edge } from '../../../shared/edge-session';
import { accountDrawings, drawingScope } from '../../src/data/drawingsApi';
import { layoutHistory, localKey } from '../../src/app/drawings';
import { alertsByShownDrawing } from '../../src/app/alerts';
import { withLayout } from '../../src/app/alertDialog';
import { activeLayoutId, ACTIVE_KEY, NOT_LAYOUT } from '../../src/app/layouts';
import type { Alert, Condition } from '../../src/data/alertsApi';

const L1 = 'lay_' + '1'.repeat(32), L2 = 'lay_' + '2'.repeat(32);
function memoryStorage() {
  const m = new Map<string, string>();
  return { get length() { return m.size }, key:(i: number) => [...m.keys()][i] ?? null, getItem:(k: string) => m.get(k) ?? null,
    setItem:(k: string, v: string) => { m.set(k, String(v)) }, removeItem:(k: string) => { m.delete(k) }, clear:() => m.clear(), m };
}
const answer = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers:{ 'Content-Type':'application/json' } });
const wait = (ms = 20) => new Promise(r => setTimeout(r, ms));

/* a fake account: per layout ('' = none) the sets of BBCA, as apps/edge-bff/app/drawings.py answers them */
let calls: string[], sets: Record<string, Record<string, { drawings: unknown[]; revision: number; inherited?: boolean }>>, local: ReturnType<typeof memoryStorage>;
let layoutGone = false;
beforeEach(() => {
  calls = []; layoutGone = false;
  sets = { '': { chart:{ drawings:[{ id:'t1' }], revision:4 } }, [L1]: {}, [L2]: {} };
  local = memoryStorage();
  vi.stubGlobal('localStorage', local); vi.stubGlobal('sessionStorage', memoryStorage());
  vi.stubGlobal('window', { addEventListener() {} });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/v1/auth/session') return answer(200, { login:'paid_user', owner_key:'u_cccccccccccccccccccccccc', csrf_token:'csrf' });
    const method = init?.method || 'GET', u = new URL(url, 'http://x'), lay = u.searchParams.get('layout') || '';
    calls.push(`${method} ${u.pathname}${u.search}`);
    if (lay && layoutGone) return answer(404, { error:{ code:'NOT_FOUND', field:'layout', message:'That layout no longer exists.' } });
    const own = sets[lay] ?? (sets[lay] = {});
    if (method === 'GET') return answer(200, { sets:Object.entries(own).map(([set_id, x]) => ({ ticker:'BBCA', set_id, layout_id:lay || null, ...x })), limits:{} });
    const set = u.pathname.split('/').pop()!;
    if (method === 'DELETE') { delete own[set]; return answer(204, null) }
    const body = JSON.parse(String(init?.body)), was = own[set];
    if ((was?.revision ?? null) !== (body.revision ?? null)) return answer(409, { error:{ code:'REVISION_CONFLICT', message:'changed', details:{ revision:was?.revision } } });
    own[set] = { drawings:body.drawings, revision:was ? (was.inherited ? was.revision + 1 : was.revision + 1) : 1 };
    return answer(was ? 200 : 201, { ticker:'BBCA', set_id:set, layout_id:lay || null, inherited:false, ...own[set] });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); edge.invalidate() });

describe('drawingScope', () => {
  it('reads the open layout once, where the page says, and follows Save as or a delete', () => {
    const scope = drawingScope;
    scope.readFrom(() => L1);
    expect(scope.layout()).toBe(L1);
    scope.readFrom(() => L2);                                    // a later life of the page: the layout it holds stays
    expect(scope.layout()).toBe(L1);
    const heard: [string | null, boolean][] = [];
    const off = scope.onChange((l, gone) => { heard.push([l, gone]) });
    scope.set(L2); scope.set(L2); scope.set('lay_bad'); scope.set(null, true);
    expect(heard).toEqual([[L2, false], [null, false]]);          // the same layout or a bad id again: nothing new
    off();
    scope.set(L1);
    expect(heard.length).toBe(2);
  });

  it('marks an alert only where it reads a set this page shows', () => {
    drawingScope.set(L1);
    const own = { set_id:'chart', layout_id:L1 }, other = { set_id:'chart', layout_id:L2 }, none = { set_id:'chart' };
    expect([drawingScope.reads('BBCA', own), drawingScope.reads('BBCA', other), drawingScope.reads('BBCA', none)]).toEqual([true, false, false]);
    drawingScope.inherit('BBCA', 'chart', true);                 // an older layout shows the set kept without a layout
    expect(drawingScope.reads('BBCA', none)).toBe(true);
    expect(drawingScope.reads('TLKM', none)).toBe(false);
    drawingScope.set(null);
    expect([drawingScope.reads('BBCA', own), drawingScope.reads('BBCA', none)]).toEqual([false, true]);
  });
});

describe('accountDrawings with a layout', () => {
  it('names the open layout in every request, and none without one', async () => {
    drawingScope.set(L1);
    const d = accountDrawings(() => {}, 0);
    await edge.session();
    expect(await d.load('BBCA', 'chart', localKey(L1, 'BBCA'))).toBe('[]');       // a new layout starts empty
    d.save('BBCA', 'chart', '[{"id":"a"}]', localKey(L1, 'BBCA'));
    await wait();
    await d.remove('BBCA', 'chart');
    expect(calls).toEqual([`GET /api/v1/terminal/drawings?ticker=BBCA&layout=${L1}`, `PUT /api/v1/terminal/drawings/BBCA/chart?layout=${L1}`,
      `DELETE /api/v1/terminal/drawings/BBCA/chart?layout=${L1}`]);
    drawingScope.set(null);
    const none = accountDrawings(() => {}, 0);
    expect(await none.load('BBCA', 'chart', localKey(null, 'BBCA'))).toBe('[{"id":"t1"}]');
    expect(calls.at(-1)).toBe('GET /api/v1/terminal/drawings?ticker=BBCA');
  });

  it('writes the changes waiting to the layout they were made in, then reads the next one', async () => {
    drawingScope.set(L1);
    const d = accountDrawings(() => {}, 5000);                   // a long pause: the change is still waiting
    await edge.session();
    await d.load('BBCA', 'chart', localKey(L1, 'BBCA'));
    d.save('BBCA', 'chart', '[{"id":"waiting"}]', localKey(L1, 'BBCA'));
    await d.setLayout(L2, false);
    expect(sets[L1].chart.drawings).toEqual([{ id:'waiting' }]);
    expect(await d.load('BBCA', 'chart', localKey(L2, 'BBCA'))).toBe('[]');
    expect(calls.at(-1)).toBe(`GET /api/v1/terminal/drawings?ticker=BBCA&layout=${L2}`);
    // a layout deleted: what waited goes with it, nothing is written
    d.save('BBCA', 'chart', '[{"id":"lost"}]', localKey(L2, 'BBCA'));
    const before = calls.length;
    await d.setLayout(null, true);
    expect(calls.length).toBe(before);
  });

  it('an older layout shows the set kept without a layout until its first save, which takes the set and its alerts', async () => {
    sets[L1] = { chart:{ drawings:[{ id:'t1' }], revision:4, inherited:true } };
    drawingScope.set(L1);
    const taken = vi.fn();
    const d = accountDrawings(() => {}, 0, taken);
    await edge.session();
    expect(await d.load('BBCA', 'chart', localKey(L1, 'BBCA'))).toBe('[{"id":"t1"}]');
    expect(drawingScope.reads('BBCA', { set_id:'chart' })).toBe(true);
    d.save('BBCA', 'chart', '[{"id":"t1"},{"id":"t2"}]', localKey(L1, 'BBCA'));
    await wait();
    expect(JSON.parse(String((fetch as any).mock.calls.find((c: any[]) => c[1]?.method === 'PUT')[1].body)).revision).toBe(4);   // the inherited revision
    expect(taken).toHaveBeenCalledTimes(1);
    expect(drawingScope.reads('BBCA', { set_id:'chart' })).toBe(false);
  });

  it('a layout deleted elsewhere: said once, nothing kept in this browser', async () => {
    drawingScope.set(L1); layoutGone = true;
    const said: string[] = [];
    const d = accountDrawings(t => { said.push(t) }, 0);
    await edge.session();
    expect(await d.load('BBCA', 'chart', localKey(L1, 'BBCA'))).toBe('[]');
    d.save('BBCA', 'chart', '[{"id":"x"}]', localKey(L1, 'BBCA'));
    await wait();
    expect(said.length, JSON.stringify(said)).toBe(1);
    expect(said[0]).toMatch(/deleted on another device or tab/);
    expect([...local.m.keys()].filter(k => k.startsWith('ml.drawings.'))).toEqual([]);
  });
});

describe('the page', () => {
  it('keys this browser\'s copy by the layout', () => {
    expect(localKey(null, 'BBCA')).toBe('ml.drawings.BBCA');
    expect(localKey(L1, 'flow.BBCA')).toBe(`ml.drawings.${L1}.flow.BBCA`);
    expect(NOT_LAYOUT.some(p => localKey(L1, 'BBCA').startsWith(p))).toBe(true);   // never a layout setting
  });

  it('runs an undo step only in the layout it was taken in', () => {
    const steps: { undo(): void; redo(): void }[] = [];
    let scope = 0;
    const push = layoutHistory({ push:e => { steps.push(e) } }, () => scope);
    const done: string[] = [];
    push(() => done.push('undo 1'), () => done.push('redo 1'));
    steps[0].undo();
    scope++;                                                     // Make a copy: another layout holds the drawings now
    push(() => done.push('undo 2'), () => done.push('redo 2'));
    steps[0].redo(); steps[1].undo();
    expect(done).toEqual(['undo 1', 'undo 2']);
  });

  it('marks and counts an alert only where it reads a set shown (a copy holds drawings of the same ids)', () => {
    const cond = (layout_id?: string) => ({ kind:'drawing', subject:{ kind:'price', field:'close' }, op:'crosses',
      drawing:{ set_id:'chart', drawing_id:'d1', ...(layout_id ? { layout_id } : {}) } }) as Condition;
    const a = (id: string, c: Condition) => ({ alert_id:id, ticker:'BBCA', conditions:[c] }) as unknown as Alert;
    const alerts = [a('a1', cond(L1)), a('a2', cond(L2)), a('old', cond())];
    const reads = (_t: string, ref: { layout_id?: string }) => ref.layout_id === L1;
    expect([...alertsByShownDrawing(alerts, 'BBCA', reads).get('chart/d1')!].map(x => x.alert_id)).toEqual(['a1']);
    expect(alertsByShownDrawing(alerts, 'TLKM', reads).size).toBe(0);
  });

  it('a new alert names the layout its drawing is in', () => {
    const c = { kind:'drawing', subject:{ kind:'price', field:'close' }, op:'crosses', drawing:{ set_id:'chart', drawing_id:'d1' } } as Condition;
    expect((withLayout(c, L1) as any).drawing).toEqual({ set_id:'chart', drawing_id:'d1', layout_id:L1 });
    expect(withLayout(c)).toBe(c);
  });

  it('reads the open layout from its mark', () => {
    const m = new Map<string, string>([[ACTIVE_KEY, JSON.stringify({ id:L1, name:'Swing', revision:3 })]]);
    expect(activeLayoutId(k => m.get(k) ?? null)).toBe(L1);
    m.set(ACTIVE_KEY, JSON.stringify({ id:'nope' }));
    expect(activeLayoutId(k => m.get(k) ?? null)).toBeNull();
    m.set(ACTIVE_KEY, '{bad');
    expect(activeLayoutId(k => m.get(k) ?? null)).toBeNull();
    expect(activeLayoutId(() => null)).toBeNull();
  });
});
