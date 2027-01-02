# When is this install "working"? Written before it, 2027-01-02

The user, 2027-01-02: "detelah deploy kau verify that its working. define kriteria works before hand." What follows was written before anything was installed and is not changed afterwards; the result of each line goes into
`RESULT_UD1175.md` beside it, a failure included. It covers the card of what brokers paid on the new Screener (ten indicators, EXEC UD1175), "Open in Screener" and "Save" of such an answer, the reading beside the count and the memory given
back (ERRORS M2077), and the names of columns (M2078). Beta only.

Before the install the same questions were asked of the version that runs now (`payers_live.py`, no model), so "the same" below means the same sum over every stock and every figure, on the same table of data.

| # | What must hold | How it is measured | Passes when |
|---|---|---|---|
| K1 | The right version runs | the beta's `/version`; Railway's deployments | the page and `screener-table-beta` on the new commit, both SUCCESS; `live` still `f2f7c047d`, `screener-table` still `e5c18d9b` |
| K2 | Loaders over 5, 20, 40, 120 and 240 days and since January 2025 are quick | the seconds of the first time each is asked | each 3 s or less |
| K3 | Memory | Railway's figure of `screener-table-beta` before the questions, while they are worked out, and 30 minutes after | at most 100 MB more, both times |
| K4 | Nobody else waits | the longest answer of `/health`, asked without pause while the longest count runs | 1 s or less |
| K5 | No figure changed | the sums of the questions, and the lines of BBCA, PRDA and MMIX, before and after | every one the same |
| K6 | The card and the AI Screener say the same | each question asked both ways (`/v1/ask/change` and `/v1/screen`), Top 6 and 2 to 27 November among them | the same stocks, all of them |
| K7 | What was there goes on | RSI of a length of one's own, a price change between two dates; conditions as they were saved before this install, on every old indicator of broker prices | 3 s or less; the same sums as before |
| K8 | The connector got none of it | `find_indicators` and the form, through the connector itself | no setting for brokers by type or name, no loaders |

- **Put back at once** (`screener-table-beta` to `33dbb514`, the page's code to `2d618cef4`): K1 fails, one figure of K5 differs, or the engine stops answering.
- **K2, K3, K4 or K7's seconds over their limit:** no paid question is asked; the user is asked first.
- **Cannot be seen by the agent:** the card clicked on the beta itself, which opens after the user's login. The same build was clicked through in a browser against the engine's own answers on the real figures of 23 December.
