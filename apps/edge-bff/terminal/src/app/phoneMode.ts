/* EXEC-MOBILE-LOOK stage 3: whether the Terminal stands as on a phone, EDGE's bar drawing its head (shared/phone-head.ts); and what a part of the
   chart hands to app/phone.ts, which draws the phone's own bar and windows. Alone so that the chart's parts need not know that module. */
export const onPhone = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.head === 'bar';
/** the room of the left price axis that is there whatever the prices are: the drawing tools lie over it on a desktop, on a phone they stand at the foot */
export const AXIS_LEAST = 112;
export interface OpenedSettings {
  host: HTMLElement;
  /** its line on the chart, whose buttons say what else can be done with it */
  row: HTMLElement;
  /** the buttons beside its pane (up, down) */
  moves?: HTMLElement | null;
  alert?: (() => void) | null;
}
export const phoneHooks: {
  settings?: (o: OpenedSettings) => void;
  /** the drawings chosen on every surface: the names of their tools, their removal, the chart they stand on (app/drawings.ts) */
  drawings?: { chosen(): string[]; remove(): void; on(): HTMLElement | null };
  /** the choice, or what it holds, changed */
  chose?: () => void;
} = {};
