/* The filters' icons (UD659, the user 2026-12-26: "icon yang proper, tidak seperti kartun, untuk setiap S1 ini untuk kita
   menggantikan S1, S2, S3"; "C · Dua nada"): a small drawing of each filter's own rule in two tones, ink for what the rule
   looks at, grey for what it is measured against. 20 x 20, one per board column (Column.id). A column without a drawing keeps
   its code (app.ts mk), so a filter added to the rules table shows before its icon is drawn. */
/** an arc of a circle, degrees clockwise from the right */
function arc(cx: number, cy: number, r: number, from: number, to: number): string {
  const at = (deg: number) => `${(cx + r * Math.cos(deg * Math.PI / 180)).toFixed(2)} ${(cy + r * Math.sin(deg * Math.PI / 180)).toFixed(2)}`;
  return `M${at(from)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}`;
}
const bar = (x: number, y: number, w: number, h: number, r = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;

const ink = (s: string) => `<g fill="currentColor" stroke="none">${s}</g>`, grey = (s: string) => `<g class="fm2">${s}</g>`, line = (d: string) => `<path d="${d}"/>`;
const RING = arc(10, 13.4, 7.4, 180, 360), READ = arc(10, 13.4, 7.4, 180, 318);           // a gauge, and its reading at the high side
const gauge = `<path class="fms" d="${RING}"/><path class="fmw" d="${READ}"/>`;

export const MARKS: Readonly<Record<string, string>> = {
  /* unusually large for this stock: the last bar passes the line the others stay under */
  S1: grey(bar(2, 6.3, 16, 1.4, .7)) + ink(bar(2.2, 11.5, 3, 6.5) + bar(6.4, 9.6, 3, 8.4) + bar(10.6, 9.6, 3, 8.4) + bar(14.8, 2, 3, 16)),
  /* the flow that rose the most */
  S2: grey('<path d="M2 18v-4.6l4.6-3.6 3.6 2.6L18 5.6V18z"/>') + line('M2.2 11.6l4.4-3.6 3.6 2.8 7.2-7M13 3.2h4.8v4.6'),
  /* a few brokers hold a large part of the buying */
  S3: grey('<path fill-rule="evenodd" d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 4.4a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2z"/>') + ink('<path d="M10 1.4A8.6 8.6 0 0 1 17.4 14.3L13.3 11.9A3.8 3.8 0 0 0 10 6.2z"/>'),
  /* the foreign share reads high for this stock; the same gauge with an arrow: and it is rising */
  S6: gauge + line('M10 13.4l2.8-3.6') + ink('<circle cx="10" cy="13.4" r="1.7"/>'),
  S6D: gauge + line('M10 17.4V10M7.5 12.3L10 9.8l2.5 2.5'),
  /* institutions over the line (buying), retail under it (selling) */
  S7: ink(bar(2, 4.8, 3.4, 4.2) + bar(6.2, 1.6, 3.4, 7.4)) + grey(bar(10.4, 11, 3.4, 7.4) + bar(14.6, 11, 3.4, 4.2)) + line('M1.8 10h16.4'),
  /* one day far above a flat line */
  S8: '<path class="fms" style="stroke-width:2.2" d="M1.4 15.6h5.8M12.8 15.6h5.8"/><path style="stroke-width:1.9" d="M7.4 15.6L10 2.8l2.6 12.8"/>',
};
/** a column's icon at `px`, or '' when none is drawn for it; `off`: the grey one of a filter that did not find the stock */
export const mark = (id: string, px: number, off = false) => (Object.hasOwn(MARKS, id)
  ? `<svg class="fm${off ? ' off' : ''}" width="${px}" height="${px}" viewBox="0 0 20 20" aria-hidden="true">${MARKS[id]}</svg>` : '');
