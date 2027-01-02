# The AI Screener: how it works, how to add to it, and what goes wrong

The user, 2026-12-29 (EXEC UD1035): "konsep atau tata cara pembuatan AI screener (bukan versi terminal) ini mesti dituangkan dalam satu dokumen. Loophole, hal-hal yang mesti diketahui oleh AI lain ketika they touch
it, pending item, dan lain sebagainya [...] kalau mereka menambah fitur harus mulai dari mana, atau kalau ada bug mungkin hal-hal yang mesti diperhatikan apa saja. Error-error yang sudah pernah kamu encounter, dan
kamu sudah tahu solusinya, dan kemudian akan berulang."

Read this whole before you touch the AI Screener, its engine, its page or its connector, and update it in the same commit as a change of any of them. `scripts/tests/test_ai_screener_doc.py` fails when this file and the
code part: the kinds of answers, the limits, the models, the topics, the checks, every file named here and every open item.

This file is the map. It does not repeat what stands elsewhere:

| For | Read |
|---|---|
| the engine: its table, its files on the disk, settings, memory, deploy | `apps/screener-table/README.md` |
| every request and answer, field by field | `apps/screener-table/CONTRACT.md` |
| what was tried on the paid model, with the figures | `verification/screener/ask_trial/README.md` |
| each decision in the user's words | `EXEC.md`, EXEC-SCREENER-SIMPLE and the register (UD929 to UD1035) |
| each defect, with its cause and fix | `ERRORS_AND_SOLUTIONS.md` (the ids below) |
| the older Screener, another program | `SCREENER_ONBOARDING.md` |

## 1. What it is

A chat about Indonesian stocks (IDX). A person asks in their own words, and one of three things comes back: a list of stocks, words, or a chart (UD1032). It is on the beta for the admin alone (the tab `ai_screener`, stage lab); the
live site has nothing of it. The stage stands in `apps/edge-bff/catalog/lab_tabs.json` and `apps/edge-bff/catalog/releases.json`; the way to the live site is `LIVE_PROMOTION.md`, after section 9 here.

**The one idea everything rests on: the model reads the question, the program finds the answer.** The model gets a dictionary and fills in a form. It names no stock as a result and writes no figure. The program checks the form,
works out the stocks and the figures, and writes the sentences. So a wrong reading is a condition the person can see and take off, never a made-up number; and a question costs a tenth of a cent, because the model reads one text
that hardly changes and writes some 500 words.

```
the person's question
  -> page            apps/edge-bff/ai_screener/src/page.ts      sends the question and the last 10 answers, numbered, each with what it gave
  -> edge-bff        apps/edge-bff/app/ai_screener.py           who may ask; passes it on; writes the history after the answer
  -> engine          apps/screener-table/src/server.ts          POST /v1/ask, on the private network
       ask.ts        the limits (a minute, the day's dollars), the same question again is not asked of the model twice
       chat.ts       question(): the rules + the dictionary + the turns -> the model -> the form -> read and checked
       model.ts      the call through OpenRouter; a second call beside a slow one
       screen.ts, facts.ts, tables.ts, topics.ts, after.ts ...  the answer, from the engine's own table
       beside.ts     the chart above an answer of one stock
  -> page            view.ts, tables.ts, cards.ts, panes.ts     draws it
```

| Part | Where | On Railway |
|---|---|---|
| the engine | `apps/screener-table` | `screener-table-beta` for the beta, a CLI upload. **Never upload to `screener-table`: it is the live site's, locked to branch `live`** |
| the page and the way to it | `apps/edge-bff/ai_screener`, `apps/edge-bff/app/ai_screener.py`, `apps/edge-bff/app/ai_screener_history.py` | `edge-bff`, by a push to `main` |
| the connector of Claude (MCP) | `apps/edge-bff/app/screener_connector.py`, `apps/screener-table/src/said.ts`, `apps/screener-table/src/given.ts` | the same two services |
| the chat in the Terminal's right panel (section 10) | `apps/edge-bff/ai_screener`, `apps/edge-bff/terminal/src/app/lab/chat/index.ts` | the same two services |
| the new Screener, which uses the same engine and shared parts | `apps/edge-bff/screener2`, `apps/edge-bff/shared/screen-parts.ts`, `apps/edge-bff/shared/screen-columns.ts` | the same two services |

## 2. Rules that are not broken

Most stand on the user's own words (quoted). A change that breaks one is asked first.

1. **"Tapi straightforward. Dan cheap."** One model call a question; a second only when the first is refused or late, or to put into words what a thing means. No agent, no chain of calls, no SQL written by the model.
2. **No figure and no result comes from the model.** Its `note` is one sentence on what it assumed or left out; a cause or an advice of its own is not passed on.
3. **Nothing of a question is dropped without a word** (M1555, M1510). A field that is written is used or refused; what is not in the data is said.
4. **"Saya tidak mau data raw broker summary bisa ditarik melalui konektor."** What may be told of a broker by name is held in `given.ts` for the answer as a whole. EDGE's own page is not under it; the connector always is.
5. **"connector ini harus berubah selaras dengan kemampuan AI kita di new screener menjawab."** The form, the rules and the lists are written once, in `chat.ts`; the connector reads them from there.
6. **Three forms of answer, and a chart is of one stock** (UD1032): by itself above every answer of one stock about its price or indicators; after a list the person is asked which stock, in one plain sentence without buttons.
7. **Logos always** ("ini janga lupa LOGO.. WAJIB"), one-line rows close together, one size of letters, words a beginner reads, in English on the page; the sentences of an answer in the language of the question.
8. **A change of the look or of how it behaves is a mockup first** and is built after the user's word; built, it is held against the mockup side by side before the deploy.
9. **At most 5 paid questions a test** unless the user gives more. Most things can be tried without the model (section 6).
10. **What changes cost, memory, disk or speed is asked first, with measured figures.** The rules and the dictionary are paid for with every question: their length has a test (section 4).
11. No question, answer or key is written to a log.

## 3. The kinds of answers

What the model may write in `answer` (`chat.ts` `SCHEMA`), and what then happens. A new kind needs every step of section 5, "A new kind of answer".

| `answer` | The question | What the program does | Drawn by |
|---|---|---|---|
| `screen` | which stocks | conditions, lists, a ranking, `like`, topics, columns -> `screen.ts` | `view.ts`, `list.ts` |
| `test` | what prices did after something happened | `after.ts` over every stock and day since 2018; `tested.ts` writes the sentence | `cards.ts` |
| `table` | figures by sector, investor or broker, through time, by month, what is unusual, or figures side by side | `tables.ts`, `groups.ts`, `by-broker.ts`, `seasons.ts`, `unusual.ts`, `figures.ts`, `average.ts`, `top-brokers.ts` (the brokers of each stock by name); of one stock drawn: `panes.ts`; what none of these holds, and what an answer is changed into beyond its display: the one table, `free.ts` (section 12) | `tables.ts`, `panes.ts` of the page |
| `measure` | what a figure of 1 to 10 named stocks, or of IHSG, was over time: how low, how long, how often, when, by week or by day of the week, against last week, how two move together | the calculator of parts (section 11): `measure-said.ts` reads the parts, `measure.ts` works them out; of each stock of a kind, of sectors or of a stock's brokers (`by`): the one table (section 12) | `measure-card.ts`, `panes.ts` of the page |
| `days` | on which days one stock met something | the calculator too (`when` of each stretch); a condition only the table keeps: `Screener.days`, its newest 21 days | `measure-card.ts`, `view.ts` |
| `stock` | one stock itself; `part` names the side: levels, why, sides, brokers, or all its filters; its chart patterns alone, by timeframe and direction, are read off the question (`patternsAsked`, M1942) | `facts.ts`, `about.ts` | `cards.ts` |
| `explain` | what a thing means, or what the answer above used | `explain.ts`: the catalog's own text, put into words by a second, short call without reasoning | `view.ts` |
| `ask` | the words have several readings | a question back with 2 to 4 choices | `view.ts` |
| `cannot` | what stocks are looked for by is not in the data, beside other conditions too, or what is asked is not (UD1060) | one fixed sentence for every case, and up to three questions that can be asked instead (`no-figure.ts`); a reason only the program knows takes the place of its second line; where the answer was refused and nothing is named as missing, what could not be read and how to ask it (`why-not.ts`, UD1141) | `page.ts` |

The program itself adds one more outcome, `unread`: both tries were refused. It is a defect of ours, not of the person's words: read why (section 6).

**What it is told before any rule** (`context.ts`, UD1082, M1787): its part, then in ten points how the data is built and what the words for it mean: stocks, the three kinds of data and what each does not know, amounts and signs, the three labels of a trade (broker, investor type of 2, market of 3), the 4 types
of broker, what somebody did, who, when, several readings, what is not there. The numbers are counted from the data. **What a thing IS goes there; how it is WRITTEN in the form goes into the rules; neither is said in both.** It names no field and no indicator (`tests/chat.test.ts` holds that). The connector reads its second part too, in `how_to_ask`. What the program works out from the
model's text (`heard.ts`, `shownIn`: which words the text knows already) reads it without this part (`withoutContext`): a word explained there still gets its hint. A change of it is held against `verification/screener/ask_trial/blind.mjs`, before and after.

**What the model is sent.** That context, the rules (`RULES` in `chat.ts`), then the dictionary: one line for each of the 183 indicators of `catalog.json` with its filters, settings and where most stocks are today, the names of sectors, indices, groups, brokers,
the ready-made screens, the topics, what is not in the data. Then the last 10 answers (of a longer conversation its first and the newest nine, and how many are left out, M1754), each as the form it was read as, with its number and what it gave ("[That was answer 2: 64 periods, from the top: #64 2026-12-18, ...]"; UD1163), and the question with what the program knows beside it in square brackets (the first stocks of the answer above, what was taken off
by hand, a name chosen with @). The text is made once for a table and stays the same to the letter, so the provider keeps it (`session_id`) and it costs a fraction.

**What is checked after the model has written.** First the form itself (`form.ts`, `read`), then the slips a form cannot show. Three things are done with them, in this order (`unheld.ts`, ERRORS M1949): **what the program knows it writes itself**, and no second call is paid for it; **what only the model can say is asked for once**, with words that name the place and the way out; **what was not asked for and the second answer does not hold either is told to the person** in a sentence of its own. Each check is held against what was written for this question alone (`newOf`), never against what the answer above brings along.

| Check in `chat.ts` | Finds |
|---|---|
| `lost` | a stock the question names and the form has not |
| `inUnits` | an amount in the wrong unit, by thousands (`slipOf`): written right by the program |
| `brokered` | the broker the question names, left out beside "clients=Foreign": put in by the program |
| `lostBroker` | a broker the question names as one ("broker ZP", "ZP-F") and no part of the answer holds: asked for, and told |
| `pointing` | "dari saham itu", "di antara 10 saham tadi" over an answer that is of the whole market: it goes on from the stocks above, and says so |
| `untold` | a part of the model's note that says otherwise than the table the program made (ERRORS M1883): it is left out |
| `unset` | a ranking that forgot the settings of its condition: written by the program where the question names one buyer, asked for where it names two |
| `either` | "atau" in the question and no choice in the form |
| `timeless` | days the question names and the form has not |
| `inRp` | what a buyer bought or sold most, ranked by its share of each stock's trading: the figure of the catalog that adds up the same trades in rupiah, by the program, and said; a question that asks for a share, in whatever words (`SHARE`: persen, porsi, dibanding, didominasi, of the total), keeps it |
| `nearby` | "near a line" without how near |
| `otherCandles` | a timeframe named once and not on every condition |
| `stillThere` | "remove filter big brokers" with another chip taken off in its place, or with it (`src/taken-off.ts`) |
| `denied` | "bukan uptrend", "tidak oversold" written as the thing itself |
| `kept` | "selain bank", "kecuali BBCA", and nothing left out |
| `anotherDay` | "kemarin", "tanggal 16 Desember", "2 hari lalu", and the newest day in the form |
| `ranked` | "5 saham" and a ranking of another number: written by the program, unless the number written is of the question as well |
| `otherPeriod` | "1 tahun", "2 bulan" of what brokers hold, where another period of the Broker P&L page was taken: told (`held-period.ts`) |
| `theStock` | an empty `stock` although the question or the answer above names it |
| `chartOf` | a chart asked of several stocks, or called "cannot" |
| `atMoment` | "3 candle lalu", "minimal 9 candle lalu" and another moment in the form, or none (M1770) |
| `standsIn` | a list, marked days, a test or a table under a question with a word EDGE has no figure of (`near`, `none` in `terms.json`): its nearest indicator, or the rest of the question alone. Written so again, it is `cannot` (`no-figure.ts`) |
| `misnamed` | a name EDGE shows for an indicator ("net ratio") that the model says it took for something else, or for what is not in the data (`names.ts`); such names are told beside the question that holds one, for the dictionary has them not |
| `overChart` | asked over the Terminal's chart, a list of the whole market for a question that names no stock and asks for none (`on-chart.ts`, section 10) |

**Whether a question is new or goes on is the model's to say** (UD1163, ERRORS M2019; the user 2027-01-01: "kenapa tidak biarkan AI yang menangkap maksud dari pertanyaan, apa pertanyaannya baru atau bukan, atau referencing ke something?"). Nobody writes a list of words for it, neither in the rules nor in the program:
- *The rules* give one measure, is the question clear with nothing above it, and pairs of sentences that begin alike and mean two things. The form says it with `above`: the number of the answer it goes on from, which may stand further up, or 0 for a new one. Where both are as likely it goes on, for what was taken along is seen and taken off with one press.
- *What the model knows of the answers* is how many rows each gave and the first of them by number, name or day. Never a figure: a model that has read one may write it. A numbered row further down is told where the question says its number ("yang nomor 1 itu", the oldest of 64).
- *The program* takes the answer with that number (`leanOn` in `chat.ts`), as if nothing came after it, and copies its conditions; it decides nothing. Two nets stay, where the form and the sentence part: `pointing` ("dari saham itu" answered with the whole market), and "sebelumnya X" with one event alone (`followed`).
- *The person* puts a wrong reading right with the link beside "Understood as": "Only the new one" or "Add the ones above" (`other-reading.ts`; no model, nothing paid). It stands beside the newest answer alone, and only where the two readings differ: not where a figure was changed, or conditions stand in groups. Each press is in the log of the
  question (`way`, with `above`), without its words: so many presses are so many wrong readings.

**What stands alone** (`above` 0) carries no stocks of an answer above: three or more that are exactly those, and that the question does not name, go, and the answer says so (`src/stands-alone.ts`, ERRORS M2037).
**What goes on from the answer above** (`same` true) is put to its stocks in one place, `standing` in `free-said.ts`: conditions, stocks, a ranking, a likeness and topics, alone or together, after a list, a ranking, a table of stocks or an answer over time (M1949). A new way to go on is added there, and to `tests/goes-on.test.ts`; `again` in `chat.ts` only sets topics and columns beside the list it is given.
**A text the person chose in an answer** ("Use … as context") goes along with the turns up to that answer and no further (`answerAt` in `page.ts`, M1943): "above" is then that answer for every rule here.
**A moment some candles back** (`ago`, M1770): "3 candle lalu" is that very candle, "minimal 9 candle lalu" from 9 to 20 back, "dalam 3 candle terakhir" stays `within`. The question's own words are read by the program too (`momentsIn` in `said-in.ts`); where the form says another moment it is asked for once more.
**What a question says in words** (`said-in.ts`, M1749): these checks read "tiga puluh lima", "setengah triliun", "antm" and "ato" as they read 35, 0,5 triliun, ANTM and "atau". **The numbers behind an indicator's name** (`numbers-asked.ts`, M1750): "MACD 5 35 5" beside a
chart is worked out so; where a list has only its choices the program itself writes which were taken, whatever the model wrote. **The model's own sentences** (`own-words.ts`, M1755) are read before anything is made of the answer: one with an address, an advice, a certainty, or in a note
a count, percent or amount that stands neither in the question nor in the request, is left out. What is still being made (`BEING_MADE`) is told at once, without a second call.

**The topics** (`topics.json`, UD1008) answer words that name a side of a stock and no figure ("trennya gimana?"): `trend`, `momentum`, `volume`, `foreign`, `brokers`, `volatility`, `position`, `sector`, `breakout`, `reversal`. The model names the topic,
the file says its figures and readings. `SCREENER_TABLE_TOPICS=false` switches them off without a deploy (README, "The way back from the topics").

## 4. Limits, cost and the models

| Constant | File | Value | What it holds |
|---|---|---|---|
| `MAX_QUESTION` | `apps/screener-table/src/chat.ts` | 600 | characters of a question |
| `MAX_TURNS`, `TURNS` | `apps/screener-table/src/chat.ts`, `apps/edge-bff/ai_screener/src/page.ts` | 10 | earlier answers the model sees (a conversation opened again shows its last 6, `SHOWN` in `ai_screener_history.py`) |
| `MOST_TOLD`, `ROWS` | `apps/screener-table/src/other-reading.ts`, `apps/edge-bff/ai_screener/src/gave.ts` | 320, 10 | letters, and rows, told of what one answer gave |
| `A_MINUTE` | `apps/screener-table/src/ask.ts` | 10 | questions a minute of one person |
| `WHOLE_MS` | `apps/screener-table/src/ask.ts` | 60000 | milliseconds for the model in all; edge-bff waits 75 seconds |
| `MOST_AGAIN` | `apps/screener-table/src/ask.ts` | 10 | answers of a kept conversation worked out again at once |
| `QUIET_MS` | `apps/screener-table/src/model.ts` | 10000 | milliseconds without a letter, from the start or after the last one, after which the model is asked a second time and the first whole answer is taken (the user's number, UD1161; until 2027-01-01 every answer that was not whole after 4 s was: 137 of 191 questions) |
| `THOUGHT` | `apps/screener-table/src/model.ts` | 10000 | tokens of thinking with no answer begun, after which it is too; on Low a reply ends at `SOON`, so it is reached on High and Max alone |
| `MOST_STOCKS` | `apps/screener-table/src/average.ts` | 150 | stocks whose average prices are told in one table; each has a broker file of its own (48 banks: 3.5 s; the largest sector, 139 stocks: 8.6 s, 3.5 s of them CPU, up to 55 MB for the moment; ERRORS M1771) |
| `LONGEST` | `apps/screener-table/src/model.ts` | 12000 | tokens of a reply on High and Max |
| `SOON` | `apps/screener-table/src/model.ts` | 6000 | tokens of a reply on Low |
| `MAX_CONDITIONS` | `apps/screener-table/src/screen.ts` | 20 | conditions of a screen |
| `MAX_FIGURES` | `apps/screener-table/src/screen.ts` | 12 | columns beside a list |
| `DAYS_KEPT` | `apps/screener-table/src/screen.ts` | 21 | days the table holds of a figure |
| `MAX_TOPICS` | `apps/screener-table/src/topics.ts` | 3 | topics of one question |
| `MOST_COLS` | `apps/screener-table/src/free.ts` | 12 | columns of the one table |
| `MOST_FREE` | `apps/screener-table/src/free.ts` | 40 | its rows without a number asked for |
| `MOST_PANES` | `apps/screener-table/src/panes.ts` | 3 | panes under the candles |
| `FLOW_PANES` | `apps/screener-table/src/panes.ts` | 1 | of them of brokers, foreigners or trades; more such figures are a table by day (section 13) |
| `LARGEST` | `apps/screener-table/src/remarks.ts` | 3 | largest days marked on a chart |
| `MOST_MARKS` | `apps/screener-table/src/remarks.ts` | 5 | stretches marked on a chart |
| `MOST_BROKERS` | `apps/screener-table/src/facts.ts` | 5 | brokers of each side on the card |
| `MOST_MARKS` | `apps/edge-bff/shared/day-marks.ts` | 10 | days marked with Alt+S on the chart of one ticker |
| `SPAN` | `apps/edge-bff/shared/in-order.ts` | 20 | how many candles before another the earlier of two events may lie, over the days of one stock, where the question names no number |
| `LEAST_DAYS` | `apps/screener-table/src/sums.ts` | 5 | the connector alone: a named broker in many stocks, days at least. The page tells any stretch (UD1161) |
| `A_QUESTION` | `apps/screener-table/src/charge.ts` | 60 | units of a question, a press on an answer included; a person has 3,000 in ten seconds |
| `A_SERIES` | `apps/screener-table/src/charge.ts` | 150 | units of a series worked out for every stock because its setting is no choice of the table |
| `A_TEST` | `apps/screener-table/src/charge.ts` | 600 | units of a test over the years |
| `BROKERS` | `apps/screener-table/src/given.ts` | 3 | the connector: named brokers a question |
| `NAMES` | `apps/screener-table/src/given.ts` | 10 | the connector: stocks named by a broker's few days |

- **The day's money:** `SCREENER_TABLE_ASK_USD`, US$ 2 for everybody together, kept in `asked.json` beside the table (M1632). There is no limit a day for one person yet, and with reasoning Max one empties it in 28 minutes (UD1027). A call that was given up is counted at US$ 0.004 at least (M1755).
- **A question costs** US$ 0.0004 to 0.0015; the first after a new table or new rules about 0.0014 to 0.0022, for the provider reads the whole text once; two calls or a slow provider up to 0.0034. An answer takes 1.5 to 5 s, at times 10 to 20.
- **The text's length:** `tests/chat.test.ts` refuses context, rules and dictionary over 87,000 characters on its invented table (94,000 on the real one; 77,600 and 85,000 before the context, UD1082). To make room take words out first; a higher limit is told to the user with its cost.
- **The models** (`model.ts` `MODELS`, the first is where a reader starts; changing the list needs the user's word): `deepseek/deepseek-v4.1-flash-1214`, `deepseek/deepseek-v4.1-flash-1017`, `deepseek/deepseek-v4.1-flash`, `xiaomi/mimo-v2.6-flash`. Low reads as well as High in the
  trials and is quicker; MiMo without its reasoning reads one in five wrong. A change runs `scripts/generate_ai_models_doc.py`.
- **The page's weight** (`apps/edge-bff/ai_screener/tests/bundle.test.mjs`): the first script under 149,000 bytes (140,118 on 2027-01-01, since the window with every row, `whole.ts`, is a file of its own). What opens on a press goes into `press.ts`, what a word means with Rewind and Branch into `talk.ts`, cards into `cards.ts`, a chart into `panes.ts` (14.7 KB, its limit 15,000 bytes), each a file of its own.
- **Working out an answer** takes milliseconds: a list 6 to 45, a side of a stock under 1, a chart 0.9 s the first time it needs a broker file, a test of the past 0.8 to 3.4 s, a past day 0.5 to 0.9 s. If an answer is slow, it is the model.

## 5. Adding something: where to start

Before any of it: is it there already under another name? `GET /v1/said/find?q=` or the connector's `find_indicators` tells. Most wishes are a word the rules do not know, not a missing feature.

| What | Start at | Then |
|---|---|---|
| **A word people use** that is read wrong or refused | first: is it what the thing means (`context.ts`, a principle that settles its whole class) or how it is written; then the rule "What the words usually mean" in `chat.ts`; of an indicator its `desc` in `catalog.json` | say it by class, not for the one word; a right and a wrong example; the length test; the same questions before and after (section 6) |
| **An indicator, a filter, a setting** | `catalog.json`; a new choice goes at the **end** of its list, for saved screens name it by its place (`tests/places.json`) | `node scripts/build-series.mjs`; its phrase in `say.json`; `tests/table.test.ts` holds it to the Terminal's formula. No formula is written here. **The next round works everything out again** (9 to 15 minutes, 3 to 4 GB): tell the user first |
| **An indicator the Terminal has already** | `INDICATOR_BETA_TO_LIVE.md` Part D, whole: which door, the entry, the words, the prompt, the tests, the deploy | one of `lab/shares` is an entry with `from: "terminal"` (`src/own.ts`, read by `shared/own-bar.ts`): only its own figures are worked out, about 20 seconds; `scripts/tests/test_terminal_indicators_decided.py` fails for one that is forgotten |
| **A figure another EDGE page shows** | a file like `page-pnl.ts`, an entry in `pages.ts` | the page's own functions, never a copy; a comparison over the whole published file |
| **A button under a table** | `chips.ts`: its words in both languages and its form in one line | `tests/chips.test.ts` presses it by itself |
| **A topic** | `topics.json` | its readings by hand in `tests/topics.test.ts` |
| **An indicator without a number** (an event, a state, a pattern, a line) | nowhere but the catalog | it is a column by itself, told in words by its kind (`apps/screener-table/src/word-cells.ts`, EXEC UD1173); `tests/word-cells.test.ts` holds each against the same asked as a condition. A new kind of filter gets its reading there |
| **A column of the menu** | `apps/edge-bff/shared/screen-columns.ts` and `columnMenu` | both Screeners get it; the table moves sideways, logos stay |
| **A word of traders**, for the chat beside a chart and for the page itself (UD1057) | `apps/screener-table/terms.json`: the word, how it is written, its indicators, `clear` or `pick`; a new indicator needs its word in `reads`. A setting the word means stands in braces (`FL56{group=Retail}+`, M1738); a word that is a kind of stock and no state of a day has the filter for a list in `l`. Run the filter on the whole market before it goes in (M1739) | `tests/marks.test.ts` fails for a word written twice, an indicator that is not there, one without a word for what it reads |
| **An indicator with limits of its own** | nothing, where its registry says them (levels, a band, a Reference line); else `KNOWN` or `BESIDE` in `apps/screener-table/src/states.ts` | `tests/marks.test.ts` names every indicator that has other limits than the usual band |
| **A model** | `MODELS` in `model.ts` | the user's word; a few questions of the trial; `AI_MODELS.md` |
| **A question over time** that is refused ("berapa lama", "seberapa sering", "dibanding minggu lalu") | first: which part is missing, not which question (section 11). A way to tell or to part the days goes into `TELLS` or `PERS` of `apps/edge-bff/shared/measure.ts`; the form, the chips, the connector and the tests take it from there | its words in `measure-words.ts`; `tests/measure.test.ts` tries it with every other part by itself |
| **A look** | a mockup, then `view.ts`, `cards.ts`, `tables.ts`, `styles/page.css` | widths 360, 390, 600 to 800 (a side panel) and 1152 to 1536, both themes; `docs/known-slop/CHECKLIST.md` |

**A new kind of answer** touches twelve places, and each one that was forgotten became an error (M1595, M1621, M1674):

1. `SCHEMA` and `Said` in `chat.ts`: the field, and its name in `answer`.
2. `RULES`: when it is meant, a right and a wrong example, and what is **not** it.
3. `question()`: reading it, its refusals in the names of the form, `lost` for the stocks it names.
4. How it stands among the turns, so that the next question knows it: `Turn`, the messages built from `turns`, `Questions.turns` in `ask.ts`.
5. "What did that use?": `explain.ts` (`usedOf`, `usedInTable`, `usedInMeasure`).
6. The answer itself, with its day and what was left out, and `ask.ts` `ask` and `again`.
7. Whether it is of one stock and so has a chart (`beside.ts`).
8. The page: `api.ts`, `view.ts` or a file of its own, "Show all", copying, the phone.
9. The history: `KINDS` or `WORDS` in `ai_screener_history.py`; opened again it is worked out without the model.
10. The connector: `ANSWERS` in `said.ts` and a tool in `TOOLS`; what of a broker by name it may tell (`given.ts`).
11. Every stock once, by the program: a check like `verification/screener/new_screener/facts_probe.ts`.
12. This file, `CONTRACT.md`, the tables of `CHART_INTERACTIONS.md` or `UI_TABLES_LAYOUT.md`.

## 6. When something is wrong

**First find which of the four it is.** Look at the chips under the question: they are what the model wrote.

| What is seen | Where it is |
|---|---|
| the chips say something else than the question | the reading: rules, dictionary, or a check that is missing (`chat.ts`) |
| the chips are right and the stocks or figures wrong | the engine: `screen.ts`, `calc.ts`, or the data itself |
| "belum bisa saya terjemahkan" (`unread`) or a second call | a refusal of ours: `refused_at` in the engine's log line names the field |
| a right figure with a wrong day, head, colour or cut text | the page, or the sentence of the program (`behind`, `twoDays`, `words.ts`) |

**Try it without paying.** The model is one function that takes messages and gives a text, so any reply can be put in by hand:

- `apps/screener-table/tests/chat.test.ts` does it for the reading: `question(q, turns, cat, S, async () => reply(said({ ... })), 'P')`. Write what the model wrote (the chips say it), see what the program makes of it.
- `POST /v1/said` takes the same form over HTTP and asks no model; `POST /v1/ask/screen` works a request out. On the beta these are asked from orc-test-runner: `scripts/onboarding/run_job.sh <job.py> <params.json> <log>` with the engine's key as a Railway reference, as
  `verification/screener/new_screener/panes_check.py` shows at its head. The checks there (`facts_check.py`, `topics_check.py`, `past_check.py`, `chain_check.py`, `candles_check.py`, `live_check.py`) are run again after a change of what they hold.
- `apps/screener-table/tests/bench/serve.ts` runs the engine on a folder of published files. Those files are market data: they stay outside Git.
- What a question of a person was read as stands in `edge_bff.ai_screener_history`: its words, the request, how many stocks and up to three of their codes. The engine's log holds the kind, the time, the cost and which field was refused, never the question.

**Then pay for a few.** `verification/screener/ask_trial/run.sh <params.json> <log>`, at most 5 questions, the right answers written **before** any is read. Read every answer, not only the count; look at the time and the words too. Compare two versions at one
provider only (`by` in the lines of the job), for the provider alone doubles the time (M1545).

**Do not trust one try.** The model answers the same question differently now and then. One wrong answer of one is a hint; the same wrong three times of three is a cause.

## 7. What comes back again and again

Read before you build; each cost a deploy, a day or the user's trust at least twice.

| What happens | Why | What to do, and what holds it | ERRORS |
|---|---|---|---|
| A part of the question is gone and nothing says so | a field is read by one reader and not by the other; a reader returns before the rest | every field is used or refused; try the field with **every** kind of answer, not with the one it was made for. `form.ts`, `lost`, `either`, `otherCandles`; a check is tried with the same thing said in words, in small letters and in slang | M1507, M1510, M1555, M1559, M1612, M1670, M1749, M1752 |
| "EDGE cannot answer" to a question that goes on from a table or adds to a list | the form has no place for it, or the program refuses beside one kind of answer what it shows in another | ask on from **every** kind of answer: one more column, another order, fewer stocks. `besideAverage` and `table.sort` (`src/chat.ts`), tests/figures.test.ts | M1815, M1816 |
| The person calls a thing by its name on the page, and the model knows it by the name in its form ("remove filter big brokers") | what the model is told of the screen above was written for the form, not from the page's own words | tell it in the words of the page (`chipsOn` in `src/taken-off.ts`, from `words.ts`) and hold the answer against the name; tests/chat.test.ts takes off every kind of chip | M1813 |
| The words of an answer name another setting, side or day than the one that was worked out | the figure and its label are made from two sources | one source for both (`paramsOf`, `withName`), and a test over the whole catalog that compares the number in the words with the one in the series | M1699, M1717, M1747, M1751, M1753 |
| "EDGE cannot answer", and it can for fewer stocks or with one word less | a limit, or who the buyer is, told to the model in a refusal it cannot act on; the person hears the fixed sentence | a refusal for size ends in a smaller answer that says so; what the question says in as many words ("investor asing" beside brokers) the program puts in the form itself (`theirs` in `chat.ts`) | M1771, M1785 |
| "That is not in the data", and it is | the rules tell how a thing is made, not the word a person uses for it | write the person's word into the rules; `cannot` names what can be asked | M1588, M1605, M1688 |
| A refusal where only one thing can be meant, or of an answer that was right; and the answer written after it is looked at by nothing | the form is stricter than the sense, two rules each right alone shut a way together, and the checks ran on the first answer only | read it as that one thing in the program (`asNumber`, `theStock`, `unheld.ts`); before a rule refuses, ask what the model can still write, and what looks at that | M1594, M1690, M1949 |
| A question that narrows the answer above is answered as a new one: the first condition is gone | going on was built for one kind of answer (lists), and a kind added later has none of it; or the rules name the word it begins with as the sign of a new question | every kind of answer with conditions goes through the one place that puts them together (`followed` for days, `standing` for lists); a word of the rules is tried with the questions people ask before it stands there | M1813, M1821, M2018 |
| The question names a time, a side, a buyer or "the largest", the form is without it, and the note says something else was meant | the model fills the form and writes its note apart; what it leaves out no rule notices | hold the words against the form in its reader and put in what only one thing can be (`stretchOf`, `marks.ts` `TURNED`, `theirs`); take the note's sentence out with it | M1785, M1819, M1951, M1952, M1955 |
| The next question does not know the answer above | a new kind of answer or a table was not put among the turns | section 5, steps 4 and 5 | M1585, M1617, M1621, M1674 |
| "Today" is said of an older day | prices, broker data, trade flow and patterns each have a last day of their own | the day comes from the figure, never from the clock; `behind`, `twoDays` | M1608, M1637, M1646, M1678, M1684 |
| A stock that stopped, came back or was split stands on top | its figures are true and of another time | `aside: 1` in every request in words, `idle.ts` says it before the figure | M1513, M1581, M1623, M1625, M1626 |
| A limit is got round | it was held field by field, or at one door | hold it for the whole answer, in the engine, and derive it from the catalog; `given.ts` | M1583, M1658, M1671 |
| A kept conversation or saved screen turns into another answer | a newer version wrote a field that this one does not know | `knownWhole`; a list grows at its end only | M1546, M1591, M1614 |
| An old answer after new data | the key of something kept lacks a thing it depends on | the key holds the table, the broker sums, the prices and the day | M1633 |
| The build or the service fails though every test was green | tests run in the whole repository, the image holds a list of files | after each new import: `apps/edge-bff/tests/test_page_image_files.py` (pages), `scripts/tests/test_image_imports.py` (services); Railway's watch paths too | M1516, M1543, M1667, M1691 |
| The engine works everything out again: 15 minutes, 3 to 4 GB of 4 | its fingerprint changed (`engine.ts`) | compare `engineOf()` with `engine` of the running table before the upload; if it differs, ask for the hour | M1662 |
| Answers are suddenly twice as slow and dear | OpenRouter drew another provider for the new text | not the rules' fault before it is measured at one provider; open as UD973 | M1504, M1545 |
| Two columns under one head | what tells them apart stands elsewhere: the broker, the timeframe, the days | the head takes what differs | M1506, M1512, M1683 |
| Logos gone, text cut, one line thicker | a table that does not fit gives something up; two borders meet | sideways under a first column that stays; the logo gives way last; look at 360 px and at a side panel | M1484, M1550, M1644, M1668, M1689 |
| A name on EDGE's own screen is read as another figure | the dictionary holds our plain name, not the Terminal's; every name in it is paid for with every question | such a name is told beside the question that holds it: `shownIn`, `misnamed` in `names.ts`, from the catalog's own list | M1700 |
| A rule of the program bends an answer of the model that was right | a word of the question is taken for another thing ("weekly basis" for the basis of a futures contract, "net buy" of a named broker for an open word), and the model obeys the refusal | before a question is called unreadable, run the form a good model would write through the reader by itself, without the model (the trial kit of section 8); a rule about words yields where the form names the thing itself | M1929, M1952, M1974, M1976 |
| The same thing is taught twice, and the two differ: the rules, the line before the question and a limit each say another thing of it, and the model weighs them for thousands of words | a rule is added where it is needed and nobody reads the whole text again | before a sentence is added, look for the word in the whole prompt (`systemPrompt`) **and** in `terms.json`, `gives.ts`, `held-said.ts`: one thing is said in one place. A word spelt otherwise than in the rules is told as that word (`heard.ts` `is`; `tests/brokers-said.test.ts`) | M1504, M1889, M2013 |
| Raising a limit "to be safe" | a longer reply only lets a lost model run on | look at the longest right answer first (5,846 tokens of 6,000) | M1687 |

## 8. Tests, deploy, way back

```bash
cd apps/screener-table && npm ci && npm test            # the engine; one file: node --experimental-strip-types --import ../backtest-worker/loader/register.mjs --test tests/chat.test.ts
```
```bash
cd apps/edge-bff/ai_screener && npm ci && npx tsc --noEmit && npm run build && npx vitest run
```
```bash
cd apps/edge-bff && EDGE_TEST_CHROMIUM=/opt/pw-browsers/chromium python -m pytest tests/test_ai_screener_browser.py tests/test_ai_screener_beside_chart.py tests/test_ai_screener_phone_browser.py tests/test_page_image_files.py   # every browser file of the page, before each deploy of it (ERRORS M1956)
```
```bash
cd apps/edge-bff && python -m pytest tests/test_ai_screener.py tests/test_screener_connector.py tests/test_screener2_rights.py
```

The last needs a PostgreSQL of its own (`EDGE_TEST_POSTGRES_URL`); never two such runs at once. A change of a shared file (`shared/screen-parts.ts`, `shared/screen-columns.ts`, `screener2/src/*.ts`) runs the new Screener's tests too.

**Deploy** (each with the user's go, AGENTS.md "Deploys"): the **engine first**, as `apps/screener-table/README.md` "Deploy" says, to `screener-table-beta`; read `/health`; then `main` for the page. The page asks for what the new engine has, and the engine goes on
answering the page of before. **Back:** the page first, then the engine. Before the upload compare the fingerprint (section 7). After it, read back on the beta without the model.

**The engine sleeps** when nobody uses it (`screener-table-beta`, EXEC UD1183; `apps/screener-table/README.md` "Sleep"). The first question after a quiet spell waits for it to start, a few seconds; that is no fault. Nothing may ask it on a clock: a check that does keeps it awake day and night. A figure read over some hours from Railway's memory chart is not its memory: the chart goes on with the last figure of a stopped container (ERRORS M2094); the deployment's status and the log say whether it runs.

**The checkpoint** (the user 2026-12-29: "check point"): the state to come back to, everything up to columns and the chart above an answer.

| Part | Deployment | Commit |
|---|---|---|
| the page, `edge-bff` | `7616e940` | `19e32da3e` |
| the engine, `screener-table-beta` | `2efe703e` | `8a5342074`, fingerprint `fa222c80c71edbc9` |

Where Railway no longer keeps a deployment, the same is made from its commit.

## 9. What is open

**Loopholes and gaps that are known:**

- **It may not go to the live site as it is** (UD1022): its answers pass no check of a plan or of the number of stocks a plan shows (M1665); one person can use the whole day's money in 28 minutes at the worst, in 4.4 hours with usual questions (UD1027); the page's own route hands out a day's trades of every broker in six requests, which the connector does not (UD1022); the live engine's volume of 5 GB is too small for the newer
  engine; a kept question needs the shape of the catalog it was asked with (M1614).
- **Before the engine goes to the live site**, the live service's watch paths get what its image copies and they lack: `apps/edge-bff/shared/alike.ts`, `apps/edge-bff/shared/every-bar.ts`, `apps/edge-bff/shared/screen-columns.ts`, `apps/edge-bff/shared/measure.ts`, `apps/edge-bff/ai_screener/src/measure-words.ts` (`.railway/railway.ts`, `screener-table`); without them a change of one of the two alone would not deploy it (M1543). The beta's
  copy is uploaded by hand and has no such paths.
- **The connector:** two allowed answers that differ by one day still tell that day of a named broker, when somebody subtracts them outside EDGE (UD1006); left so while the key is the user's alone. A named broker's average price stays open by the user's word (UD1025). The three brokers that bought each stock most over 5 days or more are told by name since 2026-12-30 (`top_brokers`, UD1089).
- **Speed and cost hang on the provider** OpenRouter draws (UD973, UD945).
- **A price day that came in part** is taken as whole (UD1017, "abaikan dulu").
- **What moves the IHSG** is told by full market value, which is not how the IHSG is weighted (M1590).
- **Two formulas shared with the Terminal** give odd figures with "Foreign only" (UD1021, M1664).
- **Never tried on a real iPhone**: only in Chromium with a phone's size (M1505, M1544).
- **Most fixes were tested by their author only**: `RECHECK.md` counts them. They are not called checked.

**Not there, on purpose or not yet:** figures during the session (UD930, UD978: every figure is of the last closed day), coins (UD924), a chart of several stocks at once, a chart of the index, P/E, dividends, news, a forecast, an advice to buy, "broker paling jago". What a screen of
conditions cannot say yet stands in UD932.

**Next to it:** the chat in the Terminal's right panel (UD1034) is this page and this engine, asked over a chart: section 10.

## 10. The same page beside the Terminal's chart (UD1034)

The user, 2026-12-29: "Jadi kita membangun fungsi AI terminal ini on top of the existing screener AI." The fourth icon of the Terminal's right rail opens **this page** in a frame (`/ai_screener-app/?chart=1`), with the same engine, the same rules, the same
history and the same day's money. A change of a question's reading is a change of both. What the chat has more stands in four places:

| Place | What |
|---|---|
| `apps/screener-table/src/on-chart.ts` | what the question was asked over (`on`: the stock, its candles, the days picked), told to the model in one bracket line **before the question** and never in the rules, so the text the provider keeps stays one text for both pages; `overChart`; `readOf`: the series and the numbers the page reads the days of a chart by, each condition with candles of its own (UD1141, ERRORS M1879: "RSI weekly di bawah 40 dan RSI harian di bawah 30") |
| `apps/edge-bff/ai_screener/src/beside-chart.ts`, `apps/edge-bff/ai_screener/src/beside-look.ts` | the field (the stock, the days, ×), the tables of levels, days and brokers in the Terminal's measures, Keep and Clear. A file of its own: the AI Screener's page does not load it |
| `apps/edge-bff/ai_screener/src/over-days.ts` | the days on which something held over the whole chart, worked out in the reader's browser by the engine's own formulas (`apps/edge-bff/shared/every-bar.ts`, which the engine's round reads too); loaded with the first such answer. A condition of other candles than the chart's is worked out on those (`onto`): a longer candle counts from its close until the next one closes, what happens on it (a crossing) on the day it closed; shorter ones where it held on one of them. The candles come from the page of the Terminal (`data` in `terminal/src/app/lab/chat/index.ts`): weeks and months of its days, shorter ones of the ticker's own file, read when a question names them. Prices alone: what brokers did is of whole days |
| `apps/edge-bff/shared/alike.ts` | the one rule of "like this", for the chart and the engine: the average of each indicator over the days and where it went, each no further off than 0.7 of its usual spread. `apps/screener-table/src/alike-now.ts`: the engine's figures nearest to the indicators shown, for the stocks that look so now; `apps/edge-bff/ai_screener/src/beside-alike.ts`: both answers in words and tables |
| `apps/edge-bff/ai_screener/src/past.ts`, `apps/edge-bff/ai_screener/src/beside-past.ts` | what the chart itself tells of the past, worked out in the browser from its candles and broker rows (stage 2): the big days, one party's trail, a test, days in a row; the first holds the figures, the second their words, tables and drawings. `apps/edge-bff/shared/after-rule.ts`: what a signal would have made, one rule for the engine's test and for the boxes on the chart |
| `apps/screener-table/src/exact.ts` | a setting asked for by a number that is none of the list's ("RSI 10"): `Cond.x`, read over a chart alone. Which numbers of a series a setting stands for is read off the catalog, by laying the series of two of its choices side by side; no indicator is named there |
| `apps/edge-bff/shared/day-marks.ts`, `apps/screener-table/src/marked.ts`, `apps/edge-bff/ai_screener/src/marks-table.ts` | **the days marked with Alt+S and the period of Alt+B** (UD1164): what names are, which of them a question names, each day once; in the engine the names the model wrote turned into days, whose days a question of brokers is of, the one mark an answer is of that takes no more; the table with the total and a column a mark |
| `apps/screener-table/src/marks.ts`, `apps/screener-table/src/states.ts`, `apps/screener-table/terms.json` | **a state in place of a number** (UD1052): "tandai saat insti flow sangat negatif". `states.ts`: the limits of every indicator, read off the Terminal's registries; `marks.ts`: the settings an indicator has on the chart, how a state is read, its words, and the traders' words; `terms.json`: 277 words with the indicators each may mean, and the side each says (M1748) |
| `apps/screener-table/src/other-reading.ts` | the link beside "Understood as": the same question with the conditions of the answer above taken along, or without them, worked out with no model, of the day that answer is of (a list of a past day stays one; two answers of different days have none) |
| `apps/edge-bff/ai_screener/src/gave.ts` | what an answer gave, told to the model with the next question: how many, and its first rows by number, name or day; and that link as it is drawn |
| `apps/screener-table/src/one-after.ts`, `apps/edge-bff/shared/in-order.ts` | a question about days that goes on from the days above, and two events one after the other: what the words say, and the rule by which every candle is read |
| `apps/screener-table/src/heard.ts` | **the same words on the AI Screener's own page** (UD1057): those the rules and the topics say nothing of, read off the model's text itself, so a rule added there takes its word from here. Each is told with a filter the table takes, right before the question, 60 to 230 characters and nothing where the question has none; the answer names the reading taken, the others are a press away |
| `apps/screener-table/src/no-figure.ts` | **the words EDGE has no figure of** (UD1060, the user: "salah no saham itu udah bener", "1 saja kalimat bakunya"): `near` and `none` of `terms.json`, for a list, a chart and a coin alike. The model is told them, and answers `cannot` with what can be asked instead in `choices`; a button never holds such a word again. An everyday phrase that something can be found by ("akhir tahun", "jual saat naik") is no way to write such a word (ERRORS M1743) |
| `apps/screener-table/src/listed.ts` | **a list of stocks with the settings of the charts** (UD1052 step 2): whose settings, and what is told of them. `apps/screener-table/src/history.ts` `ownSeries`: the series of any setting of an indicator of prices, for every stock |
| `apps/screener-table/src/net.ts` | **net buying with any setting, for every stock, on any day** (UD1052 step 3), from the running broker sums: which indicators they give is tried out by the program, no list names them. A new flow indicator made of net buying and the value traded is in it by itself; one made of lots or of numbers of trades keeps the choices of the catalog, and the answer says so |
| `apps/screener-table/src/stocks-like.ts`, `apps/edge-bff/ai_screener/src/beside-need.ts` | the stocks like some days of the chart: now, on that same day; and what only the chart has of those days, read by the page |
| `apps/edge-bff/shared/states.ts`, `apps/edge-bff/shared/state-names.ts`, `apps/edge-bff/ai_screener/src/beside-marks.ts` | what each state is on a candle, one rule for a share and a coin; the answer in words, its table, its two-coloured bands and the list to pick from |
| `apps/screener-table/src/coin.ts` | a question over the chart of **a coin** (stage 3a, UD1045): a way of its own beside `chat.ts`. A coin's dictionary is made at run time: the indicators and candle patterns that read prices alone, and the figures of its perpetual contract from the Terminal's own list (`apps/edge-bff/terminal/src/app/lab/deriv/registry.json`) in the words of `apps/asset-indicator-worker/src/contract.ts`. A new indicator of either is in it by itself |
| `apps/edge-bff/ai_screener/src/over-coin.ts`, `apps/edge-bff/ai_screener/src/beside-coin.ts` | a coin's figures, worked out in the browser from what its chart holds, and their words, tables and drawings |
| `apps/edge-bff/ai_screener/src/beside-drawings.ts` | **the bar of what is drawn** (UD1057): one line for each answer that drew and for each that was kept, an eye and a cross each; and how a conversation's drawings were left (`aiscrn.drawn`, this browser, the last 40) |
| `apps/edge-bff/terminal/src/app/lab/chat/index.ts` and the files beside it | the Terminal's side: the icon and the frame, what is drawn, what is kept. `apps/edge-bff/shared/chart-chat.ts` is all the two say to each other |

**Its rules, in the user's words where there are any:**

- **The page a question comes from says which stock it is of.** Over a chart it is the chart's; here it is all stocks, as ever. Only words that say otherwise go before it: another stock's name, "saham apa yang ...".
- **Another stock** (the chart BMRI, the question ADRO) is answered at once under its own name and stays in the field until ×. Its lines are never drawn on this chart: "Open ADRO and draw", pressed by the person.
- **"Tidak boleh."**: the AI adds no indicator and changes no timeframe and no ticker.
- **The last chat of a ticker** (UD1057, the user 2026-12-30: "bisa buka latest chat di INDY? jangan new chat karena akan tertumpuk"): the Terminal, or the chat's icon, opened on a ticker shows the last conversation held beside that chart (`GET history/last?on=`), its figures worked out again without a model, its drawings as they were left. A new chat is made by "+" alone. Another ticker while the chat stands open leaves it ("Kalau seandainya dari Indi pindah ke BBCA selagi chat terbuka, maka tetap Indi"); the field names the chart in front, and what is asked is of that one.
- **Several answers can stand on the chart**: one that draws something hides those before it, and the eye beside Clear, or the bar's, shows them again. An answer that draws nothing leaves them.
- **What an answer names is shown first**, dashed, and is hidden by the next one that draws; "Keep on chart" makes it the person's own drawing, one step of Undo. A kept day stays as it was ("Diam seperti gambar biasa").
- **A level's note is read from the candles in front** (`apps/edge-bff/terminal/src/app/lab/chat/geometry.ts`): "peak of 9 Sep" is the newest candle that made the price; a zone is where other turns lie within half a usual candle's range of it; the trend line runs over the peaks or under the bottoms and is none where the price has crossed it.
- **Marks that go on from marks** (M2018; `followed` in `apps/screener-table/src/one-after.ts`): "remark tradeflow beralih positif", then "sekarang hanya remark ketika sebelumnya baru tembus EMA26" is the first with the second. The model says from which answer it goes on with `above`, and with `same` true that it writes the condition
  that is added alone; the program puts it beside those above. An order needs two events, so "sebelumnya X" with X alone in the form is of the days above whatever the model wrote. Which came first is read off the words ("sebelumnya", "setelah", "lalu", "sebelum": `orderIn`).
  A question that only opens with "lalu", "kemudian", "then" tells no order, and is tied to nothing unless the model says that it goes on. A condition that is added is dropped only where **all** it says stands above already (`whole`; of lists `sameOf` in `other-reading.ts`): never compare by a list of fields, for a part added later is forgotten in it (M2020).
- **One after the other, over the days of one stock** (`after` and `span` of a condition; the one rule is `keepOrder` in `apps/edge-bff/shared/in-order.ts`): the later one holds on the day that is marked, the earlier one on one of the `SPAN` candles before it, or of as many as the question
  says, never on the same day. The chart of a share and of a coin, the calculator and the test of the past read it alike. A list of stocks tells its order within its newest 20 days, as before (`orderly` and `inOrder` in `screen.ts`).
- **Days marked with Alt+S** (UD1164, the user 2027-01-01: "bisa meremark ... pakai alt s dan kemudian kita bisa tanya AI misalkan di alt + S ini siapa broker yang paling banyak membeli. ini bisa digabung dengan ALT B"). `on.marks` holds them
  with the period of Alt+B (B), and the line before the question tells the model each name with its days; the model writes the **name** and the program puts the days there, so no date is copied by a model. Which marks a question of brokers is of: those it names
  ("di S2 saja"), whatever the model wrote; else a time of its own ("5 hari terakhir"), and then none of them; else those the model wrote, the days of the answer it goes on from ("kalau yang paling banyak jual?" after ten days is of those ten), or days that an answer above has given; else all of them. Brokers are told in total, each day once also where a mark lies within B, and
  on every mark; "kenapa", an average price, whose trades and a figure that takes one stretch of days ("net asing di S1 dan S2") are told of one mark, the one named or the newest that the broker data has, and the answer names the others, and those the data has not. A mark the broker data has nothing of is named and its column has a dash.
  **Along from a mark is not the mark** (M2020; `alongIn` in `apps/edge-bff/shared/day-marks.ts`, one reading for the page and the engine): "sejak S1", "sesudah S1", "10 hari sebelum S2", "dari S1 sampai S2" are the candles from there on, not the day of S1; "di sekitar S1" names no stretch, and "antara S1 dan S2" is the model's to say where brokers are asked. **A name that stands for no mark is said** ("S7 tidak ada di chart ini. Yang ditandai: S1."), never answered with the others.
  What is kept of an answer has the names with their days (`S1=2026-11-10..2026-11-10`); a name an answer above was of is still asked about once the chart has it no more, or where there is no chart (`marksIn`: `gone`), and is told to the model with its day. **What is marked or picked now comes first** (M2033): where the chart has any mark or a period of Alt+B, one that was taken off it is asked about by its name alone ("di S2"); "yang saya remark" is of what stands over the question field. With nothing on the chart the days of the answer above stand. "Kenapa" of another stock at a mark is of that day too, on that stock's chart; of a coin's candle or a day it is told however small the move was; on a weekly or monthly chart
  it is of the candle that holds the day (`candlesOf` in `apps/edge-bff/ai_screener/src/past.ts`), and a day without a candle says why there is none. Marks stay in the browser (`aiscrn.marks`, a ticker at most ten); the connector has no way to them.
- **The days are counted on the chart's candles**, where the engine keeps 21 days. An event is marked on its own day; a time in the question says how far back to look, and is no reason to mark the days after it (M1701). What has no days on a chart (a pattern, a place among stocks, two dates) says so and gives the engine's.
- **"Serupa seperti ini, tapi hanya refer ke indikator yang aktif saja. Indikator yang tidak di-hide di terminal."**: only the indicators the person sees on the chart are compared (the eye open, the pane not folded), each by its main line; the hidden ones are named as left out. None shown: the price and its volume, and it says so.
- **"A by default, tapi B juga bisa kalau ditanyakan."**: "cari kondisi serupa" is other periods of the same stock, as long as the days picked; stocks are looked for only when the question asks for them. A period stands in the list only when **every** indicator is close; none is close: it says so, with the closest one and what parts it.
  The model writes only which of the two is meant (`alike`); the figures are the chart's own, in the browser, and for the stocks the engine's. Stocks are compared on the newest day all the figures have (the broker data is days behind the prices, M1707). What is usual is counted over what each has: the chart its whole data, the engine up to 250 days.
- **Four questions the chart answers itself** (the user, 2026-12-30: "Mulai tahap 2, mockup dulu", then "Ok" to 1A, 2A, 3 and 4; every number below was shown with the mockup). The model writes which one, in the form it has (`toldOn` says how); the program takes it as `seek`; the figures are the browser's.
  - *The big days* ("kenapa naik turun tajam", `part` why, `over` "4x"): a day that moved four times the middle move of the 60 days before it, or as many times as the question says (2 to 20). Beside each, who bought most on a day up or sold most on a day down: one broker or all foreigners, the regular market. It says who, not why. Of the days picked, or of those the chart shows as it is asked.
  - *One party's trail* ("kapan AZ akumulasi, di harga berapa", `part` brokers, `over` "AZ", "Foreign" or "Domestic"): a period ends where it turns by 30% of its largest swing, at the very top or bottom of its running total; the price is what it paid while gathering, or got while letting go.
  - *A test of the past* ("5 hari kemudian gimana", "kalau target 10% stop 5%"): the engine's own rule (`apps/edge-bff/shared/after-rule.ts`): the first day of a stretch, bought at the next open, sold at the close of the fifth day or of the length named; a target and a stop are waited for twenty days unless **the question itself** names a length (one of the question above is not its own); a candle that reached both counts as the stop. It also takes what the engine has no years of (net ratio). Of another stock than the chart's the engine tells it, where it can.
  - *A setting by its number*: exactly in marked days, in a test and, of an indicator of prices, in a list of stocks; the others take the nearest choice there, and say so. A length the question does not name is the chart's own (M1704), now also where no choice has it.
- **A state of any indicator** (the user, 2026-12-30: "ini bukan specific indikator yang saya kasih ya... bahkan semua indikator yang ada, jika itu di display/ tidak di display", "extreme, normal, what else?", "ok" to the to-do list; mockups 1 to 5 of that day). The model writes a word for what is meant (`op` "extreme_low"), never a number the question does not say; the program holds the limits:
  - *The seven*: beyond its limits (either side, the high one, the low one), as usual, positive or negative (over or under its middle: 0, 50, 1, or its own average where it never goes below nothing), rising or falling (against 5 candles before), turned (its own signal where it has one, else its middle crossed), back inside, the highest or lowest of 120 candles.
  - *The limits, in this order*: a number the question says; the line or band the person has on the chart (the Reference line, with its own numbers); the indicator's own levels (RSI 30/70, moved ones too) or band; the Terminal's usual band, 1 standard deviation of the 120 candles before. A line on the prices, and a figure that adds up without end, is read by how far it stands from its line. "Hanya yang paling ekstrem" is twice the band.
  - *The settings are the chart's* (ERRORS M1721): every setting a formula takes, not its length alone, but for what the question names; the answer names them. Two of one indicator on the chart: the person says which. Not on the chart: the Terminal's own setting, read in the browser, added to nothing, and said to be "not on your chart". Read from a day the person picked (FL18 to FL20, FL44, FL45): counted from 20 days before instead, and said so.
  - *A setting changed after the marks were made* leaves them as they are; the answer says what the chart has now, with **Update**. That, the pick from a list, "Kalau sangat positif?" and every other button of such an answer carry their request ready (`on.made`): no model, no cost.
  - *A trader's word* is looked up in `terms.json`, and only the words of the question are told to the model. `clear`: one indicator is marked at once, the one on the chart first, the others stand behind "Change". `pick` ("smart money"): a list of its indicators with how often each was so; the pick holds until the conversation ends. `near`, like `none`: nothing reads it by itself, so nothing is marked and the one fixed sentence stands there (UD1060). `shown` ("flow"): those on the chart. `none`: said to be not there. An indicator the question names itself goes before a word.
  - *Two colours*: green on the high or buying side, red on the low or selling side, blue where a side says nothing (RSI below 30 is no direction). The bands stand on the prices and in the indicator's own pane alone.
  - *Asked of a list of stocks* a state is written in numbers by the program (`plainState`), by the levels and the line of the chart it is taken from; an indicator of prices without either is held against its own last 120 days; what has neither is refused with the way out.
- **A list of stocks takes the settings of the charts** (the user, 2026-12-30: "bagaimana kalau menggunakan settingan yang diatur oleh user, dia minta untuk screen saham", "bagaimana AI tahu kapan dia harus menggunakan server, kapan dia tinggal mengambil data dari table"). The program decides, never the model:
  - *Whose*: what the question names, else the chart in front, else the one other chart that has the indicator (told: "RSI 10 mengikuti chart BBCA Anda."), else the usual ones. Two charts that differ: the person says which.
  - *Read or made*: every reading goes by the name of a series (`Screener.key`). Where the table has that very series, whichever choice it stands under, it is read; an indicator of **prices** with any other setting is worked out for every stock (0.4 s, then kept; under 3 MB) and is, to the last digit, what the Terminal draws on that stock (`tests/listed.test.ts`: every indicator of prices, every setting changed). Net buying, aggressive trades and candles shorter than a day have the choices of the catalog: the nearest is taken and the note names both. Nothing is left out in silence.
  - Such a list is not handed to the Screener page, which has the choices alone.
- **"Saham yang seperti ini"** (the user: "identify saham yang punya karakteristik seperti yang saya remark di tanggal 5 Januari ini"): the stocks that look so **now**. Those of that same day ("Yang 5 Jan juga begini?", or said so) and the other days of the stock ("Kapan lagi INDY seperti ini?") are buttons without a model. After marks the character is what was marked: its condition holds of every stock by the stock's own band, on the side the period had, and its figure is near, the closest first; "chartnya" or an indicator by its name goes before them.
  The days are those the question names, else those picked, else the period of the marks that is looked at. What the service has not of them (its broker data of one stock goes back 160 days) is read by the page on its own chart and sent (`need`, ERRORS M1722); what is nowhere, or not in the data of all stocks on a past day, is named under the answer.
- **Days in a row are one period with one number**, and "5 days later" counts from its first day. Days that each stand alone stay days.
- **A part of a question is not left out without a word**: days that are picked and have no part in the answer are named under it (`unused`).
- **An index or a bond** on the chart: the chat says it is not in it and answers of stocks by name.
- **Beside a coin** (stage 3a; the user, 2026-12-30: "A dgn tombol updaye / 2. Ok / untuk data jgn terlalu lambat, pakai saja yang uda ada di DB kita"):
  - *An answer stands still* and carries the time it is of ("As of 30 Dec 01:08 UTC") with **Update**, which works it out again from the chart as it stands, without the model and without a cost. Where the prices stand still too (a feed that stopped), the time is their last candle's, never the clock's.
  - *Nothing is waited for* ("ai jangan sampai menunggi candle close dulu baru jawab, pakai yg ada"): prices as they stand, the candle that runs included; the futures' figures of the last closed candle there is ("pake prev data yg sudah close aman juga"), and the answer names that candle. The contract's live figures are read again only while an indicator of the chart listens for them; without one the chat asks for the newest as the question goes out, beside the model and not after it (`apps/edge-bff/terminal/src/data/derivatives.ts` `fresh`), so they are there with the answer.
  - *No source of its own*: the candles and the contract are those the chart has loaded; longer candles are put together from them (`apps/edge-bff/terminal/src/app/lab/chat/frames.ts`), shorter ones are said not to be there.
  - *What it answers*: support and resistance (EDGE Price Structure V2, the averages, a year's ends), the trend line, its big candles with what was closed by force and who was aggressive (the number of times is raised until a dozen are left, unless the question names it), marked candles by a technical indicator or a futures' figure, also against its own last hundred, a test with a target and a stop, when it was like this before, and what a figure is now with its place among its last hundred candles.
  - *What it has not*: brokers, foreigners, the Radar, other coins, a list of coins. Asked, it says so. A question about shares ("saham apa ...") is read as ever.
  - *Its candles are picked with the chat's own button*: Alt+B on a coin is Futures & Spot Loaders', which adds itself to the chart, and the AI adds no indicator.
  - *Its right side holds the chat alone* (`railHooks`, the class `rail-more`), folded until it is opened, and keeps its fold apart from the stocks' (`ml.broker.coin`).

- **Rewind and Branch** (EXEC UD1150, the user: "opsi to rewind chat and create branch maybe?", mock-up "Rewind dan Branch", "Pasang & bangun mockup" 2027-01-01), here and on the AI Screener's own page: two small buttons at the end of the line under every answer (`ai_screener/src/talk.ts`). *Rewind* drops what came after the answer, on the page, in the history and on
  the chart, where what that had put aside comes back (`gone` in `beside-chart.ts`); a box says how many questions went, and Undo brings them back until something is asked. *Branch* makes a new conversation that holds the questions up to the answer; the one it is from stays whole, the branch stands under it in History, called by its own first question, and says "Branched
  from" when it is opened again. On the server (`ai_screener_history.py` `cut`, `rewind`, `unwind`, `branch`): the page sends the question of the answer, those answered after it and those whose answer never came to it (stopped, or the connection fell: the history may hold them all the same), so a conversation that another tab asked on in is not cut at the wrong place (409); of an answer the history no longer holds (its last 40 questions, or a conversation deleted and asked on in) the page goes back all the same and no branch can start; nothing is asked while Undo or Branch is under way; what a rewind took away waits an hour in a removed row of its own; a question copied into a branch carries `branch`. No column
  and no migration. An answer that was pressed for is in no history and is not counted.

**Not there yet:** a coin's summary, and another coin by @ without opening it (stage 3b); "which coins ..." (UD924).

**Its tests:** `apps/screener-table/tests/on-chart.test.ts`; of the states `apps/screener-table/tests/marks.test.ts` (every indicator's limits; every setting of every indicator beside the Terminal's own calculation, candle by candle; the dictionary; the questions) and `apps/edge-bff/ai_screener/tests/beside-marks.test.ts`; of the lists `apps/screener-table/tests/listed.test.ts` and `apps/edge-bff/ai_screener/tests/beside-need.test.ts`; `apps/edge-bff/ai_screener/tests/beside-chart.test.ts`; of the bar `apps/edge-bff/ai_screener/tests/beside-drawings.test.ts`; of the words on the page itself `apps/screener-table/tests/heard.test.ts`; `apps/edge-bff/tests/test_ai_screener_beside_chart.py` (the page beside a made-up chart); `apps/edge-bff/ai_screener/tests/beside-alike.test.ts`, `beside-past.test.ts`; of a coin `apps/screener-table/tests/coin.test.ts` (every figure of its dictionary read by the page), `apps/edge-bff/ai_screener/tests/beside-coin.test.ts`, `apps/edge-bff/terminal/tests/app/chat_frames.test.ts`; `apps/edge-bff/terminal/tests/app/chat_geometry.test.ts`, `chat_alike.test.ts`, `chat_labels.test.ts`;
`verification/terminal_api/terminal_look/chat_check.mjs` (the built Terminal with the page in its panel, at five widths). The paid questions: `verification/screener/ask_trial/chart.mjs`.

## 11. The calculator of parts (UD1087)

The user 2026-12-30, of two questions that had no place in any answer: "Tolong di-assess bukan hanya spesifik case seperti ini ya, tapi kita harus melihat dari sisi struktural. Kalau kita hanya mengadres spesifik satu case, mungkin kombinasi bisa ribuan atau jutaan". So a question over time is not a
kind of its own: it is put together of parts, the model writes the parts, and one calculator answers every way they go together. Stage 1 (the mockups taken on 2026-12-30): one stock, up to ten named, IHSG. Every stock, sectors and brokers are section 12; the Custom switch was not built, for the measured load is small (EXEC UD1092).

| Part | In the form | What it may be |
|---|---|---|
| whose | `of`, `against` | 1 to 10 codes, or `IHSG`; against: the one two are held together with |
| which figure | `figure` | any number of the dictionary, or `price`, `change`, `volume`, `value`, `from_peak` of the price itself |
| on which days | `conditions` | as in every answer, each of its own day; none: every day |
| how the days are parted | `per` | each stretch they held, week, month, year, day of the week, month of the year; none: all of them as one |
| what is told of each | `tell`, `which` | lowest, highest, average, total, last, change, length, times, share, when, later, together; the newest, the most or the least of them is the answer |
| over which time | `from`, `to` | two days; none: all there is (two names together: a year) |

| File | What stands there |
|---|---|
| `apps/edge-bff/shared/measure.ts` | the calculator itself, pure: the engine and the browser run the same lines. What a part may be is listed here once |
| `apps/screener-table/src/measure.ts` | checks a request, reads its days (prices since 2018; broker and trade data of the stock's own files; what neither has from the table's 21 days), and writes the parts with what may stand in the place of each: a choice that would be refused is not offered |
| `apps/screener-table/src/measure-said.ts` | the rule the model reads, and its form turned into a request; how a chart reads it (`hereRead`) |
| `apps/edge-bff/ai_screener/src/measure-words.ts` | its sentence and its table, for the page, the chart and the connector alike |
| `apps/edge-bff/ai_screener/src/measure-card.ts` | the card: the parts as buttons, the menu of each, five rows and then all, the row of the answer marked |
| `apps/edge-bff/ai_screener/src/beside-measure.ts` | the same over the Terminal's chart: worked out from the chart's own candles in the reader's browser, the stretches as numbered bands, the candle of the answer as a point in the pane of its indicator |

- **A part changed asks no model and costs nothing**: the page sends `{ask, measure}` with that part changed to `POST /screen`; over a chart to `POST /ask` with `on.made`.
- **"Cannot" is looked up first** (ERRORS M1806): a model that writes it gets back what the program found of the question's own words, part by part, once. An answer cut off is asked again with little thought (M1808).
- **A row opens to what it is made of** (EXEC UD1159, the user 2027-01-01: "4 kalau bisa langsung di keluarin aja dengan cara klik"; mock-up "Detail dengan klik"): a stretch of at most 10 days to its days, a longer one to its weeks, over 70 days to its months, each worked out as the row is; and to the brokers behind the figure, over the days
  the figure is of: that stretch, and of a figure of 20 days the days before it too, which the line then says. "Change" is how far the price moved that day; of how often something was so a week has no days to show. No model, no cost: `{ask, measure, open: {from, to}}` to `POST /screen`, once, kept with the answer. `apps/screener-table/src/behind.ts` reads from the figure's settings who is behind it (whose clients, which type, the top 3, the brokers a condition names): a new figure of net buying needs no line
  there. `inside.ts` works it out, `ai_screener/src/inside.ts` draws it in both tables. Not for several stocks at once, other candles than 1D, "how often" by the week, and days before the broker data. The connector has nothing of it: it would be a broker's figures by the day.
- **"Untuk ARTO apa artinya"** (UD1159): of a stock that is named, or the one the answer above is of, the program says first where the figure stands, where that lies among its days of the last year at most (by the date, on any candles; of the answer's own stretch from 20 days on), and which brokers it is of (`reading.ts`); of two stocks that are named neither is told for the one above; the model writes only what it means in general, and is given no example then. The history keeps the request of it and no
  figure, and works it out anew. The figure is that of the calculator's answer, a condition, a column or a table above; of a figure without a past nothing is said of the stock.
- **Two days written in a condition** (`dates`) are the stretch that is told here, day by day (ERRORS M2010): a list adds them up as one. A request kept from before that is read the same way (`measureKept`, `measure.ts`).
- **Two roads, one answer**: the engine's and the chart's figures of one question are the same to the last day. A figure over 20 days begins on the twentieth day of its data, as its line on the chart does.
- **A comparison with a made-up file is no finding**: the market's trade file on the agent's disk held copied days before September (found 2026-12-30 when the two roads differed); the stock's own file is what the service reads.
- **Of a broker by name** single days are told of one stock alone, here too; through the connector (`measure_over_time`) as many lines as a figure has days there.

## 12. The one table (UD1092)

The user 2026-12-30: "Kenapa nggak table biasa aja polosan yang isinya angka atau huruf?"; "Kalau kita buatkan mockup untuk setiap pertanyaan, nggak akan versatile. Nggak bisa tambah kolom, nggak bisa hilangkan kolom, nggak bisa group, nggak bisa agregat."; "Jadi template atau mockup existing tidak ditiadakan
tapi tetap ada." So: **one plain table for whatever has no display of its own, and for an answer the person goes on to change beyond what its display holds.** The displays there were keep their questions, their figures and their look.

| Part | What it may be |
|---|---|
| its rows (`by`) | each stock; all of them as one; sector, industry, index, owner's group, size; day, week, month, year, day of the week, month of the year; the brokers of one stock; the kinds the question itself names (`case`) |
| a second grouping (`and`) | one figure: its values are the columns ("per sektor dan ukuran"), of days too ("per bulan per sektor"); more figures, a limit or a number of rows: each pair is a row |
| its columns, 12 at most | any filter of the catalog, one without a number in words (by sector: how many stocks have it); an answer of the calculator over time (longest, how often, lowest, when ...); an average price; a stock's sector; what each broker did (net, average buy and sell, bought, sold, share) |
| how several stocks are one (`how`) | sum, average, median, weighted by market cap, share, highest, lowest, how many above 0. Left out, the figure's unit decides: rupiah are added up, an RSI is averaged; what is of one stock alone (a price, a date) is left out of a group and a note says so |
| order and length | by any of its columns, either end, the first so many |
| which rows (`above`, `below` of a column) | only those whose figure is past a number, as HAVING does; where none is, the sentence says which is the nearest |
| of a table of brokers | whose trades (`clients`) and which type of broker (`type`), said once for all its columns |

| File | What stands there |
|---|---|
| `apps/screener-table/src/free-parts.ts` | the lists above and the shape of a request; a way to part the days that is new in `shared/measure.ts` is a kind of row here by itself |
| `apps/screener-table/src/free.ts` | checks a request (`freeOf`), works it out (`freeTable`), writes its sentence, its notes and what may be asked next |
| `apps/screener-table/src/free-said.ts` | what the model wrote turned into a request: a new question (`manyOf`), or **what changes of the answer above** (`changed`); and back to a display there was, where it holds the result (`asBefore`) |
| `apps/screener-table/src/chips.ts` | the questions offered under a table, each with the form it means: pressed, or typed word for word, it is answered without a model (below) |
| `apps/screener-table/src/free-cases.ts` | kinds with names of the person's own, the limit on a row, and brackets inside brackets (below) |
| `apps/edge-bff/ai_screener/src/panes.ts` | drawn as "figures side by side" are; `kind` names the first column where a row is no stock |

- **What goes on writes only what changes**: `same` true and that part alone. The model is told the columns of the answer above by number ("#2 Foreign net buying"), so "hapus kolom kedua" and "urutkan dari RSI terendah" need no indicator. Every kind of answer that is rows and columns can be gone on from (`baseOf`).
- **A list stays a list** (ERRORS M1821): one condition or kind of stock more ("dan asing beli", "yang RSI di atas 50 saja") is written alone with `same` true, and the program puts it beside the others. "A or B" above stays that among itself, a ranking above is of the stocks that stood in it. The same figure with other days or another number is read as added only where the question says so ("dan 10 hari juga");
  "ganti 10 hari" asks for the whole screen.
- **The same stocks throughout**: a column more takes no stock away; stocks that no longer trade are left out from the start, and over the days without a word on size those that hardly trade (Rp 1 billion a day, Rp 50 a share), as a chip that can be seen says.
- **Two figures by their size**: "net buy 5D lebih besar dari net sell 20D" is written as one less the other, with the sign of each beside it. Where the two signs are opposite the program holds how large they are against each other (`with.how` "size", `bySize` in `chat.ts`), for the difference is then above 0 for all of them.
- **"While IHSG falls"** is a condition with `of=IHSG` among its settings; a share is then of those days alone.
- **A figure of the whole stock is never a broker's**: with brokers as rows a figure needs "One broker" among its settings, else it is asked for again. Whose clients are asked about goes to the table, from the form or from the question's own words.
- **A month or a week the data begins in** has no total: it would be told as the whole month's.
- **Load** (862 stocks, 2026-12-30): prices and indicators over a year 0.9 to 1.5 s and about 10 MB for the moment; net buying is read off the sums on the engine's disk, not from a file of each stock (5.3 s and 410 MB that way).
- **Through the connector** (`measure_over_time` with `measure.by` and `stocks`): answers over time of stocks and groups. No brokers as rows, no average price of a broker, a named broker as everywhere (`mayTable` in `said.ts`, held where a request is read and where it is worked out).
- **Asked like a query** (UD1106, the user 2026-12-31: "pertanyaana agregasi juga bisa? denan filter in, or, not, and, case dan lain2 mirip SQl query"). No SQL is written by the model: it names parts of the form, and every figure stays one the program works out.

| In SQL | In the form |
|---|---|
| WHERE, AND, OR | conditions, `logic`, `group` |
| brackets inside brackets, NOT of a bracket | `where`, the conditions by number: "((1 and 2) or 3) and not (4 and 5)". `unfolded` writes it out into `logic` and `group` before anything reads it, by whichever of the two forms takes fewer conditions, so the chips, the Screener's page and the engine know of no brackets. NOT turns a condition to its other side; one that has none (a ranking, so many days of many) is asked for again |
| IN, NOT IN, BETWEEN | `stocks` and `without`; op between, outside |
| GROUP BY one or two | `by`, `and` |
| CASE WHEN | `case` of a condition: it picks no stock, it says what is of that kind. `by` "case": a row of each, with "Others" and, where a stock has no figure to be judged by, "No figure"; `by` "stock": the kind of each; else each kind is counted in a column. One that fits two stands under the first, and a note says so |
| COUNT, SUM of CASE WHEN | a figure with `case`: of that kind's stocks alone; i "stocks" is how many, with how "share" in % |
| HAVING | `above`, `below` of a figure |

  What a kind means here stands as a chip beside its name, and a name the model wrote is escaped wherever it is shown. A kind is told of the newest day: over past days it is a question of how often (`measure`). The connector has the same in `compare_groups` (`ofKinds` in `said.ts`), answered by the one table; without a kind or a limit that tool is as it was. What the question says in so many words is held whatever the model wrote (`asSaid` in `free-said.ts`, ERRORS M1863): a median is a median, "minimal 10" has ten in it, and a table that goes on from another and changes nothing is no answer: "tampilkan sahamnya" shows the stocks of the rows that stood there, whether the model goes on from the table or writes it anew; anything else that goes on and changes nothing is asked once more. `tests/cases.test.ts` holds it: 600 brackets against the truth of every case there is, counts and sums by hand.
- **What each broker holds** (UD1141, ERRORS M1878: "broker mana yang nyangkut"): rows of brokers also take the figures of the Broker P&L page for each of them: floating P&L in rupiah and in %, the average cost of what they still hold, profit taken, net buying of the period, and the stocks it is mostly in; of one stock, several, a sector or
  the market, for one kind of clients and one type of broker. The model writes the ids it knows (`pnl_held`, `pnl_taken`, `pnl_net`) with by "broker"; `apps/screener-table/src/held-said.ts` reads them, and holds what the question says in as many words (the side, whose clients, which type). `top_brokers` takes side "losing" or
  "winning" for three names beside each stock. The rows are those of the page's own file, kept with the table by period and broker (`beside` in `page-pnl.ts`, about 8 MB); `apps/screener-table/src/holders.ts` adds them up, and `apps/screener-table/src/held-period.ts` reads the period (three months without a word). A stock with a split the broker data is
  not yet counted anew for is left out, and said. The connector has none of it: `tests/holders.test.ts` holds that.
- **The form handed over** (ERRORS M1889): a question for what brokers hold ("broker institusi mana yang paling rugi di saham bank") is sent with the form of its answer before it, as the program reads the question (`toldHolders`), and to High and Low at once; an answer "table" without a table takes that form (`formTaken`). It makes the answer right at once, not sooner: the model thinks as long (EXEC UD1147). The type of broker and whose clients they are stand in the text as the program read them (one list of words, `TYPE_WORDS` and `CLIENT_WORDS` in `said-in.ts`), so what it did not read can be written (M1949). It is told, not imposed: what else the question says goes before it, and the stocks are the model's to
  name. Add a way of asking there and in `tests/holders.test.ts`, where every form told is also answered as it stands.
- **Each broker in each stock** (UD1141, the user 2026-12-31: "KZ isat 2000 1.2x / KZ bbri 1000 3x / BB Bnga 600 1.2x [...] jadi repeat all item namanya kalau di excel"): by "broker" and "stock" is a row for each pair, the broker's name on every one of them, the stock with its logo beside it. A column is what the broker holds of that
  stock (its average price too, for a row is of one company), what it did there over some days (net buying of any stocks, from the sums; the prices it paid of at most 10, from their files), or a figure of the stock ("RSI", "ticket size ratio"). A broker's rows stand together and the brokers go by the first row of each, so the pair that is most
  of all is at the top and is the one told; at most 40 rows, and at least 4 stocks of a broker. Prices of several companies put nothing in order: there the rows go by what was won, or by net buying, and the sentence says so. The program hears "di saham apa saja", "per saham", "beserta sahamnya" where the model wrote the brokers alone
  (`EACH_STOCK` in `held-said.ts`), and the button "Di saham apa saja?" stands under every table of brokers of several stocks: it keeps the brokers that stood there (`codes`, `above`), says so, and lets them go when the other side is asked for. Brokers named ("KZ dan BB") are `codes` too, and stand as rows whatever the model wrote (`namedRows`, ERRORS M1883); "modal" without days is what they paid for what they still hold. `ofPairs` in `free.ts`. Not in the connector.
- **Named stocks that pass none of what was asked** (UD1156, M1960; `src/unmet.ts`): a list asked of one to ten stocks the question names, which none of them passes, is not shown empty: the figures its conditions are about stand in the table for figures of named stocks (one stock, one indicator: its chart), with the columns asked for, and a sentence tells which conditions hold and which
  do not. The program does it, no second call. A list over the market or a sector, or one that holds a stock, stays a list.
- **A row opens on its stocks** (UD1154, the user 2026-12-31: "1 sahamnya dibuatkan opsi, jadi bisa langsung kelihatan kalau diklik", option A of three): pressed, a row of a sector, an industry, an index, a group, a size or a kind has its stocks under it, each with its own figure in every column that has one, in the table's order; pressed again it
  closes. `insideOf` in `free.ts` works them out as the table was (`open` on the table, `row` on `/v1/ask/screen`), `unfold` in `press.ts` of the page asks once and keeps them with the answer; no model. Of a part of a whole ("share") the other rows are read too. Not in rows of days or brokers, and the connector has nothing of it.
- **What the question asks for leads** (UD1141, ERRORS M1880): a figure asked for beside a table that stands comes first, and the sentence tells it (`say` of a request where the rows keep their order, `lead` of a table of figures beside a list). A column asked for as one ("tambah kolom RSI") stands last.
- **The buttons under a table** (UD1140, the user 2026-12-31: "Bangun tombolnya") are answered by the program that offers them: no cost, some milliseconds, the same each time. Each stands in `chips.ts` with its words in both languages and the form the model would have had to write (`go`); `Questions.offered` in `ask.ts` sends that
  form the way of every answer (`question`), so all checks hold, and the page says "No AI was asked, no cost". It is known by its words, so typing them does the same; where the form is refused the model is asked after all, and the log says `chip`. It holds for the last table of the conversation (an explanation in between counts for nothing), in the
  page and beside a chart, also where no model key is set or the day's money is spent. The buttons under other answers (a list, a card, the calculator, a test) are questions to the model as before. **A new button:** one line in `chips.ts`; `tests/chips.test.ts` presses every one of them under every kind of table and under the tables they lead to.
- **Tests:** `tests/free.test.ts` tries every row with every kind of column, every way against sums by hand, and every kind of answer gone on from.

## 13. Days marked on the chart, remarks, and brokers' inventory (UD1152)

The user, 2026-12-31: "kalau seandainya kita pakai timeline, sama seperti kita mendisplay indikator RSI [...] maksimal satu saja. Lebih dari satu, sudah pakai table", "kalau user minta remark, dan kita tinggal remark. Kasih highlight.", and of ten ways to do it: "kita pakai opsi 4 saja. Kalau AI disuruh remark, dia tinggal tambahin
komennya sama seperti opsi 10." So there is one chart (candles, and one panel of brokers, foreigners or trades under them) and one way to bring something out on it.

- **A mark** is a band over the day or the days, through the candles and the panel, with a number over the candles; the figure of a single day stands at its bar. The engine says which days (`Drawing.marks`: number, key of the row of the answer's table, first and last day), the page draws them (`panes.ts` of the page). One stretch by itself has
  its band and no number.
- **Which days:** those of the answer itself, in the order of its table (`marksOf` in `apps/screener-table/src/remarks.ts`): the 3 largest, up to 5 stretches; the table under the chart carries the same numbers. The chart grows back to hold them, to 250 candles at most (`reachOf` in `beside.ts`). An answer with no days of its own ("detail net asing
  AMRT") has marks only where the question asks for them: the days the figure changed sides and stayed there for three candles, or passed a limit of its indicator, and how far it went since (`notable`).
- **What the question says and the form has not, the program puts in** (`readMeasure` in `measure-said.ts`): one stretch counted back ("3 bulan terakhir") is the `from` of the answer, back from the newest day its data has, unless a figure or condition is itself about as long or the question compares two (`stretchOf`); "the largest days", said of the figure or of "hari", with that figure above nothing as the only condition, are
  the three highest of the days it was (`largestOf`). The part of the model's note on the other reading goes. Of a table of many stocks the program puts in neither: the words may be another column's (M1952, M1955).
- **A stretch of time over the Terminal's chart is read whole** (M1975; `beyond` in `chat.ts`): days of whose clients, of several brokers as one, of another stock, or over a stretch the question names ("3 bulan terakhir") are the calculator's, which has every day of them, and it draws them on the chart as well. The chart's own marks stay for the rest. Where neither can hold the stretch, the answer says so (`shortOf`): only the newest days are kept,
  or the marks go over the whole chart.
- **A week of what brokers did** (M1976): laid out by the week, the month or the year, an amount is what was bought in it, whatever length the model wrote (`measureOf`); a percent is told as of the end of the week. "Weekly" as candles, or "1 week", of a figure of brokers is its 5 days, a month its 20 (`byDays` in `unheld.ts`). "On a weekly basis" is no basis of a futures contract (`HOW_OFTEN` in `marks.ts`): the gate of words EDGE has no figure of sent a right answer
  back for it. A broker the question names is whose buying it is, so "net buy yang mana?" is not asked (`meant`).
- **A question after an answer knows what that answer was of** (M1978): the page sends the periods it told of (`on.spans`: times like the days picked, stretches of the calculator), and "periode2 itu", "di tiap periode" are all of them (`ofPeriods`, `stretches` in `facts.ts`), with what lies before the broker data named; "untuk ARTO apa artinya" is explained with the figures of the calculator's card (`exampleIn` in `explain.ts`).
- **The panel is read where the answer is counted:** a figure by whose clients, or of several brokers as one, from the sums of net buying by the day (`Read.sums` in `panes.ts`), every other one from the stock's own files (M1953).
- **A remark** is a line under the chart for each number, only where it is asked for ("kasih remark", "menurutmu gimana", "analisa"). The program writes it from the figures of that chart: no second call, no cost, no figure that is not there, nothing about why, no advice. "Kasih remark dong" under a chart, and the button of that name, ask no model
  (`onlyRemark`, `Questions.offered`). Where no chart can carry one the answer says so (`NO_CHART`). A free comment written by the model is another thing and is not built (EXEC UD1153).
- **More than one figure of brokers, foreigners or trades** of one stock is a table, a row a day, ten days (`byTheDay`), before anything else reads the answer. Prices and indicators of prices beside one another stay a chart of at most 3 panels.
- **How far an indicator moved** since a day ("berapa peningkatan broker institusi dari 3 Des") is the calculator's "change" with a figure and no condition: the figure's last day less its first, in its own unit (`moved` in `apps/edge-bff/shared/measure.ts`), the stretch marked, a table of the first, highest, lowest and newest day (M1948). Beside a condition, a
  period or another stock "change" is the price's.
- **Broker inventory** (`apps/screener-table/src/inventory.ts`): the Terminal's FL23, its formula and its market, a line a broker from the day the question names (60 trading days without one): the three that bought and the three that sold most since then, or the brokers named. The Terminal's own first pick is those that move the price, and left out
  the second largest buyer. "Highlight ZP" and "kalau dari 1 Nov?" go on from it without a model (`goneOn`). Remarks are the three days on which one of these brokers traded most.
- **The connector has none of it** (the user: "Saya tidak mau data raw broker summary bisa ditarik melalui konektor"): `mayTable` lets the one table alone through. `tests/remarks.test.ts` holds that, and adds every line up from the broker rows by hand.
- **To mark something else:** give the answer's days to `marksOf`, or a new kind of day to `notable` with its sentence in `ofFound`, both languages; never a second look.

## 14. The chips of "Understood as" are changed by hand (UD1174)

The user, 2027-01-01, of the chip "Only YULE, RELI, ...": "saya mau buat apapun yang saya tanda panahi merah tersebut filterable. Bisa dihapus, bisa di-adjust, tanpa perlu request ke AI. Dan AI harus aware". The look was approved on
2027-01-02 ("Mockup ok"): each chip has ▾ (a small window of choices) and ×, any answer may be changed, old ones too, and a line under the chips says "Changed by you: 3 stocks taken off · 5 days → 10 days" with Reset. No model is asked and nothing is paid.

- **Where:** lists, every table (the sectors, the one table) and the calculator, on the page and beside the Terminal's chart. Answers of other kinds (tests of the past, "when it happened", one stock, coins) keep chips that are words: stage 2.
- **The menu is made, not written:** `menuOf` in `apps/screener-table/src/parts.ts` builds the rows from the catalog's own entry of the indicator (its filter, its settings, its candles) and from what the request holds. A new indicator has its menu by being in the catalog. A choice is offered only where the engine takes it: every one goes through the
  same check as a request (`checked`), so what cannot be worked out is not there. "Buyer" offers the same figure of other people where the catalog has it (`kinOf`).
- **What the program puts beside a condition belongs to it** (`besideOf` in `payers.ts`): the loaders' line and their names take every new setting of "Gap to loaders line", go with it and have no chip of their own (M2042).
- **The page has a menu before it is pressed** (`POST /v1/ask/parts` with all the chips of an answer, `menus.ts`; ERRORS M2091) and asks for the answer when something is chosen (`POST /v1/ask/change`: the request that stands, the first version, and the one change). The window is a file of its own (`apps/edge-bff/ai_screener/src/parts.ts`), fetched once an answer stands. **The unit of a number is the catalog's (`u`)** and is held against the data: what goes below nothing is neither rupiah nor shares (M2092). How a filter starts and which settings count for it is one rule with the card of the Screener (`apps/edge-bff/shared/filter-start.ts`, M2093).
- **One version of an answer, never two.** The changed request takes the place of the old one: on the page, in the turns sent with the next question, and in the history. The first version is kept beside it only for Reset and for the words of the line (`handOf`: first state → state now, not each press between).
- **What the model is told:** the form that stands, one short line of what was changed by hand, and, where an older answer was changed after the answers under it, that this one was touched last (`touched`). Which answer a question goes on from stays the model's to decide.
- **Where a wrong reading could come from, and what shuts it:** the question still says "5 hari" (the line says 10 stands); a part taken off that comes back (the program copies the conditions from the version that stands, and "Is back: ..." tells what the model put there again, `backOf`); the answers under a changed one ("Uses the version before your
  change"); an answer taken from a changed one says so ("From your changed answer: ..."); a conversation of more than ten answers (the one touched last goes along); a question sent while a change is worked out (it waits); a change that cannot be worked out (the answer stays as it was, and the page says why).
- **It lasts:** the history holds the version that stands with its first one, so loading again, Rewind and Branch keep the change and Reset still works (`alter` in `ai_screener_history.py`, no new table).
- **The "+" at the end of the chips (UD1175 A; the user, 2027-01-02: "Sesuai, bangun")** opens a window of every indicator there is, by all its words, and of the stocks, sectors and indices: in lists and in every table whose columns are its own (not the months of a year, not "what is unusual", not the card of one stock). In a
  list what is taken picks the stocks, and its menu has "Use as: Filter / Only show" (`usedAs`); in a table it is a column. What the window holds comes with the Columns menu (`addsOf`, `GET /v1/ask/columns`): a new indicator stands in it by being in the catalog. The menu of what is new opens by itself. Files of the page: `apps/edge-bff/ai_screener/src/add.ts` (the
  window, brokers by their codes with the picker of the Broker P&L) and `apps/edge-bff/ai_screener/src/float.ts` (what hangs on a chip, for both).
- **The menu of what brokers paid** has three things of its own: "Price: Below / Up to 2% above", "Choose brokers…" (each with whose clients) and "Period" with two days of the calendar in place of a number. They hang on what the service says of the figure (`S.pays`), not on its name. "Value" offers the numbers people hold a figure
  against where a topic knows them (`topics.json`: RSI 30, 50, 70).
- **What is refused here is read by a person:** a sentence of a refusal that tells the model what to say is left out (`byPerson` in `ask.ts`).
- **The button "Screen now" and its key are gone from these answers:** several parts were taken off and screened together, because each took a press and a wait; now each change is worked out at once.
- **To add a part that can be changed:** its row in `menuOf` and its change in `changed` (`parts.ts` of the engine), its words in `handOf`; `tests/parts.test.ts` opens every chip of every kind of answer and tries every choice. The page needs nothing.

**What brokers paid, with settings of one's own (UD1175).** The ten indicators of average prices (FL17, FL18, FL19, FL20, FL39, FL42, FL43, FL44, FL45 and the Loaders' line, FL51) take in words: which brokers (all, one or more types, or codes, each with whose clients), the top so many (1 to 10), and any stretch of days or two dates. They are
worked out when asked from the published broker days, one at a time (`apps/screener-table/src/paid.ts`), and a stock whose lots were changed by a split inside the stretch is put on one basis first, or left out and named where that is not decided (M2039). The Loaders' line is one line of all its brokers: what they paid over
what they bought. The names of the brokers stand beside each stock. **The Screener page has the same four settings on a card** (the user's picture 3), from fixed choices alone; an answer with a number, two days or brokers of its own opens there and is saved whole (`card` of a condition's words, `holds` in `apps/edge-bff/ai_screener/src/view.ts`), and the card keeps and says them until another choice is made
(`apps/edge-bff/screener2/src/choice.ts`). Of any other indicator a number of its own or two days keep the list here, as before. **The connector has none of these settings and no FL51** (rule 4).
