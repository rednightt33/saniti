/* CRITERIA.md K3: what the running engine says of itself. */
const h = await (await fetch('http://alert-worker.railway.internal:8080/health')).json(), failing = Object.entries({ live: h.live_source, files: h.files_source, ...(h.coins ?? {}) }).filter(([, x]) => x?.failing).map(([k]) => k); console.log('OUT', JSON.stringify(h));
const bad = [!h.ok && 'not ok', failing.length && `failing: ${failing}`, Object.values(h.blind ?? {}).some(x => x.alerts) && 'an alert is not read', Object.values(h.sites).some(x => x.unreadable) && 'an alert is unreadable', h.slow_cycles && `${h.slow_cycles} readings over the budget`, Date.now() - Date.parse(h.last_cycle_at) > 60_000 && 'no reading for a minute'].filter(Boolean);
console.log('VERDICT', bad.length ? bad.join('; ') : 'WELL'); process.exit(0);
