/* The Watchlist for a visitor and the Free plan (the user 2027-01-01, three pictures: Indicators, Add ticker, Corporate action and Cards open). In the windows Add stocks and Indicators one searches, adds and changes as with an account; Done and Save ask ("They can
   edit, and then when they click done, baru muncul PI"). What was tried is kept nowhere: a window closed by its X, Cancel, Escape or a press beside it leaves the list as it was. The four suggestions are of our choosing. */
(() => { const V = EdgeVisitor; localStorage.setItem('edge.watchlist.view', JSON.stringify({active: '', view: 'table'}));      // kept in memory for this load alone (edge-visitor.js)
  V.style('.tog[aria-pressed=true]:hover{color:var(--surface,#fff)!important}');
  V.hooks.suggest = ['ARTO', 'BYAN', 'BRIS', 'CUAN'];
  let list = null, own = 0, open = false; const copy = () => JSON.parse(JSON.stringify(list));
  V.answer('GET', /^\/api\/v1\/watchlist\/lists$/, async () => { if (!list) { const r = await fetch('/api/v1/visitor/watchlist/lists', {credentials: 'same-origin'}); if (!r.ok) return r; V.limits = await r.json(); list = V.limits.lists[0]; own = list.tickers.length } return {...V.limits, lists: [copy()]} });
  V.answer('POST', /^\/api\/v1\/watchlist\/lists\/[^/]+\/tickers$/, (_, body) => { const has = t => list.tickers.some(x => x.ticker === t), added = body.tickers.filter(t => !has(t)); for (const ticker of added) list.tickers.push({ticker, position: list.tickers.length}); return {added, already: body.tickers.filter(t => !added.includes(t)), list: copy()} });
  const f = () => { const d = document.querySelector('.addd'); if (d) { open = true; return } if (!open) return; open = false; if (list && list.tickers.length > own) { list.tickers.length = own; void V.hooks.relist?.() } };
  V.start(() => new MutationObserver(f).observe(document.body, {childList: true, subtree: true})) })();
