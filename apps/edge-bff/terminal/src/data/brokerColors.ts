/* EXEC-TERMINAL-REFINE R4 (the user 2026-12-15: "misalkan di sana ada total 6 broker. LG, legendnya warna biru, AK warna
   oranye. Seandainya saya menghapus AK misalkan, maka warna legend CC bisa berubah menjadi warna legend AK yang dihapus.
   ... warna legend tidak konsisten. Dan mengikuti jumlah broker."): a broker's colour in Broker inventory is the broker's,
   not its place in the list. Before, the k-th broker of a list took the k-th colour (INV_COLORS[k]), so taking one off moved
   every broker after it to another colour.

   The rule (no table of brokers): a broker takes a colour when a list first holds it, the first of the palette that no
   broker held by any list has, and keeps it while any list holds it. The lists are the right panel's Broker inventory
   (its window draws the same list), and each Broker Inventory indicator on the chart (FL23, FL52), so a broker has one
   colour on all of them. Taken off every list, its colour is free for another broker; the broker remembers it and takes it
   again when it comes back while it is still free (an undo, a broker added again). More brokers held than colours: a new
   broker takes the first colour no other broker of its own list has (two lists may then share a colour, never one list),
   and past that the colours in turn. */

/** the ten colours (the panel and FL23 draw up to 7 brokers, FL52 up to 10) */
export const INV_PALETTE = ['#0070f3', '#f5a623', '#7928ca', '#12a594', '#d6409f', '#e11d48', '#0891b2', '#ca8a04', '#c026d3', '#57534e'];

export interface BrokerColors {
  /** `owner` (a list) now holds `codes`, in its order: a code without a colour takes one; the codes it held before and no
      longer holds let go of theirs (kept by any other list that holds them). `within`: the list draws from the first
      `within` colours only, a broker past them takes one of these (Loaders: a short list keeps to its clearest colours) */
  hold(owner: string, codes: readonly string[], within?: number): void;
  /** the list `owner` holds nothing any more (an indicator removed) */
  release(owner: string): void;
  /** the colour of a broker; one no list holds yet takes the first free colour, remembered for when a list holds it */
  color(code: string): string;
  /** the palette index of a broker (tests), -1 when it never had one */
  slotOf(code: string): number;
  /** every list let go (a page built again) */
  clear(): void;
}

export function brokerColors(palette: readonly string[] = INV_PALETTE): BrokerColors {
  const lists = new Map<string, string[]>();
  const slot = new Map<string, number>();          // a broker's colour, kept while held and remembered after
  const held = () => { const h = new Set<string>(); for (const c of lists.values()) for (const b of c) h.add(b); return h };
  /** the colours of the brokers some list holds, but `except` */
  const used = (except: string) => { const u = new Set<number>(); for (const b of held()) if (b !== except && slot.has(b)) u.add(slot.get(b)!); return u };
  /** a colour for a broker no list holds now: its own when still free, else the first free one */
  const take = (code: string, own: readonly string[], within = palette.length) => {
    const u = used(code), mine = new Set(own.filter(b => b !== code && slot.has(b)).map(b => slot.get(b)!));
    const was = slot.get(code);
    if (was !== undefined && was < within && !u.has(was)) return;                                    // its own colour, still free
    const some = palette.slice(0, within); let k = some.findIndex((_, i) => !u.has(i));                                  // free everywhere
    if (k < 0) k = some.findIndex((_, i) => !mine.has(i));                        // free in its own list
    if (k < 0) k = Math.max(0, own.indexOf(code)) % some.length;                  // more brokers than colours
    slot.set(code, k);
  };
  return {
    hold(owner, codes, within = palette.length) {
      const list = [...new Set(codes)], before = held();
      lists.set(owner, list);
      /* a broker some list held already keeps its colour, whatever else changed; the others take theirs in the list's order */
      for (const b of list) if (!(before.has(b) && slot.has(b) && slot.get(b)! < within)) take(b, list, within);
    },
    release(owner) { lists.delete(owner) },
    color(code) {
      if (!slot.has(code) || !held().has(code)) take(code, []);
      return palette[slot.get(code)!];
    },
    slotOf(code) { return slot.has(code) ? slot.get(code)! : -1 },
    clear() { lists.clear() },
  };
}

/** the page's one set of broker colours (the panel, its window, FL23 and FL52) */
export const BROKER_COLORS = brokerColors();
export const brokerColor = (code: string) => BROKER_COLORS.color(code);
