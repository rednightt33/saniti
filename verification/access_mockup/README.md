# Registration, paywall, packages and payment: the clickable prototype

The user, 2027-01-02: "Create a responsive, interactive HTML mockup for the website's registration, paywall, subscription, and payment experience." **A mockup only:** no account, no right, no payment, no database, nothing deployed.

`edge_access_prototype.html` is the whole of it, one file. The purple bar and its "Controls" are the prototype's own (who is visiting, every screen, the payment's state, a request that fails, the number of packages); nothing of them is EDGE.

| Brief | Screen | Made of |
|---|---|---|
| A | the box "Sign in to open …", in a closed page and over a page | the site's own box (`lockBox`, static/edge-app.js), with what comes after it |
| B | sign in, create account, email code, forgotten password | the site's own pages, with where the person was going |
| C | "… is not in your plan" | the site's own box; its mark and label tell it from the account box |
| D, E | packages, comparison, order summary | new |
| F, G | QR placeholder and the five states of a payment | new; `Provider` and `STATES` in `mock.js` are all a payment provider has to answer |
| H | Subscription, reached from the account menu | new |

Who may open what is `ACCESS_MATRIX.md` section 1. The figures are the tests' made-up data.

**Not decided, drawn as "Coming Soon":** how many packages and their names, price, billing period, what each includes, taxes and fees, when it starts, subscription terms, other ways to pay, the time a QR code lasts, the provider and its instructions, order number, renewal, cancelling and refunds, receipts.

**Seen on the site while drawing it** (tried 2027-01-02 with a free account, twice): from the box "Sign in to open Leaderboard" a sign-in, or a registration, ends at the Terminal. The site keeps the page only where the form itself was shown on it and the account may open it (`landing`, `authFlow.from` in static/edge-app.js). The prototype keeps the page, or the stock, from the box to the end of the payment, so building this needs that change as well.

Build: `python3 build.py <captures folder>` (`capture.py` makes the copies of the Overview and the Terminal). Check: `node check.mjs` walks eight journeys, presses every button and measures eight widths in both themes.
