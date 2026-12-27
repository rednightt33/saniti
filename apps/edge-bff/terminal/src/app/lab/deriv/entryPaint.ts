/* The drawing of Futures & Spot Loaders (DV12): Loaders' own profile, foot bars and average lines (app/loadersPaint.ts), with what a coin has instead of brokers:
   longs, shorts and the buyers of spot. The profile stands at the left alone, one on the other (the user 2026-12-27: "zone sebelah kiri aja. Di stack"); at the foot each
   candle says when they came in, in their own colours, longs and buyers up, shorts down. */
import { FOOT, LoadersPaint, type Lv, type LvEnt, type LvRow, type LvTip } from '../../loadersPaint';
import { dayCap } from '../../../data/loadersView';

/** `ink`: the dark shade of its colour, that a line and white text are read on; `down`: under the line at the foot; `held`: the words beside its name in a card */
export interface EntryEnt extends LvEnt { ink: string; down: boolean; held: string; foot: Map<number, number>; unit: string; write: (v: number) => string; /** the gain in the words of the box */ gain: string }
const own = (e: LvEnt) => e as EntryEnt;

export class EntryPaint extends LoadersPaint {
  protected barTip(v: Lv, e: LvEnt, q: { lots: number; t: number[] }, at: string): LvTip {
    const a = Math.min(...q.t), b = Math.max(...q.t);
    return { head:e.name, mark:e.c, note:own(e).held, big:{ v:own(e).write(q.lots), up:!own(e).down, at, unit:own(e).unit },
      rows:[{ k:'Came in', v:v.day(a) + (b > a ? ` – ${v.day(b)}` : '') }, { k:v.costWord, v:e.cost === null ? '—' : this.fmt.price(e.cost) }] };
  }
  protected days(c: CanvasRenderingContext2D, v: Lv, f: { ts: any; half: number; x0: number; x1: number }, H: number) {
    const ents = this.shown(v).map(own), ups = ents.filter(e => !e.down), downs = ents.filter(e => e.down), all = [...new Set(ents.flatMap(e => [...e.foot.keys()]))]; if (!all.length) return;
    const sum = (l: EntryEnt[], t: number) => l.reduce((s, e) => s + (e.foot.get(t) ?? 0), 0);
    const up = H * FOOT * .6, dn = H * FOOT * .37, mid = Math.round(H - dn - 3) + .5, sc = Math.min(up, dn * 1.4) / dayCap(all.flatMap(t => [sum(ups, t), sum(downs, t)]));
    for (const t of all) {
      const x0 = f.ts.logicalToCoordinate(t); if (x0 === null) continue;
      const l = x0 - f.half, r = x0 + f.half; if (r < 0 || l > f.x1 + f.half) continue; const gap = r - l > 4 ? 1 : 0, x = l + gap / 2, w = Math.max(1, r - l - gap);
      [ups, downs].forEach((list, n) => { const lim = n ? dn : up, whole = sum(list, t) * sc, k = whole > lim ? lim / whole : 1; let at = 0;
        for (const e of list) { const h = (e.foot.get(t) ?? 0) * sc * k; if (!h) continue; c.fillStyle = e.c; c.fillRect(x, n ? mid + at : mid - at - h, w, h); at += h }
        if (k < 1) { c.strokeStyle = '#ffffff'; c.lineWidth = 2; const y = n ? mid + lim * .84 : mid - lim * .84; c.beginPath(); c.moveTo(x - 1, y + 2); c.lineTo(x + w + 1, y - 2); c.stroke() } });
      this.hits.push({ x:l, y:mid - up, w:r - l, h:up + dn, code:null, tip:() => ({ head:v.day(t), note:'came in, counted at the end', rows:ents.filter(e => e.foot.get(t)).map((e): LvRow => ({ k:e.name, v:`${e.write(e.foot.get(t)!)} ${e.unit}`, mark:e.c })) }) });
    }
    c.strokeStyle = '#a3a3a3'; c.lineWidth = 1; c.beginPath(); c.moveTo(f.x0 - f.half, mid); c.lineTo(f.x1 + f.half, mid); c.stroke();
  }
  protected over(c: CanvasRenderingContext2D, W: number, H: number) {
    const v = this.lv, f = v && this.frame(v, W); if (!v || !f) return;
    c.save(); this.edges(c, f.ts, W, H);
    /* on Lines each average is a line of its own, with its name at the end */
    if (v.shape !== 'lines') this.tags(c, this.shown(v).filter(e => e.cost !== null).map(e => ({ y:this.y(e.cost!), rank:Math.abs(e.net), t:`${e.name} avg ${this.fmt.price(e.cost!)}${own(e).gain ? ` · ${own(e).gain}` : ''}`, c:own(e).ink, mark:false, across:true })), f.x1, 1, W, H);
    c.restore();
  }
}
