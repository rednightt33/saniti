/* EXEC-REFINE-23DEC D25 (mockup g23/m7/d25_design option A, "garis putus-putus tipis"): a line drawn with dashes of 4 px and
   gaps of 3. The library's own dashes are twice the line's thickness, so its 1 px "Dashed" reads as dots. The series keeps
   its data, its scale and its last value; only its line is painted here (an output with `dash` in its definition, while its
   line style is Dashed). */
type P = { v: (number | null)[]; color: string; width: number; dash: number[]; breaks?: Set<number> };
export class DashLine {
  d: P | null = null; chart: any = null; series: any = null; req: any = null; view: any;
  constructor() { this.view = { zOrder:() => 'normal', renderer:() => ({ draw:(t: any) => this.paint(t) }) } }
  attached(p: any) { this.chart = p.chart; this.series = p.series; this.req = p.requestUpdate }
  detached() { this.chart = null }
  set(d: P | null) { this.d = d; this.req?.() }
  updateAllViews() {}
  paneViews() { return [this.view] }
  paint(target: any) {
    const d = this.d; if (!d || !this.chart) return;
    const ts = this.chart.timeScale(), r = ts.getVisibleLogicalRange(); if (!r) return;
    const from = Math.max(0, Math.floor(r.from) - 1), to = Math.min(d.v.length - 1, Math.ceil(r.to) + 1);
    target.useMediaCoordinateSpace(({ context:c }: any) => {
      c.save(); c.strokeStyle = d.color; c.lineWidth = d.width; c.setLineDash(d.dash); c.lineJoin = 'round'; c.beginPath();
      let on = false;
      for (let i = from; i <= to; i++) {
        const v = d.v[i], x = v === null || v === undefined ? null : ts.logicalToCoordinate(i), y = x === null ? null : this.series.priceToCoordinate(v);
        if (y === null || x === null || d.breaks?.has(i)) on = false;
        if (y === null || x === null) continue;
        if (on) c.lineTo(x, y); else c.moveTo(x, y);
        on = true;
      }
      c.stroke(); c.restore();
    });
  }
}
