/* The smooth navigation of the lightweight-charts charts lives in the shared folder since the user's 2026-12-13 "2A" (every
   EDGE chart of the kind takes it: the Terminal's, Broker P&L's stock window): apps/edge-bff/shared/smooth-nav.ts. The
   Terminal's charts are still while the page is not shown yet (firstView.ts, ERRORS M1080). */
import { attachSmoothNav as attach, type NavOptions } from '../../../shared/smooth-nav';
import { viewPending } from './firstView';
export * from '../../../shared/smooth-nav';
export const attachSmoothNav = (chart: any, el: HTMLElement, opt: NavOptions) => attach(chart, el, { still:viewPending, ...opt });
