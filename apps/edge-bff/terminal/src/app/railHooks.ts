/* Further views of the right rail (app/rail.ts), beside Broker activity, the Watchlist and the Alerts: each has its icon under theirs and its panel in the same place. None in the public build; a module of the lab build adds its own as it
   loads, as app/derivHooks.ts does for indicators. The view chosen is not kept on the account: the rail opens on one of its own three. */
import type { Ctx } from './context';

export interface RailPlace { /** the view's own element, its head's grey line and the room for its buttons, and what is under the head */ el: HTMLElement; sub: HTMLElement; acts: HTMLElement; body: HTMLElement; /** the panel is open on it */ shown(): boolean; open(): void; fold(): void }
export interface RailView { key: string; title: string; /** the inside of a 28 x 28 svg */ icon: string; /** on every build of the page; what it answers with hears when the view comes and goes */ mount(at: RailPlace, ctx: Ctx): (() => void) | void }
export const railHooks: { more: RailView[] } = { more: [] };
