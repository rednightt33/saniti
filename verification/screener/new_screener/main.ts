import { start } from './page.ts';
import { server } from './dummy.ts';
const { data, catalog, published } = JSON.parse(document.getElementById('boot')!.textContent!);
start(server(data, catalog.indicators, catalog.radar, published, catalog.timeframes), catalog);
