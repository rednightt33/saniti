/* EXEC-BROKER-PNL P5: every text the Broker P&L page shows, in plain English (the EDGE pages' language; the shell's own
   words are static/edge-labels.js). Taken from the user's prototype (edge-broker-pnl-final.html), its Client filter and
   its "Dummy data" wording dropped (UD118; real files), its empty states made one kind (D-12). */
import type { Beh } from './model.ts';
import { UNI_FRAME_WORDS } from '../../shared/uni-frame.ts';

export const BEH: Record<Beh, string> = { dipadd: 'Add on dip', dipsell: 'Sell on dip', rallyadd: 'Add on rally', rallysell: 'Sell on rally' };
export const BSH: Record<Beh, string> = { dipadd: 'Dip buy', dipsell: 'Dip sell', rallyadd: 'Rally buy', rallysell: 'Rally sell' };
export const W = {
  page: {
    title: 'Broker P&L',
    purpose: 'Which stocks have brokers holding at a loss, and how they are trading it. Positions to study, not buy or sell signals.',
  },
  pills: {
    prices: (d: string) => `Prices to ${d}`,
    pricesTip: 'The newest final daily close of the market.',
    pricesName: 'Prices', brokerName: 'Broker', to: (d: string) => `to ${d}`,
    broker: (d: string) => `Broker data to ${d}`,
    brokerTip: 'Every figure on this page ends on this broker date: the closes are read on the same sessions.',
    notes: (n: number) => `${n} data note${n === 1 ? '' : 's'}`,
  },
  bar: {
    filters: 'Filters', period: 'Period', show: 'Show', behaviour: 'Behaviour', investor: 'Investor type', broker: 'Broker', ticker: 'Ticker', accumulation: 'Accumulation',
    custom: 'Custom',
    customTip: 'Pick dates, or press Alt+B over a price chart and drag',
    customSet: (a: string, b: string) => `${a} – ${b} · click to change, or press Alt+B over a price chart and drag`,
    all: 'All', uw: 'Underwater', pf: 'In profit', domestic: 'Domestic', foreign: 'Foreign', any: 'Any',
    // the Accumulation criteria's own labels and tooltips come from edge-bff (catalog/broker_pnl_criteria.json); a criterion
    // held back says so in its tooltip
    accRelease: { lab: 'Beta only: not on the live site yet', preview: 'Admin preview' } as Record<string, string>,
    // UD152 (the user 2026-12-07: "catatan 'pilih tipe investor atau broker dulu'"): a criterion over the group's own net,
    // off while the group is every broker-side
    accNeedsGroup: 'Pick an Investor type or a broker first',
    accNeedsGroupTip: 'Pick an Investor type or a broker first: with every broker-side in the group, each lot one side bought and another sold, so the group\'s net is about 0 and this test means nothing.',
    // UD162 (the user 2026-12-08: "Broker: All | Chosen ... hanya klik chose yang membuka pop up box"; Investor type while
    // Chosen is set per broker: "OK")
    chosen: 'Chosen', chosenTip: 'Choose brokers, each with its investor types, or a whole broker class',
    typPerBroker: 'Set per broker while Broker is Chosen: change it in the Chosen box',
    allBrokers: 'All brokers', allTickers: 'All tickers', brokers: (n: number) => `${n} brokers`, tickers: (n: number) => `${n} tickers`,
    reset: 'Reset filters',
    waitDaily: 'Corr. and the up share of this filter are being computed…',
    noTrade: (who: string) => `No trade or position in this period: ${who}.`,
    dailyFailed: 'Corr. and the up share of this filter could not be computed; they show “—”.',
  },
  picker: {
    brokers: 'Brokers', tickers: 'Tickers', searchBroker: 'Search broker code', searchTicker: 'Search ticker or company',
    selectAll: 'Select all', selectShown: 'Select all shown', count: (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`,
    added: (noun: string, n: number) => `Added ${noun}s · ${n}`, clear: 'Clear', none: (noun: string) => `None added: all ${noun}s are included`,
    noMatch: 'No match', cancel: 'Cancel', apply: (n: number) => (n ? `Apply · ${n}` : 'Apply · all'), remove: (v: string) => `Remove ${v}`,
    allSectors: 'All sectors', sector: 'Sector', openStock: 'Open a stock',
  },
  // the Stocks table's ticker filter (the user 2026-12-06): a search box, its picker a floating panel; Ctrl K / ⌘ K is the
  // page's jump to one stock, not this
  // the Universe filter (the user 2026-12-06: "filter by sektor, by industry, ataupun by index")
  uni: {
    // the dialog's title, search, rule sentence, buttons and match line: its shared frame's (shared/uni-frame.ts
    // UNI_FRAME_WORDS, UD497 B); the filter's hover reads the same rule sentence (`tip`)
    label: 'Universe', all: 'All stocks',
    edit: 'Change the sector, industry and index filter', clear: 'Clear the sector, industry and index filter',
    groups: { sector: 'Sector', industry: 'Industry', index: 'Index' } as Record<string, string>,
    many: (g: string, n: number) => `${n} ${g === 'sector' ? 'sectors' : g === 'industry' ? 'industries' : 'indexes'}`,
    noLists: 'The index lists are not in this publication yet: the next one carries them.',
    tip: UNI_FRAME_WORDS.rule,
  },
  tkq: {
    ph: 'Filter by ticker or company', more: 'Add or change tickers', label: 'Filter the Stocks table by ticker',
    clear: 'Clear the ticker filter', panel: 'Filter the table by ticker', hint: 'Drag to move', drag: 'Drag the panel by its head or any free area',
  },
  cus: {
    // the popover (the user 2026-12-06: "ugly pop up window"): fields, a calm hint of the bounds, a short inline error
    from: 'From', to: 'To', altb: 'over a price chart, then drag across the days', or: 'Or press',
    count: (n: number) => `${n} session${n === 1 ? '' : 's'}`,
    cap: (min: number, max?: number) => (max ? `${min} to ${max} sessions (3 months)` : `At least ${min} sessions`),
    cancel: 'Cancel', apply: 'Apply', empty: 'Pick both dates first.', label: 'Custom period',
    loading: 'Computing every stock for this period…',
    // UD203: the worker sleeps when nobody uses it and loads the data on the first ask
    warming: 'Preparing the figures for a Custom period. After a quiet spell this takes up to a minute…',
    tooLong: (max: number, n?: number) => `${n ? `${n} sessions: at most` : 'At most'} ${max} sessions (3 months). Pick a later start or an earlier end.`,
  },
  altb: { hint: 'Drag, or click the first and the last day', last: ' · click the last day', cancel: 'Cancel' },
  ribbon: { charts: 'Charts', stocks: 'Stocks', hidden: (n: number, unit: string) => `${n} ${unit} hidden · click to show`, hide: (l: string) => `Hide ${l}`, show: (l: string) => `Show ${l}`, cards: 'cards', stocksUnit: 'stocks' },
  table: {
    title: 'Stocks',
    sub: (n: number, per: string) => `${n} stock${n === 1 ? '' : 's'} · lots the group added in ${per}, their average cost against the close · click a row for details`,
    // check C1207-H03, H04: the figures kept on screen while a new period's (or filter's) are read
    stale: (n: number, old: string, now: string) => `Showing ${old} (${n} stock${n === 1 ? '' : 's'}) while ${now} is read…`,
    cols: { t: 'Ticker · name', ss: 'Sector', last: (d: string) => `Close ${d}`, chg: (p: string) => `Price ${p}`, netL: 'Group net lots', netF: 'Net ÷ value', corr: 'Corr.', gCost: 'Avg cost', gDist: 'Close vs cost', unr: 'Unrealized P&L', uw: 'Underwater', depth: 'Depth', nearest: 'Nearest cost' },
    corrTip: 'Correlation of the daily return with the group\'s daily net value over the value traded (at least 20 sessions)',
    netFTip: 'The group\'s net value over the value traded in the period',
    // UD129: the two figures of the side panel that went, as columns
    depthTip: 'Depth: the unrealized loss of the underwater broker-sides over their cost (lots × 100 × average cost). More negative is deeper.',
    nearestTip: 'Nearest cost: the lowest average cost among the underwater broker-sides, the first cost the price meets on the way up. The grey figure is how far it is above the close.',
    nearestCell: (px: string, pct: string, d: string) => `Nearest underwater cost ${px}: ${pct} above the close of ${d}`,
    // UD129: the price returns end at the newest price date, not the broker date; their horizons come from the file
    retGroup: (d: string) => `Price to ${d}`,
    retGroupTip: (end: string, broker: string) => `Price change to the newest price date, ${end}. The other columns end on the broker date, ${broker}.`,
    retTip: (key: string, sessions: number | null, end: string, from: string, broker: string) => `${key}: the close of ${end} over ${sessions == null ? `the last close of the year before (${from})` : `the close ${sessions} sessions before (${from})`}, minus 1. “—”: no close on that day (listed later). The other columns end on the broker date, ${broker}.`,
    retFailed: 'The price returns could not be read.',
    sortTip: 'Click to sort: a second click reverses, a third takes the column out',
    clearSort: 'Clear sort',
    of: (a: number, b: number) => `${a} of ${b}`,
    open: (t: string) => `Open ${t} detail`,
    empty: 'No stocks match these filters.', resetAll: 'Reset filters',
    foot: 'Group = the broker-sides left by the filters · values in Rp at the close · 1 lot = 100 shares',
  },
  // the selected stock's words (the side panel went 2026-12-05; its Terminal button is in the cost card's head)
  side: {
    none: 'No stock selected', noRows: 'No row to pick: loosen the filters.', terminal: 'Open in Terminal',
    loading: 'Reading this stock\'s brokers…',
  },
  scatter: {
    uw: 'Depth vs size', pf: 'Gain vs size',
    uwSub: 'How far below cost (x) and how much is stuck (y)', pfSub: 'How far above cost (x) and how much (y)',
    xUw: 'Avg depth below cost  ← deeper underwater', xPf: 'Avg gain above cost  → further in profit',
    yUw: 'Unrealized loss (Rp, log)', yPf: 'Unrealized gain (Rp, log)',
    quadUw: ['Deep and large', 'Shallow and large'], quadPf: ['Small gain, large', 'Big gain, large'],
    loss: 'Underwater loss', gain: 'Paper gain', depth: 'Avg depth', gainPct: 'Avg gain', sides: 'Broker-sides',
    inView: (a: number, b: number) => `${a} of ${b} stocks in view`, hidden: (n: number) => `${n} label${n > 1 ? 's' : ''} left out where they overlap`,
    empty: 'No positions match these filters.', expand: 'depth vs size',
    // UD130 (the user 2026-12-06: "Top 30 / 100 / Semua"): the largest stocks drawn and labelled, the rest faint
    top: 'Stocks drawn in full',
    topL: { '30': 'Top 30', '100': 'Top 100', all: 'All' } as Record<string, string>,
    topTip: (v: string, uw: boolean, labels: number) => (v === 'all' ? `Every stock drawn in full; the ${labels} ${uw ? 'largest losses' : 'largest gains'} labelled`
      : `The ${v} stocks with the ${uw ? 'largest underwater loss' : 'largest paper gain'} in view drawn and labelled; the rest as faint dots. Zoomed in, the ${v} largest of the stocks in view`),
    topNote: (n: number, of: number) => `Top ${n} of ${of} stocks · the rest faint`,
    // the user 2026-12-06 ("kalau zoom in, in enough, keluarin saja nama tickernya"): zoomed, the top N are those in view
    inViewTop: (a: number, b: number, n: number) => `${a} of ${b} stocks in view · the ${n} largest in full, the rest faint`,
  },
  trap: {
    title: 'Close and avg cost', expand: 'broker cost chart',
    sub: (sector: string, ind: string, per: string, f: string) => `${sector} · ${ind} · ${per} · ${f}`,
    heads: { key: 'Broker', beh: 'Behaviour', inv: 'Lots', pct: '%', avg: 'Avg' },
    keyUw: 'underwater', keyPf: 'in profit', keyLink: 'grey line = whose cost',
    foot: (shown: number, held: number, uw: number) => `${shown} of ${held} holders · ${uw} underwater`,
    empty: 'No broker-side holds stock from this period with these filters.',
    rowTip: 'Click to pin its cost line (again to remove) · Ctrl/⌘-click to select for a group · right-click for options',
    groupTip: (open: boolean) => `Click to pin its avg cost on the chart (click again to remove) · arrow to ${open ? 'collapse' : 'expand'} · right-click for options`,
  },
  inv: {
    title: (t: string) => `Who holds the inventory · ${t}`, titleNone: 'Who holds the inventory', expand: 'who holds the inventory',
    subShort: (p: string) => `Lots held from buys in ${p}, by broker · close (right)`,
    subLong: (p: string, f: string) => `Lots still held from buys in ${p}, stacked by broker (left) · close (right) · ${f}`,
    heads: { key: 'Broker', inv: 'Lots held', invS: 'Lots', share: 'Share', avg: 'Avg cost', avgS: 'Avg', dist: 'Close vs cost', distS: 'vs cost', corr: 'Corr.' },
    // UD142 definition A: the page's Corr. for one broker-side
    corrTip: 'Corr.: how this broker-side traded with the price over the period, from −1 to +1. Positive: it bought on the days the price rose (and sold on the days it fell). Negative: it bought on the days the price fell, absorbing the selling. Each day\'s net buying over the stock\'s traded value that day, against that day\'s price change; — under 20 sessions. Click to sort.',
    corrCell: (v: string) => `Corr. ${v}: its daily net buying against the daily price change over the period`,
    corrNone: 'Corr.: fewer than 20 sessions in the period',
    foot: (n: number, lots: string) => `${n} holders · ${lots} lots · click to select`,
    other: (n: number) => `Other ${n}`, close: 'Close', legend: 'Layers of the chart',
    axX: 'Session date', axY: 'Lots held', axR: 'Close (Rp)',
    // RF34: lots held before the stock's first close, out of the default view (cards.ts invHome)
    early: (d: string) => `Lots held before the first close (${d}): zoom out to see them`, earlyShort: 'Lots before the first close: zoom out',
  },
  // a window's working set of brokers (the user 2026-12-06: "remove all broker ... start from scratch")
  ws: {
    remove: 'Remove all brokers', removeTip: 'Start from no broker in this window and add the ones you want; the page keeps its filters',
    label: 'Brokers here', none: 'None', all: 'All brokers', allTip: 'Back to every broker the page\'s filters leave',
    pickT: 'Brokers in this window', pickNone: 'None added: the window shows no broker',
    brokers: 'Brokers', allShort: 'All', applyAll: 'Apply · all', noneTxt: 'no broker',
    apply: (n: number) => (n ? `Apply · ${n}` : 'Apply · none'),
    empty: 'No broker chosen: pick the brokers to show with the Brokers button.',
    paneName: (ks: string[]) => (ks.length <= 3 ? ks.join(', ') : `${ks.length} brokers`),
  },
  win: {
    lotsHeld: 'lots held', soldOut: 'sold out', groups: 'Groups',
    layerAdd: 'Add to the layers', layerPre: 'Layers + ', layerPickT: 'Add to the layers',
    layerPickNone: 'None added: the ten largest holders are the layers',
    layerApply: (n: number) => (n ? `Apply · ${n}` : 'Apply · none'),
    holders: 'Holders at the period end',
    close: 'Close window', expand: (l: string) => `Expand ${l}`, expandTip: 'Expand',
    trapT: (t: string) => `Close and avg cost · ${t}`, trapS: (n: string, p: string, f: string) => `${n} · every broker-side holding stock from ${p} · ${f}`,
    trapTable: (t: string) => `Broker-sides in ${t}`, trapTableS: (n: number, uw: number, exited: number, p: string) => `${n} holding · ${uw} underwater${exited ? ` · ${exited} sold out (not listed)` : ''} · ${p}`,
    trapRead: 'How to read. Each dashed line is one broker-side\'s average cost, drawn from where the close last crossed it. Hover or click a row (or click a line) to highlight that broker\'s cost; click again to clear. Lines above the close are underwater. Candles: scroll to zoom, drag to move, Shift + scroll to move sideways; grey candles are outside the period.',
    altbRead: ' Alt + B over the chart picks the period.',
    invT: (t: string) => `Who holds the inventory · ${t}`, invS: (p: string, f: string) => `Lots still held from buys in ${p}, stacked by broker · close (right) · ${f}`,
    invRead: 'How to read. The height of the stack is the lots still held at each session. The ten largest holders are the layers; add a broker to make it one. Click a layer or a holder\'s row to select it, a legend item to hide it. Scroll to zoom the dates, drag inside to move, drag an axis to stretch it, double-click an axis to reset it.',
    depthT: (uw: boolean) => (uw ? 'Depth vs size' : 'Gain vs size'), depthTable: (uw: boolean) => (uw ? 'Stocks with underwater brokers' : 'Stocks with brokers in profit'),
    depthTableS: (n: number, uw: boolean, p: string) => `${n} stocks · # = rank by ${uw ? 'loss' : 'gain'} · ${p}`,
    // the chart zoomed: the list holds the stocks in its view (the page's Stocks table does not change)
    depthTableIn: (a: number, b: number, uw: boolean, p: string) => `${a} of ${b} stocks in the chart's view · # = rank by ${uw ? 'loss' : 'gain'} · ${p}`,
    depthRead: 'How to read. Each dot is a stock; the dashed lines are the medians. Scroll to zoom, or hold Ctrl (⌘ on a Mac) and drag a box to zoom into it; drag inside to move, drag an axis to stretch it, double-click an axis to reset it. Zoomed, the list holds the stocks in view. Click a dot or a row to select the stock.',
    searchStock: 'Search ticker or name', searchBroker: 'Search broker', noMatch: (noun: string, q: string) => `No ${noun} matches “${q}”`,
    cols: { rank: '#', t: 'Ticker · name', sector: 'Sector', depth: 'Depth', gain: 'Gain', loss: 'Loss', uw: 'Underwater', pf: 'In profit' },
  },
  pos: { key: 'Broker', beh: 'Behaviour', inv: 'Lots', avg: 'Avg cost', pct: '%', unreal: 'Potential unrealized', real: 'Potential realized' },
  stock: {
    searchOther: 'Search a ticker or company',
    stockL: 'Stock', brokerL: 'Broker', periodL: 'Calculation period', sessions: (n: number) => `${n} sessions`,
    periodTip: 'Average cost, lots and P&L count the buys and sells in this period. Change it here, or press Alt + B over the chart and drag.',
    bigDays: 'Big buy and sell days on the price', show: 'Show on chart',
    runs: 'Big-day arrows', runsTip: 'One arrow per run of big buy or sell days of the lots pane (the brokers clicked in the table, else the group), on the biggest day of the run. Label = total lots of the run · number of days.',
    cum: 'Cumulative net', cost: 'Cost lines', hideT: (l: string) => `Hide ${l.toLowerCase()}`, showT: (l: string) => `Show ${l.toLowerCase()}`,
    pnl: (t: string) => `Broker P&L in ${t}`, pnlS: (h: number, uw: number, p: string) => `${h} holders · ${uw} underwater · ${p}`,
    mx: 'Brokers × last 10 sessions', mxS: (a: string, b: string, h: number) => `Net lots traded per session (bought green, sold red) · ${a} – ${b} · ${h} broker-sides`,
    split: 'Resize tables', splitTip: 'Drag to resize · double-click to reset', vsplit: 'Resize chart and tables',
    collapse: 'Collapse table', expandT: 'Expand table',
    // EXEC-TERMINAL-REFINE R16: a table of the stock window takes the whole right panel (the Sector windows' "Enlarge table")
    enlarge: 'Enlarge table', both: 'Show both',
    loading: 'Reading this stock\'s prices and brokers…', failed: 'This stock\'s data could not be read.', retry: 'Try again',
    noPos: 'No broker-side holds this stock in the period with these filters.', short: 'This stock has too few sessions in the window for the period.',
    window: (a: string) => `History from ${a}`,
    liveCut: 'The live site shows one year of history.',
  },
  lw: {
    price: 'Price (Rp)', netLots: 'Net lots', date: 'Session date', pane: 'Group net lots per session', cumPane: '— cumulative (own scale)',
    paneSel: (what: string) => `Net lots per session · ${what}`,
    selNet: 'Net',
    netsOut: 'Every broker-side together nets to 0 lots each session: each lot one bought, another sold. Click a broker or a group in the table, or pick an Investor, a Show or a Broker filter, to see one side of the trade.',
    // check C1207-H01: the same where the pane is short (a phone)
    netsOutShort: 'Nets to 0 lots each session. Click a broker or pick an Investor to see one side.',
    groupNet: 'Group net', cumulative: 'Cumulative', outside: 'outside the period', closeOnly: ' · close only (no open/high/low in the data)',
    noLib: 'The chart could not be drawn.',
    day: { buy: 'buy', sell: 'sell', lots: 'lots', close: 'close', buyers: 'Top net buyers', sellers: 'Top net sellers', none: 'none',
      days: (n: number) => `${n} days`, many: 'Lots summed over the days; price = lots-weighted average of those days', one: 'Ctrl/⌘-click more bars to add days · Shift-click for a range', closeTip: 'Close the day detail' },
  },
  // the matrix cell's card (check C1207-H09: the day's change was labelled "Lots held", read as a negative holding)
  mx: { change: 'Change in lots held', held: 'Lots held that day', traded: 'Net traded', none: 'none', close: 'Close' },
  groups: {
    uw: 'Underwater', pf: 'In profit', name: (n: number) => `Group ${n}`, selected: (n: number) => `${n} broker${n > 1 ? 's' : ''} selected`,
    group: 'Group', groupN: (n: number) => `Group ${n} brokers`, clear: 'Clear', clearN: (n: number) => `Clear selection (${n})`, atLeast: 'Select at least 2 brokers',
    select: (k: string) => `Select ${k} for a group`, out: (k: string, g: string) => `Remove ${k} from “${g}”`, rename: 'Rename group', ungroup: (g: string) => `Ungroup “${g}”`,
    collapse: 'Collapse group', expand: 'Expand group', hint: 'Ctrl/⌘-click more brokers to group them', nameL: 'Group name',
  },
  zoom: { reset: 'Reset zoom' },
  // the ticker search (search.ts; the Terminal's box, the user 2026-12-06)
  search: {
    label: 'Search stocks', placeholder: 'Search ticker or company name', results: 'Results', all: 'All stocks', group: 'Group by sector',
    keys: '↑↓ Navigate · Enter Select · Esc Close', by: 'Search by ticker, company or sector',
    none: (q: string) => `No stock matches “${q}”`,
    outside: 'Not in the table', outsideTip: 'The filters leave this stock out of the table: Enter opens its window',
  },
  status: {
    loading: 'Loading the Broker P&L…', retry: 'Try again',
    failed: 'The Broker P&L could not be loaded.', empty: 'No stock in the data yet.', emptySub: 'The publisher has not written the Broker P&L files yet. Try again after the next broker round.',
  },
  // check C1207-G04: the stocks whose broker basis is open (pending or unresolved), named where their figures are shown
  basis: {
    tag: 'Basis',
    action: (type: string, ex: string, status: string) => `${(type || 'corporate action').toLowerCase().replace(/_/g, ' ').replace(/^right issue$/, 'rights issue')} ex ${ex} (${status})`,
    tip: (acts: string) => `Broker basis open: ${acts}. Its lots and prices before the ex date are read as traded, not scaled to the published prices, so this period's figures mix two bases.`,
    note: (list: string) => `Broker basis open (lots before the ex date not scaled): ${list}`,
    win: (acts: string) => `Broker basis open in this period: ${acts}`,
  },
  notes: {
    short: (n: number) => `Only ${n} sessions of history: the period is cut to them`,
    basis: 'The broker basis of this stock is not in your plan: its lots and prices are read as traded around corporate actions.',
  },
  filt: {
    allInv: 'all investors', dom: 'Domestic', fgn: 'Foreign', allBrk: 'all brokers', brks: (n: number) => `${n} brokers`,
  },
  err: {
    offline: 'EDGE could not be reached. Check the connection and try again.',
    signedOut: 'Your EDGE session has ended. Sign in again to see the Broker P&L.',
    unavailable: 'The Broker P&L data could not be read right now. Try again in a minute.',
    notPublished: 'The Broker P&L files are not published yet. Try again after the next broker round.',
    // terminal-api's refusals of a Custom period (CONTRACT.md section 5: one answer covers about a year of sessions)
    reason: {
      custom_range_too_long: 'This period is too long for one calculation: about one year of sessions at most. Pick a later start or an earlier end.',
      custom_range_too_large: 'This period holds more data than one calculation can carry. Pick a later start or an earlier end.',
    } as Record<string, string>,
  },
};
