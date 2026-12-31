/* EXEC-RP-LOOK-2 C (user 2026-11-08: "Strip panas satu baris hanya untuk FL26"; "bisa buat persis seperti di HTML ... jadi
   tingginya jangan setinggi itu"): a one-row heat strip as a custom series of the chart library. Each candle is a small
   rounded cell of a fixed height near the pane's foot (as in verification/terminal_api/flow_dots/flow_day_count_options.html
   option 5), its colour given per point (the direction, and the strength of the value); the value itself is read in
   the legend. A histogram cannot draw this: its bars always fill the pane's height and have square corners. */
import type * as LWC from 'lightweight-charts';

export interface StripPoint { time: LWC.Time; value: number; color: string }
/* the forms: one row of cells, columns of cells, or two lanes of blocks (UD665) */
export type StripMode = 'strip' | 'cells' | 'blocks';
const CELL_PX = 18, FOOT_PX = 6, RADIUS_PX = 3, TOP_PX = 30;   // TOP_PX: the least room for the legend row above the cells
const LANE_PX = 25, LANE_GAP_PX = 5;                              // UD665: the two lanes of blocks, as the mockup's
/** how far a lane's top stands above the pane's foot, px */
const laneFoot = (up: boolean) => FOOT_PX + LANE_PX + (up ? LANE_PX + LANE_GAP_PX : 0);

class StripRenderer implements LWC.ICustomSeriesPaneRenderer {
  data: LWC.PaneRendererCustomData<LWC.Time, StripPoint> | null = null;
  /** titleShare: the share of the pane its title row takes, measured (indicators.ts placeRow) */
  constructor(private mode: StripMode, private titleShare: () => number) {}
  draw(target: any) {
    const d = this.data; if (!d || !d.visibleRange) return;
    if (this.mode === 'cells') return this.cells(target, d);
    if (this.mode === 'blocks') return this.blocks(target, d);
    target.useBitmapCoordinateSpace((scope: any) => {
      const c = scope.context as CanvasRenderingContext2D, hr = scope.horizontalPixelRatio, vr = scope.verticalPixelRatio;
      const step = d.barSpacing, gap = step >= 6 ? Math.max(1, step * 0.22) : step >= 3 ? 1 : 0;   // cells apart when there is room
      const w = Math.max(1, (step - gap) * hr), h = Math.round(CELL_PX * vr), y = Math.round(scope.bitmapSize.height - (FOOT_PX + CELL_PX) * vr);
      const r = Math.min(RADIUS_PX * hr, w / 2, h / 2);
      for (let i = d.visibleRange.from; i < d.visibleRange.to; i++) {
        const b = d.bars[i]; if (!b) continue;
        const p = b.originalData as StripPoint, col = (b as any).barColor || p.color;   // the library hands the point's colour as barColor
        if (p.value === undefined || !col) continue;
        // every edge on a whole bitmap pixel, the right one too (re-check 3 NEW-1, the same mechanism as the label boxes):
        // each edge by its own position, so cells without a gap still meet
        const x = Math.round(b.x * hr - w / 2), cw = Math.max(1, Math.round(b.x * hr + w / 2) - x);
        c.fillStyle = col; c.beginPath();
        if (r >= 1 && (c as any).roundRect) (c as any).roundRect(x, y, cw, h, r); else c.rect(x, y, cw, h);
        c.fill();
      }
    });
  }
  /* EXEC-RP-LOOK-2 C ("Kolom kotak tanpa ruang kosong", option 2 of the HTML): one square per unit of the value, stacked
     up from the zero line for a positive value and down for a negative one; the square fits the candle's width and the
     longest column in the data (both sides) fits the pane, so a zoom never cuts a column */
  private cells(target: any, d: LWC.PaneRendererCustomData<LWC.Time, StripPoint>) {
    let up = 0, dn = 0;
    for (const b of d.bars) { const v = (b.originalData as StripPoint).value; if (v === undefined) continue; if (v > up) up = v; if (-v > dn) dn = -v }
    if (!up && !dn) return;
    target.useBitmapCoordinateSpace((scope: any) => {
      const c = scope.context as CanvasRenderingContext2D, hr = scope.horizontalPixelRatio, vr = scope.verticalPixelRatio;
      const top = Math.round(Math.max(TOP_PX, this.titleShare() * scope.mediaSize.height) * vr), foot = Math.round(FOOT_PX * vr), H = scope.bitmapSize.height - top - foot;
      const gap = Math.max(1, Math.round(1.5 * hr)), byH = Math.floor(H / (up + dn)), byW = Math.floor(d.barSpacing * hr * 0.85);
      const cell = Math.max(2, Math.min(byH, byW)), side = Math.max(1, cell - gap), y0 = top + up * cell;
      const r = Math.min(RADIUS_PX * hr, side / 3);
      for (let i = d.visibleRange!.from; i < d.visibleRange!.to; i++) {
        const b = d.bars[i]; if (!b) continue;
        const p = b.originalData as StripPoint, col = (b as any).barColor || p.color; if (p.value === undefined || !col) continue;
        const n = Math.round(Math.abs(p.value)), x = Math.round(b.x * hr - side / 2);
        c.fillStyle = col;
        for (let k = 0; k < n; k++) {
          const y = p.value > 0 ? y0 - (k + 1) * cell + gap : y0 + k * cell + gap;
          c.beginPath(); if (r >= 1 && (c as any).roundRect) (c as any).roundRect(x, y, side, side, r); else c.rect(x, y, side, side); c.fill();
        }
      }
      c.fillStyle = 'rgba(143,143,143,.6)'; c.fillRect(0, y0 + Math.floor(gap / 2), scope.bitmapSize.width, Math.max(1, Math.round(vr)));   // the zero line
    });
  }
  /* UD665 (the user 2026-12-26: "pakai balok 2 jalur, tapi untuk warnanya hijau dan merahnya di smooth. Ingat bahwa ini
     ditambahkan menjadi opsi. Ditaruh di bagian plot ini"; mockup edge_volatile_streak_logo_v2): each run of one sign is one
     block as wide as it lasted, the positive ones in the upper lane, the negative ones in the lower */
  private blocks(target: any, d: LWC.PaneRendererCustomData<LWC.Time, StripPoint>) {
    const step = d.barSpacing, inset = Math.min(0.6, step * 0.12), bars = d.bars.map(b => ({ x:b.x, value:(b.originalData as StripPoint).value }));
    target.useBitmapCoordinateSpace((scope: any) => {
      const c = scope.context as CanvasRenderingContext2D, hr = scope.horizontalPixelRatio, vr = scope.verticalPixelRatio, h = Math.round(LANE_PX * vr);
      for (const run of runsOf(bars, d.visibleRange!.from, d.visibleRange!.to, step)) {
        const first = d.bars[run.a], col = (first as any).barColor || (first.originalData as StripPoint).color; if (!col) continue;
        const x = Math.round((bars[run.a].x - step / 2 + inset) * hr), w = Math.max(1, Math.round((bars[run.b].x + step / 2 - inset) * hr) - x);
        const y = Math.round(scope.bitmapSize.height - laneFoot(run.up) * vr), r = Math.min(RADIUS_PX * hr, w / 3);
        c.fillStyle = col; c.beginPath();
        if (r >= 1 && (c as any).roundRect) (c as any).roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
        c.fill();
      }
    });
  }
}

/** the runs of one sign that touch the bars from..to (to excluded): each whole, so a block that starts left of the view keeps
    its shape; a bar without a value, or a missing one (more than a bar and a half away), ends a run */
export function runsOf(bars: readonly { x: number; value: number | undefined }[], from: number, to: number, step: number): { a: number; b: number; up: boolean }[] {
  const sign = (i: number) => Math.sign(bars[i]?.value ?? 0), next = (i: number) => sign(i) !== 0 && sign(i) === sign(i + 1) && bars[i + 1].x - bars[i].x < step * 1.5;
  const out: { a: number; b: number; up: boolean }[] = [];
  let i = Math.max(0, from); while (i > 0 && next(i - 1)) i--;
  for (; i < Math.min(to, bars.length); i++) { if (!sign(i)) continue; const a = i; while (next(i)) i++; out.push({ a, b:i, up:sign(a) > 0 }) }
  return out;
}

export class StripSeries implements LWC.ICustomSeriesPaneView<LWC.Time, StripPoint, LWC.CustomSeriesOptions> {
  private r: StripRenderer;
  constructor(private defaults: LWC.CustomSeriesOptions, mode: StripMode = 'strip', titleShare: () => number = () => 0) { this.r = new StripRenderer(mode, titleShare) }
  renderer() { return this.r }
  update(data: LWC.PaneRendererCustomData<LWC.Time, StripPoint>) { this.r.data = data }
  priceValueBuilder() { return [0, 1] }                     // a fixed scale: the cells sit at a fixed pixel height anyway
  isWhitespace(d: any): d is LWC.CustomSeriesWhitespaceData<LWC.Time> { return d.value === undefined }
  defaultOptions() { return this.defaults }
}
/** the pane height a strip needs: its legend row above, one row of cells and the foot */
export const STRIP_PANE_PX = (rowPx: number, mode: StripMode = 'strip') => Math.max(56, Math.ceil(rowPx) + (mode === 'blocks' ? laneFoot(true) : CELL_PX + FOOT_PX) + 8);

/** UD665, UD664: words on a pane's right axis at a place of its height, in the axis' own ink, without a badge */
export class AxisNames implements LWC.ISeriesPrimitive<LWC.Time> {
  private series: LWC.ISeriesApi<any> | null = null;
  private views: LWC.ISeriesPrimitiveAxisView[];
  constructor(names: readonly (readonly [string, (height: number) => number])[], ink: () => string, shown: () => boolean) {
    this.views = names.map(([word, at]) => ({ coordinate:() => at(this.series?.getPane().getHeight() ?? 0), text:() => word,
      textColor:ink, backColor:() => 'rgba(0,0,0,0)', visible:shown, tickVisible:() => false }));
  }
  attached(p: LWC.SeriesAttachedParameter<LWC.Time>) { this.series = p.series as any }
  detached() { this.series = null }
  priceAxisViews() { return this.views }
}
/** the names of the rows a pane is made of (Signs of Exhaustion and Breakout Quality), beside them on the right axis. Drawn here and not as labels of the axis: those are as large as its figures (12 px beside a title of
    10) and as high as a badge, so in a pane of low rows the chart pushed them apart and off their rows (the user 2026-12-31; ERRORS M1858). `font`: as large as the pane's title; `clear`: the room the fold chevron leaves beside it, down to its lowest line */
export class RowNames implements LWC.ISeriesPrimitive<LWC.Time> {
  private hold: LWC.ISeriesPrimitiveAxisView; private back: any;
  /** `names`: every row of the pane with where it stands now, all of them by one, so none is written over another */
  constructor(names: () => readonly (readonly [string, number | null])[], ink: () => string, shown: () => boolean, font: () => { px: number; family: string }, clear: () => { foot: number; room: number } | null) {
    /* the axis is made as wide as its labels: one that is not seen holds the room of the longest name, by its part of the axis' own letter size */
    const long = () => names().reduce((a, [w]) => w.length > a.length ? w : a, '');
    this.hold = { coordinate:() => -99, text:() => { const w = long(); return w.slice(0, Math.ceil(w.length * font().px / 12)) }, textColor:() => 'rgba(0,0,0,0)', backColor:() => 'rgba(0,0,0,0)', visible:shown, tickVisible:() => false };
    this.back = { zOrder:() => 'normal' as const, renderer:() => ({ draw:(target: any) => { if (!shown()) return; target.useMediaCoordinateSpace(({ context:c, mediaSize:{ width, height } }: any) => {
      const { px, family } = font(), chev = clear(); c.save(); c.font = `${px}px ${family}`; c.fillStyle = ink(); c.textBaseline = 'middle'; c.textAlign = 'left';
      for (const { text, y } of placed(names(), px, height, y => (chev && y - px / 2 < chev.foot ? chev.room : width) - AXIS_PAD, w => c.measureText(w).width)) c.fillText(text, AXIS_PAD, y + .5);
      c.restore() }) } }) };
  }
  updateAllViews() {}
  priceAxisViews() { return [this.hold] }
  priceAxisPaneViews() { return [this.back] }
}
const AXIS_PAD = 10;                                          // where the axis writes its own figures
/** which names are written and where: each on the middle of its row, whole within the pane, never over the one before; one wider than its room ends in "…" */
export function placed(names: readonly (readonly [string, number | null])[], px: number, height: number, room: (y: number) => number, wide: (word: string) => number): { text: string; y: number }[] {
  const out: { text: string; y: number }[] = [];
  for (const [word, y] of names.filter((x): x is readonly [string, number] => x[1] !== null).sort((a, b) => a[1] - b[1])) {
    if (y - px / 2 < 0 || y + px / 2 > height || out.length && y - out.at(-1)!.y < px * 1.1) continue;
    let text = word; const max = room(y); if (wide(text) > max) { while (text && wide(text + '…') > max) text = text.slice(0, -1); text = text ? text.trimEnd() + '…' : '' }
    if (text) out.push({ text, y });
  }
  return out;
}
/** the two lanes of blocks, each named at its middle */
export const LANE_NAMES = [true, false].map(up => [up ? 'Buy' : 'Sell', (h: number) => h - laneFoot(up) + LANE_PX / 2] as const);
