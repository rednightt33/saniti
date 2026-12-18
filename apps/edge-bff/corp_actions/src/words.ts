/* EXEC-CORP-ACTION F5: every text the Corporate Actions page shows, in plain English (the EDGE pages' language; the shell's
   own words are static/edge-labels.js). The reasons a Remarks figure is hidden follow CORP_ACTION_FORMULAS.md section 6,
   one sentence per status, so a viewer reads why a dash stands where a figure could be. */
/** UD436 "B" (the user 2026-12-18): the History panel's head holds its count and the type switch on one line at every laptop
    width; a narrow panel (244 px from 1,181 px, ca-check1 V-1) leaves out the count's last words, which stay in its title and
    are read aloud (corp_actions.css "UD436"). [the words always shown, the words a narrow panel leaves out] */
const histParts = (n: number): [string, string] => [`History · ${n}`, ` event${n === 1 ? '' : 's'}`];
const loadingParts: [string, string] = ['History · loading', ' earlier events'];
export const W = {
  page: {
    title: 'Corporate Actions',
    purpose: 'Dividends, bonus shares, splits, rights issues, warrants, tender offers and shareholder meetings of IDX stocks, with every date the source gives.',
  },
  pills: {
    events: (d: string) => `Events to ${d}`,
    eventsTip: (d: string, src: 'loaded' | 'round' | 'file') => src === 'loaded'
      ? `The latest Stockbit round finished ${d} (WIB). Every round reloads all events.`
      : src === 'round'
        ? `The latest Stockbit round that added corporate actions finished ${d} (WIB). Every round reloads all events.`
        : `Corporate actions loaded from Stockbit to ${d}.`,
    prices: (d: string) => `Prices to ${d}`,
    pricesTip: 'The last close used by the Remarks of upcoming and running events.',
    today: (d: string) => `Status as of today, ${d}`,
    todayTip: 'Upcoming, Running and Past, and the Period windows, are measured from today\'s date in Jakarta (WIB).',
  },
  bar: {
    events: 'Events',
    q: 'Ticker or company', qLabel: 'Find a ticker or company (searches every date)',
    kw: 'Keyword', kwLabel: 'Keyword: event type, key-date word, warrant code, venue, time (searches every type and date)',
    kwTip: 'Matches the event type, the key-date word under the key date (Ex date, Trading from, Offer starts, Meeting, Expose), the structured warrant code, the meeting or expose venue and time. Searches every type and every date.',
    clearQ: 'Clear ticker search', clearKw: 'Clear keyword',
    status: 'Status', period: 'Period', sort: 'Sort',
    keepOne: 'Keep at least one status selected.',
    custom: 'Custom', customTip: 'Pick a key-date range',
    all: 'All', allTip: 'Every key date',
    since: (d: string) => `Key date on or after ${d} (upcoming included)`,
    noteAll: 'all key dates', noteSince: (d: string) => `key date ≥ ${d}`, noteRange: (a: string, b: string) => `${a} – ${b}`,
    reverse: 'Reverse the order',
  },
  scope: {
    q: (q: string) => `“${q}”: every date shown, Period paused.`,
    kw: (kw: string) => `“${kw}”: every type and date searched, Type and Period paused.`,
    both: 'Every type and date searched, Type and Period paused.',
    more: (n: string) => `${n} more in types not selected.`,
    showAll: 'Select all types',
  },
  types: { head: 'Types', all: 'Select all', none: 'Clear', group: { pay: 'Payout', shr: 'Share count', own: 'Ownership', dis: 'Disclosure', oth: 'Other' } as Record<string, string>, resize: 'Resize the type panel', resizeTip: 'Drag or use ← → to resize', paused: 'Paused while a keyword is searched' },
  cols: {
    tk: 'Stock', ev: 'Event', key: 'Key date', val: 'Value', rmk: 'Remarks', stat: 'Status', cum: 'Cum', ex: 'Ex', rec: 'Recording', pay: 'Payment', per: 'Period',
  } as Record<string, string>,
  colTip: {
    key: 'The event\'s own key date, named under it (not an announcement date: the source gives none).',
    val: 'Amount per share, ratio or exercise price, as the source gives it. Sorted within each event type.',
    rmk: 'Dividend yield, tender premium or discount, bonus shares per 100 held. Sorted within each figure: yield, then premium, then bonus.',
    stat: 'Upcoming, Running or Past, from today\'s date (WIB).',
  } as Record<string, string>,
  sortTip: 'Click to add this column to the order (newest or largest first, names A to Z); click again to reverse; a third time takes it out. No column chosen: newest key date first.',
  colResize: 'Drag to change the column\'s width; double-click for its default width',
  sort: { by: (s: string) => `Sorted by ${s}`, clear: 'Clear sort' },
  roles: { EX_DATE: 'Ex date', TRADING_START: 'Trading from', OFFER_START: 'Offer starts', MEETING_DATE: 'Meeting', EXPOSE_DATE: 'Expose' } as Record<string, string>,
  status: {
    up: ['Upcoming', 'The key date is after today (WIB).'],
    run: ['Running', 'The key date has passed; the payment, trading, offer or exercise period ends today or later.'],
    past: ['Past', 'Every date of the event has passed.'],
  } as Record<string, [string, string]>,
  isNew: 'New',
  newTip: (d: string | null) => `First seen in the latest Stockbit round that added corporate actions${d ? ` (${d})` : ''}.`,
  outside: 'Not in EDGE\'s stock list — possibly newly listed, suspended or delisted',
  outsideShort: 'Not in EDGE\'s list',
  noName: 'Company name not in EDGE\'s stock list',
  value: { perShare: 'per share', oldNew: 'old : new', rights: (r: string) => `${r} rights`, exercise: 'exercise price', offer: 'offer price', ofShares: (p: string) => `${p}% of shares`, amount: 'amount' },
  period: { rights: 'rights trading', trading: 'trading', offer: 'offer period', exercise: (a: string) => `exercise ${a}`, from: (d: string) => `from ${d}`, to: (d: string) => `to ${d}` },
  shares: (n: string) => `${n} shares sought`,
  remark: {
    yield: (v: string) => `Yield ${v}`,
    premium: (v: string, up: boolean) => `${v} ${up ? 'premium' : 'discount'}`,
    bonus: (v: string) => `+${v} shares`,
    bonusSub: (n: string, o: string) => `${n} new per ${o} held`,
    bonusTip: (n: string, o: string, v: string) => `${n} new shares for every ${o} held: ${v} more shares (no price used).`,
    vsClose: (d: string) => `vs close ${d}`,
    vsLast: (d: string) => `vs last close ${d}`,
    /* the session a past figure used (ca-check1 I-5, D-2): the cum date or the offer period's end itself, or the last close
       before it */
    basis: {
      cum: '(the cum date)',
      beforeCum: (d: string) => `(the last close before the cum date, ${d})`,
      beforeEx: (d: string) => `(the last close before the ex date, ${d}; the source gives no cum date)`,
      end: '(the offer period\'s end)',
      beforeEnd: (d: string) => `(the last close before the offer period's end, ${d})`,
    },
    yieldTip: (amt: string, c: string, d: string, past: boolean, v: string, basis = '(the cum date)') => past
      ? `${amt} ÷ ${c}, the price traded at the close of ${d} ${basis} = ${v}.`
      : `${amt} ÷ ${c}, the last close (${d}) = ${v}.`,
    premiumTip: (amt: string, c: string, d: string, past: boolean, v: string, basis = '(the offer period\'s end)') => past
      ? `Offer ${amt} against ${c}, the price traded at the close of ${d} ${basis}: ${v}.`
      : `Offer ${amt} against ${c}, the last close (${d}): ${v}.`,
    hidden: (what: string, why: string) => `${what} not shown: ${why}`,
    what: { DIVIDEND: 'Yield', TENDER_OFFER: 'Premium', BONUS_SHARE: 'Bonus' } as Record<string, string>,
    noRatio: 'the source gives no ratio for this bonus share.',
    // UD104 B: a tender discount below -80 % (model.ts TENDER_CHECK_BELOW)
    check: 'check the terms',
    checkTip: 'A discount this deep is rare: check the offer\'s terms (the price per share, the class of shares, a split or rights issue around it).',
  },
  /* CORP_ACTION_FORMULAS.md section 6, one short label (under the dash) and one sentence (its tooltip) per status */
  reasonShort: {
    upcoming: 'not yet', before_first_price: 'before 2018', no_price: 'no price', no_date: 'no date', basis_uncertain: 'price not certain',
    off_grid: 'price check failed', action_between: 'split in between', no_amount: 'no amount', not_idr: 'not in rupiah',
    outside: 'no price', none: 'no figure', no_ratio: 'no ratio',
  } as Record<string, string>,
  reason: {
    upcoming: 'the reference day (the cum date, or the offer period\'s end) has not come yet.',
    before_first_price: 'the reference day is before EDGE\'s first stored price (2 January 2018).',
    no_price: 'EDGE has no stored price close to the reference day (within 10 days before it), or the stock\'s prices stop before it, or EDGE has no price for this stock.',
    no_date: 'the source gives no reference date for this event, so no price applies.',
    basis_uncertain: 'a later split, bonus share or rights issue could not be confirmed (its ratio is missing, or the price check was ambiguous or failed), so the price traded that day is not certain.',
    off_grid: 'the price turned back to that day does not land on an IDX price step: an action may be missing from Stockbit, or its ratio is wrong.',
    action_between: 'a split, bonus share or rights issue falls between the reference day and the last close, so the two prices are on different scales.',
    no_amount: 'the source gives no amount.',
    not_idr: 'the dividend is not paid in rupiah.',
    outside: 'the ticker is not in EDGE\'s stock list, so EDGE has no price for it.',
    none: 'no figure was published for this event.',
  } as Record<string, string>,
  unknownReason: (s: string) => `the figure was withheld (${s}).`,
  rows: {
    summary: (n: string, one: boolean, s: string, oneS: boolean, u: string) => `${n} event${one ? '' : 's'} · ${s} stock${oneS ? '' : 's'} · ${u} upcoming`,
    showing: (n: string, of: string) => `Showing ${n} of ${of}`,
    showingAll: (of: string) => `Showing all ${of}`,
    more: (n: string) => `Show ${n} more`,
  },
  empty: {
    noType: ['No corporate action type is selected', 'Pick one or more types in the Types panel.'],
    none: ['No event matches these filters', 'Try a wider period, another status or a different search.'],
    /* ca-check1 I-14, V-13: a search pauses the Period, so the hint does not send the viewer to it */
    noneSearch: ['No event matches this search', 'Check the spelling, select another status, or clear the search.'],
    /* ca-check1 I-11: a valid file that holds no event yet */
    noData: ['No corporate actions published yet', 'They appear here after the next Stockbit round and publisher run.'],
    reset: 'Reset filters',
  },
  hist: {
    title: 'History', none: 'No stock selected', noneBody: ['Nothing to show', 'No event matches the current filters, so no stock is selected.'],
    count: (n: number) => histParts(n).join(''), countParts: histParts,
    /* UD436 "B": the switch's labels are short ("Selected types", "All types" made the head break onto two lines at 1,181 to
       1,272 px, and at every width with a count of two digits); the full meaning is each choice's name and title */
    sel: 'Selected', all: 'All', selName: 'Selected types', allName: 'All types', aria: 'Types in the history',
    selTip: 'Selected types: the types ticked in the Types panel, and those of this stock\'s rows the table shows',
    allTip: 'All types: every corporate action of this stock on record',
    scope: 'All dates · not limited by Period, Status or search',
    upcoming: 'Upcoming',
    empty: (all: boolean, tk: string) => [`No ${all ? '' : 'selected '}corporate action on record`, all ? '' : `Switch to All types to see every event of ${tk}.`],
    close: (d: string) => `Close ${d}`,
    back: 'Back to the list', backTip: 'Return to the selected event in the list',
    terminal: (tk: string) => `Open ${tk} in Terminal`,
    termSet: (tk: string) => `${tk} is set for the Terminal: open the Terminal tab to see it.`,
    fold: 'Hide the History panel', unfold: 'Show the History panel', unfoldOf: (tk: string | null) => `Show the History panel${tk ? ' of ' + tk : ''}`,
  },
  custom: { aria: 'Custom period', from: 'Key date from', to: 'to', cancel: 'Cancel', apply: 'Apply', order: 'The start date is after the end date.', full: 'Enter a full date.', empty: 'Enter a start date, an end date or both.' },
  foot: (n: string, s: string, o: string) => `Source: Stockbit corporate actions loaded into EDGE; ${n} events of ${s} stocks and ${o} tickers outside EDGE's stock list. The source gives no announcement date: "Key date" is the event's own date. Yield and premium use the price traded that day for a past event and the last close for an upcoming or running one, and show only where that price is certain. Not a buy or sell signal.`,
  boot: 'Loading corporate actions',
  /* ERRORS M653 item 5: the events before the recent part arrive after the first paint */
  older: {
    loading: 'Loading earlier events',
    failed: ['The earlier events could not be read', 'The recent events above are complete. Try again in a minute.'] as [string, string],
    histCount: loadingParts.join(''), histCountParts: loadingParts,
  },
  err: {
    offline: 'The Corporate Actions page could not reach EDGE. Check the connection, then try again.',
    signedOut: 'Your EDGE session ended. Sign in again, then open Corporate Actions.',
    unavailable: 'The corporate actions could not be read. Try again in a minute.',
    notPublished: 'The corporate actions file is not published yet. It appears after the next publisher run.',
    bad: 'The corporate actions file could not be read: its shape is not the one this page knows. Reload the page; if it stays, tell the EDGE team.',
    retry: 'Try again',
  },
};
