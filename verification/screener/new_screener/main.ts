import { start } from './page.ts';
import { invented, server } from './dummy.ts';
import catalog from '../../../apps/screener-table/catalog.json';
const boot = JSON.parse(document.getElementById('boot')!.textContent!), c = catalog as any;
start(server(boot, new Map(c.indicators.map((i: any) => [i.id, i])), c.radar), c);
(window as any).__inv = invented;
