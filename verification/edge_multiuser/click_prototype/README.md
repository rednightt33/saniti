# The site's clicks for a visitor and a Free account, as one still HTML file

The user, 2026-12-28: "boleh extract live dalam static HTML ... Kita akan edit that HTML, specifically untuk free dan guest user ... kalau sudah OK baru itu di implement."

1. `capture.cjs <guest|free> <origin> <out.json>` opens every page at 1440 x 900, saves it still, presses each button in a browser of its own and writes down what comes. Run it on the stand-in of `verification/page_load/visitor_front.py` (the live
   site's answers, a checkout of the commit `live` runs; `READER=free` for the Free plan's rights): the live site limits how often a visitor opens the Terminal.
2. `build.py <guest.json> <free.json> <out.html>` makes the one file of `player.html`, the copies and `rules.json`. The copies and the file hold market data: outside Git.
3. `parity.cjs` compares each page with the site point by point; `check.cjs` asks the file what every press does; **`mouse.cjs` presses it with a real mouse** (the rail from every page to every other, the box's ways out) and is run before the file is sent: the first file passed `check.cjs` and its box could not be closed (ERRORS M1979).

**The changes the user asks for go into `rules.json`**, per reader, page and button: `{"guest": {"overview": {"page|5D": {...}, "page|*": {...}}}}` with one of `{"box": "title"}` (the site's box), `{"text": "title", "lead": "...", "button": "..."}` (a new one),
`{"go": "page"}`, `{"state": "the button whose look is shown"}`, `{"says": "words"}`, `{"none": 1}`. A button in an opened look is `"Search markets > page|..."`. What has no rule does what the live site does. When the user agrees, `rules.json` is the list of what is built (EXEC.md UD1047).

Not in the copy: intraday charts (5M to 4H) of a Free account, hover, phones, a third press deep (it falls back to the page).
