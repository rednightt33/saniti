/* ERRORS M819 (EXEC-SYNC-15DES, UD215 A): which Terminal data sets a principal holds is read from the catalog route
   (kind dataset), never from edge.can(): the session answer lists flags only, so an item key such as
   terminal.dataset:live is true for '*' alone. The page opens the 10-minute stream or the hourly candle by
   locks.dataset (live.ts), so a Paid, Free or visitor principal gets what its plan holds. */
import { afterEach, describe, expect, it, vi } from 'vitest';

/* the page's session client is one per page: each case loads the modules afresh, as a new page would */
async function fresh() {
  vi.resetModules();
  const { edge } = await import('../../../shared/edge-session');
  const { lockRules } = await import('../../src/data/live');
  return { edge, lockRules };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers:{ 'Content-Type':'application/json' } });
const access = (capabilities: string[]) => ({ plan:'free', role:'user', status:'active', mfa_ok:true, seed:false, owner_key:'u_1',
  next:null, version:`db-${capabilities.join('').length}0123456789ab`.slice(0, 15), capabilities, limits:{ 'terminal.tickers':['BBCA'] } });

function stub(capabilities: string[], datasets: string[]) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const u = String(url); asked.push(u);
    if (u === '/api/v1/auth/session') return json(200, { authenticated:true, login:'f', owner_key:'u_1', csrf_token:'t', access:access(capabilities) });
    const m = /^\/api\/v1\/catalog\/(.+)$/.exec(u);
    if (m) return json(200, { kind:m[1], entries:(m[1] === 'dataset' ? datasets : []).map(id => ({ id, stage:'released' })) });
    return json(404, {});
  });
  return asked;
}
afterEach(() => vi.unstubAllGlobals());

describe('the data sets a principal holds (locks.dataset)', () => {
  it('reads them from the catalog for a principal without *, and edge.can() would have said no', async () => {
    const asked = stub(['terminal.view'], ['price', 'intraday', 'live_hourly']);
    const { edge, lockRules } = await fresh();
    await edge.session();
    const locks = await lockRules();
    expect(locks.dataset?.('live_hourly')).toBe(true);
    expect(locks.dataset?.('live')).toBe(false);
    expect(edge.can('terminal.dataset:live_hourly')).toBe(false);          // the cause of M819: an item key is never listed
    expect(asked).toContain('/api/v1/catalog/dataset');
  });
  it('holds every data set under * without reading the catalog', async () => {
    const asked = stub(['*'], []);
    const { edge, lockRules } = await fresh();
    await edge.session();
    const locks = await lockRules();
    expect(locks.dataset?.('live')).toBe(true);
    expect(asked.some(u => u.startsWith('/api/v1/catalog/'))).toBe(false);
  });
});
