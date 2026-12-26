# Loaders' four views: the prototype (UD658)

`prototype.patch` is the code of the mockup the user was sent on 2026-12-26 (`mockup_loaders_4_tab_v2.html`), made on `main`
`500695d33`. It is not built into EDGE and not deployed: it waits for the user's go (EXEC.md, UD658). To take it up:
`git apply --3way verification/loaders_views/prototype.patch`. The patch goes when the build is done. The mockup itself holds
real prices and broker rows, so it is not in Git.

What it adds to Loaders (FL51): the views Lines (as today), Profile + days, Profile + zone, Zone only; groups of brokers
(Ctrl+click, then a right-click); an eye per list and group; Hide overlay (the shading of the
picked period, not the drawings); Alt+B sets its period; a broker picked in Top brokers is added to it, or highlighted when it
is already there. It also holds the fix of
ERRORS M1190 (`terminal/src/app/volume.ts`).

The Terminal's suite on it: 2,456 pass, 2 of `tests/data/feature_add_17dec.test.ts` do not, both on what the change means to
change (Loaders' own hint line; Loaders shades its picked period as Broker Inventory does): to be rewritten in the build.

Open for the build: tests of `data/loadersView.ts`, the look checks, the standards' tables (`CHART_INTERACTIONS.md`,
`UI_TABLES_LAYOUT.md`), the line slots with Top 10, 5 added brokers and 3 groups, touch (a long press for the menu).
