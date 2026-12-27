/* EXEC-REFINE-23DEC D26 (UD530-UD532; mockups g23/m8 var V1, labels 2, hov): the switch "Band candles" of a band indicator
   (its legend row and its Style tab). On, the candles inside the band are grey and those that left it carry the colour of
   what came next (data/bandCandles.ts); pointing at such a candle shows how far its close is from the band. One band at a
   time colours a chart's candles. D28 (UD610 A, the user 2026-12-24: "saat ini hanya hover saja untuk activate badge, tapi
   kalua klik maka kita lock tetap activate"): a click keeps the label shown, Ctrl+click keeps another one too, the same
   click again or Esc lets go; nothing is saved. The alias '@edge-lab-bands' of the lab build only (vite.config.ts): the beta. */
import './bandCandles.css';
import { bandHooks, type BandApi, type BandPlug } from '../bandHooks';
import { onEnding } from '../life';
import { BAND_LOOK, bandKeys, bandMarks, lookOf, markColor, markText, type BandLook, type BandMark } from '../../data/bandCandles';

const HINT = 'Band candles: grey inside the band; blue left it and came back, orange left it and went on, dark grey not judged yet';
const TOGGLE = (on: boolean, label: string) => `<span class="toggle t02"><input type="checkbox" role="switch" aria-label="${label}"${on ? ' checked' : ''}><span class="track"></span><span class="thumb"></span></span>`;

/** the labels kept as the last build ended, by candle, and its ticker and timeframe (built again for a live candle, they stay) */
let keptAt: { of: string; days: string[] } = { of:'', days:[] };

function init({ ctx, list, save, drawn, partOn, dialogOpen }: BandApi): BandPlug {
  const { chart, ohlc } = ctx as any, host = chart.chartElement() as HTMLElement;
  const look = (inst: any): BandLook => lookOf(inst.style.band);
  const keys = (inst: any) => inst.def.multi ? bandKeys(inst.def.reg) : null;
  /** the band's values while one of its two lines is on (a moving average's smoothing band starts off, VWAP's None has none) */
  const band = (inst: any): [any[], any[]] | null => { const k = keys(inst), u = k && inst.disp?.[k[0]], l = k && inst.disp?.[k[1]];
    return u && l && inst.parts.some((p: any) => k!.includes(p.o.k) && partOn(inst, p)) && u.some((v: any) => v !== null) ? [u, l] : null };
  const candles = () => ctx.chartStyle !== 'line' && ctx.displayMode !== 'return';
  /* one band colours the candles: the one switched on last (a dialog cancelled gives the one before back). Hidden or without
     its band, the candles are the plain ones: another band never takes over by itself */
  const active = () => { const i = list.filter(i => look(i).on).sort((a, b) => (look(b).at || 0) - (look(a).at || 0))[0]; return i && drawn(i) && band(i) ? i : null };
  const othersOff = (inst: any) => list.forEach(o => { if (o !== inst && o.style.band?.on) o.style.band = { ...o.style.band, on:false } });

  let who: any = null, marks: (BandMark | null)[] = [], drawnColors: string[] = [];
  const colored = (i: number) => { const c = markColor(marks[i] ?? null, look(who)); return { color:c, borderColor:c, wickColor:c } };
  function paint() {
    const inst = active(), b = inst && band(inst); who = inst;
    if (!b) { marks = []; hide(); pin.redraw(); ctx.candleLook = undefined; if (drawnColors.length) { drawnColors = []; ctx.candle.setData(ohlc) } return }
    const col = (k: 'high' | 'low' | 'close') => ohlc.map((q: any) => q[k]);
    marks = bandMarks({ H:col('high'), L:col('low'), C:col('close') }, b[0], b[1], look(inst).after);
    ctx.candleLook = colored;                           // the live candle keeps its colour while it moves (app/liveBar.ts)
    const now = ohlc.map((_: any, i: number) => colored(i).color), first = drawnColors.length !== now.length;
    const changed = first ? [] : now.flatMap((c: string, i: number) => c === drawnColors[i] ? [] : [i]);
    drawnColors = now; pin.redraw();
    if (first || changed.length > 40) ctx.candle.setData(ohlc.map((q: any, i: number) => ({ ...q, ...colored(i) })));
    else changed.forEach((i: number) => ctx.candle.update({ ...ohlc[i], ...colored(i) }, i < ohlc.length - 1));
  }
  const set = (inst: any, d: Partial<BandLook>) => {
    if (d.on) d = { ...d, at:Date.now() };
    if (d.on === false) othersOff(inst);
    inst.style.band = { ...look(inst), ...d }; paint(); list.forEach(rowOf);
  };

  /* ---- the legend row's switch, after the name ---- */
  function rowOf(inst: any) {
    if (!inst.row || !keys(inst)) return;
    let el = inst.bandSw as HTMLLabelElement | undefined;
    if (!el) {
      el = inst.bandSw = document.createElement('label'); el!.className = 'ind-bandc'; el!.title = HINT; el!.innerHTML = TOGGLE(false, 'Band candles') + '<span>Band candles</span>';
      for (const t of ['pointerdown', 'click', 'dblclick']) el!.addEventListener(t, e => e.stopPropagation());
      el!.querySelector('input')!.onchange = e => { set(inst, { on:(e.target as HTMLInputElement).checked }); save() };
      inst.row.querySelector(':scope > .ind-k').after(el);
    }
    const cb = el!.querySelector('input')!, on = who === inst, off = !band(inst), dead = !candles();
    if (el!.hidden !== off) el!.hidden = off;
    if (cb.checked !== on) cb.checked = on;
    if (cb.disabled !== dead) { cb.disabled = dead; el!.title = dead ? 'Band candles colour the candles: switch the chart to Price and candles' : HINT }
  }

  /* ---- the distance label of a candle that left the band: under the pointer, and kept by a click ---- */
  host.style.position ||= 'relative';
  const newTip = () => { const el = document.createElement('div'); el.className = 'bandc-tip'; el.hidden = true; host.append(el); return el };
  const shows = (i: number) => !!who && !!marks[i] && candles() && look(who).label;
  /** candle i's label where the chart draws the candle now; false: the candle is not in view */
  const place = (tip: HTMLElement, i: number): boolean => {
    const m = marks[i]!, left = chart.priceScale('left').width(), plot = chart.timeScale().width(), H = chart.panes()[0].getHeight();
    const x = chart.timeScale().logicalToCoordinate(i), y = ctx.candle.priceToCoordinate(m.side === 'upper' ? ohlc[i].high : ohlc[i].low);
    if (x === null || y === null || x < 0 || x > plot) return false;
    const text = markText(m, v => ctx.priceText ? ctx.priceText(v) : String(v)), bg = markColor(m, look(who));
    if (tip.textContent !== text) { tip.textContent = text; (tip as any).box = null }
    if ((tip as any).bg !== bg) { (tip as any).bg = bg; tip.style.background = bg }
    if (tip.hidden) tip.hidden = false;
    const { w, h } = (tip as any).box ||= { w:tip.offsetWidth, h:tip.offsetHeight }, clamp = (v: number, a: number, z: number) => Math.max(a, Math.min(z, v));
    tip.style.left = `${clamp(left + x - w / 2, left + 4, left + plot - w - 4)}px`;
    tip.style.top = `${clamp(m.side === 'upper' ? y - h - 6 : y + 6, 4, H - h - 4)}px`;
    return true;
  };
  const tip = newTip(), hide = () => { if (!tip.hidden) tip.hidden = true };
  chart.subscribeCrosshairMove((p: any) => {
    const i = p.logical === undefined ? -1 : Math.round(p.logical);
    if (!p.point || !p.sourceEvent || (p.paneIndex ?? 0) !== 0 || !shows(i) || pin.has(i) || !place(tip, i)) hide();
  });
  host.addEventListener('pointerleave', hide);

  /* D28: the kept labels follow their candles: placed as the price pane is painted (a pan, a zoom, an axis that glides) */
  const of = `${ctx.SYMBOL}|${ctx.M.tf}`, held = new Map<number, HTMLElement>();
  const pin = {
    req:null as null | (() => void), has:(i: number) => held.has(i),
    attached(p: any) { this.req = p.requestUpdate }, detached() { this.req = null }, updateAllViews() {},
    paneViews:() => pinViews,
    redraw() { if (held.size) this.req?.() },
    set(to: number[]) {
      for (const [i, el] of held) if (!to.includes(i)) { el.remove(); held.delete(i) }
      for (const i of to) if (!held.has(i)) { const el = newTip(); el.classList.add('is-kept'); held.set(i, el) }
      hide(); this.req?.();
    },
  };
  const pinViews = [{ zOrder:() => 'top', renderer:() => ({ draw() { for (const [i, el] of held) if (!shows(i) || !place(el, i)) el.hidden = true } }) }];
  ctx.candle.attachPrimitive(pin as any);
  if (keptAt.of === of) pin.set(keptAt.days.map(d => ctx.dates.indexOf(d)).filter(i => i >= 0));
  onEnding(() => { keptAt = { of, days:[...held.keys()].map(i => ctx.dates[i]) } });
  ctx.onChartClick?.(c => {
    const i = c.pane === 0 ? chart.timeScale().coordinateToLogical(c.x) ?? -1 : -1; if (!shows(i)) return null;
    const was = [...held.keys()], on = held.has(i);
    pin.set(c.add ? (on ? was.filter(k => k !== i) : [...was, i]) : on && was.length === 1 ? [] : [i]);
    return () => pin.set(was);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && held.size && !dialogOpen()) pin.set([]) });
  ctx.displayHooks?.push(() => { hide(); pin.redraw(); list.forEach(rowOf) });

  return {
    sync:inst => { if (keys(inst)) paint(); rowOf(inst) },
    row:rowOf,
    style:(inst, ui) => {
      if (!keys(inst) || !band(inst)) return;
      const swatch = (k: 'inside' | 'bounced' | 'continued', label: string) => ui.row(label, ui.color(() => look(inst)[k], c => { inst.style.band = { ...look(inst), [k]:c } }, label, paint));
      ui.row('Band candles', ui.toggle(who === inst, on => set(inst, { on }), 'Band candles'), true);
      swatch('inside', 'Inside the band'); swatch('bounced', 'Outside, bounced'); swatch('continued', 'Outside, continued');
      const bars = `Judged after (${ctx.M.tf && ctx.M.tf !== 'D' ? 'candles' : 'sessions'})`;
      ui.row(bars, ui.int(() => look(inst).after, v => set(inst, { after:v, ...(who === inst ? { on:true } : {}) }), bars, 1, 60));
      ui.row('Distance label on hover', ui.toggle(look(inst).label, on => { inst.style.band = { ...look(inst), label:on }; hide(); pin.redraw() }, 'Distance label on hover'));
    },
    removed:inst => { if (look(inst).on) othersOff(inst); paint(); list.forEach(rowOf) },
  };
}
bandHooks.init = init;
export { BAND_LOOK };
